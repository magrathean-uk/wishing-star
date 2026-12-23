// Exercise the actual pause and export controls, using only local previews
// and disposable games. --home <ordinary URL> or --dist <roster build>.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { startPlayers } from './players-server.ts';
import { openTitle, pressesToWalk, sleep, startNewGame, tap, waitTitleMenu } from './lib.ts';

const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const home = arg('--home');
if (home && new URL(home).hostname !== '127.0.0.1') throw Error('Use a local preview');
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const key = 'ws_save_1';
const errors: string[] = [];
function watch(p: Page) {
  p.on('pageerror', (e) => errors.push(e.message));
}
async function limit(p: Page, saveKey: string) {
  watch(p);
  await p.addInitScript((k) => {
    const w = window as any;
    w.quota = sessionStorage.getItem('test-space-free') !== 'yes';
    w.rejected = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (w.quota && name === k + '_tmp') {
        w.rejected++;
        throw new DOMException('Synthetic full storage', 'QuotaExceededError');
      }
      set.call(this, name, value);
    };
  }, saveKey);
}
const quota = (p: Page, on: boolean) =>
  p.evaluate((v) => {
    (window as any).quota = v;
    sessionStorage.setItem('test-space-free', v ? 'no' : 'yes');
  }, on);
const persisted = (p: Page, k = key) => p.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null'), k);
const mark = (p: Page, day: number) =>
  p.evaluate((d) => {
    const s = (window as any).__game.g.s;
    s.day = d;
    // A normal new day initialises this even before any quests can be offered.
    s.counts['offers:' + d] ??= 0;
    s.emeralds = d + 30;
    s.bag[0] = { id: 'cookie', n: d - 10 };
  }, day);
