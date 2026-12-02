// Review sidequests-21: Dad's fish board ticks every kind she has caught, in any order, and its quest steps (fb_*)
// agree with the ticks. A story step that asks for a fish still needs a fresh catch.
import { describe, expect, it } from 'vitest';
import { give } from '../src/core/bag.ts';
import { pollQuests, questEvent, startQuest } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const playing = (): Game => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  return g;
};
/** What fishing.ts does on a catch, then a few of the polls that run each second. */
const land = (g: Game, kind: string): void => {
  give(g, kind, 1);
  questEvent(g, 'fish', kind);
  for (let i = 0; i < 5; i++) pollQuests(g);
};

describe("Dad's fish board", () => {
  it('counts a fish she caught before the board asked for it', () => {
    const g = playing();
    startQuest(g, 'fb_1');
    land(g, 'trout');
    land(g, 'minnow');
    expect(g.s.stickers.trout).toBeTruthy();
    expect(g.s.quests.fb_1!.step).toBe(0);
    land(g, 'sardine');
    expect(g.s.quests.fb_1!.done).toBe(true);
  });

  it('counts fish caught before the board opened', () => {
    const g = playing();
    for (const kind of ['sardine', 'trout']) give(g, kind, 1);
    startQuest(g, 'fb_1');
    for (let i = 0; i < 5; i++) pollQuests(g);
    expect(g.s.quests.fb_1!.step).toBe(2);
    expect(g.s.quests.fb_1!.done).toBeFalsy();
  });

  it('leaves a story step that asks for a fish to a fresh catch', () => {
    const g = playing();
    const id = g.c.questOrder.find(
      (q) => !q.startsWith('fb_') && g.c.quests[q]!.steps.some((s) => s.t === 'fish' && s.kind),
    )!;
    const i = g.c.quests[id]!.steps.findIndex((s) => s.t === 'fish' && s.kind);
    const st = g.c.quests[id]!.steps[i]!;
    if (st.t !== 'fish') throw new Error('no fish step');
    give(g, st.kind!, 1);
    g.s.quests[id] = { step: i, n: 0 };
    for (let k = 0; k < 5; k++) pollQuests(g);
    expect(g.s.quests[id]!.step).toBe(i);
  });
});
