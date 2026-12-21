import { describe, expect, it } from 'vitest';
import { CHEST_SLOTS, give, makeRoom } from '../src/core/bag.ts';
import { load, serialize } from '../src/core/save.ts';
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
  it('uses an existing partial pile when the first spare stack cannot fit and keeps the hotbar', () => {
    const g = playing();
    g.s.chests = { test: Array.from({ length: CHEST_SLOTS }, () => ({ id: 'plank', n: 99 })) };
    g.s.chests.test![4]!.n = 91;
    g.s.bag = g.s.bag.map(() => ({ id: 'sand', n: 2 }));
    g.s.bag[0] = { id: 'plank', n: 6 };
    g.s.bag[11] = { id: 'plank', n: 10 };
    expect(makeRoom(g, 'apple')).toBe(false);
    expect(g.s.chests.test![4]!.n).toBe(91);
    g.s.bag[31] = { id: 'plank', n: 8 };
    give(g, 'apple');
    expect(g.s.bag[0]?.n).toBe(6);
    expect(g.s.bag[11]?.n).toBe(10);
    expect(g.s.bag[31]?.id).toBe('apple');
    expect(g.s.chests.test![4]!.n).toBe(99);
  });

  it('keeps a late prize in reach when the original chest and bag are both full', () => {
    const g = playing();
    const k = Object.keys(g.s.chests)[0]!;
    const chest = g.s.chests[k]!;
    const first = chest.map(() => ({ id: 'log', n: 99 }));
    g.s.chests[k] = first.slice();
    g.s.bag = g.s.bag.map(() => ({ id: 'sand', n: 5 }));
    g.s.shards = 3;
    give(g, 'toy_train');
    expect(g.s.drops).toHaveLength(0);
    expect(g.s.bag[8]?.id).toBe('toy_train');
    const saved = serialize(g);
    const back = load(content, saved);
    expect(back.s.chests[k]).toHaveLength(2 * CHEST_SLOTS);
    expect(back.s.chests[k]!.slice(0, CHEST_SLOTS)).toEqual(first);
    expect(back.s.chests[k]![48]).toEqual({ id: 'sand', n: 5 });
    g.s.shards = 7;
    run(g, { cmd: { c: 'chest', chest: k, from: 8, toChest: true } }, 1);
    expect(g.s.chests[k]).toHaveLength(3 * CHEST_SLOTS);
    expect(g.s.chests[k]![49]?.id).toBe('toy_train');
    run(g, { cmd: { c: 'slotMove', chest: k, from: 49, to: 142, fromChest: true, toChest: true } }, 1);
    run(g, { cmd: { c: 'chest', chest: k, from: 142, toChest: false } }, 1);
    expect(g.s.chests[k]![142]).toBeNull();
    expect(g.s.bag[8]?.id).toBe('toy_train');
  });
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
