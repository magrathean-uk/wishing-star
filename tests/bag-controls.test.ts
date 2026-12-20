import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game, Input } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const playing = (): Game => {
  const g = newGame(content, { seed: 3, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.card = null;
  return g;
};
const run = (g: Game, input: Partial<Input>, frames: number): void => {
  for (let i = 0; i < frames; i++) step(g, { ...NO_INPUT, ...input });
};

describe('bag and chest controls', () => {
  it('moves between chosen chest slots, swaps safely, and respects pins', () => {
    const g = playing();
    g.s.bag.fill(null);
    g.s.chests.test = Array(48).fill(null);
    g.s.bag[2] = { id: 'apple', n: 2 };
    g.s.chests.test[4] = { id: 'plank', n: 3 };
    run(g, { cmd: { c: 'slotMove', chest: 'test', from: 2, to: 4, fromChest: false, toChest: true } }, 1);
    expect(g.s.bag[2]).toEqual({ id: 'plank', n: 3 });
    expect(g.s.chests.test[4]).toEqual({ id: 'apple', n: 2 });
    run(g, { cmd: { c: 'pin', slot: 2 } }, 1);
    run(g, { cmd: { c: 'chest', chest: 'test', from: 2, toChest: true } }, 1);
    run(g, { cmd: { c: 'slotMove', chest: 'test', from: 4, to: 2, fromChest: true, toChest: false } }, 1);
    expect(g.s.bag[2]).toEqual({ id: 'plank', n: 3 });
    expect(g.s.chests.test[4]).toEqual({ id: 'apple', n: 2 });
    run(g, { cmd: { c: 'slotMove', chest: 'test', from: 4, to: 9, fromChest: true, toChest: true } }, 1);
    expect(g.s.chests.test[9]).toEqual({ id: 'apple', n: 2 });
    expect(g.s.chests.test[4]).toBeNull();
  });
  it('keeps the chest stack when quick transfer finds a full bag', () => {
    const g = playing();
    g.s.bag = g.s.bag.map(() => ({ id: 'plank', n: 99 }));
    g.s.chests.test = Array(48).fill(null);
    g.s.chests.test[0] = { id: 'apple', n: 4 };
    run(g, { cmd: { c: 'chest', chest: 'test', from: 0, toChest: false } }, 1);
    expect(g.s.chests.test[0]).toEqual({ id: 'apple', n: 4 });
    expect(g.s.bag.every((slot) => slot?.id === 'plank' && slot.n === 99)).toBe(true);
  });
});
