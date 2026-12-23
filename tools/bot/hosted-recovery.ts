// Run against the built roster-required game. Use only disposable profiles and a synthetic server.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { serialize } from '../../src/core/save.ts';
import { startPlayers } from './players-server.ts';
import { itIsMe, tap, sleep } from './lib.ts';

const dist = process.argv[process.argv.indexOf('--dist') + 1];
if (!dist || !process.argv.includes('--dist')) throw new Error('Pass --dist <roster-required build>');
const port = Number(process.env.WS_TEST_PORT || 49734);
const url = `http://127.0.0.1:${port}/`;
const { pw, stop, work } = await startPlayers(dist, port);
const server = () => JSON.parse(readFileSync(join(work, 'data/saves/hero.json'), 'utf8')).save;
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const page = await browser.newPage({ reducedMotion: 'reduce' });
const mode = async (p: Page, want: string) => {
  // Title starts in 'menu' before the scene has run create() and reconciled the player's slot.
  await p.waitForFunction((t) => {
    const scenes = (window as any).__game?.game.scene;
    return scenes?.isActive('Title') && scenes.getScene('Title')?.mode === t;
  }, want);
  await sleep(450);
};
async function login(p: Page) {
  await mode(p, 'who');
  await tap(p, 'Space', 120, 350);
  await p.keyboard.type(pw.hero!, { delay: 90 });
  await tap(p, 'Enter');
}
async function play(day: number) {
  await mode(page, 'menu');
  await tap(page, 'Space', 120, 400);
  await page.waitForFunction(() => {
    const g = (window as any).__game.g;
    return g && g.rt.mode === 'play' && !g.rt.cut && !g.rt.talk && !g.rt.card;
  });
  await sleep(800);
  assert.equal(await page.evaluate(() => (window as any).__game.g.s.day), day);
}
async function checkpoint(day: number, message: string) {
  await page.evaluate((d) => {
    const s = (window as any).__game.g.s;
    s.day = d;
    s.emeralds = d + 10;
    s.bag[0] = { id: 'cookie', n: d - 10 };
  }, day);
  await tap(page, 'KeyP', 120, 500);
  await tap(page, 'ArrowDown', 120, 300);
  await tap(page, 'Space', 120, 400);
  await page.waitForFunction(
    (text) => (window as any).__game.game.scene.getScene('UI').overlay?.note?.text === text,
    message,
    { timeout: 12000 },
  );
  console.log(day, message);
  await tap(page, 'KeyP', 120, 500);
}
function verify(s: ReturnType<typeof newGame>['s'], day: number) {
  assert.equal(s.day, day);
  assert.equal(s.emeralds, day + 10);
  assert.deepEqual(s.bag[0], { id: 'cookie', n: day - 10 });
  assert.equal(s.quests.ch1?.step, 1);
}
const local = async (p: Page) => JSON.parse(await p.evaluate(() => localStorage.getItem('ws_pl_hero') ?? '{}'));
const sent: number[] = [];
try {
  const g = newGame(content, { hero: 'koala', seed: 67 });
  g.s.day = 12;
  g.s.quests.prologue = { step: 99, n: 0, done: true, day: 1 };
  g.s.quests.ch1 = { step: 1, n: 0, done: false };
  await page.goto(url);
  await page.evaluate((v) => localStorage.setItem('ws_save_2', v), serialize(g));
  await login(page);
  await mode(page, 'carry');
  await tap(page, 'Space');
  await play(12);
  await checkpoint(14, 'Saved here and synced.');
  verify(server(), 14);
  verify(await local(page), 14);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'ws_pl_hero_tmp') throw new DOMException('Synthetic quota', 'QuotaExceededError');
      set.call(this, k, v);
    };
  });
  await checkpoint(21, 'Saved online only.');
  verify(server(), 21);
  verify(await local(page), 14);
  await page.evaluate(() => {
    const real = window.fetch.bind(window);
    window.fetch = (u, init) =>
      init?.method === 'PUT' ? Promise.reject(new TypeError('Synthetic offline')) : real(u, init);
  });
  await checkpoint(22, 'No local copy yet. Try Save now.');
  verify(server(), 21);
  const winning = server();
  page.on('request', (req) => {
    if (req.method() === 'PUT' && req.url().endsWith('/api/save')) sent.push(req.postDataJSON().save.day);
  });
  await page.route('**/api/save', (route) => route.abort(), { times: 1 });
  await page.reload();
  await itIsMe(page);
  await play(14);
  await checkpoint(23, 'Saved here. Return to the title to sync.');
  verify(await local(page), 23);
  await page.reload();
  await itIsMe(page);
  await mode(page, 'menu');
  verify(await local(page), 21);
  verify(JSON.parse(await page.evaluate(() => localStorage.getItem('ws_pl_hero_fork') ?? '{}')), 23);
  assert.deepEqual(server(), winning);
  await page.reload();
  await itIsMe(page);
  await play(21);
  assert(!sent.some((day) => [14, 22, 23].includes(day)));
  await checkpoint(25, 'Saved here and synced.');
  verify(server(), 25);
  const second = await browser.newPage();
  await second.goto(url);
  await login(second);
  await mode(second, 'menu');
  verify(await local(second), 25);
  assert.deepEqual(await local(second), server());
  const final = server();
  for (let i = 0; i < 4; i++) {
    const selected = await second.evaluate(() => {
      const title = (window as any).__game.game.scene.getScene('Title');
      return title.items[title.sel];
    });
    if (selected === 'Change player') break;
    await tap(second, 'ArrowDown');
  }
  await tap(second, 'Space');
  await mode(second, 'who');
  assert.equal(await second.evaluate(() => localStorage.getItem('ws_token')), null);
  await login(second);
  await mode(second, 'menu');
  assert.deepEqual(await local(second), final);
  assert.deepEqual(server(), final);
  assert(sent.includes(25) && sent.every((day) => day === 25));
  console.log('Upload days after offline restart', sent);
  await page.route('**/api/save', (route) => route.fulfill({ status: 401, json: { error: 'login' } }));
  await checkpoint(26, 'Saved here. Sign in again to sync.');
  verify(await local(page), 26);
  verify(server(), 25);
  await tap(page, 'KeyP', 120, 500);
  assert.equal(
    await page.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay?.note?.text),
    'Saved here. Sign in again to sync.',
  );
  await page.unroute('**/api/save');
  await page.reload();
  await login(page);
  await play(26);
  await tap(page, 'KeyP', 120, 500);
  await page.waitForFunction(
    () => (window as any).__game.game.scene.getScene('UI').overlay?.note?.text === 'Saved here and synced.',
  );
  verify(server(), 26);
  assert.deepEqual(await local(page), server());
  console.log('HOSTED RECOVERY PASS including expired login and subsequent acknowledgement');
} finally {
  await browser.close();
  await stop();
}
