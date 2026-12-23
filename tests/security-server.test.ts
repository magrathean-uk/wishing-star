// Sign-in, sessions and connections of the players server (tools/release/server.js), started for real on a spare port
// with a temporary data folder. A small file read by the server moves its clock, so no test waits for minutes.
import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect, createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const REL = resolve(import.meta.dirname, '../tools/release');
// The live server may run an older Node than these tests: name its program in WS_TEST_NODE to test with that one.
const NODE = process.env.WS_TEST_NODE || process.execPath;
const MINUTE = 60000;
const dir = mkdtempSync(join(tmpdir(), 'ws-security-'));
const clock = join(dir, 'clock.txt');
const blocked = join(dir, 'blocked');
const procs: ChildProcess[] = [];

interface Server {
  port: number;
  data: string;
  pw: Record<string, string>;
  proc: ChildProcess;
}

function freePort(): Promise<number> {
  return new Promise((done) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => done(p));
    });
  });
}
async function start(folder: string): Promise<Server> {
  const port = await freePort();
  const data = join(dir, folder);
  const proc = spawn(NODE, ['--require', join(dir, 'clock.cjs'), join(dir, 'server.js'), '--players'], {
    env: { ...process.env, WS_PORT: String(port), WS_DATA: data, WS_TRUST_PROXY: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  procs.push(proc);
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
  const pw: Record<string, string> = {};
  for (const line of readFileSync(join(data, 'PASSWORDS.txt'), 'utf8').trim().split('\n')) {
    const [who, p] = line.split(': ');
    pw[who === 'Top of the list' ? 'hero' : `p${who!.replace('Player ', '')}`] = p!;
  }
  return { port, data, pw, proc };
}
function stop(p: ChildProcess): Promise<void> {
  return new Promise((ok) => {
    p.once('exit', () => ok());
    p.kill('SIGTERM');
  });
}

interface Answer {
  status: number;
  token: string;
  device: string;
  locked: number;
}
async function login(s: Server, id: string, password: string, from: string, device?: string): Promise<Answer> {
  const r = await fetch(`http://127.0.0.1:${s.port}/api/login`, {
    method: 'POST',
    body: JSON.stringify({ id, password, device }),
    headers: { 'X-Forwarded-For': from },
  });
  return { ...((await r.json()) as Omit<Answer, 'status'>), status: r.status };
}
const saveStatus = async (s: Server, token: string) =>
  (await fetch(`http://127.0.0.1:${s.port}/api/save`, { headers: { Authorization: `Bearer ${token}` } })).status;

let ahead = 0;
function later(ms: number): void {
  ahead += ms;
  writeFileSync(clock, String(ahead));
}

beforeAll(() => {
  for (const f of ['server.js', 'room.js']) copyFileSync(join(REL, f), join(dir, f));
  writeFileSync(join(dir, 'players-seed.json'), JSON.stringify({ heroPassword: '7777' }));
  mkdirSync(join(dir, 'game'));
  writeFileSync(join(dir, 'game', 'index.html'), '<!doctype html><title>t</title>');
  writeFileSync(clock, '0');
  writeFileSync(
    join(dir, 'clock.cjs'),
    `const fs = require('node:fs');
    const now = Date.now;
    Date.now = () => now() + Number(fs.readFileSync(${JSON.stringify(clock)}, 'utf8'));
    // While the marker is there, sessions.json cannot be written. What waits a minute waits a moment.
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (String(to).endsWith('sessions.json') && fs.existsSync(${JSON.stringify(blocked)})) throw new Error('blocked');
      rename(from, to);
    };
    const timer = globalThis.setTimeout;
    globalThis.setTimeout = (run, ms, ...rest) => timer(run, ms === 60000 ? 100 : ms, ...rest);`,
  );
});
afterAll(async () => {
  await Promise.all(procs.filter((p) => p.exitCode === null && p.signalCode === null).map(stop));
  rmSync(dir, { recursive: true, force: true });
});

describe('a new password', () => {
  it("ends that player's sessions and known devices, nobody else's; the update signs nobody out", async () => {
    let s = await start('password');
    const one = await login(s, 'p1', s.pw.p1!, '10.0.0.1');
    const two = await login(s, 'p2', s.pw.p2!, '10.0.0.2');
    expect([one.status, two.status]).toEqual([200, 200]);
    await stop(s.proc);

    // the files as the version before wrote them: no mark of the password
    type Login = { f?: string };
    const file = (name: string) => join(s.data, name);
    const read = (name: string) => JSON.parse(readFileSync(file(name), 'utf8'));
    const sessions = read('sessions.json') as Record<string, Login>;
    for (const r of Object.values(sessions)) delete r.f;
    writeFileSync(file('sessions.json'), JSON.stringify(sessions));
    const devices = read('devices.json') as Record<string, Login[]>;
    for (const r of Object.values(devices).flat()) delete r.f;
    writeFileSync(file('devices.json'), JSON.stringify(devices));
    s = await start('password');
    // Player 1 does not come back before the password changes: the old record must not outlive it all the same
    expect(await saveStatus(s, two.token)).toBe(204);
    await stop(s.proc);

    const players = read('players.json') as Record<string, { salt: string; hash: string }>;
    const before = Object.values(players).map((p) => p.hash);
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync('new2', salt, 32).toString('hex');
    players.p1 = { salt, hash };
    writeFileSync(file('players.json'), JSON.stringify(players));
    s = await start('password');

    expect(await saveStatus(s, one.token)).toBe(401);
    expect(await saveStatus(s, two.token)).toBe(204);
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/api/room`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', token: one.token, hero: 'bluey' }));
    expect(await new Promise<number>((ok) => (ws.onclose = (e) => ok(e.code)))).toBe(4003);

    // the old device key is not known any more, so the login gets a new one
    const again = await login(s, 'p1', 'new2', '10.0.0.1', one.device);
    expect(again.status).toBe(200);
    expect(again.device).not.toBe(one.device);
    expect((await login(s, 'p2', s.pw.p2!, '10.0.0.2', two.device)).device).toBe(two.device);
    const kept = readFileSync(file('sessions.json'), 'utf8') + readFileSync(file('devices.json'), 'utf8');
    for (const h of [...before, hash]) expect(kept).not.toContain(h);
  }, 60000);

  it('is marked in the sign-in files as soon as they can be written, not only at the next start', async () => {
    let s = await start('blocked-files');
    expect((await login(s, 'p1', s.pw.p1!, '10.0.1.1')).status).toBe(200);
    await stop(s.proc);
    const file = join(s.data, 'sessions.json');
    const read = () => Object.values(JSON.parse(readFileSync(file, 'utf8')) as Record<string, { f?: string }>);
    const old = JSON.parse(readFileSync(file, 'utf8')) as Record<string, { f?: string }>;
    for (const r of Object.values(old)) delete r.f;
    writeFileSync(file, JSON.stringify(old));
    writeFileSync(blocked, '');
    s = await start('blocked-files');
    expect(read()[0]!.f).toBeUndefined();
    rmSync(blocked);
    await vi.waitFor(() => expect(read()[0]!.f).toMatch(/^[a-f0-9]{16}$/), { timeout: 5000 });
  }, 60000);
});

describe('wrong passwords', () => {
  it('are forgotten after a while, but spreading them out does not make the next lock short again', async () => {
    const s = await start('stray');
    const wrong = (id: string) => login(s, id, 'zzzz', '10.1.0.1');
    for (const id of ['p3', 'p4', 'p5', 'p6']) expect((await wrong(id)).status).toBe(401);
    later(16 * MINUTE);
    for (const id of ['p7', 'p3', 'p4', 'p5']) expect((await wrong(id)).status).toBe(401);
    const fifth = await wrong('p6');
    expect(fifth.status).toBe(429);
    expect(fifth.locked).toBeLessThanOrEqual(60);
    for (let i = 0; i < 4; i++) {
      later(20 * MINUTE);
      expect((await wrong('p8')).status).toBe(401);
    }
    for (const id of ['p9', 'p10', 'hero']) expect((await wrong(id)).status).toBe(401);
    const second = await wrong('p7');
    expect(second.status).toBe(429);
    expect(second.locked).toBeGreaterThan(60);
  }, 60000);

  it('of others behind one address do not hold a known device, which has a limit of its own', async () => {
    const s = await start('device');
    const from = '10.2.0.1';
    const one = await login(s, 'p1', s.pw.p1!, from);
    const two = await login(s, 'p2', s.pw.p2!, from);
    for (const id of ['p3', 'p4', 'p5', 'p6']) expect((await login(s, id, 'zzzz', from)).status).toBe(401);
    expect((await login(s, 'p7', 'zzzz', from)).status).toBe(429);
    // an unknown device waits, even with the right password
    expect((await login(s, 'p1', s.pw.p1!, from)).status).toBe(429);
    expect((await login(s, 'p1', s.pw.p1!, from, one.device)).status).toBe(200);
    for (let i = 0; i < 5; i++) {
      expect((await login(s, 'p1', 'zzzz', from, one.device)).status).toBe(i < 4 ? 401 : 429);
      later(3000); // the wait after a wrong try
    }
    expect((await login(s, 'p1', s.pw.p1!, from, one.device)).status).toBe(429);
    expect((await login(s, 'p2', s.pw.p2!, from, two.device)).status).toBe(200);
  }, 60000);
});

describe('connections to the meadow', () => {
  let s: Server;
  beforeAll(async () => {
    s = await start('meadow');
  }, 30000);

  it('a refused upgrade whose connection is reset does not stop the server', async () => {
    const refusedThenReset = (path: string) =>
      new Promise<string>((ok) => {
        let got = '';
        const c = connect({ port: s.port, host: '127.0.0.1', allowHalfOpen: true });
        c.on('connect', () =>
          c.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n`),
        );
        c.on('data', (d: Buffer) => {
          got += String(d);
          c.resetAndDestroy();
        });
        c.on('error', () => undefined);
        c.on('close', () => ok(got));
      });
    for (let i = 0; i < 10; i++) {
      expect(await refusedThenReset('/api/nothing')).toContain(' 404 ');
      expect(await refusedThenReset('/api/room')).toContain(' 400 ');
    }
    expect((await fetch(`http://127.0.0.1:${s.port}/api/players`)).status).toBe(200);
    expect(s.proc.exitCode).toBeNull();
  }, 20000);

  it('a refused upgrade is closed after a moment, also when the other end stays', async () => {
    const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    const c = connect({ port: s.port, host: '127.0.0.1', allowHalfOpen: true });
    c.on('error', () => undefined);
    const closed = new Promise<string>((ok) => c.on('close', () => ok('closed')));
    c.write('GET /api/nothing HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    c.resume();
    await new Promise<void>((ok) => c.once('end', () => ok()));
    await pause(1500);
    // the first write meets a closed connection, and the second one finds that out
    c.write('x');
    await pause(200);
    c.write('x');
    expect(await Promise.race([closed, pause(3000)])).toBe('closed');
    c.destroy();
  }, 20000);

  it('one address can hold 15 waiting places, and another address still gets in', async () => {
    const sockets: Socket[] = [];
    const upgrade = (from: string) =>
      new Promise<string>((ok, fail) => {
        const c = connect(s.port, '127.0.0.1');
        sockets.push(c);
        c.on('error', fail);
        c.on('connect', () =>
          c.write(
            // the first address is the client's own word; the last is the one the proxy saw
            `GET /api/room HTTP/1.1\r\nHost: x\r\nX-Forwarded-For: 10.3.9.${sockets.length}, ${from}\r\n` +
              'Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\n' +
              `Sec-WebSocket-Key: ${Buffer.from('the sample nonce').toString('base64')}\r\n\r\n`,
          ),
        );
        c.once('data', (d: Buffer) => ok(String(d).split(' ')[1]!));
      });
    try {
      for (let i = 0; i < 15; i++) expect(await upgrade('10.3.0.1')).toBe('101');
      expect(await upgrade('10.3.0.1')).toBe('400');
      expect(await upgrade('10.3.0.2')).toBe('101');
    } finally {
      for (const c of sockets) c.destroy();
    }
  }, 20000);
});
