import { createHash, webcrypto } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { immutableManifest } from '../tools/release/sw-manifest.ts';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const worker = readFileSync(new URL('../tools/release/asset-sw.js', import.meta.url), 'utf8');
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'ws-sw-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'assets', 'immutable'), { recursive: true });
  return dir;
}

describe('immutable asset manifest', () => {
  it('records only emitted hashed files and artwork verified against its filename', () => {
    const dir = fixture();
    const art = 'artwork';
    writeFileSync(join(dir, 'assets', 'immutable', `${hash(art)}.webp`), art);
    writeFileSync(join(dir, 'assets', 'immutable', 'mutable.webp'), 'mutable');
    const bundle = {
      'assets/index-ABCDEFGH.js': { type: 'chunk' as const, code: 'script' },
      'assets/style-ABCDEFGH.css': { type: 'asset' as const, source: 'styles' },
      'assets/foley-HGFEDCBA.mp3': { type: 'asset' as const, source: 'sprite' },
      'assets/unhashed.mp3': { type: 'asset' as const, source: 'skip' },
      'assets/data.json': { type: 'asset' as const, source: '{}' },
      'index.html': { type: 'asset' as const, source: '<html>' },
    };
    expect(immutableManifest(bundle, dir)).toEqual({
      [`assets/immutable/${hash(art)}.webp`]: { bytes: art.length, sha256: hash(art) },
      'assets/index-ABCDEFGH.js': { bytes: 6, sha256: hash('script') },
      'assets/style-ABCDEFGH.css': { bytes: 6, sha256: hash('styles') },
      'assets/foley-HGFEDCBA.mp3': { bytes: 6, sha256: hash('sprite') },
    });
    writeFileSync(join(dir, 'assets', 'immutable', `${hash('wrong')}.png`), 'different');
    expect(() => immutableManifest(bundle, dir)).toThrow('digest mismatch');
  });

  it('hashes final on-disk output when generated CSS changes after bundle generation', () => {
    const dir = fixture();
    const name = 'assets/style-ABCDEFGH.css';
    const beforeWrite = 'body { color: red }';
    const afterWrite = 'body{color:red}';
    const bundle = { [name]: { type: 'asset' as const, source: beforeWrite } };
    writeFileSync(join(dir, name), afterWrite);

    const manifest = immutableManifest(bundle, dir, (path) => readFileSync(join(dir, path)));

    expect(manifest[name]).toEqual({ bytes: Buffer.byteLength(afterWrite), sha256: hash(afterWrite) });
    expect(manifest[name]?.sha256).not.toBe(hash(beforeWrite));
  });

  it('changes the allowlist and digest when the art content changes', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'assets', 'immutable', `${hash('one')}.png`), 'one');
    const first = immutableManifest({}, dir);
    rmSync(join(dir, 'assets', 'immutable', `${hash('one')}.png`));
    writeFileSync(join(dir, 'assets', 'immutable', `${hash('two')}.png`), 'two');
    expect(immutableManifest({}, dir)).not.toEqual(first);
  });
});

function setup(manifest: Record<string, { bytes: number; sha256: string }>, scope = 'https://example.test/game/') {
  const stored = new Map<string, Response>();
  const network = new Map<string, string>();
  let calls = 0;
  let handler!: (event: any) => void;
  let broken = false;
  const cache = {
    match: async (request: Request) => stored.get(request.url)?.clone(),
    put: async (request: Request, response: Response) => {
      stored.set(request.url, response.clone());
    },
    keys: async () => [...stored.keys()].map((url) => new Request(url)),
    delete: async (request: Request) => stored.delete(request.url),
  };
  runInNewContext(worker.replace('__ASSET_MANIFEST__', JSON.stringify(manifest)), {
    self: { registration: { scope }, addEventListener: (_kind: string, fn: typeof handler) => (handler = fn) },
    caches: {
      open: async () => {
        if (broken) throw new Error('disabled');
        return cache;
      },
    },
    fetch: async (request: Request) => {
      calls++;
      return new Response(network.get(request.url) ?? 'missing', {
        status: network.has(request.url) ? 200 : 404,
      });
    },
    URL,
    Promise,
    Object,
    Array,
    Uint8Array,
    crypto: webcrypto,
  });
  async function request(url: string, init: RequestInit = {}) {
    let result: Promise<Response> | undefined;
    let done: Promise<unknown> | undefined;
    handler({
      request: new Request(url, init),
      respondWith(promise: Promise<Response>) {
        result = promise;
      },
      waitUntil(promise: Promise<unknown>) {
        done = promise;
      },
    });
    const response = result ? await result : undefined;
    if (done) await done;
    return response;
  }
  return { stored, network, request, calls: () => calls, breakStorage: () => (broken = true) };
}

