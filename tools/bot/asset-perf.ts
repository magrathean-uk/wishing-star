// Run against a disposable loopback release server with synthetic saves and player credentials.
// node tools/bot/asset-perf.ts --url http://127.0.0.1:4267/ --mode offline --out /path/report.json
// Optional: --warm, --mbit 20, --width 3840 --height 2160, --title-only,
// --player-password-file /path/to/disposable/data/PASSWORDS.txt, --bypass-worker.
// WS_TEST_TLS_SPKI may pin an ephemeral HTTPS loopback server's certificate.
import { readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { debug, gitHead, launch, sleep, startNewGame, tap, waitFor } from './lib.ts';

const args = process.argv.slice(2);
function value(name: string, fallback = ''): string {
  const i = args.indexOf(name);
  return i < 0 ? fallback : (args[i + 1] ?? '');
}
const url = value('--url');
const out = value('--out');
const mode = value('--mode');
const width = Number(value('--width', '1920'));
const height = Number(value('--height', '1080'));
const mbit = Number(value('--mbit', '0'));
if (
  !url ||
  !out ||
  !['offline', 'hosted'].includes(mode) ||
  !Number.isInteger(width) ||
  !Number.isInteger(height) ||
  width < 320 ||
  height < 240 ||
  !Number.isFinite(mbit) ||
  mbit < 0
) {
  throw new Error(
    'Supply --url, --out and --mode offline|hosted; optional --width, --height, --mbit, --warm, --title-only',
  );
}
const origin = new URL(url);
if (
  !['http:', 'https:'].includes(origin.protocol) ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
  origin.port === '4173'
) {
  throw new Error('Use a disposable loopback server on a port other than 4173');
}

const tlsPin = process.env.WS_TEST_TLS_SPKI;
if (tlsPin && (origin.protocol !== 'https:' || !/^[A-Za-z0-9+/]{43}=$/.test(tlsPin))) {
  throw new Error('The loopback TLS pin must be a Base64 SHA-256 hash');
}
const bypassWorker = args.includes('--bypass-worker');
const warm = args.includes('--warm');
const visitNames = !warm ? ['cold'] : mode === 'hosted' && !bypassWorker ? ['cold', 'prime', 'warm'] : ['cold', 'warm'];

async function checkpoint(page: Page, label: string) {
  return page.evaluate((name) => {
    const w = window as any;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return {
      name,
      atMs: performance.now(),
      canvas: document.querySelector('canvas')?.dataset.renderResolution ?? '',
      drawingBuffer: {
        width: w.__game?.game?.renderer?.gl?.drawingBufferWidth ?? 0,
        height: w.__game?.game?.renderer?.gl?.drawingBufferHeight ?? 0,
      },
      resources: {
        completed: resources.length,
        uniqueUrls: new Set(resources.map((r) => r.name)).size,
        transferBytes: resources.reduce((n, r) => n + r.transferSize, 0),
        encodedBytes: resources.reduce((n, r) => n + r.encodedBodySize, 0),
      },
      texture: w.__assetPerf.texture(),
      markers: { ...w.__assetPerf.markers },
    };
  }, label);
}

async function signIn(page: Page, passwordFile: string) {
  const lines = readFileSync(passwordFile, 'utf8').split(/\r?\n/);
  const password = lines.find((line) => line.startsWith('Player 1: '))?.slice('Player 1: '.length);
  if (!password) throw new Error('The disposable password file has no Player 1 entry');
  await waitFor(
    page,
    () => ['who', 'menu'].includes((window as any).__game?.game.scene.getScene('Title')?.mode),
    'player picker',
  );
  const needsLogin = await page.evaluate(() => (window as any).__game.game.scene.getScene('Title').mode === 'who');
  if (!needsLogin) return;
  for (let i = 0; i < 12; i++) {
    const sel = await page.evaluate(() => (window as any).__game.game.scene.getScene('Title').picker.sel as number);
    if (sel === 1) break;
    await tap(page, sel < 1 ? 'ArrowDown' : 'ArrowUp');
  }
  await tap(page, 'Space');
  await waitFor(
    page,
    () => (window as any).__game.game.scene.getScene('Title').picker.step === 'pass',
    'password prompt',
  );
  for (const character of password) await tap(page, character, 40, 60);
  await tap(page, 'Enter');
  await waitFor(page, () => (window as any).__game.game.scene.getScene('Title').mode === 'menu', 'player menu');
}

async function main() {
  const run = await launch('chromium', {
    width,
    height,
    christmas: 'off',
    extraArgs: tlsPin ? [`--ignore-certificate-errors-spki-list=${tlsPin}`] : [],
  });
  const cdp = await run.ctx.newCDPSession(run.page);
  try {
    let blockedOutside = 0;
    const pageErrors: string[] = [];
    run.page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });
    await run.ctx.route('**/*', async (route) => {
      const target = new URL(route.request().url());
      if (target.origin !== origin.origin) {
        blockedOutside++;
        return route.abort();
      }
      // Personal words are irrelevant to this measurement. Supply built-in defaults.
      if (target.pathname.endsWith('/personal.json')) return route.fulfill({ status: 404, body: '' });
      return route.continue();
    });
    await cdp.send('Network.enable');
    await cdp.send('Network.setBypassServiceWorker', { bypass: bypassWorker });
    let requested = 0;
    let declaredResponseBytes = 0;
    cdp.on('Network.responseReceived', ({ response }) => {
      const header = Object.entries(response.headers).find(([key]) => key.toLowerCase() === 'content-length');
      const length = Number(header?.[1]);
      if (Number.isFinite(length) && length > 0) declaredResponseBytes += length;
    });
    cdp.on('Network.requestWillBeSent', () => {
      requested++;
    });
    if (mbit)
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 40,
        downloadThroughput: mbit * 125000,
        uploadThroughput: mbit * 125000,
      });
    await run.ctx.addInitScript(() => {
      const w = window as any;
      const texture = () => {
        const textures = w.__game?.game?.textures?.list ?? {};
        const seen = new Set<object>();
        let rgbaBytes = 0;
        for (const entry of Object.values(textures) as any[])
          for (const source of entry?.source ?? []) {
            const image = source.image;
            if (!image || seen.has(image)) continue;
            seen.add(image);
            const width = image.videoWidth || image.naturalWidth || image.width || source.width || 0;
            const height = image.videoHeight || image.naturalHeight || image.height || source.height || 0;
            rgbaBytes += width * height * 4;
          }
        return { sources: seen.size, rgbaBytes };
      };
      const p = {
        markers: {} as Record<string, number>,
        lastFrame: -1,
        texture,
        transition: null as any,
        uploads: [] as { at: number; bytes: number; compressed: boolean }[],
      };
      // Count WebGL calls and estimate allocation bytes; browser/driver staging is outside this estimate.
      for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
        for (const method of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'compressedTexSubImage2D']) {
          if (!Object.hasOwn(proto, method)) continue;
          const original = (proto as any)[method];
          (proto as any)[method] = function (...args: any[]) {
            const compressed = method.startsWith('compressed');
            const image = args.at(-1);
            let bytes = 0;
            if (compressed) bytes = image?.byteLength ?? 0;
            else if (method === 'texImage2D' && args.length >= 9) bytes = args[3] * args[4] * 4;
            else if (method === 'texSubImage2D' && args.length >= 9) bytes = args[4] * args[5] * 4;
            else
              bytes =
                (image?.videoWidth || image?.naturalWidth || image?.width || 0) *
                (image?.videoHeight || image?.naturalHeight || image?.height || 0) *
                4;
            if (p.uploads.length < 20000) p.uploads.push({ at: performance.now(), bytes, compressed });
            return original.apply(this, args);
          };
        }
      }
      w.__assetPerf = p;
      performance.setResourceTimingBufferSize(10000);
      document.addEventListener(
        'keydown',
        (event) => {
          if (event.repeat || !['Space', 'Enter'].includes(event.code)) return;
          const game = w.__game;
          if (game?.game.scene.isActive('HeroSelect')) p.markers.confirm = performance.now();
          else if (
            game?.game.scene.isActive('Title') &&
            game.game.scene.getScene('Title').mode === 'menu' &&
            p.markers.play === undefined
          )
            p.markers.play = performance.now();
        },
        true,
      );
      const tick = (time: number) => {
        const game = w.__game;
        const frame = game?.game?.loop?.frame;
        if (typeof frame === 'number' && frame !== p.lastFrame) {
          p.lastFrame = frame;
          if (String(game.scene).includes('Title') && p.markers.title === undefined) p.markers.title = time;
          const title = game.game.scene.getScene('Title');
          if (
            game.game.scene.isActive('Title') &&
            ['who', 'menu'].includes(title?.mode) &&
            p.markers.interactive === undefined
          )
            p.markers.interactive = time;
          const rt = game.g?.rt;
          if (String(game.scene).includes('World') && p.markers.world === undefined) p.markers.world = time;
          if (rt?.cut?.id === 'intro' && p.markers.introStart === undefined) p.markers.introStart = time;
          if (p.markers.introStart !== undefined && !rt?.cut && p.markers.introEnd === undefined)
            p.markers.introEnd = time;
          if (
            p.markers.introEnd !== undefined &&
            rt?.mode === 'play' &&
            !rt.cut &&
            !rt.talk &&
            !rt.card &&
            p.markers.playable === undefined
          )
            p.markers.playable = time;
          const t = p.transition;
          if (t) {
            t.frames.push(time);
            const world = game.game.scene.getScene('World');
            if (t.arrival === null && world?.areaId === t.area && game.g?.s.area === t.area && world.fade?.alpha < 0.01)
              t.arrival = time;
            if (time - t.lastSample >= 250) {
              t.peakTextureBytes = Math.max(t.peakTextureBytes, texture().rgbaBytes);
              t.lastSample = time;
            }
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const visits = [];
    for (const cache of visitNames) {
      requested = 0;
      declaredResponseBytes = 0;
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: !warm });
      await run.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await waitFor(run.page, () => (window as any).__assetPerf?.markers.title !== undefined, 'rendered title', 120000);
      const sample = async (label: string) => ({
        ...(await checkpoint(run.page, label)),
        requested,
        declaredResponseBytes,
      });
      const points = [await sample('title')];
      await waitFor(
        run.page,
        () => (window as any).__assetPerf.markers.interactive !== undefined,
        'interactive title',
        120000,
      );
      points.push(await sample('interactive-title'));
      await sleep(2250);
      points.push(await sample('quiet-title'));
      const transitions = [];
      if (!args.includes('--title-only')) {
        if (mode === 'hosted') {
          const passwordFile = value('--player-password-file');
          if (!passwordFile) throw new Error('Hosted play requires --player-password-file for the disposable server');
          await signIn(run.page, passwordFile);
        }
        await startNewGame(run.page);
        await run.page.keyboard.down('KeyX');
        try {
          await waitFor(
            run.page,
            () => (window as any).__assetPerf?.markers.playable !== undefined,
            'first playable frame after intro',
            120000,
          );
        } finally {
          await run.page.keyboard.up('KeyX');
        }
        points.push(await sample('playable'));
        const before = await run.page.evaluate(() => (window as any).__game.g.s.x as number);
        await run.page.keyboard.down('ArrowRight');
        try {
          await run.page.waitForFunction((x) => (window as any).__game.g.s.x > x, before, {
            polling: 'raf',
            timeout: 30000,
          });
          points.push(await sample('first-movement'));
        } finally {
          await run.page.keyboard.up('ArrowRight');
        }
        await sleep(2250);
        points.push(await sample('quiet-start'));
        for (const [destination, area] of [
          ['great_tree', 'island'],
          ['in_cafe', 'cafe_in'],
          ['mine_entry', 'mine1'],
        ]) {
          await run.page.evaluate((a) => {
            const p = (window as any).__assetPerf;
            const now = performance.now();
            p.transition = {
              area: a,
              start: now,
              arrival: null,
              frames: [],
              peakTextureBytes: p.texture().rgbaBytes,
              lastSample: now,
            };
          }, area);
          await debug(run.page, 'tp', destination);
          await run.page.waitForFunction(() => (window as any).__assetPerf.transition?.arrival !== null, undefined, {
            timeout: 30000,
            polling: 50,
          });
          await run.page.waitForFunction(
            () => performance.now() >= (window as any).__assetPerf.transition.arrival + 1000,
            undefined,
            { timeout: 10000, polling: 50 },
          );
          const frameSample = await run.page.evaluate(() => {
            const p = (window as any).__assetPerf;
            const t = p.transition;
            p.transition = null;
            const frames = (t.frames as number[]).filter((v: number) => v <= t.arrival + 1000);
            const uploads = p.uploads.filter((u: { at: number }) => u.at >= t.start && u.at <= t.arrival + 1000);
            return {
              uploads,
              startMs: t.start,
              arrivalMs: t.arrival,
              peakTextureBytes: t.peakTextureBytes,
              frames: frames.length,
              deltasMs: frames.slice(1).map((v: number, i: number) => v - frames[i]!),
            };
          });
          transitions.push({ destination, area, ...frameSample });
          points.push(await sample(destination));
        }
      }
      const heap = await cdp.send('Runtime.getHeapUsage');
      visits.push({ cache, points, transitions, heapUsedBytes: heap.usedSize });
    }
    writeFileSync(
      out,
      `${JSON.stringify({ version: 1, source: gitHead(), mode, viewport: { width, height, dpr: 1 }, mbit, bypassWorker, blockedOutside, pageErrors, visits }, null, 2)}\n`,
    );
    console.log(`Asset performance report written to ${out}`);
  } finally {
    await cdp.detach();
    await run.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
