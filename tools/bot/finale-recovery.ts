// Synthetic browser probe: node tools/bot/finale-recovery.ts --url http://127.0.0.1:5191/
// Starts at the final quest objective, not the start of the story. Uses isolated local browser storage only.
import { chromium, webkit, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { place } from '../../src/core/quests.ts';
import { serialize } from '../../src/core/save.ts';
import { openTitle, sleep, tap, waitFor } from './lib.ts';
import { startPlayers } from './players-server.ts';

const hostedDist = process.argv.includes('--hosted-dist')
  ? process.argv[process.argv.indexOf('--hosted-dist') + 1]
  : undefined;
const hosted = hostedDist ? await startPlayers(hostedDist, 47722) : null;
const url = hosted ? 'http://127.0.0.1:47722/' : process.argv[process.argv.indexOf('--url') + 1];
if (!url || new URL(url).origin !== 'http://127.0.0.1:' + new URL(url).port)
  throw new Error('Pass an isolated localhost --url');
const g = newGame(content, { seed: 7, hero: 'ellie' });
g.s.met = Object.fromEntries(
  Object.keys(content.chars)
    .filter((id) => id !== 'ellie' && content.chars[id]!.role === 'walker')
    .slice(0, 8)
    .map((id) => [id, 1]),
);
g.s.quests.finale = { step: content.quests.finale!.steps.length - 1, n: 0, done: false };
const tree = place(g, 'great_tree')!;
Object.assign(g.s, { area: tree.area, x: tree.x + 0.5, y: tree.y + 0.5 });
if (process.argv.includes('--approach')) Object.assign(g.s, { x: tree.x + 5.5, y: tree.y + 3.5 });
if (process.argv.includes('--ladders')) {
  g.s.quests.finale = { step: content.quests.finale!.steps.length - 2, n: 0, done: false };
  g.s.flags.star_made = 1;
  g.s.bag[0] = { id: 'ladder', n: 3 };
  Object.assign(g.s, { x: 79.5, y: 60.5, dir: 'up' });
}
const seed = serialize(g);
const touch = process.argv.includes('--touch');
const homeServer = process.argv.includes('--home-server');
if (homeServer) {
  if (!process.argv.includes('--disposable-home') || !process.argv.includes('--url'))
    throw new Error('Home seeding requires --disposable-home and an explicit isolated loopback URL');
  const endpoint = new URL('/api/home/save/1', url);
  const current = await fetch(endpoint);
  const etag = current.headers.get('etag');
  if (current.status !== 404 || !etag) throw new Error('Home slot is occupied or did not return an empty ETag');
  const seeded = await fetch(endpoint, {
    method: 'PUT',
    headers: { 'If-Match': etag },
    body: seed,
  });
  if (!seeded.ok) throw new Error(`home seed failed: ${seeded.status}`);
}
const contextOptions = { viewport: { width: 1280, height: 720 }, hasTouch: touch };
const browser = process.argv.includes('--webkit')
  ? await webkit.launch({ headless: true })
  : await chromium.launch({
      channel: 'chrome',
      headless: !process.argv.includes('--headed'),
      args: ['--mute-audio'],
      ...(process.argv.includes('--background-flags')
        ? {
            ignoreDefaultArgs: [
              '--disable-backgrounding-occluded-windows',
              '--disable-renderer-backgrounding',
              '--disable-background-timer-throttling',
            ],
          }
        : {}),
    });
let ctx: BrowserContext = await browser.newContext(contextOptions);
await ctx.addInitScript((json: string) => {
  localStorage.setItem('ws_save_1', json);
  localStorage.setItem('ws_slot', '1');
}, seed);
let page!: Page;
async function enter() {
  page = await ctx.newPage();
  page.on('pageerror', (error) => console.error('page error', error.message));
  // The game disables its home-server integration for WebDriver by default.
  // This server and profile are disposable and contain synthetic data only.
  if (homeServer) await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  if (homeServer && process.argv.includes('--trace-home')) {
    page.on('request', (request) => {
      if (request.url().includes('/api/home/save/')) console.log('home request', Date.now(), request.method());
    });
    page.on('response', (response) => {
      if (response.url().includes('/api/home/save/')) console.log('home response', Date.now(), response.status());
    });
    page.on('requestfailed', (request) => {
      if (request.url().includes('/api/home/save/'))
        console.log('home failed', Date.now(), request.failure()?.errorText);
    });
  }
  await openTitle(page, url!);
  if (hosted) {
    const mode = () => page.evaluate(() => (window as any).__game.game.scene.getScene('Title').mode);
    if ((await mode()) === 'who') {
      await tap(page, 'Space', 120, 350);
      await page.keyboard.type(hosted.pw.hero!, { delay: 90 });
      await tap(page, 'Enter');
    }
    await waitFor(
      page,
      () => ['carry', 'menu'].includes((window as any).__game.game.scene.getScene('Title').mode),
      'hosted title',
      15000,
    );
    if ((await mode()) === 'carry') {
      await tap(page, 'Space', 120, 500);
      await waitFor(
        page,
        () => (window as any).__game.game.scene.getScene('Title').mode === 'menu',
        'hosted carry',
        15000,
      );
    }
  }
  for (let i = 0; i < 30 && !(await page.evaluate(() => !!(window as any).__game?.g)); i++)
    await tap(page, 'Space', 60, 400);
  await waitFor(page, () => !!(window as any).__game?.g, 'loaded game', 15000);
}
async function reopen(label: string) {
  let state: Awaited<ReturnType<BrowserContext['storageState']>>;
  if (process.argv.includes('--navigate')) {
    await page.evaluate(() => {
      sessionStorage.removeItem('ws_probe_lifecycle');
      for (const name of ['visibilitychange', 'pagehide']) {
        const target = name === 'pagehide' ? window : document;
        target.addEventListener(name, (event) => {
          const events = JSON.parse(sessionStorage.getItem('ws_probe_lifecycle') ?? '[]');
          events.push({
            name,
            trusted: event.isTrusted,
            visibility: document.visibilityState,
            hidden: document.hidden,
          });
          sessionStorage.setItem('ws_probe_lifecycle', JSON.stringify(events));
        });
      }
    });
    await page.goto(new URL('/__finale_probe_missing__', url!).toString());
    const events = await page.evaluate(() => JSON.parse(sessionStorage.getItem('ws_probe_lifecycle') ?? '[]'));
    console.log('navigation events', label, JSON.stringify(events));
    if (
      !events.some((event: any) => event.name === 'pagehide' && event.trusted) ||
      !events.some((event: any) => event.name === 'visibilitychange' && event.trusted && event.hidden)
    )
      throw new Error(`missing trusted navigation lifecycle events at ${label}`);
    state = await ctx.storageState();
  } else {
    if (process.argv.includes('--freeze')) {
      await page.evaluate(() => {
        (window as any).__lifecycleEvents = [];
        for (const name of ['visibilitychange', 'freeze', 'resume'])
          document.addEventListener(name, () =>
            (window as any).__lifecycleEvents.push([name, document.visibilityState]),
          );
      });
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
      await sleep(300);
      await cdp.send('Page.setWebLifecycleState', { state: 'active' });
      const lifecycle = await page.evaluate(() => ({
        visibility: document.visibilityState,
        events: (window as any).__lifecycleEvents,
      }));
      console.log('lifecycle', label, JSON.stringify(lifecycle));
      if (!['freeze', 'resume'].every((event) => lifecycle.events.some(([name]: string[]) => name === event)))
        throw new Error(`browser did not freeze and resume at ${label}`);
      await cdp.detach();
    }
    // Bring a second tab to the foreground and inspect the browser's actual
    // visibility state, without overriding document properties or dispatching events.
    const focusCdp = process.argv.includes('--real-focus') ? await ctx.newCDPSession(page) : null;
    if (focusCdp) {
      await focusCdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
      await page.evaluate(() => {
        (window as any).__visibilityEvents = [];
        document.addEventListener('visibilitychange', () =>
          (window as any).__visibilityEvents.push([document.visibilityState, document.hidden]),
        );
      });
    }
    const other = await ctx.newPage();
    await other.goto('about:blank');
    await other.bringToFront();
    await sleep(300);
    const visibility = await page.evaluate(() => document.visibilityState);
    console.log('background', label, visibility);
    if (focusCdp) {
      const observed = await page.evaluate(() => ({
        hidden: document.hidden,
        events: (window as any).__visibilityEvents,
      }));
      console.log('visibility events', label, JSON.stringify(observed));
      if (
        visibility === 'hidden' &&
        (!observed.hidden || !observed.events.some(([state]: string[]) => state === 'hidden'))
      )
        throw new Error(`missing hidden event at ${label}`);
      await focusCdp.detach();
    }
    if (process.argv.includes('--require-background') && visibility !== 'hidden')
      throw new Error(`browser did not hide the game at ${label}`);
    // Capture before pagehide so a later close cannot mask a missed background save.
    const hiddenState = visibility === 'hidden' ? await ctx.storageState() : null;
    await page.bringToFront();
    await other.close();
    if (homeServer && process.argv.includes('--settle-home')) await sleep(3000);
    console.log('closing', label, Date.now());
    await page.close(); // pagehide writes the real current game before the browser context is disposed
    state = hiddenState ?? (await ctx.storageState());
  }
  if (homeServer) {
    const local = state.origins.flatMap((origin) => origin.localStorage).find((entry) => entry.name === 'ws_save_1');
    if (!local) throw new Error(`missing local home save at ${label}`);
    const expected = JSON.parse(local.value);
    let matched = false;
    let observed: any;
    for (let i = 0; i < 100; i++) {
      const response = await fetch(new URL('/api/home/save/1', url));
      if (response.ok) {
        const saved = await response.json();
        observed = saved;
        if (
          isDeepStrictEqual(
            [saved.quests, saved.flags, saved.emeralds, saved.photos],
            [expected.quests, expected.flags, expected.emeralds, expected.photos],
          )
        ) {
          matched = true;
          break;
        }
      }
      await sleep(100);
    }
    if (!matched) {
      const summary = (s: any) => ({
        finale: s?.quests?.finale,
        flags: s?.flags,
        emeralds: s?.emeralds,
        photos: s?.photos,
      });
      throw new Error(
        `home server did not retain checkpoint at ${label}: ${JSON.stringify({ local: summary(expected), server: summary(observed) })}`,
      );
    }
    console.log('home server checkpoint', label);
  }
  if (hosted) {
    const local = state.origins.flatMap((origin) => origin.localStorage).find((entry) => entry.name === 'ws_pl_hero');
    if (!local) throw new Error(`missing hosted local save at ${label}`);
    const expected = JSON.parse(local.value);
    let matched = false;
    for (let i = 0; i < 100; i++) {
      try {
        const saved = JSON.parse(readFileSync(join(hosted.work, 'data/saves/hero.json'), 'utf8')).save;
        if (
          isDeepStrictEqual(
            [saved.quests, saved.flags, saved.emeralds, saved.photos],
            [expected.quests, expected.flags, expected.emeralds, expected.photos],
          )
        ) {
          matched = true;
          break;
        }
      } catch {}
      await sleep(100);
    }
    if (!matched) throw new Error(`hosted server did not retain checkpoint at ${label}`);
    console.log('hosted server checkpoint', label);
  }
  await ctx.close();
  ctx = await browser.newContext(
    (homeServer || hosted) && process.argv.includes('--server-only')
      ? contextOptions
      : { ...contextOptions, storageState: state },
  );
  await enter();
  console.log('reopened', label);
}
const phase = () => page.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay?.phase ?? '');
async function finger(x: number, y: number) {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('missing game canvas');
  await page.touchscreen.tap(box.x + (x / 1920) * box.width, box.y + (y / 1080) * box.height);
  await sleep(250);
}
async function pressUntil(wanted: string, count = 100) {
  for (let i = 0; i < count && (await phase()) !== wanted; i++) await tap(page, 'Space', 60, 180);
  if ((await phase()) !== wanted) throw new Error(`expected ${wanted}, got ${await phase()}`);
}
async function approachTree() {
  for (let i = 0; i < 30 && !(await page.evaluate(() => !!(window as any).__game.g.rt.cut)); i++)
    await tap(page, i % 3 === 2 ? 'ArrowUp' : 'ArrowLeft', 150, 50);
}
async function finishLadders() {
  for (let i = 0; i < 35 && !(await page.evaluate(() => !!(window as any).__game.g.rt.cut)); i++)
    await tap(page, 'Space', 80, 200);
}
try {
  if (!process.argv.includes('--skip-only')) {
    await enter();
    if (process.argv.includes('--ladders')) {
      await reopen('before ladder site');
      await finishLadders();
      const ladderState = await page.evaluate(() => {
        const s = (window as any).__game.g.s;
        return {
          built: s.flags.site_tree_ladders,
          quest: s.quests.finale,
          ladders: s.bag.filter((v: any) => v?.id === 'ladder').reduce((n: number, v: any) => n + v.n, 0),
        };
      });
      if (!ladderState.built || ladderState.ladders !== 0)
        throw new Error(`ladder site mismatch ${JSON.stringify(ladderState)}`);
      console.log('ladder site completed with real inputs');
    }
    if (process.argv.includes('--approach')) {
      const initial = await page.evaluate(() => (window as any).__game.g.s.quests.finale);
      if (initial.done || initial.step !== content.quests.finale!.steps.length - 1)
        throw new Error('approach did not start before the final objective');
      await reopen('before final cut');
      await approachTree();
    }
    await waitFor(page, () => !!(window as any).__game.g.rt.cut, 'final cut', 10000);
    await reopen('during final cut');
    if (process.argv.includes('--ladders')) await finishLadders();
    else if (process.argv.includes('--approach')) await approachTree();
    await waitFor(page, () => !!(window as any).__game.g.rt.cut, 'replayed final cut', 10000);
    await pressUntil('letter', 180);
    await reopen('letter');
    await waitFor(
      page,
      () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'letter',
      'letter restored',
      15000,
    );
    // A restored letter intentionally starts at page one. Visit and interrupt every
    // page separately, including the last, using only the synthetic fallback text.
    const letterPages = await page.evaluate(
      () => (window as any).__game.game.scene.getScene('UI').overlay.child.pages.length,
    );
    if (letterPages < 1) throw new Error('finale letter has no pages');
    for (let target = 0; target < letterPages; target++) {
      for (let i = 0; i < target; i++) {
        if (touch) await finger(960, 500);
        else await tap(page, 'Space', 60, 180);
      }
      const current = await page.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay.child.page);
      if (current !== target) throw new Error(`letter page: expected ${target}, got ${current}`);
      await reopen(`letter page ${target + 1}/${letterPages}`);
      await waitFor(
        page,
        () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'letter',
        'letter restored',
        15000,
      );
      const restarted = await page.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay.child.page);
      if (restarted !== 0) throw new Error(`letter did not restart safely: ${restarted}`);
    }
    if (touch) {
      for (let i = 0; i < letterPages && (await phase()) === 'letter'; i++) await finger(960, 500);
      await waitFor(
        page,
        () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'photo',
        'photo',
        5000,
      );
    } else await pressUntil('photo');
    await reopen('photo choice');
    await waitFor(
      page,
      () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'photo',
      'photo restored',
      15000,
    );
    // Interrupt a partially selected group; the player must be able to choose again.
    if (touch) {
      await finger(260, 250);
      await finger(540, 250);
    } else {
      await tap(page, 'Space', 60, 160);
      await tap(page, 'ArrowRight', 60, 160);
      await tap(page, 'Space', 60, 160);
    }
    const partialCount = await page.evaluate(
      () => (window as any).__game.game.scene.getScene('UI').overlay.child.picked.size,
    );
    if (partialCount !== 2) throw new Error(`expected two selected friends, got ${partialCount}`);
    await reopen('partial friend selection');
    await waitFor(
      page,
      () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'photo',
      'partial selection restored',
      15000,
    );
    for (let i = 0; i < 5; i++) {
      if (touch) await finger(260 + 280 * i, 250);
      else {
        await tap(page, 'Space', 60, 160);
        if (i < 4) await tap(page, 'ArrowRight', 60, 160);
      }
    }
    await waitFor(page, () => !!(window as any).__game.g.s.photos.pictures.great_tree, 'photo saved in game', 5000);
    const chosenPhoto = await page.evaluate(() => (window as any).__game.g.s.photos.pictures.great_tree.slice());
    await reopen('photo submission');
    await waitFor(
      page,
      () => ['snap', 'credits'].includes((window as any).__game.game.scene.getScene('UI').overlay?.phase),
      'snap restored',
      15000,
    );
    if ((await phase()) !== 'snap') throw new Error('missed the restored snap boundary');
    await reopen('snap');
    await waitFor(
      page,
      () => ['snap', 'credits'].includes((window as any).__game.game.scene.getScene('UI').overlay?.phase),
      'snap restored after interruption',
      15000,
    );
    await waitFor(
      page,
      () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'credits',
      'credits',
      10000,
    );
    await waitFor(
      page,
      () => {
        const line = (window as any).__game.game.scene.getScene('UI').overlay?.roll?.[1];
        return typeof line?.text === 'string' && line.text.trim().length > 0 && line.alpha > 0;
      },
      'visible non-empty sample credit',
      10000,
    );
    console.log('sample credit rendered');
    await reopen('credits');
    await waitFor(
      page,
      () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'credits',
      'credits restored',
      15000,
    );
    for (let i = 0; i < 4 && (await phase()); i++) {
      if (touch) await finger(960, 500);
      else await tap(page, 'Space', 60, 300);
    }
    await sleep(500);
    const s = await page.evaluate(() => {
      const s = (window as any).__game.g.s;
      return {
        emeralds: s.emeralds,
        postgame: s.flags.postgame,
        lit: s.flags.tree_lit,
        pending: s.flags.finalePending,
        photo: s.photos.pictures.great_tree,
        present: s.quests.sq_tree_present,
        letter:
          s.inbox.filter((x: string) => x === 'dad_finale').length +
          s.letters.filter((x: string) => x === 'dad_finale').length,
      };
    });
    if (
      s.emeralds !== 30 ||
      !s.postgame ||
      !s.lit ||
      s.pending ||
      s.photo?.length !== 6 ||
      !s.present ||
      s.letter !== 1
    )
      throw new Error(`postgame mismatch: ${JSON.stringify(s)}`);
    await reopen('postgame');
    const restored = await page.evaluate(() => {
      const s = (window as any).__game.g.s;
      return {
        emeralds: s.emeralds,
        lit: s.flags.tree_lit,
        pending: s.flags.finalePending,
        photo: s.photos.pictures.great_tree,
        present: s.quests.sq_tree_present,
      };
    });
    if (
      restored.emeralds !== 30 ||
      !restored.lit ||
      restored.pending ||
      JSON.stringify(restored.photo) !== JSON.stringify(chosenPhoto) ||
      !restored.present
    )
      throw new Error(`reopen mismatch: ${JSON.stringify(restored)}`);
    if (restored.present.step !== 1) throw new Error('lamp pickup did not persist');
    if (homeServer || hosted || process.argv.includes('--production')) {
      console.log('PASS ending through postgame');
      if (process.argv.includes('--walk-lamp')) {
        const position = () =>
          page.evaluate(() => {
            const s = (window as any).__game.g.s;
            return { area: s.area, x: s.x, y: s.y };
          });
        async function walk(axis: 'x' | 'y', target: number) {
          for (let i = 0; i < 120; i++) {
            const p = await position();
            if (p.area !== 'island' || Math.abs(p[axis] - target) < 0.22) return;
            const key =
              axis === 'x' ? (p.x < target ? 'ArrowRight' : 'ArrowLeft') : p.y < target ? 'ArrowDown' : 'ArrowUp';
            await tap(page, key, 100, 30);
          }
          throw new Error(`walking stalled ${axis}: ${JSON.stringify(await position())}`);
        }
        await walk('y', 77.3);
        await walk('x', 74.5);
        await walk('y', 75.5);
        await waitFor(page, () => (window as any).__game.g.s.area === 'cottage', 'entered cottage', 10000);
        await tap(page, 'KeyB');
        for (let i = 0; i < 100; i++) {
          const b = await page.evaluate(() => {
            const g = (window as any).__game.g;
            const b = g.rt.build;
            return (
              b && {
                x: b.cx,
                y: b.cy,
                sel: b.sel,
                items: [...new Set(g.s.bag.filter((v: any) => v && g.c.items[v.id]?.place).map((v: any) => v.id))],
              }
            );
          });
          if (!b) throw new Error('build mode did not open');
          const index = b.items.indexOf('star_lamp');
          if (index < 0) throw new Error('star lamp unavailable in build mode');
          if (b.sel !== index) await tap(page, b.sel < index ? 'KeyE' : 'KeyQ');
          else if (b.x !== 5) await tap(page, b.x < 5 ? 'ArrowRight' : 'ArrowLeft');
          else if (b.y !== 5) await tap(page, b.y < 5 ? 'ArrowDown' : 'ArrowUp');
          else {
            await tap(page, 'Space');
            break;
          }
        }
        await waitFor(page, () => !!(window as any).__game.g.s.quests.sq_tree_present?.done, 'lamp quest', 10000);
        await tap(page, 'KeyB');
        await reopen('lamp placed');
        const lamp = await page.evaluate(() => {
          const s = (window as any).__game.g.s;
          return {
            done: s.quests.sq_tree_present?.done,
            emeralds: s.emeralds,
            lamps: s.placed.filter((p: any) => p.item === 'star_lamp').length,
          };
        });
        if (!lamp.done || lamp.emeralds !== 40 || lamp.lamps !== 1)
          throw new Error(`lamp mismatch ${JSON.stringify(lamp)}`);
        console.log('PASS keyboard walk and lamp', JSON.stringify(lamp));
      }
    } else {
      // Move the synthetic player home and use the real placement rule; this does not test walking the route.
      const placed = await page.evaluate(async () => {
        const heroPath = '/src/core/hero.ts';
        const buildPath = '/src/core/build.ts';
        const { enterArea } = await import(/* @vite-ignore */ heroPath);
        const { placeItem } = await import(/* @vite-ignore */ buildPath);
        const game = (window as any).__game.g;
        enterArea(game, 'cottage', 5.5, 5.5, 'down');
        for (let y = 1; y < game.c.areas.cottage.h - 1; y++)
          for (let x = 1; x < game.c.areas.cottage.w - 1; x++) if (placeItem(game, 'star_lamp', x, y)) return true;
        return false;
      });
      if (!placed) throw new Error('could not place the lamp');
      await waitFor(
        page,
        () => !!(window as any).__game.g.s.quests.sq_tree_present?.done,
        'present quest completion',
        10000,
      );
      await reopen('lamp placed');
      const completed = await page.evaluate(() => {
        const s = (window as any).__game.g.s;
        return {
          done: s.quests.sq_tree_present?.done,
          emeralds: s.emeralds,
          lamps: s.placed.filter((p: any) => p.item === 'star_lamp').length,
        };
      });
      if (!completed.done || completed.emeralds !== 40 || completed.lamps !== 1)
        throw new Error(`lamp completion mismatch: ${JSON.stringify(completed)}`);
      console.log(
        'PASS final objective, cut interruption, letter, photo, credits and lamp quest',
        JSON.stringify(completed),
      );
    }
  }

  if (!hosted && (!homeServer || process.argv.includes('--skip-only'))) {
    // Exercise Back and a simulated visibility change before any page-close save.
    await ctx.close();
    ctx = await browser.newContext(contextOptions);
    await ctx.addInitScript((json: string) => {
      localStorage.setItem('ws_save_1', json);
      localStorage.setItem('ws_slot', '1');
    }, seed);
    await enter();
    if (process.argv.includes('--ladders')) await finishLadders();
    else if (process.argv.includes('--approach')) await approachTree();
    await pressUntil('photo', 200);
    await tap(page, 'x', 60, 180);
    await waitFor(
      page,
      () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'credits',
      'skip credits',
      10000,
    );
    // Chromium's automation keeps background pages visible here. Simulate the
    // browser event; this checks the handler, not an actual OS tab hide.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await sleep(300);
    const hiddenState = await ctx.storageState();
    const saved = hiddenState.origins
      .flatMap((origin) => origin.localStorage)
      .find((entry) => entry.name === 'ws_save_1');
    const hiddenSave = JSON.parse(saved?.value ?? '{}');
    if (hiddenSave.flags?.finalePending !== 3 || hiddenSave.photos?.pictures?.great_tree)
      throw new Error('hiding after skip did not retain credits without a photo');
    await ctx.close();
    ctx = await browser.newContext({ ...contextOptions, storageState: hiddenState });
    await enter();
    await waitFor(
      page,
      () => (window as any).__game.game.scene.getScene('UI').overlay?.phase === 'credits',
      'hidden credits restored',
      15000,
    );
    for (let i = 0; i < 4 && (await phase()); i++) await tap(page, 'Space', 60, 300);
    await reopen('skipped photo postgame');
    const skipped = await page.evaluate(() => {
      const s = (window as any).__game.g.s;
      return {
        emeralds: s.emeralds,
        postgame: s.flags.postgame,
        pending: s.flags.finalePending,
        photo: s.photos.pictures.great_tree,
        present: s.quests.sq_tree_present,
      };
    });
    if (skipped.emeralds !== 30 || !skipped.postgame || skipped.pending || skipped.photo || !skipped.present)
      throw new Error(`skip postgame mismatch: ${JSON.stringify(skipped)}`);
    console.log('PASS intentional photo skip, simulated visibility save, credits and postgame');
  }
} finally {
  await ctx.close();
  await browser.close();
  await hosted?.stop();
}
