// Run old and candidate browser bundles on the same ephemeral loopback origin.
// All writes, the backup fault, the rollback copy and deletion are confined
// to a disposable directory. Never use an installed game or an actual backup.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { basename, join, resolve } from 'node:path';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { chromium, type Page } from '@playwright/test';
import { newGame } from '../../src/core/state.ts';
import { load, serialize } from '../../src/core/save.ts';
import { content } from '../../src/data/content.ts';
import { openTitle, pressesToWalk, sleep, tap, waitTitleMenu } from './lib.ts';

const option = (name: string) => {
  const value = process.argv[process.argv.indexOf(name) + 1];
  if (!value || !process.argv.includes(name))
    throw Error('Pass --previous <source checkout> --old-dist <old build> --dist <candidate build>');
  return resolve(value);
};
const previous = option('--previous'),
  old = option('--old-dist'),
  current = option('--dist');
const root = mkdtempSync(join(tmpdir(), 'ws-upgrade-'));
const data = join(root, 'synthetic'),
  home = join(data, 'home'),
  history = join(home, 'history');
const copy = join(root, 'withdrawal');
const checksum = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const prepare = (name: string, source: string, bundle: string) => {
  const target = join(root, name);
  mkdirSync(target);
  writeFileSync(join(target, 'package.json'), '{"type":"commonjs"}');
  for (const file of ['room.js', 'server.js']) copyFileSync(join(source, 'tools/release', file), join(target, file));
  cpSync(bundle, join(target, 'game'), { recursive: true, filter: (f) => basename(f) !== 'personal.json' });
  writeFileSync(join(target, 'game/personal.json'), '{}');
  return target;
};
const port = await new Promise<number>((ok) => {
  const probe = createServer().listen(0, '127.0.0.1', () => {
    const n = (probe.address() as { port: number }).port;
    probe.close(() => ok(n));
  });
});
const url = 'http://127.0.0.1:' + port + '/';
const api = url + 'api/home/save/1';
const errors: string[] = [];
let service: ChildProcess | undefined;
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
async function stop() {
  if (service && service.exitCode === null && service.signalCode === null) {
    const closed = once(service, 'exit');
    service.kill('SIGTERM');
    await closed;
  }
  service = undefined;
}
async function start(dir: string, saveRoot: string) {
  assert(!service);
  service = spawn(process.execPath, [join(dir, 'server.js')], {
    cwd: dir,
    env: { WS_DATA: saveRoot, WS_PORT: String(port), WS_HOST: '127.0.0.1' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    if (service.exitCode !== null) throw Error('Local service stopped');
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(90);
  }
  assert.deepEqual(await (await fetch(url + 'api/players')).json(), { players: [] });
  const index = await (await fetch(url)).text();
  assert.equal(index, readFileSync(join(dir, 'game/index.html'), 'utf8'));
  const entry = index.match(/<script[^>]*src="([^"]+\.js)"/)?.[1];
  assert(entry);
  const asset = new URL(entry, url);
  assert.equal(asset.origin, new URL(url).origin);
  const digest = checksum(readFileSync(join(dir, 'game', asset.pathname)));
  assert.equal(checksum(Buffer.from(await (await fetch(asset)).arrayBuffer())), digest);
  console.log('Healthy', basename(dir), 'JS', digest, 'server', checksum(readFileSync(join(dir, 'server.js'))));
}
function check(s: any, day: number) {
  assert.equal(s.day, day);
  assert.equal(s.emeralds, day + 12);
  assert.deepEqual(s.bag[0], { id: 'cookie', n: day - 4 });
  assert.equal(s.quests.ch1.step, 1);
}
async function restore(day: number) {
  const p = await browser.newPage({ reducedMotion: 'reduce' });
  p.on('pageerror', (err) => errors.push(err.message));
  await p.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await openTitle(p, url);
  await waitTitleMenu(p);
  await p.waitForFunction((d) => JSON.parse(localStorage.getItem('ws_save_1') ?? '{}').day === d, day);
  await tap(p, 'Space');
  await p.waitForFunction(() => !!(window as any).__game.g);
  await pressesToWalk(p);
  await tap(p, 'KeyP', 130, 400);
  await p.waitForFunction(() => (window as any).__game.game.scene.getScene('UI').overlay?.mode === 'main');
  check(await p.evaluate(() => (window as any).__game.g.s), day);
  return p;
}
async function save(p: Page, day: number, expected = 200) {
  const selected = await p.evaluate((d) => {
    const a = (window as any).__game;
    const s = a.g.s;
    s.day = d;
    s.emeralds = d + 12;
    s.bag[0] = { id: 'cookie', n: d - 4 };
    return a.game.scene.getScene('UI').overlay.sel;
  }, day);
  if (!selected) await tap(p, 'ArrowDown', 90, 260);
  const request = p.waitForResponse((r) => r.url() === api && r.request().method() === 'PUT', { timeout: 7500 });
  await tap(p, 'Space', 100, 420);
  const result = await request;
  assert.equal(result.status(), expected);
  const local = await p.evaluate(() => localStorage.getItem('ws_save_1')!);
  check(JSON.parse(local), day);
  const disk = await (await fetch(api)).text();
  if (expected === 200) assert.equal(disk, local);
  else assert.notEqual(disk, local);
  const message = await p.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay.note.text);
  console.log('Day', day, 'PUT', expected, 'Pause', message);
  return message;
}
try {
  const prior = prepare('prior', previous, old),
    candidate = prepare('candidate', resolve(import.meta.dirname, '../..'), current);
  const g = newGame(content, { hero: 'koala', seed: 9 });
  g.s.quests.prologue = { day: 1, done: true, n: 0, step: 99 };
  g.s.quests.ch1 = { step: 1, n: 0, done: false };
  g.s.day = 7;
  g.s.emeralds = 19;
  g.s.bag[0] = { id: 'cookie', n: 3 };
  const legacy = JSON.parse(serialize(g));
  legacy.v = 2;
  delete legacy.cs;
  mkdirSync(home, { recursive: true });
  const future = JSON.stringify({ ...legacy, v: 999 });
  writeFileSync(join(home, 'slot1.json'), JSON.stringify(legacy));
  writeFileSync(join(home, 'slot2.json'), future);
  await start(prior, data);
  const a = await restore(7);
  await save(a, 8);
  await a.context().close();
  await stop();
  const first = readdirSync(history).find((f) => f.startsWith('slot1-'))!;
  const held = readFileSync(join(history, first), 'utf8');
  check(load(content, held).s, 8);
  const stateFile = join(home, 'slot1.state.json');
  assert.throws(() => load(content, readFileSync(stateFile, 'utf8')));
  const previousState = readFileSync(stateFile, 'utf8');
  await start(candidate, data);
  const b = await restore(8);
  // The state file cannot be written: a folder stands where its temporary file goes.
  const blocked = join(home, `slot1.state.json.${service!.pid}.tmp`);
  mkdirSync(blocked);
  const warning = await save(b, 9, 500);
  assert.equal(readFileSync(stateFile, 'utf8'), previousState);
  // The warning must be recoverable after closing and reopening Pause.
  await tap(b, 'KeyP', 100, 380);
  await tap(b, 'KeyP', 100, 380);
  assert.match(
    await b.evaluate(() => (window as any).__game.game.scene.getScene('UI').overlay?.note?.text),
    /Keep a copy/,
  );
  rmSync(blocked, { recursive: true });
  const success = await save(b, 9);
  assert.match(warning, /Keep a copy/);
  assert.doesNotMatch(success, /Keep a copy|waiting/i);
  await b.context().close();
  await stop();
  cpSync(data, copy, { recursive: true });
  const protectedState = readFileSync(stateFile, 'utf8');
  await start(prior, copy);
  const c = await restore(9);
  check(await (await fetch(api)).json(), 9);
  await c.context().close();
  await stop();
  assert.equal(readFileSync(stateFile, 'utf8'), protectedState);
  assert.equal(readFileSync(join(copy, 'home/history', first), 'utf8'), held);
  assert.equal(readFileSync(join(copy, 'home/slot2.json'), 'utf8'), future);
  assert(!existsSync(join(copy, 'home/slot2.state.json')));
  await start(candidate, data);
  const d = await restore(9);
  await d.context().close();
  const latest = await fetch(api);
  check(await latest.json(), 9);
  const deleted = await fetch(api, { method: 'DELETE', headers: { 'If-Match': latest.headers.get('etag')! } });
  assert.equal(deleted.status, 200);
  await stop();
  await start(candidate, data);
  assert.equal((await fetch(api)).status, 404);
  const archive = readdirSync(history).find((f) => f.endsWith('-deleted.json'));
  assert(archive);
  check(load(content, readFileSync(join(history, archive), 'utf8')).s, 9);
  assert.equal(readFileSync(join(history, first), 'utf8'), held);
  assert.equal(readFileSync(join(home, 'slot2.json'), 'utf8'), future);
  assert.deepEqual(errors, []);
  console.log('PASS old, candidate, failed backup, recovery, isolated rollback, restart and removal');
} finally {
  await browser.close();
  await stop();
  rmSync(root, { recursive: true, force: true });
}