describe('hosted worker routing and cache', () => {
  const path = 'assets/index-ABCDEFGH.js';
  const url = `https://example.test/game/${path}`;
  const manifest = { [path]: { bytes: 6, sha256: hash('script') } };

  it('caches lazily, verifies content, and serves a repeat visit', async () => {
    const h = setup(manifest);
    h.network.set(url, 'script');
    expect(h.stored.size).toBe(0);
    expect(await (await h.request(url))?.text()).toBe('script');
    expect(h.stored.size).toBe(1);
    h.network.set(url, 'wrong!');
    expect(await (await h.request(url))?.text()).toBe('script');
    expect(h.calls()).toBe(1);
  });

  it('bypasses API, personal data, mutable art, query aliases and credentials', async () => {
    const h = setup(manifest);
    for (const other of [
      'https://example.test/game/',
      'https://example.test/game/personal.json',
      'https://example.test/game/api/players',
      'https://example.test/game/assets/ground/island/n/0_0.webp',
      `${url}?v=1`,
      'https://elsewhere.test/game/assets/index-ABCDEFGH.js',
    ])
      expect(await h.request(other)).toBeUndefined();
    expect(await h.request(url, { method: 'POST' })).toBeUndefined();
    expect(await h.request(url, { credentials: 'include' })).toBeUndefined();
    expect(await h.request(url, { headers: { Authorization: 'Bearer sample' } })).toBeUndefined();
    expect(await h.request(url, { headers: { Range: 'bytes=0-1' } })).toBeUndefined();
    expect(await setup(manifest, 'https://example.test/elsewhere/').request(url)).toBeUndefined();
    expect(h.calls()).toBe(0);
  });

  it('does not cache an unexpected response or a failed response', async () => {
    const h = setup(manifest);
    h.network.set(url, 'wrong!');
    expect(await (await h.request(url))?.text()).toBe('wrong!');
    expect(h.stored.size).toBe(0);
    h.network.delete(url);
    expect((await h.request(url))?.status).toBe(404);
    expect(h.stored.size).toBe(0);
  });

  it('refuses a cached response from a different build at the same URL', async () => {
    const h = setup(manifest);
    h.stored.set(url, new Response('wrong!'));
    h.network.set(url, 'script');
    expect(await (await h.request(url))?.text()).toBe('script');
    expect(await h.stored.get(url)?.text()).toBe('script');
    expect(h.calls()).toBe(1);
  });

  it('continues from the network when cache storage is unavailable', async () => {
    const h = setup(manifest);
    h.breakStorage();
    h.network.set(url, 'script');
    expect(await (await h.request(url))?.text()).toBe('script');
    expect(h.stored.size).toBe(0);
  });

  it('bounds shared immutable storage without deleting caches on worker updates', async () => {
    const entries = Object.fromEntries(
      Array.from({ length: 35 }, (_, i) => [
        `assets/file-${String(i).padStart(8, '0')}.js`,
        { bytes: 1, sha256: hash('x') },
      ]),
    );
    const h = setup(entries);
    for (const name of Object.keys(entries)) {
      const address = `https://example.test/game/${name}`;
      h.network.set(address, 'x');
      await h.request(address);
    }
    expect(h.stored.size).toBe(32);
    expect(h.stored.has('https://example.test/game/assets/file-00000034.js')).toBe(true);
  });
});
