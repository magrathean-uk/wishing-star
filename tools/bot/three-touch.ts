// Exercise the actual page controls, including taps on the letterboxed game.
// No movement, saves, menu selections or story flags are set through debug.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { games } from '../../src/game/viewMode.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: {
  g?: Game;
  scene: string;
  errors: string[];
  game: {
    registry: {
      get(id: 'three-bearing'): {
        quarter: number;
        following: boolean;
        bearing: number;
        follow: { pitch: number; range: number; autoTurn: boolean; dragSpeed: number };
      };
    };
    scene: {
      getScene(id: string): {
        mode?: string;
        frameRateShown?: boolean;
        hintText?: { visible: boolean };
        sel?: number;
        overlay?: { mode?: string; preview?: { spinning: number }; lens?: { centre: { x: number; y: number } } };
      };
    };
  };
};
const arg = process.argv.indexOf('--url');
const safari = process.argv.includes('--webkit');
const mouse = process.argv.includes('--mouse');
const out = join(RESULTS, 'three', (safari ? 'webkit' : 'chrome') + (mouse ? '-mouse' : '-touch'));
await mkdir(out, { recursive: true });
const server =
  arg < 0
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base = server?.resolvedUrls?.local[0] ?? process.argv[arg + 1]!;
const browser = safari
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    hasTouch: !mouse,
    ...(!mouse
      ? {
          userAgent:
            'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
        }
      : {}),
  });
  await page.addInitScript(quietPlayback);
  page.setDefaultTimeout(18000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|shader error/i.test(m.text())) errors.push(m.text());
  });
  const still = (name: string) => page.screenshot({ path: join(out, name + '.png') });
  const tap = async (x: number, y: number) => {
    const rect = await page.locator('#game canvas:not([data-world])').first().boundingBox();
    assert.ok(rect);
    const xx = rect.x + (rect.width * x) / 1920,
      yy = rect.y + (rect.height * y) / 1080;
    if (mouse) await page.mouse.click(xx, yy);
    else await page.touchscreen.tap(xx, yy);
    await page.waitForTimeout(176);
  };
  const button = (code: string) => page.locator(`#touch.on [data-key="${code}"]`);
  // Start an activity while the left thumb is already down. The same
  // thumb must still work when the activity uses directional controls.
  const holdAndUse = async () => {
    const cdp = await page.context().newCDPSession(page);
    const bounds = await button('Space').boundingBox();
    assert.ok(bounds);
    const hand = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, id: 2 };
    const stick = { x: 158, y: 476, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick, hand] });
    return async () => {
      stick.y += 65;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [stick, hand] });
      await page.waitForTimeout(186);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    };
  };
  const home = async () => {
    await page.goto(base);
    await page.waitForFunction(() => '__game' in window && __game.scene.includes('Title'));
    await page.waitForTimeout(490);
  };
  const explore = async () => {
    await tap(467, 647);
    await page.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'visits');
  };
  const ready = async (id: string) => {
    await page.waitForURL(/visit=/);
    await page.waitForFunction(
      () => '__game' in window && __game.scene.includes('UI') && (__game.g?.rt.tick ?? 0) > 40,
    );
    assert.equal(new URL(page.url()).searchParams.get('visit'), id);
    assert.equal(await page.locator('canvas[data-world=three]').count(), 1);
  };
  try {
    await home();
    await still('title');
    await tap(467, 865);
    await page.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'options');
    await tap(234, 459);
    await tap(234, 562);
    await page.waitForFunction(() => localStorage.ws_3d_christmas === 'off' && localStorage.ws_3d_music === '0.5');
    await still('options');
    await tap(467, 871);
    await explore();
    await still('visits');
    // A page link is in the last row of the first column.
    await tap(295, 921);
    await page.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'places');
    await still('places');
    await tap(295, 921);
    await page.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'visits');
    await tap(295, 921);
    await page.waitForFunction(() => __game.game.scene.getScene('Title').mode === 'places');
    if (mouse) {
      // Hover previews a different stop. Click directly on its photo.
      const rect = await page.locator('#game canvas:not([data-world])').first().boundingBox();
      assert.ok(rect);
      await page.mouse.move(rect.x + (rect.width * 295) / 1920, rect.y + (rect.height * 501) / 1080);
      await page.waitForFunction(() => __game.game.scene.getScene('Title').sel === 2);
      await tap(1476, 202);
    } else await tap(295, 501);
    await ready('school');
    const act = async () => {
      if (mouse) await page.keyboard.press('Space');
      else await button('Space').tap();
    };
    await act();
    await page.waitForFunction(() => (__game.g?.rt.mini?.t ?? 0) > 0.55);
    await act();
    await page.waitForFunction(() => __game.g?.rt.mini?.st === 1 && __game.g?.rt.mini?.quiz);
    await page.waitForTimeout(350);
    await still('quiz');
    const first = await page.evaluate(() => __game.g!.rt.mini!.quiz!.right);
    await tap(480 * (1 + first), 775);
    await page.waitForFunction(() => __game.g?.rt.mini?.score === 1);
    await page.waitForFunction(() => __game.g?.rt.mini?.quiz?.kind === 1);
    await still('spelling');
    console.log('Opened both pages and answered a question at the blackboard.');
    await home();
    await explore();
    await tap(819, 291 + 3 * 105);
    await ready('playground');
    assert.equal(await page.evaluate(() => __game.g!.s.opts.music), 0.5);
    if (!mouse) {
      const walkAway = safari ? undefined : await holdAndUse();
      if (!walkAway) await button('Space').tap();
      await page.waitForFunction(() => __game.g?.rt.fun?.move === 'swing');
      await page.waitForTimeout(800);
      await still('swing');
      if (walkAway) {
        await walkAway();
        assert.equal(await page.evaluate(() => !!__game.g?.rt.fun), false, 'walk off a swing without lifting');
      }
    }
    console.log('Picked the weather and volume, opened the right column and visited the playground.');
    await home();
    await explore();
    await tap(295, 291);
    await ready('bridge');
    if (!mouse) {
      const shortcuts = await page.locator('#touch.on .row:not(.hide) img').evaluateAll((imgs) =>
        imgs.map((el) => {
          const i = el as HTMLImageElement;
          return (
            i.complete &&
            i.naturalWidth > 0 &&
            i.getBoundingClientRect().width > 21 &&
            getComputedStyle(i).visibility === 'visible'
          );
        }),
      );
      assert.deepEqual(shortcuts, Array(7).fill(true), 'seven shortcut pictures must be ready at first play');
      assert.equal(await button('Space').getAttribute('aria-label'), 'Fix');
      assert.equal(
        await page.evaluate(() => __game.game.scene.getScene('UI').hintText!.visible),
        false,
        'one Fix label on touch',
      );
      await still('river');
      if (!safari && (await page.evaluate(() => __game.game.registry.get('three-bearing').following))) {
        // At the bridge the view starts due north. Looking left turns the camera's
        // arm to the right, and looking up lowers its angle above the horizon.
        const cdp = await page.context().newCDPSession(page);
        const pitch = await page.evaluate(() => __game.game.registry.get('three-bearing').follow.pitch);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 720, y: 384 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 660, y: 344 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
        await page.waitForFunction((start) => {
          const rig = __game.game.registry.get('three-bearing');
          return rig.bearing > 0.25 && rig.follow.pitch < start - 0.1;
        }, pitch);
        await tap(1524, 67);
        await page.waitForFunction(() => Math.abs(__game.game.registry.get('three-bearing').bearing) < 0.01);
      }
      await tap(1448, 67);
      await page.waitForFunction(() => {
        const rig = __game.game.registry.get('three-bearing');
        return rig.following ? Math.abs(rig.bearing + Math.PI / 6) < 0.01 : rig.quarter === 3;
      });
      await page.waitForTimeout(906);
      await still('compass');
      await tap(1524, 67);
      await page.waitForFunction(() => {
        const rig = __game.game.registry.get('three-bearing');
        return rig.following ? Math.abs(rig.bearing) < 0.01 : rig.quarter === 0;
      });
      assert.equal(await page.evaluate(() => !!__game.g!.s.flags.site_north_bridge), false);
      console.log('Compass handled the tap and reset without building the bridge.');
      await button('Space').tap();
      await page.waitForFunction(() => __game.g?.s.flags.site_north_bridge === 1);
      if (!safari) {
        const cdp = await page.context().newCDPSession(page);
        const down = (x: number, y: number) =>
          cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        const lift = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForFunction(() => {
          const btn = document.querySelector<HTMLElement>('#touch.on [data-key="KeyX"]:not(.hide)');
          if (btn?.textContent !== 'Skip') return false;
          const rect = btn.getBoundingClientRect();
          return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === btn;
        });
        const back = await button('KeyX').boundingBox();
        assert.ok(back);
        await down(back.x + back.width / 2, back.y + back.height / 2);
        await page.waitForFunction(() => __game.g?.rt.mode === 'play');
        await lift();
        await down(179, 594);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 179, y: 475 }] });
        await page.waitForFunction(() => __game.g!.s.y < 46);
        await still('stick');
        await page.waitForFunction(() => __game.g!.s.y < 42.7);
        await lift();
        await page.waitForFunction(() => __game.g!.s.quests.ch3!.step >= 2);
        console.log('Held Skip, dragged the stick and crossed the bridge.');
        const point = () => page.evaluate(() => [__game.g!.s.x, __game.g!.s.y] as const);
        const [x, y] = await point();
        const move = { id: 1, x: 192, y: 432 };
        const turn = { id: 2, x: 694, y: 385 };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [move, turn] });
        move.y += 90;
        turn.x += 100;
        turn.y -= 45;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [move, turn] });
        await page.waitForFunction(
          ([x, y]) =>
            Math.hypot(__game.g!.s.x - x, __game.g!.s.y - y) > 0.22 &&
            Math.abs(__game.game.registry.get('three-bearing').bearing) > 0.3,
          [x, y] as const,
        );
        await still('two-thumbs');
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        await page.waitForTimeout(350);
        const stopped = await point();
        await page.waitForTimeout(260);
        assert.deepEqual(await point(), stopped, 'interruption released both thumbs');
        assert.equal(await page.locator('#touch .stick.show').count(), 0);
        await cdp.detach();
        console.log('Moved and turned with two fingers, then cancelled both touches.');
      } else {
        // WebKit only exposes taps. Read each speech bubble to the end.
        for (let i = 0; i < 30; i++) {
          await page.waitForFunction(() => !__game.g!.rt.cut || !!__game.g!.rt.talk);
          if (!(await page.evaluate(() => !!__game.g!.rt.cut))) break;
          await button('Space').tap();
          await page.waitForTimeout(340);
        }
        await page.waitForFunction(() => __game.g?.rt.mode === 'play');
      }
      await button('KeyP').tap();
      await page.waitForFunction(() => __game.g?.rt.paused);
      await page.waitForTimeout(385);
      await still('pause');
      const chooseRow = (i: number) => tap(963, 275 + 84 * i);
      const openCamera = async () => {
        await page.waitForFunction(() => __game.game.scene.getScene('UI').overlay?.mode === 'main');
        await chooseRow(6);
        await page.waitForFunction(() => __game.game.scene.getScene('UI').overlay?.mode === 'camera');
      };
      await openCamera();
      await chooseRow(2);
      await page.waitForFunction(() => __game.game.registry.get('three-bearing').follow.range === 2);
      await chooseRow(3);
      await page.waitForFunction(() => !__game.game.registry.get('three-bearing').follow.autoTurn);
      await chooseRow(4);
      await page.waitForFunction(() => __game.game.registry.get('three-bearing').follow.dragSpeed === 2);
      await chooseRow(5);
      await page.waitForFunction(() => __game.game.scene.getScene('UI').frameRateShown);
      await still('camera');
      await chooseRow(1);
      await page.waitForFunction(() => !__game.g?.rt.paused && !__game.game.registry.get('three-bearing').following);
      await page.waitForTimeout(260);
      await still('overhead');
      await button('KeyP').tap();
      await openCamera();
      await chooseRow(0);
      await page.waitForFunction(() => !__game.g?.rt.paused && __game.game.registry.get('three-bearing').following);
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.locator('#touch-card.on').waitFor();
      await page.setViewportSize({ width: 1180, height: 688 });
      await page.locator('#touch-card.on').waitFor({ state: 'hidden' });
      await page.waitForFunction(() => {
        const row = document.querySelector<HTMLElement>('#touch .row')!.getBoundingClientRect();
        const hud = document.querySelector('#game canvas:not([data-world])')!.getBoundingClientRect();
        const buttons = document.querySelectorAll('#touch .row [data-key]');
        return (
          row.top >= 0 &&
          row.bottom < hud.top + hud.height * 0.24 &&
          row.left >= hud.left + hud.width * 0.31 &&
          row.right <= hud.left + hud.width * 0.72 &&
          buttons.length === 7 &&
          Array.from(buttons).every((b) => {
            const r = b.getBoundingClientRect();
            return (
              r.width >= 44 &&
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[data-key]') === b
            );
          })
        );
      });
      await still('rotated');
      console.log('Switched views, set follow, speed, distance and FPS, then turned the tablet and resumed.');
      await button('KeyM').tap();
      await page.waitForFunction(() => __game.g?.rt.paused);
      await page.waitForTimeout(385);
      await still('map');
      const before = await page.evaluate(() => __game.g!.s.seen);
      await tap(917, 609);
      await page.waitForFunction(
        () => Math.abs((__game.game.scene.getScene('UI').overlay?.lens?.centre.x ?? 0) - 917) < 5,
      );
      await still('map-zoom');
      assert.equal(await page.evaluate(() => __game.g!.s.seen), before);
      await button('KeyX').tap();
      await page.waitForFunction(() => !__game.g?.rt.paused);
      console.log('Repaired the bridge, paused, checked the map and resumed.');
      await page.goto(new URL('?visit=forest', base).href);
      await ready('forest');
      assert.deepEqual(
        await page.evaluate(() => {
          const { following, follow } = __game.game.registry.get('three-bearing');
          return [following, follow.range, follow.autoTurn, follow.dragSpeed];
        }),
        [true, 2, false, 2],
        'camera choices survived the next visit',
      );
      await button('KeyE').tap();
      await page.waitForFunction(() => !!__game.game.scene.getScene('UI').overlay?.preview);
      await page.waitForTimeout(446);
      const inventory = await page.evaluate(() => JSON.stringify(__game.g!.s.bag));
      await tap(1781, 537);
      await page.waitForFunction(() => !!__game.game.scene.getScene('UI').overlay?.preview?.spinning);
      await still('model');
      assert.equal(await page.evaluate(() => JSON.stringify(__game.g!.s.bag)), inventory);
      await button('KeyX').tap();
      await page.waitForFunction(() => !__game.g?.rt.paused);
      console.log('Turned a model in the bag by touch. The stack stayed put.');
      await page.goto(new URL('?visit=fishing', base).href);
      await ready('fishing');
      if (!safari) {
        const cancelCast = await holdAndUse();
        await page.waitForFunction(() => __game.g?.rt.fish?.st === 1);
        await cancelCast();
        assert.equal(await page.evaluate(() => !!__game.g?.rt.fish), false, 'walk off while waiting for a bite');
        await page.goto(new URL('?visit=fishing', base).href);
        await ready('fishing');
      }
      await button('Space').tap();
      await page.waitForFunction(() => __game.g?.rt.fish?.st === 1);
      assert.equal(await button('Space').isVisible(), false);
      await page.waitForFunction(
        () =>
          __game.g?.rt.fish?.st === 2 &&
          document.querySelector('#touch.on [data-key="Space"]')?.textContent === 'Catch',
      );
      await button('Space').tap();
      await page.waitForFunction(() => __game.g?.s.counts.fish === 1);
      await still('caught');
      console.log('Caught a fish. The button appeared only on a bite.');
      await page.goto(new URL('?visit=train', base).href);
      await ready('train');
      await page.waitForFunction(() => __game.g?.rt.train?.leg === 0);
      await page.waitForTimeout(306);
      await still('train');
      await button('Space').tap();
      await page.waitForFunction(() => __game.g?.rt.train?.requestedStop === 1);
      await still('requested');
      console.log('Asked for an intermediate stop by touch.');
    }
    if (!mouse) {
      await home();
      await tap(467, 756);
      const waitMenu = () =>
        page.waitForFunction(
          () =>
            '__game' in window &&
            __game.scene.includes('Title') &&
            __game.game.scene.getScene('Title').mode === 'games',
        );
      await waitMenu();
      await still('practice');
      for (const [i, id] of games.entries()) {
        if (id !== 'targets' && !process.argv.includes('--games')) continue;
        await page.waitForTimeout(370);
        await tap(i < 4 ? 295 : 819, 349 + (i % 4) * 111);
        await ready(id);
        await page.waitForFunction(() => __game.g?.rt.mini?.st === 0);
        await still(id + '-start');
        if (i % 2) await tap(960, i % 4 === 3 ? 978 : 228);
        else await button('Space').tap();
        await page.waitForFunction(() => __game.g?.rt.mini?.st === 1);
        await page.waitForFunction(() => (__game.g?.rt.mini?.t ?? 0) > 1.8);
        if (id === 'targets') {
          await button('Space').tap();
          await page.waitForFunction(() => (__game.g?.rt.mini?.n[9] ?? 0) > 0);
        }
        await still(id + '-play');
        await button('KeyX').tap();
        await waitMenu();
        assert.equal(await page.evaluate(() => __game.game.scene.getScene('Title').sel), i < 4 ? i : i + 1);
        console.log(id, 'opened, started and left by touch.');
      }
    }
    await home();
    await tap(467, 538);
    await page.waitForFunction(() => __game.scene.includes('HeroSelect'));
    await tap(144, 94);
    await page.waitForFunction(() => __game.scene.includes('Title'));
    await tap(467, 538);
    await page.waitForFunction(() => __game.scene.includes('HeroSelect'));
    if (safari || mouse) await tap(551, 515);
    else {
      // A thumb resting on the lower margin must not swallow a second
      // finger's tap on a hero on the same side of the screen.
      const cdp = await page.context().newCDPSession(page);
      const grip = { x: 40, y: 738, id: 1 };
      const hero = { x: 294, y: 371, id: 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [grip] });
      await page.waitForTimeout(740);
      // Send the tap's down and up together. Waiting for the first reply can
      // take over 700 ms on a slow renderer, which the game reads as a hold.
      await Promise.all([
        cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [grip, hero] }),
        cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
      ]);
      await cdp.detach();
    }
    await page.waitForFunction(() => __game.game.scene.getScene('HeroSelect').sel === 1);
    await page.waitForTimeout(380);
    await still('koala');
    await tap(960, 905);
    await page.waitForFunction(() => __game.g?.rt.cut?.id === 'intro' && __game.g.rt.mode === 'talk');
    assert.equal(await page.evaluate(() => __game.g!.s.hero), 'koala');
    assert.equal(await page.evaluate(() => __game.g!.s.xmas), false);
    assert.deepEqual(await page.evaluate(() => __game.errors), []);
    assert.deepEqual(errors, []);
    console.log('Back from the gallery, picked Koala and started the story. Options survived the visits.');
  } catch (err) {
    console.error(
      'At',
      page.url(),
      await page.evaluate(
        () =>
          '__game' in window && [
            __game.scene,
            __game.g?.s.area,
            __game.g?.rt.mode,
            __game.g?.s.x,
            __game.g?.s.y,
            document.querySelector('#touch')?.textContent,
          ],
      ),
      errors,
    );
    await still('failure');
    throw err;
  }
} finally {
  await browser.close();
  await server?.close();
}
