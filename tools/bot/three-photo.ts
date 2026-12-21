// Exercise the actual browser save path, including the PNG bytes. No
// changes through the debug API, and no access to real profile storage.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import sharp from 'sharp';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { RESULTS, quietPlayback } from './lib.ts';
declare const __game: { g?: Game; scene: string; errors: string[] };
const arg = process.argv.indexOf('--url'),
  apple = process.argv.includes('--webkit'),
  touch = apple || process.argv.includes('--touch');
const folder = join(RESULTS, 'three', 'photo-' + (apple ? 'webkit' : touch ? 'pad' : 'desktop'));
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
  const page = await browser.newPage({
    acceptDownloads: true,
    hasTouch: touch,
    viewport: touch ? { width: 1024, height: 768 } : { width: 1440, height: 810 },
  });
  await page.addInitScript(quietPlayback);
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
  });
  const still = (name: string) => page.screenshot({ path: join(folder, name + '.png') });
  const key = (name: string) => page.keyboard.press(name, { delay: 55 });
  const tick = () => page.evaluate(() => __game.g!.rt.tick);
  const state = () =>
    page.evaluate(() => {
      const { s, rt } = __game.g!;
      return {
        tick: rt.tick,
        mode: rt.mode,
        x: s.x,
        y: s.y,
        hp: s.hp,
        day: s.day,
        time: s.time,
        area: s.area,
        shots: rt.shots.length,
        train: rt.train?.phase,
        shards: s.shards,
        dir: s.dir,
        quests: s.quests,
        bag: s.bag,
        errors: __game.errors,
      };
    });
  const control = async (name: string) => {
    const el = page.locator('#star-photo [data-action="' + name + '"]');
    if (touch) await el.tap();
    else await el.click();
    await page.waitForTimeout(124);
  };
  const overlay = page.locator('#star-photo');
  const visit = async (id: string) => {
    await page.goto(new URL('?visit=' + id, base).href);
    await page.waitForFunction(
      () => '__game' in window && __game.scene.includes('UI') && (__game.g?.rt.tick ?? 0) > 98,
    );
    if (touch) {
      await page.locator('#touch.on [data-key="KeyP"]').tap();
      await page.waitForFunction(() => __game.g!.rt.paused);
      await page.waitForTimeout(373);
      await still(id + '-pause');
      const box = (await page.locator('#game canvas:not([data-world])').first().boundingBox())!;
      await page.touchscreen.tap(box.x + (box.width * 797) / 1920, box.y + (box.height * (250 + 6 * 84 + 26)) / 1080);
    } else await key('c');
    await overlay.waitFor({ state: 'visible' });
    await page.waitForTimeout(242);
    assert.ok(await page.locator('#game canvas:not([data-world])').first().isHidden());
    if (touch) assert.ok(await page.locator('#touch').isHidden());
  };
  const frame = async (name: string) => {
    const download = page.waitForEvent('download');
    await control('save');
    const file = await download;
    const path = join(folder, name + '.png');
    assert.match(file.suggestedFilename(), /^Wishing-Star-.*\.png$/);
    await file.saveAs(path);
    const { format, width, height } = await sharp(path).metadata();
    assert.deepEqual([format, width, height], ['png', 1920, 1080]);
    const data = await sharp(path).resize(128, 72).removeAlpha().raw().toBuffer();
    assert.ok(data.some((n) => n > 156) && data.some((n) => n < 44), 'blank photograph');
    return data;
  };
  await visit('bridge');
  const at = await state();
  await still('controls');
  const before = await frame('river');
  if (!touch) {
    await page.mouse.move(1080, 422);
    await page.mouse.down();
    await page.mouse.move(415, 382, { steps: 15 });
    await page.mouse.up();
    await page.mouse.wheel(0, -172);
    await page.keyboard.down('a');
    await page.waitForTimeout(432);
    await page.keyboard.up('a');
  } else {
    await control('left');
    await control('raise');
    await control('closer');
  }
  const turn = await frame('orbit');
  const diff = (a: Buffer, b: Buffer) => a.reduce((n, v, i) => n + Math.abs(v - b[i]!), 0) / a.length;
  assert.ok(diff(before, turn) > 10, 'camera did not turn');
  await control('reset');
  const reset = await frame('reset');
  assert.ok(diff(before, reset) < 0.65, 'reset did not restore the shot');
  await control('hero');
  const hero = await frame('portrait');
  assert.ok(diff(hero, before) > 15);
  await control('hide');
  assert.ok(await page.locator('#star-photo nav').isHidden());
  await still('hidden');
  if (touch) await page.touchscreen.tap(357, 338);
  else await key('h');
  await page.locator('#star-photo nav').waitFor();
  assert.deepEqual(await state(), at);
  await control('leave');
  await overlay.waitFor({ state: 'detached' });
  await page.waitForFunction((t) => __game.g!.rt.tick > t + 38, at.tick);
  assert.ok(await page.locator('#game canvas:not([data-world])').first().isVisible());
  if (touch) assert.ok(await page.locator('#touch').isVisible());
  await still('resumed');
  console.log('Turned and reset, downloaded four clean 1920x1080 files and resumed on the same spot.');
  if (!touch) {
    await page.keyboard.down('ArrowLeft');
    await page.waitForFunction((x) => __game.g!.s.x < x - 0.3, at.x);
    await page.keyboard.up('ArrowLeft');
    await visit('train');
    const start = await tick();
    await key('1');
    await key('ArrowRight');
    await page.waitForTimeout(620);
    assert.equal(await tick(), start);
    await still('train');
    await key('Escape');
    await overlay.waitFor({ state: 'detached' });
    await page.waitForFunction((t) => __game.g!.rt.tick > t + 50, start);
    assert.ok(await page.evaluate(() => !!__game.g!.rt.train && !__game.g!.rt.paused));
    console.log('Movement resumed. Train paused, turned and continued the journey.');
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(await page.evaluate(() => __game.errors), []);
} finally {
  await browser.close();
  await server?.close();
}
