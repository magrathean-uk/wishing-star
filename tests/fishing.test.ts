// Fishing (src/core/fishing.ts): it can never go wrong, so tapping too early costs nothing.
import { expect, it } from 'vitest';
import { stepFishing } from '../src/core/fishing.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

it('still gets a bite, and the fish, when she taps all the while', () => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'fishing';
  g.rt.fish = { st: 1, t: 3, fx: 80.5, fy: 80.5, fish: 'sardine' };
  let ripples = 0;
  // a tap every half second for four seconds
  for (let i = 1; i <= 240 && g.rt.fish.st === 1; i++) {
    g.ev.length = 0;
    stepFishing(g, i % 30 === 0, false, false);
    if (g.ev.some((e) => e.t === 'fx' && e.id === 'ripple')) ripples++;
  }
  expect(ripples).toBeGreaterThan(3);
  expect(g.rt.fish.st).toBe(2);
  stepFishing(g, true, false, false);
  expect(g.rt.fish.st).toBe(3);
  expect(g.s.counts.fish).toBe(1);
});
