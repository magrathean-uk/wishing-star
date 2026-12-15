import { afterEach, expect, it, vi } from 'vitest';
import { content } from '../src/data/content.ts';
import { newGame } from '../src/core/state.ts';
import { serialize } from '../src/core/save.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function setup() {
  const values = new Map<string, string>();
  const store = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
    removeItem: (k: string) => values.delete(k),
  };
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('navigator', { webdriver: true });
  const save = await import('../src/game/save.ts');
  const g = newGame(content, { hero: 'bluey', seed: 42 });
  g.rt.cut = null;
  g.rt.mode = 'play';
  save.prepareNewSave(1);
  g.s.day = 2;
  expect(save.saveNow(g, true)).toBe(true);
  const other = newGame(content, { hero: 'koala', seed: 43 });
  other.s.day = 7;
  const old = serialize(other);
  store.setItem('ws_save_2', old);
  other.s.day = 12;
  const input = {
    files: [{ text: vi.fn(async () => serialize(other)) }],
    click: vi.fn(),
    onchange: () => {},
    oncancel: () => {},
  };
  vi.stubGlobal('document', { createElement: () => input });
  const restore = (alive = () => true) => save.importSave(content, {}, false, 2, alive, () => {});
  return { save, g, old, store, input, restore };
}

it('saves the active slot during selection, cancellation and a delayed import', async () => {
  const { save, g, old, store, input, restore } = await setup();
  const cancel = restore();
  g.s.day = 3;
  expect(save.saveOnLeave(g)).toBe(true);
  input.oncancel();
  expect(await cancel).toBeNull();
  expect(store.getItem('ws_save_2')).toBe(old);
  const result = restore();
  input.onchange();
  g.s.day = 4;
  expect(save.saveOnLeave(g)).toBe(true);
  expect((await result)?.s.day).toBe(12);
  expect(save.currentSlot()).toBe(1);
  expect(save.lastSlot()).toBe(1);
  vi.resetModules();
  const reopened = await import('../src/game/save.ts');
  expect(reopened.loadSlot(content, 1, {}, false)?.s.day).toBe(4);
  expect(reopened.loadSlot(content, 2, {}, false)?.s.day).toBe(12);
});

it('keeps the original after file failure, a late answer, another writer or quota denial', async () => {
  const { save, old, store, input, restore } = await setup();
  input.files[0]!.text.mockRejectedValueOnce(new Error('read denied'));
  const denied = restore();
  input.onchange();
  expect(await denied).toBeNull();
  let active = true;
  const late = restore(() => active);
  input.onchange();
  active = false;
  expect(await late).toBeNull();
  const competing = restore();
  store.setItem('ws_save_2', save.readSlot(1)!);
  input.onchange();
  expect(await competing).toBeNull();
  expect(save.readSlot(2)).toBe(save.readSlot(1));
  store.setItem('ws_save_2', old);
  const write = store.setItem;
  store.setItem = (key, value) => {
    if (key === 'ws_save_2') throw new Error('quota');
    write(key, value);
  };
  const full = restore();
  input.onchange();
  expect(await full).toBeNull();
  expect(save.readSlot(2)).toBe(old);
  expect(store.getItem('ws_save_2_tmp')).toBeNull();
});
