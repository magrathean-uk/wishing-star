// The browser's store can be emptied or run full while a game is open. The game in memory is then the best copy left,
// so it has to be written again, but never over a slot that another tab changed or deleted.
import { afterEach, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function browser(withLocks: boolean) {
  const values = new Map<string, string>();
  const refused = new Set<string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (refused.has(key)) throw new Error('QuotaExceededError');
      values.set(key, value);
    },
    removeItem: (key: string) => values.delete(key),
  });
  const held = new Set<string>();
  const locks = {
    request: async (name: string, _options: LockOptions, callback: (lock: Lock | null) => Promise<void> | void) => {
      if (held.has(name)) return callback(null);
      held.add(name);
      try {
        return await callback({} as Lock);
      } finally {
        held.delete(name);
      }
    },
  } as unknown as LockManager;
  const document = { title: 'TEST saves', visibilityState: 'visible', addEventListener: vi.fn() };
  vi.stubGlobal('window', { document, addEventListener: vi.fn() });
  vi.stubGlobal('document', document);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('navigator', { webdriver: true, locks: withLocks ? locks : undefined });
  return { values, refused };
}

async function playing(day: number) {
  const save = await import('../src/game/save.ts');
  expect(await save.acquireSaveSession(1)).toBe(true);
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.s.day = day;
  expect(save.saveNow(g, true)).toBe(true);
  return { save, g };
}
const stored = (values: Map<string, string>) => JSON.parse(values.get('ws_save_1')!);

it('writes the open game again after the store is cleared, as a descendant of the last save', async () => {
  const { values } = browser(true);
  const { save, g } = await playing(5);
  const before = stored(values).__wsSave.id;
  values.clear();
  // nothing has changed since the last save, and still there is no copy left
  expect(save.saveNow(g, true)).toBe(true);
  expect(stored(values).day).toBe(5);
  expect(stored(values).__wsSave.parent).toBe(before);
  values.clear();
  g.s.day = 6;
  expect(save.saveNow(g, true)).toBe(true);
  expect(stored(values).day).toBe(6);
});

it('does not write into an emptied store without a Web Lock to prove the slot is its own', async () => {
  const { values } = browser(false);
  const { save, g } = await playing(5);
  values.clear();
  g.s.day = 6;
  expect(save.saveNow(g, true)).toBe(false);
  expect(save.saveDeclined(g)).toBe(true);
  expect(values.size).toBe(0);
});

it('lets no other tab delete the slot being played', async () => {
  const { values } = browser(true);
  await playing(5);
  vi.resetModules();
  const other = await import('../src/game/save.ts');
  expect(await other.deleteSlot(1)).toBe(false);
  expect(stored(values).day).toBe(5);
});

it('saves again once there is room, when an earlier try left its temporary copy behind', async () => {
  const { values, refused } = browser(false);
  const { save, g } = await playing(1);
  refused.add('ws_save_1');
  g.s.day = 2;
  expect(save.saveNow(g, true)).toBe(false);
  refused.add('ws_save_1_tmp');
  g.s.day = 3;
  expect(save.saveNow(g, true)).toBe(false);
  expect(JSON.parse(values.get('ws_save_1_tmp')!).day).toBe(2);
  refused.clear();
  g.s.day = 4;
  expect(save.saveNow(g, true)).toBe(true);
  expect(stored(values).day).toBe(4);
});
