import { describe, expect, it } from 'vitest';
import { penAt, petsFollow, refreshBeasts, stepAnimals } from '../src/core/animals.ts';
import { give } from '../src/core/bag.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { progress } from '../src/core/quests.ts';
import { besideHer } from '../src/core/guests.ts';
import { enterArea } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

function field() {
  const g = newGame(content, { seed: 3, hero: 'ellie' });
  enterArea(g, 'island', 115.5, 50.5, 'right');
  g.s.animals = [];
  return g;
}

describe('follower spacing', () => {
  it('leads the sheep through the gap in the rockfall when a chicken follows too', () => {
    const g = field();
    Object.assign(g.s, { x: 154.51, y: 79.54 });
    g.s.nodes.i_rock_fall_3 = g.s.day;
    rebuildArea(g, 'island');
    const step = content.quests.ch5!.steps.findIndex((s) => s.t === 'lead' && s.animal === 'sheep');
    g.s.quests.ch5 = { step, n: 0 };
    give(g, content.animals.sheep!.food, 1, true);
    const feed = content.animals.chicken!.food;
    give(g, feed, 1, true);
    g.s.hot = g.s.bag.findIndex((item) => item?.id === feed);
    g.s.animals = [
      { k: 11, kind: 'sheep', x: 155.375, y: 81.265 },
      { k: 21, kind: 'chicken', x: 154.25, y: 80.841 },
    ].map((a) => ({ ...a, area: 'island', hx: a.x, hy: a.y, led: true }));
    refreshBeasts(g);
    for (let i = 0; i < 120; i++) stepAnimals(g);
    const sheep = g.s.animals[0]!;
    expect(g.s.animals.every((a) => a.led)).toBe(true);
    expect(Math.hypot(sheep.x - g.s.x, sheep.y - g.s.y)).toBeLessThan(1.6);
    const chicken = g.s.animals[1]!;
    expect(Math.hypot(sheep.x - chicken.x, sheep.y - chicken.y)).toBeGreaterThan(1);
  });

  it('keeps a quest pig with the player when passing the sheep pen', () => {
    const g = field();
    Object.assign(g.s, { x: 124.5, y: 79.5 });
    g.s.quests.fr_jessie = { step: 0, n: 0 };
    give(g, content.animals.pig!.food, 1, true);
    g.s.animals = [{ k: 91, kind: 'pig', x: 125.5, y: 79.5, hx: 120.5, hy: 80.5, area: 'island', led: true }];
    refreshBeasts(g);
    stepAnimals(g);
    expect(g.s.animals[0]?.led).toBe(true);
    expect(g.s.animals[0]?.pen).toBeUndefined();
  });
  it('lets a pig round the farm corner with the pet wolf in the narrow gap', () => {
    const g = field();
    Object.assign(g.s, { x: 139.43, y: 56.49 });
    g.s.quests.fr_jessie = { step: 0, n: 1 };
    give(g, content.animals.pig!.food, 1, true);
    g.s.animals = [
      { k: 12, kind: 'cow', x: 141.14, y: 53.51, pen: 'pen_farm' },
      { k: 13, kind: 'cow', x: 141.27, y: 54.73, pen: 'pen_farm' },
      { k: 16, kind: 'pig', x: 137.7, y: 55.8, led: true },
      { k: 17, kind: 'pig', x: 141.75, y: 55.87, pen: 'pen_farm' },
      { k: 23, kind: 'wolf', x: 137.89, y: 56.74, pet: true, pen: 'pet' },
    ].map((a) => ({ ...a, area: 'island', hx: a.x, hy: a.y }));
    refreshBeasts(g);
    for (let i = 0; i < 7 * 60; i++) stepAnimals(g);
    expect(g.s.animals.find((a) => a.k === 16)!.pen).toBe('pen_farm');
    for (let i = 0; i < 20 * 60; i++) {
      stepAnimals(g);
      for (const a of g.s.animals)
        if (!a.pet) expect(penAt(g, a.area, a.x, a.y), `animal ${a.k} at ${a.x},${a.y}, tick ${i}`).toBe('pen_farm');
    }
  });

  it('resumes Milk Run with room for the wolf and only the two cows still needed', () => {
    const g = field();
    Object.assign(g.s, { x: 71.39, y: 60.71 });
    g.s.quests.sq_farmer_pens = { step: 0, n: 0 };
    give(g, content.animals.cow!.food, 1, true);
    for (const k of [901, 902, 903]) {
      g.s.animals.push({ k, kind: 'cow', area: 'island', x: 71.54, y: 59.42, hx: 146.5, hy: 53.5, led: true });
    }
    g.s.animals.push({
      k: 904,
      kind: 'wolf',
      area: 'island',
      x: 71.61,
      y: 59.13,
      hx: 140,
      hy: 50,
      pet: true,
      pen: 'pet',
    });
    refreshBeasts(g);
    function spread() {
      for (const a of g.rt.beasts)
        for (const b of g.rt.beasts) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1);
    }
    spread();
    for (let i = 0; i < 90; i++) stepAnimals(g);
    spread();
    const cows = g.s.animals.filter((a) => a.led);
    expect(cows).toHaveLength(2);
    expect(g.s.animals.filter((a) => a.pet)).toHaveLength(1);
    expect(g.s.animals).toHaveLength(4);
    cows[0]!.pen = 'pen_farm';
    stepAnimals(g);
    expect(g.s.animals.filter((a) => a.led)).toHaveLength(1);
    expect(progress(g, 'sq_farmer_pens')).toEqual([1, 2]);
  });
  it('separates animals already stacked in an old save and keeps saved positions in sync', () => {
    const g = field();
    for (const k of [901, 902])
      g.s.animals.push({ k, kind: 'cow', area: g.s.area, x: 113.5, y: 50.5, hx: 113.5, hy: 50.5, pen: 'test' });
    refreshBeasts(g);
    for (let i = 0; i < 90; i++) stepAnimals(g);
    const [a, b] = g.rt.beasts;
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThan(0.9);
    expect(g.s.animals[0]!.x).toBe(a!.x);
    expect(g.s.animals[1]!.y).toBe(b!.y);
  });

  it('places a guest away from a pet already beside the player', () => {
    const g = field();
    // Facing right, the guest first tries the tile below the player.
    g.s.animals.push({ k: 901, kind: 'wolf', area: g.s.area, x: g.s.x, y: g.s.y + 1, hx: g.s.x, hy: g.s.y, pet: true });
    const at = besideHer(g, g.s.area);
    expect(Math.hypot(at.x - g.s.x, at.y - (g.s.y + 1))).toBeGreaterThanOrEqual(1.15);
  });

  it('gives pets different places on entering an area', () => {
    const g = field();
    g.s.animals = ['wolf', 'cat'].map((kind, i) => ({
      k: 901 + i,
      kind,
      area: 'cottage',
      x: 1,
      y: 1,
      hx: 1,
      hy: 1,
      pet: true,
    }));
    // Both pets leave an indoor area with the player.
    const from = Object.keys(g.c.areas).find((id) => g.c.areas[id]!.indoor)!;
    for (const a of g.s.animals) a.area = from;
    petsFollow(g, from, g.s.area, 1, 1);
    expect(
      Math.hypot(g.s.animals[0]!.x - g.s.animals[1]!.x, g.s.animals[0]!.y - g.s.animals[1]!.y),
    ).toBeGreaterThanOrEqual(1.15);
  });
});
