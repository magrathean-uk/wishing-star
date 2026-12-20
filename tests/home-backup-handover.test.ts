import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  };
}

function homeDisk() {
  let body: string | null = null;
  let etag = '"empty"';
  let serial = 0;
  let loseNextPut = false;
  const calls: { method: string; match: string; body: string }[] = [];
  const fetch: typeof globalThis.fetch = async (_input, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const match = new Headers(init.headers).get('If-Match') ?? '';
    const sent = typeof init.body === 'string' ? init.body : '';
    calls.push({ method, match, body: sent });
    const headers = { 'content-type': 'application/json', etag };
    if (method === 'GET')
      return body === null
        ? new Response('{"error":"none"}', { status: 404, headers })
        : new Response(body, { status: 200, headers });
    if (method === 'DELETE') {
      if (match !== etag) return new Response('{}', { status: 412, headers });
      body = null;
      etag = `"deleted-${++serial}"`;
      return new Response('{}', { status: 200, headers: { etag } });
    }
    if (method === 'PUT') {
      if (match !== etag) return new Response('{}', { status: 412, headers });
      body = sent;
      etag = `"saved-${++serial}"`;
      const response = new Response('{}', { status: 200, headers: { etag } });
      if (loseNextPut) {
        loseNextPut = false;
        throw new Error('response lost after server commit');
      }
      return response;
    }
    return new Response('{}', { status: 404, headers });
  };
  return {
    fetch,
    calls,
    loseNextPut() {
      loseNextPut = true;
    },
    get body() {
      return body;
    },
    setBody(value: string | null) {
      body = value;
    },
    get etag() {
      return etag;
    },
  };
}

function game(day: number) {
  const g = newGame(content, { hero: 'bluey', seed: 71 });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.s.day = day;
  return g;
}

