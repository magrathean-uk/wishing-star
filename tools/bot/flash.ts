// Dark flash probe (G, 3 Dec 2026: "When going from one area to another, there is a dark flash on the screen like
// changing scenes. Remove that."). Walks real area changes (through the cottage door and back, and a teleport to a
// different island region) and reads the mean luminance of every drawn frame across each handoff. Fails when a frame
// inside the handoff is darker than 70% of the lower of the frames just before and just after it, or on any error.
// Runs on full effects and OS reduced motion.
// Run: node tools/bot/flash.ts --url http://127.0.0.1:<port>/
import type { Page } from '@playwright/test';
import { startPlayers } from './players-server.ts';
import {
  advanceToPlay,
  debug,
  gameErrors,
  launch,
  openTitle,
  sleep,
  startNewGame,
  startServer,
  tap,
  heroPos,
  walkTo,
  watch,
} from './lib.ts';

export interface Sample {
  lum: number;
  hold: boolean;
  area: string;
  wall?: number;
  cost?: number;
  elapsed?: number;
  fallback?: boolean;
  fallbackPreparing?: boolean;
  position?: [number, number, string];
}

/** Sample the drawn frame's mean luminance after every Phaser render (a 64 by 36 grid read from the back buffer). */
export async function installSampler(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as any;
    const game = w.__game.game;
    const gl: WebGLRenderingContext = game.renderer.gl;
    if (typeof game.scene.getScene('World').areaPresentedFallback !== 'boolean')
      throw new Error('Missing presented fallback instrumentation');
    let pixels = new Uint8Array(0);
    w.__flash = [] as Sample[];
    w.__flashEnabled = true;
    game.events.on('postrender', () => {
      if (!w.__flashEnabled) return;
      const started = performance.now();
      const W = gl.drawingBufferWidth;
      const H = gl.drawingBufferHeight;
      // Use one readback for the same 64 x 36 sample points. Thousands of
      // synchronous calls per frame can trigger the very timeout under test.
      if (pixels.length !== W * H * 4) pixels = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let sum = 0;
      for (let j = 0; j < 36; j++)
        for (let i = 0; i < 64; i++) {
          const x = Math.floor(((i + 0.5) * W) / 64);
          const y = Math.floor(((j + 0.5) * H) / 36);
          const k = 4 * (y * W + x);
          sum += 0.2126 * pixels[k]! + 0.7152 * pixels[k + 1]! + 0.0722 * pixels[k + 2]!;
        }
      const world = game.scene.getScene('World');
      w.__flash.push({
        lum: sum / (64 * 36),
        hold: !!world.areaHold,
        area: w.__game.g.s.area,
        position: [w.__game.g.s.x, w.__game.g.s.y, w.__game.g.s.dir],
        fallback: world.areaPresentedFallback,
        fallbackPreparing: !!world.areaHold?.fallback,
        wall: started,
        cost: performance.now() - started,
        elapsed: world.areaHold?.elapsed ?? 0,
      });
      if (w.__flash.length > 4000) w.__flash.splice(0, 2000);
    });
  });
}

export async function take(page: Page): Promise<Sample[]> {
  return page.evaluate(() => {
    const w = window as any;
    const out = w.__flash as Sample[];
    // Keep the last drawn reference in case the next command takes effect
    // before another frame is rendered.
    w.__flash = out.slice(-1);
    return out;
  });
}

