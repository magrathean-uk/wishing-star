// Package 88 (G's play-test, 28 Nov 2026): headless proof shots. Keepy Uppy with the friends tapping and X leaving it,
// the Post Office parcels opening, and the spots round her home at two times of day.
// Run: node tools/bot/playtest88.ts --url http://127.0.0.1:<port>/ --out <dir> [--only keepy|parcels|home] [--tag before]
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { advanceToPlay, debug, launch, openTitle, sleep, startNewGame, tap, waitFor, waitTitleMenu } from './lib.ts';

const args = process.argv.slice(2);
const arg = (k: string, d = '') => {
  const i = args.indexOf(k);
  return i >= 0 ? (args[i + 1] ?? d) : d;
};
const URL = arg('--url', 'http://127.0.0.1:4288/');
const OUT = resolve(arg('--out', 'test-results/88'));
const ONLY = arg('--only');
const TAG = arg('--tag', 'after');
/** a saved game to carry on from (slot 1), for a home that looks like one mid-story */
const SAVE = arg('--save');
mkdirSync(OUT, { recursive: true });

const pic = async (page: Page, name: string) => {
  await page.screenshot({ path: resolve(OUT, `${name}.png`) });
  console.log(`  shot ${name}.png`);
};
const state = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__game.g;
    const m = g.rt.mini;
    return {
      mode: g.rt.mode as string,
      x: g.s.x as number,
      m: m ? { st: m.st as number, n: [...m.n] as number[], score: m.score as number } : null,
    };
  });

async function keepy(page: Page): Promise<string[]> {
  const fails: string[] = [];
  await debug(page, 'mini', 'keepy');
  await sleep(900);
  await pic(page, 'keepy-0-card');
  await tap(page, 'Space', 60, 400);
  const held = new Set<string>();
  const hold = async (k: string | null) => {
    for (const h of [...held])
      if (h !== k) {
        await page.keyboard.up(h);
        held.delete(h);
      }
    if (k && !held.has(k)) {
      await page.keyboard.down(k);
      held.add(k);
    }
  };
  const want = new Set(['her-hit', 'pal1-walk', 'pal1-tap', 'pal2-walk', 'pal2-tap']);
  const t0 = Date.now();
  let lastSwing = 0;
  let taps1 = 0;
  let taps2 = 0;
  let pose = 0;
  while (Date.now() - t0 < 60000 && want.size) {
    const s = await state(page);
    if (s.m?.st !== 1) break;
    const n = s.m.n;
    if (n[11]! > pose + 0.01) {
      if (n[12] === 1) taps1++;
      else taps2++;
    }
    pose = n[11]!;
    if (n[11]! > 0.2 && want.has(`pal${n[12]}-tap`)) {
      want.delete(`pal${n[12]}-tap`);
      await pic(page, `keepy-pal${n[12]}-tap`);
    }
    const turn = n[9]!;
    if (turn > 0 && Math.abs(n[6 + turn]! - n[13]!) > 0.6 && want.has(`pal${turn}-walk`)) {
      want.delete(`pal${turn}-walk`);
      await pic(page, `keepy-pal${turn}-walk`);
    }
    const target = turn === 0 ? n[1]! : 6;
    const d = target - n[0]!;
    await hold(Math.abs(d) > 0.25 ? (d > 0 ? 'ArrowRight' : 'ArrowLeft') : null);
    if (turn === 0 && n[2]! > 4.8 && n[4]! > -1 && Math.abs(d) < 0.8 && Date.now() - lastSwing > 350) {
      lastSwing = Date.now();
      await tap(page, 'Space', 40, 0);
      if (want.has('her-hit')) {
        await sleep(90);
        want.delete('her-hit');
        await pic(page, 'keepy-her-hit');
      }
    }
    await sleep(16);
  }
  await hold(null);
  const before = await state(page);
  console.log(`  keepy: score ${before.m?.score}, friend taps ${taps1} and ${taps2}, missing shots ${[...want]}`);
  if (taps1 < 1 || taps2 < 1) fails.push('both friends tap the balloon');
  // X leaves the game part way, and she walks again
  await tap(page, 'KeyX', 60, 600);
  const left = await state(page);
  if (left.m || left.mode === 'mini') fails.push(`X leaves Keepy Uppy (mode ${left.mode})`);
  // a story line that waited for the game may come first: read it, then play goes on
  await advanceToPlay(page, 30000);
  const out = await state(page);
  await pic(page, 'keepy-9-after-x');
  await page.keyboard.down('ArrowLeft');
  await sleep(700);
  await page.keyboard.up('ArrowLeft');
  const moved = await state(page);
  if (Math.abs(moved.x - out.x) < 0.5) fails.push('she walks after leaving Keepy Uppy');
  console.log(`  after X: mode ${out.mode}, walked ${(moved.x - out.x).toFixed(2)} tiles`);
  return fails;
}

