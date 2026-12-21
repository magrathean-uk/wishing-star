// A real keyboard play-through in a fresh browser profile. No debug mutations.
// Run after build:3d, or pass --url http://127.0.0.1:5183/ to exercise dev.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: {
  g?: Game;
  scene: string;
  errors: string[];
  perf(): { actors: number; things: number };
  game: {
    registry: { get(id: 'three-bearing'): { quarter: number; following: boolean; bearing: number } };
    scene: {
      getScene(id: 'UI'): {
        hintKey: string;
        overlay?: { mode: string; sel: number };
        arrowText: { visible: boolean; text: string; x: number; originX: number };
      };
      getScene(id: 'World'): {
        view: { textures: { field: { image: HTMLImageElement | null } } };
        children: { list: { visible: boolean; text?: string }[] };
      };
    };
  };
};
const argument = process.argv.indexOf('--url');
const localFile = process.argv.includes('--file');
const out = join(RESULTS, 'three', localFile ? 'offline' : '');
await mkdir(out, { recursive: true });
const server =
  argument < 0 && !localFile
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base =
  server?.resolvedUrls?.local[0] ??
  (argument >= 0 ? process.argv[argument + 1]! : pathToFileURL('dist-3d-file/Amelia-3D.html').href);
const offline = new URL(base).protocol === 'file:';
if (localFile) assert.ok(offline, '--file must use a local HTML file');
const extras = new Set<string>();
const audit = (context: import('@playwright/test').BrowserContext) => {
  if (!offline) return;
  context.on('request', (r) => {
    if (/^(data|blob|about):/.test(r.url())) return;
    const u = new URL(r.url());
    if (u.protocol !== 'file:' || u.pathname !== new URL(base).pathname) extras.add(u.href.slice(0, 180));
  });
};
const browser = await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
try {
  if (process.argv.includes('--full')) {
    const blocked = await browser.newPage({ offline, viewport: { width: 1024, height: 712 } });
    await blocked.addInitScript(quietPlayback);
    audit(blocked.context());
    await blocked.addInitScript(() => {
      localStorage.setItem('ws_3d_save_1', 'unchanged');
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
        apply(target, el, args) {
          return args[0] === 'webgl2' ? null : Reflect.apply(target, el, args);
        },
      });
    });
    await blocked.goto(base);
    const retry = blocked.getByRole('button', { name: 'Try again' });
    await retry.waitFor({ timeout: 12000 });
    await blocked.evaluate(() => document.fonts.ready.then(() => {}));
    await blocked.screenshot({ path: join(out, 'graphics-help.png') });
    assert.equal(await blocked.locator('#game canvas').count(), 0);
    assert.equal(await blocked.evaluate(() => localStorage.getItem('ws_3d_save_1')), 'unchanged');
    assert(await retry.evaluate((el) => el === document.activeElement));
    await blocked.close();
    console.log('Unavailable WebGL 2 showed help before touching the save.');
  }
  const profile = await browser.newContext({ offline, viewport: { width: 1440, height: 810 } });
  audit(profile);
  const page = await profile.newPage();
  await page.addInitScript(quietPlayback);
  page.setDefaultTimeout(20000);
  const errors: string[] = [];
  const checkAsset = (response: import('@playwright/test').Response) => {
    const path = new URL(response.url()).pathname;
    if (!/\.(webp|json|png|svg|woff2?)$/i.test(path)) return;
    if (response.status() >= 400 || /text\/html/.test(response.headers()['content-type'] ?? ''))
      errors.push('Missing ' + path);
    if (/\/assets\/(hd|ground|chars|portraits|backdrops|buildings|forestry|icons|atlas)\//.test(path))
      errors.push('Unexpected 2D art ' + path);
  };
  profile.on('response', checkAsset);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
  });
  const still = (file: string) => page.screenshot({ path: join(out, file + '.png') });
  const ready = async () => {
    await page.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && (__game.g?.rt.tick ?? 0) > 8);
    assert.equal(await page.locator('canvas[data-world=three]').count(), 1);
    assert.ok(await page.evaluate(() => __game.perf().actors > 0 && __game.perf().things > 0));
    assert.deepEqual(errors, []);
  };
  const visit = async (id: string) => {
    await page.goto(new URL('?visit=' + id, base).href);
    await ready();
  };
  const upUntil = async (test: () => boolean) => {
    await page.keyboard.down('ArrowUp');
    try {
      await page.waitForFunction(test);
    } finally {
      await page.keyboard.up('ArrowUp');
    }
  };
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    for (const k of ['ws_save_1', 'ws_slot', 'ws_3d_save_1']) localStorage.setItem(k, 'untouched');
    sessionStorage.setItem('seeded', '1');
  });
  if (server && process.argv.includes('--full')) {
    // Hold back the large atlas while the first frames draw, then let the
    // same scene upgrade to full resolution without leaving the bridge.
    const texture = '**/ground-*.webp';
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(texture, async (route) => {
      await pending;
      await route.continue();
    });
    try {
      await page.goto(new URL('?visit=bridge', base).href, { waitUntil: 'domcontentloaded' });
      await ready();
      await page.waitForFunction(() => __game.game.scene.getScene('World').view.textures.field.image?.width === 256);
      await still('bridge-loading');
    } finally {
      release();
    }
    await page.waitForFunction(() => (__game.game.scene.getScene('World').view.textures.field.image?.width ?? 0) > 256);
    await page.unroute(texture);
    console.log('The embedded ground resolved to full detail during play.');
  } else await visit('bridge');
  await page.waitForFunction(() => __game.g!.rt.tick > 196);
  await still('bridge-before');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.g!.s.flags.site_north_bridge === 1 && __game.g!.rt.mode === 'cut');
  await page.keyboard.down('x');
  await page.waitForFunction(() => __game.g!.rt.mode === 'play');
  await page.keyboard.up('x');
  await upUntil(() => __game.g!.s.y < 45.7);
  await page.waitForTimeout(450);
  await still('bridge-after');
  await upUntil(() => __game.g!.s.y < 42.7);
  await page.waitForFunction(() => __game.g!.s.quests.ch3!.step >= 2);
  await page.waitForFunction(() => localStorage.getItem('ws_visit_bridge_save_1')?.includes('site_north_bridge'));
  await page.reload();
  await ready();
  assert.equal(await page.evaluate(() => __game.g!.s.flags.site_north_bridge), 1);
  assert.ok(await page.evaluate(() => __game.g!.s.quests.ch3!.step >= 2));
  console.log('Bridge built and crossed. Quest and repair persisted.');
  if (process.argv.includes('--full')) {
    const behind = await page.evaluate(() => __game.game.registry.get('three-bearing').following);
    for (let i = 0; i < (behind ? 3 : 1); i++) await page.keyboard.press('BracketRight', { delay: 80 });
    await page.waitForFunction(() => {
      const rig = __game.game.registry.get('three-bearing');
      return rig.following ? Math.abs(rig.bearing - Math.PI / 2) < 0.005 : rig.quarter === 1;
    });
    await page.waitForTimeout(1000);
    const bank = await page.evaluate(() => __game.g!.s.x);
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      await page.keyboard.down(key);
      try {
        await page.waitForFunction((key) => (key === 'ArrowLeft' ? __game.g!.s.y > 45.5 : __game.g!.s.y < 42.8), key);
      } finally {
        await page.keyboard.up(key);
      }
      assert.ok(Math.abs((await page.evaluate(() => __game.g!.s.x)) - bank) < 0.08);
      if (key === 'ArrowLeft') await still('turned');
    }
    await page.keyboard.press('0');
    await page.waitForFunction(() => {
      const rig = __game.game.registry.get('three-bearing');
      return rig.following ? Math.abs(rig.bearing) < 0.005 : rig.quarter === 0;
    });
    console.log('Turned the camera, walked both ways along the bridge with left and right and reset.');
    // The second tab holds no lease. It must not offer the ordinary story
    // menu within a visit, and it must keep display options on its way out.
    const other = await profile.newPage();
    await other.addInitScript(quietPlayback);
    await other.goto(new URL('?visit=bridge&touch=0', base).href);
    await other.waitForFunction(
      () =>
        '__game' in window &&
        __game.scene === 'Boot' &&
        (
          __game as unknown as {
            game: { scene: { getScene: (s: string) => { children: { list: { text?: string }[] } } } };
          }
        ).game.scene
          .getScene('Boot')
          .children.list.some((c) => c.text?.includes('another tab')),
    );
    await other.keyboard.press('Space');
    await other.waitForFunction(
      () => !location.search.includes('visit') && '__game' in window && __game.scene.includes('Title'),
    );
    assert.equal(new URL(other.url()).searchParams.get('touch'), '0');
    await other.close();
    const press = async (key: string) => {
      await page.keyboard.press(key, { delay: 58 });
      await page.waitForTimeout(180);
    };
    await press('Escape');
    await page.waitForFunction(() => __game.g?.rt.paused);
    // No key hold. A tap may begin and finish between two rendered frames.
    const row = async (mode: string, sel: number) => {
      await page.waitForFunction(
        ([mode, sel]) => {
          const menu = __game.game.scene.getScene('UI').overlay;
          return menu?.mode === mode && menu?.sel === sel;
        },
        [mode, sel],
      );
    };
    await row('main', 0);
    await page.keyboard.press('ArrowUp');
    await row('main', 7); // Photo mode
    await page.keyboard.press('ArrowUp');
    await row('main', 6); // Camera
    await page.keyboard.press('ArrowUp');
    await row('main', 5); // Restart this visit
    await press('Space');
    await row('replay', 0);
    await still('again');
    await page.keyboard.press('ArrowDown');
    await row('replay', 1);
    await press('Space');
    await page.waitForFunction(() => !__game.g!.rt.paused && !__game.g!.s.flags.site_north_bridge);
    await page.reload();
    await ready();
    assert.ok(await page.evaluate(() => !__game.g!.s.flags.site_north_bridge));
    console.log('Refused a duplicate tab and restarted one visit without changing the story.');
    await visit('falls');
    await page.waitForTimeout(2500);
    await still('waterfall');
    await upUntil(() => __game.g!.s.area === 'cave');
    await page.waitForFunction(() => !!__game.g!.s.quests.j_cave?.done);
    await page.waitForTimeout(2070);
    await still('grotto');
    await visit('mine');
    await page.waitForFunction(() => __game.g!.s.area === 'mine1');
    await page.waitForTimeout(2240);
    await still('mine');
    await visit('cavern');
    await page.waitForFunction(() => __game.g!.rt.mobs.some((m) => m.id === 'spider_jockey' && !m.gone));
    await page.waitForTimeout(2360);
    await still('cavern');
    await visit('hall');
    await page.waitForFunction(() => __game.g!.rt.mobs.some((m) => m.id === 'creeper_king' && !m.gone));
    await page.waitForTimeout(2120);
    await still('hall');
    await visit('playground');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => __game.g!.rt.fun?.move === 'swing');
    await page.waitForTimeout(1260);
    await still('swings');
    await page.waitForFunction(() => !__game.g!.rt.fun);
    console.log('Entered the secret cave, finished its quest, found both mines and took a turn on the swing.');
  }
  await visit('home');
  await page.waitForFunction(() => __game.g!.rt.tick > 190);
  await still('garden');
  await upUntil(() => __game.g!.s.area === 'cottage' && __game.g!.s.y < 4.8);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.g!.rt.talk?.who === 'mum');
  await page.waitForTimeout(850);
  await still('family');
  for (let n = 0; n < 3 && (await page.evaluate(() => !!__game.g!.rt.talk)); n++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => __game.g!.s.quests.prologue!.step >= 2);
  await page.waitForTimeout(800);
  await still('cottage');
  console.log('Walked into the cottage and spoke to Mum. Next objective unlocked.');
  await visit('build');
  await page.waitForFunction(() => __game.g!.rt.mode === 'build');
  await page.waitForTimeout(830);
  await still('build-preview');
  const qty = await page.evaluate(() => __game.g!.s.placed.length);
  await page.keyboard.press('Space');
  await page.waitForFunction((n) => __game.g!.s.placed.length === n + 1, qty);
  await still('build-occupied');
  await page.keyboard.press('x');
  await page.waitForFunction((n) => __game.g!.s.placed.length === n, qty);
  await page.keyboard.press('b');
  await page.waitForFunction(() => __game.g!.rt.mode === 'play');
  console.log('Placed and removed an object. Returned to play.');
  await visit('fishing');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.g!.rt.fish?.st === 1);
  const actionWord = () => page.evaluate(() => __game.game.scene.getScene('UI').hintKey);
  assert.equal(await actionWord(), '', 'wait for the float before prompting');
  await still('cast');
  // Phaser updates the HUD before the world. At the first bite tick
  // the HUD is still drawing the preceding frame.
  await page.waitForFunction(() => __game.g!.rt.fish?.st === 2 && __game.game.scene.getScene('UI').hintKey === 'Catch');
  await still('bite');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.g!.s.counts.fish === 1);
  await page.waitForTimeout(315);
  assert.equal(await actionWord(), '', 'no second catch while reeling in');
  await still('catch');
  assert.equal(await page.evaluate(() => __game.g!.s.quests.sq_nanny_cat!.n), 1);
  console.log('Cast, waited for a bite, caught a fish and advanced the quest.');
  await visit('forest');
  await page.waitForFunction(() => __game.g!.rt.mobs.length === 3);
  await page.keyboard.press('=');
  await page.waitForFunction(() => __game.g!.rt.tick > 78);
  await page.keyboard.press('x');
  await page.waitForFunction(() => __game.g!.rt.shots.some((sh) => !sh.hostile && sh.kind === 'arrow'));
  await page.waitForTimeout(180);
  await still('archery');
  const arrows = await page.evaluate(() => {
    const { scene } = __game.game;
    const ammo = scene.getScene('UI').arrowText;
    const repeated = scene.getScene('World').children.list.some((o) => o.visible && /^x\d+$/.test(o.text ?? ''));
    return { count: ammo.visible && ammo.text, besideBar: ammo.originX === 1 && ammo.x < 592, repeated };
  });
  assert.deepEqual(arrows, { count: '25', besideBar: true, repeated: false }, 'one fixed total after a shot');
  // A hit interrupts a held swing. Re-press as the foe moves into
  // reach, using the bow when the remaining enemies stay at range.
  for (let i = 0; i < 30; i++) {
    const state = await page.evaluate(() => {
      const { s, rt } = __game.g!;
      return {
        done: s.quests.sq_alex_lights!.n >= 1,
        near: rt.mobs.some((m) => !m.gone && Math.hypot(m.x - s.x, m.y - s.y) < 1.5),
      };
    });
    if (state.done) break;
    await page.keyboard.press(state.near ? 'Space' : 'x');
    await page.waitForTimeout(255);
  }
  assert.ok(await page.evaluate(() => __game.g!.s.quests.sq_alex_lights!.n >= 1));
  console.log('Fired a bow and defeated a forest enemy.');
  await visit('train');
  await page.waitForFunction(() => __game.g!.rt.train?.phase === 'ride');
  await page.waitForTimeout(4100);
  await still('train');
  if (process.argv.includes('--full')) {
    await page.waitForFunction(() => !__game.g!.rt.train, undefined, { timeout: 70000 });
    assert.equal(await page.evaluate(() => __game.g!.rt.mode), 'play');
    await still('station');
    console.log('Train completed the entire passenger route.');
  }
  await visit('square');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(3600);
  const fit = await page.evaluate(() => {
    const [a, b] = Array.from(document.querySelectorAll('#game canvas'), (c) => c.getBoundingClientRect());
    return Math.max(...(['width', 'height', 'x', 'y'] as const).map((k) => Math.abs(a![k] - b![k])));
  });
  assert.ok(fit < 1, 'world and HUD must align in a letterboxed viewport');
  await still('winter');
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await page.keyboard.press('f');
    await page.waitForFunction(() => !!document.fullscreenElement);
    await page.waitForTimeout(460);
    assert.equal(
      await page.evaluate(() => document.fullscreenElement?.querySelectorAll('#game canvas').length),
      2,
      'both the 3D world and controls must be full screen',
    );
    const png = await still('fullscreen');
    const stats = await sharp(
      await sharp(png)
        .resize(400, 240, { fit: 'fill' })
        .extract({ left: 100, top: 70, width: 200, height: 100 })
        .png()
        .toBuffer(),
    ).stats();
    assert.ok(stats.channels[1]!.stdev > 8, 'landscape must be visible behind the HUD');
    await page.keyboard.press('f');
    await page.waitForFunction(() => !document.fullscreenElement);
    console.log('Full screen kept the live world and the controls together.');
  }
  assert.ok(
    await page.evaluate(() =>
      ['ws_save_1', 'ws_slot', 'ws_3d_save_1'].every((k) => localStorage.getItem(k) === 'untouched'),
    ),
  );
  assert.deepEqual([...errors], []);
  console.log('Winter view aligned. Story slots untouched. No browser or shader errors.');
  // A second, empty context exercises the actual start menu without test saves.
  const story = await browser.newPage({ offline, viewport: { width: 1440, height: 810 } });
  await story.addInitScript(quietPlayback);
  audit(story.context());
  story.on('response', checkAsset);
  story.on('pageerror', (e) => errors.push(e.message));
  story.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await story.goto(base);
  await story.waitForFunction(() => '__game' in window && __game.scene.includes('Title'));
  await story.waitForTimeout(1200);
  await story.screenshot({ path: join(out, 'title.png') });
  await story.keyboard.press('Space');
  await story.waitForFunction(() => __game.scene.includes('HeroSelect'));
  await story.waitForTimeout(1150);
  await story.screenshot({ path: join(out, 'heroes.png') });
  await story.keyboard.press('Space');
  await story.waitForFunction(() => __game.g?.rt.cut?.id === 'intro' && __game.g.rt.mode === 'talk');
  await story.waitForTimeout(2450);
  await story.screenshot({ path: join(out, 'intro.png') });
  if (process.argv.includes('--full')) {
    await story.keyboard.press('Space');
    await story.waitForFunction(() => __game.g?.rt.cut?.backdrop === 'bd_boom');
    await story.waitForTimeout(535);
    await story.screenshot({ path: join(out, 'shards.png') });
    await story.waitForFunction(() => __game.g?.rt.cut?.backdrop === null && __game.g.rt.mode === 'talk');
    await story.waitForTimeout(1120);
    await story.keyboard.press('Space');
    await story.waitForTimeout(510);
    if (await story.evaluate(() => !!__game.g?.rt.talk)) await story.keyboard.press('Space');
  } else {
    await story.keyboard.down('x');
    await story.waitForFunction(() => !__game.g?.rt.cut);
    await story.keyboard.up('x');
  }
  await story.waitForFunction(() => __game.g?.s.area === 'cottage' && !__game.g.rt.cut);
  assert.equal(await story.locator('canvas[data-world=three]').count(), 1);
  assert.deepEqual(await story.evaluate(() => __game.errors), []);
  assert.deepEqual(errors, []);
  console.log('Started a fresh story through the real title, hero choice and opening scene.');
  if (offline) {
    assert.deepEqual([...extras], []);
    console.log('Played offline. All art and code came from the single HTML file.');
  }
} finally {
  await browser.close();
  await server?.close();
}