/** The handoff window: from the last frame before the area or hold changed to 30 frames after it settled. */
export function judge(
  name: string,
  samples: Sample[],
  destination: string,
): { name: string; before: number; after: number; min: number; pass: boolean } {
  const start = samples.findIndex((s, i) => i > 0 && (s.hold || s.area !== samples[0]!.area));
  if (start < 0 || samples[0]?.hold) return { name, before: NaN, after: NaN, min: NaN, pass: false };
  let end = start;
  while (end < samples.length - 1 && (samples[end]!.hold || samples[end + 1]!.hold)) end++;
  const before = samples[start - 1]!.lum;
  const settle = end + 30;
  if (settle >= samples.length || samples.slice(end, settle + 1).some((s) => s.hold || s.area !== destination))
    return { name, before, after: NaN, min: NaN, pass: false };
  const after = samples[settle]!.lum;
  let min = Infinity;
  for (let i = start; i <= settle; i++) min = Math.min(min, samples[i]!.lum);
  const pass =
    [before, after, min].every(Number.isFinite) &&
    samples[start - 1]!.fallback === false &&
    // Bright fallback art alone cannot establish a clean handoff.
    samples.slice(start, settle + 1).every((s) => Number.isFinite(s.lum) && s.fallback === false) &&
    before > 0 &&
    after > 0 &&
    min >= 0.7 * Math.min(before, after);
  if (!pass || process.argv.includes('--trace'))
    console.log(
      `  ${name} frames: ${samples
        .slice(Math.max(0, start - 3), settle + 1)
        .map((s) => `${s.lum.toFixed(0)}${s.hold ? 'h' : ''}${s.area.slice(0, 2)}`)
        .join(' ')}`,
    );
  return { name, before, after, min, pass };
}

export async function waitForSamples(page: Page, destination: string): Promise<boolean> {
  try {
    await page.waitForFunction(
      (dest) => {
        const frames = (window as any).__flash as Sample[];
        const start = frames.findIndex((s, i) => i > 0 && (s.hold || s.area !== frames[0]!.area));
        if (start < 0) return false;
        let end = start;
        while (end < frames.length - 1 && (frames[end]!.hold || frames[end + 1]!.hold)) end++;
        return frames.length > end + 30 && frames.slice(end, end + 31).every((s) => !s.hold && s.area === dest);
      },
      destination,
      { timeout: 15000 },
    );
    return true;
  } catch (error) {
    console.error('Incomplete sample window for', destination, error);
    return false;
  }
}

/** Measure normal input with sampling disabled, so readPixels cost cannot affect movement timing. */
async function movementResumed(page: Page): Promise<boolean> {
  await page.evaluate(() => {
    (window as any).__flashEnabled = false;
  });
  try {
    const before = await heroPos(page);
    // Walk into the room first. Down from the cottage entrance can immediately
    // walk back through the door when the transition cooldown has expired.
    const inward = before.area === 'cottage' ? 'ArrowUp' : 'ArrowDown';
    for (const key of [inward, 'ArrowLeft', 'ArrowRight']) {
      await tap(page, key, 300, 50);
      const after = await heroPos(page);
      if (after.area !== before.area) break;
      if (Math.hypot(after.x - before.x, after.y - before.y) > 0.05) return true;
    }
    console.log('  movement failed', JSON.stringify({ before, after: await heroPos(page) }));
    return false;
  } finally {
    await page.evaluate(() => {
      (window as any).__flashEnabled = true;
    });
  }
}

function timing(name: string, samples: Sample[]): void {
  const held = samples.filter((s) => s.hold);
  const first = samples.findIndex((s) => s.hold);
  const release = samples.find((s, i) => i > first && !s.hold);
  const wall = first < 0 ? 0 : (release?.wall ?? NaN) - held[0]!.wall!;
  const point = (s?: Sample) => (s ? [s.area, ...(s.position ?? [])].join(' ') : 'missing');
  console.log(
    `  ${name}: ${point(samples[0])} -> ${point(samples.at(-1))}, fallback ${samples.some((s) => s.fallback)}, fallback preparation ${held.some((s) => s.fallbackPreparing)}, ${samples.length} frames`,
  );
  const capped = Math.max(0, ...held.map((s) => s.elapsed ?? 0));
  const costs = samples.map((s) => s.cost ?? 0);
  console.log(
    `  ${name}: held wall ${wall.toFixed(0)} ms, capped elapsed ${capped.toFixed(0)} ms, sampler mean ${(costs.reduce((a, b) => a + b, 0) / (costs.length || 1)).toFixed(2)} ms/frame`,
  );
}

