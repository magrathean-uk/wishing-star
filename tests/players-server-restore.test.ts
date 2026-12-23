// The copies of a class player's game on the server: putting an earlier one back with --restore while the server runs
// and the child's own device has newer play, and what stays in data/saves when the clock or the disk goes wrong.
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import {
  chmodSync,
  chownSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

const REL = resolve(import.meta.dirname, '../tools/release');
// The live server may run an older Node than these tests: name its program in WS_TEST_NODE to test with that one.
const NODE = process.env.WS_TEST_NODE || process.execPath;
const dir = mkdtempSync(join(tmpdir(), 'ws-restore-'));
const data = join(dir, 'data');
const saves = join(data, 'saves');
const realFetch = globalThis.fetch;
const pw: Record<string, string> = {};
let proc: ChildProcess;
let base = '';

beforeAll(async () => {
  for (const f of ['server.js', 'room.js']) copyFileSync(join(REL, f), join(dir, f));
  writeFileSync(join(dir, 'players-seed.json'), JSON.stringify({ heroPassword: '7777' }));
  mkdirSync(join(dir, 'game'));
  writeFileSync(join(dir, 'game', 'index.html'), '<!doctype html><title>t</title>');
  const port = await new Promise<number>((done) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => done(p));
    });
  });
  proc = spawn(NODE, [join(dir, 'server.js'), '--players'], {
    env: { ...process.env, WS_PORT: String(port), WS_DATA: data, WS_TRUST_PROXY: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise<void>((ok, fail) => {
    let out = '';
    const t = setTimeout(() => fail(new Error(`server did not start: ${out}`)), 15000);
    const on = (d: Buffer) => {
      out += String(d);
      if (out.includes('is running at')) {
        clearTimeout(t);
        ok();
      }
    };
    proc.stdout!.on('data', on);
    proc.stderr!.on('data', on);
  });
  base = `http://127.0.0.1:${port}/`;
  for (const line of readFileSync(join(data, 'PASSWORDS.txt'), 'utf8').trim().split('\n')) {
    const [who, p] = line.split(': ');
    pw[who === 'Top of the list' ? 'hero' : `p${who!.replace('Player ', '')}`] = p!;
  }
}, 30000);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});
afterAll(async () => {
  if (proc.exitCode === null) {
    await new Promise<void>((ok) => {
      proc.once('exit', () => ok());
      proc.kill('SIGTERM');
    });
  }
  rmSync(dir, { recursive: true, force: true });
});

async function login(id: string): Promise<string> {
  const r = await realFetch(`${base}api/login`, { method: 'POST', body: JSON.stringify({ id, password: pw[id] }) });
  expect(r.status).toBe(200);
  return ((await r.json()) as { token: string }).token;
}
const put = async (token: string, body: unknown) =>
  (
    await realFetch(`${base}api/save`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
  ).status;
const command = (...args: string[]) =>
  spawnSync(NODE, [join(dir, 'server.js'), ...args], { env: { ...process.env, WS_DATA: data }, encoding: 'utf8' });
const saved = (file: string) =>
  JSON.parse(readFileSync(join(saves, file), 'utf8')) as { n: number; save: { day: number } };

it("puts an earlier game back, and the child's device takes it and keeps its own newer play aside", async () => {
  const token = await login('p1');
  const values = new Map<string, string>();
  let online = true;
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('navigator', { webdriver: false, locks: undefined });
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  });
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
    online ? realFetch(new URL(input, base), init) : Promise.reject(new Error('no connection')),
  );
  /** The class page, opened fresh on the same device. */
  const open = async () => {
    vi.resetModules();
    const net = await import('../src/game/net.ts');
    const save = await import('../src/game/save.ts');
    net.net.on = true;
    net.restoreSession('p1', token);
    save.usePlayer('p1');
    expect(await save.syncPlayer()).toBe('ok');
    return { net, save };
  };
  const reaches = (day: number) =>
    vi.waitFor(() => expect(saved('p1.json').save.day).toBe(day), { timeout: 5000, interval: 50 });

  let page = await open();
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.mode = 'play';
  g.rt.cut = null;
  for (const day of [3, 4]) {
    g.s.day = day;
    expect(page.save.saveNow(g, true)).toBe(true);
    await reaches(day);
  }
  // Day 5 is on the device only. It was made from day 4, and day 4 from day 3, which is the copy put back.
  online = false;
  g.s.day = 5;
  expect(page.save.saveNow(g, true)).toBe(true);
  page.net.discardUploads();
  const before = saved('p1.json');
  expect(saved('p1.prev.json').save.day).toBe(3);
  expect(command('--restore', 'p1').stdout).toMatch(/p1\.prev\.json {2}day 3/);
  const run = command('--restore', 'p1', 'p1.prev.json');
  expect(run.stderr).toBe('');
  expect(run.status).toBe(0);
  expect(saved('p1.json').save.day).toBe(3);
  expect(saved('p1.json').n).toBeGreaterThan(before.n);
  const kept = readdirSync(saves).filter((f) => /^p1\..*\.replaced\.json$/.test(f));
  expect(kept).toHaveLength(1);
  expect(saved(kept[0]!)).toEqual(before);

  online = true;
  page = await open();
  expect(JSON.parse(values.get('ws_pl_p1')!).day).toBe(3);
  expect(JSON.parse(values.get('ws_pl_p1_fork')!).day).toBe(5);
  expect(saved('p1.json').save.day).toBe(3);
  // and she plays on from there
  const back = page.save.loadSlot(content, 1, {}, false)!;
  back.rt.cut = null;
  back.s.day = 8;
  expect(page.save.saveNow(back, true)).toBe(true);
  await reaches(8);
  page.net.discardUploads();
}, 60000);

