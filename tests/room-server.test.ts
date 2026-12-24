// Package 66 (D71): the shared place's WebSocket (tools/release/room.js), started for real with a temporary data folder
// and spoken to with Node's own WebSocket. Raw frames go over a plain TCP socket where a browser could not send them.
import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { objects } from '../src/data/objects.ts';

const REL = resolve(import.meta.dirname, '../tools/release');
const dir = mkdtempSync(join(tmpdir(), 'ws-room-'));
const data = join(dir, 'data');
const procs: ChildProcess[] = [];
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

interface Numbers {
  AREA: { x0: number; y0: number; x1: number; y1: number };
  START: { x: number; y: number };
  STAND: { x: number; y: number };
  LAWN: { x0: number; y0: number; x1: number; y1: number };
  RACE_START: { x0: number; y0: number; x1: number; y1: number };
  RACE_FINISH_X: number;
  SEAT_OBJECTS: Record<string, { type: string; x: number; y: number; w: number; h: number }>;
  G: number;
  UP: number;
  refusal(raw: string, clean: string): string;
}
// the repo's package.json says ES modules, so the room (CommonJS, like the program it is packed into) is read from
// the temporary folder, where it also runs beside its server
copyFileSync(join(REL, 'room.js'), join(dir, 'room.js'));
const room = createRequire(join(dir, 'x.js'))('./room.js')._ as Numbers;

function freePort(): Promise<number> {
  return new Promise((done) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => done(p));
    });
  });
}
async function start(players: boolean, env: Record<string, string> = {}): Promise<number> {
  const port = await freePort();
  const p = spawn(
    process.env.WS_TEST_NODE || process.execPath,
    [join(dir, 'server.js'), ...(players ? ['--players'] : [])],
    {
      env: { ...process.env, WS_PORT: String(port), WS_DATA: data, WS_TRUST_PROXY: '1', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  procs.push(p);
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
    p.stdout!.on('data', on);
    p.stderr!.on('data', on);
  });
  return port;
}

let port = 0;
const pw: Record<string, string> = {};
const tokens: Record<string, string> = {};
let addr = 0;
async function login(id: string): Promise<string> {
  const r = await fetch(`http://127.0.0.1:${port}/api/login`, {
    method: 'POST',
    body: JSON.stringify({ id, password: pw[id] }),
    headers: { 'X-Forwarded-For': `10.9.0.${++addr}` },
  });
  expect(r.status).toBe(200);
  return ((await r.json()) as { token: string }).token;
}

type Msg = Record<string, unknown> & { t: string };
/** A player's socket: every message kept, waits for one that matches, and the close code. */
class Client {
  ws: WebSocket;
  msgs: Msg[] = [];
  code = -1;
  /** where the server has this player (from the welcome and every fix) */
  pos = { x: 0, y: 0 };
  closed: Promise<number>;
  private wake: (() => void)[] = [];
  constructor(p = port) {
    this.ws = new WebSocket(`ws://127.0.0.1:${p}/api/room`);
    this.ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as Msg;
      this.msgs.push(m);
      if (m.t === 'welcome' || m.t === 'fix') this.pos = { x: m.x as number, y: m.y as number };
      for (const w of this.wake.splice(0)) w();
    };
    this.closed = new Promise((ok) => {
      this.ws.onclose = (e) => {
        this.code = e.code;
        for (const w of this.wake.splice(0)) w();
        ok(e.code);
      };
    });
  }
  open(): Promise<void> {
    return new Promise((ok, fail) => {
      if (this.ws.readyState === WebSocket.OPEN) return ok();
      this.ws.onopen = () => ok();
      this.ws.onerror = () => fail(new Error('no socket'));
    });
  }
  send(m: unknown): void {
    this.ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  }
  /** The first message (from `from` on) that passes `f`, or null after `ms`. */
  async wait(f: (m: Msg) => boolean, ms = 3000, from = 0): Promise<Msg | null> {
    const end = Date.now() + ms;
    for (;;) {
      const hit = this.msgs.slice(from).find(f);
      if (hit) return hit;
      if (Date.now() >= end || this.code >= 0) return null;
      await new Promise<void>((ok) => {
        this.wake.push(ok);
        setTimeout(ok, Math.max(1, end - Date.now()));
      });
    }
  }
  close(): void {
    this.ws.close();
  }
}
/** A player in the room, welcomed. */
async function enter(id: string, hero = 'bluey'): Promise<Client> {
  const c = new Client();
  await c.open();
  c.send({ t: 'hi', token: tokens[id], hero });
  expect(await c.wait((m) => m.t === 'welcome')).not.toBeNull();
  return c;
}
const open: Client[] = [];
async function player(id: string, hero?: string): Promise<Client> {
  const c = await enter(id, hero);
  open.push(c);
  return c;
}
function leaveAll(): void {
  for (const c of open.splice(0)) c.close();
}
const today = () => new Date().toISOString().slice(0, 10);
const logText = () => {
  try {
    return readFileSync(join(data, `chat-${today()}.log`), 'utf8');
  } catch {
    return '';
  }
};
/** Walk to a place in steps a walker could make (the server allows 6 tiles a second; this is 5.5). */
async function walk(c: Client, x: number, y: number): Promise<void> {
  const from = { ...c.pos };
  const n = Math.ceil(Math.hypot(x - from.x, y - from.y) / 0.6);
  for (let i = 1; i <= n; i++) {
    c.send({ t: 'mv', x: from.x + ((x - from.x) * i) / n, y: from.y + ((y - from.y) * i) / n, d: 'down', c: 'walk' });
    await sleep(110);
  }
  c.pos = { x, y };
}