async function walkThroughDoor(page: Page, to: string): Promise<boolean> {
  const door = await page.evaluate((to) => {
    const g = (window as any).__game.g;
    const a = g.c.areas[g.s.area];
    const d = a.doors.find((door: any) => door.to === to);
    if (!d) return null;
    const solid = g.rt.solid[g.s.area];
    const shut = (x: number, y: number) => x < 0 || y < 0 || x >= a.w || y >= a.h || solid[y * a.w + x] === 1;
    const axes = [
      [0, -1],
      [1, 0],
    ].flatMap(([x, y]) => {
      const forward = shut(d.x + x!, d.y + y!);
      const back = shut(d.x - x!, d.y - y!);
      return forward === back ? [] : [[forward ? x! : -x!, forward ? y! : -y!]];
    });
    return { ...d, into: axes.length === 1 ? axes[0] : null };
  }, to);
  if (!door) return false;
  if (door.into) {
    const [x, y] = door.into;
    const approached = await walkTo(page, door.x + 0.5 - x, door.y + 0.5 - y, 0.4, 20000, to);
    if ((await heroPos(page)).area === to) return true;
    if (!approached) {
      console.log('  door approach failed', JSON.stringify({ door, position: await heroPos(page) }));
      return false;
    }
    await take(page);
    await sleep(400);
    await walkTo(page, door.x + 0.5 + x, door.y + 0.5 + y, 0.2, 6000, to);
  } else {
    await walkTo(page, door.x + 0.5, door.y + 0.5, 0.2, 20000, to);
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    if ((await page.evaluate(() => (window as any).__game.g.s.area)) === to) break;
    await sleep(100);
  }
  return (await page.evaluate(() => (window as any).__game.g.s.area)) === to;
}

/** The hosted probe only signs into a roster created by this invocation. */
export async function doorTarget() {
  const option = process.argv.indexOf('--hosted-dist');
  if (option >= 0 && (!process.argv[option + 1] || process.argv.includes('--url')))
    throw Error('Pass --hosted-dist <bundle> or --url <local preview>');
  const port = 47732;
  const hosted = option >= 0 ? await startPlayers(process.argv[option + 1]!, port) : null;
  const server = hosted ? { url: 'http://127.0.0.1:' + port + '/', stop: hosted.stop } : await startServer();
  const url = new URL(server.url);
  if (url.hostname !== '127.0.0.1') throw Error('Pass a local preview URL');
  // Only the Classic world has the area hold and fallback state sampled here. Without this the game opens in 3D
  // wherever WebGL 2 is available, and the sampler stops before the first door. An explicit 3D request is refused,
  // so a Classic pass cannot be mistaken for a 3D one.
  if (url.searchParams.get('view') === '3d') throw Error('This probe only measures Classic. Remove view=3d from --url');
  url.searchParams.set('view', '2d');
  return {
    stop: server.stop,
    async open(page: Page) {
      await openTitle(page, url.href);
      if (!hosted) return;
      await page.waitForFunction(() => (window as any).__game?.game.scene.getScene('Title')?.mode === 'who');
      await tap(page, 'Space', 120, 350);
      await page.keyboard.type(hosted.pw.hero!, { delay: 90 });
      await tap(page, 'Enter');
    },
  };
}

async function run(target: Awaited<ReturnType<typeof doorTarget>>, label: string, reduced: boolean) {
  const l = await launch('chromium', { label });
  try {
    return await measure(l.page, target, label, reduced);
  } finally {
    await l.close();
  }
}

