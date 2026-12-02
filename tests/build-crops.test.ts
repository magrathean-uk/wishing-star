// Picking soil up in build mode: a ripe crop is harvested into the bag, a growing one keeps its soil.
import { describe, expect, it } from 'vitest';
import { count } from '../src/core/cond.ts';
import { plotRect } from '../src/core/bag.ts';
import { removeAt } from '../src/core/build.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

function garden(age: number) {
  const g = newGame(content, { seed: 7 });
  const plot = plotRect(g);
  g.s.area = 'island';
  const x = plot.x + 1;
  const y = plot.y + 1;
  g.s.placed.push({ k: g.s.nextK++, item: 'farmland', area: 'island', x, y });
  g.s.crops.push({ x, y, seed: 'wheat_seed', age });
  g.ev.length = 0;
  return { g, x, y };
}

describe('build mode and a planted tile', () => {
  it('harvests a ripe crop into the bag when its soil is picked up', () => {
    const { g, x, y } = garden(1);
    expect(removeAt(g, x, y)).toBe(true);
    expect(count(g, 'wheat')).toBe(3);
    expect(count(g, 'wheat_seed')).toBe(0);
    expect(g.s.crops).toHaveLength(0);
    expect(g.s.counts.harvest).toBe(1);
    expect(g.s.placed.some((p) => p.item === 'farmland')).toBe(false);
  });

  it('leaves soil with a growing crop where it is and says why', () => {
    const { g, x, y } = garden(0);
    expect(removeAt(g, x, y)).toBe(false);
    expect(g.s.crops).toHaveLength(1);
    expect(g.s.placed.some((p) => p.item === 'farmland')).toBe(true);
    expect(count(g, 'wheat_seed')).toBe(0);
    expect(g.rt.nudge).toBe(content.strings.crop_growing);
  });

  it('still picks up bare soil', () => {
    const { g, x, y } = garden(1);
    g.s.crops.length = 0;
    expect(removeAt(g, x, y)).toBe(true);
    expect(g.s.placed.some((p) => p.item === 'farmland')).toBe(false);
  });
});
