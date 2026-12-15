// Synthetic browser probe: node tools/bot/finale-recovery.ts --url http://127.0.0.1:5191/
// Starts at the final quest objective, not the start of the story. Uses isolated local browser storage only.
import { chromium, type BrowserContext, type Page } from '@playwright/test';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { place } from '../../src/core/quests.ts';
import { serialize } from '../../src/core/save.ts';
import { openTitle, sleep, tap, waitFor } from './lib.ts';

const url = process.argv[process.argv.indexOf('--url') + 1];
if (!url?.startsWith('http://127.0.0.1:')) throw new Error('Pass an isolated localhost --url');
const g = newGame(content, { seed: 7, hero: 'ellie' });
g.s.met = Object.fromEntries(
  Object.keys(content.chars)
    .filter((id) => id !== 'ellie' && content.chars[id]!.role === 'walker')
    .slice(0, 8)
    .map((id) => [id, 1]),
);
g.s.quests.finale = { step: content.quests.finale!.steps.length - 1, n: 0, done: false };
const tree = place(g, 'great_tree')!;
Object.assign(g.s, { area: tree.area, x: tree.x + 0.5, y: tree.y + 0.5 });
const seed = serialize(g);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
let ctx: BrowserContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript((json: string) => {
  localStorage.setItem('ws_save_1', json);
  localStorage.setItem('ws_slot', '1');
}, seed);
let page!: Page;
async function enter() {
  page = await ctx.newPage();
  await openTitle(page, url!);
  for (let i = 0; i < 30 && !(await page.evaluate(() => !!(window as any).__game?.g)); i++)
    await tap(page, 'Space', 60, 400);
  await waitFor(page, () => !!(window as any).__game?.g, 'loaded game', 15000);
}
async function reopen(label: string) {
  await page.close(); // pagehide writes the real current game before the browser context is disposed
  const state = await ctx.storageState();
  await ctx.close();
  ctx = await browser.newContext({ storageState: state, viewport: { width: 1280, height: 720 } });
  await enter();
  console.log('reopened', label);
}
const phase = () => page.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay?.phase ?? '');
async function pressUntil(wanted: string, count = 100) {
  for (let i = 0; i < count && (await phase()) !== wanted; i++) await tap(page, 'Space', 60, 180);
  if ((await phase()) !== wanted) throw new Error(`expected ${wanted}, got ${await phase()}`);
}
try {
  await enter();
  await waitFor(page, () => !!(window as any).__game.g.rt.cut, 'final cut', 10000);
  await reopen('during final cut');
  await waitFor(page, () => !!(window as any).__game.g.rt.cut, 'replayed final cut', 10000);
  await pressUntil('letter', 180);
  await reopen('letter');
  await waitFor(
    page,
    () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'letter',
    'letter restored',
    15000,
  );
  await pressUntil('photo');
  await reopen('photo choice');
  await waitFor(
    page,
    () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'photo',
    'photo restored',
    15000,
  );
  for (let i = 0; i < 5; i++) {
    await tap(page, 'Space', 60, 160);
    if (i < 4) await tap(page, 'ArrowRight', 60, 160);
  }
  await waitFor(page, () => !!(window as any).__game.g.s.photos.pictures.great_tree, 'photo saved in game', 5000);
  await reopen('photo submission');
  await waitFor(
    page,
    () => ['snap', 'credits'].includes((window as any).__game.game.scene.getScene('UI').overlay?.phase),
    'snap restored',
    15000,
  );
  await waitFor(
    page,
    () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'credits',
    'credits',
    10000,
  );
  await reopen('credits');
  await waitFor(
    page,
    () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'credits',
    'credits restored',
    15000,
  );
  for (let i = 0; i < 4 && (await phase()); i++) await tap(page, 'Space', 60, 300);
  await sleep(500);
  const s = await page.evaluate(() => {
    const s = (window as any).__game.g.s;
    return {
      emeralds: s.emeralds,
      postgame: s.flags.postgame,
      pending: s.flags.finalePending,
      photo: s.photos.pictures.great_tree,
      present: s.quests.sq_tree_present,
      letter:
        s.inbox.filter((x: string) => x === 'dad_finale').length +
        s.letters.filter((x: string) => x === 'dad_finale').length,
    };
  });
  if (s.emeralds !== 30 || !s.postgame || s.pending || s.photo?.length !== 6 || !s.present || s.letter !== 1)
    throw new Error(`postgame mismatch: ${JSON.stringify(s)}`);
  await reopen('postgame');
  const restored = await page.evaluate(() => {
    const s = (window as any).__game.g.s;
    return {
      emeralds: s.emeralds,
      pending: s.flags.finalePending,
      photo: s.photos.pictures.great_tree,
      present: s.quests.sq_tree_present,
    };
  });
  if (restored.emeralds !== 30 || restored.pending || restored.photo?.length !== 6 || !restored.present)
    throw new Error(`reopen mismatch: ${JSON.stringify(restored)}`);
  if (restored.present.step !== 1) throw new Error('lamp pickup did not persist');
  // Move the synthetic player home and use the real placement rule; this does not test walking the route.
  const placed = await page.evaluate(async () => {
    const heroPath = '/src/core/hero.ts';
    const buildPath = '/src/core/build.ts';
    const { enterArea } = await import(/* @vite-ignore */ heroPath);
    const { placeItem } = await import(/* @vite-ignore */ buildPath);
    const game = (window as any).__game.g;
    enterArea(game, 'cottage', 5.5, 5.5, 'down');
    for (let y = 1; y < game.c.areas.cottage.h - 1; y++)
      for (let x = 1; x < game.c.areas.cottage.w - 1; x++) if (placeItem(game, 'star_lamp', x, y)) return true;
    return false;
  });
  if (!placed) throw new Error('could not place the lamp');
  await waitFor(
    page,
    () => !!(window as any).__game.g.s.quests.sq_tree_present?.done,
    'present quest completion',
    10000,
  );
  await reopen('lamp placed');
  const completed = await page.evaluate(() => {
    const s = (window as any).__game.g.s;
    return {
      done: s.quests.sq_tree_present?.done,
      emeralds: s.emeralds,
      lamps: s.placed.filter((p: any) => p.item === 'star_lamp').length,
    };
  });
  if (!completed.done || completed.emeralds !== 40 || completed.lamps !== 1)
    throw new Error(`lamp completion mismatch: ${JSON.stringify(completed)}`);
  console.log(
    'PASS final objective, cut interruption, letter, photo, credits and lamp quest',
    JSON.stringify(completed),
  );
} finally {
  await ctx.close();
  await browser.close();
}
