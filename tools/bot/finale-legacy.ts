// Synthetic v2-shaped completed save. This is a migration probe, not an original historical save.
import { chromium } from '@playwright/test';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { serialize } from '../../src/core/save.ts';
import { openTitle, sleep, tap, waitFor } from './lib.ts';

const url = process.argv[process.argv.indexOf('--url') + 1];
if (!url?.startsWith('http://127.0.0.1:')) throw new Error('Pass an isolated localhost --url');
const g = newGame(content, { seed: 7, hero: 'ellie' });
g.s.quests.finale = { step: content.quests.finale!.steps.length, n: 0, done: true, times: 1 };
g.s.emeralds = 30;
g.s.flags.postgame = 1;
g.s.flags.tree_lit = 1;
g.s.letters.push('dad_finale');
const friends = Object.keys(content.chars)
  .filter((id) => id !== 'ellie' && content.chars[id]!.role === 'walker')
  .slice(0, 5);
g.s.flags.photo = 1;
friends.forEach((id, i) => {
  g.s.flags[`photo:${i}:${id}`] = 1;
});
const raw = JSON.parse(serialize(g));
raw.v = 2;
delete raw.cs;
delete raw.photos;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
let ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript((json: string) => {
  localStorage.setItem('ws_save_1', json);
  localStorage.setItem('ws_slot', '1');
}, JSON.stringify(raw));
try {
  for (let run = 0; run < 2; run++) {
    const page = await ctx.newPage();
    await openTitle(page, url);
    for (let i = 0; i < 30 && !(await page.evaluate(() => !!(window as any).__game?.g)); i++)
      await tap(page, 'Space', 60, 400);
    await waitFor(page, () => !!(window as any).__game?.g, 'loaded game', 15000);
    await sleep(1000);
    const state = await page.evaluate(() => {
      const game = (window as any).__game;
      const s = game.g.s;
      return {
        emeralds: s.emeralds,
        lit: s.flags.tree_lit,
        postgame: s.flags.postgame,
        pending: s.flags.finalePending,
        finale: s.quests.finale,
        present: s.quests.sq_tree_present,
        photo: s.photos.pictures.great_tree,
        letter:
          s.letters.filter((id: string) => id === 'dad_finale').length +
          s.inbox.filter((id: string) => id === 'dad_finale').length,
        overlay: game.game.scene.getScene('UI').overlay?.constructor.name,
      };
    });
    if (
      state.emeralds !== 30 ||
      !state.lit ||
      !state.postgame ||
      state.pending ||
      !state.finale.done ||
      state.finale.times !== 1 ||
      !state.present ||
      JSON.stringify(state.photo) !== JSON.stringify(['ellie', ...friends]) ||
      state.letter !== 1 ||
      state.overlay === 'FinaleMenu'
    )
      throw new Error(`legacy mismatch ${JSON.stringify(state)}`);
    console.log('PASS synthetic v2 postgame load', run + 1, JSON.stringify(state));
    await page.close();
    const retained = await ctx.storageState();
    await ctx.close();
    ctx = await browser.newContext({ storageState: retained, viewport: { width: 1280, height: 720 } });
  }
} finally {
  await ctx.close();
  await browser.close();
}
