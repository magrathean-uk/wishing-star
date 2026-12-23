// Prove that changing the renderer does not strand a save. Drive two builds
// in one fresh browser origin. No connection to a real player or home server.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, type Page, type Route } from '@playwright/test';
import { openTitle, RESULTS, startNewGame, tap, waitTitleMenu, quietPlayback } from './lib.ts';
import type { Game, GameState } from '../../src/core/types.ts';
import { serialize } from '../../src/core/save.ts';
import { SAVE_VERSION } from '../../src/core/state.ts';
import { journeys, outings } from '../../src/game/viewMode.ts';
import { visitState } from '../../src/game/three/visit.ts';

declare const __justLoaded: GameState;
declare const __game: {
  g?: Game;
  scene: string;
  errors: string[];
  game: {
    textures: {
      getFrame(name: string): { width: number; height: number; source: { image: { width: number; height: number } } };
    };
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
const localBuild = async (route: Route) => {
  const url = new URL(route.request().url());
  if (url.origin !== new URL(origin).origin) return route.abort();
  if (url.pathname === '/personal.json') return route.fulfill({ json: personalised });
  if (url.pathname === '/api/players') return route.fulfill({ json: { players: [] } });
  const path = resolve(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1));
  if (!path.startsWith(root + sep) || !existsSync(path)) return route.fulfill({ status: 404, body: 'Missing' });
  await route.fulfill({ path });
};
await context.route(/^https?:\/\//, localBuild);
const page = await context.newPage();
await page.addInitScript(quietPlayback);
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

// Read the state before the first tick. A late save may immediately start a
// cutscene, award the last shard or move the hero.
const captureLoad = (p: Page) =>
  p.evaluate(() => {
    __game.game.registry.events.on('setdata', (_owner, k, g) => {
      if (k === 'game' && typeof __justLoaded === 'undefined')
        Object.assign(window, { __justLoaded: structuredClone(g.s) });
    });
  });

type Outage = 'module' | 'portraits' | 'webgl';
async function loadFixture(raw: string, classic: boolean, outage?: Outage) {
  root = classic ? before : now;
  const clean = await browser.newContext({ viewport: { width: 1440, height: 810 }, serviceWorkers: 'block' });
  try {
    await clean.route(/^https?:\/\//, localBuild);
    await clean.addInitScript((json) => {
      localStorage.setItem('ws_save_1', json);
      localStorage.setItem('ws_slot', '1');
      localStorage.setItem('ws_christmas', JSON.parse(json).opts.christmas);
    }, raw);
    const p = await clean.newPage();
    await p.addInitScript(quietPlayback);
    let blocked = 0;
    if (outage === 'module' || outage === 'portraits') {
      // These intentional network failures produce browser console errors.
      // Continue checking thrown exceptions and all in-game errors.
      p.on('pageerror', (error) => faults.push(String(error)));
      await p.route(outage === 'module' ? '**/front-*.js' : '**/faces-*.webp', async (route) => {
        blocked++;
        await route.abort();
      });
    } else {
      watch(p);
      if (outage === 'webgl')
        await p.addInitScript(() => {
          HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
            apply(target, el, args) {
              return String(args[0]).includes('webgl') ? null : Reflect.apply(target, el, args);
            },
          });
        });
    }
    await openTitle(p, origin + (classic ? '?view=2d' : '?view=3d'));
    await waitTitleMenu(p);
    if (outage === 'module' || outage === 'portraits') assert.ok(blocked > 0, outage + ' was not blocked');
    assert.equal(await p.locator('canvas[data-world=three]').count(), Number(!classic && !outage));
    await captureLoad(p);
    await tap(p, 'Space', 125, 129);
    await p.waitForFunction(
      () => typeof __justLoaded !== 'undefined' && __game.scene.includes('UI') && (__game.g?.rt.tick ?? 0) > 6,
    );
    assert.deepEqual(await p.evaluate(() => __game.errors), []);
    if (outage) {
      const y = await p.evaluate(() => __game.g!.s.y);
      await tap(p, 'ArrowDown', 350, 530);
      assert.ok((await p.evaluate(() => __game.g!.s.y)) > y, 'Could not walk in the original view');
      if (outage === 'webgl') {
        // Canvas samples the logical frame in source pixels. A denser sheet
        // here would crop the HUD to one quarter of a heart.
        assert.ok(
          await p.evaluate(() => {
            const heart = __game.game.textures.getFrame('ui_heart2');
            return heart.width === heart.source.image.width && heart.height === heart.source.image.height;
          }),
        );
      }
      await p.screenshot({ path: join(out, 'fallback-' + outage + '.png') });
    }
    return await p.evaluate(() => __justLoaded);
  } finally {
    await clean.close();
  }
}

async function compareFixture(name: string, raw: string) {
  const a = await loadFixture(raw, true);
  const b = await loadFixture(raw, false);
  const expected = JSON.parse(raw) as GameState;
  assert.equal(b.hero, expected.hero);
  assert.equal(b.area, expected.area);
  assert.equal(b.v, SAVE_VERSION);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof GameState)[]);
  for (const key of keys) assert.deepEqual(b[key], a[key], name + ' ' + key);
  console.log(name, b.hero, b.area, keys.size, 'fields matched at load.');
  return b;
}