function check(s: any, day: number) {
  assert.equal(s?.day, day);
  assert.equal(s.emeralds, day + 30);
  assert.deepEqual(s.bag[0], { id: 'cookie', n: day - 10 });
  assert(s.quests.prologue);
}
async function pause(p: Page, touch = false) {
  if (touch && !(await p.locator('#touch .row [data-key="KeyP"]').isVisible())) {
    await p.touchscreen.tap(20, 20);
    await sleep(300);
  }
  if (touch) await p.locator('#touch .row [data-key="KeyP"]').tap();
  else await tap(p, 'KeyP', 110, 350);
  await p.waitForFunction(() => (window as any).__game.game.scene.getScene('UI').overlay?.mode === 'main');
  await sleep(300);
}
async function resume(p: Page, touch = false) {
  if (touch) await p.locator('#touch .x').tap();
  else await tap(p, 'KeyP', 110, 350);
  await p.waitForFunction(() => !(window as any).__game.game.scene.getScene('UI').overlay);
  await sleep(200);
}
async function opening(p: Page) {
  await startNewGame(p);
  // The first frame can look walkable just before reaching the opening cut.
  await p.waitForFunction(() => (window as any).__game.g.s.quests.prologue?.step >= 1);
  await pressesToWalk(p);
}
async function save(p: Page, touch = false) {
  if (touch) {
    const [x, y] = await p.evaluate(() => {
      const r = (window as any).__game.game.canvas.getBoundingClientRect();
      return [r.left + 0.42 * r.width, r.top + (355 * r.height) / 1080] as const;
    });
    await p.touchscreen.tap(x, y);
    await sleep(400);
  } else {
    const sel = await p.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay.sel);
    if (!sel) await tap(p, 'ArrowDown', 90, 190);
    await tap(p, 'Space', 110, 230);
  }
}
async function note(p: Page, expected: string) {
  const message = () =>
    p.evaluate(() => {
      const m = (window as any).__game.game.scene.getScene('UI').overlay;
      return (m?.saves ?? m)?.note?.text;
    });
  for (let i = 0; i < 40; i++) {
    if ((await message()) === expected) break;
    await sleep(100);
  }
  assert.equal(await message(), expected);
  console.log('Pause', expected || '(quiet)');
}
async function slots(p: Page) {
  const sel = await p.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay.sel);
  for (let i = sel; i < 2; i++) await tap(p, 'ArrowDown');
  await tap(p, 'Space');
  for (let i = 0; i < 5; i++) await tap(p, 'ArrowDown');
  await tap(p, 'Space');
  await p.waitForFunction(() => (window as any).__game.game.scene.getScene('UI').overlay?.saves?.sel === 0);
}
async function ordinary(url: string) {
  const p = await browser.newPage({ reducedMotion: 'reduce' });
  const downloads: string[] = [];
  p.on('download', (d) => downloads.push(d.suggestedFilename()));
  await limit(p, key);
  await openTitle(p, url);
  await opening(p);
  await pause(p);
  await mark(p, 12);
  await save(p);
  await note(p, 'Could not save. Try again.');
  assert((await p.evaluate(() => (window as any).rejected)) > 0);
  assert.equal(await persisted(p), null);
  await resume(p);
  await pause(p);
  await note(p, 'Could not save. Try again.');
  await quota(p, false);
  await save(p);
  await note(p, 'Saved in this browser.');
  const older = await persisted(p);
  check(older, 12);
  await resume(p);
  await pause(p);
  await note(p, '');
  await mark(p, 13);
  await quota(p, true);
  await save(p);
  await note(p, 'Could not save. Try again.');
  await slots(p);
  // The store is full, so the file comes from the game in memory and the saved copy stays as it was.
  const unsaved = p.waitForEvent('download');
  await tap(p, 'Space');
  check(JSON.parse(readFileSync((await (await unsaved).path())!, 'utf8')), 13);
  await note(p, 'Your copy is ready to keep. The game is not saved here.');
  assert.deepEqual(await persisted(p), older);
  assert.equal(downloads.length, 1);
  await quota(p, false);
  const receiving = p.waitForEvent('download');
  await tap(p, 'Space');
  const data = readFileSync((await (await receiving).path())!);
  assert.equal(downloads.length, 2);
  const current = JSON.parse(data.toString());
  check(current, 13);
  assert.deepEqual(current, await persisted(p));
  const storageState = await p.context().storageState();
  await p.context().close();
  const next = await browser.newPage({ storageState });
  // Listen from the start: Chrome can open its own chooser when the wait begins just before the key.
  next.on('filechooser', () => {});
  watch(next);
  await openTitle(next, url);
  await waitTitleMenu(next);
  await tap(next, 'Space');
  await next.waitForFunction(() => !!(window as any).__game.g);
  await pressesToWalk(next);
  await pause(next);
  check(await next.evaluate(() => (window as any).__game.g.s), 13);
  await slots(next);
  const source = await persisted(next);
  const empty = 'ws_save_2';
  assert.equal(await persisted(next, empty), null);
  await tap(next, 'ArrowDown', 120, 280);
  await tap(next, 'ArrowRight', 120, 280);
  assert.deepEqual(
    await next.evaluate(() => {
      const m = (window as any).__game.game.scene.getScene('UI').overlay?.saves;
      return [m?.sel, m?.act, m?.busy];
    }),
    [1, 1, false],
  );
  const selecting = next.waitForEvent('filechooser');
  await tap(next, 'Space', 120, 260);
  await (await selecting).setFiles({ name: 'recovery.json', mimeType: 'application/json', buffer: data });
  await next.waitForFunction((k) => !!localStorage.getItem(k), empty);
  const restored = await persisted(next, empty);
  check(restored, 13);
  for (const k of ['day', 'hero', 'area', 'emeralds', 'quests', 'bag', 'shards', 'flags', 'counts', 'photos'])
    assert.deepEqual(restored[k], current[k], k);
  assert.deepEqual(await persisted(next), source);
  console.log('Ordinary first-write, overwrite, declined stale export, download and new-context import PASS');
}
async function incompatible(url: string) {
  const original = ['{not a save', JSON.stringify({ ...newGame(content, { hero: 'koala', seed: 3 }).s, v: 999 })];
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    viewport: { width: 1180, height: 820 },
    reducedMotion: 'reduce',
  });
  p.on('filechooser', () => {});
  watch(p);
  await p.addInitScript((entries) => {
    for (const [i, json] of entries.entries()) localStorage.setItem('ws_save_' + (i + 1), json);
  }, original);
  const unchanged = async () =>
    assert.deepEqual(await p.evaluate(() => [1, 2].map((i) => localStorage.getItem('ws_save_' + i))), original);
  const hit = async (group: 'labels' | 'rows' | 'acts', index: number) => {
    const [x, y] = await p.evaluate(
      ({ group, index }) => {
        const app = (window as any).__game;
        const rect = app.game.canvas.getBoundingClientRect();
        const overlay = app.game.scene.getScene('UI').overlay;
        const label = (group === 'labels' ? overlay : overlay.saves)[group][index];
        if (!label.visible) throw Error(group + ' hidden');
        const b = label.getBounds();
        return [rect.left + (b.centerX * rect.width) / 1920, rect.top + (b.centerY * rect.height) / 1080] as const;
      },
      { group, index },
    );
    await p.touchscreen.tap(x, y);
    await sleep(400);
  };
  await openTitle(p, url);
  await opening(p);
  await pause(p, true);
  await mark(p, 14);
  await save(p, true);
  await note(p, 'Saved in this browser.');
  const valid = await persisted(p, 'ws_save_3');
  check(valid, 14);
  await unchanged();
  await hit('labels', 2);
  await p.waitForFunction(() => (window as any).__game.game.scene.getScene('UI').overlay.mode === 'options');
  await hit('labels', 5);
  await p.waitForFunction(() => !!(window as any).__game.game.scene.getScene('UI').overlay.saves);
  for (const i of [0, 1]) {
    const line = await p.evaluate(
      (n) => (window as any).__game.game.scene.getScene('UI').overlay.saves.rows[n].text,
      i,
    );
    assert.match(line, /Cannot open this game/);
  }
  await hit('rows', 2);
  for (const json of [...original, JSON.stringify({ format: 1, save: valid })]) {
    const selecting = p.waitForEvent('filechooser');
    await hit('acts', 1);
    await (await selecting).setFiles({
      name: 'unsupported.json',
      mimeType: 'application/json',
      buffer: Buffer.from(json),
    });
    await p.waitForFunction(() => !(window as any).__game.game.scene.getScene('UI').overlay.saves.busy);
    await note(p, 'Copy not restored. Check the file and try again.');
    await unchanged();
    assert.deepEqual(await persisted(p, 'ws_save_3'), valid);
  }
  const receiving = p.waitForEvent('download');
  await hit('acts', 0);
  const actual = JSON.parse(readFileSync((await (await receiving).path())!, 'utf8'));
  assert.deepEqual(actual, valid);
  await unchanged();
  console.log('Landscape touch: originals preserved, incompatible imports declined, current export PASS');
}
async function hosted(dist: string, touch: boolean) {
  const port = Number(process.env.WS_TEST_PORT ?? 47742);
  const { pw, stop, work } = await startPlayers(dist, port);
  const remote = () => JSON.parse(readFileSync(join(work, 'data/saves/hero.json'), 'utf8')).save;
  const here = 'ws_pl_hero';
  const login = async (p: Page) => {
    await openTitle(p, 'http://127.0.0.1:' + port + '/');
    await p.waitForFunction(() => (window as any).__game.game.scene.getScene('Title')?.mode === 'who');
    await sleep(450);
    await tap(p, 'Space', 120, 350);
    await p.keyboard.type(pw.hero!, { delay: 90 });
    await tap(p, 'Enter');
    await waitTitleMenu(p);
  };
  const p = await browser.newPage({
    viewport: { width: 1180, height: 820 },
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  const waiting = 'Saved here · waiting to sync.';
  const synced = 'Saved here and synced.';
  const neither = 'No local copy yet. Try Save now.';
  const online = 'Saved online only.';
  const releases = new Map<number, () => void>();
  let offline = true;
  const sent: number[] = [];
  try {
    await limit(p, here);
    await p.route('**/api/save', async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      const day = route.request().postDataJSON().save.day;
      sent.push(day);
      if (offline) return route.abort();
      if (day !== 16 && day !== 17) return route.continue();
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      await new Promise<void>((release) => releases.set(day, release));
      await route.fulfill({ response });
    });
    await login(p);
    await opening(p);
    await pause(p, touch);
    await mark(p, 14);
    await save(p, touch);
    await note(p, neither);
    assert(sent.includes(14));
    assert.equal(await persisted(p, here), null);
    assert.throws(remote, { code: 'ENOENT' });
    await resume(p, touch);
    await pause(p, touch);
    await note(p, neither);
    offline = false;
    await mark(p, 15);
    await save(p, touch);
    await note(p, online);
    check(remote(), 15);
    assert.equal(await persisted(p, here), null);
    await resume(p, touch);
    await pause(p, touch);
    await note(p, online);
    await quota(p, false);
    await save(p, touch);
    await note(p, synced);
    check(await persisted(p, here), 15);
    assert.deepEqual(await persisted(p, here), remote());
    const held = async (d: number) => {
      for (let i = 0; !releases.has(d) && i < 60; i++) await sleep(75);
      assert(releases.has(d), 'Missing acknowledgement ' + d);
      check(remote(), d);
    };
    await mark(p, 16);
    await save(p, touch);
    await held(16);
    await note(p, waiting);
    await mark(p, 17);
    await save(p, touch);
    check(await persisted(p, here), 17);
    check(remote(), 16);
    releases.get(16)!();
    await held(17);
    await note(p, waiting);
    await resume(p, touch);
    await pause(p, touch);
    await note(p, waiting);
    assert.deepEqual(await persisted(p, here), remote());
    releases.get(17)!();
    await note(p, synced);
    await p.unroute('**/api/save');
    const second = await browser.newPage();
    watch(second);
    await login(second);
    await tap(second, 'Space');
    await second.waitForFunction(() => !!(window as any).__game.g);
    await pressesToWalk(second);
    await pause(second);
    check(await second.evaluate(() => (window as any).__game.g.s), 17);
    await mark(second, 18);
    await save(second);
    await note(second, synced);
    const winner = remote();
    check(winner, 18);
    await mark(p, 19);
    await save(p, touch);
    await note(p, 'Saved here only. Close Pause to switch.');
    check(await persisted(p, here), 19);
    check(await persisted(p, here + '_fork'), 19);
    assert.deepEqual(remote(), winner);
    await resume(p, touch);
    await p.waitForFunction(() =>
      (window as any).__game.game.scene
        .getScene('UI')
        .children.list.some(
          (obj: any) => obj.type === 'Container' && obj.list.some((t: any) => t.text === 'Your game moved on.'),
        ),
    );
    console.log('Conflict card visible');
    await sleep(500);
    // Also recover after the winning download meets full local storage.
    if (touch) await quota(p, true);
    await tap(p, 'Space');
    await p.waitForFunction(() => (window as any).__game?.g?.s.day === 18);
    await pressesToWalk(p);
    if (touch) {
      await pause(p, true);
      check(await persisted(p, here), 19);
      await note(p, online);
      await quota(p, false);
      await save(p, true);
      await note(p, synced);
    }
    check(await persisted(p, here), 18);
    check(await persisted(p, here + '_fork'), 19);
    check(remote(), 18);
    console.log(
      touch ? 'Touch' : 'Keyboard',
      'first failure, online only, both copies, stale acknowledgement and conflict PASS',
    );
    await second.context().close();
  } catch (e) {
    console.error(
      await p
        .evaluate(() => {
          const a = (window as any).__game;
          const g = a.g;
          return {
            scene: a.scene,
            day: g?.s.day,
            mode: g?.rt.mode,
            cut: g?.rt.cut?.id,
            talk: !!g?.rt.talk,
            local: JSON.parse(localStorage.getItem('ws_pl_hero') ?? '{}').day,
            paused: a.game.scene.getScene('UI').sys.isPaused(),
          };
        })
        .catch(() => null),
    );
    throw e;
  } finally {
    for (const release of releases.values()) release();
    await p.context().close();
    await stop();
  }
}
try {
  const dist = arg('--dist');
  if (home && process.argv.includes('--touch')) await incompatible(home);
  else if (home) await ordinary(home);
  else if (dist) await hosted(dist, process.argv.includes('--touch'));
  else throw Error('Pass --home <url> or --dist <dir>');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
