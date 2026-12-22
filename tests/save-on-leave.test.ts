// Issue 52: when the page is hidden or closed, the game being played is saved at once (not held back by a save a
// moment ago), never in a story scene or a talk, and its disk copy is sent straight away.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { stepFishing } from '../src/core/fishing.ts';
import { finish, startMini, winMini } from '../src/core/minigames.ts';
import { load } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game } from '../src/core/types.ts';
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
  g.s.emeralds = 3;
  // the line is out: what she did before the cast is kept, and the bite is not a catch
  expect(saveOnLeave(g)).toBe(true);
  const waiting = load(content, values.get('ws_save_1')!);
  expect(waiting.s.emeralds).toBe(3);
  expect(waiting.s.counts.fish ?? 0).toBe(0);
  expect(waiting.rt.fish).toBeNull();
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

it('keeps fishing on the autosave clock, and writes that save', async () => {
  const values = browser();
  const { autosave } = await import('../src/game/save.ts');
  const g = playing();
  g.rt.mode = 'fishing';
  g.rt.fish = { st: 1, t: 30, fx: 42.5, fy: 78.5, fish: 'pond_carp' };
  g.rt.saveT = 0.01;
  g.ev.length = 0;
  step(g, NO_INPUT);
  expect(g.rt.mode).toBe('fishing');
  expect(g.ev.filter((e) => e.t === 'save')).toHaveLength(1);
  expect(autosave(g)).toBe(true);
  expect(values.get('ws_save_1')).toBeDefined();
});

/** Past the start card, so the round is being played. */
const inRound = (g: Game, game: string, charge: 'free' | 'earned' | null = null) => {
  startMini(g, game, null, '', 0, charge);
  for (let i = 0; i < 30; i++) step(g, NO_INPUT);
  step(g, { ...NO_INPUT, act: true });
  expect(g.rt.mini?.st).toBe(1);
};
/** A loaded game in plain play, with any talk that greets her out of the way. */
const settled = (g: Game) => {
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.q = [];
  return g;
};

it('saves play from before a mini-game when the page goes in the middle of a round', async () => {
  const values = browser();
  const { saveNow, saveOnLeave } = await import('../src/game/save.ts');
  const g = settled(playing());
  g.s.emeralds = 12;
  inRound(g, 'race');
  expect(saveNow(g)).toBe(false);
  expect(saveOnLeave(g)).toBe(true);
  const saved = load(content, values.get('ws_save_1')!);
  expect(saved.s.emeralds).toBe(12);
  expect(saved.rt.mini).toBeNull();
  expect(saved.s.stars.race ?? 0).toBe(0);
});

it('gives back a claw go in the save of an unfinished round, once, and leaves the round alone', async () => {
  const values = browser();
  const { saveOnLeave } = await import('../src/game/save.ts');
  const g = settled(playing());
  g.s.flags.claw_free = 1;
  g.s.counts.clawGoes = 2;
  inRound(g, 'claw', 'earned');
  expect(g.s.counts.clawGoes).toBe(1);
  expect(saveOnLeave(g)).toBe(true);
  expect(load(content, values.get('ws_save_1')!).s.counts.clawGoes).toBe(2);
  expect(g.s.counts.clawGoes).toBe(1);
  // she comes back, plays on and wins: now the go is spent and the prize is hers
  winMini(g);
  expect(saveOnLeave(settled(g))).toBe(true);
  const won = load(content, values.get('ws_save_1')!);
  expect(won.s.counts.clawGoes).toBe(1);
  expect(won.s.counts.clawWon).toBe(1);
});

/** The first quest with a step that is this mini-game (or any but the claw), and which step it is. */
const questWith = (fits: (game: string) => boolean) => {
  for (const [id, def] of Object.entries(content.quests)) {
    const at = def.steps.findIndex((s) => s.t === 'mini' && fits(s.game));
    const s = def.steps[at];
    if (s?.t === 'mini') return { id, at, game: s.game };
  }
  throw new Error('no such quest');
};

it('keeps the stars from the result card, and the quest step can still be done, once', async () => {
  const values = browser();
  const { saveOnLeave } = await import('../src/game/save.ts');
  const { id, at, game } = questWith((name) => name !== 'claw');
  const g = settled(playing());
  g.s.quests[id] = { step: at, n: 0 };
  inRound(g, game);
  finish(g, g.rt.mini!, 3);
  expect(saveOnLeave(g)).toBe(true);
  const back = settled(load(content, values.get('ws_save_1')!));
  expect(back.s.stars[game]).toBe(3);
  expect(back.s.quests[id]).toMatchObject({ step: at, n: 0 });
  const tickets = () => back.s.bag.reduce((n, item) => n + (item?.id === 'ticket' ? item.n : 0), 0);
  const before = tickets();
  expect(before).toBeGreaterThan(0);
  inRound(back, game);
  finish(back, back.rt.mini!, 3);
  expect(tickets()).toBe(before);
  winMini(back);
  const quest = back.s.quests[id]!;
  expect(quest.done || quest.step > at).toBeTruthy();
});

it('does not save a claw prize whose quest step is still to be done', async () => {
  browser();
  const { saveOnLeave } = await import('../src/game/save.ts');
  const { id, at } = questWith((name) => name === 'claw');
  const g = settled(playing());
  g.s.quests[id] = { step: at, n: 0 };
  inRound(g, 'claw');
  finish(g, g.rt.mini!, 3);
  expect(saveOnLeave(g)).toBe(false);
});

it('asks for a save as soon as a finished mini-game closes', () => {
  const g = settled(playing());
  inRound(g, 'race');
  g.ev.length = 0;
  winMini(g);
  settled(g);
  step(g, NO_INPUT);
  expect(g.ev.some((e) => e.t === 'save')).toBe(true);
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