beforeAll(async () => {
  copyFileSync(join(REL, 'server.js'), join(dir, 'server.js'));
  copyFileSync(join(REL, 'room.js'), join(dir, 'room.js'));
  writeFileSync(join(dir, 'players-seed.json'), JSON.stringify({ heroPassword: '7777' }));
  mkdirSync(join(dir, 'game'));
  writeFileSync(join(dir, 'game', 'index.html'), '<!doctype html><title>t</title>');
  writeFileSync(join(dir, 'game', 'personal.json'), JSON.stringify({ names: { ellie: 'Testy' }, letter: 'secret' }));
  port = await start(true);
  for (const line of readFileSync(join(data, 'PASSWORDS.txt'), 'utf8').trim().split('\n')) {
    const [who, p] = line.split(': ');
    pw[who === 'Top of the list' ? 'hero' : `p${who!.replace('Player ', '')}`] = p!;
  }
  const password = randomBytes(2).toString('hex');
  const salt = randomBytes(16).toString('hex');
  const playersFile = join(data, 'players.json');
  const players = JSON.parse(readFileSync(playersFile, 'utf8')) as Record<string, unknown>;
  players.presenter = { salt, hash: scryptSync(password, salt, 32).toString('hex') };
  players.guest = { open: true };
  writeFileSync(playersFile, `${JSON.stringify(players, null, 2)}\n`);
  pw.presenter = password;
  pw.guest = '';
  await new Promise<void>((ok) => {
    const first = procs.at(-1)!;
    first.once('exit', () => ok());
    first.kill('SIGTERM');
  });
  port = await start(true);
  for (const id of ['hero', ...Array.from({ length: 10 }, (_, i) => `p${i + 1}`), 'presenter', 'guest'])
    tokens[id] = await login(id);
}, 30000);
afterAll(async () => {
  leaveAll();
  await Promise.all(
    procs
      .filter((p) => p.exitCode === null)
      .map(
        (p) =>
          new Promise<void>((ok) => {
            p.once('exit', () => ok());
            p.kill('SIGTERM');
          }),
      ),
  );
  rmSync(dir, { recursive: true, force: true });
});

describe('the shared place: the open guest', () => {
  it('plays with the main player, and typed lines pass between them only when the owner allows it', async () => {
    const her = await player('hero', 'ellie');
    const guest = await player('guest', 'ellie');
    const mate = await player('p1');
    // the red-haired hero stays the main player's own
    expect(await her.wait((m) => m.t === 'join' && m.id === 'guest')).toMatchObject({ label: 'Guest', hero: 'koala' });
    expect(guest.msgs[0]).toMatchObject({ t: 'welcome', chat: false });
    expect(her.msgs[0]).toMatchObject({ t: 'welcome', chat: true });
    guest.send({ t: 'mv', x: guest.pos.x + 0.5, y: guest.pos.y, d: 'right', c: 'walk' });
    expect(await her.wait((m) => JSON.stringify(m).includes('"guest"') && m.t !== 'join')).not.toBeNull();

    guest.send({ t: 'say', text: 'hello there', n: 1 });
    expect(await guest.wait((m) => m.t === 'chat')).toMatchObject({ on: false, n: 1 });
    her.send({ t: 'say', text: 'my own words', n: 1 });
    expect(await mate.wait((m) => m.t === 'say')).toMatchObject({ id: 'hero', text: 'my own words' });
    guest.send({ t: 'ph', n: 2 });
    expect(await her.wait((m) => m.t === 'ph')).toMatchObject({ id: 'guest', n: 2 });
    expect(guest.msgs.some((m) => m.t === 'say')).toBe(false);
    expect(her.msgs.some((m) => m.t === 'say' && m.id === 'guest')).toBe(false);

    writeFileSync(join(data, 'room.json'), JSON.stringify({ guestChat: true }));
    expect(await guest.wait((m) => m.t === 'chat' && m.on === true, 6000)).not.toBeNull();
    await sleep(2100); // one chat message every two seconds
    guest.send({ t: 'say', text: 'now it works', n: 2 });
    expect(await her.wait((m) => m.t === 'say' && m.id === 'guest')).toMatchObject({ text: 'now it works' });
    rmSync(join(data, 'room.json'));
    expect(await guest.wait((m) => m.t === 'chat' && m.on === false && m.n === undefined, 9000)).not.toBeNull();
    expect(her.msgs.some((m) => m.t === 'chat')).toBe(false);
    leaveAll();
    await sleep(300);
  }, 30000);
});

