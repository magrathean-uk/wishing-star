// Play every 3D practice round with a keyboard or two thumbs and the project's
// existing delayed-reaction policy. No teleporting, synthetic scores or state edits.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit, type Page } from '@playwright/test';
import { preview } from 'vite';
import type { Game, Input } from '../../src/core/types.ts';
import { games } from '../../src/game/viewMode.ts';
import { DELAY, POLICY, PRESS_GAP, Rng, type Snap } from '../check/kidbot.ts';
import { RESULTS, quietPlayback } from './lib.ts';

declare const __game: {
  g?: Game;
  scene: string;
  errors: string[];
  game: {
    registry: { get(k: string): { captions?: { x: number; y: number } } | undefined };
    scene: { getScene(k: string): { mode?: string; sel: number; view?: { rig: { adventure: boolean } } } };
  };
  perf(): { actors: number; things: number };
};
const arg = process.argv.indexOf('--url');
const requested = process.argv.indexOf('--only');
const list = requested < 0 ? games : games.filter((k) => process.argv[requested + 1]!.split(',').includes(k));
assert.ok(list.length);
const quick = process.argv.includes('--quick');
const webkitMode = process.argv.includes('--webkit');
const touch = process.argv.includes('--touch');
assert.ok(
  !touch || !webkitMode,
  'Full drag sequences need Chromium. Use three-touch --webkit --games for WebKit taps.',
);
const out = join(RESULTS, 'three', touch ? 'games-touch' : webkitMode ? 'games-webkit' : 'games');
await mkdir(out, { recursive: true });
const server =
  arg < 0
    ? await preview({ mode: 'three', build: { outDir: 'dist-3d' }, preview: { host: '127.0.0.1', port: 0 } })
    : null;
