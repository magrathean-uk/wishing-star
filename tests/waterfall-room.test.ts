// The cave behind the waterfall has the Mine's letter on the map for its tune and its light, but it is not the Mine: its
// own name shows, and the Mine sticker comes from a level of the Mine (src/core/island.ts).
import { describe, expect, it } from 'vitest';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { regionHere, stepIsland, titleHere } from '../src/core/island.ts';
import { load, serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

/** Nothing else has the screen (a talk or a scene that waits does not start). */
const play = (g: Game): Game => {
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.card = null;
  g.rt.q = [];
  return g;
};
const fresh = (): Game => {
  const g = play(newGame(content, { seed: 7, hero: 'ellie' }));
  for (const id in g.s.quests) g.s.quests[id]!.done = true;
  g.s.tracked = null;
  return g;
};
const reload = (g: Game): Game => play(load(content, serialize(g)));
/** She walks in, and the rules look at where she is. */
const visit = (g: Game, area: 'cave' | 'mine1'): void => {
  if (area === 'cave') enterArea(g, 'cave', 5.5, 6.5, 'up');
  else enterArea(g, 'mine1', 4.5, 3.5, 'down');
  g.rt.tick = 0;
  stepIsland(g);
};
const has = (g: Game, id: string): boolean => !!g.s.places[id] && !!g.s.stickers[`place_${id}`];

describe('the cave behind the waterfall and the Mine', () => {
  it('are two places when she finds the cave first', () => {
    let g = fresh();
    visit(g, 'cave');
    expect(titleHere(g).name).toBe('Behind the waterfall');
    expect(has(g, 'cave')).toBe(true);
    expect(has(g, 'mine')).toBe(false);
    g = reload(g);
    stepIsland(g);
    expect(has(g, 'mine')).toBe(false);
    visit(g, 'mine1');
    expect(titleHere(g).name).toBe(content.regions.mine!.name);
    expect(has(g, 'mine')).toBe(true);
    g = reload(g);
    expect(has(g, 'cave')).toBe(true);
    expect(has(g, 'mine')).toBe(true);
  });

  it('are two places when she finds the Mine first', () => {
    let g = fresh();
    visit(g, 'mine1');
    expect(has(g, 'mine')).toBe(true);
    expect(has(g, 'cave')).toBe(false);
    const { key } = titleHere(g);
    g = reload(g);
    visit(g, 'cave');
    // another key: the title changes from one to the other
    expect(titleHere(g).key).not.toBe(key);
    expect(has(g, 'cave')).toBe(true);
    expect(has(g, 'mine')).toBe(true);
  });

  it('leave a sticker she already has, and the region of the cave, as they were', () => {
    let g = fresh();
    g.s.places.mine = 1;
    g.s.stickers.place_mine = 1;
    g = reload(g);
    visit(g, 'cave');
    expect(has(g, 'mine')).toBe(true);
    expect(regionHere(g)).toBe('mine');
  });

  it('still lets her open the chest and walk out', () => {
    const g = fresh();
    enterArea(g, 'cave', 5.5, 3.5, 'up');
    for (let i = 0; i < 30; i++) step(play(g), NO_INPUT);
    expect(findTarget(g).obj?.id).toBe('chest_cave_in');
    step(play(g), { ...NO_INPUT, act: true });
    expect(g.s.taken.chest_cave_in).toBe(1);
    enterArea(g, 'cave', 5.5, 6.5, 'down');
    for (let i = 0; i < 120 && g.s.area === 'cave'; i++) step(play(g), { ...NO_INPUT, my: 1 });
    expect(g.s.area).toBe('island');
  });
});
