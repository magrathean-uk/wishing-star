// Finds and goals that belong together: the star stands where the find is, a dig ends on the dig, the letters of
// finished quests arrive, and a day that turns by itself or a seed never undoes what she is doing.
import { describe, expect, it } from 'vitest';
import { plotRect } from '../src/core/bag.ts';
import { newDay } from '../src/core/clock.ts';
import { count } from '../src/core/cond.ts';
import { useSeed } from '../src/core/farm.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { makeMob } from '../src/core/mobs.ts';
import { applyFx, completeStep, place, pollQuests, startQuest, stepTarget } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const fresh = (): Game => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.q = [];
  g.rt.spawnT = 1e9;
  for (const id in g.s.quests) g.s.quests[id]!.done = true;
  g.s.tracked = null;
  return g;
};

describe("Dad's Boat", () => {
  const dig = content.quests.sq_dad_map!.steps.findIndex((s) => s.t === 'fetch' && s.item === 'toy_boat');
  const atDig = (): Game => {
    const g = fresh();
    g.s.quests.sq_dad_map = { step: dig, n: 0, done: false };
    g.s.tracked = 'sq_dad_map';
    g.s.bag[10] = { id: 'toy_boat', n: 1 };
    return g;
  };

  it('waits for the dig when she owns a toy boat already, with the star on the X', () => {
    const g = atDig();
    pollQuests(g);
    expect(g.s.quests.sq_dad_map!.step).toBe(dig);
    expect(stepTarget(g, 'sq_dad_map')).toEqual(place(g, 'dad_x'));
    g.s.taken.dig_dad = 1;
    pollQuests(g);
    expect(g.s.quests.sq_dad_map!.step).toBe(dig + 1);
  });

  it('goes on when the X was dug before the step and the boat is put away', () => {
    const g = atDig();
    g.s.bag[10] = null;
    g.s.taken.dig_dad = 1;
    pollQuests(g);
    expect(g.s.quests.sq_dad_map!.step).toBe(dig + 1);
  });

  it('leaves the treasure trail counting its key pieces', () => {
    const g = fresh();
    g.s.quests.sq_dad_trail = { step: 0, n: 0, done: false };
    pollQuests(g);
    expect(g.s.quests.sq_dad_trail!.step).toBe(0);
    g.s.pouch.key_piece = 1;
    pollQuests(g);
    expect(g.s.quests.sq_dad_trail!.step).toBe(1);
  });
});

describe('the star and the find', () => {
  it('stays in the deep Mine for the fossil', () => {
    const g = fresh();
    startQuest(g, 'sq_daddy_fossil', true);
    completeStep(g, 'sq_daddy_fossil');
    expect(stepTarget(g, 'sq_daddy_fossil')).toEqual(place(g, 'fossil_spot'));
  });

  it('moves on to gunpowder that still lies there', () => {
    const g = fresh();
    startQuest(g, 'sq_king_fireworks', true);
    completeStep(g, 'sq_king_fireworks');
    const first = place(g, 'bloom_1')!;
    const second = place(g, 'bloom_2')!;
    expect(stepTarget(g, 'sq_king_fireworks')).toEqual({ area: first.area, x: first.x, y: first.y });
    g.s.drops = g.s.drops.filter((d) => Math.floor(d.x) !== first.x || Math.floor(d.y) !== first.y);
    expect(stepTarget(g, 'sq_king_fireworks')).toEqual({ area: second.area, x: second.x, y: second.y });
  });

  it('goes to the gunpowder by the flowers before any left somewhere else', () => {
    const g = fresh();
    // it lay there before the quest began, so it comes first in the list
    g.s.drops.push({ area: 'cottage', x: 4.5, y: 5.5, id: 'gunpowder', n: 1 });
    startQuest(g, 'sq_king_fireworks', true);
    completeStep(g, 'sq_king_fireworks');
    const first = place(g, 'bloom_1')!;
    expect(stepTarget(g, 'sq_king_fireworks')).toEqual({ area: first.area, x: first.x, y: first.y });
    // with none left by the flowers, the other one still counts
    g.s.drops = g.s.drops.filter((d) => d.area === 'cottage');
    expect(stepTarget(g, 'sq_king_fireworks')).toEqual({ area: 'cottage', x: 4, y: 5 });
  });
});

