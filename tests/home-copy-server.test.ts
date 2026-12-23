// Package 80 (D87): the home copy's second copy of every save on disk, and the one address. The real server is started
// for real on a spare port with a temporary data folder (model: players-server.test.ts).
import { type ChildProcess, spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

const SERVER = resolve(import.meta.dirname, '../tools/release/server.js');
// The live server may run an older Node than these tests: name its program in WS_TEST_NODE to test with that one.
const NODE = process.env.WS_TEST_NODE || process.execPath;
const dir = mkdtempSync(join(tmpdir(), 'ws-home-'));
const data = join(dir, 'data');
const hist = join(data, 'home', 'history');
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
async function start(players: boolean, where: string, preload?: string): Promise<{ base: string; port: number }> {
  const port = await freePort();
  const env = { ...process.env, WS_PORT: String(port), WS_DATA: where, WS_TRUST_PROXY: '1' };
  const p = spawn(
    NODE,
    [...(preload ? ['--require', preload] : []), join(dir, 'server.js'), ...(players ? ['--players'] : [])],
    {
      env,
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
  return { base: `http://127.0.0.1:${port}/`, port };
}
function stop(p: ChildProcess): Promise<void> {
  return new Promise((ok) => {
    p.once('exit', () => ok());
    p.kill('SIGTERM');
  });
}

let base = '';
let port = 0;
const save = (extra: Record<string, unknown> = {}) => JSON.stringify({ v: 3, hero: 'ellie', ...extra });
const get = (n: number | string) => fetch(`${base}api/home/save/${n}`);
const put = async (n: number | string, body: string) => {
  const revision = (await get(n)).headers.get('etag') ?? '"empty"';
  return fetch(`${base}api/home/save/${n}`, { method: 'PUT', headers: { 'If-Match': revision }, body });
};
const del = async (n: number | string) => {
  const revision = (await get(n)).headers.get('etag') ?? '"empty"';
  return fetch(`${base}api/home/save/${n}`, { method: 'DELETE', headers: { 'If-Match': revision } });
};
const histFiles = (n: number) => readdirSync(hist).filter((f) => f.startsWith(`slot${n}-`));
const historyStamp = (time: number) => new Date(time).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
function historyNameInWindow(name: string, slot: number, start: number, end: number): boolean {
  const match = new RegExp(`^slot${slot}-(\\d{8}T\\d{6}Z)\\.json$`).exec(name);
  return !!match && match[1]! >= historyStamp(start) && match[1]! <= historyStamp(end);
}

beforeAll(async () => {
  copyFileSync(SERVER, join(dir, 'server.js'));
  copyFileSync(resolve(import.meta.dirname, '../tools/release/room.js'), join(dir, 'room.js'));
  writeFileSync(join(dir, 'players-seed.json'), JSON.stringify({ heroPassword: '7777' }));
  mkdirSync(join(dir, 'game'));
  writeFileSync(join(dir, 'game', 'index.html'), '<!doctype html><title>t</title>');
  ({ base, port } = await start(false, data));
}, 30000);
afterAll(async () => {
  await Promise.all(procs.filter((p) => p.exitCode === null).map(stop));
  rmSync(dir, { recursive: true, force: true });
});

describe('home copy: the second copy of a save', () => {
  it('has no copy at first: 404 with a JSON answer, and makes no folder yet', async () => {
    const r = await get(1);
    expect(r.status).toBe(404);
    expect(r.headers.get('content-type')).toContain('json');
    expect(await r.json()).toEqual({ error: 'none' });
    expect(existsSync(join(data, 'home'))).toBe(false);
  });

  it('reports a slot read failure without treating it as missing or changing it', async () => {
    const slot = join(data, 'home', 'slot2.json');
    mkdirSync(slot, { recursive: true });
    try {
      const r = await get(2);
      expect(r.status).toBe(500);
      expect(statSync(slot).isDirectory()).toBe(true);
    } finally {
      rmSync(slot, { recursive: true });
    }
  });

  it('PUT keeps a copy, GET gives it back exactly, files are private', async () => {
    const body = save({ day: 4 });
    expect((await put(1, body)).status).toBe(200);
    const r = await get(1);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(body);
    expect(JSON.parse(readFileSync(join(data, 'home', 'slot1.state.json'), 'utf8')).text).toBe(body);
    expect(statSync(join(data, 'home')).mode & 0o777).toBe(0o700);
    expect(statSync(hist).mode & 0o777).toBe(0o700);
    expect(statSync(join(data, 'home', 'slot1.state.json')).mode & 0o777).toBe(0o600);
    // no temporary file is left behind
    expect(readdirSync(join(data, 'home')).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  /** The status of a request, or a failure that says which request it was. */
  const status = async (name: string, answer: Promise<Response>) => {
    try {
      return (await answer).status;
    } catch (err) {
      throw new Error(`${name}: no answer, ${String((err as Error).cause ?? err)}`);
    }
  };
  /** Slot 1 as the server gives it and as it is on the disk. */
  const slotOne = async () => {
    const r = await get(1);
    return [r.headers.get('etag'), await r.text(), readFileSync(join(data, 'home', 'slot1.state.json'), 'utf8')];
  };
  const LIMIT = 1024 * 1024;

  it('refuses what is not a save and a bad slot, and keeps the old copy', async () => {
    const before = await slotOne();
    for (const [name, slot, body, expected] of [
      ['no JSON', 1, 'not json', 400],
      ['a list', 1, '[1,2]', 400],
      ['no version', 1, JSON.stringify({ hero: 'ellie' }), 400],
      ['a version in quotes', 1, JSON.stringify({ v: '3' }), 400],
      ['slot 4', 4, save(), 404],
      ['slot 0', 0, save(), 404],
      ['slot x', 'x', save(), 404],
    ] as const) {
      expect(await status(name, put(slot, body)), name).toBe(expected);
      expect(await slotOne(), `slot 1 after ${name}`).toEqual(before);
    }
  });

  it('refuses a body over 1 MB, known from its header or only from what arrives, and keeps the old copy', async () => {
    const before = await slotOne();
    // Only the header, or exactly as much as it takes: nothing is on its way when the server closes the connection.
    const upload = (name: string, headers: Record<string, string>, body?: Buffer) =>
      new Promise<number>((ok, fail) => {
        const r = request(
          {
            host: '127.0.0.1',
            port,
            path: '/api/home/save/1',
            method: 'PUT',
            headers: { 'If-Match': before[0]!, ...headers },
          },
          (res) => {
            ok(res.statusCode ?? 0);
            r.destroy();
          },
        );
        r.on('error', (err) => fail(new Error(`${name}: ${err.message}`)));
        r.flushHeaders();
        if (body) r.write(body);
      });
    expect(await upload('a long upload announced', { 'Content-Length': String(LIMIT + 1) })).toBe(413);
    expect(await slotOne()).toEqual(before);
    expect(await upload('a stream without a length', {}, Buffer.alloc(LIMIT + 1, ' '))).toBe(413);
    expect(await slotOne()).toEqual(before);
    // The whole body at once: the server may close the connection while it is still being sent. Then the browser sees
    // one of these codes in place of the answer. Any other error is a fault.
    const whole = await put(1, save({ pad: 'x'.repeat(LIMIT) })).then(
      (r) => r.status,
      (err: Error & { cause?: { code?: string } }) => err.cause?.code ?? String(err),
    );
    expect([413, 'EPIPE', 'ECONNRESET', 'UND_ERR_SOCKET'], 'a long upload sent whole').toContain(whole);
    expect(await slotOne()).toEqual(before);
  });

  it('takes a save of exactly 1 MB', async () => {
    const before = await slotOne();
    const full = save({ pad: 'x'.repeat(LIMIT - save({ pad: '' }).length) });
    expect(full).toHaveLength(LIMIT);
    expect(await status('a save of 1 MB', put(3, full))).toBe(200);
    expect(await (await get(3)).text()).toBe(full);
    expect(await slotOne()).toEqual(before);
  });

  it('keeps at most one history file per slot in 10 minutes', async () => {
    expect(histFiles(1)).toHaveLength(1);
    for (let i = 0; i < 5; i++) expect((await put(1, save({ day: 5 + i }))).status).toBe(200);
    expect(histFiles(1)).toHaveLength(1);
    // the history file is the first save of the window: nothing newer overwrote it
    expect(readFileSync(join(hist, histFiles(1)[0]!), 'utf8')).toBe(save({ day: 4 }));
    expect(JSON.parse(await (await get(1)).text()).day).toBe(9);
  });

  it('thins the history to the newest 40 per slot, and leaves other slots alone', async () => {
    const stampOf = (i: number) => `2026010${1 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}0000Z`;
    for (let i = 0; i < 45; i++) writeFileSync(join(hist, `slot2-${stampOf(i)}.json`), save({ old: i }));
    writeFileSync(join(hist, 'slot3-20260101T000000Z.json'), save());
    const start = Date.now();
    expect((await put(2, save({ day: 1 }))).status).toBe(200);
    const end = Date.now();
    const files = histFiles(2).sort();
    expect(files).toHaveLength(40);
    // the oldest went; the new one (today) is the newest
    expect(files).not.toContain(`slot2-${stampOf(0)}.json`);
    expect(files).not.toContain(`slot2-${stampOf(5)}.json`);
    expect(files).toContain(`slot2-${stampOf(6)}.json`);
    const newest = files.at(-1)!;
    expect(historyNameInWindow(newest, 2, start, end)).toBe(true);
    expect(readFileSync(join(hist, newest), 'utf8')).toBe(save({ day: 1 }));
    expect(existsSync(join(hist, 'slot3-20260101T000000Z.json'))).toBe(true);
  });

  it('recognises UTC history timestamps on Christmas and across a year boundary', () => {
    const christmasStart = Date.parse('2026-12-25T12:00:00.000Z');
    const christmasEnd = Date.parse('2026-12-25T12:00:01.000Z');
    expect(historyNameInWindow('slot2-20261225T120000Z.json', 2, christmasStart, christmasEnd)).toBe(true);
    const yearEnd = Date.parse('2026-12-31T23:59:59.900Z');
    const newYear = Date.parse('2027-01-01T00:00:00.100Z');
    expect(historyNameInWindow('slot2-20261231T235959Z.json', 2, yearEnd, newYear)).toBe(true);
    expect(historyNameInWindow('slot2-20270101T000000Z.json', 2, yearEnd, newYear)).toBe(true);
    expect(historyNameInWindow('slot2-20270101T000001Z.json', 2, yearEnd, newYear)).toBe(false);
    expect(historyNameInWindow('slot3-20270101T000000Z.json', 2, yearEnd, newYear)).toBe(false);
  });

  it('DELETE moves the copy into history: nothing is destroyed, and it does not come back', async () => {
    const text = await (await get(1)).text();
    expect((await del(1)).status).toBe(200);
    expect((await get(1)).status).toBe(404);
    expect(JSON.parse(readFileSync(join(data, 'home', 'slot1.state.json'), 'utf8')).text).toBeNull();
    const moved = histFiles(1).filter((f) => f.includes('deleted'));
    expect(moved).toHaveLength(1);
    expect(readFileSync(join(hist, moved[0]!), 'utf8')).toBe(text);
    expect((await del(1)).status).toBe(404);
    // a later save is a new copy again
    expect((await put(1, save({ day: 20 }))).status).toBe(200);
    expect((await get(1)).status).toBe(200);
  });

  it('backs up a fresh game after a real server tombstone across reload', async () => {
    const where = join(dir, 'client-delete-reopen-data');
    const server = await start(false, where);
    const realFetch = globalThis.fetch;
    const values = new Map<string, string>();
    const makeStorage = (entries: Map<string, string>) => ({
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, String(value)),
      removeItem: (key: string) => entries.delete(key),
    });
    const storage = makeStorage(values);
    let sessionStorage = makeStorage(new Map<string, string>());
    let failPuts = false;
    let failedPuts = 0;
    const fetcher: typeof fetch = (input, init) => {
      const url = new URL(String(input), server.base);
      if (failPuts && url.pathname === '/api/home/save/1' && init?.method === 'PUT') {
        failedPuts++;
        return Promise.resolve(
          new Response('{"error":"synthetic outage"}', {
            status: 503,
            headers: { 'content-type': 'application/json' },
          }),
        );
      }
      return realFetch(url, init);
    };
    const game = (day: number) => {
      const value = newGame(content, { hero: 'bluey', seed: 71 });
      value.rt.mode = 'play';
      value.s.day = day;
      return value;
    };
    try {
      vi.stubGlobal('localStorage', storage);
      vi.stubGlobal('sessionStorage', sessionStorage);
      vi.stubGlobal('navigator', { webdriver: false, locks: undefined });
      vi.stubGlobal('fetch', fetcher);
      let net = await import('../src/game/net.ts');
      let save = await import('../src/game/save.ts');

      expect(await save.acquireSaveSession(1)).toBe(true);
      expect(await net.homeFetch(1, () => storage.getItem('ws_save_1'))).toBeNull();
      save.prepareNewSave(1);
      save.beginSaveWriter(1);
      expect(save.saveNow(game(5), true)).toBe(true);
      await vi.waitFor(async () => {
        expect(JSON.parse(await (await realFetch(`${server.base}api/home/save/1`)).text()).day).toBe(5);
      });
      const staleMarked = storage.getItem('ws_save_1')!;
      expect(JSON.parse(staleMarked).__wsSave.emptyBase).toBe('"empty"');
      const original = await realFetch(`${server.base}api/home/save/1`);
      const oldRevision = original.headers.get('etag')!;
      expect(await save.deleteSlot(1)).toBe(true);
      const tombstone = (await realFetch(`${server.base}api/home/save/1`)).headers.get('etag')!;
      expect(tombstone).toMatch(/^"[a-f0-9]{32}"$/);
      expect(tombstone).not.toBe(oldRevision);
      expect(storage.getItem('ws_save_1')).toBeNull();
      save.releaseSaveSession(1);

      vi.resetModules();
      sessionStorage = makeStorage(new Map<string, string>());
      vi.stubGlobal('sessionStorage', sessionStorage);
      save = await import('../src/game/save.ts');
      storage.setItem('ws_save_1', staleMarked);
      await save.takeBackHome(content);
      expect(storage.getItem('ws_save_1'), 'a marked save from before deletion stays local').toBe(staleMarked);
      expect((await realFetch(`${server.base}api/home/save/1`)).status).toBe(404);
      storage.removeItem('ws_save_1');

      vi.resetModules();
      sessionStorage = makeStorage(new Map<string, string>());
      vi.stubGlobal('sessionStorage', sessionStorage);
      net = await import('../src/game/net.ts');
      save = await import('../src/game/save.ts');
      await save.takeBackHome(content);
      expect(await net.homeFetch(1, () => storage.getItem('ws_save_1'))).toBeNull();
      expect(await save.acquireSaveSession(1)).toBe(true);
      save.prepareNewSave(1);
      save.beginSaveWriter(1);
      expect(save.saveNow(game(6), true)).toBe(true);
      await vi.waitFor(async () => {
        const response = await realFetch(`${server.base}api/home/save/1`);
        expect(response.status).toBe(200);
        expect(JSON.parse(await response.text()).day).toBe(6);
      });

      expect(await save.deleteSlot(1), 'delete the replacement game').toBe(true);
      save.releaseSaveSession(1);

      vi.resetModules();
      sessionStorage = makeStorage(new Map<string, string>());
      vi.stubGlobal('sessionStorage', sessionStorage);
      net = await import('../src/game/net.ts');
      save = await import('../src/game/save.ts');
      await save.takeBackHome(content);
      expect(await save.acquireSaveSession(1)).toBe(true);
      save.prepareNewSave(1);
      save.beginSaveWriter(1);
      failPuts = true;
      expect(save.saveNow(game(7), true)).toBe(true);
      await vi.waitFor(() => expect(failedPuts).toBe(1));
      expect((await realFetch(`${server.base}api/home/save/1`)).status).toBe(404);
      net.homeDrop();
      save.releaseSaveSession(1);

      vi.resetModules();
      sessionStorage = makeStorage(new Map<string, string>());
      vi.stubGlobal('sessionStorage', sessionStorage);
      failPuts = false;
      net = await import('../src/game/net.ts');
      save = await import('../src/game/save.ts');
      await save.takeBackHome(content);
      await vi.waitFor(async () => {
        const response = await realFetch(`${server.base}api/home/save/1`);
        expect(response.status).toBe(200);
        expect(JSON.parse(await response.text()).day).toBe(7);
      });

      expect(await save.deleteSlot(1), 'delete the recovered game').toBe(true);
      save.releaseSaveSession(1);
      const staleLegacy = serialize(game(5));
      storage.setItem('ws_save_1', staleLegacy);
      vi.resetModules();
      sessionStorage = makeStorage(new Map<string, string>());
      vi.stubGlobal('sessionStorage', sessionStorage);
      save = await import('../src/game/save.ts');
      await save.takeBackHome(content);
      expect(storage.getItem('ws_save_1'), 'keep the stale local copy for manual recovery').toBe(staleLegacy);
      const afterStaleCheck = await realFetch(`${server.base}api/home/save/1`);
      expect(afterStaleCheck.status, 'a tombstoned server slot stays empty').toBe(404);
      expect(await afterStaleCheck.json()).toEqual({ error: 'none' });
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  }, 30000);

  it('keeps a coalesced post-delete save after the server commits but loses its response', async () => {
    const server = await start(false, join(dir, 'client-lost-put-response-data'));
    const realFetch = globalThis.fetch;
    const values = new Map<string, string>();
    const makeStorage = (entries: Map<string, string>) => ({
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, String(value)),
      removeItem: (key: string) => entries.delete(key),
    });
    const storage = makeStorage(values);
    let loseNextPutResponse = false;
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(String(input), server.base);
      const response = await realFetch(url, init);
      if (loseNextPutResponse && url.pathname === '/api/home/save/1' && init?.method === 'PUT' && response.ok) {
        loseNextPutResponse = false;
        throw new Error('response lost after server commit');
      }
      return response;
    };
    const game = (day: number) => {
      const value = newGame(content, { hero: 'bluey', seed: 71 });
      value.rt.mode = 'play';
      value.s.day = day;
      return value;
    };
    try {
      vi.stubGlobal('localStorage', storage);
      vi.stubGlobal('sessionStorage', makeStorage(new Map<string, string>()));
      vi.stubGlobal('navigator', { webdriver: false, locks: undefined });
      vi.stubGlobal('fetch', fetcher);
      let net = await import('../src/game/net.ts');
      let save = await import('../src/game/save.ts');

      expect(await save.acquireSaveSession(1)).toBe(true);
      expect(await net.homeFetch(1)).toBeNull();
      save.prepareNewSave(1);
      save.beginSaveWriter(1);
      expect(save.saveNow(game(4), true)).toBe(true);
      await vi.waitFor(async () => expect((await realFetch(`${server.base}api/home/save/1`)).status).toBe(200));
      expect(await save.deleteSlot(1)).toBe(true);
      const tombstone = (await realFetch(`${server.base}api/home/save/1`)).headers.get('etag')!;
      expect(tombstone).toMatch(/^"[a-f0-9]{32}"$/);
      save.releaseSaveSession(1);

      expect(await save.acquireSaveSession(1)).toBe(true);
      expect(await net.homeFetch(1)).toBeNull();
      save.prepareNewSave(1);
      save.beginSaveWriter(1);
      loseNextPutResponse = true;
      const replacement = game(5);
      expect(save.saveNow(replacement, true)).toBe(true);
      await vi.waitFor(async () => {
        const response = await realFetch(`${server.base}api/home/save/1`);
        expect(response.status).toBe(200);
        expect(JSON.parse(await response.text()).day).toBe(5);
      });
      replacement.s.x += 1;
      expect(save.saveNow(replacement, true)).toBe(true);
      const localDescendant = storage.getItem('ws_save_1')!;
      expect(JSON.parse(localDescendant).__wsSave.emptyBase).toBe(tombstone);
      net.homeDrop();
      save.releaseSaveSession(1);

      vi.resetModules();
      net = await import('../src/game/net.ts');
      save = await import('../src/game/save.ts');
      await save.takeBackHome(content);
      await vi.waitFor(async () => {
        const response = await realFetch(`${server.base}api/home/save/1`);
        expect(response.status).toBe(200);
        const body = JSON.parse(await response.text());
        expect(body.x).toBe(replacement.s.x);
        expect(body.__wsSave.emptyBase).toBe(tombstone);
      });
      expect(net.homeNeedsHelp(1)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  }, 30000);

  it('only GET, PUT and DELETE; the game files are still served', async () => {
    expect((await fetch(`${base}api/home/save/1`, { method: 'POST', body: save() })).status).toBe(405);
    expect((await fetch(`${base}api/home/other`)).status).toBe(404);
    expect((await fetch(base)).status).toBe(200);
    expect((await (await fetch(`${base}api/players`)).json()).players).toEqual([]);
  });
});

describe('home copy: one address', () => {
  const ask = (host: string, path: string) =>
    new Promise<{ status: number; location: string | undefined }>((ok, fail) => {
      const r = request({ host: '127.0.0.1', port, path, headers: { Host: host } }, (res) => {
        res.resume();
        ok({ status: res.statusCode ?? 0, location: res.headers.location });
      });
      r.on('error', fail);
      r.end();
    });

  it('sends localhost on to 127.0.0.1 on the same port and path', async () => {
    expect(await ask(`localhost:${port}`, '/')).toEqual({ status: 302, location: `http://127.0.0.1:${port}/` });
    expect(await ask(`LocalHost:${port}`, '/a/b.html?x=1')).toEqual({
      status: 302,
      location: `http://127.0.0.1:${port}/a/b.html?x=1`,
    });
    expect((await ask(`localhost:${port}`, '/api/home/save/1')).status).toBe(302);
  });
  it('leaves 127.0.0.1 alone', async () => {
    expect((await ask(`127.0.0.1:${port}`, '/')).status).toBe(200);
  });
  it('refuses every other name, so a web page pointed at this computer cannot reach the saves', async () => {
    for (const host of [`game.example:${port}`, `127.0.0.1.example:${port}`, '127.0.0.1:1', '127.0.0.1'])
      for (const path of ['/', '/personal.json', '/api/players', '/api/home/save/1'])
        expect((await ask(host, path)).status, `${host} ${path}`).toBe(403);
  });
});

describe('players mode keeps its own saves and gets none of this', () => {
  it('has no home routes and no redirect, and makes no home folder', async () => {
    const where = join(dir, 'pdata');
    const p = await start(true, where);
    expect((await fetch(`${p.base}api/home/save/1`, { method: 'PUT', body: save() })).status).toBe(404);
    expect((await fetch(`${p.base}api/home/save/1`)).status).toBe(404);
    const r = await new Promise<number>((ok, fail) => {
      const q = request(
        { host: '127.0.0.1', port: p.port, path: '/', headers: { Host: `localhost:${p.port}` } },
        (res) => {
          res.resume();
          ok(res.statusCode ?? 0);
        },
      );
      q.on('error', fail);
      q.end();
    });
    expect(r).toBe(200);
    expect(existsSync(join(where, 'home'))).toBe(false);
  }, 30000);
});

describe('home copy: competing writers', () => {
  it('preserves an empty, occupied or deleted slot across disk full and rejects a displaced writer after restart', async () => {
    const where = join(dir, 'disk-capacity');
    mkdirSync(where);
    // Only the disposable server sees this error. Never fill the host volume.
    const preload = join(where, 'capacity.cjs');
    const marker = join(where, 'full');
    writeFileSync(
      preload,
      `
      const fs = require('node:fs');
      const write = fs.writeFileSync;
      fs.writeFileSync = (file, ...args) => {
        if (file.includes('slot1.state.json.') && fs.existsSync(require('node:path').join(__dirname, 'full')))
          throw Object.assign(new Error('No space left on device'), { code: 'ENOSPC' });
        return write(file, ...args);
      };
    `,
    );
    const launch = async () => (await start(false, where, preload)).base + 'api/home/save/1';
    let url = await launch();
    const read = async () => {
      const r = await fetch(url);
      return { status: r.status, revision: r.headers.get('etag')!, raw: await r.text() };
    };
    const attempt = (revision: string, body?: string) =>
      fetch(url, { method: body ? 'PUT' : 'DELETE', headers: { 'If-Match': revision }, body });
    const failAndRestart = async () => {
      const before = await read();
      writeFileSync(marker, '');
      expect((await attempt(before.revision, save({ day: 99 }))).status).toBe(500);
      expect(await read()).toEqual(before);
      await stop(procs.pop()!);
      rmSync(marker);
      url = await launch();
      expect(await read()).toEqual(before);
    };
    await failAndRestart();
    const empty = await read();
    expect(empty.status).toBe(404);
    let revision = empty.revision;
    for (let day = 1; day <= 20; day++) {
      const res = await attempt(revision, save({ day }));
      expect(res.status).toBe(200);
      revision = res.headers.get('etag')!;
    }
    await failAndRestart();
    expect((await read()).raw).toBe(save({ day: 20 }));
    expect((await attempt(empty.revision, save({ day: 21 }))).status).toBe(412);
    expect((await attempt(revision)).status).toBe(200);
    await failAndRestart();
    const removed = await read();
    expect(removed.status).toBe(404);
    expect(removed.revision).not.toBe(empty.revision);
    expect((await attempt(revision, save({ day: 22 }))).status).toBe(412);
    expect(await read()).toEqual(removed);
    expect((await attempt(removed.revision, save({ day: 23 }))).status).toBe(200);
    await stop(procs.pop()!);
    url = await launch();
    expect((await read()).raw).toBe(save({ day: 23 }));
  }, 30000);

  it('rejects a delayed writer and keeps the newer save', async () => {
    const where = join(dir, 'race-data');
    const { base: race } = await start(false, where);
    const url = `${race}api/home/save/1`;
    const initial = await fetch(url);
    const oldRevision = initial.headers.get('etag') ?? '"missing"';
    expect(initial.status).toBe(404);
    expect(oldRevision).toBe('"empty"');
    const first = await fetch(url, { method: 'PUT', headers: { 'If-Match': oldRevision }, body: save({ day: 1 }) });
    expect(first.status).toBe(200);
    const firstRevision = first.headers.get('etag') ?? '"missing"';
    const newer = await fetch(url, { method: 'PUT', headers: { 'If-Match': firstRevision }, body: save({ day: 2 }) });
    expect(newer.status).toBe(200);
    const delayed = await fetch(url, { method: 'PUT', headers: { 'If-Match': firstRevision }, body: save({ day: 1 }) });
    expect(delayed.status).toBe(412);
    expect(await (await fetch(url)).text()).toBe(save({ day: 2 }));
  });

  it('migrates an old save, fences missing and stale revisions, and keeps deletion through restart', async () => {
    const where = join(dir, 'migration-data');
    const home = join(where, 'home');
    mkdirSync(home, { recursive: true });
    const old = save({ day: 8 });
    writeFileSync(join(home, 'slot1.json'), old);
    const first = await start(false, where);
    const url = `${first.base}api/home/save/1`;
    const read = await fetch(url);
    const legacyRevision = read.headers.get('etag')!;
    expect(legacyRevision).toMatch(/^"legacy-[a-f0-9]{64}"$/);
    expect(await read.text()).toBe(old);
    expect((await fetch(url, { method: 'PUT', body: save({ day: 9 }) })).status).toBe(428);
    const updated = await fetch(url, {
      method: 'PUT',
      headers: { 'If-Match': legacyRevision },
      body: save({ day: 9 }),
    });
    expect(updated.status).toBe(200);
    const revision = updated.headers.get('etag')!;
    expect(revision).toMatch(/^"[a-f0-9]{32}"$/);
    expect(readFileSync(join(home, 'slot1.json'), 'utf8')).toBe(old);
    expect((await fetch(url, { method: 'DELETE', headers: { 'If-Match': legacyRevision } })).status).toBe(412);
    expect((await fetch(url, { method: 'DELETE' })).status).toBe(428);
    const removed = await fetch(url, { method: 'DELETE', headers: { 'If-Match': revision } });
    expect(removed.status).toBe(200);
    const tombstone = removed.headers.get('etag')!;
    expect(tombstone).not.toBe(revision);
    expect((await fetch(url, { method: 'PUT', headers: { 'If-Match': revision }, body: old })).status).toBe(412);
    const deleted = readdirSync(join(home, 'history')).filter((name) => name.includes('-deleted'));
    expect(deleted).toHaveLength(1);
    expect(readFileSync(join(home, 'history', deleted[0]!), 'utf8')).toBe(save({ day: 9 }));
    await stop(procs.at(-1)!);
    const restarted = await start(false, where);
    const after = await fetch(`${restarted.base}api/home/save/1`);
    expect(after.status).toBe(404);
    expect(after.headers.get('etag')).toBe(tombstone);
    expect(
      (await fetch(`${restarted.base}api/home/save/1`, { method: 'PUT', headers: { 'If-Match': revision }, body: old }))
        .status,
    ).toBe(412);
    expect(
      (
        await fetch(`${restarted.base}api/home/save/1`, {
          method: 'PUT',
          headers: { 'If-Match': tombstone },
          body: old,
        })
      ).status,
    ).toBe(200);
  });

  it('does not commit deletion when its recovery history cannot be written, but still saves', async () => {
    const where = join(dir, 'delete-failure');
    const server = await start(false, where);
    const url = `${server.base}api/home/save/1`;
    const empty = (await fetch(url)).headers.get('etag')!;
    const body = save({ day: 12 });
    const created = await fetch(url, { method: 'PUT', headers: { 'If-Match': empty }, body });
    const revision = created.headers.get('etag')!;
    const history = join(where, 'home', 'history');
    rmSync(history, { recursive: true });
    writeFileSync(history, 'blocked');
    expect((await fetch(url, { method: 'DELETE', headers: { 'If-Match': revision } })).status).toBe(500);
    const read = await fetch(url);
    expect(read.headers.get('etag')).toBe(revision);
    expect(await read.text()).toBe(body);
    const later = save({ day: 13 });
    expect((await fetch(url, { method: 'PUT', headers: { 'If-Match': revision }, body: later })).status).toBe(200);
    expect(await (await fetch(url)).text()).toBe(later);
    // the same for a launcher that finds the folder like that
    await stop(procs.at(-1)!);
    const again = `${(await start(false, where)).base}api/home/save/1`;
    const now = (await fetch(again)).headers.get('etag')!;
    const last = save({ day: 14 });
    expect((await fetch(again, { method: 'PUT', headers: { 'If-Match': now }, body: last })).status).toBe(200);
    expect(await (await fetch(again)).text()).toBe(last);
  });

  it('keeps a legacy save if state commit fails, and does not fall back to it from a damaged state', async () => {
    const where = join(dir, 'failed-data');
    const home = join(where, 'home');
    mkdirSync(join(home, 'slot1.state.json'), { recursive: true });
    const old = save({ day: 4 });
    writeFileSync(join(home, 'slot1.json'), old);
    const server = await start(false, where);
    const url = `${server.base}api/home/save/1`;
    expect((await fetch(url)).status).toBe(500);
    expect(readFileSync(join(home, 'slot1.json'), 'utf8')).toBe(old);
    rmSync(join(home, 'slot1.state.json'), { recursive: true });
    const revision = (await fetch(url)).headers.get('etag')!;
    mkdirSync(join(home, 'history'), { recursive: true });
    // A directory at the temporary state path forces the atomic write to fail before replacement.
    const pid = procs.at(-1)!.pid!;
    mkdirSync(join(home, `slot1.state.json.${pid}.tmp`));
    expect(
      (await fetch(url, { method: 'PUT', headers: { 'If-Match': revision }, body: save({ day: 5 }) })).status,
    ).toBe(500);
    expect(await (await fetch(url)).text()).toBe(old);
    rmSync(join(home, `slot1.state.json.${pid}.tmp`), { recursive: true });
    // Now day 5 goes in, and with it the first history file: that is the newest game there is.
    expect(
      (await fetch(url, { method: 'PUT', headers: { 'If-Match': revision }, body: save({ day: 5 }) })).status,
    ).toBe(200);
    const wrong = JSON.stringify({ revision: 'a'.repeat(32), text: 'broken' });
    for (const bad of ['{broken', wrong]) {
      writeFileSync(join(home, 'slot1.state.json'), bad);
      const r = await fetch(url);
      expect(r.status).toBe(200);
      expect(await r.text()).toBe(save({ day: 5 }));
      expect(r.headers.get('etag')).toMatch(/^"[a-f0-9]{32}"$/);
      expect(r.headers.get('etag')).not.toBe(`"${'a'.repeat(32)}"`);
    }
    const kept = readdirSync(home).filter((f) => f.startsWith('slot1.state.damaged-'));
    expect(kept.map((f) => readFileSync(join(home, f), 'utf8')).sort()).toEqual([wrong, '{broken'].sort());
    expect(readFileSync(join(home, 'slot1.json'), 'utf8')).toBe(old);
  });
});

describe('home copy: a damaged state file', () => {
  /** A slot whose state file is damaged, with these files in its history. */
  async function damaged(
    name: string,
    history: Record<string, string>,
    preload?: string,
  ): Promise<{ url: string; home: string }> {
    const where = join(dir, name);
    const home = join(where, 'home');
    mkdirSync(join(home, 'history'), { recursive: true });
    for (const [file, text] of Object.entries(history)) writeFileSync(join(home, 'history', file), text);
    writeFileSync(join(home, 'slot1.state.json'), '\0\0\0');
    return { url: `${(await start(false, where, preload)).base}api/home/save/1`, home };
  }

  it('waits for a history file that another program holds, and does not offer an older game', async () => {
    // Only the disposable server sees this error, for the first two times it reads that file.
    const preload = join(dir, 'busy.cjs');
    writeFileSync(
      preload,
      `
      const fs = require('node:fs');
      const read = fs.readFileSync;
      let busy = 2;
      fs.readFileSync = (file, ...args) => {
        if (String(file).endsWith('slot1-20260102T000000Z.json') && busy-- > 0)
          throw Object.assign(new Error('resource busy'), { code: 'EBUSY' });
        return read(file, ...args);
      };
    `,
    );
    const history = {
      'slot1-20260101T000000Z.json': save({ day: 1 }),
      'slot1-20260102T000000Z.json': save({ day: 2 }),
    };
    const { url } = await damaged('damaged-busy', history, preload);
    for (let i = 0; i < 2; i++) expect((await fetch(url)).status).toBe(500);
    const r = await fetch(url);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(save({ day: 2 }));
  });

  it.each([
    ['a game begun after a deletion', 'slot1-20900101T000000Z-deleted.json', ['PUT'], 200],
    ['nothing after a deletion', 'slot1-20900101T000000Z.json', ['PUT', 'DELETE'], 404],
  ])('offers %s, also when the clock was ahead before', async (name, future, steps, status) => {
    const { url, home } = await damaged(`ahead-${status}`, { [future]: save({ day: 1 }) });
    // the slot starts empty, with only the name from the future in its history
    writeFileSync(join(home, 'slot1.state.json'), JSON.stringify({ revision: 'a'.repeat(32), text: null }));
    const ahead = new Date('2090-01-01T00:00:00Z');
    utimesSync(join(home, 'history', future), ahead, ahead);
    let revision = `"${'a'.repeat(32)}"`;
    for (const method of steps) {
      const body = method === 'PUT' ? save({ day: 5 }) : undefined;
      const r = await fetch(url, { method, headers: { 'If-Match': revision }, body });
      expect(r.status).toBe(200);
      revision = r.headers.get('etag')!;
    }
    writeFileSync(join(home, 'slot1.state.json'), '\0\0\0');
    const r = await fetch(url);
    expect(r.status, name).toBe(status);
    if (status === 200) expect(await r.text()).toBe(save({ day: 5 }));
  });

  it('offers the newest good history file, and the slot can be saved and deleted again', async () => {
    const { url, home } = await damaged('damaged-history', {
      'slot1-20260101T000000Z.json': save({ day: 1 }),
      'slot1-20260102T000000Z.json': save({ day: 2 }),
      'slot1-20260103T000000Z.json': '{half',
      'slot2-20260104T000000Z.json': save({ day: 9 }),
    });
    const r = await fetch(url);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(save({ day: 2 }));
    const revision = r.headers.get('etag')!;
    expect((await fetch(url)).headers.get('etag'), 'one revision, not a new one for each question').toBe(revision);
    const put = await fetch(url, { method: 'PUT', headers: { 'If-Match': revision }, body: save({ day: 3 }) });
    expect(put.status).toBe(200);
    expect(await (await fetch(url)).text()).toBe(save({ day: 3 }));
    const del = await fetch(url, { method: 'DELETE', headers: { 'If-Match': put.headers.get('etag')! } });
    expect(del.status).toBe(200);
    expect((await fetch(url)).status).toBe(404);
    const kept = readdirSync(home).filter((f) => f.startsWith('slot1.state.damaged-'));
    expect(kept).toHaveLength(1);
    expect(readFileSync(join(home, kept[0]!), 'utf8')).toBe('\0\0\0');
  });

  it('is an empty slot without a good history file, and does not bring a deleted game back', async () => {
    for (const [name, history] of [
      ['damaged-alone', {}],
      [
        'damaged-deleted',
        { 'slot1-20260101T000000Z.json': save({ day: 1 }), 'slot1-20260102T000000Z-deleted.json': save({ day: 2 }) },
      ],
    ] as const) {
      const { url, home } = await damaged(name, history);
      writeFileSync(join(home, 'slot1.json'), save({ day: 90 }));
      for (let i = 0; i < 2; i++) {
        const r = await fetch(url);
        expect(r.status, name).toBe(404);
        expect(r.headers.get('etag')).toBe('"empty"');
      }
      const put = await fetch(url, { method: 'PUT', headers: { 'If-Match': '"empty"' }, body: save({ day: 7 }) });
      expect(put.status).toBe(200);
      expect(await (await fetch(url)).text()).toBe(save({ day: 7 }));
    }
  });

  it('never replaces a newer game in the browser with the older history file', async () => {
    const where = join(dir, 'damaged-client');
    const server = await start(false, where);
    const url = `${server.base}api/home/save/1`;
    const realFetch = globalThis.fetch;
    const makeStorage = () => {
      const entries = new Map<string, string>();
      return {
        getItem: (key: string) => entries.get(key) ?? null,
        setItem: (key: string, value: string) => entries.set(key, String(value)),
        removeItem: (key: string) => entries.delete(key),
      };
    };
    const storage = makeStorage();
    const fetcher: typeof fetch = (input, init) => realFetch(new URL(String(input), server.base), init);
    const diskDay = async () => JSON.parse(await (await realFetch(url)).text()).day as number;
    try {
      vi.stubGlobal('localStorage', storage);
      vi.stubGlobal('sessionStorage', makeStorage());
      vi.stubGlobal('navigator', { webdriver: false, locks: undefined });
      vi.stubGlobal('fetch', fetcher);
      const net = await import('../src/game/net.ts');
      let client = await import('../src/game/save.ts');
      expect(await client.acquireSaveSession(1)).toBe(true);
      expect(await net.homeFetch(1)).toBeNull();
      client.prepareNewSave(1);
      client.beginSaveWriter(1);
      const game = newGame(content, { hero: 'bluey', seed: 71 });
      game.rt.mode = 'play';
      for (const day of [5, 6]) {
        game.s.day = day;
        expect(client.saveNow(game, true)).toBe(true);
        await vi.waitFor(async () => expect(await diskDay()).toBe(day));
      }
      // the history holds day 5 only: day 6 came within ten minutes
      const local = storage.getItem('ws_save_1')!;
      writeFileSync(join(where, 'home', 'slot1.state.json'), '{half');
      expect(await diskDay()).toBe(5);
      net.homeDrop();
      client.releaseSaveSession(1);

      vi.resetModules();
      vi.stubGlobal('sessionStorage', makeStorage());
      client = await import('../src/game/save.ts');
      expect(await client.takeBackHome(content)).toBe(0);
      expect(storage.getItem('ws_save_1')).toBe(local);
      // and the disk copy catches up again
      await vi.waitFor(async () => expect(await diskDay()).toBe(6));
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  }, 30000);
});

const texts = (folder: string) =>
  readdirSync(folder)
    .sort()
    .map((f) => readFileSync(join(folder, f), 'utf8'));

describe('home copy: what the history holds', () => {
  it('keeps the last copy of each of 14 days beside the newest 40', async () => {
    const where = join(dir, 'history-days');
    const history = join(where, 'home', 'history');
    mkdirSync(history, { recursive: true });
    const two = (i: number) => String(i).padStart(2, '0');
    const add = (at: string) => writeFileSync(join(history, `slot1-${at}Z.json`), save({ at }));
    for (let d = 1; d <= 20; d++) for (const hour of ['08', '20']) add(`202601${two(d)}T${hour}0000`);
    for (let m = 0; m < 45; m++) add(`20260201T10${two(m)}00`);
    const url = `${(await start(false, where)).base}api/home/save/1`;
    const put = await fetch(url, { method: 'PUT', headers: { 'If-Match': '"empty"' }, body: save({ day: 1 }) });
    expect(put.status).toBe(200);
    const files = readdirSync(history).sort();
    // today and 1 February are two of the 14 days, and all of the newest 40
    expect(files.filter((f) => f.startsWith('slot1-202601'))).toEqual(
      Array.from({ length: 12 }, (_, i) => `slot1-202601${two(9 + i)}T200000Z.json`),
    );
    expect(files).toHaveLength(12 + 40);
    expect(files).not.toContain('slot1-20260201T100500Z.json');
    expect(files).toContain('slot1-20260201T100600Z.json');
  });

  it('keeps the game that a new one replaces as it was at the end, and the new one at once', async () => {
    const where = join(dir, 'history-replaced');
    const history = join(where, 'home', 'history');
    const url = `${(await start(false, where)).base}api/home/save/1`;
    let revision = '"empty"';
    const send = async (method: string, body?: string) => {
      const r = await fetch(url, { method, headers: { 'If-Match': revision }, body });
      expect(r.status).toBe(200);
      revision = r.headers.get('etag')!;
    };
    const first = save({ day: 5, ticks: 9000 });
    const end = save({ day: 6, ticks: 9900 });
    const fresh = save({ day: 1, ticks: 10 });
    for (const body of [first, end, fresh, save({ day: 1, ticks: 20 })]) await send('PUT', body);
    expect(texts(history)).toEqual([first, end, fresh]);
    const replaced = () => readdirSync(history).filter((f) => f.endsWith('-replaced.json'));
    expect(replaced()).toHaveLength(1);
    // a game begun after a deletion has its first copy at once too
    await send('DELETE');
    const next = save({ day: 1, ticks: 3 });
    await send('PUT', next);
    expect(texts(history)).toEqual([first, end, fresh, save({ day: 1, ticks: 20 }), next]);
    // a long day with the new game does not push the end of the old one out
    const before = new Date(Date.now() - 20 * 60000);
    for (let i = 1; i <= 45; i++) {
      const file = join(history, `slot1-${historyStamp(Date.now() + i * 1000 * 60)}.json`);
      writeFileSync(file, save({ day: 1, ticks: 20 + i }));
      utimesSync(file, before, before);
    }
    await send('PUT', save({ day: 1, ticks: 99 }));
    expect(readdirSync(history).filter((f) => /Z\.json$/.test(f)).length).toBeLessThan(43);
    expect(replaced().map((f) => readFileSync(join(history, f), 'utf8'))).toEqual([end]);
  });
});

describe('home copy: the history when things go wrong', () => {
  it('still keeps a copy every ten minutes after the clock was set back', async () => {
    const where = join(dir, 'clock-back');
    const history = join(where, 'home', 'history');
    mkdirSync(history, { recursive: true });
    const ahead = new Date('2090-01-01T00:00:00Z');
    for (let i = 0; i < 40; i++) {
      const file = join(history, `slot1-${historyStamp(ahead.getTime() + i * 24 * 3600 * 1000)}.json`);
      writeFileSync(file, save({ old: i }));
      utimesSync(file, ahead, ahead);
    }
    const url = `${(await start(false, where)).base}api/home/save/1`;
    let revision = '"empty"';
    for (const day of [1, 2, 3]) {
      const r = await fetch(url, { method: 'PUT', headers: { 'If-Match': revision }, body: save({ day }) });
      expect(r.status).toBe(200);
      revision = r.headers.get('etag')!;
    }
    // one new copy for the three saves, named after the newest, so the thinning to 40 took the oldest instead
    const files = readdirSync(history).sort();
    expect(files).toHaveLength(40);
    expect(files.at(-1)).toBe('slot1-20900209T000001Z.json');
    expect(files.at(-2)).toBe('slot1-20900209T000000Z.json');
    expect(readFileSync(join(history, files.at(-1)!), 'utf8')).toBe(save({ day: 1 }));
  });

  it('counts days by the time of the files when the clock was ahead once', async () => {
    const where = join(dir, 'clock-ahead-once');
    const history = join(where, 'home', 'history');
    mkdirSync(history, { recursive: true });
    const now = Date.now();
    const day = 24 * 3600 * 1000;
    // every name follows the one from 2090 by a second; the files are from ten real days, eight on each
    for (let i = 0; i < 80; i++) {
      const file = join(history, `slot1-${historyStamp(Date.UTC(2090, 0, 1) + i * 1000)}.json`);
      const at = new Date(now - (10 - Math.floor(i / 8)) * day + (i % 8) * 1000);
      writeFileSync(file, save({ real: Math.floor(i / 8) }));
      utimesSync(file, at, at);
    }
    const url = `${(await start(false, where)).base}api/home/save/1`;
    const r = await fetch(url, { method: 'PUT', headers: { 'If-Match': '"empty"' }, body: save({ day: 1 }) });
    expect(r.status).toBe(200);
    const kept = new Set(texts(history).map((t) => (JSON.parse(t) as { real?: number }).real));
    for (let i = 0; i < 10; i++) expect(kept.has(i), `day ${i}`).toBe(true);
  });

  it('leaves no temporary file after a failed write, and removes old ones at a start', async () => {
    const where = join(dir, 'full-history');
    const home = join(where, 'home');
    mkdirSync(join(home, 'history'), { recursive: true });
    const old = [join(home, 'slot1.state.json.99.tmp'), join(home, 'history', 'slot2-20260101T000000Z.json.99.tmp')];
    for (const file of old) writeFileSync(file, 'half');
    // Only the disposable server sees this error: half of the file is written, then the disk is full.
    const preload = join(where, 'full.cjs');
    writeFileSync(
      preload,
      `
      const fs = require('node:fs');
      const write = fs.writeFileSync;
      fs.writeFileSync = (file, text, ...args) => {
        if (!String(file).endsWith('.tmp')) return write(file, text, ...args);
        write(file, text.slice(0, 5), ...args);
        throw Object.assign(new Error('No space left on device'), { code: 'ENOSPC' });
      };
    `,
    );
    const { base: full } = await start(false, where, preload);
    for (const file of old) expect(existsSync(file)).toBe(false);
    const put = await fetch(`${full}api/home/save/1`, {
      method: 'PUT',
      headers: { 'If-Match': '"empty"' },
      body: save({ day: 1 }),
    });
    expect(put.status).toBe(500);
    expect(readdirSync(join(home, 'history'))).toEqual([]);
    expect(readdirSync(home)).toEqual(['history']);
  });
});
