import { afterEach, describe, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { seedHomeFrom } from '../src/game/save.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function storage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  };
}

function deferred() {
  let resolve!: (value: string | null) => void;
  const promise = new Promise<string | null>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const saved = (day: number) => {
  const g = newGame(content, { hero: 'ellie', seed: 7 });
  g.s.day = day;
  return serialize(g);
};
const game = saved(1);

/** The title's own restore, with a disk that holds a game for slot 1 only. The first answer waits for `ready`. */
async function restoring(ready: Promise<unknown> = Promise.resolve()) {
  const store = storage();
  vi.stubGlobal('localStorage', store);
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    if (!url.endsWith('home/save/1'))
      return Response.json({ error: 'none' }, { status: 404, headers: { etag: '"empty"' } });
    await ready;
    return new Response(game, { headers: { 'content-type': 'application/json', etag: '"one"' } });
  });
  vi.stubGlobal('fetch', fetch);
  vi.resetModules();
  const { takeBackHome } = await import('../src/game/save.ts');
  return { store, fetch, restored: takeBackHome(content) };
}

describe('home copy while another tab saves', () => {
  it.each(['ws_save_1', 'ws_save_1_tmp', 'ws_save_1_prev'])('keeps a newly written %s', async (key) => {
    const pending = deferred();
    const { store, fetch, restored } = await restoring(pending.promise);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    const newer = saved(9);
    store.setItem(key, newer);
    pending.resolve(null);
    expect(await restored).toBe(0);
    expect(store.getItem(key)).toBe(newer);
    if (key !== 'ws_save_1') expect(store.getItem('ws_save_1')).toBeNull();
  });

  it('restores into a slot that stays empty', async () => {
    const { store, restored } = await restoring();
    expect(await restored).toBe(1);
    expect(store.getItem('ws_save_1')).toBe(game);
  });

  it('does not upload a stale browser copy when it changes during the check', async () => {
    const store = storage();
    store.setItem('ws_save_1', 'old');
    const pending = deferred();
    const sends: string[] = [];
    const seeded = seedHomeFrom(
      store,
      () => pending.promise,
      (_n, json) => sends.push(json),
    );
    store.setItem('ws_save_1', 'new');
    pending.resolve(null);
    expect(await seeded).toEqual([]);
    expect(sends).toEqual([]);
  });

  it('does not seed after a failed disk request', async () => {
    const store = storage();
    store.setItem('ws_save_1', 'old');
    const sends: string[] = [];
    const seeded = await seedHomeFrom(
      store,
      () => Promise.reject(new Error('offline')),
      (_n, json) => sends.push(json),
    );
    expect(seeded).toEqual([]);
    expect(sends).toEqual([]);
  });

  it('seeds an unchanged browser copy only when the disk has none', async () => {
    const store = storage();
    store.setItem('ws_save_1', 'old');
    store.setItem('ws_save_2', 'other');
    const sends: Array<[number, string]> = [];
    const seeded = await seedHomeFrom(
      store,
      (n) => Promise.resolve(n === 1 ? null : 'existing'),
      (n, json) => sends.push([n, json]),
    );
    expect(seeded).toEqual([1]);
    expect(sends).toEqual([[1, 'old']]);
  });
});