async function compareHistory(seed: GameState) {
  // A real slot just created by the 2D game, adapted to layouts in core/save.ts.
  for (const version of [1, 2, 3]) {
    const raw: Record<string, unknown> = { ...seed, v: version };
    delete raw.photos;
    if (version < 3) delete raw.cs;
    if (version === 1) {
      raw.koalaName = 'Gumnut';
      for (const key of ['houseSize', 'pets', 'koala', 'cups', 'met']) delete raw[key];
    }
    const migrated = await compareFixture('Save v' + version, JSON.stringify(raw));
    if (version === 1) assert.equal(migrated.koala, 'Gumnut');
  }
}

async function compareIsland() {
  const heroes = Object.keys(visitState('home').c.heroes);
  const seen = new Set<string>();
  for (const [i, stop] of [...journeys, ...outings].entries()) {
    const g = visitState(stop);
    g.s.hero = heroes[i % heroes.length];
    if (!g.s.heroes.includes(g.s.hero)) g.s.heroes.push(g.s.hero);
    const state = await compareFixture(stop, serialize(g));
    seen.add(state.hero);
  }
  assert.equal(seen.size, heroes.length);
}

const shot = (name: string) => page.screenshot({ path: join(out, name + '.png') });
const press = async (p: Page, ...keys: string[]) => {
  for (const k of keys) await tap(p, k, 91, 139);
};
const key = (...keys: string[]) => press(page, ...keys);
const playing = (p = page) =>
  p.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && (__game.g?.rt.tick ?? 0) > 8);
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
  await openTitle(page, origin + (classic ? '?view=2d' : '?view=3d&visit=bridge'));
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
const pauseSave = async (p = page, slot = 'ws_save_1') => {
  const previous = await p.evaluate((k) => localStorage.getItem(k), slot);
  await press(p, 'KeyP');
  await p.waitForFunction(() => __game.game.scene.getScene('UI').overlay?.mode === 'main');
  await press(p, 'ArrowDown', 'Space');
  await p.waitForFunction(
    ({ slot, previous }) => !!localStorage.getItem(slot) && localStorage.getItem(slot) !== previous,
    { slot, previous },
  );
  await p.waitForTimeout(250);
};
async function openSlots(p: Page) {
  // The offline file may still be uploading textures after its first menu frame.
  // Wait for each selection, so several key taps never share one game update.
  await press(p, 'ArrowUp');
  await p.waitForFunction(() => {
    const title = __game.game.scene.getScene('Title');
    return title.items[title.sel] === 'Options';
  });
  await press(p, 'Space');
  await p.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'options');
  for (let i = 1; i <= 3; i++) {
    await press(p, 'ArrowDown');
    await p.waitForFunction((row) => __game.game.scene.getScene('Title').sel === row, i);
  }
  await press(p, 'Space');
  await p.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'saves');
}
async function exportFirst(p: Page) {
  await openSlots(p);
  await press(p, 'ArrowRight');
  const download = p.waitForEvent('download');
  await press(p, 'Space');
  return readFile(await (await download).path());
}
async function importFirst(p: Page, buffer: Buffer) {
  await openSlots(p);
  await press(p, 'ArrowRight', 'ArrowRight');
  const event = p.waitForEvent('filechooser');
  await press(p, 'Space');
  await (await event).setFiles({ name: 'wishing-star-copy.json', mimeType: 'application/json', buffer });
  await p.waitForFunction(() => !!__game.game.scene.getScene('Title').saves?.note.text.startsWith('The copy is in.'));
  await captureLoad(p);
  await press(p, 'ArrowLeft', 'ArrowLeft', 'Space');
  await playing(p);
  assert.deepEqual(await p.evaluate(() => __game.errors), []);
  compare(JSON.parse(buffer.toString('utf8')), await p.evaluate(() => __justLoaded));
}

