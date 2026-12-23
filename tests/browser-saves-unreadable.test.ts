// A slot this build cannot open: every copy of it can be taken out, and Delete clears it without throwing away a good
// game that only the disk or another tab still has.
import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const good = serialize(newGame(content, { hero: 'koala', seed: 7 }));

async function browser(entries: Record<string, string>, disk: string | null = null) {
  const values = new Map(Object.entries(entries));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  // Without a disk copy to ask, this is a test's browser: the home server is left alone.
  vi.stubGlobal('navigator', { webdriver: disk === null });
  const methods: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit = {}) => {
    methods.push(init.method ?? 'GET');
    return new Response(disk, { headers: { 'content-type': 'application/json', etag: '"one"' } });
  });
  return { values, methods, save: await import('../src/game/save.ts') };
}

it('finds every copy once, and clears them all on Delete', async () => {
  const { save, values } = await browser({
    ws_save_2: '{newest',
    ws_save_2_prev: '{older',
    ws_save_2_bad: '{older',
    ws_save_2_bad_2: '{oldest',
    ws_save_1: good,
  });
  expect(save.unreadableCopies(2)).toEqual(['{newest', '{older', '{oldest']);
  expect(save.unreadableCopies(1)).toEqual([]);
  expect(await save.deleteUnreadable(2)).toBe(true);
  expect([...values.keys()]).toEqual(['ws_save_1']);
});

it('clears copies kept aside when the game itself is gone', async () => {
  const { save, values } = await browser({ ws_save_2_bad: '{older' });
  expect(await save.deleteUnreadable(2)).toBe(true);
  expect(values.size).toBe(0);
});

it('deletes nothing when the slot has a game after all', async () => {
  const entries = { ws_save_2: good, ws_save_2_bad: '{older' };
  const { save, values } = await browser(entries);
  expect(await save.deleteUnreadable(2)).toBe(false);
  expect(Object.fromEntries(values)).toEqual(entries);
});

it('deletes nothing when the disk has a copy that opens', async () => {
  const { save, values, methods } = await browser({ ws_save_2: '{damaged' }, good);
  expect(await save.deleteUnreadable(2)).toBe('good');
  expect(values.get('ws_save_2')).toBe('{damaged');
  expect(methods).toEqual(['GET']);
});

it('hands out a kept-aside copy that opens again after an update, and does not delete it', async () => {
  const { save, values } = await browser({ ws_save_2: '{damaged', ws_save_2_bad: good });
  expect(save.unreadableCopies(2)).toEqual(['{damaged', good]);
  expect(await save.deleteUnreadable(2)).toBe(true);
  expect(Object.fromEntries(values)).toEqual({ ws_save_2_bad: good });
});
