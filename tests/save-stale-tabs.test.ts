import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('refuses a stale tab save after a newer tab commits without a BroadcastChannel message', async () => {
  const first = newGame(content, { hero: 'koala', seed: 7 });
  first.s.day = 4;
  const values = new Map<string, string>([['ws_save_1', serialize(first)]]);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('navigator', { locks: undefined });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const newerTab = await import('../src/game/save.ts');
  vi.resetModules();
  const staleTab = await import('../src/game/save.ts');
  newerTab.useSlot(1);
  staleTab.useSlot(1);
  const newer = newerTab.loadSlot(content, 1, {}, false)!;
  const stale = staleTab.loadSlot(content, 1, {}, false)!;
  newer.s.day = 9;
  stale.s.day = 5;

  expect(newerTab.saveNow(newer, true)).toBe(true);
  expect(staleTab.saveNow(stale, true)).toBe(false);
  expect(staleTab.saveDeclined(stale)).toBe(true);
  expect(newerTab.saveDeclined(newer)).toBe(false);
  expect(JSON.parse(values.get('ws_save_1')!).day).toBe(9);
});

it('a cancelled operation cannot release the next owner lock', async () => {
  const held = new Map<string, () => void>();
  const locks = {
    request: async (_name: string, _options: LockOptions, callback: (lock: Lock | null) => Promise<void> | void) => {
      if (held.has(_name)) return callback(null);
      const marker = () => undefined;
      held.set(_name, marker);
      try {
        return await callback({} as Lock);
      } finally {
        if (held.get(_name) === marker) held.delete(_name);
      }
    },
  } as unknown as LockManager;
  const document = { title: 'Wishing Star', visibilityState: 'visible', addEventListener: vi.fn() };
  vi.stubGlobal('window', { document, addEventListener: vi.fn() });
  vi.stubGlobal('document', document);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('navigator', { locks });
  const { acquireSaveSessionLease, releaseSaveSession } = await import('../src/game/save.ts');

  const original = await acquireSaveSessionLease(1);
  const cancelledOperation = await acquireSaveSessionLease(1);
  expect(original).not.toBeNull();
  expect(cancelledOperation).not.toBeNull();
  releaseSaveSession(); // The account/session change released the old owner.
  await new Promise((resolve) => setTimeout(resolve, 0));

  const nextOwner = await acquireSaveSessionLease(1);
  expect(nextOwner).not.toBeNull();
  releaseSaveSession(cancelledOperation!);
  expect(held.size).toBe(1);

  releaseSaveSession(nextOwner!);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(held.size).toBe(0);
});

it.each([
  ['plays on without locks when the browser refuses the request', true],
  ['still says no when another tab holds the save', false],
])('%s', async (_name, refused) => {
  const locks = {
    request: async (_lock: string, _options: LockOptions, callback: (lock: Lock | null) => void) => {
      if (refused) throw new DOMException('Site data is blocked', 'SecurityError');
      callback(null);
    },
  } as unknown as LockManager;
  const document = { title: 'Wishing Star', visibilityState: 'visible', addEventListener: vi.fn() };
  const values = new Map<string, string>();
  vi.stubGlobal('window', { document, addEventListener: vi.fn() });
  vi.stubGlobal('document', document);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('navigator', { locks, webdriver: true });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const { acquireSaveSessionLease, prepareHomeSlotForContinue, prepareNewSave, saveNow } = await import(
    '../src/game/save.ts'
  );
  const lease = await acquireSaveSessionLease(1);
  prepareNewSave(1);
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.cut = null;
  if (refused) {
    expect(lease).toEqual({ key: 'ws_save_1', token: null });
    expect(await prepareHomeSlotForContinue(1, content, lease!)).toBe(true);
  } else expect(lease).toBeNull();
  expect(saveNow(g, true)).toBe(refused);
  expect(values.has('ws_save_1')).toBe(refused);
});

it('goes on saving after a refused lock is granted once and released', async () => {
  let refuse = true;
  const locks = {
    request: async (_lock: string, _options: LockOptions, callback: (lock: Lock | null) => Promise<void> | void) => {
      if (refuse) throw new DOMException('Site data is blocked', 'SecurityError');
      return callback({} as Lock);
    },
  } as unknown as LockManager;
  const document = { title: 'Wishing Star', visibilityState: 'visible', addEventListener: vi.fn() };
  const values = new Map<string, string>();
  vi.stubGlobal('window', { document, addEventListener: vi.fn() });
  vi.stubGlobal('document', document);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('navigator', { locks, webdriver: true });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const { acquireSaveSessionLease, prepareNewSave, releaseSaveSession, saveNow } = await import('../src/game/save.ts');
  expect(await acquireSaveSessionLease(1)).toEqual({ key: 'ws_save_1', token: null });
  prepareNewSave(1);
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.cut = null;
  expect(saveNow(g, true)).toBe(true);
  refuse = false;
  const granted = await acquireSaveSessionLease(1);
  expect(granted?.token).toBeTruthy();
  releaseSaveSession(granted!);
  g.s.day = 2;
  expect(saveNow(g, true)).toBe(true);
  expect(JSON.parse(values.get('ws_save_1')!).day).toBe(2);
});
