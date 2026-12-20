// Prove that changing the renderer does not strand a save. Drive two builds
// in one fresh browser origin. No connection to a real player or home server.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { chromium, webkit, type Page } from '@playwright/test';
import { openTitle, RESULTS, startNewGame, tap, waitTitleMenu } from './lib.ts';
import type { Game, GameState } from '../../src/core/types.ts';
import { serialize } from '../../src/core/save.ts';
import { visitState } from '../../src/game/three/visit.ts';

declare const __justLoaded: GameState;
declare const __game: {
  g?: Game;
  scene: string;
  errors: string[];
  game: {
    registry: { events: { on(event: 'setdata', fn: (parent: unknown, key: string, game: Game) => void): void } };
    scene: {
      getScene(id: 'Title'): {
        mode: string;
        items: string[];
        sel: number;
        playText: string;
        saves?: { sel: number; act: number; note: { text: string } };
        children: { list: { text?: string; visible: boolean }[] };
      };
      getScene(id: 'UI'): { overlay?: { mode: string; sel: number } };
    };
  };
};
const arg = (key: string) => (process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : undefined);
const now = resolve(arg('--dist') ?? 'dist'),
  before = resolve(arg('--before') ?? now);
for (const d of [before, now])
  assert.ok(existsSync(join(d, 'index.html')), 'Build the ordinary game at ' + d + ' first');
const apple = process.argv.includes('--webkit');
const out = join(RESULTS, 'three', apple ? 'compat-webkit' : 'compat-chrome');
await mkdir(out, { recursive: true });
const origin = 'http://127.0.0.1:41209/';
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({
      channel: process.env.THREE_BROWSER,
      args: ['--enable-unsafe-swiftshader', '--mute-audio'],
    });
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, serviceWorkers: 'block' });
let root = before;
const faults: string[] = [];
const greeting = 'Boldog ünnepeket!';
const personalised = { greeting1: greeting, greeting2: 'Éva és Bea', names: {}, letters: {}, credits: 'Test' };
await context.route(/^https?:\/\//, async (route) => {
  const url = new URL(route.request().url());
  if (url.origin !== new URL(origin).origin) return route.abort();
  if (url.pathname === '/personal.json') return route.fulfill({ json: personalised });
  if (url.pathname === '/api/players') return route.fulfill({ json: { players: [] } });
  const path = resolve(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1));
  if (!path.startsWith(root + sep) || !existsSync(path)) return route.fulfill({ status: 404, body: 'Missing' });
  await route.fulfill({ path });
});
const page = await context.newPage();
const watch = (p: Page) => {
  p.setDefaultTimeout(20000);
  p.on('response', (response) => {
    if (response.status() >= 400) console.error(response.status(), new URL(response.url()).pathname);
  });
  p.on('requestfailed', (r) => {
    if (!/cancel|abort|interrupt/i.test(r.failure()?.errorText ?? ''))
      console.error('Failed asset', r.failure(), new URL(r.url()).pathname);
  });
  p.on('pageerror', (e) => faults.push(String(e.stack ?? e)));
  p.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|shader error|context lost/i.test(m.text())) faults.push(m.text());
  });
};
watch(page);
const shot = (name: string) => page.screenshot({ path: join(out, name + '.png') });
const key = async (...keys: string[]) => {
  for (const k of keys) await tap(page, k, 91, 139);
};
const playing = () =>
  page.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && (__game.g?.rt.tick ?? 0) > 8);
const state = async () => page.evaluate(() => __game.g!.s);
const saved = async (n: number) =>
  page.evaluate((slot) => JSON.parse(localStorage.getItem('ws_save_' + slot) ?? 'null') as GameState | null, n);
