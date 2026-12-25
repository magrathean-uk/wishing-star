import { describe, expect, it } from 'vitest';
import { count } from '../src/core/cond.ts';
import { give } from '../src/core/bag.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { findTarget } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';

describe('emeralds sent in a letter', () => {
  for (const id of ['bandit_1', 'aunty_1'])
    it(`${id}: go into the purse, not into the bag`, () => {
      const g = newGame(content, { seed: 3, hero: 'ellie', xmas: true });
      const gift = content.letters[id]!.gift!.emerald!;
      g.s.inbox.push(id);
      const before = g.s.emeralds;
      step(g, { ...NO_INPUT, cmd: { c: 'read', letter: id } });
      expect(g.s.emeralds - before).toBe(gift);
      expect(count(g, 'emerald')).toBe(0);
      // the journal still gets its Emerald sticker, which only a letter brings
      expect(g.s.flags['had:emerald']).toBe(1);
    });
});

describe('seeds but no spade on Market Day', () => {
  it('the action button offers to plant and says that a spade is needed', () => {
    const g = newGame(content, { seed: 3, hero: 'ellie', xmas: true });
    for (const q of ['prologue', 'ch1', 'ch2', 'home1']) g.s.quests[q] = { step: 99, n: 0, done: true, day: 1 };
    g.s.quests.home2 = { step: 1, n: 0 };
    g.s.tracked = 'home2';
    give(g, 'wheat_seed', 6, true);
    const plot = content.areas.island!.places.plot_mid!;
    g.s.area = 'island';
    g.s.x = plot.x + 0.5;
    g.s.y = plot.y + 0.5;
    g.s.time = 100;
    rebuildArea(g, 'island');
    g.rt.cut = null;
    g.rt.talk = null;
    g.rt.q = [];
    g.rt.mode = 'play';
    for (let i = 0; i < 40; i++) step(g, NO_INPUT);
    expect(findTarget(g).hint).toBe('plant');
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.nudge).toMatch(/spade/);
  });
});
