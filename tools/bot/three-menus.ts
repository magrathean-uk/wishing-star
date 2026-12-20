// Real UI and renderer, in a disposable profile. Meet the complete cast
// through a fixture so the picker and last journal row get exercised too.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import type { UI } from '../../src/game/scenes/UI.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: { game: { scene: { getScene(name: string): UI } }; g: Game; scene: string; errors: string[] };
const arg = process.argv.indexOf('--url');
const apple = process.argv.includes('--webkit');
const folder = join(RESULTS, 'three', 'menus-' + (apple ? 'webkit' : 'chrome'));
await mkdir(folder, { recursive: true });
const server =
  arg < 0
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base = server?.resolvedUrls?.local[0] ?? process.argv[arg + 1]!;
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });

try {
  const page = await browser.newPage({ viewport: apple ? { width: 1024, height: 768 } : { width: 1440, height: 810 } });
  await page.addInitScript(quietPlayback);
  page.setDefaultTimeout(18000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
  });
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname;
    if (
      /\.(json|png|svg|webp)$/.test(path) &&
      (r.status() >= 400 || /text\/html/.test(r.headers()['content-type'] ?? ''))
    )
      errors.push('Missing ' + path);
    if (/\/assets\/(ground|portraits|chars|hd|backdrops|icons|atlas)\//.test(path)) errors.push('Unexpected ' + path);
  });
  const key = async (name: string) => {
    await page.keyboard.press(name, { delay: 64 });
    await page.waitForTimeout(148);
  };
  const snap = async (name: string) => {
    await page.waitForTimeout(240);
    await page.screenshot({ path: join(folder, name + '.png') });
  };
  const figures = async (n: number) => {
    await page.waitForFunction((count) => {
      const ui = __game.game.scene.getScene('UI');
      const list = Object.keys(ui.textures.list).filter((k) => k.startsWith('three-figure-'));
      if (list.length !== count) return false;
      // Check the readback reached the canvas, including onscreen paint.
      return list.every((k) => {
        const src = ui.textures.get(k).getSourceImage() as HTMLCanvasElement;
        const data = src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data;
        let ink = 0;
        for (let i = 3; i < data.length; i += 64) if (data[i] > 128) ink++;
        return ink > (data.length / 64) * 0.024;
      });
    }, n);
  };
  const close = async () => {
    await key('x');
    await page.waitForFunction(() => !__game.game.scene.getScene('UI').overlay);
    await figures(0);
  };
  await page.goto(new URL('?visit=hall', base).href);
  await page.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && __game.g.rt.tick > 22);
  const names = await page.evaluate(() => {
    const g = __game.g,
      ui = __game.game.scene.getScene('UI');
    const faces = ui.textures.get('three-faces');
    const items = ui.textures.get('three-items'),
      places = ui.textures.get('three-places');
    const people = [...Object.keys(g.c.chars), ...Object.keys(g.c.animals), ...Object.keys(g.c.mobs), 'snow_golem'];
    const ids = [...Object.keys(g.c.regions), ...Object.keys(g.c.landmarks ?? {})];
    const art = [
      ...Object.values(g.c.stickers).map((k) => k.art),
      ...ids.map((id) => g.c.stickers['place_' + id]?.art ?? g.c.landmarks?.[id]?.art ?? 'map'),
    ];
    return [
      ...people.filter((id) => !faces.has('face_' + id)),
      ...Object.keys(g.c.items).filter((id) => !items.has(id)),
      ...art.filter((id) => !items.has(id) && !places.has(id) && !faces.has(id)),
    ];
  });
  assert.deepEqual(names, []);
  await key('m');
  await page.waitForTimeout(445);
  await snap('map');
  const centre = () =>
    page.evaluate(() => {
      const overlay = __game.game.scene.getScene('UI').overlay as unknown as {
        lens: { centre: { x: number; y: number } };
      };
      return { ...overlay.lens.centre, seen: __game.g.s.seen };
    });
  const start = await centre();
  await key('ArrowRight');
  const east = await centre();
  assert.ok(east.x > start.x && east.y === start.y && east.seen === start.seen);
  await key('Space');
  assert.deepEqual(await centre(), start);
  const bounds = await page.locator('canvas[data-world="three"]').boundingBox();
  assert.ok(bounds);
  await page.mouse.click(bounds.x + 0.47 * bounds.width, bounds.y + 0.4 * bounds.height);
  await page.waitForTimeout(145);
  const clicked = await centre();
  assert.ok(
    Math.abs(clicked.x - 0.47 * 1920) < 6 && Math.abs(clicked.y - 0.4 * 1080) < 6 && clicked.seen === start.seen,
  );
  await close();
  await key('e');
  await key('q');
  await figures(1);
  await snap('gear');
  await key('ArrowRight');
  await key('Space');
  await page.waitForFunction(() => !__game.g.s.gear.helmet);
  await page.waitForTimeout(1450);
  await snap('helmet-off');
  await close();
  console.log('Gear page, helmet removal and 82 portrait frames passed.');
  await page.evaluate(() => {
    const { c, s } = __game.g;
    s.met = Object.fromEntries(Object.keys(c.chars).map((id, i) => [id, i + 1]));
    s.stickers = Object.fromEntries(Object.keys(c.stickers).map((id, i) => [id, i + 1]));
    s.places = Object.fromEntries(
      [...Object.keys(c.regions), ...Object.keys(c.landmarks ?? {})].map((id) => [id, 1 as const]),
    );
  });
  await key('k');
  await key('ArrowRight');
  await figures(1);
  await snap('friends');
  await key('ArrowDown');
  for (let i = 0; i < 5; i++) await key('ArrowRight');
  await figures(1);
  await snap('other');
  await key('x'); // leave the grid and focus the page headings
  for (const section of ['creatures', 'treasures', 'places']) {
    await key('ArrowRight');
    await snap(section);
    const listing = await page.evaluate(() => {
      const overlay = __game.game.scene.getScene('UI').overlay as unknown as {
        cells: { pic: { visible: boolean; texture: { key: string } } }[];
      };
      return overlay.cells.filter((c) => c.pic.visible).map((c) => c.pic.texture.key);
    });
    assert.ok(
      listing.length > 0 && listing.every((k) => /^three-(faces|places|items)$/.test(k)),
      JSON.stringify(listing),
    );
  }
  console.log('All item names, sticker frames and three illustrated pages passed.');
  await close();
  const open = (name: string) => page.evaluate((n) => __game.game.scene.getScene('UI').open(n), name);
  // A selection can change while the previous model is still being read
  // back from the GPU. The turntable should never buy or transfer an item.
  const lookAt = async (menu: string, space: number) => {
    await page.waitForFunction(() => {
      const ui = __game.game.scene.getScene('UI');
      const keys = Object.keys(ui.textures.list).filter((k) => k.startsWith('three-item-'));
      if (keys.length !== 1) return false;
      const canvas = ui.textures.get(keys[0]!).getSourceImage() as HTMLCanvasElement;
      return canvas.getContext('2d')!.getImageData(160, 160, 1, 1).data[3]! > 155;
    });
    await snap(menu);
    const inventory = () =>
      page.evaluate(() => JSON.stringify([__game.g.s.emeralds, __game.g.s.bag, __game.g.s.recipes]));
    const before = await inventory();
    await page.mouse.click(bounds.x + (1 - space / 3840) * bounds.width, bounds.y + bounds.height / 2);
    await page.waitForFunction(() => {
      const overlay = __game.game.scene.getScene('UI').overlay as unknown as { preview?: { spinning: number } };
      return !!overlay?.preview?.spinning;
    });
    await page.waitForTimeout(280);
    assert.equal(await inventory(), before);
  };
  await key('e');
  await lookAt('stack', 1920 / 2 - (9 * 84 + 40 + 40 + 520) / 2);
  await close();
  await open('craft');
  await lookAt('recipe', 320);
  await close();
  await page.evaluate(() => __game.game.scene.getScene('UI').open('shop', 'shop'));
  await lookAt('shelf', 340);
  for (let i = 0; i < 5; i++) await key('ArrowDown');
  await snap('another-recipe');
  await close();
  await page.waitForFunction(
    () => !Object.keys(__game.game.scene.getScene('UI').textures.list).some((k) => k.startsWith('three-item-')),
  );
  console.log('Spun bag, recipe and shop models. No purchase or transfer. Released the preview textures.');
  await open('photo');
  await figures(18);
  await snap('cast');
  await key('ArrowUp');
  await snap('more');
  await close();
  await open('mirror');
  await figures(14);
  await snap('mirror');
  await key('ArrowRight');
  await key('Space');
  await page.waitForFunction(() => __game.g.s.hero === 'koala');
  await figures(0);
  await key('e');
  await key('q');
  await figures(1);
  await snap('after-change');
  await close();
  for (let i = 0; i < 3; i++) {
    // Close during a readback, then reopen immediately.
    await open('mirror');
    await page.waitForTimeout(25);
    await open('photo');
    await page.waitForTimeout(115);
    await close();
  }
  await page.waitForTimeout(370);
  assert.deepEqual(await page.evaluate(() => __game.errors), []);
  assert.deepEqual(errors, []);
  console.log('Journal, photo picker, mirror, change of hero and repeated swaps released all live figure textures.');
} finally {
  await browser.close();
  await server?.close();
}
