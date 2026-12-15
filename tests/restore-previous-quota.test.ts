import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('preserves the previous recovery copy when the imported main write fails', async () => {
  const game = newGame(content, { hero: 'bluey', seed: 42 });
  const original = serialize(game);
  game.s.day = 7;
  const imported = serialize(game);
  const entries = new Map([
    ['ws_save_2', original],
    ['ws_save_2_prev', 'older recovery copy'],
  ]);
  const store = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === 'ws_save_2') throw new Error('quota');
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  };
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('navigator', { webdriver: true });
  const input = { files: [{ text: async () => imported }], click() {}, onchange() {}, oncancel() {} };
  vi.stubGlobal('document', { createElement: () => input });
  const save = await import('../src/game/save.ts');
  const result = save.importSave(
    content,
    {},
    false,
    2,
    () => true,
    () => {},
  );
  input.onchange();
  expect(await result).toBeNull();
  expect(entries.get('ws_save_2')).toBe(original);
  expect(entries.get('ws_save_2_prev')).toBe('older recovery copy');
});
