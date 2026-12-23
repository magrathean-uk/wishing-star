// Open the public link from a twelve-player list. No account or server save is used.
// By default, serve the two local builds through Playwright. --site uses the same
// read-only checks on the public deployment, still with a fresh browser profile.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import {
  advanceToPlay,
  holdXToSkip,
  openTitle,
  quietPlayback,
  RESULTS,
  startNewGame,
  tap,
  waitTitleMenu,
} from './lib.ts';

const arg = (key: string) => (process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : undefined);
const site = arg('--site');
const base = new URL(site ?? 'http://127.0.0.1:41210/game/');
const guest = new URL('play/', base);
const roster = resolve(arg('--roster') ?? 'dist/roster');
const play = resolve(arg('--play') ?? 'dist/play');
const apple = process.argv.includes('--webkit');
const touch = process.argv.includes('--touch');
const software = process.argv.includes('--software');
const out = join(RESULTS, 'guest', (apple ? 'webkit' : 'chromium') + (touch ? '-touch' : ''));
await mkdir(out, { recursive: true });
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({
      channel: process.env.THREE_BROWSER,
      args: ['--mute-audio', '--enable-unsafe-swiftshader'],
    });
try {
  const ctx = await browser.newContext({
    viewport: touch ? { width: 1180, height: 820 } : { width: 1366, height: 768 },
    hasTouch: touch,
    serviceWorkers: 'block',
  });
  await ctx.addInitScript(quietPlayback);
  const faults: string[] = [];
  let picking = true;
  await ctx.route(/^https?:\/\//, async (r) => {
    const req = r.request(),
      u = new URL(req.url());
    // The live CDN adds a script loader and telemetry to the HTML. Keep the
    // check read-only and separate those requests from the game's own traffic.
    if (site && u.pathname.startsWith('/cdn-cgi/'))
      return u.origin === base.origin && req.method() === 'GET' ? r.continue() : r.abort();
    if (site && u.origin === 'https://static.cloudflareinsights.com' && u.pathname.startsWith('/beacon.min.js'))
      return r.abort();
    if (u.origin !== base.origin || !u.pathname.startsWith(base.pathname) || req.method() !== 'GET') {
      faults.push(req.method() + ' ' + u.pathname);
      return r.abort();
    }
    if (picking && u.pathname === base.pathname + 'api/players') {
      if (site) return r.continue();
      return r.fulfill({
        json: {
          players: Array.from({ length: 12 }, (_, i) => ({ id: i ? 'p' + i : 'hero', label: 'Player ' + (i + 1) })),
        },
      });
    }
    if (u.pathname.includes('/api/') || u.pathname.endsWith('personal.json')) {
      faults.push('Guest requested ' + u.pathname);
      return r.abort();
    }
    if (site) return r.continue();
    const onGuest = u.pathname.startsWith(guest.pathname);
    const root = onGuest ? play : roster;
    const filename = decodeURIComponent(u.pathname.slice((onGuest ? guest : base).pathname.length)) || 'index.html';
    const path = resolve(root, filename);
    if (!path.startsWith(root + sep) || !existsSync(path)) return r.fulfill({ status: 404, body: 'Missing' });
    await r.fulfill({ path });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => faults.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) faults.push(r.status() + ' ' + new URL(r.url()).pathname);
  });
  p.setDefaultTimeout(90000);
  // Use the explicit 2D preference on the tablet. The public link must
  // respect that request without passing through visits or login data.
  const preference = touch ? '?view=2d' : '';
  await openTitle(p, base.href + preference);
  await p.waitForFunction(() => (window as any).__game?.game.scene.getScene('Title')?.picker?.step === 'list');
  const choice = await p.evaluate(() => {
    const title = (window as any).__game.game.scene.getScene('Title');
    const picker = title.picker,
      row = picker.rows.at(-1),
      rect = title.game.canvas.getBoundingClientRect();
    const y = row.y + row.height / 2;
    return {
      last: row.text,
      hit: picker.rowAt(960, y),
      index: picker.rows.length - 1,
      x: rect.x + rect.width / 2,
      y: rect.y + (rect.height * y) / title.scale.height,
    };
  });
  assert.match(choice.last, /Play as a guest/);
  assert.equal(choice.hit, choice.index);
  if (!site) await p.screenshot({ path: join(out, 'picker.png') });
  picking = false;
  if (touch) await p.touchscreen.tap(choice.x, choice.y);
  else {
    await tap(p, 'ArrowUp');
    await p.waitForFunction(() => (window as any).__game.game.scene.getScene('Title')?.picker?.guest);
    await tap(p, 'Space');
  }
  await p.waitForURL(guest.href + preference);
  await waitTitleMenu(p);
  assert.equal(await p.locator('canvas[data-world=three]').count(), touch || software ? 0 : 1);
  // Local saves in other modes, and a remembered (synthetic) login, must
  // survive a guest game even when the class site shares this browser.
  const untouched = {
    ws_player: 'hero',
    ws_token: 'dummy',
    ws_save_1: 'home',
    ws_pl_hero: 'roster',
    ws_3d_save_1: 'visit',
    ws_music: '0.2',
    ws_christmas: 'off',
  };
  await p.evaluate((data) => {
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
    sessionStorage.setItem('ws_carry_on', '1');
  }, untouched);
  await openTitle(p, guest.href + '?visit=bridge' + (software ? '' : '&view=3d'));
  await waitTitleMenu(p);
  assert.equal(await p.locator('canvas[data-world=three]').count(), software ? 0 : 1);
  await p.screenshot({ path: join(out, 'guest.png') });
  await startNewGame(p, 'koala');
  const ready = () => p.waitForFunction(() => ((window as any).__game?.g?.rt?.tick ?? 0) > 8);
  // The intro can start after tick eight. Wait for it before holding X so we
  // never navigate away mid-story, when the game deliberately defers saves.
  await p.waitForFunction(() => !!(window as any).__game?.g?.rt?.cut);
  assert.ok(await holdXToSkip(p, 30000));
  await advanceToPlay(p);
  await p.screenshot({ path: join(out, 'started.png') });
  const state = () =>
    p.evaluate(() => {
      const { hero, seed, day } = (window as any).__game.g.s;
      return { hero, seed, day };
    });
  const started = await state();
  assert.equal(started.hero, 'koala');
  await openTitle(p, guest.href + '?view=2d');
  await waitTitleMenu(p);
  assert.ok(await p.evaluate(() => !!localStorage.getItem('ws_guest_save_1')), 'No game saved on leaving the island');
  assert.equal(await p.locator('canvas[data-world=three]').count(), 0);
  await tap(p, 'Space');
  await ready();
  assert.deepEqual(await state(), started);
  await p.screenshot({ path: join(out, 'continued.png') });
  const preserved = await p.evaluate(
    (keys) => ({
      local: Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])),
      tab: sessionStorage.getItem('ws_carry_on'),
      errors: (window as any).__game.errors,
    }),
    Object.keys(untouched),
  );
  assert.deepEqual(preserved, { local: untouched, tab: '1', errors: [] });
  assert.deepEqual(faults, []);
  console.log(`Guest link, ${software ? 'software fallback' : '3D play'}, 2D continue and storage isolation passed.`);
} finally {
  await browser.close();
}
