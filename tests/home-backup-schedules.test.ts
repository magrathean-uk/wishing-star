import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  };
}

type Put = { body: string; ifMatch: string };

function homeDisk() {
  let body: string | null = null;
  let etag = '"empty"';
  let serial = 0;
  const puts: Put[] = [];
  let delayFirstPut = false;
  let resolveFirstPut: ((response: Response) => void) | null = null;
  const fetch: typeof globalThis.fetch = (input, init = {}) => {
    if (new URL(String(input), 'http://local.test').pathname !== '/api/home/save/1') {
      return Promise.resolve(new Response('not found', { status: 404 }));
    }
    const method = (init.method ?? 'GET').toUpperCase();
    const match = new Headers(init.headers).get('If-Match') ?? '';
    const headers = { 'content-type': 'application/json', etag };
    if (method === 'GET') {
      return Promise.resolve(
        body === null
          ? new Response(JSON.stringify({ error: 'none' }), { status: 404, headers })
          : new Response(body, { status: 200, headers }),
      );
    }
    if (method === 'DELETE') {
      if (body === null || match !== etag) return Promise.resolve(new Response('{}', { status: 412, headers }));
      body = null;
      etag = `"deleted-${++serial}"`;
      return Promise.resolve(new Response('{}', { status: 200, headers: { etag } }));
    }
    if (method === 'PUT') {
      const save = typeof init.body === 'string' ? init.body : '';
      puts.push({ body: save, ifMatch: match });
      if (match !== etag) return Promise.resolve(new Response('{}', { status: 412, headers }));
      body = save;
      etag = `"saved-${++serial}"`;
      const accepted = new Response('{}', { status: 200, headers: { etag } });
      if (delayFirstPut && puts.length === 1) {
        return new Promise<Response>((resolve) => {
          resolveFirstPut = resolve;
        });
      }
      return Promise.resolve(accepted);
    }
    return Promise.resolve(new Response('{}', { status: 404, headers }));
  };
  return {
    fetch,
    puts,
    get body() {
      return body;
    },
    get etag() {
      return etag;
    },
    delayFirst() {
      delayFirstPut = true;
    },
    releaseFirst() {
      if (!resolveFirstPut) throw new Error('first PUT has not started');
      resolveFirstPut(new Response('{}', { status: 200, headers: { etag: '"saved-1"' } }));
      resolveFirstPut = null;
    },
  };
}

function installBrowser(store: ReturnType<typeof storage>, fetcher: typeof fetch): void {
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('navigator', { webdriver: false, locks: undefined });
  vi.stubGlobal('fetch', fetcher);
}

async function modules() {
  vi.resetModules();
  const net = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');
  return { net, save };
}

function game(day: number) {
  const value = newGame(content, { hero: 'bluey', seed: 71 });
  value.rt.mode = 'play';
  value.rt.cut = null;
  value.s.day = day;
  return value;
}

async function openEmptySlot(
  net: Awaited<ReturnType<typeof modules>>['net'],
  save: Awaited<ReturnType<typeof modules>>['save'],
) {
  expect(await save.acquireSaveSession(1), 'take the normal slot save session').toBe(true);
  expect(await net.homeFetch(1), 'confirmed empty server copy').toBeNull();
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
}

it('allows a new slot backup after delete and reload with a tombstone ETag', async () => {
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  let { net, save } = await modules();
  await openEmptySlot(net, save);
  expect(save.saveNow(game(5), true), 'save the first slot').toBe(true);
  await vi.waitFor(() => expect(disk.body && JSON.parse(disk.body).day).toBe(5));

  expect(await save.deleteSlot(1), 'delete the slot and retain its server tombstone').toBe(true);
  expect(store.getItem('ws_save_1')).toBeNull();
  const tombstone = disk.etag;
  expect(tombstone).toMatch(/deleted/);
  save.releaseSaveSession(1);

  ({ net, save } = await modules());
  await openEmptySlot(net, save);
  expect(save.saveNow(game(6), true), 'save the replacement game').toBe(true);
  expect(disk.puts, 'replacement game creates a home backup after the tombstone').toHaveLength(2);
  expect(JSON.parse(disk.puts[1]!.body).day).toBe(6);
  expect(disk.puts[1]!.ifMatch, 'replacement backup uses the confirmed tombstone revision').toBe(tombstone);
  await vi.waitFor(() => expect(disk.body && JSON.parse(disk.body).day).toBe(6));
});

it('does not resurrect a deleted slot from a legacy local save', async () => {
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  let { net, save } = await modules();
  await openEmptySlot(net, save);
  expect(save.saveNow(game(5), true), 'save the initial slot').toBe(true);
  await vi.waitFor(() => expect(disk.body && JSON.parse(disk.body).day).toBe(5));
  expect(await save.deleteSlot(1), 'delete the backed-up slot').toBe(true);
  expect(disk.body).toBeNull();
  save.releaseSaveSession(1);

  store.setItem('ws_save_1', serialize(game(5)));
  ({ net, save } = await modules());
  expect(await save.acquireSaveSession(1)).toBe(true);
  expect(await net.homeFetch(1), 'a tombstone beside legacy local progress is not an empty slot').toBeUndefined();
  const existing = save.loadSlot(content, 1, {}, false)!;
  save.beginSaveWriter(1);
  existing.s.day = 6;
  expect(save.saveNow(existing, true), 'local progress still saves').toBe(true);
  expect(disk.puts, 'legacy local progress cannot recreate the deleted server backup').toHaveLength(1);
  expect(disk.body).toBeNull();
});

it('backs up the latest of normal saves queued behind a delayed home PUT', async () => {
  const store = storage();
  const disk = homeDisk();
  disk.delayFirst();
  installBrowser(store, disk.fetch);
  const { net, save } = await modules();
  await openEmptySlot(net, save);

  expect(save.saveNow(game(2), true), 'first save starts the delayed PUT').toBe(true);
  expect(disk.puts).toHaveLength(1);
  expect(save.saveNow(game(3), true), 'second save queues behind the PUT').toBe(true);
  expect(save.saveNow(game(4), true), 'third save replaces the queued body with latest progress').toBe(true);
  disk.releaseFirst();

  await vi.waitFor(() => expect(disk.puts).toHaveLength(2));
  expect(JSON.parse(disk.puts[1]!.body).day, 'the delayed queue sends the newest game').toBe(4);
  expect(disk.puts[1]!.ifMatch, 'the second PUT uses the first PUT acknowledgement').toBe('"saved-1"');
  await vi.waitFor(() => expect(disk.body && JSON.parse(disk.body).day).toBe(4));
  expect(disk.puts.map((put) => JSON.parse(put.body).day)).toEqual([2, 4]);
});
