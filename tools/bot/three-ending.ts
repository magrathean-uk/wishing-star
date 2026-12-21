// A real day at the end of the story, saved by the same solver used by
// story:3d. Load it through the title in a fresh browser profile. After
// loading the only input to the game is the keyboard.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { content } from '../../src/data/content.ts';
import { newGame } from '../../src/core/state.ts';
import { serialize } from '../../src/core/save.ts';
import { Bot } from '../check/planner.ts';
import { RESULTS, quietPlayback } from './lib.ts';

const arg = process.argv.indexOf('--url');
const apple = process.argv.includes('--webkit');
const quick = process.argv.includes('--reuse');
const reduced = process.argv.includes('--reduced');
const root = join(RESULTS, 'three');
const folder = join(root, 'ending-' + (apple ? 'webkit' : 'chrome') + (reduced ? '-reduced' : ''));
await mkdir(folder, { recursive: true });
const file = join(root, 'last-climb.json');
function solve() {
  const g = newGame(content, { hero: 'ellie', xmas: true, seed: 20261225 });
  const last = content.quests.finale!.steps.length - 1;
  const bot = new Bot(g, { run: 1, maxSteps: 60 * 60 * 60 * 14, stop: () => g.s.quests.finale?.step === last });
  bot.run();
  assert.equal(bot.stuck, null);
  assert.equal(g.s.quests.finale?.step, last);
  assert.equal(g.s.shards, 7);
  assert(!g.s.flags.tree_lit);
  console.log('Reached the last climb after', g.s.ticks, 'game ticks.');
  return serialize(g);
}
const save = quick ? await readFile(file, 'utf8') : solve();
if (!quick) await writeFile(file, save);
const server =
  arg < 0
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base = server?.resolvedUrls?.local[0] ?? process.argv[arg + 1]!;
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
declare const __game: {
  g: Game;
  scene: string;
  errors: string[];
  perf(): { actors: number };
  game: { scene: { getScene(name: string): { overlay?: { phase?: string } } } };
};
try {
  const page = await browser.newPage({
    viewport: apple ? { width: 1024, height: 768 } : { width: 1440, height: 810 },
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await page.addInitScript(quietPlayback);
  const errors: string[] = [];
  // In software WebGL the scene clock can run slower than wall time.
  // Still wait for every line and actor group, including the last word.
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
  });
  await page.addInitScript((json) => {
    if (localStorage.getItem('ws_3d_save_1') === null) {
      localStorage.setItem('ws_3d_save_1', json);
      localStorage.setItem('ws_3d_christmas', 'on');
    }
  }, save);
  const snap = (name: string) => page.screenshot({ path: join(folder, name + '.png') });
  const key = async (code: string = 'Space') => {
    await page.keyboard.down(code);
    await page.waitForTimeout(71);
    await page.keyboard.up(code);
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    await page.waitForTimeout(107);
  };
  const resume = async () => {
    await page.waitForFunction(() => '__game' in window && __game.scene.includes('Title'));
    await page.waitForTimeout(850);
    await key();
    await page.waitForFunction(() => __game.scene.includes('UI'));
  };
  try {
    await page.goto(base);
    await resume();
    await page.waitForFunction(() => __game.g.rt.cut?.id === 'finale');
    await page.waitForTimeout(254);
    await snap('return');
    const line = async (part: string, name: string, actors: number) => {
      await page.waitForFunction((p) => {
        const t = __game.g.rt.talk;
        return t?.text.includes(p) && t.shown >= t.text.length;
      }, part);
      await page.waitForTimeout(140);
      await snap(name);
      assert.equal(await page.evaluate(() => __game.perf().actors), actors, name);
      await key();
    };
    await line('shines again', 'wishing-star', 1);
    await page.waitForTimeout(260);
    await snap('fireworks');
    await page.waitForTimeout(875);
    await snap('fireworks-2');
    if (await page.evaluate(() => __game.g.rt.concertEnabled)) {
      await page.waitForFunction(() => (__game.g.rt.cut?.concert?.entrance ?? 0) > 245);
      await snap('thanks');
      await page.waitForFunction(() => (__game.g.rt.cut?.concert?.entrance ?? 0) > 878);
      await snap('gear');
      await page.waitForFunction(() => (__game.g.rt.cut?.concert?.ticks ?? 0) > 45 && __game.perf().actors === 4);
      await snap('concert');
      await key('Space');
      await page.waitForFunction(() => __game.g.rt.cut?.concert?.song === 1 && __game.g.rt.cut.concert.ticks > 27);
      await snap('concert-2');
      await key('Space');
      await page.waitForFunction(() => __game.g.rt.cut?.concert?.song === 2 && __game.g.rt.cut.concert.ticks > 27);
      await snap('concert-3');
      await key('KeyX');
    }
    await line('sausages', 'first', 4);
    await line('parties', 'second', 5);
    const wave = async (mark: string, actors: number) => {
      await page.waitForFunction((place) => {
        const g = __game.g,
          p = g.c.areas.island!.places[place]!,
          cam = g.rt.cut?.cam;
        return cam && p.x + 0.5 === cam.x && p.y + 0.5 === cam.y;
      }, 'party_' + mark);
      await page.waitForTimeout(365);
      await snap('wave-' + mark);
      assert.equal(await page.evaluate(() => __game.perf().actors), actors);
    };
    await wave('4', 5);
    await line('space!', 'fourth', 5);
    await wave('6', 6);
    await wave('7', 6);
    await wave('3', 5);
    console.log('All seven visiting groups visible.');
    await page.waitForFunction(() => !!__game.g.rt.cut?.actors.creeper_king);
    await page.waitForTimeout(2115);
    await snap('arrival');
    await line('Am I late', 'king', 1);
    await line('Count with us', 'mum', 2);
    await page.waitForTimeout(944);
    await snap('confetti');
    await line('confetti', 'puff', 2);
    await line('so proud', 'dad', 3);
    const phase = () => page.evaluate(() => __game.game.scene.getScene('UI').overlay?.phase);
    await page.waitForFunction(() => __game.game.scene.getScene('UI').overlay?.phase === 'letter');
    await snap('letter');
    for (let i = 0; i < 12 && (await phase()) === 'letter'; i++) await key();
    assert.equal(await phase(), 'photo');
    await page.waitForTimeout(500);
    await snap('choose');
    for (let i = 0; i < 5; i++) {
      if (i) await key('ArrowRight');
      await key();
    }
    await page.waitForFunction(() => __game.g.s.photos.pictures.great_tree?.length === 6);
    await page.waitForTimeout(1207);
    await snap('print');
    await key();
    await page.waitForFunction(() => __game.game.scene.getScene('UI').overlay?.phase === 'credits');
    await key();
    await snap('credits');
    await key();
    await page.waitForFunction(() => !__game.g.s.flags.finalePending);
    await page.waitForTimeout(855);
    await snap('free-play');
    const check = () =>
      page.evaluate(() => {
        const { s } = __game.g;
        return {
          done: s.quests.finale?.done,
          lit: !!s.flags.tree_lit,
          presents: !!s.flags.presents,
          post: !!s.flags.postgame,
          photo: s.photos.pictures.great_tree,
        };
      });
    const result = await check();
    assert(result.done && result.lit && result.presents && result.post);
    assert(result.photo?.length === 6 && new Set(result.photo).size === 6);
    assert.deepEqual(await page.evaluate(() => __game.errors), []);
    await page.reload();
    await resume();
    await page.waitForTimeout(1347);
    await snap('reload');
    assert.deepEqual(await check(), result);
    assert.deepEqual(await page.evaluate(() => __game.errors), []);
    assert.deepEqual(errors, []);
    console.log('Letter, five friends, group portrait, credits and reload passed.');
  } catch (e) {
    await snap('failure');
    console.error(
      errors.slice(0, 3),
      await page
        .evaluate(() => {
          const { s, rt } = __game.g;
          return {
            area: s.area,
            mode: rt.mode,
            step: s.quests.finale?.step,
            cut: rt.cut?.id,
            line: rt.talk?.text,
            shown: rt.talk?.shown,
            phase: __game.game.scene.getScene('UI').overlay?.phase,
          };
        })
        .catch(() => null),
    );
    throw e;
  }
} finally {
  await browser.close();
  await server?.close();
}