describe('the shared place: the wire', () => {
  it('closes a socket that never says who it is (5 s), and one with a wrong token', async () => {
    const quiet = new Client();
    await quiet.open();
    const wrong = new Client();
    await wrong.open();
    wrong.send({ t: 'hi', token: 'x'.repeat(43), hero: 'bluey' });
    expect(await wrong.closed).toBe(4003);
    expect(wrong.msgs).toEqual([]);
    const t0 = Date.now();
    expect(await quiet.closed).toBe(4001);
    expect(Date.now() - t0).toBeGreaterThan(3500);
    expect(quiet.msgs).toEqual([]);
  }, 10000);

  it('closes a socket for a message over 512 bytes, and for one that is not JSON', async () => {
    const big = await enter('p1');
    big.send({ t: 'say', text: 'a'.repeat(600) });
    expect(await big.closed).toBe(1009);
    const broken = await enter('p1');
    broken.send('{not json');
    expect(await broken.closed).toBe(1007);
  });

  it('closes a socket that floods, but takes the backlog of a stalled line', async () => {
    const walker = await enter('p3');
    await sleep(1100);
    for (let i = 0; i < 20; i++) walker.send({ t: 'mv', x: walker.pos.x, y: walker.pos.y, d: 'down', c: 'walk' });
    await sleep(300);
    expect(walker.code).toBe(-1);
    walker.close();
    const c = await enter('p2');
    for (let i = 0; i < 100; i++) c.send({ t: 'nothing' });
    expect(await c.closed).toBe(1008);
  });

  it('refuses frames a browser never sends: unmasked, fragmented, binary', async () => {
    const raw = (bytes: Buffer) =>
      new Promise<string>((ok) => {
        const s = connect(port, '127.0.0.1');
        let got = Buffer.alloc(0);
        s.on('connect', () =>
          s.write(
            'GET /api/room HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
              // the handshake nonce of RFC 6455's own example, built here so no key-shaped text sits in the file
              `Sec-WebSocket-Key: ${Buffer.from('the sample nonce').toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
          ),
        );
        s.on('data', (d: Buffer) => {
          got = Buffer.concat([got, d]);
          const text = got.toString('latin1');
          if (text.includes('\r\n\r\n') && !s.writableEnded && !(s as { sent?: boolean }).sent) {
            (s as { sent?: boolean }).sent = true;
            s.write(bytes);
          }
        });
        s.on('close', () => ok(got.toString('latin1')));
      });
    const masked = (op: number, fin: boolean, body: string) => {
      const b = Buffer.from(body);
      return Buffer.concat([Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | b.length, 0, 0, 0, 0]), b]);
    };
    const accept = 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=';
    const unmasked = await raw(Buffer.from([0x81, 2, 0x7b, 0x7d]));
    expect(unmasked).toContain(accept);
    expect(unmasked).toContain('not masked');
    expect(await raw(masked(0x1, false, '{"t"'))).toContain('no fragments');
    expect(await raw(masked(0x2, true, 'ab'))).toContain('text only');
  });

  it('a second socket for one player closes the first', async () => {
    const first = await enter('p3');
    const second = await player('p3');
    expect(await first.closed).toBe(4000);
    expect(second.code).toBe(-1);
    leaveAll();
  });

  it('an earlier socket sending a late hello leaves the newer socket in the room', async () => {
    const earlier = new Client();
    await earlier.open();
    const current = await player('p3');
    try {
      earlier.send({ t: 'hi', token: tokens.p3, hero: 'bluey' });
      const closed = await Promise.race([
        earlier.closed.then((code) => ({ socket: 'earlier', code })),
        current.closed.then((code) => ({ socket: 'current', code })),
      ]);
      expect(closed).toEqual({ socket: 'earlier', code: 4000 });
      expect(current.code).toBe(-1);
    } finally {
      earlier.close();
      leaveAll();
    }
  });
});

describe('the shared place: seeing each other', () => {
  it('two players see each other arrive, move and leave; labels only, no personal words', async () => {
    const a = await player('hero', 'ellie');
    const b = await player('p1', 'ellie');
    const joined = await a.wait((m) => m.t === 'join' && m.id === 'p1');
    // Player 1 to 10 cannot be the red-haired hero (D71)
    expect(joined).toMatchObject({ label: 'Player 1', hero: 'koala' });
    const welcome = b.msgs.find((m) => m.t === 'welcome') as unknown as {
      players: { id: string; label: string; hero: string }[];
    };
    expect(welcome.players).toEqual([expect.objectContaining({ id: 'hero', label: 'Testy', hero: 'ellie' })]);
    for (const c of [a, b]) expect(JSON.stringify(c.msgs)).not.toContain('secret');
    await sleep(300);
    a.send({ t: 'mv', x: a.pos.x + 1, y: a.pos.y + 0.5, d: 'right', c: 'walk' });
    const seen = await b.wait(
      (m) => m.t === 'pos' && (m.p as unknown[][]).some((q) => q[0] === 'hero' && q[3] === 'right'),
    );
    const row = (seen!.p as [string, number, number, string, string][]).find((q) => q[0] === 'hero')!;
    expect(row[1]).toBeCloseTo(a.pos.x + 1, 1);
    expect(row[4]).toBe('walk');
    a.send({ t: 'emo' });
    expect(await b.wait((m) => m.t === 'emo' && m.id === 'hero')).not.toBeNull();
    a.send({ t: 'fun', m: 'swing', o: 3, ax: 4.04, ay: 6.62, bx: 0, by: 0, d: 'down' });
    expect(await b.wait((m) => m.t === 'fun' && m.id === 'hero' && m.m === 'swing')).not.toBeNull();
    const at = b.msgs.length;
    a.close();
    expect(await b.wait((m) => m.t === 'leave' && m.id === 'hero', 3000, at)).not.toBeNull();
    leaveAll();
  });

  it('keeps a place in the area and to a walking speed', async () => {
    const a = await player('p2');
    await sleep(200);
    a.send({ t: 'mv', x: -50, y: room.START.y, d: 'left', c: 'walk' });
    const fix = await a.wait((m) => m.t === 'fix');
    // far outside: moved only as far as a walker could, and never past the edge
    expect(fix!.x as number).toBeGreaterThanOrEqual(room.AREA.x0);
    const x0 = (a.msgs.find((m) => m.t === 'welcome') as Msg).x as number;
    expect(x0 - (fix!.x as number)).toBeCloseTo(2.5, 1);
    // asking for the far side 10 times at once moves no further than once
    for (let i = 0; i < 10; i++) a.send({ t: 'mv', x: -50, y: room.START.y, d: 'left', c: 'walk' });
    await sleep(300);
    const last = a.msgs.filter((m) => m.t === 'fix').at(-1)!;
    expect(x0 - (last.x as number)).toBeLessThan(2.5 + 6 * 0.6);
    // held on: it gets to the edge and stops there
    const at = a.msgs.length;
    for (let i = 0; i < 12; i++) {
      a.send({ t: 'mv', x: -50, y: room.START.y, d: 'left', c: 'walk' });
      await sleep(300);
    }
    const fixes = (await a.wait((m) => m.t === 'fix' && m.x === room.AREA.x0, 3000, at)) as Msg;
    expect(fixes.x).toBe(room.AREA.x0);
    a.send({ t: 'mv', x: Number.NaN, y: 'a', d: 'sideways', c: '<b>' });
    a.send({ t: 'mv', x: 1e308, y: -1e308 });
    expect(a.code).toBe(-1);
    leaveAll();
  }, 10000);
});

describe('the shared place: shared seats', () => {
  it('allocates distinct seats, keeps a shared phase and releases abandoned places', async () => {
    const a = await player('hero');
    const b = await player('p1');
    const c = await player('p2');
    await Promise.all([walk(a, 11.5, 12), walk(b, 11.8, 12), walk(c, 12, 12)]);
    a.send({ t: 'seat', o: 126, n: 1 });
    expect(await a.wait((m) => m.t === 'seat' && m.id === 'hero')).toMatchObject({ o: 126, n: 1, slot: 0 });
    await sleep(150);
    b.send({ t: 'seat', o: 126, n: 1 });
    const second = await b.wait((m) => m.t === 'seat' && m.id === 'p1');
    expect(second).toMatchObject({ o: 126, n: 1, slot: 1 });
    expect(second!.age).toBeGreaterThanOrEqual(100);
    c.send({ t: 'seat', o: 126, n: 1 });
    expect(await c.wait((m) => m.t === 'seat-no' && m.n === 1)).toMatchObject({ full: true });

    const late = await player('p3');
    const welcome = late.msgs.find((m) => m.t === 'welcome')!;
    expect(welcome.seats).toEqual([
      expect.objectContaining({ id: 'hero', o: 126, n: 1, slot: 0 }),
      expect.objectContaining({ id: 'p1', o: 126, n: 1, slot: 1 }),
    ]);
    expect((welcome.seats as Msg[])[0]!.age).toBeGreaterThanOrEqual(second!.age as number);
    a.send({ t: 'seat-end', o: 126, n: 99 });
    c.send({ t: 'seat', o: 126, n: 2 });
    expect(await c.wait((m) => m.t === 'seat-no' && m.n === 2)).toMatchObject({ full: true });
    const at = b.msgs.length;
    a.send({ t: 'seat-end', o: 126, n: 1 });
    expect(await b.wait((m) => m.t === 'seat-end' && m.id === 'hero', 3000, at)).toMatchObject({ n: 1 });
    c.send({ t: 'seat', o: 126, n: 3 });
    const third = await c.wait((m) => m.t === 'seat' && m.id === 'p2');
    expect(third).toMatchObject({ slot: 0 });
    expect(third!.age).toBeGreaterThanOrEqual(second!.age as number);

    // A replaced connection releases its own slot, while the other player's heartbeat keeps its slot.
    const replacementAt = c.msgs.length;
    const replacement = await player('p1');
    expect(await c.wait((m) => m.t === 'seat-end' && m.id === 'p1', 3000, replacementAt)).not.toBeNull();
    const expiresAt = late.msgs.length;
    await sleep(2000);
    c.send({ t: 'seat-live', o: 126, n: 3 });
    await sleep(1800);
    expect(late.msgs.slice(expiresAt).some((m) => m.t === 'seat-end' && m.id === 'p2')).toBe(false);
    c.send({ t: 'seat-live', o: 126, n: 99 });
    expect(await late.wait((m) => m.t === 'seat-end' && m.id === 'p2', 2500, expiresAt)).toMatchObject({ n: 3 });
    replacement.send({ t: 'seat', o: 126, n: 1 });
    expect(await replacement.wait((m) => m.t === 'seat' && m.id === 'p1')).toMatchObject({ slot: 0 });
    const disconnectAt = late.msgs.length;
    replacement.close();
    expect(await late.wait((m) => m.t === 'seat-end' && m.id === 'p1', 3000, disconnectAt)).toMatchObject({ n: 1 });
    leaveAll();
  }, 15000);

  it('rejects distant, stale and invalid requests without affecting the legacy fun packet', async () => {
    const a = await player('p4');
    const b = await player('p5');
    a.send({ t: 'seat', o: 123, n: 1 });
    expect(await a.wait((m) => m.t === 'seat-no' && m.n === 1)).toMatchObject({ full: false });
    a.send({ t: 'seat', o: 125, n: 2 });
    a.send({ t: 'seat', o: 126, n: 0 });
    a.send({ t: 'seat', o: 126, n: 1 });
    a.send({ t: 'fun', m: 'slide', o: 125, ax: 3, ay: 4, bx: 5, by: 6, d: 'down' });
    expect(await b.wait((m) => m.t === 'fun' && m.o === 125)).toMatchObject({ m: 'slide' });
    expect(a.msgs.filter((m) => m.t === 'seat-no')).toHaveLength(1);
    leaveAll();
  });

  it('lets Presenter use the room with all 11 default accounts', async () => {
    const ids = ['hero', ...Array.from({ length: 10 }, (_, i) => `p${i + 1}`), 'presenter'];
    const clients: Client[] = [];
    try {
      for (const id of ids) clients.push(await player(id, id === 'presenter' ? 'ellie' : 'bluey'));
      expect(clients).toHaveLength(12);

      const arrival = await clients[0]!.wait((m) => m.t === 'join' && m.id === 'presenter');
      expect(arrival).toMatchObject({ id: 'presenter', label: 'Presenter', hero: 'koala' });
      const presenter = clients.at(-1)!;
      const welcome = presenter.msgs.find((m) => m.t === 'welcome');
      expect(welcome?.players).toHaveLength(11);

      presenter.send({ t: 'emo' });
      expect(await clients[0]!.wait((m) => m.t === 'emo' && m.id === 'presenter')).not.toBeNull();
    } finally {
      leaveAll();
    }
  }, 20000);

  it('rejects an automatic rejoin when the same player has already joined elsewhere', async () => {
    const first = new Client();
    await first.open();
    first.send({ t: 'hi', token: tokens.p1, hero: 'bluey', reconnect: true });
    expect(await first.wait((m) => m.t === 'welcome')).not.toBeNull();
    const newer = await player('p1');
    expect(await first.closed).toBe(4000);
    const observer = await player('p2');
    const retry = new Client();
    await retry.open();
    retry.send({ t: 'hi', token: tokens.p1, hero: 'bluey', reconnect: true });
    expect(await retry.closed).toBe(4000);
    expect(newer.code).toBe(-1);
    newer.send({ t: 'emo' });
    expect(await observer.wait((m) => m.t === 'emo' && m.id === 'p1')).not.toBeNull();
    const ordinary = await player('p1');
    expect(await newer.closed).toBe(4000);
    expect(ordinary.code).toBe(-1);
    leaveAll();
  });
});

describe('the shared place: coming back', () => {
  const visit = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const hi = async (id: string, more: object): Promise<Client> => {
    const c = new Client();
    open.push(c);
    await c.open();
    c.send({ t: 'hi', token: tokens[id], hero: 'bluey', ...more });
    return c;
  };

  it('lets the same visit replace its own line that the server still thinks is open', async () => {
    const first = await hi('p1', { visit });
    const welcome = await first.wait((m) => m.t === 'welcome');
    expect(welcome).toMatchObject({ visit: true });
    // the others never see the id
    const friend = await player('p2');
    await sleep(200);
    first.send({ t: 'mv', x: first.pos.x + 1, y: first.pos.y, d: 'right', c: 'walk' });
    expect(await friend.wait((m) => m.t === 'pos' && (m.p as unknown[][]).some((q) => q[0] === 'p1'))).not.toBeNull();
    const again = await hi('p1', { visit, reconnect: true });
    const back = await again.wait((m) => m.t === 'welcome');
    expect(back!.x as number).toBeCloseTo((welcome!.x as number) + 1, 1);
    expect(await first.closed).toBe(4000);
    expect(JSON.stringify(friend.msgs)).not.toContain(visit);
    leaveAll();
  });

  it('refuses another visit, a missing one, and never takes another player out', async () => {
    const newer = await hi('p1', { visit });
    expect(await newer.wait((m) => m.t === 'welcome')).not.toBeNull();
    for (const other of [{ visit: 'f'.repeat(32) }, { visit: '' }, { visit: 7 }, {}])
      expect(await (await hi('p1', { ...other, reconnect: true })).closed).toBe(4000);
    // the same id with another login is only that other player
    const p2 = await hi('p2', { visit, reconnect: true });
    expect(await p2.wait((m) => m.t === 'welcome')).toMatchObject({ you: 'p2' });
    expect(newer.code).toBe(-1);
    leaveAll();
    // two visits without an id are never the same one
    const old = await player('p3');
    expect(await (await hi('p3', { visit: '', reconnect: true })).closed).toBe(4000);
    expect(old.code).toBe(-1);
    leaveAll();
  });
});

describe('the shared place: chat', () => {
  it('normalises common smileys and tells the sender why a line is refused', async () => {
    expect(room.refusal('1’2’3’4', "1'2'3'4")).toBe('number');
    const a = await player('p1');
    const b = await player('p2');
    a.send({ t: 'say', text: 'I’m happy :) :D <3', n: 10 });
    expect(await a.wait((m) => m.t === 'say')).toMatchObject({ text: "I'm happy 😊 😀 ❤", n: 10 });
    expect(await b.wait((m) => m.t === 'say')).toEqual({ t: 'say', id: 'p1', text: "I'm happy 😊 😀 ❤" });
    await sleep(2050);
    let at = a.msgs.length;
    a.send({ t: 'say', text: 'Merry Christmas 2026!', n: 11 });
    expect(await a.wait((m) => m.t === 'no', 2000, at)).toMatchObject({ reason: 'number', n: 11 });
    await sleep(2050);
    at = a.msgs.length;
    a.send({ t: 'say', text: '💩', n: 12 });
    expect(await a.wait((m) => m.t === 'no', 2000, at)).toMatchObject({ reason: 'words', n: 12 });
    expect(logText()).toContain('refused:empty');
    leaveAll();
  }, 15000);

  it('passes a clean line to everyone; refuses rude words, web addresses, @ and long numbers, to the sender only', async () => {
    const a = await player('p4');
    const b = await player('p5');
    a.send({ t: 'say', text: '  Hello\u0007 there! <b>😀🙂  ' });
    const said = await b.wait((m) => m.t === 'say');
    // the bell, the < > and the emoji that is not on the list are gone; spaces tidied
    expect(said).toMatchObject({ id: 'p4', text: 'Hello there! b😀' });
    const tries = [
      'you are STUP1D',
      'shit!',
      'go to www.example.com',
      'my number is 0770 0900',
      'mail me@home',
      'sh!t',
      'fuuuuck',
    ];
    for (const text of tries) {
      await sleep(2050);
      const at = a.msgs.length;
      a.send({ t: 'say', text });
      expect(await a.wait((m) => m.t === 'no', 2000, at)).not.toBeNull();
    }
    await sleep(300);
    expect(b.msgs.filter((m) => m.t === 'say')).toHaveLength(1);
    // words that only look like rude ones pass: "as" is not "ass", "class" holds "ass" but is its own word
    await sleep(2050);
    a.send({ t: 'say', text: 'as fast as my class' });
    expect(await b.wait((m) => m.t === 'say' && m.text === 'as fast as my class')).not.toBeNull();
    const log = logText();
    for (const why of ['refused:word', 'refused:web', 'refused:number', 'refused:at', '\tsent\t'])
      expect(log).toContain(why);
    expect(log).toMatch(/^\d{4}-\d\d-\d\dT[^\t]+\tp4\tsent\t"Hello there! b😀"$/m);
    expect(statSync(join(data, `chat-${today()}.log`)).mode & 0o777).toBe(0o600);
    leaveAll();
  }, 30000);

  // the limit of 10 a minute is in tests/security-room.test.ts, where the test moves the clock
  it('holds a player to 1 message in 2 seconds', async () => {
    const a = await player('p3');
    const b = await player('p5');
    a.send({ t: 'ph', n: 0 });
    a.send({ t: 'ph', n: 1 });
    expect(await a.wait((m) => m.t === 'slow')).not.toBeNull();
    await sleep(300);
    expect(b.msgs.filter((m) => m.t === 'ph')).toHaveLength(1);
    leaveAll();
  });

  it('Dad’s word list, the chat switch and a muted player, read again when room.json changes', async () => {
    writeFileSync(join(data, 'chat-words.txt'), 'Broccoli\n');
    const a = await player('p1');
    const b = await player('p2');
    await sleep(2100);
    a.send({ t: 'say', text: 'I like BROCC0LI' });
    expect(await a.wait((m) => m.t === 'no')).not.toBeNull();
    writeFileSync(join(data, 'room.json'), JSON.stringify({ chat: false, muted: ['p2'] }));
    await sleep(2100);
    let at = a.msgs.length;
    a.send({ t: 'say', text: 'hello' });
    expect(await a.wait((m) => m.t === 'chat' && m.on === false, 2000, at)).not.toBeNull();
    // ready phrases stay on with typed chat off
    await sleep(2050);
    a.send({ t: 'ph', n: 5 });
    expect(await b.wait((m) => m.t === 'ph' && m.n === 5)).not.toBeNull();
    // the muted player is silent, phrases too
    b.send({ t: 'ph', n: 0 });
    expect(await b.wait((m) => m.t === 'muted')).not.toBeNull();
    await sleep(300);
    expect(a.msgs.some((m) => m.t === 'ph' && m.id === 'p2')).toBe(false);
    // the game sends no typed line while chat is off, so the news must come without anyone sending
    at = b.msgs.length;
    writeFileSync(join(data, 'room.json'), JSON.stringify({ chat: true }));
    expect(await b.wait((m) => m.t === 'chat' && m.on === true, 4000, at)).not.toBeNull();
    await sleep(2050);
    at = b.msgs.length;
    a.send({ t: 'say', text: 'back on' });
    expect(await b.wait((m) => m.t === 'say' && m.text === 'back on', 3000, at)).not.toBeNull();
    expect(logText()).toMatch(/\tp2\tmuted\t/);
    leaveAll();
  }, 20000);

  it('WS_CHAT=0 turns typed chat off for everyone', async () => {
    const other = await start(true, { WS_CHAT: '0' });
    const c = new Client(other);
    await c.open();
    c.send({ t: 'hi', token: tokens.p3, hero: 'bing' });
    const w = await c.wait((m) => m.t === 'welcome');
    expect(w!.chat).toBe(false);
    await sleep(2100);
    c.send({ t: 'say', text: 'hello' });
    expect(await c.wait((m) => m.t === 'chat' && m.on === false)).not.toBeNull();
    c.close();
  }, 10000);

  it('starts with typed chat off when room.json has a mistake, and turns it on when that is fixed', async () => {
    const file = join(data, 'room.json');
    try {
      for (const broken of [
        '{ "chat": true, "muted": ["p2"',
        'null',
        '["p2"]',
        '{ "chat": "false" }',
        '{ "chat": true, "muted": "p2" }',
      ]) {
        writeFileSync(file, broken);
        const other = await start(true);
        const c = new Client(other);
        await c.open();
        c.send({ t: 'hi', token: tokens.p3, hero: 'bing' });
        const w = await c.wait((m) => m.t === 'welcome');
        expect(w?.chat, broken).toBe(false);
        if (broken.includes('p2')) {
          // a player that the broken file names stays silent, the others keep the ready phrases
          const muted = new Client(other);
          await muted.open();
          muted.send({ t: 'hi', token: tokens.p2, hero: 'bing' });
          expect(await muted.wait((m) => m.t === 'welcome')).not.toBeNull();
          muted.send({ t: 'ph', n: 0 });
          expect(await muted.wait((m) => m.t === 'muted'), broken).not.toBeNull();
          c.send({ t: 'ph', n: 1 });
          expect(await muted.wait((m) => m.t === 'ph' && m.id === 'p3'), broken).not.toBeNull();
          muted.close();
        }
        if (broken === 'null') {
          writeFileSync(file, JSON.stringify({ chat: true }));
          expect(await c.wait((m) => m.t === 'chat' && m.on === true, 4000)).not.toBeNull();
        }
        c.close();
      }
    } finally {
      writeFileSync(file, JSON.stringify({ chat: true }));
    }
  }, 60000);
});

describe('the shared place: Keepy Uppy', () => {
  it('starts at the stand; of two hits sent together one counts, and both players see the same count', async () => {
    const a = await player('hero', 'ellie');
    const b = await player('p1');
    await Promise.all([walk(a, room.STAND.x, room.STAND.y), walk(b, room.STAND.x + 1, room.STAND.y)]);
    a.send({ t: 'kick' });
    const ball = (await a.wait((m) => m.t === 'ball')) as Msg & Record<string, number>;
    expect(ball.n).toBe(0);
    expect(await b.wait((m) => m.t === 'ball')).not.toBeNull();
    // both go to where it will be 2.8 s after the hit (low again, before it lands at about 3.1 s)
    const t = 2.8 - ball.age / 1000;
    const x = ball.x0 + ball.vx * 2.8;
    const y = ball.y0 + ball.vy * 2.8;
    const start = Date.now();
    await Promise.all([walk(a, x, y), walk(b, x + 0.3, y)]);
    await sleep(Math.max(0, t * 1000 - (Date.now() - start)));
    const at = [a.msgs.length, b.msgs.length];
    a.send({ t: 'kick' });
    b.send({ t: 'kick' });
    const hitA = await a.wait((m) => m.t === 'ball' && m.n === 1, 2000, at[0]);
    const hitB = await b.wait((m) => m.t === 'ball' && m.n === 1, 2000, at[1]);
    expect(hitA).not.toBeNull();
    expect(hitB).toMatchObject({ x0: hitA!.x0, y0: hitA!.y0, vx: hitA!.vx, vy: hitA!.vy });
    await sleep(300);
    expect(a.msgs.slice(at[0]).filter((m) => m.t === 'hit')).toHaveLength(1);
    expect(a.msgs.slice(at[0]).filter((m) => m.t === 'ball')).toHaveLength(1);
    // nobody hits it again: it lands, and the best of the day is 1 for both
    const landA = await a.wait((m) => m.t === 'land', 5000, at[0]);
    const landB = await b.wait((m) => m.t === 'land', 5000, at[1]);
    expect(landA).toMatchObject({ n: 1, best: 1 });
    expect(landB).toMatchObject({ n: 1, best: 1 });
    leaveAll();
  }, 20000);

  it('the race: 3, 2, 1 from the start box, the first over the line wins', async () => {
    const a = await player('p4');
    const startBox = { x: room.RACE_START.x0 + 1.5, y: room.RACE_START.y0 + 1.5 };
    await walk(a, startBox.x, startBox.y);
    a.send({ t: 'race' });
    expect(await a.wait((m) => m.t === 'race' && m.phase === 'count')).toMatchObject({ ms: 3000 });
    const go = await a.wait((m) => m.t === 'race' && m.phase === 'go', 4000);
    expect(go!.ids).toEqual(['p4']);
    await walk(a, room.RACE_FINISH_X + 0.5, startBox.y);
    expect(await a.wait((m) => m.t === 'race' && m.phase === 'end')).toMatchObject({ win: 'p4' });
    leaveAll();
  }, 20000);

  it('tells a late arrival who races, and ends when the last racer has left', async () => {
    const a = await player('p4');
    await walk(a, room.RACE_START.x0 + 1.5, room.RACE_START.y0 + 1.5);
    a.send({ t: 'race' });
    expect(await a.wait((m) => m.t === 'race' && m.phase === 'go', 5000)).not.toBeNull();
    const late = await player('p5');
    expect(late.msgs.find((m) => m.t === 'welcome')!.race).toMatchObject({ phase: 'run', ids: ['p4'] });
    a.close();
    expect(await late.wait((m) => m.t === 'race' && m.phase === 'end', 2000)).toMatchObject({ win: null });
    leaveAll();
  }, 20000);
});

describe('the shared place: numbers and the home copy', () => {
  it('matches the map (src/data/map/meet.json)', () => {
    const map = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/data/map/meet.json'), 'utf8')) as {
      w: number;
      h: number;
      places: Record<string, { x: number; y: number }>;
      objects: { type: string; x: number; y: number }[];
    };
    const P = map.places;
    expect(room.START).toEqual({ x: P.meet_start!.x + 0.5, y: P.meet_start!.y + 0.5 });
    expect(room.STAND).toEqual({ x: P.balloon_stand!.x + 0.5, y: P.balloon_stand!.y + 0.5 });
    expect(room.RACE_FINISH_X).toBe(P.race_finish!.x);
    const s = P.race_start!;
    expect(s.x >= room.RACE_START.x0 && s.x < room.RACE_START.x1 && s.y >= room.RACE_START.y0).toBe(true);
    expect(room.AREA.x1).toBeLessThan(map.w);
    expect(room.AREA.y1).toBeLessThan(map.h);
    for (const [index, box] of Object.entries(room.SEAT_OBJECTS)) {
      const object = map.objects[Number(index)]!;
      expect(object).toMatchObject({ type: box.type, x: box.x, y: box.y });
      const definition = objects[box.type]!;
      expect({ w: definition.w, h: definition.h }).toEqual({ w: box.w, h: box.h });
      expect(definition.fun?.at).toBeDefined();
      expect(definition.fun?.mate).toBeDefined();
    }
  });

  it('has no api/room without --players', async () => {
    const home = await start(false);
    const c = new Client(home);
    await expect(c.open()).rejects.toThrow();
    const r = await fetch(`http://127.0.0.1:${home}/api/room`);
    expect(r.status).toBe(404);
  });
});