function compare(a: GameState, b: GameState) {
  for (const k of [
    'v',
    'hero',
    'seed',
    'day',
    'area',
    'shards',
    'bag',
    'gear',
    'pouch',
    'heroes',
    'emeralds',
    'quests',
    'placed',
    'photos',
    'crops',
    'stickers',
  ] as const)
    assert.deepEqual(b[k], a[k], k);
  for (const k of ['x', 'y'] as const) assert.ok(Math.abs(a[k] - b[k]) < 0.025, k + ' changed on load');
}
const title = async (classic = false) => {
  await openTitle(page, origin + (classic ? '?view=2d' : '?visit=bridge'));
  await waitTitleMenu(page);
  const menu = await page.evaluate(() => {
    const t = __game.game.scene.getScene('Title');
    return { items: t.items, caption: t.playText, text: t.children.list.filter((t) => t.visible).map((t) => t.text) };
  });
  assert.ok(menu.text.includes(greeting), 'Personal greeting missing');
  assert.deepEqual(menu.items, menu.items.length === 2 ? ['Play', 'Options'] : ['Play', 'New game', 'Options']);
  assert.equal(await page.locator('canvas[data-world=three]').count(), Number(!classic));
  return menu;
};
const fromMenu = async () => {
  await key('Space');
  await playing();
  assert.deepEqual(await page.evaluate(() => __game.errors), []);
  return state();
};
const pauseSave = async () => {
  await key('KeyP');
  await page.waitForFunction(() => __game.game.scene.getScene('UI').overlay?.mode === 'main');
  await key('ArrowDown', 'Space');
  await page.waitForFunction(() => localStorage.getItem('ws_save_1') !== null);
  await page.waitForTimeout(250);
};
try {
  await title(true);
  await page.evaluate(() => {
    localStorage.setItem('ws_3d_save_1', 'preview sentinel');
    localStorage.setItem('ws_christmas', 'off');
    localStorage.setItem('ws_music', '.3');
  });
  await startNewGame(page, 'bluey');
  await page.waitForFunction(() => __game.g?.rt.cut?.id === 'intro' && __game.g.rt.mode === 'talk');
  await page.keyboard.down('x');
  await playing();
  await page.waitForFunction(() => !__game.g?.rt.cut);
  await page.keyboard.up('x');
  await page.waitForTimeout(530);
  await shot('01-before');
  await pauseSave();
  const first = await saved(1);
  assert.ok(first);
  assert.equal(first.hero, 'bluey');
  assert.equal(first.area, 'cottage');
  console.log('Old game wrote its own Bluey save through Pause in slot one.');
  root = now;
  const menu = await title();
  assert.ok(menu.caption.toLowerCase().includes('bluey'));
  await shot('02-continue');
  const old = await saved(1);
  assert.ok(old);
  const back = await fromMenu();
  compare(old, back);
  assert.equal(back.opts.christmas, 'off');
  assert.equal(back.opts.music, 0.3);
  await shot('03-after');
  // Change the position from the keyboard, then make a save the earlier
  // release must itself be able to read.
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((x) => Math.abs(__game.g!.s.x - x) > 0.21, old.x);
  await page.keyboard.up('ArrowRight');
  await pauseSave();
  const next = await saved(1);
  assert.ok(next);
  assert.ok(Math.abs(next.x - old.x) > 0.2);
  root = before;
  await title(true);
  const returned = await saved(1);
  assert.ok(returned);
  compare(returned, await fromMenu());
  await shot('04-returned');
  console.log('Position, hero, quests and items survived 2D → 3D → 2D.');
  root = now;
  await title();
  const protectedSlot = await saved(1);
  const late = arg('--late') ? await readFile(resolve(arg('--late')!), 'utf8') : serialize(visitState('build'));
  const fixture = JSON.parse(late) as GameState;
  await page.evaluate((raw) => {
    localStorage.setItem('ws_save_2', raw);
    localStorage.setItem('ws_slot', '2');
  }, late);
  await title();
  await key('ArrowUp', 'Space');
  await page.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'options');
  await key('ArrowDown', 'ArrowDown', 'ArrowDown', 'Space');
  await page.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'saves');
  await key('ArrowDown', 'ArrowRight');
  await page.waitForFunction(() => {
    const s = __game.game.scene.getScene('Title').saves;
    return s?.sel === 1 && s.act === 1;
  });
  await shot('05-slots');
  const download = page.waitForEvent('download');
  await key('Space');
  const file = await download;
  const path = await file.path();
  const copy = JSON.parse(await readFile(path, 'utf8')) as GameState;
  compare(fixture, copy);
  await key('ArrowDown', 'ArrowRight');
  const picker = page.waitForEvent('filechooser');
  await key('Space');
  await (await picker).setFiles({
    name: file.suggestedFilename(),
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(copy)),
  });
  await page.waitForFunction(() => !!localStorage.getItem('ws_save_3'));
  const third = await saved(3);
  assert.ok(third);
  compare(copy, third);
  // Observe the load before the first simulation tick. A late save may
  // immediately start a cutscene, award the last shard or move the hero.
  await page.evaluate(() => {
    __game.game.registry.events.on('setdata', (_owner, k, g) => {
      if (k === 'game') Object.assign(window, { __justLoaded: structuredClone(g.s) });
    });
  });
  await key('ArrowLeft', 'ArrowLeft', 'Space');
  await playing();
  compare(third, await page.evaluate(() => __justLoaded));
  await shot('06-import');
  assert.deepEqual(await saved(1), protectedSlot);
  assert.deepEqual(await saved(2), fixture);
  assert.deepEqual(
    await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((k) => /^ws_(?:3d|visit)_/.test(k))
        .map((k) => localStorage.getItem(k)),
    ),
    ['preview sentinel'],
  );
  console.log('Exported slot two. Imported and played slot three. Original slots and preview copy intact.', {
    day: third.day,
    shards: third.shards,
    placed: third.placed.length,
  });
  if (!apple) {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(target, el, args) {
          return args[0] === 'webgl2' ? null : Reflect.apply(target, el, args);
        },
      });
    });
    await openTitle(page, origin);
    await waitTitleMenu(page);
    assert.equal(await page.locator('canvas[data-world=three]').count(), 0);
    assert.equal(await page.locator('#graphics-help').count(), 0);
    await fromMenu();
    console.log('WebGL 2 unavailable. Original renderer resumed the same save.');
  }
  assert.deepEqual(faults, []);
  console.log('Save compatibility passed', apple ? 'WebKit' : 'Chromium');
} catch (e) {
  await shot('failure').catch(() => {});
  console.error(
    'Screen',
    await page
      .evaluate(() => {
        const a = '__game' in window ? __game : null,
          t = a?.game.scene.getScene('Title'),
          o = a?.game.scene.getScene('UI')?.overlay;
        return [
          a?.scene,
          t?.mode,
          t?.sel,
          t?.saves?.sel,
          t?.saves?.act,
          t?.saves?.note.text,
          o?.mode,
          o?.sel,
          a?.g?.rt.mode,
          a?.g?.s.area,
        ];
      })
      .catch(() => null),
    faults.slice(0, 3),
  );
  throw e;
} finally {
  await browser.close();
}
