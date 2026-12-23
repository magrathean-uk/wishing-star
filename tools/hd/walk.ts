// The live HD walk: headless, muted Chrome through tools/bot/lib.ts visits the audit's places at devicePixelRatio 1
// and 2, logs the drawing buffer the game really uses at each, and writes per-place rows (texture, count, screen share,
// score), the headline share of the screen below the pass mark (with and without ground), a plain shot and an overlay
// at device resolution: ground tinted, objects boxed, red for fail and amber for amber (src/debug/hdscore.ts); text and
// anything at or above the pass mark left alone. The in-page walk is the game's own (window.__game.hd.walk), the same
// code the backtick overlay draws from. It ends with the backtick cycle (off, FPS, FPS plus HD, off), a shot of each.
//   node tools/hd/walk.ts [--url URL] [--out DIR] [--quick] [--only a,b] [--dpr 1,2]
// Without --url it serves the source with Vite on 5312. Run it at low priority: it is a heavy job.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { markColour, marksFor } from '../../src/debug/hdscore.ts';
import type { HdWalk } from '../../src/debug/hdwalk.ts';
import * as lib from '../bot/lib.ts';

const ROOT = lib.ROOT;
const argv = process.argv.slice(2);
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1]! : null);
const OUT = resolve(opt('--out') ?? resolve(ROOT, 'test-results/hd/walk'));
const QUICK = argv.includes('--quick');
const ONLY = opt('--only')?.split(',') ?? null;
const DPRS = (opt('--dpr') ?? '1,2').split(',').map(Number);
const sharp = createRequire(resolve(ROOT, 'package.json'))('sharp');

interface Place {
  id: string;
  tp: string;
  time: number;
  note: string;
}
const ALL: Place[] = [
  { id: 'home-plot', tp: 'plot_mid', time: 270, note: 'home plot, noon' },
  { id: 'home-garden', tp: 'mum_garden', time: 270, note: 'cottage and garden, noon' },
  { id: 'forest', tp: 'deep_forest', time: 270, note: 'Blocky Forest, noon' },
  { id: 'forest-night', tp: 'deep_forest', time: 700, note: 'Blocky Forest, night' },
  { id: 'koala-grove', tp: 'koala_grove', time: 270, note: 'gum trees, noon' },
  { id: 'meadow-grass', tp: 'grass_mid', time: 270, note: 'long grass, noon' },
  { id: 'village', tp: 'village', time: 270, note: 'village, noon' },
  { id: 'beach-jetty', tp: 'jetty', time: 270, note: 'jetty and sea, noon' },
  { id: 'interior-cafe', tp: 'in_cafe', time: 270, note: 'cafe interior' },
  { id: 'mine', tp: 'mine_iron', time: 270, note: 'mine, dark interior' },
  { id: 'square-night', tp: 'great_tree', time: 700, note: 'Wishing Square, night' },
  { id: 'square-busy', tp: 'great_tree', time: 270, note: 'Wishing Square, noon' },
];
const QUICK_IDS = ['home-garden', 'forest', 'meadow-grass'];
const PLACES = ALL.filter((p) => (ONLY ? ONLY.includes(p.id) : !QUICK || QUICK_IDS.includes(p.id)));

