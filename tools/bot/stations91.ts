// Package 91 (D113): headless proof shots of the stations made easy to board. Three stations with their cleared
// ground and the "Take the train" prompt, the spade in hand at Sandy Bay (all sand) where Space now opens the
// station list and she boards, and the same prompt on a touch screen.
// Run: node tools/bot/stations91.ts --url http://127.0.0.1:<port>/ --out <dir>
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { advanceToPlay, debug, launch, openTitle, sleep, startNewGame, tap, waitFor } from './lib.ts';

const args = process.argv.slice(2);
const arg = (k: string, d = '') => {
  const i = args.indexOf(k);
  return i >= 0 ? (args[i + 1] ?? d) : d;
};
const URL = arg('--url', 'http://127.0.0.1:4291/');
const OUT = resolve(arg('--out', 'test-results/91'));
mkdirSync(OUT, { recursive: true });
const BRIDGES = ['site_north_bridge', 'site_east_bridge', 'slinky_bridge', 'site_footbridge', 'site_raft'];

const pic = async (page: Page, name: string) => {
  await page.screenshot({ path: resolve(OUT, `${name}.png`) });
  console.log(`  shot ${name}.png`);
};

/** Stand on a station's platform tile `i` (0 = the end away from the sign), facing `dir`; daytime, no mobs. */
async function onPlatform(page: Page, id: string, i: number, dir: string): Promise<void> {
  await page.evaluate(
    ([sid, k, d]) => {
      const g = (window as any).__game.g;
      const st = g.c.railway.stations.find((s: any) => s.id === sid);
      const h = st.plat.w > 1;
      const near = h ? st.sx > st.plat.x : st.sy > st.plat.y;
      const n = (h ? st.plat.w : st.plat.h) - 1;
      const j = near ? (k as number) : n - (k as number);
      g.s.area = 'island';
      g.s.x = g.rt.px = st.plat.x + (h ? j : 0) + 0.5;
      g.s.y = g.rt.py = st.plat.y + (h ? 0 : j) + 0.5;
      g.s.dir = d;
      g.s.time = 0.35;
      g.rt.dirty = true;
      g.rt.spawnT = 1e9;
      for (const m of g.rt.mobs) m.gone = true;
    },
    [id, i, dir] as [string, number, string],
  );
  await sleep(1500);
}

const hint = (page: Page) => page.evaluate(() => (window as any).__game.g.rt.hint as string);

async function setUp(page: Page): Promise<void> {
  await openTitle(page, URL);
  await startNewGame(page, 'ellie');
  await advanceToPlay(page, 120000);
  await page.evaluate((fl) => {
    const g = (window as any).__game.g;
    for (const id in g.s.quests) g.s.quests[id].done = true;
    g.s.tracked = '';
    for (const f of fl) g.s.flags[f] = 1;
  }, BRIDGES);
  await debug(page, 'give', 'wood_spade');
  await debug(page, 'give', 'fishing_rod');
  // the spade in her hand: its hotbar slot chosen
  await page.evaluate(() => {
    const g = (window as any).__game.g;
    const i = g.s.bag.findIndex((sl: any) => sl?.id === 'wood_spade');
    if (i >= 0 && i < 8) g.s.hot = i;
  });
  await debug(page, 'tp', 'sign_home');
  await sleep(1500);
}

async function main(): Promise<void> {
  const fails: string[] = [];
  const L = await launch('chromium', { width: 1920, height: 1080 });
  const page = L.page;
  try {
    await setUp(page);
    // three stations, their cleared ground, the prompt
    for (const [id, dir, name] of [
      ['home', 'left', '01-home-cleared-prompt'],
      ['heeler', 'down', '02-heeler-cleared-prompt'],
      ['forest', 'left', '03-forest-cleared-prompt'],
    ] as const) {
      await onPlatform(page, id, 0, dir);
      const h = await hint(page);
      if (h !== 'train') fails.push(`${id}: the prompt is "${h}", not the train`);
      await pic(page, name);
    }
    // Sandy Bay is all sand: spade in hand, facing the sand, on the far end of the platform from the sign
    await onPlatform(page, 'bay', 0, 'down');
    let h = await hint(page);
    if (h !== 'train') fails.push(`bay with the spade: the prompt is "${h}", not the train`);
    await pic(page, '04-bay-spade-prompt');
    await tap(page, 'Space', 60, 900);
    const picker = await page.evaluate(() => !!(window as any).__game.game.scene.getScene('UI')?.overlay?.stops);
    if (!picker) fails.push('bay with the spade: Space did not open the station list');
    await pic(page, '05-bay-spade-station-list');
    await tap(page, 'ArrowRight', 60, 250);
    await tap(page, 'Space', 60, 300);
    await waitFor(page, () => (window as any).__game.g.rt.train?.phase === 'on', 'climbing in', 8000);
    await sleep(250);
    await pic(page, '06-bay-spade-boarding');
    await waitFor(page, () => (window as any).__game.g.rt.train?.phase === 'ride', 'riding', 5000);
    await page.keyboard.down('KeyX');
    await sleep(1400);
    await page.keyboard.up('KeyX');
    await waitFor(page, () => !(window as any).__game.g.rt.train, 'off the train', 8000);
    // a step off the platform the spade digs again
    await onPlatform(page, 'bay', 1, 'down');
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      g.s.y = g.rt.py = g.s.y + 2;
    });
    await sleep(600);
    h = await hint(page);
    if (h !== 'dig' && h !== 'pick') fails.push(`off the bay platform the prompt is "${h}", not dig`);
    await pic(page, '07-bay-off-platform-digs');
    const errs = await page.evaluate(() => (window as any).__game.errors as string[]);
    if (errs.length) fails.push(`page errors: ${errs.join(' | ')}`);
  } catch (e) {
    fails.push(String(e));
    await pic(page, 'zz-failure').catch(() => undefined);
  } finally {
    await L.close();
  }
  // the same prompt on a touch screen
  const T = await launch('chromium', { width: 1280, height: 800, touch: true });
  try {
    await setUp(T.page);
    // a touch on the screen shows the touch buttons (an empty spot, so she does not walk)
    await T.page.touchscreen.tap(640, 140);
    await onPlatform(T.page, 'town', 0, 'right');
    const h = await hint(T.page);
    if (h !== 'train') fails.push(`touch: the prompt is "${h}", not the train`);
    await pic(T.page, '08-town-touch-prompt');
  } catch (e) {
    fails.push(`touch: ${String(e)}`);
    await pic(T.page, 'zz-touch-failure').catch(() => undefined);
  } finally {
    await T.close();
  }
  if (fails.length) {
    console.log(`STATIONS91 FAIL\n  ${fails.join('\n  ')}`);
    process.exit(1);
  }
  console.log('STATIONS91 OK');
}

await main();
