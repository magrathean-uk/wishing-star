// Chrome and a real disposable disk server: two accepted responses lost, then an offline writer change.
// Run: node tools/bot/home-lost-acks-proof.ts
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { chromium, type Page, type Route } from '@playwright/test';
import { serialize } from '../../src/core/save.ts';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { openTitle, sleep, tap, waitFor } from './lib.ts';

const dir = mkdtempSync(join(tmpdir(), 'ws-lost-acks-'));
let child: ReturnType<typeof spawn> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', join(dir, 'game')], {
    stdio: 'ignore',
  });
  if (built.status !== 0) throw new Error(`build failed ${built.status}`);
  cpSync(resolve('tools/release/server.js'), join(dir, 'server.js'));
  cpSync(resolve('tools/release/room.js'), join(dir, 'room.js'));
  writeFileSync(join(dir, 'game/personal.json'), '{}');
  const port = await new Promise<number>((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => ok(p));
    });
  });
  const base = `http://127.0.0.1:${port}/`;
  const start = () =>
    spawn(process.execPath, [join(dir, 'server.js')], {
      env: { ...process.env, WS_DATA: join(dir, 'data'), WS_PORT: String(port) },
      stdio: 'ignore',
    });
  const ready = async () => {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base)).ok) return;
      } catch {}
      await sleep(100);
    }
    throw new Error('server not ready');
  };
  child = start();
  await ready();
  const g = newGame(content, { hero: 'bluey', seed: 77 });
  g.s.day = 1;
  g.s.emeralds = 19;
  g.s.bag[0] = { id: 'cookie', n: 4 };
  g.s.quests.ch1 = { step: 1, n: 0, done: false };
  const seed = serialize(g);
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((json) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (!localStorage.getItem('ws_save_1')) {
      localStorage.setItem('ws_save_1', json);
      localStorage.setItem('ws_slot', '1');
    }
  }, seed);
  let offline = false;
  const lost = new Set<number>();
  const accepted = new Map<number, string>();
  const trace: string[] = [];
  await ctx.route('**/api/home/save/**', async (route: Route) => {
    const req = route.request();
    if (offline) {
      trace.push(`${req.method()} offline`);
      await route.abort('failed');
      return;
    }
    if (req.method() === 'PUT') {
      const day = JSON.parse(req.postData()!).day as number;
      const response = await route.fetch();
      trace.push(`PUT ${day} ${response.status()}`);
      if (response.ok()) accepted.set(day, req.postData()!);
      if ((day === 2 || day === 3) && response.ok() && !lost.has(day)) {
        lost.add(day);
        await route.abort('failed');
        return;
      }
      await route.fulfill({ response });
      return;
    }
    const response = await route.fetch();
    trace.push(`${req.method()} ${response.status()}`);
    await route.fulfill({ response });
  });
  const disk = async () => {
    const r = await fetch(`${base}api/home/save/1`);
    return r.ok ? JSON.parse(await r.text()) : null;
  };
  const waitDisk = async (day: number) => {
    console.log(`waiting for disk ${day}`);
    for (let i = 0; i < 300; i++) {
      if ((await disk())?.day === day) {
        console.log(`disk ${day} reached`);
        return;
      }
      await sleep(100);
    }
    throw new Error(`disk not at ${day}; trace ${trace.join(', ')}`);
  };
  const enter = async (page: Page) => {
    await openTitle(page, base);
    for (let i = 0; i < 30 && !(await page.evaluate(() => !!(window as any).__game?.g)); i++)
      await tap(page, 'Space', 60, 400);
    await waitFor(page, () => !!(window as any).__game?.g, 'game', 20000);
    // A game this young opens with the introduction, and nothing is saved in the middle of a story scene. The scene
    // starts a moment after the game itself, so play on the first tick does not yet mean that it is over.
    const opened = () => {
      const g = (window as any).__game.g;
      return g.s.quests.prologue.step > 0 && !g.rt.cut && g.rt.mode === 'play';
    };
    for (let i = 0; i < 40 && !(await page.evaluate(opened)); i++) {
      await page.evaluate(() => (window as any).__game.debug('skip'));
      await sleep(200);
    }
    await waitFor(page, opened, 'play after the introduction', 5000);
  };
  const saveDay = async (page: Page, day: number) => {
    await page.evaluate((d) => {
      (window as any).__game.g.s.day = d;
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
    }, day);
    await page.waitForFunction((d) => JSON.parse(localStorage.getItem('ws_save_1') || '{}').day === d, day, {
      timeout: 5000,
    });
  };
  const checkPanel = async (page: Page, warning: boolean, exportDay?: number) => {
    await page.evaluate(() => {
      const g = (window as any).__game.g;
      g.rt.cut = null;
      g.rt.mode = 'play';
    });
    await tap(page, 'p');
    await tap(page, 'ArrowDown');
    await tap(page, 'ArrowDown');
    await tap(page, 'Space');
    for (let i = 0; i < 5; i++) await tap(page, 'ArrowDown');
    await tap(page, 'Space');
    const snapshot = await page.evaluate(() => {
      const o = (window as any).__game.game.scene.getScene('UI').overlay;
      return {
        name: o?.constructor?.name,
        mode: o?.mode,
        sel: o?.sel,
        hasSaves: !!o?.saves,
        note: o?.saves?.note?.text,
        rt: (window as any).__game.g.rt.mode,
      };
    });
    const note = snapshot.note;
    if (typeof note !== 'string' || note.includes('Disk copy needs help') !== warning)
      throw new Error(`unexpected disk warning: ${JSON.stringify(snapshot)}`);
    if (exportDay !== undefined) {
      const pendingFile = page.waitForEvent('download', { timeout: 5000 });
      await tap(page, 'Space');
      const { readFileSync } = await import('node:fs');
      const saved = JSON.parse(readFileSync((await (await pendingFile).path())!, 'utf8'));
      if (saved.day !== exportDay || saved.emeralds !== 19 || saved.bag[0]?.n !== 4 || saved.quests.ch1?.step !== 1)
        throw new Error('Export did not preserve the divergent game');
    }
    await tap(page, 'x');
    await tap(page, 'x');
    await tap(page, 'x');
  };
  let page = await ctx.newPage();
  await enter(page);
  await saveDay(page, 1);
  await waitDisk(1);
  const a = await disk();
  await saveDay(page, 2);
  await waitDisk(2);
  await waitFor(page, () => true, 'tick', 100);
  await saveDay(page, 3);
  await waitDisk(3);
  if (!lost.has(2) || !lost.has(3) || !trace.some((s) => s === 'PUT 3 412'))
    throw new Error(`lost response schedule incomplete: ${trace.join(', ')}`);
  const c = await disk();
  offline = true;
  await page.close();
  page = await ctx.newPage();
  await enter(page);
  await saveDay(page, 4);
  await saveDay(page, 5);
  await sleep(500);
  await checkPanel(page, true);
  await page.close();
  const state = await ctx.storageState();
  const local = state.origins
    .find((origin) => origin.origin === base.slice(0, -1))
    ?.localStorage.find((entry) => entry.name === 'ws_save_1')?.value;
  if (!local) throw new Error('offline game missing after close');
  const offlineSave = JSON.parse(local);
  if (offlineSave.__wsSave.writer === c.__wsSave.writer) throw new Error('writer did not change');
  page = await ctx.newPage();
  await enter(page);
  const e = await page.evaluate(() => JSON.parse(localStorage.getItem('ws_save_1')!));
  offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await waitDisk(5);
  for (let i = 0; i < 100 && !accepted.has(5); i++) await sleep(20);
  const caughtBytes = await (await fetch(`${base}api/home/save/1`)).text();
  if (caughtBytes !== accepted.get(5)) throw new Error('disk bytes differ from the accepted E request');
  const caught = await disk();
  // A reload also retries title scans of the other slots that were unavailable offline.
  await page.close();
  page = await ctx.newPage();
  await enter(page);
  await sleep(500);
  await checkPanel(page, false);
  for (const key of ['hero', 'day', 'quests', 'bag', 'emeralds'])
    if (JSON.stringify(caught[key]) !== JSON.stringify(e[key])) throw new Error(`catch-up mismatch ${key}`);
  if (a.__wsSave.id === c.__wsSave.id || c.__wsSave.id === caught.__wsSave.id)
    throw new Error('revision did not advance');
  await saveDay(page, 6);
  await waitDisk(6);
  offline = true;
  await page.close();
  child.kill('SIGTERM');
  await new Promise((ok) => child!.once('exit', ok));
  child = start();
  await ready();
  if ((await disk())?.day !== 6) throw new Error('disk after restart is stale');
  offline = false;
  page = await ctx.newPage();
  await enter(page);
  await saveDay(page, 7);
  await waitDisk(7);
  for (let i = 0; i < 100 && !accepted.has(7); i++) await sleep(20);
  if (!accepted.has(7)) throw new Error('post-restart acknowledgement was not observed');
  // Start the same game in a new browser profile. Both copies now descend from
  // the same checkpoint. The first profile cannot overwrite the other branch.
  const other = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await other.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const second = await other.newPage();
  await enter(second);
  const restored = await second.evaluate(() => (window as any).__game.g.s);
  if (restored.day !== 7 || restored.emeralds !== 19 || restored.bag[0]?.n !== 4 || restored.quests.ch1?.step !== 1)
    throw new Error('Restarted backup did not restore in a second profile');
  offline = true;
  const sentBefore = trace.length;
  await saveDay(page, 8);
  for (let i = 0; i < 100 && !trace.slice(sentBefore).includes('PUT offline'); i++) await sleep(50);
  if (!trace.slice(sentBefore).includes('PUT offline') || (await disk()).day !== 7)
    throw new Error('Expected day 8 request to be dropped before the server');
  await saveDay(second, 9);
  await waitDisk(9);
  const sibling = await disk();
  offline = false;
  const resumed = trace.length;
  await saveDay(page, 10);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await sleep(1200);
  await checkPanel(page, true, 10);
  const writes = trace.slice(resumed).filter((item) => item.startsWith('PUT'));
  if (writes.length > 3 || writes.some((item) => item.endsWith(' 200')))
    throw new Error('Unexpected retries: ' + writes.join(', '));
  if (
    (await disk()).__wsSave.id !== sibling.__wsSave.id ||
    (await page.evaluate(() => JSON.parse(localStorage.getItem('ws_save_1')!).day)) !== 10
  )
    throw new Error('One branch was lost');
  console.log('Verified separate profile, dropped request, sibling preserved on disk and local branch exported');
  await other.close();
  await ctx.unrouteAll({ behavior: 'wait' });
  console.log(
    `PASS: accepted lost B and C, offline writer rotation, warning and recovery, E catch-up and post-restart save; ${trace.join(', ')}`,
  );
  await ctx.close();
} finally {
  await browser?.close();
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((ok) => child!.once('exit', ok));
  }
  rmSync(dir, { recursive: true, force: true });
}
