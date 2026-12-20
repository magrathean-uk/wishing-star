// Sample real solver states with the production renderer. Complete the
// keyboard and touch checks separately, which include the live HUD and saves.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { build, preview } from 'vite';
import { RESULTS, quietPlayback } from './lib.ts';
import type { prepare } from './three-route.ts';
declare const WSProof: { prepare: typeof prepare };
declare const __game: Parameters<typeof prepare>[0] & { errors: string[]; scene: string };
declare global {
  interface Window {
    nextRouteFrame: ReturnType<typeof prepare>;
  }
}
const winter = process.argv.includes('--winter');
const extra = process.argv.includes('--all');
const safari = process.argv.includes('--webkit');
const touch = process.argv.includes('--touch');
const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1]!;
};
const hero = arg('hero', 'ellie');
assert.match(hero, /^[a-z_0-9]+$/);
const url = arg('url', '');
const every = Number(arg('every', '4'));
assert.ok(every >= 1 && Number.isInteger(every));
const width = Number(arg('width', touch ? '1180' : '1280'));
const height = Number(arg('height', touch ? '820' : String(Math.round((width * 9) / 16))));
assert.ok([width, height].every((n) => Number.isInteger(n) && n > 0));
const out = join(RESULTS, 'three', 'story-' + hero + '-' + (winter ? 'winter' : 'summer') + (extra ? '-all' : ''));
await mkdir(out, { recursive: true });
const bundled = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    lib: { entry: 'tools/bot/three-route.ts', name: 'WSProof', formats: ['iife'] },
    write: false,
    minify: false,
    target: 'es2022',
  },
});
const output = Array.isArray(bundled) ? bundled[0] : bundled;
assert.ok(output && 'output' in output && output.output[0]?.type === 'chunk');
const script = output.output[0].code;
const server = url
  ? null
  : await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } });
const browser = safari
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: touch,
    deviceScaleFactor: touch ? 2 : 1,
  });
  await page.addInitScript(quietPlayback);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /invalid_operation|shader error/i.test(m.text())) errors.push(m.text());
  });
  await page.goto(new URL('?visit=bridge', url || server!.resolvedUrls!.local[0]!).href);
  await page.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && __game.g?.rt.tick > 60);
  if (touch) {
    assert.ok(await page.evaluate(() => navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches));
    const surface = await page.locator('canvas[data-world]').evaluate((el) => (el as HTMLCanvasElement).width);
    assert.ok(surface > 0 && surface <= 1280, 'Expected the tablet scene buffer');
  }
  await page.addScriptTag({ content: script });
  await page.evaluate(
    ({ winter, extra, every, hero }) => {
      window.nextRouteFrame = WSProof.prepare(__game, winter, extra, every, hero);
    },
    { winter, extra, every, hero },
  );
  const report = [];
  for (;;) {
    const { row, image, tag } = await page.evaluate(() => window.nextRouteFrame());
    report.push(row);
    if (image) {
      const name = String(row.step).padStart(5, '0') + '-' + tag.replace(/[^_a-z0-9-]/gi, '_') + '.webp';
      await writeFile(join(out, name), Buffer.from(image, 'base64'));
    }
    if (row.step % 200 === 0 || tag.startsWith('shard') || row.done) {
      console.log(
        row.step,
        'samples, tick',
        row.tick,
        'in',
        row.area,
        'quests',
        row.quests,
        '/',
        row.required,
        'shards',
        row.shards,
      );
      await writeFile(join(out, 'run.json'), JSON.stringify(report, null, 2) + '\n');
    }
    assert.deepEqual(row.missing, []);
    assert.deepEqual(errors, []);
    if (row.done) {
      assert.equal(row.quests, row.required);
      assert.equal(row.shards, 7);
      break;
    }
  }
  const issues = report.filter((r) => r.problem);
  assert.deepEqual(await page.evaluate(() => __game.errors), []);
  console.log('Areas', new Set(report.map((r) => r.area)).size, 'projection issues', issues.length);
  assert.deepEqual(issues.slice(0, 4), []);
} finally {
  await browser.close();
  await server?.close();
}
