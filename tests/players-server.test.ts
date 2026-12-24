// Package 61 (D67): the play server's players mode, started for real on a spare port with a temporary data folder.
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SERVER = resolve(import.meta.dirname, '../tools/release/server.js');
// The live server may run an older Node than these tests: name its program in WS_TEST_NODE to test with that one.
const NODE = process.env.WS_TEST_NODE || process.execPath;
const dir = mkdtempSync(join(tmpdir(), 'ws-players-'));
const data = join(dir, 'data');
const procs: ChildProcess[] = [];

function freePort(): Promise<number> {
  return new Promise((done) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => done(p));
    });
  });
}

/** what the newest server said before it was ready */
let said = '';
async function start(players: boolean, preload?: string): Promise<string> {
  const port = await freePort();
  const env = { ...process.env, WS_PORT: String(port), WS_DATA: data, WS_TRUST_PROXY: '1' };
  const args = [...(preload ? ['--require', preload] : []), join(dir, 'server.js'), ...(players ? ['--players'] : [])];
  const p = spawn(NODE, args, {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  procs.push(p);
  await new Promise<void>((ok, fail) => {
    let out = '';
    const t = setTimeout(() => fail(new Error(`server did not start: ${out}`)), 15000);
    const on = (d: Buffer) => {
      out += String(d);
      if (out.includes('is running at')) {
        said = out;
        clearTimeout(t);
        ok();
      }
    };
    p.stdout!.on('data', on);
    p.stderr!.on('data', on);
  });
  return `http://127.0.0.1:${port}/`;
}
function stop(p: ChildProcess): Promise<void> {
  return new Promise((ok) => {
    p.once('exit', () => ok());
    p.kill('SIGTERM');
  });
}

let base = '';
const pw: Record<string, string> = {};
const json = (r: Response) => r.json() as Promise<Record<string, unknown>>;
// each call comes from its own address (through the trusted proxy header) unless one is given
let addr = 0;
const post = (path: string, body: unknown, from = `10.0.0.${++addr}`) =>
  fetch(base + path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'X-Forwarded-For': `6.6.6.6, ${from}` },
  });
async function login(id: string, password: string): Promise<string> {
  const r = await post('api/login', { id, password });
  expect(r.status).toBe(200);
  return (await json(r)).token as string;
}
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  copyFileSync(SERVER, join(dir, 'server.js'));
  // players mode loads the shared place beside it (package 66)
  copyFileSync(resolve(import.meta.dirname, '../tools/release/room.js'), join(dir, 'room.js'));
  writeFileSync(join(dir, 'players-seed.json'), JSON.stringify({ heroPassword: '7777' }));
  mkdirSync(join(dir, 'game'));
  writeFileSync(join(dir, 'game', 'index.html'), '<!doctype html><title>t</title>');
  writeFileSync(join(dir, 'game', 'personal.json'), JSON.stringify({ greeting1: 'Hi', names: { ellie: 'Testy' } }));
  mkdirSync(join(dir, 'game', 'assets', 'brand'), { recursive: true });
  writeFileSync(join(dir, 'game', 'assets', 'index-AbCd_123.js'), '1');
  writeFileSync(join(dir, 'game', 'assets', 'brand', 'title-backdrop.webp'), 'old');
  base = await start(true);
  for (const line of readFileSync(join(data, 'PASSWORDS.txt'), 'utf8').trim().split('\n')) {
    const [who, p] = line.split(': ');
    pw[who === 'Top of the list' ? 'hero' : `p${who!.replace('Player ', '')}`] = p!;
  }
}, 30000);
afterAll(async () => {
  await Promise.all(procs.filter((p) => p.exitCode === null).map(stop));
  rmSync(dir, { recursive: true, force: true });
});