async function settle(): Promise<void> {
  // A lost response can require a conditional GET and a second PUT. Let the
  // whole promise chain settle without advancing any retry timer. The number
  // of microtasks taken by fetch differs between Node versions.
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
  else await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function installBrowser(store: ReturnType<typeof storage>, fetcher: typeof fetch): void {
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('navigator', { webdriver: false, locks: undefined });
  vi.stubGlobal('fetch', fetcher);
}

async function openEmpty(net: typeof import('../src/game/net.ts'), save: typeof import('../src/game/save.ts')) {
  expect(await save.acquireSaveSession(1)).toBe(true);
  expect(await net.homeFetch(1)).toBeNull();
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
}

it('keeps a deleted-slot base on a coalesced save until the home copy acknowledges it', async () => {
  vi.useFakeTimers();
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  const net = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');

  await openEmpty(net, save);
  expect(save.saveNow(game(5), true)).toBe(true);
  await settle();
  expect(JSON.parse(disk.body!).day).toBe(5);
  save.releaseSaveSession(1);

  expect(await save.deleteSlot(1)).toBe(true);
  expect(disk.body).toBeNull();
  expect(await save.acquireSaveSession(1)).toBe(true);
  expect(await net.homeFetch(1)).toBeNull();
  save.prepareNewSave(1);
  save.beginSaveWriter(1);

  await vi.advanceTimersByTimeAsync(1600);
  const replacement = game(5);
  expect(save.saveNow(replacement)).toBe(true);
  replacement.s.x += 1;
  await vi.advanceTimersByTimeAsync(1600);
  expect(save.saveNow(replacement)).toBe(true);
  net.homeFlush();
  await settle();

  expect(disk.body, 'the newest coalesced game should reach the disk copy').not.toBeNull();
  expect(JSON.parse(disk.body!).x).toBe(replacement.s.x);
  expect(disk.calls.filter((call) => call.method === 'PUT')).toHaveLength(2);
});

it('recovers a coalesced descendant when the first post-delete PUT committed but its response was lost', async () => {
  vi.useFakeTimers();
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  const net = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');

  await openEmpty(net, save);
  expect(save.saveNow(game(5), true)).toBe(true);
  await settle();
  save.releaseSaveSession(1);
  expect(await save.deleteSlot(1)).toBe(true);
  expect(await save.acquireSaveSession(1)).toBe(true);
  expect(await net.homeFetch(1)).toBeNull();
  save.prepareNewSave(1);
  save.beginSaveWriter(1);

  disk.loseNextPut();
  const replacement = game(5);
  expect(save.saveNow(replacement, true)).toBe(true);
  await settle();
  const acceptedButUnacknowledged = disk.body;
  expect(acceptedButUnacknowledged).not.toBeNull();
  expect(JSON.parse(acceptedButUnacknowledged!).__wsSave.emptyBase).toBe('"deleted-2"');

  replacement.s.x += 1;
  await vi.advanceTimersByTimeAsync(1600);
  expect(save.saveNow(replacement)).toBe(true);
  net.homeFlush();
  await settle();

  expect(
    JSON.parse(disk.body!).x,
    `the retry should advance the accepted ancestor: ${JSON.stringify(disk.calls)}`,
  ).toBe(replacement.s.x);
  expect(disk.calls.filter((call) => call.method === 'PUT').at(-1)?.match).toBe('"saved-3"');
});

it('recovers an ordinary accepted PUT when its response was lost and the next save gets a 412', async () => {
  vi.useFakeTimers();
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  const net = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');

  await openEmpty(net, save);
  disk.loseNextPut();
  const progress = game(3);
  expect(save.saveNow(progress, true)).toBe(true);
  await settle();
  expect(JSON.parse(disk.body!).day).toBe(3);

  progress.s.day = 4;
  await vi.advanceTimersByTimeAsync(1600);
  expect(save.saveNow(progress)).toBe(true);
  net.homeFlush();
  await settle();

  expect(JSON.parse(disk.body!).day).toBe(4);
  expect(disk.calls.filter((call) => call.method === 'PUT').at(-1)?.match).toBe('"saved-1"');
});

it('recovers the previous tab last write after offline saves rotate the writer', async () => {
  vi.useFakeTimers();
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  let net = await import('../src/game/net.ts');
  let save = await import('../src/game/save.ts');

  await openEmpty(net, save);
  const progress = game(1);
  expect(save.saveNow(progress, true)).toBe(true);
  await settle();
  const acknowledged = disk.body!;
  expect(JSON.parse(acknowledged).day).toBe(1);

  progress.s.day = 2;
  disk.loseNextPut();
  expect(save.saveNow(progress, true)).toBe(true);
  await settle();
  const acceptedButUnacknowledged = disk.body!;
  expect(JSON.parse(acceptedButUnacknowledged).day).toBe(2);
  expect(JSON.parse(store.getItem('ws_save_1_home')!).id).toBe(JSON.parse(acknowledged).__wsSave.id);
  const oldBuildU = JSON.parse(acceptedButUnacknowledged) as Record<string, unknown>;
  delete (oldBuildU.__wsSave as Record<string, unknown>).uploadRoot;
  const oldBuildBytes = JSON.stringify(oldBuildU);
  disk.setBody(oldBuildBytes);
  store.setItem('ws_save_1', oldBuildBytes);
  save.releaseSaveSession(1);

  let online = false;
  const offlineFetch: typeof fetch = async (input, init) => {
    if (!online) throw new Error('offline while opening Continue');
    return disk.fetch(input, init);
  };
  installBrowser(store, offlineFetch);
  vi.resetModules();
  net = await import('../src/game/net.ts');
  save = await import('../src/game/save.ts');
  expect(await save.acquireSaveSession(1)).toBe(true);
  const loaded = save.loadSlot(content, 1, {}, false)!;
  save.beginSaveWriter(1);
  loaded.s.day = 3;
  expect(save.saveNow(loaded, true)).toBe(true);
  await settle();
  loaded.s.day = 4;
  expect(save.saveNow(loaded, true)).toBe(true);
  await settle();
  expect(JSON.parse(store.getItem('ws_save_1')!).day).toBe(4);

  online = true;
  net.homeFlush();
  await settle();
  await vi.advanceTimersByTimeAsync(0);

  expect(JSON.parse(disk.body!).day, 'the newest offline save must advance the prior tab write').toBe(4);
  expect(disk.calls.filter((call) => call.method === 'PUT').at(-1)?.match).toBe('"saved-2"');
});

it('recognises a second lost acknowledgement after two offline writer handovers', async () => {
  vi.useFakeTimers();
  const store = storage();
  const disk = homeDisk();
  let online = true;
  const connection: typeof fetch = async (input, init) => {
    if (!online) throw new Error('offline');
    return disk.fetch(input, init);
  };
  installBrowser(store, connection);
  let net = await import('../src/game/net.ts');
  let save = await import('../src/game/save.ts');
  await openEmpty(net, save);
  const initial = game(1);
  expect(save.saveNow(initial, true)).toBe(true);
  await settle();
  disk.loseNextPut();
  initial.s.day = 2;
  expect(save.saveNow(initial, true)).toBe(true);
  await settle();
  expect(JSON.parse(disk.body!).day).toBe(2);
  for (const firstDay of [3, 6]) {
    online = false;
    save.releaseSaveSession(1);
    vi.clearAllTimers();
    vi.resetModules();
    installBrowser(store, connection);
    net = await import('../src/game/net.ts');
    save = await import('../src/game/save.ts');
    expect(await save.acquireSaveSession(1)).toBe(true);
    const loaded = save.loadSlot(content, 1, {}, false)!;
    expect(loaded.s.day).toBe(firstDay - 1);
    save.beginSaveWriter(1);
    const finalDay = firstDay === 3 ? 5 : 24;
    for (let d = firstDay; d <= finalDay; d++) {
      loaded.s.day = d;
      expect(save.saveNow(loaded, true)).toBe(true);
      await settle();
    }
    if (firstDay === 3) disk.loseNextPut();
    online = true;
    net.homeFlush();
    await settle();
    await vi.advanceTimersByTimeAsync(0);
    expect(JSON.parse(disk.body!).day).toBe(finalDay);
  }
  expect(net.homeNeedsHelp(1)).toBe(false);
});

it('does not rebase an ordinary sibling that only shares the acknowledged parent', async () => {
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  let net = await import('../src/game/net.ts');
  let save = await import('../src/game/save.ts');

  await openEmpty(net, save);
  const progress = game(1);
  expect(save.saveNow(progress, true)).toBe(true);
  await settle();
  const acknowledged = disk.body!;
  progress.s.day = 2;
  expect(save.saveNow(progress, true)).toBe(true);
  await settle();
  const authoritative = disk.body!;
  const parent = JSON.parse(acknowledged).__wsSave.id as string;
  const sibling = JSON.stringify({
    ...(JSON.parse(serialize(game(3))) as Record<string, unknown>),
    __wsSave: {
      id: 'ordinary-sibling',
      parent,
      anchor: parent,
      home: parent,
      emptyBase: '',
      writer: 'independent-writer',
      sequence: 1,
    },
  });
  store.setItem('ws_save_1', sibling);
  vi.resetModules();
  net = await import('../src/game/net.ts');
  save = await import('../src/game/save.ts');
  const putsBefore = disk.calls.filter((call) => call.method === 'PUT').length;

  expect(await net.homeFetch(1)).toBe(authoritative);
  net.homeSend(1, sibling, true);
  await settle();

  expect(disk.body).toBe(authoritative);
  expect(disk.calls.filter((call) => call.method === 'PUT')).toHaveLength(putsBefore);
  expect(net.homeNeedsHelp(1)).toBe(true);
});

it('retries the newest save when another save lands during conflict refresh', async () => {
  vi.useFakeTimers();
  const store = storage();
  const disk = homeDisk();
  let conflict = false;
  let postConflictGets = 0;
  let releaseRefresh!: () => void;
  let refreshHeld!: () => void;
  const refreshGate = new Promise<void>((resolve) => (releaseRefresh = resolve));
  const held = new Promise<void>((resolve) => (refreshHeld = resolve));
  const fetcher: typeof fetch = async (input, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const response = await disk.fetch(input, init);
    if (method === 'PUT' && response.status === 412) conflict = true;
    if (method === 'GET' && conflict && ++postConflictGets === 2) {
      refreshHeld();
      await refreshGate;
    }
    return response;
  };
  installBrowser(store, fetcher);
  const net = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');

  await openEmpty(net, save);
  expect(save.saveNow(game(5), true)).toBe(true);
  await settle();
  save.releaseSaveSession(1);
  expect(await save.deleteSlot(1)).toBe(true);
  expect(await save.acquireSaveSession(1)).toBe(true);
  expect(await net.homeFetch(1)).toBeNull();
  save.prepareNewSave(1);
  save.beginSaveWriter(1);

  disk.loseNextPut();
  const replacement = game(5);
  expect(save.saveNow(replacement, true)).toBe(true);
  await settle();
  replacement.s.x += 1;
  await vi.advanceTimersByTimeAsync(1600);
  expect(save.saveNow(replacement)).toBe(true);
  net.homeFlush();
  await held;

  replacement.s.x += 1;
  expect(save.saveNow(replacement, true)).toBe(true);
  const newest = store.getItem('ws_save_1')!;
  releaseRefresh();
  await vi.waitFor(() => expect(disk.body).toBe(newest));
  expect(JSON.parse(disk.body!).x).toBe(replacement.s.x);
  expect(disk.calls.filter((call) => call.method === 'PUT').at(-1)?.match).toBe('"saved-3"');
});

it('recovers an older build save through its retained marked predecessor after writer rotation', async () => {
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  let net = await import('../src/game/net.ts');
  let save = await import('../src/game/save.ts');
  await openEmpty(net, save);
  expect(save.saveNow(game(2), true)).toBe(true);
  await settle();
  save.releaseSaveSession(1);
  expect(await save.deleteSlot(1)).toBe(true);
  const deletion = disk.etag;

  const root = {
    ...(JSON.parse(serialize(game(7))) as Record<string, unknown>),
    __wsSave: {
      id: 'old-build-root',
      parent: '',
      anchor: '',
      home: '',
      emptyBase: deletion,
      emptyRoot: 'old-build-root',
      writer: 'old-writer',
      sequence: 1,
    },
  };
  const main = {
    ...(JSON.parse(serialize(game(8))) as Record<string, unknown>),
    __wsSave: {
      id: 'old-build-main',
      parent: 'old-build-root',
      anchor: 'old-build-root',
      home: '',
      emptyBase: '',
      writer: 'rotated-writer',
      sequence: 1,
    },
  };
  const current = JSON.stringify(main);
  store.setItem('ws_save_1', current);
  store.setItem('ws_save_1_prev', JSON.stringify(root));
  vi.resetModules();
  net = await import('../src/game/net.ts');
  save = await import('../src/game/save.ts');

  const lease = await save.acquireSaveSessionLease(1);
  expect(lease).not.toBeNull();
  expect(await save.prepareHomeSlotForContinue(1, content, lease!, () => true)).toBe(true);
  net.homeFlush();
  await settle();

  expect(disk.body, 'the current save should recover from its exact retained marked ancestor').toBe(current);
  expect(disk.calls.filter((call) => call.method === 'PUT').at(-1)?.match).toBe(deletion);
  expect(save.loadSlot(content, 1, {}, false)?.s.day).toBe(8);
  save.releaseSaveSession(lease!);
});

it('retries local-only Continue after a transient home request failure', async () => {
  const store = storage();
  const disk = homeDisk();
  let online = false;
  const fetcher: typeof fetch = async (input, init) => {
    if (!online) throw new Error('temporary home outage');
    return disk.fetch(input, init);
  };
  installBrowser(store, fetcher);
  const net = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');
  expect(await save.acquireSaveSession(1)).toBe(true);
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
  expect(save.saveNow(game(6), true)).toBe(true);
  await settle();
  expect(save.loadSlot(content, 1, {}, false)?.s.day).toBe(6);
  expect(disk.body).toBeNull();

  online = true;
  net.homeFlush();
  await vi.waitFor(() => expect(JSON.parse(disk.body!).day).toBe(6));
  expect(disk.calls.filter((call) => call.method === 'PUT').at(-1)?.match).toBe('"empty"');
});

it('releases both slots waiting under the same retry timer', async () => {
  vi.useFakeTimers();
  const store = storage();
  const slots = new Map<number, { body: string | null; etag: string; serial: number }>();
  const calls: { slot: number; method: string; match: string }[] = [];
  let online = false;
  const fetcher: typeof fetch = async (input, init = {}) => {
    if (!online) throw new Error('offline');
    const match = new URL(String(input), 'http://localhost').pathname.match(/home\/save\/(\d+)/);
    const n = Number(match?.[1]);
    const state = slots.get(n) ?? { body: null, etag: '"empty"', serial: 0 };
    slots.set(n, state);
    const method = (init.method ?? 'GET').toUpperCase();
    const header = new Headers(init.headers).get('If-Match') ?? '';
    calls.push({ slot: n, method, match: header });
    const headers = { 'content-type': 'application/json', etag: state.etag };
    if (method === 'GET')
      return state.body === null
        ? new Response('{"error":"none"}', { status: 404, headers })
        : new Response(state.body, { status: 200, headers });
    if (method === 'PUT') {
      if (header !== state.etag) return new Response('{}', { status: 412, headers });
      state.body = String(init.body ?? '');
      state.etag = `"saved-${n}-${++state.serial}"`;
      return new Response('{}', { status: 200, headers: { etag: state.etag } });
    }
    return new Response('{}', { status: 404, headers });
  };
  installBrowser(store, fetcher);
  const save = await import('../src/game/save.ts');

  expect(await save.acquireSaveSession(1)).toBe(true);
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
  expect(save.saveNow(game(1), true)).toBe(true);
  save.releaseSaveSession(1);
  expect(await save.acquireSaveSession(2)).toBe(true);
  save.prepareNewSave(2);
  save.beginSaveWriter(2);
  expect(save.saveNow(game(2), true)).toBe(true);
  save.releaseSaveSession(2);
  await settle();
  expect(calls).toHaveLength(0);

  online = true;
  await vi.advanceTimersByTimeAsync(40000);
  expect(JSON.parse(slots.get(1)?.body ?? 'null').day).toBe(1);
  expect(JSON.parse(slots.get(2)?.body ?? 'null').day).toBe(2);
  expect(
    calls
      .filter((call) => call.method === 'PUT')
      .map((call) => call.slot)
      .sort(),
  ).toEqual([1, 2]);
});

it('lets Continue wait for an in-flight seed save and reads the latest acknowledged bytes', async () => {
  const store = storage();
  const disk = homeDisk();
  let started!: () => void;
  let release!: () => void;
  const putStarted = new Promise<void>((resolve) => (started = resolve));
  const putGate = new Promise<void>((resolve) => (release = resolve));
  const fetcher: typeof fetch = async (input, init = {}) => {
    if ((init.method ?? 'GET').toUpperCase() === 'PUT') {
      started();
      await putGate;
    }
    return disk.fetch(input, init);
  };
  installBrowser(store, fetcher);
  const net = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');
  const seeded = game(9);
  store.setItem(
    'ws_save_1',
    JSON.stringify({
      ...(JSON.parse(serialize(seeded)) as Record<string, unknown>),
      __wsSave: {
        id: 'startup-seed',
        parent: '',
        anchor: '',
        home: '',
        emptyBase: '',
        writer: 'startup',
        sequence: 1,
      },
    }),
  );
  const lease = await save.acquireSaveSessionLease(1);
  expect(lease).not.toBeNull();
  const seededSlots = await save.seedHomeFrom(
    store,
    (n) => net.homeFetch(n, () => store.getItem(`ws_save_${n}`)),
    (n, json) => net.homeSend(n, json, true),
    [],
    () => true,
    (n, wanted, expected) => net.homePrepareReplace(n, wanted, expected),
  );
  expect(seededSlots).toEqual([1]);
  await putStarted;

  const continued = save.prepareHomeSlotForContinue(1, content, lease!, () => true);
  await new Promise((resolve) => setTimeout(resolve, 25));
  expect(disk.calls.filter((call) => call.method === 'GET')).toHaveLength(2);
  seeded.s.day = 10;
  save.beginSaveWriter(1);
  expect(save.saveNow(seeded, true)).toBe(true);

  release();
  expect(await continued).toBe(true);
  expect(JSON.parse(disk.body!).day).toBe(10);
  expect(save.loadSlot(content, 1, {}, false)?.s.day).toBe(10);
  save.releaseSaveSession(lease!);
});

it('does not reuse an earlier deletion base after the same slot is deleted again', async () => {
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  let net = await import('../src/game/net.ts');
  let save = await import('../src/game/save.ts');

  await openEmpty(net, save);
  expect(save.saveNow(game(5), true)).toBe(true);
  await settle();
  save.releaseSaveSession(1);
  expect(await save.deleteSlot(1)).toBe(true);
  expect(await save.acquireSaveSession(1)).toBe(true);
  expect(await net.homeFetch(1)).toBeNull();
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
  expect(save.saveNow(game(6), true)).toBe(true);
  await settle();
  const firstGeneration = disk.body!;
  expect(JSON.parse(firstGeneration).__wsSave.emptyBase).toBe('"deleted-2"');
  save.releaseSaveSession(1);

  expect(await save.deleteSlot(1)).toBe(true);
  expect(disk.body).toBeNull();
  store.setItem('ws_save_1', firstGeneration);
  vi.resetModules();
  net = await import('../src/game/net.ts');
  save = await import('../src/game/save.ts');
  const putsBefore = disk.calls.filter((call) => call.method === 'PUT').length;
  expect(await net.homeFetch(1), 'the prior deletion marker does not match the new tombstone').toBeUndefined();
  net.homeSend(1, firstGeneration, true);
  await settle();
  expect(disk.calls.filter((call) => call.method === 'PUT')).toHaveLength(putsBefore);
  expect(net.homeNeedsHelp(1)).toBe(true);
});

it('does not merge unrelated saves that only share a deletion marker', async () => {
  const store = storage();
  const disk = homeDisk();
  installBrowser(store, disk.fetch);
  let net = await import('../src/game/net.ts');
  let save = await import('../src/game/save.ts');
  await openEmpty(net, save);
  expect(save.saveNow(game(2), true)).toBe(true);
  await settle();
  save.releaseSaveSession(1);
  expect(await save.deleteSlot(1)).toBe(true);
  const deletion = disk.etag;
  expect(await save.acquireSaveSession(1)).toBe(true);
  expect(await net.homeFetch(1)).toBeNull();
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
  expect(save.saveNow(game(7), true)).toBe(true);
  await settle();
  const authoritative = disk.body!;
  const unrelated = JSON.stringify({
    ...(JSON.parse(serialize(game(8))) as Record<string, unknown>),
    __wsSave: {
      id: 'unrelated-root',
      parent: '',
      anchor: '',
      home: '',
      emptyBase: deletion,
      emptyRoot: 'unrelated-root',
      writer: 'other-writer',
      sequence: 1,
    },
  });
  save.releaseSaveSession(1);
  store.setItem('ws_save_1', unrelated);
  vi.resetModules();
  net = await import('../src/game/net.ts');
  save = await import('../src/game/save.ts');
  const putsBefore = disk.calls.filter((call) => call.method === 'PUT').length;

  expect(await net.homeFetch(1)).toBe(authoritative);
  net.homeSend(1, unrelated, true);
  await settle();

  expect(disk.body).toBe(authoritative);
  expect(disk.calls.filter((call) => call.method === 'PUT')).toHaveLength(putsBefore);
  expect(net.homeNeedsHelp(1)).toBe(true);
});

it('reconciles the owned slot against a newer server save and refreshes a cached ETag', async () => {
  let allowLock = true;
  const store = storage();
  const disk = homeDisk();
  const values = {
    getItem: store.getItem,
    setItem: store.setItem,
    removeItem: store.removeItem,
  };
  const locks = {
    request: (_name: string, _options: unknown, callback: (lock: Lock | null) => unknown) =>
      Promise.resolve(callback(allowLock ? ({} as Lock) : null)),
  } as unknown as LockManager;
  const document = { title: 'Wishing Star', visibilityState: 'hidden', addEventListener: () => undefined };
  vi.stubGlobal('localStorage', values);
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('navigator', { webdriver: false, locks });
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', { document, addEventListener: () => undefined });
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      postMessage(): void {}
    },
  );
  vi.stubGlobal('fetch', disk.fetch);

  const oldNet = await import('../src/game/net.ts');
  const oldSave = await import('../src/game/save.ts');
  await openEmpty(oldNet, oldSave);
  expect(oldSave.saveNow(game(3), true)).toBe(true);
  await vi.waitFor(() => expect(JSON.parse(disk.body!).day).toBe(3));
  const olderLocal = store.getItem('ws_save_1')!;
  oldSave.releaseSaveSession(1);

  vi.resetModules();
  let { homeFetch } = await import('../src/game/net.ts');
  expect(await homeFetch(1)).toBe(olderLocal);
  const tabCalls = disk.calls.length;

  const ownerGame = oldSave.loadSlot(content, 1, {}, false)!;
  await oldSave.acquireSaveSession(1);
  oldSave.beginSaveWriter(1);
  ownerGame.s.day = 4;
  expect(oldSave.saveNow(ownerGame, true)).toBe(true);
  await vi.waitFor(() => expect(JSON.parse(disk.body!).day).toBe(4));
  const authoritative = store.getItem('ws_save_1')!;
  const newerEtag = disk.etag;
  store.setItem('ws_save_1', olderLocal);
  store.removeItem('ws_save_1_tmp');
  store.removeItem('ws_save_1_prev');

  ({ homeFetch } = await import('../src/game/net.ts'));
  const { takeBackHome, acquireSaveSessionLease, releaseSaveSession, beginSaveWriter, loadSlot, saveNow } =
    await import('../src/game/save.ts');
  allowLock = false;
  const beforeDenied = disk.calls.length;
  expect(await takeBackHome(content)).toBe(0);
  expect(disk.calls.length, 'a denied title slot must not contact the server').toBe(beforeDenied);

  allowLock = true;
  const owned = await acquireSaveSessionLease(1);
  expect(owned).not.toBeNull();
  const { prepareHomeSlotForContinue } = await import('../src/game/save.ts');
  expect(await prepareHomeSlotForContinue(1, content, owned!, () => true)).toBe(true);
  expect(store.getItem('ws_save_1')).toBe(authoritative);
  const continued = loadSlot(content, 1, {}, false)!;
  expect(continued.s.day).toBe(4);
  beginSaveWriter(1);
  continued.s.day = 5;
  expect(saveNow(continued, true)).toBe(true);
  await vi.waitFor(() => expect(JSON.parse(disk.body!).day).toBe(5));
  expect(disk.calls.filter((call) => call.method === 'PUT').at(-1)?.match).toBe(newerEtag);
  releaseSaveSession(owned!);
  expect(tabCalls).toBeGreaterThan(0);
});