// Exercise the same two file choosers a family would use between machines.
// Only Playwright's private downloads and temporary profiles are involved.
async function portableCopy() {
  root = before;
  await title(true);
  const original = await exportFirst(page);
  const old = JSON.parse(original.toString('utf8')) as GameState;
  const portable = await browser.newContext({ viewport: { width: 1440, height: 810 }, offline: true });
  const file = pathToFileURL(resolve('dist-3d-file/Amelia-3D.html')).href;
  const p = await portable.newPage();
  await p.addInitScript(quietPlayback);
  watch(p);
  p.on('request', (request) => {
    if (/^https?:/.test(request.url())) faults.push('Unexpected network request from the offline file');
  });
  try {
    await openTitle(p, file);
    await waitTitleMenu(p);
    assert.equal(await p.locator('canvas[data-world=three]').count(), 1);
    await p.evaluate(() => localStorage.setItem('ws_save_1', 'keep original'));
    await importFirst(p, original);
    await p.screenshot({ path: join(out, '07-offline-copy.png') });
    await p.keyboard.down('ArrowLeft');
    await p.waitForFunction((x) => __game.g!.s.x < x - 0.21, old.x);
    await p.keyboard.up('ArrowLeft');
    await pauseSave(p, 'ws_3d_save_1');
    await openTitle(p, file);
    await waitTitleMenu(p);
    const returned = await exportFirst(p);
    const updated = JSON.parse(returned.toString('utf8')) as GameState;
    assert.ok(updated.x < old.x - 0.2);
    assert.equal(await p.evaluate(() => localStorage.getItem('ws_save_1')), 'keep original');
    const back = await browser.newContext({ viewport: { width: 1440, height: 810 }, serviceWorkers: 'block' });
    try {
      await back.route(/^https?:\/\//, localBuild);
      const earlier = await back.newPage();
      await earlier.addInitScript(quietPlayback);
      watch(earlier);
      await openTitle(earlier, origin + '?view=2d');
      await waitTitleMenu(earlier);
      assert.equal(await earlier.locator('canvas[data-world=three]').count(), 0);
      await importFirst(earlier, returned);
      await earlier.screenshot({ path: join(out, '08-offline-return.png') });
    } finally {
      await back.close();
    }
    assert.deepEqual(await saved(1), old);
    console.log('Original download → offline 3D → original upload passed, including movement and untouched slots.');
  } catch (error) {
    await p.screenshot({ path: join(out, 'offline-failure.png') }).catch(() => {});
    throw error;
  } finally {
    await portable.close();
  }
}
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
  if (process.argv.includes('--file')) await portableCopy();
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
  await openSlots(page);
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
  await captureLoad(page);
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
  if (process.argv.includes('--history') || process.argv.includes('--matrix')) {
    await compareHistory(first);
    if (process.argv.includes('--matrix')) await compareIsland();
    root = now;
  }
  if (!apple) {
    const island = serialize(visitState('bridge'));
    const original = await loadFixture(island, true);
    for (const outage of ['module', 'portraits', 'webgl'] as const) {
      assert.deepEqual(await loadFixture(island, false, outage), original, outage);
      console.log('Original view resumed the island save with missing', outage);
    }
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
