// One game at a time in one browser: when another window starts a game, the older one stands down. If it owns its own
// slot, it keeps the play since its last autosave first, and it does not take the browser back by doing so.
import { afterEach, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function olderWindow(withLocks: boolean) {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const channel = { hear: (_data: unknown): void => undefined, said: [] as unknown[] };
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      set onmessage(listen: (event: { data: unknown }) => void) {
        channel.hear = (data) => listen({ data });
      }
      postMessage(data: unknown): void {
        channel.said.push(data);
      }
    },
  );
  const locks = {
    request: async (_name: string, _options: LockOptions, callback: (lock: Lock | null) => Promise<void> | void) =>
      callback({} as Lock),
  } as unknown as LockManager;
  const document = { title: 'TEST saves', visibilityState: 'visible', addEventListener: vi.fn() };
  const reload = vi.fn();
  vi.stubGlobal('location', { search: '', reload });
  vi.stubGlobal('window', { document, addEventListener: vi.fn() });
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', { webdriver: true, locks: withLocks ? locks : undefined });
  const { onLeave } = await import('../src/game/net.ts');
  const save = await import('../src/game/save.ts');
  expect(await save.acquireSaveSession(1)).toBe(true);
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.s.day = 2;
  onLeave.save = () => {
    save.saveOnLeave(g);
  };
  const day = () => (values.has('ws_save_1') ? JSON.parse(values.get('ws_save_1')!).day : null);
  return { save, g, channel, reload, day };
}

it('saves the open game, then stands down and saves no more', async () => {
  const { save, g, channel, reload, day } = await olderWindow(true);
  expect(save.saveNow(g, true)).toBe(true);
  expect(channel.said).toEqual(['mine']);
  g.s.day = 3;
  channel.hear('mine');
  expect(day()).toBe(3);
  expect(reload).toHaveBeenCalledOnce();
  g.s.day = 4;
  expect(save.saveNow(g, true)).toBe(false);
  expect(day()).toBe(3);
});

it('does not send the new window away when its first save is this one', async () => {
  const { channel, reload, day } = await olderWindow(true);
  channel.hear('mine');
  expect(day()).toBe(2);
  expect(channel.said).toEqual([]);
  expect(reload).toHaveBeenCalledOnce();
});

it('stands down without saving when it cannot prove the slot is its own', async () => {
  const { save, g, channel, reload, day } = await olderWindow(false);
  expect(save.saveNow(g, true)).toBe(true);
  g.s.day = 3;
  channel.hear('mine');
  expect(day()).toBe(2);
  expect(reload).toHaveBeenCalledOnce();
});