describe('players mode', () => {
  it('makes the data files private, with child-friendly passwords', () => {
    expect(statSync(data).mode & 0o777).toBe(0o700);
    for (const f of ['players.json', 'PASSWORDS.txt']) expect(statSync(join(data, f)).mode & 0o777).toBe(0o600);
    expect(pw.hero).toBe('7777');
    for (let n = 1; n <= 10; n++) expect(pw[`p${n}`]).toMatch(/^[a-hjkmnp-z2-9]{4}$/);
    expect(readFileSync(join(data, 'players.json'), 'utf8')).not.toContain(pw.p1!);
  });

  it('lists the players by label only', async () => {
    const r = await fetch(`${base}api/players`);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const text = await r.text();
    const list = (JSON.parse(text) as { players: { id: string; label: string }[] }).players;
    expect(list.map((p) => p.label)).toEqual(['Testy', ...Array.from({ length: 10 }, (_, i) => `Player ${i + 1}`)]);
    for (const p of Object.values(pw)) expect(text).not.toContain(`"${p}"`);
    expect(text).not.toMatch(/hash|salt|password/);
  });

  it('locks one client address after 5 wrong tries across players; tries during the lock do not lengthen it', async () => {
    const from = '10.1.1.1';
    const who = ['p9', 'p10', 'p8', 'p7'];
    for (let i = 0; i < 4; i++)
      expect((await post('api/login', { id: who[i], password: 'zzzz' }, from)).status).toBe(401);
    const r = await post('api/login', { id: 'p6', password: 'zzzz' }, from);
    expect(r.status).toBe(429);
    const first = (await json(r)).locked as number;
    expect(first).toBeGreaterThan(50);
    expect(first).toBeLessThanOrEqual(60);
    for (let i = 0; i < 8; i++) {
      const again = await post('api/login', { id: who[i % 4], password: 'zzzz' }, from);
      expect(again.status).toBe(429);
      expect((await json(again)).locked).toBeLessThanOrEqual(first);
    }
    expect((await post('api/login', { id: 'p9', password: pw.p9 }, from)).status).toBe(429);
    // the first address in the header is the client's own word and is not trusted
    expect((await post('api/login', { id: 'p9', password: pw.p9 }, '10.1.1.2')).status).toBe(200);
  }, 30000);

  it('judges one login at a time per player: 120 at once give no token, at most 4 are judged', async () => {
    const tries = Array.from({ length: 120 }, (_, i) => (i === 60 ? pw.hero! : `x${String(i).padStart(3, '0')}`));
    // sent in order, a millisecond apart, as a script would
    const res = await Promise.all(
      tries.map(
        (password, i) =>
          new Promise<Response>((done) =>
            setTimeout(() => done(post('api/login', { id: 'hero', password }, '10.2.2.2')), i),
          ),
      ),
    );
    const codes = res.map((r) => r.status);
    expect(codes.filter((c) => c === 200)).toEqual([]);
    expect(codes.filter((c) => c === 401).length).toBeLessThanOrEqual(4);
    expect(codes.filter((c) => c === 429).length).toBeGreaterThanOrEqual(116);
    expect(codes.every((c) => c === 401 || c === 429)).toBe(true);
  }, 30000);

  it('caps a player at 10 wrong tries a day from one address and 100 from anywhere, but not a known device', async () => {
    const r = await post('api/login', { id: 'p2', password: pw.p2 });
    expect(r.status).toBe(200);
    const device = (await json(r)).device as string;
    expect(device).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(readFileSync(join(data, 'devices.json'), 'utf8')).not.toContain(device);
    const status = async (password: string, from?: string, key?: string) =>
      (await post('api/login', { id: 'p2', password, device: key }, from)).status;
    // Ten addresses of one home network: each has its own short lock, and together they have one count for the day.
    // (a home can have 256 networks: what differs here stands behind the 56 bits that they share)
    const home = (i: number) => `2001:db8:0:1${String(i).padStart(2, '0')}::1`;
    for (let i = 1; i <= 10; i++) expect(await status('zzzz', home(i))).toBe(401);
    const eleventh = await post('api/login', { id: 'p2', password: 'zzzz' }, home(11));
    expect(eleventh.status).toBe(429);
    expect(await json(eleventh)).toMatchObject({ day: true });
    expect(await status(pw.p2!, home(12))).toBe(429);
    const ok = await post('api/login', { id: 'p2', password: pw.p2, device }, home(13));
    expect(ok.status).toBe(200);
    expect((await json(ok)).device).toBe(device);
    const file = join(data, 'tries.json');
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readFileSync(file, 'utf8')).not.toContain('2001');
    await stop(procs.at(-1)!);
    base = await start(true);
    expect(await status(pw.p2!, home(14))).toBe(429);
    expect(await status(pw.p2!, home(15), device)).toBe(200);
    // a made-up key is not a known device
    expect(await status(pw.p2!, home(16), 'a'.repeat(43))).toBe(429);
    // nobody else is kept out by that address
    expect(await status(pw.p2!)).toBe(200);

    const tries = JSON.parse(readFileSync(file, 'utf8')) as { counts: Record<string, number> };
    expect(tries.counts.p2).toBe(10);
    tries.counts.p2 = 99;
    writeFileSync(file, JSON.stringify(tries));
    expect(await status('zzzz')).toBe(401);
    expect(await status(pw.p2!)).toBe(429);
    expect(await status(pw.p2!, undefined, device)).toBe(200);
    // a file that is broken off half way does not clear the count
    const whole = readFileSync(file, 'utf8');
    writeFileSync(file, whole.slice(0, 20));
    expect(await status(pw.p2!)).toBe(429);
    writeFileSync(file, whole);
    // the owner clears the count while the server runs
    const clear = spawnSync(NODE, [join(dir, 'server.js'), '--clear-tries', 'p2'], {
      env: { ...process.env, WS_DATA: data },
      encoding: 'utf8',
    });
    expect(clear.stdout).toContain('p2: 100 wrong tries');
    expect(await status(pw.p2!)).toBe(200);
    expect(await status(pw.p2!, home(17))).toBe(200);

    // the main player's password is chosen by hand, so fewer tries end her day
    const hero = async (password: string, from: string) =>
      (await post('api/login', { id: 'hero', password }, from)).status;
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), counts: { hero: 29 } }));
    expect(await hero('zzzz', '198.51.100.7')).toBe(401);
    expect(await hero(pw.hero!, '198.51.100.8')).toBe(429);
    writeFileSync(file, '{}');
    expect(await hero(pw.hero!, '198.51.100.8')).toBe(200);
  }, 60000);

  it('logs in, saves and loads a save, keeping the one before', async () => {
    const t = await login('p1', pw.p1!);
    expect((await fetch(`${base}api/save`, { headers: bearer(t) })).status).toBe(204);
    for (const n of [1, 2]) {
      const put = await fetch(`${base}api/save`, {
        method: 'PUT',
        headers: bearer(t),
        body: JSON.stringify({ n, dev: 'A', base: n - 1, save: { day: n } }),
      });
      expect(put.status).toBe(200);
    }
    const r = await fetch(`${base}api/save`, { headers: bearer(t) });
    expect(await json(r)).toEqual({ n: 2, dev: 'A', base: 1, save: { day: 2 } });
    expect(JSON.parse(readFileSync(join(data, 'saves', 'p1.prev.json'), 'utf8'))).toEqual({
      n: 1,
      dev: 'A',
      base: 0,
      save: { day: 1 },
    });
    // an older copy (a counter not above the server's) does not replace it
    const old = await fetch(`${base}api/save`, {
      method: 'PUT',
      headers: bearer(t),
      body: '{"n":1,"dev":"A","save":{}}',
    });
    expect(old.status).toBe(409);
    expect((await fetch(`${base}api/logout`, { method: 'POST', headers: bearer(t) })).status).toBe(200);
    expect((await fetch(`${base}api/save`, { headers: bearer(t) })).status).toBe(401);
  });

  it('takes a save only from the copy it came from or the same device, and keeps daily copies', async () => {
    const t = await login('p10', pw.p10!);
    const put = (body: unknown) =>
      fetch(`${base}api/save`, { method: 'PUT', headers: bearer(t), body: JSON.stringify(body) });
    const saved = () => JSON.parse(readFileSync(join(data, 'saves', 'p10.json'), 'utf8'));
    const saves = join(data, 'saves');
    for (const d of ['2020-01-01', '2020-01-02', '2020-01-03', '2020-01-04', '2020-01-05', '2020-01-06', '2020-01-07'])
      writeFileSync(join(saves, `p10.${d}.json`), '{}');
    expect((await put({ save: {} })).status).toBe(400);
    expect((await put({ n: 1.5, save: {} })).status).toBe(400);
    expect((await put({ n: '3', save: {} })).status).toBe(400);
    expect((await put({ n: 30, dev: 'A', base: 0, save: { by: 'A30' } })).status).toBe(200);
    // device B synced at 30 and plays on
    expect((await put({ n: 31, dev: 'B', writer: 'tab-b', base: 30, save: { by: 'B31' } })).status).toBe(200);
    const pending = { n: 60, dev: 'B', writer: 'tab-b', base: 30, save: { by: 'B60' } };
    expect((await put(pending)).status).toBe(200);
    // The response to the first PUT can be lost even when its save reached the server.
    const retry = await put(pending);
    expect(retry.status).toBe(200);
    expect(await json(retry)).toEqual({ ok: true, n: 60 });
    const sameCounterDifferentSave = await put({ ...pending, save: { by: 'B60 changed' } });
    expect(sameCounterDifferentSave.status).toBe(409);
    expect((await json(sameCounterDifferentSave)).n).toBe(60);
    expect(saved().save).toEqual({ by: 'B60' });
    const equalFromAnotherDevice = await put({ ...pending, dev: 'A', save: { by: 'A60' } });
    expect(equalFromAnotherDevice.status).toBe(409);
    expect(await json(equalFromAnotherDevice)).toEqual({ n: 60 });
    expect(saved().save).toEqual({ by: 'B60' });
    // device A still at 30: refused, the server's save is unchanged
    const stale = await put({ n: 99, dev: 'A', base: 30, save: { by: 'A99' } });
    expect(stale.status).toBe(409);
    expect((await json(stale)).n).toBe(60);
    expect(saved().save).toEqual({ by: 'B60' });
    // the same device with a higher counter is accepted; a lower one is not
    expect((await put({ n: 59, dev: 'B', writer: 'tab-b', base: 30, save: { by: 'B59' } })).status).toBe(409);
    expect((await put({ n: 61, dev: 'B', writer: 'tab-b', base: 30, save: { by: 'B61' } })).status).toBe(200);
    expect((await put({ n: 100, dev: 'B', writer: 'stale-tab', base: 30, save: { by: 'stale' } })).status).toBe(409);
    // made from the server's own save: accepted from any device
    expect((await put({ n: 62, dev: 'A', writer: 'tab-a', base: 61, save: { by: 'A62' } })).status).toBe(200);
    expect(saved().save).toEqual({ by: 'A62' });
    const today = new Date().toISOString().slice(0, 10);
    const daily = readdirSync(saves)
      .filter((f) => /^p10\.\d{4}-\d\d-\d\d\.json$/.test(f))
      .sort();
    expect(daily).toHaveLength(7);
    expect(daily.at(-1)).toBe(`p10.${today}.json`);
    expect(daily[0]).toBe('p10.2020-01-02.json');
    // made once a day: the first accepted save of the day
    expect(JSON.parse(readFileSync(join(saves, `p10.${today}.json`), 'utf8')).save).toEqual({ by: 'A30' });
    expect(statSync(join(saves, `p10.${today}.json`)).mode & 0o777).toBe(0o600);
  });

  it('keeps the last save of a day when the next day begins', async () => {
    const t = await login('p7', pw.p7!);
    const saves = join(data, 'saves');
    const put = async (n: number, ticks: number) => {
      const body = JSON.stringify({ n, dev: 'A', base: n - 1, save: { day: 3, ticks } });
      expect((await fetch(`${base}api/save`, { method: 'PUT', headers: bearer(t), body })).status).toBe(200);
    };
    const last = () =>
      readdirSync(saves)
        .filter((f) => /^p7\..*\.last\.json$/.test(f))
        .sort();
    for (let d = 1; d <= 7; d++) writeFileSync(join(saves, `p7.2020-01-0${d}.last.json`), '{}');
    writeFileSync(join(saves, 'p7.2020-01-01.json'), '{}');
    await put(1, 100);
    await put(2, 200);
    expect(last()).toHaveLength(7);
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
    utimesSync(join(saves, 'p7.json'), yesterday, yesterday);
    await put(3, 300);
    await put(4, 400);
    const kept = `p7.${yesterday.toISOString().slice(0, 10)}.last.json`;
    expect(last()).toHaveLength(7);
    expect(last().at(-1)).toBe(kept);
    expect(last()[0]).toBe('p7.2020-01-02.last.json');
    expect(JSON.parse(readFileSync(join(saves, kept), 'utf8'))).toMatchObject({ n: 2, save: { ticks: 200 } });
    expect(statSync(join(saves, kept)).mode & 0o777).toBe(0o600);
    // the first save of a day is a kind of its own and is not thinned with these
    expect(readdirSync(saves)).toContain('p7.2020-01-01.json');
    expect(readdirSync(saves).filter((f) => f.startsWith('p7.') && f.includes('replaced'))).toEqual([]);
  });

  it('keeps the game that a new game replaces, in one file, however long the new one is played', async () => {
    const t = await login('p6', pw.p6!);
    const saves = join(data, 'saves');
    const put = async (n: number, save: { day: number; ticks: number }) => {
      const body = JSON.stringify({ n, dev: 'A', base: n - 1, save });
      expect((await fetch(`${base}api/save`, { method: 'PUT', headers: bearer(t), body })).status).toBe(200);
    };
    await put(1, { day: 5, ticks: 9000 });
    await put(2, { day: 6, ticks: 9900 });
    // the new game is also the first save of a new day: still one extra file
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
    utimesSync(join(saves, 'p6.json'), yesterday, yesterday);
    await put(3, { day: 1, ticks: 10 });
    await put(4, { day: 1, ticks: 20 });
    await put(5, { day: 1, ticks: 30 });
    const extra = readdirSync(saves).filter((f) => /^p6\..*(replaced|last)\.json$/.test(f));
    expect(extra).toHaveLength(1);
    expect(extra[0]).toMatch(/^p6\.\d{8}T\d{6}Z\.replaced\.json$/);
    expect(JSON.parse(readFileSync(join(saves, extra[0]!), 'utf8')).save).toEqual({ day: 6, ticks: 9900 });
  });

  it('keeps a replaced game when older names are in the future, and the last good save when one is damaged', async () => {
    const t = await login('p6', pw.p6!);
    const saves = join(data, 'saves');
    const put = async (n: number, save: { day: number; ticks: number }) => {
      const body = JSON.stringify({ n, dev: 'A', base: n - 1, save });
      expect((await fetch(`${base}api/save`, { method: 'PUT', headers: bearer(t), body })).status).toBe(200);
    };
    const named = (kind: string) =>
      readdirSync(saves)
        .filter((f) => f.startsWith('p6.') && f.endsWith(`.${kind}.json`))
        .sort();
    for (let d = 1; d <= 7; d++) writeFileSync(join(saves, `p6.2090010${d}T000000Z.replaced.json`), '{}');
    await put(6, { day: 4, ticks: 5000 });
    await put(7, { day: 1, ticks: 10 });
    expect(named('replaced')).toHaveLength(7);
    expect(named('replaced').at(-1)).toBe('p6.20900107T000001Z.replaced.json');
    expect(JSON.parse(readFileSync(join(saves, named('replaced').at(-1)!), 'utf8')).save.day).toBe(4);
    // the file is damaged on the disk while the game is open
    writeFileSync(join(saves, 'p6.json'), '\0\0\0');
    const before = readFileSync(join(saves, 'p6.prev.json'), 'utf8');
    await put(8, { day: 1, ticks: 20 });
    expect(readFileSync(join(saves, 'p6.prev.json'), 'utf8')).toBe(before);
    expect(named('damaged')).toHaveLength(1);
    expect(readFileSync(join(saves, named('damaged')[0]!), 'utf8')).toBe('\0\0\0');
  });

  it('reports a save it cannot read as an error, never as no save, and does not write over it', async () => {
    const t = await login('p9', pw.p9!);
    const url = `${base}api/save`;
    const body = JSON.stringify({ n: 5, dev: 'A', base: 0, save: { day: 4 } });
    expect((await fetch(url, { method: 'PUT', headers: bearer(t), body })).status).toBe(200);
    // Only the disposable server sees this error: it is out of file handles while the marker is there.
    const marker = join(dir, 'no-handles');
    const preload = join(dir, 'no-handles.cjs');
    writeFileSync(
      preload,
      `
      const fs = require('node:fs');
      const read = fs.readFileSync;
      fs.readFileSync = (file, ...args) => {
        if (String(file).endsWith('p9.json') && fs.existsSync(${JSON.stringify(marker)}))
          throw Object.assign(new Error('too many open files'), { code: 'EMFILE' });
        return read(file, ...args);
      };
    `,
    );
    await stop(procs.at(-1)!);
    base = await start(true, preload);
    writeFileSync(marker, '');
    const again = `${base}api/save`;
    expect((await fetch(again, { headers: bearer(t) })).status).toBe(500);
    const fresh = JSON.stringify({ n: 6, dev: 'B', base: 0, save: { day: 1 } });
    expect((await fetch(again, { method: 'PUT', headers: bearer(t), body: fresh })).status).toBe(500);
    rmSync(marker);
    const back = await fetch(again, { headers: bearer(t) });
    expect(back.status).toBe(200);
    expect(await back.text()).toBe(body);
  }, 30000);

  it("never lets a token reach another player's save", async () => {
    const t3 = await login('p3', pw.p3!);
    const t4 = await login('p4', pw.p4!);
    await fetch(`${base}api/save`, { method: 'PUT', headers: bearer(t3), body: '{"n":1,"mine":3}' });
    await fetch(`${base}api/save?id=p3`, { method: 'PUT', headers: bearer(t4), body: '{"n":5,"mine":4}' });
    expect(await json(await fetch(`${base}api/save?id=p4`, { headers: bearer(t3) }))).toEqual({ n: 1, mine: 3 });
    expect(await json(await fetch(`${base}api/save`, { headers: bearer(t4) }))).toEqual({ n: 5, mine: 4 });
    expect((await fetch(`${base}api/save`, { headers: bearer('x'.repeat(43)) })).status).toBe(401);
    expect((await fetch(`${base}api/save`)).status).toBe(401);
  });

  it('refuses odd ids, odd paths, odd methods and bad bodies', async () => {
    for (const id of ['../p1', 'p11', 'admin', '__proto__', 'constructor', '']) {
      expect((await post('api/login', { id, password: 'aaaa' })).status).toBe(400);
    }
    expect((await post('api/login', ['p1'])).status).toBe(400);
    expect((await fetch(`${base}api/../api/players`)).status).toBe(200); // the URL itself folds the ..
    expect((await fetch(`${base}api/%2e%2e/data/players.json`)).status).toBe(404);
    expect((await fetch(`${base}..%2fdata/players.json`)).status).toBe(403);
    expect((await fetch(`${base}api/constructor`)).status).toBe(404);
    expect((await fetch(`${base}api/nothing`)).status).toBe(404);
    expect((await fetch(`${base}api/players`, { method: 'DELETE' })).status).toBe(405);
    expect((await fetch(`${base}index.html`, { method: 'POST' })).status).toBe(405);
    const t = await login('p5', pw.p5!);
    const big = JSON.stringify({ n: 1, pad: 'x'.repeat(600 * 1024) });
    const r = await fetch(`${base}api/save`, { method: 'PUT', headers: bearer(t), body: big }).catch(() => null);
    expect(r === null || r.status === 413).toBe(true);
    for (const body of ['[1,2]', 'null', '"x"', '{nope']) {
      expect((await fetch(`${base}api/save`, { method: 'PUT', headers: bearer(t), body })).status).toBe(400);
    }
  });

  it("serves personal.json only with the hero's token", async () => {
    const tp = await login('p6', pw.p6!);
    const th = await login('hero', pw.hero!);
    for (const path of ['personal.json', 'Personal.JSON', '/personal.json', './personal.json', 'x/../personal.json']) {
      for (const headers of [{}, bearer(tp)]) {
        const r = await fetch(base + path, { headers });
        // '//personal.json' is read as another host's root, so it is the index page: never the file
        expect(await r.text()).not.toContain('Testy');
        if (path === 'Personal.JSON') expect([401, 404]).toContain(r.status);
        else if (path !== '/personal.json') expect(r.status).toBe(401);
      }
    }
    const r = await fetch(`${base}personal.json`, { headers: bearer(th) });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.headers.get('etag')).toBeNull();
    expect(((await json(r)).names as Record<string, string>).ellie).toBe('Testy');
    expect((await fetch(base)).status).toBe(200);
  });

  it('lets a browser keep the pictures and scripts, and asks for a changed one again', async () => {
    const picture = 'assets/brand/title-backdrop.webp';
    const first = await fetch(base + picture);
    expect(first.headers.get('cache-control')).toBe('no-cache');
    const tag = first.headers.get('etag')!;
    const again = () => fetch(base + picture, { headers: { 'If-None-Match': tag } });
    const same = await again();
    expect(same.status).toBe(304);
    expect(await same.text()).toBe('');
    writeFileSync(join(dir, 'game', picture), 'changed');
    const changed = await again();
    expect(changed.status).toBe(200);
    expect(await changed.text()).toBe('changed');
    const script = await fetch(`${base}assets/index-AbCd_123.js`);
    expect(script.headers.get('cache-control')).toContain('immutable');
    expect((await fetch(base)).headers.get('cache-control')).toBe('no-store');
    expect((await fetch(`${base}assets/none.js`)).headers.get('cache-control')).toBe('no-store');
  });

  it('makes the files once: a second start changes nothing', async () => {
    const before = ['players.json', 'PASSWORDS.txt'].map((f) => readFileSync(join(data, f), 'utf8'));
    await stop(procs.at(-1)!);
    base = await start(true);
    const after = ['players.json', 'PASSWORDS.txt'].map((f) => readFileSync(join(data, f), 'utf8'));
    expect(after).toEqual(before);
    const list = (await json(await fetch(`${base}api/players`))).players as { id: string }[];
    expect(list).toHaveLength(11);
    expect(list.some((p) => p.id === 'presenter')).toBe(false);
    expect((await post('api/login', { id: 'presenter', password: 'unused' })).status).toBe(400);
    await login('p7', pw.p7!);
  }, 30000);

  it('a token survives a restart', async () => {
    const t = await login('p8', pw.p8!);
    await stop(procs.at(-1)!);
    base = await start(true);
    expect((await fetch(`${base}api/save`, { headers: bearer(t) })).status).toBe(204);
  }, 30000);

  it('shows the name that the owner sets for everyone in place of the one in personal.json', async () => {
    const other = await login('p8', pw.p8!);
    await stop(procs.at(-1)!);
    base = await start(true);
    expect(said).toContain('add "label" to "hero"');
    expect(said).not.toContain('Testy');
    await stop(procs.at(-1)!);
    const file = join(data, 'players.json');
    const players = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string>>;
    players.hero!.label = 'Star player';
    writeFileSync(file, JSON.stringify(players));
    base = await start(true);
    expect(said).not.toContain('"label"');
    const text = await (await fetch(`${base}api/players`)).text();
    expect(JSON.parse(text).players[0]).toEqual({ id: 'hero', label: 'Star player' });
    expect(text).not.toContain('Testy');
    // her own sign-in still brings her own name, and nobody was signed out
    expect((await json(await post('api/login', { id: 'hero', password: pw.hero }))).label).toBe('Testy');
    expect((await fetch(`${base}api/save`, { headers: bearer(other) })).status).toBe(204);
  }, 30000);

  it('makes a new password with the salt and hash that players.json needs', () => {
    const made = spawnSync(NODE, [join(dir, 'server.js'), '--new-password'], { encoding: 'utf8' }).stdout;
    const [, password, salt, hash] =
      /^Password: ([a-z2-9]{4})\n"salt": "([a-f0-9]{32})",\n"hash": "([a-f0-9]{64})"\n$/.exec(made)!;
    expect(scryptSync(password!, salt!, 32).toString('hex')).toBe(hash);
  });

  it('admits a provisioned Presenter with an independent save and guest access', async () => {
    const password = randomBytes(2).toString('hex');
    const salt = randomBytes(16).toString('hex');
    const playersFile = join(data, 'players.json');
    const players = JSON.parse(readFileSync(playersFile, 'utf8')) as Record<string, unknown>;
    expect(Object.hasOwn(players, 'presenter')).toBe(false);
    const passwords = readFileSync(join(data, 'PASSWORDS.txt'), 'utf8');
    players.presenter = { salt, hash: scryptSync(password, salt, 32).toString('hex') };
    writeFileSync(playersFile, `${JSON.stringify(players, null, 2)}\n`);

    await stop(procs.at(-1)!);
    base = await start(true);

    expect(readFileSync(join(data, 'PASSWORDS.txt'), 'utf8')).toBe(passwords);
    const list = (await json(await fetch(`${base}api/players`))).players as { id: string; label: string }[];
    expect(list).toHaveLength(12);
    expect(list.at(-1)).toEqual({ id: 'presenter', label: 'Presenter' });

    const auth = await post('api/login', { id: 'presenter', password });
    expect(auth.status).toBe(200);
    const authBody = await json(auth);
    expect(authBody).toMatchObject({ id: 'presenter', label: 'Presenter' });
    const guest = authBody.token as string;

    const guestSave = `${base}api/save`;
    const guestHeaders = bearer(guest);
    expect((await fetch(guestSave, { headers: guestHeaders })).status).toBe(204);
    const p10 = await login('p10', pw.p10!);
    const p10Before = await fetch(guestSave, { headers: bearer(p10) });
    expect([200, 204]).toContain(p10Before.status);
    const p10Save = await p10Before.text();
    expect(
      (
        await fetch(guestSave, {
          method: 'PUT',
          headers: { ...guestHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ n: 1, dev: 'presenter', base: 0, save: { from: 'presenter' } }),
        })
      ).status,
    ).toBe(200);
    expect(await json(await fetch(guestSave, { headers: guestHeaders }))).toMatchObject({
      n: 1,
      save: { from: 'presenter' },
    });
    const p10After = await fetch(guestSave, { headers: bearer(p10) });
    expect(p10After.status).toBe(p10Before.status);
    expect(await p10After.text()).toBe(p10Save);
    const query = await fetch(`${base}api/save?id=p10`, { headers: guestHeaders });
    expect(query.status).toBe(200);
    expect(await json(query)).toMatchObject({ n: 1, save: { from: 'presenter' } });
    expect((await fetch(`${base}personal.json`, { headers: guestHeaders })).status).toBe(401);
  }, 30000);
});

