// Read only the projected coordinates. Drive all actions through the real
// mouse, including letterboxing and changing the live camera's zoom.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import type { Game, Pt } from '../../src/core/types.ts';
import type { CameraRig } from '../../src/game/three/camera.ts';
import type { Walk } from '../../src/game/three/walk.ts';
import { RESULTS, quietPlayback } from './lib.ts';
declare const __game: {
  g: Game;
  scene: string;
  errors: string[];
  game: {
    scene: {
      getScene(key: string): {
        view: { project(x: number, z: number): Pt; pointer: { walk: Walk }; rig: CameraRig };
        overlay?: object;
      };
    };
  };
};
const arg = process.argv.indexOf('--url');
const apple = process.argv.includes('--webkit');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1]?.split(',') : null;
const folder = join(RESULTS, 'three', 'click-' + (apple ? 'webkit' : 'chrome'));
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
  const page = await browser.newPage({ viewport: { width: 1340, height: 851 } });
  await page.addInitScript(quietPlayback);
  page.setDefaultTimeout(9800);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
  });
  const snap = (name: string) => page.screenshot({ path: join(folder, name + '.png') });
  const click = async (x: number, y: number, right = false) => {
    const r = await page.locator('canvas[data-world=three]').boundingBox();
    assert.ok(r);
    assert.ok(x > 0 && x < 1920 && y > 0 && y < 1080, 'Point outside the viewport ' + x + ', ' + y);
    await page.mouse.click(r.x + (r.width * x) / 1920, r.y + (r.height * y) / 1080, {
      button: right ? 'right' : 'left',
    });
  };
  const at = async (x: number, z: number, lift = 0) => {
    const pt = await page.evaluate(([x, z]) => __game.game.scene.getScene('World').view.project(x, z), [x, z]);
    await click(pt.x, pt.y - lift);
  };
  let id = '';
  const visit = async (name: string) => {
    id = name;
    await page.goto(new URL('?visit=' + name, base).href);
    await page.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && __game.g.rt.tick > 48);
    await page.waitForTimeout(350);
  };
  try {
    if (!only || only.includes('bridge')) {
      await visit('bridge');
      await at(79.42, 46.3);
      await page.waitForFunction(() => !!__game.g.s.flags.site_north_bridge && __game.g.rt.mode === 'cut');
      const rect = await page.locator('canvas[data-world=three]').boundingBox();
      assert.ok(rect);
      await page.mouse.move(rect.x + (rect.width * 1844) / 1920, rect.y + (rect.height * 76) / 1080);
      await page.mouse.down();
      await page.waitForFunction(() => __game.g.rt.mode === 'play');
      await page.mouse.up();
      await page.waitForTimeout(500);
      await at(79.38, 42.62);
      await page.waitForTimeout(312);
      await snap('walking');
      await page.waitForFunction(() => __game.g.s.y < 42.75);
      await page.waitForTimeout(445);
      const zoom = () =>
        page.evaluate(() => {
          const { rig } = __game.game.scene.getScene('World').view;
          return rig.following ? rig.focusDistance : rig.width;
        });
      const before = await zoom();
      await page.mouse.move(654, 399);
      await page.mouse.wheel(0, -209);
      await page.waitForTimeout(570);
      const after = await zoom();
      assert.ok(after < before);
      // At full zoom the far end of the deck is under the hotbar.
      // Pick a slot, verify the HUD took the click and then walk back.
      await click(725, 1010);
      await page.waitForFunction(() => __game.g.s.hot === 1);
      assert.ok(await page.evaluate(() => __game.g.s.y < 42.8));
      const behind = await page.evaluate(() => __game.game.scene.getScene('World').view.rig.following);
      // Face back across the bridge so both landing points are visible.
      for (let i = 0; i < (behind ? 4 : 1); i++) await click(1599, 67);
      await page.waitForFunction(() => {
        const { rig } = __game.game.scene.getScene('World').view;
        return rig.following ? Math.abs(rig.bearing - (Math.PI * 2) / 3) < 0.08 : rig.quarter === 1;
      });
      await page.waitForTimeout(980);
      await at(78.81, 44.75);
      await page.waitForFunction(() => __game.g.s.y > 44.63);
      await page.waitForTimeout(390);
      await at(78.69, 46.4);
      await page.waitForFunction(() => __game.g.s.y > 46.24);
      await snap('back');
      await click(1524, 67);
      await page.waitForFunction(() => {
        const { rig } = __game.game.scene.getScene('World').view;
        return rig.following ? Math.abs(Math.cos(rig.bearing)) > 0.95 : rig.quarter === 0;
      });
      await click(1298, 949);
      await page.waitForFunction(() => __game.g.rt.paused);
      await snap('bag');
      await click(1087, 569, true);
      await page.waitForFunction(() => !__game.g.rt.paused);
      console.log('Repair, crossing, zoom, return and bag passed.');
    }
    if (!only || only.includes('home')) {
      await visit('home');
      await at(74.5, 74.15);
      await page.waitForFunction(() => __game.g.s.area === 'cottage');
      await page.waitForTimeout(705);
      const npc = await page.evaluate(() => {
        const mum = __game.g.rt.npcs.find((n) => n.id === 'mum' && n.area === 'cottage')!;
        return [mum.x, mum.y];
      });
      await at(npc[0], npc[1], 105);
      await page.waitForTimeout(293);
      await snap('approach');
      await page.waitForFunction(() => __game.g.rt.talk?.who === 'mum');
      await page.waitForTimeout(720);
      await snap('talk');
      for (let i = 0; i < 4; i++) {
        if (!(await page.evaluate(() => !!__game.g.rt.talk))) break;
        await click(1065, 865);
        await page.waitForTimeout(342);
      }
      await page.waitForFunction(() => __game.g.s.quests.prologue!.step >= 2);
      console.log('Entered the cottage, approached Mum, spoke and advanced the story.');
    }
    if (!only || only.includes('fishing')) {
      await visit('fishing');
      await at(80.5, 46.5);
      await page.waitForFunction(() => __game.g.rt.fish?.st === 2);
      await click(630, 665);
      await page.waitForFunction(() => __game.g.s.counts.fish === 1);
      await snap('caught');
      console.log('Cast into the river and caught a fish.');
    }
    if (!only || only.includes('forest')) {
      await visit('forest');
      await click(987, 492, true);
      await page.waitForFunction(() => __game.g.rt.shots.some((s) => s.kind === 'arrow' && !s.hostile));
      await snap('bow');
      console.log('Fired an arrow with the secondary button.');
    }
    if (!only || only.includes('train')) {
      await visit('train');
      await page.waitForFunction(() => __game.g.rt.train?.leg === 0);
      await page.waitForTimeout(210);
      await snap('ticket');
      const stop = await page.evaluate(() => __game.g.rt.train!.via[1]!);
      await click(225, 196);
      await page.waitForFunction(() => __game.g.rt.train?.requestedStop === 1);
      await snap('requested');
      await page.waitForFunction(() => !__game.g.rt.train, undefined, { timeout: 30000 });
      assert(
        await page.evaluate((id) => {
          const g = __game.g,
            p = g.c.railway!.stations.find((s) => s.id === id)!;
          return Math.hypot(g.s.x - p.px, g.s.y - p.py) < 0.1;
        }, stop),
      );
      console.log('Got off at the intermediate platform using the ticket.');
    }
    if (!only || only.includes('build')) {
      await visit('build');
      const { cx, cy } = await page.evaluate(() => __game.g.rt.build!);
      await at(cx + 1.5, cy + 0.5);
      await page.waitForFunction((x) => __game.g.rt.build?.cx === x, cx + 1);
      await page.waitForTimeout(340);
      await at(cx + 0.5, cy + 0.5);
      await page.waitForFunction((x) => __game.g.rt.build?.cx === x, cx);
      await page.waitForTimeout(500);
      const count = await page.evaluate(() => __game.g.s.placed.length);
      await at(cx + 0.5, cy + 0.5);
      await page.waitForFunction((n) => __game.g.s.placed.length === n + 1, count);
      await snap('placed');
      await click(910, 555, true);
      await page.waitForFunction((n) => __game.g.s.placed.length === n, count);
      console.log('Moved a placement preview, placed it and took it back.');
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    await snap('stopped-' + id);
    console.log(
      'Stopped in',
      id,
      errors.slice(0, 2),
      await page
        .evaluate(() => {
          const g = __game.g,
            s = g.s,
            rt = g.rt,
            walk = __game.game.scene.getScene('World').view.pointer.walk;
          return {
            mode: rt.mode,
            clip: rt.clip,
            area: s.area,
            x: s.x,
            z: s.y,
            tick: rt.tick,
            paused: rt.paused,
            dir: s.dir,
            aim: walk.aim?.kind,
            point: walk.marker,
            refused: walk.refused,
            build: rt.build,
            hint: rt.hint,
          };
        })
        .catch(() => null),
    );
    throw e;
  }
} finally {
  await browser.close();
  await server?.close();
}