async function measure(page: Page, target: Awaited<ReturnType<typeof doorTarget>>, label: string, reduced: boolean) {
  const errs = watch(page);
  if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await target.open(page);
  await startNewGame(page);
  await advanceToPlay(page);
  await installSampler(page);
  const rows = [];
  const home = await page.evaluate(() => (window as any).__game.g.s.area);
  await debug(page, 'tp', 'bed_side');
  await sleep(800);
  await take(page);
  const inside = await page.evaluate(() => (window as any).__game.g.s.area);
  const outDoor = await page.evaluate(() => {
    const g = (window as any).__game.g;
    return g.c.areas[g.s.area].doors[0]?.to ?? '';
  });
  if (await walkThroughDoor(page, outDoor)) {
    const outSettled = await waitForSamples(page, outDoor);
    const outSamples = await take(page);
    timing(`${label} door out`, outSamples);
    const out = judge(`${label}: door ${inside} to ${outDoor}`, outSamples, outDoor);
    out.pass &&= outSettled && (await movementResumed(page));
    rows.push(out);
    await walkTo(
      page,
      (await page.evaluate(() => (window as any).__game.g.s.x)) as number,
      ((await page.evaluate(() => (window as any).__game.g.s.y)) as number) + 1.5,
      0.4,
      4000,
    );
    await sleep(500);
    await take(page);
    if (await walkThroughDoor(page, inside)) {
      const backSettled = await waitForSamples(page, inside);
      const backSamples = await take(page);
      timing(`${label} door back`, backSamples);
      const back = judge(`${label}: door ${outDoor} to ${inside}`, backSamples, inside);
      back.pass &&= backSettled && (await movementResumed(page));
      rows.push(back);
    } else
      rows.push({
        name: `${label}: door back`,
        before: NaN,
        after: NaN,
        min: NaN,
        pass: false,
      });
  } else
    rows.push({
      name: `${label}: door out of ${inside} (${home})`,
      before: NaN,
      after: NaN,
      min: NaN,
      pass: false,
    });
  await debug(page, 'tp', 'sign_square');
  await sleep(800);
  await take(page);
  await debug(page, 'tp', 'sign_forest');
  const forestSettled = await waitForSamples(page, 'island');
  const forestSamples = await take(page);
  timing(`${label} square to forest`, forestSamples);
  const forest = judge(`${label}: square to forest`, forestSamples, 'island');
  // Both locations are on the island. The area name alone cannot establish
  // which region was rendered.
  const markers = await page.evaluate(() => {
    const p = (window as any).__game.g.c.areas.island.places;
    return [p.sign_square, p.sign_forest] as { x: number; y: number }[];
  });
  const near = (s: Sample | undefined, mark: { x: number; y: number }) =>
    !!s?.position && Math.hypot(s.position[0] - mark.x - 0.5, s.position[1] - mark.y - 0.5) < 2;
  forest.pass &&= near(forestSamples[0], markers[0]!) && near(forestSamples.at(-1), markers[1]!);
  forest.pass &&= forestSettled && (await movementResumed(page));
  rows.push(forest);
  const errors = [...errs.page, ...errs.console.filter((e) => !/favicon/.test(e)), ...(await gameErrors(page))];
  return { rows, errors };
}

export function completeMeasurements(rows: ReturnType<typeof judge>[]): boolean {
  const expected = ['full', 'reduced'].flatMap((label) => [
    label + ': door cottage to island',
    label + ': door island to cottage',
    label + ': square to forest',
  ]);
  return (
    rows.length === expected.length &&
    expected.every((name) =>
      rows.some(
        (row) =>
          row.name === name && row.pass && [row.before, row.after, row.min].every((v) => Number.isFinite(v) && v > 0),
      ),
    )
  );
}

async function main(): Promise<void> {
  const measurements: ReturnType<typeof judge>[] = [];
  let fail = false;
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
  if (process.argv.includes('--only') && only !== 'full' && only !== 'reduced') {
    console.error(`Invalid --only value: ${only}`);
    process.exit(1);
  }
  const server = await doorTarget();
  try {
    // A filtered diagnostic is not the six-measurement acceptance run.
    if (only) fail = true;
    for (const [label, reduced] of [
      ['full', false],
      ['reduced', true],
    ] as const) {
      if (only && only !== label) continue;
      const { rows, errors } = await run(server, label, reduced);
      measurements.push(...rows);
      for (const r of rows) {
        console.log(
          `${r.pass ? 'PASS' : 'FAIL'} ${r.name}: before ${r.before.toFixed(1)} min ${r.min.toFixed(1)} after ${r.after.toFixed(1)}`,
        );
        fail ||= !r.pass;
      }
      if (errors.length) {
        fail = true;
        console.log(`FAIL ${label} errors: ${errors.slice(0, 5).join(' | ')}`);
      }
    }
  } finally {
    await server.stop();
  }
  fail ||= !completeMeasurements(measurements);
  console.log(fail ? 'FLASH FAIL' : 'FLASH PASS');
  process.exitCode = fail ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