describe('the post', () => {
  it('brings the letter of a quest she has just finished', () => {
    const g = fresh();
    g.s.quests.home3 = { step: 99, n: 0, done: true };
    applyFx(g, content.quests.home3!.rewards);
    newDay(g, true);
    newDay(g, true);
    expect(g.s.inbox.filter((id) => id === 'friends_1')).toEqual(['friends_1']);
  });

  it('brings a save past those quests its missing letters, one a morning and each once', () => {
    const g = fresh();
    for (const id of ['home3', 'home4', 'fr_gabby']) g.s.quests[id] = { step: 99, n: 0, done: true };
    // other post goes first
    g.s.flags['mq:mum_1'] = 1;
    const mornings: string[][] = [];
    for (let day = 0; day < 5; day++) {
      newDay(g, true);
      mornings.push([...g.s.inbox]);
      g.s.letters.push(...g.s.inbox.splice(0));
    }
    expect(mornings).toEqual([['mum_1'], ['friends_1'], ['gabby_2'], ['gabby_3'], []]);
  });

  it('brings the wool letter only when no step looks for wool any more, and to an old save too', () => {
    const asks = Object.values(content.quests).filter((q) =>
      q.steps.some((st) => st.t === 'fetch' && st.item === 'wool'),
    );
    expect(asks.map((q) => q.id).sort()).toEqual(['ch5', 'sq_nanny_cat']);
    for (const [first, second] of [asks, [...asks].reverse()]) {
      const g = fresh();
      g.s.quests[first!.id] = { step: 99, n: 0, done: true };
      newDay(g, true);
      g.s.quests[second!.id] = { step: 0, n: 0 };
      newDay(g, true);
      expect(g.s.inbox).toEqual([]);
      g.s.quests[second!.id] = { step: 99, n: 0, done: true };
      newDay(g, true);
      expect(g.s.inbox).toEqual(['nanny_1']);
      g.s.letters.push(...g.s.inbox.splice(0));
      newDay(g, true);
      expect(g.s.inbox).toEqual([]);
    }
  });

  it('brings none of them before their quests are done', () => {
    const g = fresh();
    newDay(g, true);
    expect(g.s.inbox).toEqual([]);
  });
});

describe('a new day', () => {
  it('leaves a den fight going when it comes while she is up, and ends it when she sleeps', () => {
    const g = fresh();
    const m = makeMob(g, 'zombie', g.s.x + 2, g.s.y);
    m.tag = 'den:plains';
    g.rt.mobs.push(m);
    g.rt.den = { id: 'plains', wave: 2, left: 1 };
    newDay(g, false);
    expect(g.rt.den).toEqual({ id: 'plains', wave: 2, left: 1 });
    expect(m.gone).toBeFalsy();
    newDay(g, true);
    expect(g.rt.den).toBeNull();
    expect(m.gone).toBe(true);
  });
});

describe('planting', () => {
  it('refuses soil with a fence on it and keeps the seed', () => {
    const g = fresh();
    const plot = plotRect(g);
    const x = plot.x + 1;
    const y = plot.y + 2;
    g.s.area = 'island';
    g.s.x = x + 0.5;
    g.s.y = y - 0.5;
    g.s.dir = 'down';
    g.s.pouch.wood_spade = 1;
    g.s.bag[10] = { id: 'wheat_seed', n: 2 };
    g.s.placed.push({ k: g.s.nextK++, item: 'farmland', area: 'island', x, y });
    const fence = { k: g.s.nextK++, item: 'fence', area: 'island', x, y };
    g.s.placed.push(fence);
    rebuildArea(g, 'island');
    useSeed(g, 'wheat_seed');
    expect(g.s.crops).toEqual([]);
    expect(count(g, 'wheat_seed')).toBe(2);
    expect(g.rt.nudge).toBe(content.strings.plant_blocked);
    // with the fence gone the same soil takes the seed
    g.s.placed.splice(g.s.placed.indexOf(fence), 1);
    rebuildArea(g, 'island');
    useSeed(g, 'wheat_seed');
    expect(g.s.crops).toHaveLength(1);
    expect(count(g, 'wheat_seed')).toBe(1);
  });
});
