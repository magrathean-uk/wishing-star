// Real frames, real keys. Run one browser at a time for comparable timings.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import sharp from 'sharp';
import { preview } from 'vite';
import type { Game } from '../../src/core/types.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: {
  g: Game;
  scene: string;
  game: {
    loop: { frame: number };
    scene: {
      getScene(key: string): {
        view: {
          renderer: {
            info: { memory: { geometries: number; textures: number }; render: { calls: number; triangles: number } };
          };
        };
      };
    };
  };
  perf(): { js: number; actors: number; things: number };
  errors: string[];
};
function opt(key: string, fallback = ''): string {
  const i = process.argv.indexOf('--' + key);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
}
const url = opt('url');
const width = Number(opt('width', '1440'));
const period = Number(opt('seconds', '10')) * 1000;
const restore = process.argv.includes('--restore');
const safari = process.argv.includes('--webkit');
const tablet = process.argv.includes('--touch');
const height = Number(opt('height', String(Math.round(width * (tablet ? 0.75 : 0.5625)))));
const dpr = Number(opt('dpr', tablet ? '2' : '1'));
const walk = process.argv.includes('--walk');
const only = opt('only', 'bridge,square,forest,train,falls,build').split(',');
if (walk) assert.ok(only.includes('forest') && period >= 8000, 'Use --walk with forest and --seconds 8 or more.');
const out = join(
  RESULTS,
  'three',
  'frames-' + [safari ? 'webkit' : 'chrome', tablet ? 'pad' : 'desktop', width].join('-'),
);
await mkdir(out, { recursive: true });
const server = url
  ? null
  : await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } });
const base = url || server!.resolvedUrls!.local[0]!;
const browser = safari
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: tablet,
  });
  await page.addInitScript(quietPlayback);
  page.setDefaultTimeout(25000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /invalid_operation|shader error|unhandled/i.test(m.text())) errors.push(m.text());
  });
  const logs = [];
  for (const id of only) {
    const start = performance.now();
    await page.goto(new URL('?visit=' + id, base).href);
    await page.waitForFunction(() => '__game' in window && __game.scene.includes('UI') && __game.g?.rt?.tick > 10);
    const loadMs = Math.round(performance.now() - start);
    if (id === 'train') await page.waitForFunction(() => __game.g.rt.train?.phase === 'ride');
    await page.waitForTimeout(1770);
    const stats = page.evaluate(async (ms) => {
      const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-world=three]')!;
      const gl = canvas.getContext('webgl2')!;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : gl.getParameter(gl.RENDERER);
      const { renderer } = __game.game.scene.getScene('World').view;
      let calls = 0,
        triangles = 0,
        sampleTime = 0;
      const intervals: number[] = [],
        js: number[] = [];
      const pct = (arr: number[], q: number) =>
        Math.round(arr[Math.min(arr.length - 1, Math.floor(arr.length * q))]! * 10) / 10;
      const initialWidth = canvas.width;
      let minX = __game.g.s.x,
        maxX = minX,
        minY = __game.g.s.y;
      const startY = minY;
      const tick = __game.g.rt.tick;
      const initial = __game.game.loop.frame;
      let last = initial;
      let prev = performance.now();
      const t0 = prev;
      await new Promise<void>((resolve) => {
        function count() {
          const now = performance.now();
          const frame = __game.game.loop.frame;
          if (frame !== last) {
            intervals.push(now - prev);
            js.push(__game.perf().js);
            minX = Math.min(minX, __game.g.s.x);
            maxX = Math.max(maxX, __game.g.s.x);
            minY = Math.min(minY, __game.g.s.y);
            prev = now;
            last = frame;
            calls = Math.max(calls, renderer.info.render.calls);
            triangles = Math.max(triangles, renderer.info.render.triangles);
          }
          sampleTime = now - t0;
          if (sampleTime >= ms) resolve();
          else requestAnimationFrame(count);
        }
        requestAnimationFrame(count);
      });
      intervals.sort((a, b) => a - b);
      js.sort((a, b) => a - b);
      return {
        gpu,
        initialWidth,
        viewport: [innerWidth, innerHeight],
        dpr: devicePixelRatio,
        hud: document.querySelector<HTMLCanvasElement>('canvas:not([data-world])')?.width,
        eastWest: Math.round((maxX - minX) * 10) / 10,
        north: Math.round((startY - minY) * 10) / 10,
        width: canvas.width,
        height: canvas.height,
        elapsedMs: Math.round(sampleTime),
        frames: last - initial,
        ticks: __game.g.rt.tick - tick,
        fps: Math.round(((last - initial) * 1e4) / sampleTime) / 10,
        p50: pct(intervals, 0.5),
        p95: pct(intervals, 0.95),
        p99: pct(intervals, 0.99),
        worst: pct(intervals, 1),
        // Halfway between one and two 60 Hz refresh intervals. A 33.3 ms
        // frame already missed one refresh even though it is below 34 ms.
        over25: intervals.filter((v) => v > 25).length,
        over34: intervals.filter((v) => v > 34).length,
        over67: intervals.filter((v) => v > 67).length,
        js95: pct(js, 0.95),
        calls,
        triangles,
        ...renderer.info.memory,
        actors: __game.perf().actors,
        things: __game.perf().things,
      };
    }, period);
    if (id === 'bridge' && !tablet) {
      await page.keyboard.press('Space');
      await page.waitForFunction(() => __game.g.rt.mode === 'cut');
      await page.keyboard.down('x');
      await page.waitForFunction(() => __game.g.rt.mode === 'play');
      await page.keyboard.up('x');
      await page.keyboard.down('ArrowUp');
      await page.waitForFunction(() => __game.g.s.y <= 42.5);
      await page.keyboard.up('ArrowUp');
      await page.keyboard.down('ArrowDown');
      await page.waitForFunction(() => __game.g.s.y >= 49.4);
      await page.keyboard.up('ArrowDown');
    }
    if (walk && id === 'forest') {
      // Cross a full terrain piece, turn north and check that the measured
      // frames actually included the movement, even on a slower machine.
      for (const [key, reached] of [
        ['ArrowLeft', () => __game.g.s.x <= 116.9],
        ['ArrowRight', () => __game.g.s.x >= 130.8],
        ['ArrowUp', () => __game.g.s.y <= 32],
      ] as const) {
        await page.keyboard.down(key);
        try {
          await page.waitForFunction(reached);
        } finally {
          await page.keyboard.up(key);
        }
      }
    }
    const m = await stats;
    if (walk && id === 'forest') {
      assert.ok(m.eastWest > 12 && m.north > 6, 'Forest walk did not finish within the sample');
      console.log('Forest walk covered', m.eastWest, 'tiles across and', m.north, 'north.');
    }
    assert.ok(m.frames > 0 && m.calls > 0 && m.actors > 0 && m.ticks > 0, id + ' did not advance');
    logs.push({ id, loadMs, ...m });
    console.log(
      [
        id,
        (m.initialWidth === m.width ? '' : m.initialWidth + '→') + m.width + 'px',
        m.fps + ' fps',
        'p95 ' + m.p95 + ' ms',
        m.over25 + ' frames >25 ms',
        m.over67 + ' frames >67 ms',
        m.calls + ' calls',
        'JS p95 ' + m.js95 + ' ms',
      ].join('  '),
    );
    await page.screenshot({ path: join(out, id + '.png') });
    if (restore && id === only[0]) {
      const restored = await page.evaluate(async () => {
        const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-world=three]')!;
        const ext = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
        if (!ext) return false;
        const lost = new Promise<void>((resolve) =>
          canvas.addEventListener('webglcontextlost', () => resolve(), { once: true }),
        );
        const resumed = new Promise<void>((resolve) =>
          canvas.addEventListener('webglcontextrestored', () => resolve(), { once: true }),
        );
        ext.loseContext();
        await lost;
        await new Promise((resolve) => setTimeout(resolve, 330));
        ext.restoreContext();
        await Promise.race([
          resumed,
          new Promise<never>((_, reject) => setTimeout(() => reject(Error('restore timed out')), 8000)),
        ]);
        return true;
      });
      assert.ok(restored, 'context restore unavailable');
      await page.waitForTimeout(1550);
      const snap = await page.screenshot({ path: join(out, id + '-restored.png') });
      const pixels = await sharp(snap).resize(80, 45, { fit: 'fill' }).removeAlpha().raw().toBuffer();
      let visible = 0;
      for (let y = 13; y < 32; y++) for (let x = 20; x < 60; x++) if (pixels[(y * 80 + x) * 3 + 1]! > 18) visible++;
      assert.ok(visible > 150, 'scene missing after recovery');
      console.log('WebGL restored and world visible.');
    }
    assert.deepEqual(await page.evaluate(() => __game.errors), []);
    assert.deepEqual(errors, []);
    await writeFile(join(out, 'report.json'), JSON.stringify(logs, null, 2) + '\n');
  }
} finally {
  await browser.close();
  await server?.close();
}
