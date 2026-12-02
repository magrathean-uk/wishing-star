// Review sidequests-19: {aunty}'s lost post (find 3 parcels by the tree) and Pandy's deliveries (3 parcels given)
// open together. Parcels handed out by one quest must not count as the finds of the other, so both can be finished in
// either order and nobody is left a parcel short.
import { describe, expect, it } from 'vitest';
import { count } from '../src/core/cond.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { pickUpDrops } from '../src/core/hero.ts';
import { completeStep, pollQuests, questEvent, startQuest, talkTo } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import { cast } from '../src/core/talk.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const AUNTY = 'sq_aunty_letters';
const PANDY = 'sq_pandy_run';

const playing = (): Game => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  g.rt.spawnT = 1e9;
  return g;
};
const poll = (g: Game): void => {
  for (let i = 0; i < 5; i++) pollQuests(g);
};
/** End any talk at once, running what it was holding back (the hand-over itself). */
const endTalk = (g: Game): void => {
  const t = g.rt.talk;
  g.rt.talk = null;
  g.rt.mode = 'play';
  g.rt.q = [];
  t?.then?.();
};
const hand = (g: Game, who: string): void => {
  endTalk(g);
  expect(talkTo(g, cast(g, who))).toBe(true);
  endTalk(g);
};
/** She walks over the parcels lying on the ground, `n` of them. */
const pickParcels = (g: Game, n: number): void => {
  for (let k = 0; k < n; k++) {
    const d = g.s.drops.find((o) => o.id === 'parcel')!;
    expect(d).toBeTruthy();
    g.s.area = d.area;
    rebuildArea(g, d.area);
    // (one on blocked ground is first moved to the nearest open tile, so she steps onto where it now lies)
    for (let i = 0; i < 2 && g.s.drops.includes(d); i++) {
      g.s.x = d.x;
      g.s.y = d.y;
      pickUpDrops(g);
    }
    expect(g.s.drops.includes(d)).toBe(false);
  }
};
const auntyRound = (g: Game): void => {
  hand(g, 'chilli');
  hand(g, 'dad');
  questEvent(g, 'site', 'post_box');
  endTalk(g);
  expect(g.s.quests[AUNTY]!.step).toBe(g.c.quests[AUNTY]!.steps.length);
};
const pandyRound = (g: Game): void => {
  completeStep(g, PANDY);
  hand(g, 'mummy_pig');
  hand(g, 'coco');
  hand(g, 'bandit');
  expect(g.s.quests[PANDY]!.step).toBe(g.c.quests[PANDY]!.steps.length);
};

describe('two parcel quests at once', () => {
  it("Pandy's parcels do not count as {aunty}'s lost post", () => {
    const g = playing();
    startQuest(g, PANDY);
    startQuest(g, AUNTY);
    poll(g);
    expect(g.s.quests[AUNTY]!.step).toBe(0);
    pickParcels(g, 3);
    poll(g);
    expect(g.s.quests[AUNTY]!.step).toBe(1);
    expect(count(g, 'parcel')).toBe(6);
    auntyRound(g);
    pandyRound(g);
    expect(count(g, 'parcel')).toBe(0);
  });

  it('both finish when the deliveries come first', () => {
    const g = playing();
    startQuest(g, AUNTY);
    pickParcels(g, 1);
    startQuest(g, PANDY);
    poll(g);
    expect(g.s.quests[AUNTY]!.step).toBe(0);
    pandyRound(g);
    pickParcels(g, 2);
    poll(g);
    expect(g.s.quests[AUNTY]!.step).toBe(1);
    auntyRound(g);
    expect(count(g, 'parcel')).toBe(0);
  });
});
