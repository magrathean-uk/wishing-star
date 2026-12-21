// Start from the real cover for every trip. The browser gets no save,
// profile, quiz answers or simulated state. Only keyboard events play.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { outings } from '../../src/game/viewMode.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: {
  scene: string;
  g?: Game;
  errors: string[];
  game: {
    scene: {
      getScene(id: string): {
        mode?: string;
        sel?: number;
        overlay?: object;
        view?: { space?: { land: { area: { id: string } } } };
        cover?: { card?: { visible: boolean; frame: { name: string } } };
      };
    };
  };
};
const n = process.argv.indexOf('--url'),
  selected = process.argv.indexOf('--only');
const only = selected < 0 ? outings : process.argv[selected + 1]!.split(',');
assert(only.every((id) => outings.some((place) => place === id)));
const file = process.argv.includes('--file'),
  apple = process.argv.includes('--webkit');
const server =
  n < 0 && !file
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base =
  server?.resolvedUrls?.local[0] ?? (n < 0 ? pathToFileURL('dist-3d-file/Amelia-3D.html').href : process.argv[n + 1]!);
const offline = new URL(base).protocol === 'file:';
assert(!file || offline);
const out = join(RESULTS, 'three', 'explore-' + (apple ? 'webkit' : 'chrome') + (offline ? '-offline' : ''));
await mkdir(out, { recursive: true });
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, offline });
  await page.addInitScript(quietPlayback);
  const errors: string[] = [];
  page.setDefaultTimeout(16000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
  });
  if (offline)
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('network request from file');
    });
  const snap = (label: string) => page.screenshot({ path: join(out, label + '.png') });
  const mode = async (value: string) => {
    await page.waitForFunction((value) => __game.game.scene.getScene('Title').mode === value, value);
  };
  const key = async (id = 'Space', ms = 104) => {
    await page.keyboard.press(id);
    await page.waitForTimeout(ms);
  };
  const titleAction = async (code: string, sel: number) => {
    await key(code, 32);
    await page.waitForFunction((sel) => __game.game.scene.getScene('Title').sel === sel, sel);
  };
  const item = async (id: string) => {
    await page.waitForFunction((id) => {
      const s = __game.g!.s;
      return (s.pouch[id] ?? 0) > 0 || s.bag.some((x) => x?.id === id);
    }, id);
  };
  for (const [i, id] of outings.entries()) {
    if (!only.includes(id)) continue;
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => '__game' in window && __game.scene.includes('Title'));
      await mode('menu');
      await page.waitForTimeout(400);
      await titleAction('ArrowDown', 1);
      await key('Enter');
      await mode('visits');
      await titleAction('ArrowUp', 13);
      await titleAction('ArrowLeft', 6);
      await key();
      await mode('places');
      const right = i >= 6;
      if (right) await titleAction('ArrowRight', 7);
      for (let j = 1; j <= i % 6; j++) await titleAction('ArrowDown', j + (right ? 7 : 0));
      await page.waitForFunction((id) => {
        const card = __game.game.scene.getScene('Title').cover?.card;
        return card?.visible && card.frame.name === id;
      }, id);
      if (i === 0 || i === 11) await snap(id + '-cover');
      await page.keyboard.press('Space');
      await page.waitForURL(/visit=/);
      await page.waitForFunction(
        () => '__game' in window && __game.scene.includes('UI') && (__game.g?.rt.tick ?? 0) > 47,
      );
      assert.equal(new URL(page.url()).searchParams.get('visit'), id);
      assert.equal(await page.locator('canvas[data-world=three]').count(), 1);
      const room =
        id === 'lookout' ? await page.evaluateHandle(() => __game.game.scene.getScene('World').view!.space!) : null;
      await key('Space', 350);
      switch (id) {
        case 'lighthouse':
          await page.waitForFunction(() => __game.g!.s.counts.lamp === __game.g!.s.day);
          break;
        case 'greenhouse':
          await page.waitForFunction(() => __game.g!.s.crops.length === 3);
          break;
        case 'school':
          await page.waitForFunction(() => (__game.g?.rt.mini?.t ?? 0) > 0.6);
          await snap('instructions');
          await key();
          await page.waitForFunction(() => __game.g?.rt.mini?.quiz?.kind === 0);
          await snap('maths');
          await key('ArrowRight');
          await page.waitForFunction(() => __game.g?.rt.mini?.quiz?.pick === 2);
          await key();
          await page.waitForFunction(() => __game.g?.rt.mini?.quiz?.kind === 1);
          if (process.argv.includes('--lesson')) {
            await snap('spelling');
            for (let i = 0; i < 11; i++) {
              const q = await page.evaluate(() => __game.g!.rt.mini!.quiz!);
              if (q.pick !== q.right) await key(q.right > q.pick ? 'ArrowRight' : 'ArrowLeft');
              await key();
              await page.waitForFunction((a) => __game.g!.rt.mini!.quiz!.asked > a, q.asked);
            }
            await page.waitForFunction(() => __game.g?.rt.mini?.st === 2 && __game.g.rt.mini.t > 2, null, {
              timeout: 100000,
            });
            assert.equal(await page.evaluate(() => __game.g!.rt.mini!.stars), 3);
            await snap('result');
            await key();
            await page.waitForFunction(() => !__game.g?.rt.mini);
          }
          break;
        case 'cafe':
        case 'workshop': {
          const shop = id === 'cafe';
          await page.waitForFunction(() => !!__game.game.scene.getScene('UI').overlay);
          await snap(id + '-counter');
          await key();
          await item(shop ? 'cookie' : 'iron_sword');
          break;
        }
        case 'lookout': {
          await page.waitForFunction(() => (__game.g?.rt.look?.t ?? 0) > 0.72);
          const island = await page.evaluateHandle(() => __game.game.scene.getScene('World').view!.space!);
          assert.equal(await island.evaluate((space) => space.land.area.id), 'island');
          await key('Space', 250);
          await page.waitForFunction(() => !__game.g?.rt.look);
          for (let j = 0; j < 5 && (await page.evaluate(() => !!__game.g?.rt.talk)); j++) await key('Space', 260);
          assert.equal(
            await room!.evaluate((space) => space === __game.game.scene.getScene('World').view!.space),
            true,
          );
          await snap('lookout-return');
          await key('Space', 310);
          await page.waitForFunction(() => (__game.g?.rt.look?.t ?? 0) > 0.72);
          assert.equal(
            await island.evaluate((space) => space === __game.game.scene.getScene('World').view!.space),
            true,
          );
          assert.deepEqual(
            await page.evaluate(() => {
              const { area, x, y } = __game.g!.s;
              return [area, x, y];
            }),
            ['lookout_in', 5.5, 3.5],
          );
          await room!.dispose();
          await island.dispose();
          break;
        }
        case 'trail':
          await item('string');
          break;
        case 'crater':
          for (let k = 0; k < 3; k++) {
            await page.waitForTimeout(420);
            await key('Space', 380);
          }
          await item('gold_ore');
          break;
        case 'treehouse':
          await page.waitForFunction(() => !!__game.g?.s.flags.site_treehouse);
          break;
        case 'mill':
          await page.waitForFunction(() => __game.g?.s.quests.p_mill?.done === true);
          break;
        case 'treasure':
          await page.waitForFunction(() => __game.g!.s.x < 72);
          break;
        case 'fireworks':
          for (let i = 0; i < 8 && !(await page.evaluate(() => __game.g?.s.quests.sq_king_fireworks?.done)); i++)
            await key('Space', 800);
          await item('rocket_item');
          await page.waitForTimeout(4090);
          break;
      }
      await page.waitForTimeout(180);
      await snap(id);
      assert.deepEqual(errors, []);
      assert.deepEqual(await page.evaluate(() => __game.errors), []);
      console.log(id, 'chosen by keyboard, preview and action matched');
    } catch (e) {
      console.error(id, errors.slice(0, 3));
      await snap(id + '-failed').catch(() => {});
      throw e;
    }
  }
} finally {
  await browser.close();
  await server?.close();
}
