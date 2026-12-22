// "Put a copy back" never goes over a game, or over a copy that cannot be opened, before she has said yes to the very
// game that is in the slot.
import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const saved = (day: number) => {
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.s.day = day;
  return serialize(g);
};

async function choosing(inSlot: string | null) {
  const values = new Map<string, string>();
  if (inSlot !== null) values.set('ws_save_2', inSlot);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  vi.stubGlobal('navigator', { webdriver: true });
  const file = saved(12);
  const input = { files: [{ text: async () => file }], click() {}, onchange() {}, oncancel() {} };
  vi.stubGlobal('document', { createElement: () => input });
  const { importSave } = await import('../src/game/save.ts');
  const put = (confirm: (text: string) => Promise<boolean>) => {
    const result = importSave(
      content,
      {},
      false,
      2,
      () => true,
      () => {},
      confirm,
    );
    input.onchange();
    return result;
  };
  return { values, file, put, day: () => JSON.parse(values.get('ws_save_2')!).day };
}

it('leaves every copy of the slot as it was on No', async () => {
  const { values, file, put } = await choosing(saved(5));
  const before = [...values];
  const confirm = vi.fn(async (_text: string) => false);
  expect(await put(confirm)).toBeNull();
  expect(confirm).toHaveBeenCalledExactlyOnceWith(file);
  expect([...values]).toEqual(before);
});

it('puts the copy in on Yes', async () => {
  const { put, day } = await choosing(saved(5));
  expect((await put(async () => true))?.s.day).toBe(12);
  expect(day()).toBe(12);
});

it('asks before it goes over a copy that cannot be opened, and not for an empty slot', async () => {
  const broken = await choosing('{not a game');
  const no = vi.fn(async (_text: string) => false);
  expect(await broken.put(no)).toBeNull();
  expect(no).toHaveBeenCalledOnce();
  expect(broken.values.get('ws_save_2')).toBe('{not a game');
  vi.resetModules();
  const empty = await choosing(null);
  const never = vi.fn(async (_text: string) => false);
  expect((await empty.put(never))?.s.day).toBe(12);
  expect(never).not.toHaveBeenCalled();
});

it('asks again when the game in the slot was saved while the question was up', async () => {
  const { values, put, day } = await choosing(saved(5));
  const answers = [true, false];
  const confirm = vi.fn(async (_text: string) => {
    if (answers.length === 2) values.set('ws_save_2', saved(6));
    return answers.shift()!;
  });
  expect(await put(confirm)).toBeNull();
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(day()).toBe(6);
});