const pc = (v: number | undefined) => (100 * (v ?? 0)).toFixed(1) + '%';
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** The overlay at device resolution: quads are on the 1920 x 1080 logical screen, the picture is 1920 x dpr wide. */
export function overlaySvg(walk: HdWalk, dpr: number, title: string): string {
  const parts: string[] = [];
  for (const r of walk.recs) {
    if (r.kind === 'text' || r.kind === 'vector' || r.kind === 'graphics') continue;
    const c = markColour(r.mark);
    if (c === null) continue;
    const pts = r.quad.map((p) => p.join(',')).join(' ');
    parts.push(
      r.ground
        ? '<polygon points="' + pts + '" fill="' + hex(c) + '" fill-opacity="0.25"/>'
        : '<polygon points="' +
            pts +
            '" fill="' +
            hex(c) +
            '" fill-opacity="0.12" stroke="' +
            hex(c) +
            '" stroke-width="2"/>',
    );
  }
  const m = marksFor(walk.lines);
  const s = walk.share;
  const legend =
    title +
    ': buffer ' +
    walk.buffer.join('x') +
    ' x' +
    walk.stretch.toFixed(2) +
    ', red under ' +
    m.amber +
    ', amber under ' +
    m.pass +
    ' texels per device pixel; below pass ' +
    pc(s?.belowPass) +
    ' of the screen, ' +
    pc(s?.belowPassNoGround) +
    ' of the non-ground area';
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  parts.push(
    '<rect x="8" y="1046" width="' +
      Math.min(1900, 14 + legend.length * 9.5) +
      '" height="26" fill="#000" fill-opacity="0.75"/><text x="14" y="1065" font-family="Helvetica" font-size="17" fill="#fff">' +
      esc(legend) +
      '</text>',
  );
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    1920 * dpr +
    '" height="' +
    1080 * dpr +
    '" viewBox="0 0 1920 1080">' +
    parts.join('') +
    '</svg>'
  );
}

async function up(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
}

async function devServer(): Promise<{ url: string; child: ChildProcess }> {
  const url = 'http://127.0.0.1:5312/';
  const child = spawn(
    process.execPath,
    [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', '5312', '--strictPort', '--host', '127.0.0.1'],
    { cwd: ROOT, stdio: 'ignore', detached: true },
  );
  const t0 = Date.now();
  while (!(await up(url))) {
    if (child.exitCode !== null) throw new Error('vite exited ' + child.exitCode);
    if (Date.now() - t0 > 60000) throw new Error('vite did not answer on 5312');
    await lib.sleep(300);
  }
  return { url, child };
}

async function newPage(b: lib.Launched, dpr: number): Promise<Page> {
  if (dpr === 1) return b.page;
  // a high-density window: the same silence and TEST title as lib.launch, with deviceScaleFactor
  const ctx = await b.browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('ws_music', '0');
      localStorage.setItem('ws_sound', '0');
      localStorage.setItem('ws_christmas', 'off');
    } catch {
      // storage blocked: the mute flag still silences Chrome
    }
    const mark = () => {
      if (!document.title.startsWith('TEST')) document.title = 'TEST: ' + document.title;
    };
    document.addEventListener('DOMContentLoaded', mark);
    window.addEventListener('load', mark);
  });
  return ctx.newPage();
}

async function settle(page: Page): Promise<void> {
  for (let k = 0; k < 30 && (await lib.mode(page)) !== 'play'; k++) await lib.debug(page, 'skip');
}

