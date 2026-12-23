// Disposable Chrome and real home-server probe. Run: node tools/bot/home-restore-proof.ts
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { chromium, type Page } from '@playwright/test';
import { serialize } from '../../src/core/save.ts';
import { newGame } from '../../src/core/state.ts';
import { content } from '../../src/data/content.ts';
import { openTitle, sleep, tap, waitFor } from './lib.ts';

const dir = mkdtempSync(join(tmpdir(), 'ws-home-proof-'));
let child: ReturnType<typeof spawn> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', join(dir, 'game')], {
    stdio: 'inherit',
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
  child = spawn(process.execPath, [join(dir, 'server.js')], {
    env: { ...process.env, WS_DATA: join(dir, 'data'), WS_PORT: String(port) },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await sleep(100);
  }
  const a = newGame(content, { hero: 'bluey', seed: 71 });
  a.s.day = 3;
  const b = newGame(content, { hero: 'koala', seed: 72 });
  b.s.day = 7;
  const replacement = newGame(content, { hero: 'ellie', seed: 73 });
  replacement.s.day = 12;
  replacement.s.emeralds = 23;
  replacement.s.bag[0] = { id: 'cookie', n: 4 };
  replacement.s.quests.ch1 = { step: 1, n: 0, done: false };
  const ja = serialize(a),
    jb = serialize(b),
    jr = serialize(replacement);
  for (const [n, data] of [
    [1, ja],
    [2, jb],
  ] as const) {
    const url = `${base}api/home/save/${n}`;
    const get = await fetch(url);
    const put = await fetch(url, { method: 'PUT', headers: { 'If-Match': get.headers.get('etag')! }, body: data });
    if (!put.ok) throw new Error(`seed ${n}: ${put.status}`);
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const noLocks = process.argv.includes('--no-locks');
  if (noLocks) await ctx.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  await ctx.addInitScript(
    ({ ja, jb }) => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      if (!localStorage.getItem('ws_save_1')) {
        localStorage.setItem('ws_save_1', ja);
        localStorage.setItem('ws_save_2', jb);
        localStorage.setItem('ws_slot', '1');
      }
    },
    { ja, jb },
  );
  // Go through the real pause menu to Options > Saved games.
  const openSavedGames = async (on: Page) => {
    // A page behind another one can stop drawing, and a scene that has just begun can swallow the first key.
    await on.bringToFront();
    for (let i = 0; i < 4; i++) {
      await sleep(2000);
      if (await on.evaluate(() => !!(window as any).__game.game.scene.getScene('UI').overlay)) break;
      await tap(on, 'p', 150, 200);
    }
    await waitFor(on, () => !!(window as any).__game.game.scene.getScene('UI').overlay, 'pause', 5000);
    await tap(on, 'ArrowDown', 120, 200);
    await tap(on, 'ArrowDown', 120, 200);
    await tap(on, 'Space', 120, 200);
    for (let i = 0; i < 5; i++) await tap(on, 'ArrowDown', 120, 200);
    await tap(on, 'Space', 120, 200);
  };
  const page = await ctx.newPage();
  // Listen from the start: Chrome can open its own chooser when the wait begins just before the key.
  page.on('filechooser', () => {});
  await openTitle(page, base);
  for (let i = 0; i < 30 && !(await page.evaluate(() => !!(window as any).__game?.g)); i++)
    await tap(page, 'Space', 60, 400);
  await waitFor(page, () => !!(window as any).__game?.g, 'loaded game', 15000);
  await openSavedGames(page);
  const state = () =>
    page.evaluate(() => {
      const o = (window as any).__game.game.scene.getScene('UI').overlay;
      return {
        mode: o?.mode,
        saves: !!o?.saves,
        sel: o?.saves?.sel,
        act: o?.saves?.act,
        busy: o?.saves?.busy,
        note: o?.saves?.note?.text,
      };
    });
  if (!(await state()).saves) throw new Error(`saved games panel not open: ${JSON.stringify(await state())}`);
  await tap(page, 'ArrowDown');
  await tap(page, 'ArrowRight');
  const chooserPromise = page.waitForEvent('filechooser');
  await tap(page, 'Space');
  const chooser = await chooserPromise;
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  if ((await page.evaluate(() => localStorage.getItem('ws_save_2'))) !== jb)
    throw new Error('slot 2 changed during chooser');
  if ((await (await fetch(`${base}api/home/save/2`)).text()) !== jb)
    throw new Error('disk slot 2 changed during chooser');
  await tap(page, 'x');
  await chooser.setFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(jr) });
  await sleep(500);
  if ((await page.evaluate(() => localStorage.getItem('ws_save_2'))) !== jb)
    throw new Error('late chooser replaced slot 2');
  if ((await (await fetch(`${base}api/home/save/2`)).text()) !== jb)
    throw new Error('late chooser replaced disk slot 2');
  const peer = await ctx.newPage();
  await peer.goto(base + 'api/home/save/2');
  // A page behind another one can stop drawing, and then it takes no keys.
  await page.bringToFront();
  const lock = 'wishing-star-save:ws_save_2';
  const verifyCancelled = async (stage: string) => {
    await waitFor(page, () => !(window as any).__game.game.scene.getScene('UI').overlay.saves.busy, stage, 6000);
    const s = await state();
    if (s.note.startsWith('The copy is in.') || s.sel !== 1 || s.act !== 1)
      throw new Error('Wrong feedback at ' + stage);
    if (
      (await peer.evaluate(() => localStorage.getItem('ws_save_2'))) !== jb ||
      (await (await fetch(base + 'api/home/save/2')).text()) !== jb
    )
      throw new Error('Changed destination at ' + stage);
    if (!noLocks) {
      await peer.evaluate(async (key) => {
        await navigator.locks.request(key, { signal: AbortSignal.timeout(4000) }, () => {});
      }, lock);
    }
    console.log('Preserved original and released destination at', stage);
  };
  await verifyCancelled('late chooser');
  const select = async (json: string) => {
    // Let the menu process the previous key-up before the next selection.
    await page.evaluate(
      () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
    const dialog = page.waitForEvent('filechooser', { timeout: 5000 });
    await tap(page, 'Space', 120, 200);
    await (await dialog).setFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  };
  // The slot holds a game, so the panel shows both games and asks first. No is chosen until a key moves it.
  const sayYes = async (on: Page) => {
    const asked = () => !!(window as any).__game.game.scene.getScene('UI').overlay?.saves?.swap;
    await waitFor(on, asked, 'question before the copy goes in', 6000);
    await tap(on, 'ArrowLeft', 120, 200);
    await tap(on, 'Space', 120, 200);
  };
  const interrupt = async () => {
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
    });
    await tap(page, 'x');
  };
  await select('{');
  await verifyCancelled('invalid JSON');
  await select(JSON.stringify({ ...JSON.parse(jr), v: 999999 }));
  await verifyCancelled('future version');
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = async () => {
      File.prototype.text = read;
      throw new Error('Synthetic read failure');
    };
  });
  await select(jr);
  await verifyCancelled('unreadable file');
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      File.prototype.text = read;
      const bytes = await read.call(this);
      await new Promise<void>((resolve) => {
        (window as any).resumeRead = resolve;
      });
      return bytes;
    };
  });
  await select(jr);
  await page.waitForFunction(() => !!(window as any).resumeRead);
  await interrupt();
  await page.evaluate(() => (window as any).resumeRead());
  await verifyCancelled('delayed read');
  const target = '**/api/home/save/2';
  let unpause!: () => void;
  const pending = new Promise<void>((ok) => {
    unpause = ok;
  });
  await page.route(
    target,
    async (route) => {
      await pending;
      await route.continue();
    },
    { times: 1 },
  );
  const preparing = page.waitForRequest(target, { timeout: 6000 });
  await select(jr);
  if ((await peer.evaluate(() => localStorage.getItem('ws_save_2'))) !== jb)
    throw new Error('Changed before the answer');
  await sayYes(page);
  await preparing;
  if (
    !noLocks &&
    !(await peer.evaluate(async (key) => (await navigator.locks.query()).held?.some((l) => l.name === key), lock))
  )
    throw new Error('Destination was not held during preparation');
  await interrupt();
  const resumed = page.waitForResponse(target, { timeout: 6000 });
  unpause();
  await resumed;
  await verifyCancelled('after read during disk preparation');
  if (!noLocks) {
    await peer.evaluate(
      (key) =>
        new Promise<void>((ok) => {
          void navigator.locks.request(
            key,
            () =>
              new Promise<void>((release) => {
                (window as any).release = release;
                ok();
              }),
          );
        }),
      lock,
    );
    await select(jr);
    await sayYes(page);
    await waitFor(page, () => !(window as any).__game.game.scene.getScene('UI').overlay.saves.busy, 'refusal', 4000);
    await peer.evaluate(() => (window as any).release());
    await verifyCancelled('competing tab');
  }
  await page.route(target, (route) => route.abort(), { times: 1 });
  await select(jr);
  await sayYes(page);
  await verifyCancelled('offline disk');
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'ws_save_2') {
        Storage.prototype.setItem = write;
        throw new DOMException('Test', 'QuotaExceededError');
      }
      write.call(this, key, value);
    };
  });
  await select(jr);
  await sayYes(page);
  await verifyCancelled('quota refused');
  await select(jr);
  await waitFor(page, () => !!(window as any).__game.game.scene.getScene('UI').overlay.saves.swap, 'question', 6000);
  await tap(page, 'Space', 120, 200);
  await verifyCancelled('answer No');
  await peer.close();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const next = page.waitForEvent('filechooser');
  await tap(page, 'Space');
  const valid = await next;
  await valid.setFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(jr) });
  await sayYes(page);
  await waitFor(
    page,
    () => {
      const o = (window as any).__game.game.scene.getScene('UI').overlay;
      return !!o?.saves?.note?.text.startsWith('The copy is in.');
    },
    'restore success',
    10000,
  );
  await waitFor(page, () => JSON.parse(localStorage.getItem('ws_save_2') || '{}').day === 12, 'restored slot', 10000);
  for (let i = 0; i < 100; i++) {
    const r = await fetch(`${base}api/home/save/2`);
    if (JSON.parse(await r.text()).day === 12) break;
    if (i === 99) throw new Error('disk did not reach restored game');
    await sleep(100);
  }
  const savedA = await page.evaluate(() => JSON.parse(localStorage.getItem('ws_save_1') || '{}'));
  if (savedA.day !== 3 || savedA.hero !== a.s.hero) throw new Error('playing slot did not survive');
  const disk = JSON.parse(await (await fetch(`${base}api/home/save/2`)).text());
  for (const key of ['hero', 'day', 'quests', 'bag', 'emeralds']) {
    if (JSON.stringify(disk[key]) !== JSON.stringify(JSON.parse(jr)[key])) throw new Error(`disk mismatch: ${key}`);
  }
  await tap(page, 'ArrowLeft');
  const downloading = page.waitForEvent('download');
  await tap(page, 'Space');
  const download = await downloading;
  const downloaded = readFileSync((await download.path())!);
  for (const key of ['hero', 'day', 'quests', 'bag', 'emeralds']) {
    if (JSON.stringify(JSON.parse(downloaded.toString())[key]) !== JSON.stringify(disk[key]))
      throw new Error(`download mismatch: ${key}`);
  }
  for (let i = 0; i < 3; i++) await tap(page, 'x');
  await waitFor(page, () => !(window as any).__game.game.scene.getScene('UI').overlay, 'original resumed', 5000);
  const active = await page.evaluate(() => {
    const s = (window as any).__game.g.s;
    return { day: s.day, hero: s.hero, slot: localStorage.getItem('ws_slot') };
  });
  if (active.day !== 3 || active.hero !== a.s.hero || active.slot !== '1')
    throw new Error('Original game did not resume');
  console.log('Original slot resumed on leaving the panel');
  await ctx.close();
  child.kill('SIGTERM');
  await new Promise((ok) => child!.once('exit', ok));
  child = spawn(process.execPath, [join(dir, 'server.js')], {
    env: { ...process.env, WS_DATA: join(dir, 'data'), WS_PORT: String(port) },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await sleep(100);
  }
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await fresh.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const reopened = await fresh.newPage();
  reopened.on('filechooser', () => {});
  await openTitle(reopened, base);
  await waitFor(
    reopened,
    () => JSON.parse(localStorage.getItem('ws_save_2') || '{}').day === 12,
    'second profile disk recovery',
    10000,
  );
  const recovered = await reopened.evaluate(() => JSON.parse(localStorage.getItem('ws_save_2') || '{}'));
  for (const key of ['hero', 'day', 'quests', 'bag', 'emeralds']) {
    if (JSON.stringify(recovered[key]) !== JSON.stringify(disk[key]))
      throw new Error(`second profile mismatch: ${key}`);
  }
  for (let i = 0; i < 30 && !(await reopened.evaluate(() => !!(window as any).__game?.g)); i++)
    await tap(reopened, 'Space', 60, 400);
  await waitFor(reopened, () => !!(window as any).__game?.g, 'reopened game', 15000);
  await openSavedGames(reopened);
  const selected = await reopened.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay?.saves?.sel);
  if (typeof selected !== 'number') throw new Error('reopened saved games panel missing');
  for (let i = selected; i < 2; i++) await tap(reopened, 'ArrowDown', 120, 200);
  await tap(reopened, 'ArrowRight', 120, 200);
  const importing = reopened.waitForEvent('filechooser');
  await tap(reopened, 'Space');
  await (await importing).setFiles({ name: 'copy.json', mimeType: 'application/json', buffer: downloaded });
  await waitFor(
    reopened,
    () => JSON.parse(localStorage.getItem('ws_save_3') || '{}').day === 12,
    'download restored',
    10000,
  );
  const roundtrip = await reopened.evaluate(() => JSON.parse(localStorage.getItem('ws_save_3') || '{}'));
  for (const key of ['hero', 'day', 'quests', 'bag', 'emeralds']) {
    if (JSON.stringify(roundtrip[key]) !== JSON.stringify(disk[key]))
      throw new Error(`download roundtrip mismatch: ${key}`);
  }
  const history = join(dir, 'data/home/history');
  const file = readdirSync(history).find((name) => /^slot2-\d{8}T\d{6}Z\.json$/.test(name));
  if (!file) throw new Error('No dated history');
  const source = readFileSync(join(history, file));
  const current = await reopened.evaluate(() => Number(localStorage.getItem('ws_slot')));
  if (current !== 1) throw new Error('Expected first slot active');
  await tap(reopened, 'ArrowDown', 120, 200);
  const choosing = reopened.waitForEvent('filechooser');
  await tap(reopened, 'Space');
  await (await choosing).setFiles({ name: file, mimeType: 'application/json', buffer: source });
  await sayYes(reopened);
  await waitFor(
    reopened,
    () => (window as any).__game.g?.s.day === 7 && JSON.parse(localStorage.getItem('ws_save_1') || '{}').day === 7,
    'current history restore',
    10000,
  );
  const live = await reopened.evaluate(() => (window as any).__game.g.s);
  for (const key of ['hero', 'day', 'bag', 'emeralds'])
    if (JSON.stringify(live[key]) !== JSON.stringify(JSON.parse(jb)[key])) throw new Error('History mismatch: ' + key);
  // The restored game is already being played, so its first quest may have gone on a step.
  if (Object.keys(live.quests).join() !== Object.keys(JSON.parse(jb).quests).join())
    throw new Error('History mismatch: quests');
  console.log('Dated history restored to active slot on a separate profile');
  for (let i = 0; i < 100; i++) {
    const copy = await fetch(base + 'api/home/save/1');
    if (copy.ok && JSON.parse(await copy.text()).day === 7) break;
    if (i === 99) throw new Error('History was not saved to disk');
    await sleep(100);
  }
  await fresh.close();
  const final = await browser.newContext();
  await final.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const verify = await final.newPage();
  await openTitle(verify, base);
  await waitFor(
    verify,
    () => [1, 2, 3].every((n) => !!localStorage.getItem('ws_save_' + n)),
    'final disk recovery',
    10000,
  );
  const slots = await verify.evaluate(() => [1, 2, 3].map((n) => JSON.parse(localStorage.getItem('ws_save_' + n)!)));
  for (const [i, expected] of [JSON.parse(jb), disk, disk].entries()) {
    for (const key of ['hero', 'day', 'quests', 'bag', 'emeralds'])
      if (JSON.stringify(slots[i][key]) !== JSON.stringify(expected[key]))
        throw new Error('Reopen mismatch ' + i + ' ' + key);
  }
  await final.close();
  console.log(
    'PASS: pause cancellation, hidden/pagehide, late file, disk restore, second-profile recovery and downloaded file roundtrip after restart',
  );
} finally {
  await browser?.close();
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((ok) => child!.once('exit', ok));
  }
  rmSync(dir, { recursive: true, force: true });
}
