import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const settle = () => vi.advanceTimersByTimeAsync(0);
const reply = (n: number) => Response.json({ ok: true, n });

function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function browser() {
  vi.useFakeTimers();
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const storage = new Map<string, string>();
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  vi.stubGlobal('fetch', fetch);
  const client = await import('../src/game/net.ts');
  client.net.on = true;
  client.restoreSession('p1', 'first');
  const ack = vi.fn();
  client.uploads.accepted = (n, id) => ack(n, id);
  return { ...client, fetch, win, doc, storage, ack };
}

it('retries the unchanged PUT on reconnect and acknowledges it while idle', async () => {
  const { upload, fetch, win, ack } = await browser();
  fetch.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(reply(1));
  upload(1, 'first save');
  await settle();
  expect(ack).not.toHaveBeenCalled();
  win.dispatchEvent(new Event('online'));
  await settle();
  expect(fetch.mock.calls.map(([, req]) => req.body)).toEqual(['first save', 'first save']);
  expect(ack.mock.calls).toEqual([[1, 'p1']]);
  await vi.advanceTimersByTimeAsync(60000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('backs off when idle, caps the delay and keeps the newest payload', async () => {
  const { upload, fetch, ack } = await browser();
  const attempts: number[] = [];
  fetch.mockImplementation(async () => {
    attempts.push(performance.now());
    return attempts.length === 7 ? reply(3) : new Response(null, { status: 503 });
  });
  upload(1, 'old save');
  await settle();
  upload(2, 'superseded');
  upload(3, 'newest');
  await vi.advanceTimersByTimeAsync(240000);
  expect(attempts.map((at, i) => at - (attempts[i - 1] ?? at))).toEqual([0, 5000, 10000, 20000, 40000, 60000, 60000]);
  expect(fetch.mock.calls.slice(1).every(([, req]) => req.body === 'newest')).toBe(true);
  expect(ack.mock.calls).toEqual([[3, 'p1']]);
});

it.each(['pagehide', 'visibilitychange'])('flushes the latest save on %s after the in-flight write', async (event) => {
  const { upload, fetch, win, doc, ack, onLeave } = await browser();
  const first = deferred();
  fetch.mockReturnValueOnce(first.promise).mockResolvedValueOnce(reply(3));
  upload(1, 'first');
  upload(2, 'old queue');
  onLeave.save = () => upload(3, 'last local write');
  doc.visibilityState = 'hidden';
  (event === 'pagehide' ? win : doc).dispatchEvent(new Event(event));
  expect(fetch).toHaveBeenCalledTimes(1);
  first.resolve(reply(1));
  await settle();
  expect(fetch.mock.calls.map(([, req]) => req.body)).toEqual(['first', 'last local write']);
  expect(ack.mock.calls).toEqual([
    [1, 'p1'],
    [3, 'p1'],
  ]);
});

it('retries unchanged Save now, retains local progress and pauses on conflict', async () => {
  const { fetch, storage, win, movedOn } = await browser();
  const { saveNow, usePlayer } = await import('../src/game/save.ts');
  usePlayer('p1');
  fetch
    .mockResolvedValueOnce(new Response(null, { status: 408 }))
    .mockResolvedValueOnce(Response.json({ n: 99 }, { status: 409 }));
  const game = newGame(content, { hero: 'koala', seed: 7 });
  game.rt.cut = null;
  expect(saveNow(game, true)).toBe(true);
  await settle();
  expect(saveNow(game, true)).toBe(true);
  await settle();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
  expect(storage.get('ws_pl_p1_fork')).toBe(storage.get('ws_pl_p1'));
  expect(storage.get('ws_pl_p1_base')).toBeUndefined();
  expect(movedOn()).toBe(true);
  game.s.emeralds++;
  saveNow(game, true);
  win.dispatchEvent(new Event('online'));
  await vi.advanceTimersByTimeAsync(120000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each([200, 401, 409, 503])('ignores a late %i after logout and a new login', async (status) => {
  const { upload, fetch, win, ack, movedOn, net, logout, restoreSession } = await browser();
  const first = deferred();
  fetch.mockReturnValueOnce(first.promise).mockResolvedValueOnce(reply(0)).mockResolvedValueOnce(reply(1));
  upload(1, 'first account');
  upload(2, 'first account queued');
  logout();
  restoreSession('p2', 'second');
  upload(1, 'second account');
  expect(fetch.mock.calls.filter(([, req]) => req.method === 'PUT')).toHaveLength(1);
  first.resolve(Response.json({ n: 1 }, { status }));
  await settle();
  win.dispatchEvent(new Event('online'));
  await vi.advanceTimersByTimeAsync(120000);
  expect(
    fetch.mock.calls
      .filter(([, req]) => req.method === 'PUT')
      .map(([, req]) => [req.body, new Headers(req.headers).get('Authorization')]),
  ).toEqual([
    ['first account', 'Bearer first'],
    ['second account', 'Bearer second'],
  ]);
  expect(ack.mock.calls).toEqual([[1, 'p2']]);
  expect(net.token).toBe('second');
  expect(movedOn()).toBe(false);
});

it.each([400, 401, 413])('leaves local progress alone and stops automatic retries for %i', async (status) => {
  const { upload, fetch, ack, net } = await browser();
  fetch.mockResolvedValue(new Response(null, { status }));
  upload(1, 'local game');
  await vi.advanceTimersByTimeAsync(240000);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(ack).not.toHaveBeenCalled();
  expect(net.token).toBe(status === 401 ? '' : 'first');
});

it('drops a scheduled retry across a renewed session for the same player', async () => {
  const { upload, fetch, win, ack, restoreSession } = await browser();
  fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
  upload(1, 'unacknowledged');
  await settle();
  restoreSession('p1', 'renewed');
  win.dispatchEvent(new Event('online'));
  await vi.advanceTimersByTimeAsync(120000);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(ack).not.toHaveBeenCalled();
});

it('does not give an old player’s local save to the newly authenticated player', async () => {
  const { fetch, restoreSession, storage } = await browser();
  const { usePlayer, saveNow } = await import('../src/game/save.ts');
  usePlayer('p1');
  restoreSession('p2', 'second');
  const game = newGame(content, { hero: 'koala', seed: 7 });
  game.rt.cut = null;
  expect(saveNow(game, true)).toBe(true);
  expect(storage.has('ws_pl_p1')).toBe(true);
  expect(storage.has('ws_pl_p2')).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

it('ignores an earlier conflict whose body arrives after restoring the same credentials', async () => {
  const { upload, fetch, restoreSession, movedOn, uploads } = await browser();
  const conflict = deferred();
  const json = vi.fn(() => conflict.promise.then((r) => r.json()));
  fetch.mockResolvedValueOnce({ status: 409, ok: false, json } as unknown as Response);
  uploads.movedOn = vi.fn();
  upload(1, 'old play');
  await settle();
  expect(json).toHaveBeenCalledOnce();
  restoreSession('p1', 'first');
  conflict.resolve(Response.json({ n: 7 }));
  await settle();
  expect(movedOn()).toBe(false);
  expect(uploads.movedOn).not.toHaveBeenCalled();
});

it('keeps a lost or mismatched acknowledgement pending with the original device and base', async () => {
  const { upload, fetch, ack, win } = await browser();
  fetch.mockResolvedValueOnce(reply(99)).mockResolvedValueOnce(reply(4));
  const body = JSON.stringify({ n: 4, dev: 'synthetic-device', base: 3, save: { day: 2 } });
  upload(4, body);
  await settle();
  expect(ack).not.toHaveBeenCalled();
  win.dispatchEvent(new Event('online'));
  await settle();
  expect(fetch.mock.calls.map(([, req]) => req.body)).toEqual([body, body]);
  expect(ack.mock.calls).toEqual([[4, 'p1']]);
});

it('preserves the new login in another tab when an earlier PUT returns 401', async () => {
  const { upload, fetch, storage, ack, net } = await browser();
  const first = deferred();
  fetch.mockReturnValueOnce(first.promise);
  upload(1, 'first account');
  storage.set('ws_player', 'p2');
  storage.set('ws_token', 'second');
  first.resolve(new Response(null, { status: 401 }));
  await settle();
  expect(net.token).toBe('');
  expect(storage.get('ws_player')).toBe('p2');
  expect(storage.get('ws_token')).toBe('second');
  expect(ack).not.toHaveBeenCalled();
});

it('only marks the latest local revision as synced', async () => {
  const { fetch, storage } = await browser();
  const { saveNow, usePlayer, playerSaveStatus } = await import('../src/game/save.ts');
  usePlayer('p1');
  expect(playerSaveStatus()).toBe('');
  const first = deferred();
  const latest = deferred();
  fetch.mockReturnValueOnce(first.promise).mockReturnValueOnce(latest.promise);
  const game = newGame(content, { hero: 'koala', seed: 7 });
  game.rt.cut = null;
  saveNow(game, true);
  game.s.emeralds++;
  saveNow(game, true);
  first.resolve(reply(1));
  await settle();
  expect(storage.get('ws_pl_p1_base')).toBe('1');
  expect(JSON.parse(storage.get('ws_pl_p1_base_revision')!).revision).toBe(
    JSON.parse(storage.get('ws_pl_p1_prev')!).__wsSave.id,
  );
  expect(playerSaveStatus()).toBe('pending');
  latest.resolve(reply(2));
  await settle();
  expect(playerSaveStatus()).toBe('synced');
});

it('does not overwrite another tab after loading a server-only checkpoint', async () => {
  const { fetch, storage } = await browser();
  const save = await import('../src/game/save.ts');
  const game = newGame(content, { hero: 'koala', seed: 7 });
  game.s.day = 4;
  save.usePlayer('p1');
  const write = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key === 'ws_pl_p1_tmp') throw new Error('QuotaExceededError');
    write(key, value);
  };
  fetch.mockResolvedValueOnce(Response.json({ n: 4, save: JSON.parse(serialize(game)) }));
  expect(await save.syncPlayer()).toBe('ok');
  const current = save.loadSlot(content, 1, {}, false)!;
  expect(current.s.day).toBe(4);
  expect(save.localSaveRetained()).toBe(false);
  localStorage.setItem = write;
  game.s.day = 9;
  const other = serialize(game);
  storage.set('ws_pl_p1', other);
  current.rt.cut = null;
  current.s.day = 5;
  fetch.mockClear();
  expect(save.saveNow(current, true)).toBe(false);
  expect(save.saveDeclined(current)).toBe(true);
  expect(storage.get('ws_pl_p1')).toBe(other);
  expect(fetch).not.toHaveBeenCalled();
  // With the browser back in its original state the same retry can succeed.
  storage.delete('ws_pl_p1');
  fetch.mockResolvedValueOnce(reply(5));
  expect(save.saveNow(current, true)).toBe(true);
  await settle();
  expect(JSON.parse(storage.get('ws_pl_p1')!).day).toBe(5);
  expect(save.localSaveRetained()).toBe(true);
  expect(save.playerSaveStatus()).toBe('synced');
});

it('uploads the newest hosted save when storage accepts the temp copy but refuses the main copy', async () => {
  const { fetch, storage } = await browser();
  const { saveNow, usePlayer, syncPlayer } = await import('../src/game/save.ts');
  const previous = newGame(content, { hero: 'koala', seed: 7 });
  previous.s.day = 4;
  storage.set('ws_pl_p1', serialize(previous));
  storage.set('ws_pl_p1_n', '4');
  storage.set('ws_pl_p1_base', '4');
  usePlayer('p1');
  fetch.mockResolvedValueOnce(Response.json({ n: 4, save: JSON.parse(serialize(previous)) }));
  expect(await syncPlayer()).toBe('ok');
  fetch.mockClear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === 'ws_pl_p1') throw new Error('QuotaExceededError');
      storage.set(key, value);
    },
    removeItem: (key: string) => storage.delete(key),
  });
  fetch.mockResolvedValueOnce(reply(5));
  const latest = newGame(content, { hero: 'koala', seed: 7 });
  latest.s.day = 9;
  latest.rt.cut = null;
  expect(saveNow(latest, true)).toBe(false);
  await settle();
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0]?.[1].method).toBe('PUT');
  const payload = JSON.parse(fetch.mock.calls[0]?.[1].body as string);
  expect(payload).toMatchObject({ n: 5, base: 4, save: { day: 9 } });
});

