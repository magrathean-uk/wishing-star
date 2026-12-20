// A separate visual tour in a throwaway browser profile. This uses the game's
// existing debug travel command. The keyboard story smoke stays independent.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { RESULTS, quietPlayback } from './lib.ts';

interface LiveView {
  space: { scenery: { missing: Set<string> }; land: { area: { id: string } } };
  renderer: {
    info: { memory: { textures: number; geometries: number }; render: { calls: number; triangles: number } };
  };
  project(x: number, z: number): { x: number; y: number };
}
declare const __game: {
  g: Game;
  game: { scene: { getScene(id: string): { view: LiveView } } };
  scene: string;
  errors: string[];
  debug(what: string, arg?: string | number): void;
  perf(): { actors: number; things: number; js: number };
};
const arg = process.argv.indexOf('--url');
const pad = process.argv.includes('--touch');
const winter = process.argv.includes('--winter');
const full = process.argv.includes('--full');
const only = process.argv.indexOf('--only');
const selection = only < 0 ? null : new Set((process.argv[only + 1] ?? '').split(','));
const folder = ['tour', winter ? 'winter' : 'summer', pad ? 'pad' : 'desktop'].join('-');
const out = join(RESULTS, 'three', folder);
await mkdir(out, { recursive: true });
const server =
  arg < 0
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base = server?.resolvedUrls?.local[0] ?? process.argv[arg + 1]!;
const browser = process.argv.includes('--webkit')
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
try {
  const errors: string[] = [];
  const page = await browser.newPage({
    viewport: pad ? { width: 1024, height: 768 } : { width: 1440, height: 810 },
    hasTouch: pad,
    ...(pad
      ? {
          userAgent:
            'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
        }
      : {}),
  });
  await page.addInitScript(quietPlayback);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.setDefaultTimeout(24000);
  await page.goto(new URL(winter ? '?visit=square' : '?visit=fishing', base).href);
  await page.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && __game.g.rt.tick > 15);
  const areas = await page.evaluate(() =>
    Object.values(__game.g.c.areas)
      .filter((a) => a.id !== 'island')
      .map((a) => ({ id: a.id, place: Object.keys(a.places)[0]! })),
  );
  const island = [
    'cottage_door',
    'great_tree',
    'waterfall',
    'mine_mouth',
    'hall_gate',
    'forest_path',
    'playground',
    'heeler_house',
    'jetty',
    'village_well',
    'peppa_home',
    'claw',
    'square_e',
    'lighthouse',
    'post_1',
    'deep_forest',
    'den_forest',
    'secret_stage',
    'crater_bed',
    'crater_gold',
    'ledges_top',
    'quarry_hole',
    'cove',
    'treasure_landing',
    'ford',
    'campfire',
    'valley_gate',
    'slinky_gap',
    'trail_webs',
    'buzz_tree',
    'grass_out',
  ];
  // The map names can move. Fail if an area loses its entry point.
  const allowed = await page.evaluate(() => Object.keys(__game.g.c.areas.island!.places));
  const all = [...areas, ...island.filter((key) => allowed.includes(key)).map((place) => ({ place, id: 'island' }))];
  const selected = selection ? all.filter((s) => selection.has(s.place) || selection.has(s.id)) : full ? all : areas;
  assert.ok(selected.length, 'No matching places');
  if (selection)
    for (const name of selection)
      assert.ok(
        selected.some((s) => s.place === name || s.id === name),
        'Unknown place ' + name,
      );
  const repeats = selected.slice(0, 2);
  const stops = [...selected, ...repeats];
  const rows: { place: string; area: string; textures: number; geometries: number }[] = [];
  for (const [pass, stop] of stops.entries()) {
    const index = pass < selected.length ? all.indexOf(stop) : all.length + pass - selected.length;
    const { id, place } = stop;
    assert.ok(place, 'Missing entrance for ' + id);
    const tick = await page.evaluate((name) => {
      const a = __game;
      a.debug('skip');
      a.debug('time', 562);
      a.debug('tp', name);
      return a.g.rt.tick;
    }, place);
    await page
      .waitForFunction(
        ({ id, tick }) => {
          const live = __game.game.scene.getScene('World').view;
          return __game.g.s.area === id && live?.space?.land.area.id === id && __game.g.rt.tick > tick + 4;
        },
        { id, tick },
        { timeout: 14000 },
      )
      .catch(async (error) => {
        const state = await page.evaluate(() => [__game.g.s.area, __game.g.rt.mode, __game.g.rt.tick, __game.errors]);
        throw new Error('Travel to ' + place + ' failed ' + JSON.stringify([state, errors.slice(0, 3), String(error)]));
      });
    await page.waitForTimeout(full ? 885 : 355);
    const row = await page.evaluate(() => {
      const v = __game.game.scene.getScene('World').view;
      const { s, rt } = __game.g;
      const { calls, triangles } = v.renderer.info.render;
      const { actors, things, js } = __game.perf();
      return {
        area: s.area,
        mode: rt.mode,
        x: s.x,
        y: s.y,
        point: v.project(s.x, s.y),
        actors,
        things,
        js,
        missing: [...v.space.scenery.missing],
        calls,
        triangles,
        ...v.renderer.info.memory,
        errors: __game.errors,
      };
    });
    rows.push({ place, ...row });
    assert.deepEqual(errors, [], place + ' browser error');
    assert.deepEqual(row.errors, [], place + ' game error');
    assert.deepEqual(row.missing, [], place + ' missing geometry');
    assert.ok(row.calls > 0 && row.triangles > 0 && row.actors > 0, place + ' empty frame');
    assert.ok(
      row.point.x >= 0 && row.point.x <= 1920 && row.point.y >= 0 && row.point.y <= 1080,
      place + ' hero outside camera',
    );
    console.log(
      [id, place, row.mode, row.actors, row.things, row.calls, row.triangles, row.geometries, row.textures].join(' '),
    );
    await page.screenshot({ path: join(out, String(index).padStart(2, '0') + '-' + place + '.png') });
  }
  await writeFile(join(out, selection ? 'render-selection.json' : 'render.json'), JSON.stringify(rows, null, 2) + '\n');
  // The same entrance twice must release the previous area's GPU resources.
  for (let i = 0; i < repeats.length; i++) {
    const from = rows[i]!,
      to = rows[selected.length + i]!;
    assert.ok(to.textures <= from.textures + 6, from.area + ' retained textures');
    assert.ok(to.geometries <= from.geometries + 100, from.area + ' retained meshes');
  }
  const rooms = selected.filter((s) => s.id !== 'island').length;
  console.log(
    rooms +
      ' interior areas and ' +
      (selected.length - rooms) +
      ' landmarks checked. Returned to ' +
      repeats.map((s) => s.place).join(', ') +
      '.',
  );
} finally {
  await browser.close();
  await server?.close();
}