const base = server?.resolvedUrls?.local[0] ?? process.argv[arg + 1]!;
const browser = webkitMode
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
const still = (page: Page, id: string, tag: string) => page.screenshot({ path: join(out, id + '-' + tag + '.png') });
// Use the actual touch targets and pointer path. Keep the left thumb pressed
// through turns, adding the action finger before lifting both after a shot.
async function thumbs(page: Page, id: string) {
  const cdp = await page.context().newCDPSession(page);
  const button = page.locator('#touch.on [data-key="Space"]');
  const anchor = { id: 1, x: 253, y: 438 };
  let finger = { ...anchor };
  let dragging = false;
  const lift = async () => {
    if (dragging) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    dragging = false;
  };
  const move = async (mx: number, my: number) => {
    if (id === 'minecart') {
      if (mx) await page.touchscreen.tap(mx < 0 ? 282 : 886, 362);
      return;
    }
    if (!mx && !my) return lift();
    const next = { ...anchor, x: anchor.x + mx * 48, y: anchor.y + (mx ? 0 : my * 48) };
    if (dragging && next.x === finger.x && next.y === finger.y) return;
    if (!dragging) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [anchor] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [next] });
    dragging = true;
    finger = next;
  };
  const action = async () => {
    if (!dragging) return button.tap();
    const box = await button.boundingBox();
    assert.ok(box);
    const right = { id: 2, x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger, right] });
    await lift();
  };
  return { move, action, close: () => cdp.detach() };
}
async function play(page: Page, id: string) {
  const pad = touch ? await thumbs(page, id) : null;
  const action = () => (pad ? pad.action() : page.keyboard.press('Space'));
  const rng = new Rng(414);
  const mem: Record<string, number> = {};
  const buffer: Snap[] = [];
  let lastPress = -5;
  let held: string[] = [];
  async function hold(mx = 0, my = 0, space = false) {
    if (pad) return pad.move(mx, my);
    const keys: string[] = [];
    if (mx) keys.push(mx > 0 ? 'ArrowRight' : 'ArrowLeft');
    if (my) keys.push(my > 0 ? 'ArrowDown' : 'ArrowUp');
    if (space) keys.push('Space');
    for (const key of held) if (!keys.includes(key)) await page.keyboard.up(key);
    for (const key of keys) if (!held.includes(key)) await page.keyboard.down(key);
    held = keys;
  }
  const captured = new Set<string>();
  const limit = Date.now() + 190000;
  await action();
  await page.waitForFunction(() => __game.g?.rt.mini?.st === 1);
  const chase = id === 'race' && (await page.evaluate(() => __game.game.scene.getScene('World').view?.rig.adventure));
  while (Date.now() < limit) {
    const { m, look } = await page.evaluate(() => {
      const m = __game.g!.rt.mini!;
      const cues = __game.game.registry.get('three-arcade')?.captions;
      return { m: { ...m, then: null }, look: cues ? [cues.x, cues.y] : [] };
    });
    assert.deepEqual(m.game, id);
    assert.ok(look.length === 2 && look.every(Number.isFinite), 'missing 3D scene or invalid projection');
    if (m.st === 2) {
      await hold();
      await page.waitForTimeout(2270);
      await still(page, id, 'result');
      assert.ok(m.stars >= 1 && m.stars <= 3);
      assert.ok(m.score > 0 || id === 'claw', 'no successful actions');
      if (chase) assert.equal(m.n[6], 3, 'forward should complete all three laps');
      await action();
      await pad?.close();
      return { score: m.score, stars: m.stars };
    }
    assert.equal(m.st, 1);
    const detail =
      m.t > 2.3 && m.t < 4 ? 'moving' : m.t > 9.4 && m.t < 11 ? 'middle' : m.t > 36.5 && m.t < 38 ? 'late' : '';
    if (detail && !captured.has(detail)) {
      captured.add(detail);
      await still(page, id, detail);
    }
    if (quick && m.t > 4.3) {
      await hold();
      await pad?.close();
      if (pad) await page.locator('#touch.on [data-key="KeyX"]').tap();
      else await page.keyboard.press(id === 'targets' ? 'Escape' : 'x');
      return { score: m.score, stars: 0 };
    }
    buffer.push({ t: m.t, n: m.n, objs: m.objs });
    while (buffer.length > 2 && buffer[1]!.t < m.t - DELAY / 60) buffer.shift();
    const inp: Input = { mx: 0, my: 0, act: false, hold: false, back: false, use: false, emote: false, cmd: null };
    // A child can keep running forward as the camera turns through each bend.
    if (chase) inp.my = -1;
    else POLICY[id]!({ obs: buffer[0]!, m, rng, mem, inp, oops: () => false, careful: true });
    await hold(inp.mx, inp.my, inp.hold);
    if (inp.act && !inp.hold && m.t > lastPress + PRESS_GAP / 60) {
      lastPress = m.t;
      await action();
    }
    await page.waitForTimeout(17);
  }
  throw Error(id + ' did not finish');
}
try {
  const page = await browser.newPage(
    touch
      ? { viewport: { width: 1180, height: 688 }, deviceScaleFactor: 2, hasTouch: true }
      : { viewport: { width: 1440, height: 810 } },
  );
  const select = async (x: number, y: number) => {
    const box = await page.locator('#game canvas:not([data-world])').first().boundingBox();
    assert.ok(box);
    const target = touch ? page.touchscreen.tap.bind(page.touchscreen) : page.mouse.click.bind(page.mouse);
    await target(box.x + (x * box.width) / 1920, box.y + (y * box.height) / 1080);
  };
  await page.addInitScript(quietPlayback);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|shader error/i.test(m.text())) errors.push(m.text());
  });
  page.setDefaultTimeout(18000);
  const menu = async () =>
    page.waitForFunction(
      () =>
        '__game' in window && __game.scene.includes('Title') && __game.game.scene.getScene('Title').mode === 'games',
    );
  await page.goto(base);
  await page.waitForFunction(() => '__game' in window && __game.scene.includes('Title'));
  await select(467, 756);
  await menu();
  await page.waitForTimeout(570);
  await still(page, 'main', 'games');
  for (const id of list) {
    const index = games.indexOf(id),
      sel = index < 4 ? index : index + 1;
    await select(index < 4 ? 295 : 819, 349 + (index % 4) * 111);
    await page.waitForURL(/visit=/);
    assert.equal(new URL(page.url()).searchParams.get('visit'), id);
    await page.waitForFunction(() => '__game' in window && (__game.g?.rt.mini?.t ?? 0) > 0.6);
    assert.ok(await page.evaluate(() => __game.perf().actors > 0 && __game.perf().things > 0));
    await still(page, id, 'intro');
    const { score, stars } = await play(page, id);
    await page.waitForURL((url) => !url.searchParams.has('visit'));
    await menu();
    assert.equal(await page.evaluate(() => __game.game.scene.getScene('Title').sel), sel);
    if (stars) {
      const saved = await page.evaluate((id) => localStorage.getItem('ws_visit_' + id + '_save_1'), id);
      assert.ok(saved?.includes('"' + id + '":' + stars), 'no practice score on disk');
    }
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^ws_(3d_)?save_/.test(k))), []);
    assert.deepEqual(errors, []);
    console.log(id, { score, stars, returned: true });
  }
} finally {
  await browser.close();
  await server?.close();
}
