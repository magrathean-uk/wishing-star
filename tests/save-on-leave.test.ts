// Issue 52: when the page is hidden or closed, the game being played is saved at once (not held back by a save a
// moment ago), never in a story scene or a talk, and its disk copy is sent straight away.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { stepFishing } from '../src/core/fishing.ts';
import { load } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

// a clock well past the page's first moments, standing still: two saves in a row are "a moment apart"
beforeEach(() => {
  vi.spyOn(performance, 'now').mockReturnValue(1e6);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function browser() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  });
  return values;
}
const playing = () => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  return g;
};
const stored = (values: Map<string, string>) => JSON.parse(values.get('ws_save_1')!).emeralds as number;

it('saves play from just after an autosave, which an ordinary save would hold back', async () => {
  const values = browser();
  const { saveNow, saveOnLeave } = await import('../src/game/save.ts');
  const g = playing();
  expect(saveNow(g)).toBe(true);
  g.s.emeralds = 12;
  expect(saveNow(g)).toBe(false);
  expect(stored(values)).toBe(0);
  expect(saveOnLeave(g)).toBe(true);
  expect(stored(values)).toBe(12);
});

it('retains a landed fish and its quest count if the page closes during the catch animation', async () => {
  const values = browser();
  const { saveNow, saveOnLeave } = await import('../src/game/save.ts');
  const g = playing();
  g.s.quests.home4 = { step: 1, n: 1 };
  expect(saveNow(g)).toBe(true);
  g.rt.mode = 'fishing';
  g.rt.fish = { st: 2, t: 1, fx: 42.5, fy: 78.5, fish: 'pond_carp' };
  expect(saveOnLeave(g)).toBe(false);
  stepFishing(g, true, false, false);
  expect(g.rt.fish.st).toBe(3);
  expect(saveOnLeave(g)).toBe(true);
  const saved = load(content, values.get('ws_save_1')!);
  expect(saved.s.counts.fish).toBe(1);
  expect(saved.s.quests.home4?.n).toBe(2);
  expect(saved.s.bag.find((item) => item?.id === 'pond_carp')?.n).toBe(1);
  expect(saved.rt.fish).toBeNull();
});

it('keeps the save from before a story scene or a talk', async () => {
  const values = browser();
  const { saveNow, saveOnLeave } = await import('../src/game/save.ts');
  const g = playing();
  saveNow(g);
  g.s.emeralds = 12;
  g.rt.cut = { id: 'x' } as unknown as typeof g.rt.cut;
  expect(saveOnLeave(g)).toBe(false);
  g.rt.cut = null;
  g.rt.mode = 'talk';
  expect(saveOnLeave(g)).toBe(false);
  expect(stored(values)).toBe(0);
});

it('saves the game first when the page goes, then sends its disk copy at once', async () => {
  const listeners: Record<string, () => void> = {};
  const on = (type: string, fn: () => void) => void (listeners[type] = fn);
  vi.stubGlobal('window', { addEventListener: on });
  vi.stubGlobal('document', { title: 'Wishing Star', visibilityState: 'visible', addEventListener: on });
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      onmessage = null;
      postMessage(): void {}
    },
  );
  browser();
  const sent: { body: string; revision: string | null }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_u: string, init: RequestInit = {}) => {
      if (!init.method) {
        return new Response('{"error":"none"}', {
          status: 404,
          headers: { 'content-type': 'application/json', etag: '"empty"' },
        });
      }
      sent.push({ body: init.body as string, revision: new Headers(init.headers).get('If-Match') });
      return new Response('{"ok":true}', {
        headers: { 'content-type': 'application/json', etag: `"save-${sent.length}"` },
      });
    }),
  );
  const { homeFetch, onLeave } = await import('../src/game/net.ts');
  const { saveNow, saveOnLeave } = await import('../src/game/save.ts');
  await homeFetch(1);
  const g = playing();
  g.s.day = -1;
  saveNow(g);
  await new Promise((r) => setTimeout(r, 10));
  expect(sent.length).toBe(1);
  g.s.emeralds = 12;
  onLeave.save = () => saveOnLeave(g);
  listeners.pagehide!();
  await new Promise((r) => setTimeout(r, 10));
  expect(sent.length).toBe(2);
  expect(sent.map(({ revision }) => revision)).toEqual(['"empty"', '"save-1"']);
  expect(JSON.parse(sent[1]!.body).emeralds).toBe(12);
});