async function parcels(page: Page): Promise<string[]> {
  const fails: string[] = [];
  await debug(page, 'tp', 'in_post');
  await sleep(600);
  for (const x of [8, 9]) {
    await page.evaluate((px) => {
      const g = (window as any).__game.g;
      g.s.x = px + 0.5;
      g.s.y = 2.5;
      g.rt.px = g.s.x;
      g.rt.py = g.s.y;
      g.s.dir = 'up';
    }, x);
    await sleep(500);
    await pic(page, `parcel-${x}-before`);
    const gems = await page.evaluate(() => (window as any).__game.g.s.emeralds as number);
    await tap(page, 'Space', 60, 400);
    await pic(page, `parcel-${x}-opened`);
    const after = await page.evaluate(() => (window as any).__game.g.s.emeralds as number);
    console.log(`  parcel ${x}: emeralds ${gems} to ${after}`);
    if (after <= gems) fails.push(`parcel at ${x},1 opens`);
    for (let i = 0; i < 6 && (await state(page)).mode !== 'play'; i++) await tap(page, 'Space', 60, 300);
  }
  return fails;
}

/** The spots round her home: [name, x, y] tile centres for the camera. */
const SPOTS: [string, number, number][] = [
  ['door', 75, 77],
  ['posts', 85, 75],
  ['garden', 86, 71],
  ['toybox', 62, 73],
  ['wellside', 66, 76],
  ['square', 80, 67],
];

async function home(page: Page): Promise<void> {
  // the home chapters under way: the game posts and the guests are out
  if (!SAVE) {
    await debug(page, 'finish', 'ch1');
    await debug(page, 'flag', 'day2');
  }
  for (let i = 0; i < 20 && (await state(page)).mode !== 'play'; i++) await tap(page, 'Space', 60, 300);
  for (const [when, t] of [
    ['morning', 90],
    ['afternoon', 420],
  ] as [string, number][]) {
    await advanceToPlay(page, 30000);
    await debug(page, 'time', t);
    for (const [name, x, y] of SPOTS) {
      await page.evaluate(
        ([px, py]) => {
          const g = (window as any).__game.g;
          if (g.s.area !== 'island') g.s.area = 'island';
          g.s.x = px + 0.5;
          g.s.y = py + 0.5;
          g.rt.px = g.s.x;
          g.rt.py = g.s.y;
        },
        [x, y],
      );
      await sleep(400);
      await advanceToPlay(page, 30000);
      await sleep(2000);
      await pic(page, `home-${name}-${when}-${TAG}`);
    }
  }
}

const run = await launch('chromium', { width: 1920, height: 1080, label: 'Test run' });
const fails: string[] = [];
try {
  const { page } = run;
  if (SAVE) {
    const text = readFileSync(SAVE, 'utf8');
    await page.addInitScript((t: string) => {
      if (sessionStorage.getItem('pt88')) return;
      sessionStorage.setItem('pt88', '1');
      localStorage.setItem('ws_save_1', t);
      localStorage.setItem('ws_slot', '1');
    }, text);
  }
  await openTitle(page, URL);
  if (SAVE) {
    await waitTitleMenu(page);
    await tap(page, 'Space');
    await waitFor(
      page,
      () => !!(window as any).__game?.g && String((window as any).__game.scene).includes('World'),
      'the world',
    );
  } else await startNewGame(page, 'ellie');
  await advanceToPlay(page);
  await page.evaluate(() => {
    const g = (window as any).__game.g;
    g.rt.mobs.length = 0;
  });
  if (!ONLY || ONLY === 'parcels') fails.push(...(await parcels(page)));
  if (!ONLY || ONLY === 'keepy') fails.push(...(await keepy(page)));
  if (!ONLY || ONLY === 'home') await home(page);
} finally {
  await run.close();
}
console.log(fails.length ? `PLAYTEST88 FAIL: ${fails.join('; ')}` : 'PLAYTEST88 OK');
process.exit(fails.length ? 1 : 0);