it('keeps the local game playable offline and does not install a response after Continue was cancelled', async () => {
  const store = storage({ ws_save_1: serialize(game(6)) });
  installBrowser(store, async () => {
    throw new Error('offline');
  });
  const { acquireSaveSessionLease, prepareHomeSlotForContinue, loadSlot } = await import('../src/game/save.ts');
  const owned = await acquireSaveSessionLease(1);
  expect(owned).not.toBeNull();
  expect(await prepareHomeSlotForContinue(1, content, owned!, () => true)).toBe(true);
  expect(loadSlot(content, 1, {}, false)?.s.day).toBe(6);

  vi.resetModules();
  const document = { title: 'Wishing Star', visibilityState: 'hidden', addEventListener: () => undefined };
  const locks = {
    request: (_name: string, _options: unknown, callback: (lock: Lock | null) => unknown) =>
      Promise.resolve(callback({} as Lock)),
  } as unknown as LockManager;
  vi.stubGlobal('navigator', { webdriver: false, locks });
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', { document, addEventListener: () => undefined });
  const cancellationSave = await import('../src/game/save.ts');
  const cancellationNet = await import('../src/game/net.ts');
  const cancellationLease = await cancellationSave.acquireSaveSessionLease(1);
  expect(cancellationLease).not.toBeNull();
  const finishes: ((response: Response) => void)[] = [];
  const methods: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      methods.push(init?.method ?? 'GET');
      return new Promise<Response>((resolve) => finishes.push(resolve));
    }),
  );
  let alive = true;
  const pending = cancellationSave.prepareHomeSlotForContinue(1, content, cancellationLease!, () => alive);
  await vi.waitFor(() => expect(finishes).toHaveLength(1));
  alive = false;
  finishes[0]!(
    new Response(store.getItem('ws_save_1')!, {
      status: 200,
      headers: { 'content-type': 'application/json', etag: '"new"' },
    }),
  );
  expect(await pending).toBe(false);
  expect(store.getItem('ws_save_1')).toBe(serialize(game(6)));
  expect(cancellationNet.homeNeedsHelp(1)).toBe(false);
  cancellationSave.releaseSaveSession(cancellationLease!);

  alive = true;
  const nextLease = await cancellationSave.acquireSaveSessionLease(1);
  expect(nextLease).not.toBeNull();
  const released = cancellationSave.prepareHomeSlotForContinue(1, content, nextLease!, () => alive);
  await vi.waitFor(() => expect(finishes).toHaveLength(2));
  cancellationSave.releaseSaveSession(nextLease!);
  finishes[1]!(
    new Response(serialize(game(10)), { status: 200, headers: { 'content-type': 'application/json', etag: '"next"' } }),
  );
  expect(await released).toBe(false);
  expect(store.getItem('ws_save_1')).toBe(serialize(game(6)));
  expect(cancellationNet.homeNeedsHelp(1)).toBe(false);
  cancellationNet.homeSend(1, store.getItem('ws_save_1')!, true);
  await vi.waitFor(() => expect(finishes).toHaveLength(3));
  expect(methods[2], 'the next session must fetch a fresh ETag, not reuse either cancelled response').toBe('GET');
});
