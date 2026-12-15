// Restore at each single approach with the normal characters present. No teleport or debug action.
// node tools/bot/approaches.ts --url http://127.0.0.1:<preview port>/
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { newGame } from '../../src/core/state.ts';
import { serialize } from '../../src/core/save.ts';
import { content } from '../../src/data/content.ts';
import { openTitle, tap, waitFor, waitTitleMenu } from './lib.ts';

const url = process.argv[process.argv.indexOf('--url') + 1];
if (!url || new URL(url).origin !== url.slice(0, -1) || new URL(url).hostname !== '127.0.0.1')
  throw new Error('Supply a local preview URL ending in /');
const cases = [
  ['boat_home', 85, 112, 'right', 0],
  ['i_puddle_1', 63, 8, 'left', 0],
  ['chest_jetty', 42, 77, 'left', 8],
  ['chest_rim', 138, 89, 'up', 10],
  ['chest_mine', 125, 9, 'up', 10],
  ['chest_falls', 99, 7, 'up', 8],
] as const;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
try {
  for (const [id, x, y, dir, reward] of cases) {
    const g = newGame(content, { hero: 'ellie', seed: 7 });
    Object.assign(g.s, { time: 650, area: 'island', x: x + 0.5, y: y + 0.5, dir });
    g.s.quests.prologue = { step: 99, n: 0, done: true, day: 1 };
    g.s.pouch.boat = 1;
    g.s.pouch.wellies = 1;
    g.s.flags.site_jetty = 1;
    for (const name of ['rim', 'mine', 'falls']) g.s.nodes['cracked_' + name] = g.s.day;
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.addInitScript((s: string) => {
      localStorage.setItem('ws_save_1', s);
      localStorage.setItem('ws_slot', '1');
    }, serialize(g));
    await openTitle(page, url);
    await waitTitleMenu(page);
    await tap(page, 'Space');
    await waitFor(
      page,
      () => {
        const game = (window as any).__game;
        return (
          game?.g?.rt.mode === 'play' &&
          !game.g.rt.cut &&
          !game.g.rt.talk &&
          !game.game.scene.getScene('World').areaHold
        );
      },
      'play',
      20000,
    );
    const read = () =>
      page.evaluate((obj) => {
        const { s, rt } = (window as any).__game.g;
        return {
          area: s.area,
          x: s.x,
          y: s.y,
          dir: s.dir,
          taken: !!s.taken[obj],
          balance: s.emeralds,
          move: rt.fun?.move,
          npcs: rt.npcs.length,
        };
      }, id);
    const before = await read();
    assert.deepEqual(
      [before.area, before.x, before.y, before.dir, before.taken],
      ['island', x + 0.5, y + 0.5, dir, false],
      id,
    );
    assert(before.npcs > 0, 'expected the populated island');
    await tap(page, 'Space', 100, 120);
    const after = await read();
    if (reward) {
      assert(after.taken, id);
      assert.equal(after.balance - before.balance, reward);
      await tap(page, 'Space', 100, 120);
      assert.equal((await read()).balance, after.balance);
    } else if (id === 'boat_home') assert.deepEqual([after.x, after.y], [64.5, 114.5]);
    else assert.equal(after.move, 'splash');
    console.log('PASS', id, before.x, before.y, before.dir, before.npcs);
    await page.close();
  }
} finally {
  await browser.close();
}