it('puts nothing back that cannot be read or is not a copy of that player', async () => {
  const token = await login('p2');
  expect(await put(token, { n: 1, dev: 'A', base: 0, save: { v: 3, day: 2 } })).toBe(200);
  const before = readFileSync(join(saves, 'p2.json'), 'utf8');
  writeFileSync(join(saves, 'p2.2026-01-01.json'), '{half');
  writeFileSync(join(saves, 'p20.2026-01-01.json'), before);
  for (const args of [
    ['p2', 'p2.2026-01-01.json'],
    ['p2', 'p2.2020-01-01.json'],
    ['p2', 'p20.2026-01-01.json'],
    ['p2', '../players.json'],
    ['p2', 'p2.json'],
    ['p99', 'p2.json'],
  ]) {
    const run = command('--restore', ...args);
    expect(run.status, args.join(' ')).toBe(1);
    expect(run.stderr, args.join(' ')).not.toBe('');
  }
  expect(readFileSync(join(saves, 'p2.json'), 'utf8')).toBe(before);
  expect(existsSync(join(saves, 'p2.restoring'))).toBe(false);
}, 60000);

it('takes no save while a game is being put back, and leaves no half-made file when a save fails', async () => {
  const token = await login('p3');
  const body = (n: number) => ({ n, dev: 'A', base: n - 1, save: { day: n } });
  expect(await put(token, body(1))).toBe(200);
  writeFileSync(join(saves, 'p3.restoring'), '');
  expect(await put(token, body(2))).toBe(500);
  rmSync(join(saves, 'p3.restoring'));
  // a folder in the place of the copy before makes the save fail half way
  mkdirSync(join(saves, 'p3.prev.json'));
  expect(await put(token, body(2))).toBe(500);
  expect(saved('p3.json').n).toBe(1);
  expect(readdirSync(saves).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  rmdirSync(join(saves, 'p3.prev.json'));
  expect(await put(token, body(2))).toBe(200);
  expect(saved('p3.json').n).toBe(2);
});

it("keeps today's copy when seven older names are from a clock that was ahead", async () => {
  const token = await login('p4');
  for (let d = 1; d <= 7; d++) writeFileSync(join(saves, `p4.2090-01-0${d}.json`), '{}');
  expect(await put(token, { n: 1, dev: 'A', base: 0, save: { day: 1 } })).toBe(200);
  const daily = readdirSync(saves)
    .filter((f) => /^p4\.\d{4}-\d\d-\d\d\.json$/.test(f))
    .sort();
  expect(daily).toHaveLength(7);
  expect(daily[0]).not.toMatch(/^p4\.2090/);
  expect(daily[1]).toBe('p4.2090-01-02.json');
});

it.skipIf(process.getuid?.() !== 0)("goes on as the server's own user when root runs a command", () => {
  const where = mkdtempSync(join(tmpdir(), 'ws-as-root-'));
  try {
    chmodSync(where, 0o755);
    for (const f of ['server.js', 'room.js']) copyFileSync(join(REL, f), join(where, f));
    mkdirSync(join(where, 'data', 'saves'), { recursive: true });
    mkdirSync(join(where, 'game'));
    for (const d of ['data', 'data/saves']) chownSync(join(where, d), 65534, 65534);
    writeFileSync(join(where, 'who.cjs'), "process.on('exit', () => console.log('uid', process.getuid()));");
    chmodSync(join(where, 'who.cjs'), 0o644);
    const r = spawnSync(NODE, ['--require', join(where, 'who.cjs'), join(where, 'server.js'), '--clear-tries', 'p1'], {
      env: { ...process.env, WS_DATA: join(where, 'data') },
      encoding: 'utf8',
    });
    expect(r.stdout).toContain('uid 65534');
    expect(statSync(join(where, 'data', 'tries.json')).uid).toBe(65534);
  } finally {
    rmSync(where, { recursive: true, force: true });
  }
});
