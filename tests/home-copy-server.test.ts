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
    process.execPath,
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

  it('refuses what is not a save, a bad slot and a body over 1 MB, and keeps the old copy', async () => {
    const before = await (await get(1)).text();
    expect((await put(1, 'not json')).status).toBe(400);
    expect((await put(1, '[1,2]')).status).toBe(400);
    expect((await put(1, JSON.stringify({ hero: 'ellie' }))).status).toBe(400);
    expect((await put(1, JSON.stringify({ v: '3' }))).status).toBe(400);
    expect((await put(4, save())).status).toBe(404);
    expect((await put(0, save())).status).toBe(404);
    expect((await put('x', save())).status).toBe(404);
    const big = save({ pad: 'x'.repeat(1024 * 1024) });
    expect((await put(1, big)).status).toBe(413);
    // just under the limit goes in
    const ok = save({ pad: 'x'.repeat(1024 * 1024 - 100) });
    expect((await put(3, ok)).status).toBe(200);
    expect(await (await get(1)).text()).toBe(before);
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

  it('does not commit deletion when its recovery history cannot be written', async () => {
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
  });

  it('keeps a legacy save if state commit fails, and refuses corrupt state instead of falling back', async () => {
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
    writeFileSync(join(home, 'slot1.state.json'), '{broken');
    expect((await fetch(url)).status).toBe(500);
    writeFileSync(join(home, 'slot1.state.json'), JSON.stringify({ revision: 'a'.repeat(32), text: 'broken' }));
    expect((await fetch(url)).status).toBe(500);
    expect(readFileSync(join(home, 'slot1.json'), 'utf8')).toBe(old);
  });
});
