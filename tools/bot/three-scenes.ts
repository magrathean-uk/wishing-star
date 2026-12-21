// Exercise the short story scenes that the quest solver skips. Boot the
// actual game. A test-only copy of startCut cues each script once.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { build, preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: { g: Game; scene: string; errors: string[]; perf(): { actors: number } };
declare const Cue: typeof import('../../src/core/cutscene.ts');
const arg = (name: string, alt = '') => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? alt : process.argv[i + 1]!;
};
const apple = process.argv.includes('--webkit');
const folder = join(RESULTS, 'three', 'scenes-' + (apple ? 'webkit' : 'chrome'));
await mkdir(folder, { recursive: true });
const bundled = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    lib: { entry: 'src/core/cutscene.ts', name: 'Cue', formats: ['iife'] },
    write: false,
    minify: false,
    target: 'es2022',
  },
});
const output = Array.isArray(bundled) ? bundled[0] : bundled;
assert.ok(output && 'output' in output && output.output[0]?.type === 'chunk');
const script = output.output[0].code;
const server = arg('url')
  ? null
  : await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } });
const base = server?.resolvedUrls?.local[0] ?? arg('url');
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
const marks: Record<string, [string, number, number]> = {
  minions_bridge: ['sign_peppa', 2, 2],
  minions_treehouse: ['mama_koala', 2, 2],
  minions_east: ['sign_plains', 2, 2],
  picnic: ['picnic', 0, 2],
  king_calm: ['king_seat', -1, 5],
  surprise_stampede: ['great_tree', 1, 3],
  surprise_prank: ['kuromi', -4, 3],
  surprise_jockey: ['sign_home', 1, 2],
  post_round: ['mailbox', 1, 2],
  secret_dusk: ['secret_zoey', 1, 1],
  secret_show: ['secret_stage', 0, 1],
};
const ids = arg('only', Object.keys(marks).join(',')).split(',');
try {
  const page = await browser.newPage({ viewport: apple ? { width: 1024, height: 768 } : { width: 1440, height: 810 } });
  await page.addInitScript(quietPlayback);
  page.setDefaultTimeout(17500);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|context lost|shader error/i.test(m.text())) errors.push(m.text());
  });
  await page.goto(new URL('?visit=fishing', base).href);
  await page.addScriptTag({ content: script });
  await page.waitForFunction(() => '__game' in window && __game.scene.includes('UI'));
  await page.waitForTimeout(806);
  for (const id of ids) {
    const placement = marks[id]!;
    assert(placement, id);
    await page.evaluate(
      ({ id, placement }) => {
        const g = __game.g,
          { s, rt, c } = g;
        const [where, dx, dz] = placement;
        const area = c.areas[id === 'king_calm' ? 'hall' : 'island']!;
        const p = area.places[where]!;
        Object.assign(s, {
          area: area.id,
          x: p.x + 0.5 + dx,
          y: p.y + 0.5 + dz,
          dir: 'up',
          shards: 6,
          time: id === 'secret_show' ? 602 : 451,
        });
        Object.assign(rt, {
          px: s.x,
          py: s.y,
          mode: 'play',
          cut: null,
          q: [],
          talk: null,
          mobs: [],
          spawnT: 1e8,
          clip: 'idle',
        });
        for (const quest of Object.values(s.quests)) quest.done = true;
        s.tracked = null;
        rt.worldRev++;
        g.ev.length = 0;
        Cue.startCut(g, id);
      },
      { id, placement },
    );
    const snap = async (name: string) => page.screenshot({ path: join(folder, id + '-' + name + '.png') });
    await page.waitForTimeout(641);
    await snap('start');
    let n = 0;
    while (n < 12) {
      await page.waitForFunction(() => !__game.g.rt.cut || __game.g.rt.talk?.text);
      const t = await page.evaluate(() => __game.g.rt.cut && __game.g.rt.talk?.text);
      if (!t) break;
      await page.waitForTimeout(393);
      await snap(String(++n));
      assert((await page.evaluate(() => __game.perf().actors)) > 0, id + ' has no characters on screen');
      await page.waitForFunction(() => {
        const t = __game.g.rt.talk;
        return t && t.shown >= t.text.length;
      });
      await page.keyboard.press('Space', { delay: 65 });
      await page.waitForTimeout(132);
    }
    assert(n < 12);
    await page.waitForTimeout(242);
    assert.equal(await page.evaluate(() => __game.g.rt.cut?.id), undefined);
    assert.deepEqual(await page.evaluate(() => __game.errors), []);
    assert.deepEqual(errors, []);
    console.log(id, n, 'lines played.');
  }
} finally {
  await browser.close();
  await server?.close();
}
