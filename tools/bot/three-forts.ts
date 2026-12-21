// Open a saved position in front of each hiding place. Only regular key
// presses after Continue. Check the live model, then watch the same hero
// emerge at the entrance and regain control.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import { serialize } from '../../src/core/save.ts';
import type { Game } from '../../src/core/types.ts';
import { visitState } from '../../src/game/three/visit.ts';
import { RESULTS, openTitle, tap, waitTitleMenu, quietPlayback } from './lib.ts';

type StageRead = {
  players: { at(id: number): { position: { x: number; z: number } } | undefined };
  space: { play: { root: { getObjectByName(name: string): { visible: boolean } | undefined } } };
};
declare const __game: {
  scene: string;
  g: Game;
  errors: string[];
  game: { scene: { getScene(name: 'World'): { view: StageRead } } };
};
const apple = process.argv.includes('--webkit');
const arg = process.argv.indexOf('--url');
const server =
  arg < 0
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base = server?.resolvedUrls?.local[0] ?? process.argv[arg + 1]!;
const browser = await (apple ? webkit.launch() : chromium.launch({ channel: process.env.THREE_BROWSER }));
const out = join(RESULTS, 'three', apple ? 'forts-webkit' : 'forts');
await mkdir(out, { recursive: true });
const entries = Object.values(visitState('bridge').c.areas).flatMap((a) =>
  a.objects
    .filter((o) => o.type === 'blanket_fort' || o.type === 'tree_den' || o.type === 'cardboard_fort')
    .map((o) => [a.id, o.id] as const),
);
assert.equal(entries.length, 4);
try {
  for (const [area, id] of entries.sort((a, b) => Number(b[0] === 'bing_in') - Number(a[0] === 'bing_in'))) {
    const g = visitState('bridge');
    const o = g.c.areas[area]!.objects.find((it) => it.id === id)!;
    const d = g.c.objects[o.type]!;
    const x = o.x + (d.w ?? 1) / 2,
      y = o.y + (d.h ?? 1) + 0.54;
    g.s.flags.site_fort = 1;
    Object.assign(g.s, { hero: 'bing', area, x, y, dir: 'up' });
    if (!g.s.heroes.includes('bing')) g.s.heroes.push('bing');
    const page = await browser.newPage({
      viewport: { width: 1600, height: 900 },
      reducedMotion: apple ? 'reduce' : 'no-preference',
    });
    await page.addInitScript(quietPlayback);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(10000);
    const snap = async (tag: string) => page.screenshot({ path: join(out, id + '-' + tag + '.png') });
    await page.addInitScript((save) => {
      localStorage.setItem('ws_3d_save_1', save);
      localStorage.setItem('ws_3d_christmas', 'off');
    }, serialize(g));
    try {
      await openTitle(page, base);
      await waitTitleMenu(page);
      await tap(page, 'Space');
      await page.waitForFunction(() => __game.scene.includes('UI') && __game.g.rt.tick > 52);
      await snap('approach');
      await tap(page, 'Space', 80, 32);
      await page.waitForFunction(() => __game.g.rt.fun?.move === 'hide' && __game.g.rt.fun.t > 0.56);
      const during = await page.evaluate(() => {
        const v = __game.game.scene.getScene('World').view;
        return {
          body: !!v.players.at(0),
          eyes: v.space.play.root.getObjectByName('Hiding hero')?.visible,
          friend: __game.g.rt.fun?.friend,
        };
      });
      await snap('hidden');
      assert.equal(during.body, false);
      assert.equal(during.eyes, true);
      if (during.friend) {
        await page.waitForFunction(() => {
          const v = __game.game.scene.getScene('World').view,
            r = __game.g.rt.fun;
          return (
            !!r && r.ft > 0.5 && !v.players.at(r.friend) && v.space.play.root.getObjectByName('Hiding friend')?.visible
          );
        });
        await snap('paired');
      }
      await page.waitForFunction(() => {
        const r = __game.g.rt.fun;
        return !!r && r.secs - r.t < 0.33 && !!__game.game.scene.getScene('World').view.players.at(0);
      });
      await snap('reveal');
      await page.waitForFunction(() => !__game.g.rt.fun);
      const after = await page.evaluate(() => ({
        x: __game.g.s.x,
        y: __game.g.s.y,
        hero: __game.g.s.hero,
        errors: __game.errors,
      }));
      assert.equal(after.hero, 'bing');
      assert.ok(Math.hypot(after.x - x, after.y - y) < 0.05);
      assert.deepEqual([...errors, ...after.errors], []);
      console.log(area, id, 'Bing hid, peeked and returned.', during);
    } catch (e) {
      await snap('failure');
      console.error(
        area,
        id,
        await page
          .evaluate(() => {
            const g = __game.g;
            return [g?.s.area, g?.s.x, g?.s.y, g?.rt.mode, g?.rt.fun?.move, g?.rt.hint];
          })
          .catch(() => null),
        errors,
      );
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server?.close();
}