async function main(): Promise<number> {
  mkdirSync(resolve(OUT, 'shots'), { recursive: true });
  const url = opt('--url');
  const server = url ? null : await devServer();
  const target = url ?? server!.url;
  const b = await lib.launch('chromium', { width: 1920, height: 1080, christmas: 'off' });
  const head: string[] = [
    '# HD walk',
    '',
    'Score: texels per device pixel at the drawing buffer in use (src/debug/hdscore.ts). Shares are of the whole 1920 x 1080 screen, topmost opaque thing per 6 px cell; UI over World. Ground = baked ground chunks and the water tilemap.',
    '',
    '| dpr | place | buffer | stretch | below pass (screen) | below pass (non-ground area) | ground share | amber (screen) | fail (screen) |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  const rows = ['dpr,place,buffer,label,key,kind,count,screen_share,score_min,mark_worst'];
  let errors: string[] = [];
  try {
    for (const dpr of DPRS) {
      const page = await newPage(b, dpr);
      const w = lib.watch(page);
      await lib.openTitle(page, target);
      await lib.startNewGame(page, 'koala');
      await settle(page);
      if ((await lib.mode(page)) !== 'play') await lib.advanceToPlay(page);
      for (const pl of PLACES) {
        await lib.debug(page, 'time', pl.time);
        await lib.debug(page, 'tp', pl.tp);
        await settle(page);
        await lib.sleep(3000);
        await settle(page);
        const walk = (await page.evaluate(() => (window as any).__game.hd.walk({ raster: true }))) as HdWalk;
        const name = pl.id + '-dpr' + dpr;
        const shot = resolve(OUT, 'shots', name + '.png');
        await page.screenshot({ path: shot, scale: 'device' });
        await sharp(shot)
          .composite([{ input: Buffer.from(overlaySvg(walk, dpr, pl.id)) }])
          .png()
          .toFile(resolve(OUT, 'shots', name + '-overlay.png'));
        const s = walk.share!;
        const buf = walk.buffer.join('x');
        console.log(
          name +
            ': buffer ' +
            buf +
            ' x' +
            walk.stretch.toFixed(2) +
            ' | below pass ' +
            pc(s.belowPass) +
            ', non-ground area ' +
            pc(s.belowPassNoGround) +
            ' | ground ' +
            pc(s.ground),
        );
        head.push(
          [
            '',
            dpr,
            pl.id,
            buf,
            walk.stretch.toFixed(2),
            pc(s.belowPass),
            pc(s.belowPassNoGround),
            pc(s.ground),
            pc(s.amber),
            pc(s.fail),
            '',
          ]
            .join(' | ')
            .trim(),
        );
        const cells = Math.ceil(1920 / 6) * Math.ceil(1080 / 6);
        const agg = new Map<
          string,
          { key: string; kind: string; n: number; top: number; min: number; worst: string }
        >();
        const rank = { pass: 0, amber: 1, fail: 2 } as const;
        for (const r of walk.recs) {
          if (r.kind === 'vector' || r.kind === 'graphics') continue;
          const a = agg.get(r.label) ?? { key: r.key, kind: r.kind, n: 0, top: 0, min: Infinity, worst: 'pass' };
          a.n++;
          a.top += r.top;
          a.min = Math.min(a.min, r.score);
          if (rank[r.mark] > rank[a.worst as keyof typeof rank]) a.worst = r.mark;
          agg.set(r.label, a);
        }
        for (const [label, a] of [...agg].sort((x, y) => y[1].top - x[1].top))
          rows.push(
            [dpr, pl.id, buf, label, a.key, a.kind, a.n, ((100 * a.top) / cells).toFixed(2), a.min.toFixed(2), a.worst]
              .map((v) => JSON.stringify(String(v)))
              .join(','),
          );
      }
      if (dpr === DPRS[0]) {
        // the backtick cycle: off, FPS, FPS plus HD, off
        for (let k = 0; k < 4; k++) {
          if (k) await page.keyboard.press('Backquote');
          await lib.sleep(1200);
          const st = await page.evaluate(() => (window as any).__game.hd.state());
          await page.screenshot({ path: resolve(OUT, 'shots', 'key-' + k + '-dpr' + dpr + '.png'), scale: 'device' });
          console.log('backtick ' + k + ': state ' + st);
        }
        // a window smaller than the screen (a maximised browser on the Dell): the readout names the buffer and stretch
        await page.setViewportSize({ width: 1689, height: 950 });
        await lib.sleep(2500);
        await page.keyboard.press('Backquote');
        await lib.sleep(1200);
        const readout = await page.evaluate(() => (window as any).__game.game.scene.getScene('UI').fpsText.text);
        await page.screenshot({ path: resolve(OUT, 'shots', 'key-stretch-dpr' + dpr + '.png'), scale: 'device' });
        console.log('backtick in a 1689 x 950 window: ' + readout);
        await page.keyboard.press('Backquote');
        await page.keyboard.press('Backquote');
        await page.setViewportSize({ width: 1920, height: 1080 });
      }
      errors = errors.concat(await lib.gameErrors(page), w.page);
    }
  } finally {
    await b.close();
    if (server?.child.pid) {
      try {
        process.kill(-server.child.pid, 'SIGTERM');
      } catch {
        // already gone
      }
    }
  }
  writeFileSync(resolve(OUT, 'walk.md'), head.join('\n') + '\n');
  writeFileSync(resolve(OUT, 'walk.csv'), rows.join('\n') + '\n');
  console.log('game errors: ' + errors.length + (errors.length ? '\n  ' + errors.join('\n  ') : ''));
  console.log('wrote ' + OUT);
  return errors.length ? 1 : 0;
}

process.exit(await main());
