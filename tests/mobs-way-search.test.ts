// A mob or a led animal with no way to her looks for one twice a second, not on every step: each look over water runs to
// its limit (src/core/mobs.ts comeBack, src/core/animals.ts leadStep).
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../src/core/grid.ts', async (original) => {
  const real = await original<typeof import('../src/core/grid.ts')>();
  return { ...real, findPath: vi.fn(real.findPath) };
});
const { findPath } = await import('../src/core/grid.ts');
const { refreshBeasts, stepAnimals } = await import('../src/core/animals.ts');
const { enterArea } = await import('../src/core/hero.ts');
const { AWAY_MAX, makeMob, stepMobs } = await import('../src/core/mobs.ts');
const { newGame } = await import('../src/core/state.ts');
const { content } = await import('../src/data/content.ts');

/** She stands on open ground, and the tile (36, 60) near her is walled in on all sides. */
function walledIn() {
  const g = newGame(content, { seed: 3, hero: 'ellie' });
  g.rt.spawnT = 1e9;
  for (const id in g.s.quests) g.s.quests[id]!.done = true;
  enterArea(g, 'island', 40.5, 60.5, 'down');
  g.rt.mobs.length = 0;
  g.rt.beasts.length = 0;
  const { w } = content.areas.island!;
  const solid = g.rt.solid.island!;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) solid[(60 + dy) * w + 36 + dx] = 1;
  return g;
}

// (braces: a function that a hook returns is called as its clean-up)
beforeEach(() => {
  vi.mocked(findPath).mockClear();
});

it('a mob with no way to her does not search on every step', () => {
  const g = walledIn();
  const m = makeMob(g, 'zombie', 36.5, 60.5);
  m.tag = 'story';
  m.away = AWAY_MAX;
  vi.mocked(findPath).mockClear();
  for (let i = 0; i < 60; i++) {
    g.rt.tick++;
    stepMobs(g);
  }
  const { length } = vi.mocked(findPath).mock.calls;
  expect(length).toBeGreaterThan(0);
  expect(length).toBeLessThanOrEqual(3);
});

it('a led animal with no way to her does not either', () => {
  const g = walledIn();
  g.s.animals = [{ k: 900, kind: 'sheep', area: 'island', x: 36.5, y: 60.5, hx: 36.5, hy: 60.5, led: true }];
  refreshBeasts(g);
  g.s.hot = 0;
  g.s.bag[0] = { id: content.animals.sheep!.food!, n: 1 };
  vi.mocked(findPath).mockClear();
  for (let i = 0; i < 60; i++) {
    g.rt.tick++;
    stepAnimals(g);
  }
  const { length } = vi.mocked(findPath).mock.calls;
  expect(length).toBeGreaterThan(0);
  expect(length).toBeLessThanOrEqual(3);
});
