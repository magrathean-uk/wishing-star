// With WS_HOME_URL set to an ordinary local preview, run the roster-required build with node tools/bot/transfer-proof.ts --dist <folder>
import assert from 'node:assert/strict';
import { chromium, type Page } from '@playwright/test';
import { newGame } from '../../src/core/state.ts';
import { serialize } from '../../src/core/save.ts';
import { content } from '../../src/data/content.ts';
import { startPlayers } from './players-server.ts';
import { itIsMe, tap, sleep, waitTitleMenu } from './lib.ts';

const dist = process.argv[process.argv.indexOf('--dist') + 1];
if (!process.argv.includes('--dist') || !dist) throw new Error('Pass a hosted build with --dist');
const port = Number(process.env.WS_TEST_PORT || 49732);
const url = `http://127.0.0.1:${port}/`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
function game(day: number) {
  const g = newGame(content, { hero: 'koala', seed: 47 });
  g.s.day = day;
  g.s.emeralds = 31;
  g.s.shards = 2;
  g.s.bag[0] = { id: 'cookie', n: 5 };
  g.s.quests.ch1 = { step: 2, n: 0, done: false };
  return serialize(g);
}
const original = game(14);
async function mode(page: Page, want: string) {
  await page.waitForFunction((w) => (window as any).__game?.game.scene.getScene('Title')?.mode === w, want, {
    timeout: 25000,
  });
  await sleep(300);
}
async function signIn(page: Page, pass: string, row = 0) {
  await page.goto(url);
  await mode(page, 'who');
  if (row) await tap(page, 'ArrowDown');
  await tap(page, 'Space', 100, 350);
  await page.keyboard.type(pass, { delay: 90 });
  await tap(page, 'Enter');
}
async function offered(page: Page, slot: number) {
  await mode(page, 'carry');
  assert.equal(await page.evaluate(() => (window as any).__game.game.scene.getScene('Title').carrySlot), slot);
}
async function untouched(page: Page) {
  assert.deepEqual(
    await page.evaluate(() => ['ws_pl_hero_offered', 'ws_pl_hero'].map((k) => localStorage.getItem(k))),
    [null, null],
  );
}
function match(value: string, expected = original) {
  for (const field of ['hero', 'day', 'shards', 'emeralds', 'bag', 'quests', 'area'])
    assert.deepEqual(JSON.parse(value)[field], JSON.parse(expected)[field], field);
}
async function verify(page: Page, expected = original) {
  await mode(page, 'menu');
  match(await page.evaluate(() => localStorage.getItem('ws_pl_hero') ?? '{}'), expected);
}
async function fixture(slot: number) {
  const { stop, pw } = await startPlayers(dist, port);
  const page = await (await browser.newContext()).newPage();
  const key = 'ws_save_' + slot;
  try {
    await page.goto(url);
    await mode(page, 'who');
    await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [key, original]);
    await signIn(page, pw.hero!);
    await offered(page, slot);
    console.log('offered single slot', slot);
    if (slot === 1) {
      // The player declines the transfer.
      await tap(page, 'Escape');
      await mode(page, 'menu');
      assert.equal(await page.evaluate(() => localStorage.getItem('ws_pl_hero_offered')), '1');
      await page.reload();
      await itIsMe(page);
      await mode(page, 'menu');
      assert.equal(await page.evaluate(() => localStorage.getItem('ws_pl_hero')), null);
      console.log('explicit refusal retained');
    } else if (slot === 2) {
      // Concurrent player starts with an empty server and wins the race.
      const other = await browser.newPage();
      await other.goto(url);
      await mode(other, 'who');
      await other.evaluate((v) => localStorage.setItem('ws_save_1', v), game(26));
      await signIn(other, pw.hero!);
      await offered(other, 1);
      const put = other.waitForResponse((r) => r.url().endsWith('/api/save') && r.request().method() === 'PUT');
      await tap(other, 'Space');
      assert((await put).ok());
      await verify(other, game(26));
      await tap(page, 'Space');
      await mode(page, 'nogame');
      await untouched(page);
      await page.reload();
      await itIsMe(page);
      await verify(page, game(26));
      await other.close();
      console.log('concurrent winner retained');
    } else {
      await page.evaluate((v) => {
        localStorage.setItem('ws_save_1', v);
        localStorage.setItem('ws_save_2', 'damaged');
        localStorage.setItem('ws_slot', '3');
      }, game(3));
      await page.reload();
      await itIsMe(page);
      await offered(page, 3);
      const peer = await page.context().newPage();
      await peer.goto(url + 'robots.txt');
      await peer.evaluate(() => {
        void navigator.locks.request(
          'wishing-star-save:ws_pl_hero',
          () =>
            new Promise<void>(() => {
              (window as any).held = true;
            }),
        );
      });
      await peer.waitForFunction(() => (window as any).held);
      await tap(page, 'Space');
      await mode(page, 'nogame');
      await untouched(page);
      await peer.close();
      await tap(page, 'Space');
      await offered(page, 3);
      console.log('lease loss left offer retryable');
      await page.evaluate(() => localStorage.removeItem('ws_save_3'));
      await tap(page, 'Space');
      await mode(page, 'nogame');
      await untouched(page);
      await page.evaluate((v) => localStorage.setItem('ws_save_3', v), original);
      await page.reload();
      await itIsMe(page);
      await offered(page, 3);
      await page.evaluate(() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === 'ws_pl_hero') throw new DOMException('Quota', 'QuotaExceededError');
          write.call(this, k, v);
        };
      });
      await tap(page, 'Space');
      await mode(page, 'nogame');
      await untouched(page);
      await page.reload();
      await itIsMe(page);
      await offered(page, 3);
      console.log('missing source and quota denial retained offer');
      let release!: () => void;
      const delayed = new Promise<void>((done) => {
        release = done;
      });
      await page.route(
        '**/api/save',
        async (route) => {
          await delayed;
          await route.continue();
        },
        { times: 1 },
      );
      const request = page.waitForRequest('**/api/save');
      await tap(page, 'Space');
      await request;
      await tap(page, 'Escape');
      release();
      await offered(page, 3);
      await sleep(700);
      await untouched(page);
      await page.reload();
      await itIsMe(page);
      await offered(page, 3);
      console.log('late reply ignored after cancellation');
      // Model another tab switching the remembered account while the prompt is open.
      await page.evaluate(() => {
        localStorage.setItem('ws_player', 'p1');
        localStorage.removeItem('ws_token');
      });
      await tap(page, 'Space');
      await mode(page, 'nogame');
      await untouched(page);
      await page.evaluate(() => localStorage.removeItem('ws_player'));
      await signIn(page, pw.hero!);
      await offered(page, 3);
      console.log('changed account prevented transfer');
      let replies = 0;
      await page.route('**/api/save', async (route) => {
        if (route.request().method() !== 'PUT') return route.continue();
        const r = await route.fetch();
        assert(r.ok());
        replies++;
        await route.abort();
      });
      await tap(page, 'Space');
      await verify(page);
      for (let i = 0; i < 40 && !replies; i++) await sleep(100);
      assert(replies > 0);
      await page.unroute('**/api/save');
      await page.reload();
      await itIsMe(page);
      await verify(page);
      const other = await browser.newPage();
      await signIn(other, pw.hero!);
      await verify(other);
      await other.close();
      const guest = await browser.newPage();
      await signIn(guest, pw.p1!, 1);
      await mode(guest, 'menu');
      assert.equal(await guest.evaluate(() => localStorage.getItem('ws_pl_p1')), null);
      assert.equal(await guest.evaluate(() => (window as any).__game.game.scene.getScene('Title').items[0]), 'Play');
      await guest.close();
      console.log('accepted upload with lost reply recovered on both profiles, guest empty');
    }
    const retained = await page.evaluate((k) => localStorage.getItem(k), key);
    assert.equal(retained, original);
    if (slot === 3) {
      const home = await browser.newPage();
      const preview = process.env.WS_HOME_URL;
      if (!preview || new URL(preview).hostname !== '127.0.0.1')
        throw new Error('Set WS_HOME_URL to a local ordinary preview');
      await home.addInitScript((v) => {
        localStorage.setItem('ws_slot', '3');
        localStorage.setItem('ws_save_3', v);
      }, retained);
      await home.goto(preview);
      // (the mode says 'menu' before the page has started, and a key pressed then is lost)
      await waitTitleMenu(home);
      await tap(home, 'Space', 120);
      await home.waitForFunction(() => (window as any).__game?.g?.s.day === 14);
      const state = await home.evaluate(() => (window as any).__game.g.s);
      assert.equal(state.emeralds, 31);
      assert.equal(state.bag[0].n, 5);
      await home.close();
      console.log('source opened in home mode');
    }
  } finally {
    await page.context().close();
    await stop();
  }
}
try {
  for (const n of [1, 2, 3]) await fixture(n);
  console.log('TRANSFER PASS');
} finally {
  await browser.close();
}