it('uploads the newest hosted save when local storage becomes unreadable after opening the save', async () => {
  const { fetch, storage } = await browser();
  const { saveNow, usePlayer, syncPlayer } = await import('../src/game/save.ts');
  const previous = newGame(content, { hero: 'koala', seed: 7 });
  previous.s.day = 4;
  storage.set('ws_pl_p1', serialize(previous));
  storage.set('ws_pl_p1_n', '4');
  storage.set('ws_pl_p1_base', '4');
  usePlayer('p1');
  fetch.mockResolvedValueOnce(Response.json({ n: 4, save: JSON.parse(serialize(previous)) }));
  expect(await syncPlayer()).toBe('ok');
  fetch.mockClear();
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('storage is unavailable');
    },
    setItem: () => {
      throw new Error('storage is unavailable');
    },
    removeItem: () => {
      throw new Error('storage is unavailable');
    },
  });
  fetch.mockResolvedValueOnce(reply(5));
  const latest = newGame(content, { hero: 'koala', seed: 7 });
  latest.s.day = 9;
  latest.rt.cut = null;
  expect(saveNow(latest, true)).toBe(false);
  await settle();
  expect(fetch).toHaveBeenCalledOnce();
  const payload = JSON.parse(fetch.mock.calls[0]?.[1].body as string);
  expect(payload).toMatchObject({ n: 5, base: 4, save: { day: 9 } });
});