describe('the open guest', () => {
  const save = () => `${base}api/save`;
  const put = (token: string, body: unknown) =>
    fetch(save(), { method: 'PUT', headers: bearer(token), body: JSON.stringify(body) });
  const guestFiles = () => readdirSync(join(data, 'saves')).filter((f) => f.startsWith('guest.'));

  it('is not there until the owner says so', async () => {
    const list = (await json(await fetch(`${base}api/players`))).players as { id: string }[];
    expect(list.some((p) => p.id === 'guest')).toBe(false);
    expect((await post('api/login', { id: 'guest', password: '' })).status).toBe(400);
  });

  it('signs in without a password, only until the next clearing, and reads the public words', async () => {
    const playersFile = join(data, 'players.json');
    const players = JSON.parse(readFileSync(playersFile, 'utf8')) as Record<string, unknown>;
    writeFileSync(playersFile, JSON.stringify({ ...players, guest: { open: true } }));
    await stop(procs.at(-1)!);
    base = await start(true);
    const list = (await json(await fetch(`${base}api/players`))).players as Record<string, unknown>[];
    expect(list.at(-1)).toEqual({ id: 'guest', label: 'Guest', open: true });
    expect(list.filter((p) => 'open' in p)).toHaveLength(1);

    const token = await login('guest', '');
    const { exp } = Object.values(
      JSON.parse(readFileSync(join(data, 'sessions.json'), 'utf8')) as Record<string, { id: string; exp: number }>,
    ).find((s) => s.id === 'guest')!;
    expect(new Date(exp).toISOString()).toMatch(/T04:00:00\.000Z$/);
    expect(exp - Date.now()).toBeGreaterThan(0);
    expect(exp - Date.now()).toBeLessThanOrEqual(24 * 3600 * 1000);
    expect((await fetch(`${base}personal.json`, { headers: bearer(token) })).status).toBe(200);
    expect((await fetch(`${base}personal.json`)).status).toBe(401);
    // the others still need theirs
    expect((await post('api/login', { id: 'p1', password: '' })).status).toBe(401);
    expect((await post('api/login', { id: 'hero', password: '' })).status).toBe(401);
  }, 30000);

  it('loses its saves at the daily clearing, and nobody else does', async () => {
    const hero = await login('hero', pw.hero!);
    const had = await fetch(save(), { headers: bearer(hero) });
    const base0 = had.status === 200 ? ((await json(had)).n as number) : 0;
    expect((await put(hero, { n: base0 + 1, dev: 'h', base: base0, save: { v: 3, day: 9 } })).status).toBe(200);
    const heroNow = await (await fetch(save(), { headers: bearer(hero) })).text();
    expect(heroNow).toContain('"day":9');
    const guest = await login('guest', '');
    expect((await fetch(save(), { headers: bearer(guest) })).status).toBe(204);
    expect((await put(guest, { n: 1, dev: 'g', base: 0, save: { v: 3, day: 1 } })).status).toBe(200);
    // one save a second at most, whoever sends it
    expect((await put(guest, { n: 2, dev: 'g', base: 1, save: { v: 3, day: 2 } })).status).toBe(429);
    await new Promise((ok) => setTimeout(ok, 1100));
    expect((await put(guest, { n: 2, dev: 'g', base: 1, save: { v: 3, day: 2 } })).status).toBe(200);
    expect(guestFiles().length).toBeGreaterThan(1);
    // another login on the same day finds the game
    expect(await json(await fetch(save(), { headers: bearer(await login('guest', '')) }))).toMatchObject({ n: 2 });

    // every save, whoever's, was written two days ago
    const old = new Date(Date.now() - 2 * 24 * 3600 * 1000);
    const others = readdirSync(join(data, 'saves')).filter((f) => !f.startsWith('guest.'));
    for (const f of readdirSync(join(data, 'saves'))) utimesSync(join(data, 'saves', f), old, old);
    expect((await fetch(save(), { headers: bearer(await login('guest', '')) })).status).toBe(204);
    expect(guestFiles()).toEqual([]);
    expect(readdirSync(join(data, 'saves')).sort()).toEqual(others.sort());
    expect(await (await fetch(save(), { headers: bearer(hero) })).text()).toBe(heroNow);
  }, 30000);

  it('refuses what is no save, lets a browser clear one it cannot open, and clears a date in the future', async () => {
    const guest = await login('guest', '');
    for (const body of [{ n: 1 }, { n: 1, save: {} }, { n: Number.MAX_SAFE_INTEGER, save: { v: 3 } }])
      expect((await put(guest, body)).status).toBe(400);
    await new Promise((ok) => setTimeout(ok, 1100));
    expect((await put(guest, { n: 1, dev: 'g', base: 0, save: { v: 3 } })).status).toBe(200);
    const remove = (token: string) => fetch(save(), { method: 'DELETE', headers: bearer(token) });
    const hero = await login('hero', pw.hero!);
    expect((await remove(hero)).status).toBe(405);
    expect((await fetch(save(), { headers: bearer(hero) })).status).toBe(200);
    expect((await remove(guest)).status).toBe(204);
    expect((await fetch(save(), { headers: bearer(guest) })).status).toBe(204);

    writeFileSync(join(data, 'saves', 'guest.json'), '{}');
    const later = new Date(Date.now() + 30 * 24 * 3600 * 1000);
    utimesSync(join(data, 'saves', 'guest.json'), later, later);
    await login('guest', '');
    expect(guestFiles()).not.toContain('guest.json');
  }, 30000);

  it('counts one home once, however many IPv6 addresses it has', async () => {
    const codes = [];
    for (let i = 0; i < 31; i++)
      codes.push((await post('api/login', { id: 'guest', password: '' }, `2001:db8:1:2::${i.toString(16)}`)).status);
    expect(codes.filter((c) => c === 200)).toHaveLength(30);
    expect(codes[30]).toBe(429);
  }, 30000);

  it('takes 30 logins an hour from one address, and keeps at most 200 of them', async () => {
    const from = '10.77.0.1';
    const codes = [];
    for (let i = 0; i < 31; i++) codes.push((await post('api/login', { id: 'guest', password: '' }, from)).status);
    expect(codes.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(codes[30]).toBe(429);
    for (let i = 0; i < 190; i++) await post('api/login', { id: 'guest', password: '' }, `10.78.0.${i}`);
    const kept = Object.values(
      JSON.parse(readFileSync(join(data, 'sessions.json'), 'utf8')) as Record<string, { id: string }>,
    );
    expect(kept.filter((s) => s.id === 'guest')).toHaveLength(200);
    expect(kept.some((s) => s.id === 'hero')).toBe(true);
  }, 60000);
});

describe('no flag', () => {
  it('says "no players" to the one question, has no other api/, and serves personal.json as before', async () => {
    await Promise.all(procs.filter((p) => p.exitCode === null).map(stop));
    const home = await start(false);
    // the home copy answers the game's one question with an empty list (no 404 in the console), nothing else
    const r = await fetch(`${home}api/players`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ players: [] });
    expect((await fetch(`${home}api/save`)).status).toBe(404);
    expect((await fetch(`${home}api/login`, { method: 'POST', body: '{}' })).status).toBe(405);
    expect((await fetch(`${home}personal.json`)).status).toBe(200);
    await stop(procs.at(-1)!);
  }, 30000);
});
