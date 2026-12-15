import { describe, expect, it } from 'vitest';
import { rebuildArea } from '../src/core/grid.ts';
import { findTarget } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Content } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

function workshop(c: Content = content, x = 2.5, y = 3) {
  const g = newGame(c, { seed: 3, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.q = [];
  for (const id in g.s.quests) g.s.quests[id]!.done = true;
  g.s.time = 650;
  Object.assign(g.s, { area: 'workshop_in', x, y, dir: 'up', shards: 2 });
  g.rt.px = x;
  g.rt.py = y;
  g.rt.npcs.length = 0;
  g.rt.mobs.length = 0;
  rebuildArea(g, g.s.area);
  return g;
}

describe('crafting stations near seats', () => {
  it('opens the workshop bench from the approach in front of it', () => {
    const g = workshop();
    expect(findTarget(g).obj?.id).toBe('grandad_bench_in');
    step(g, { ...NO_INPUT, act: true });
    expect(g.ev.some((e) => e.t === 'open' && e.ui === 'craft')).toBe(true);
  });

  it('does not let a seat to one side steal a station ahead', () => {
    const area = content.areas.workshop_in!;
    const c: Content = {
      ...content,
      areas: {
        ...content.areas,
        workshop_in: {
          ...area,
          objects: [
            { id: 'bench', type: 'workbench', x: 1, y: 1 },
            { id: 'stool', type: 'shop_stool', x: 2, y: 2 },
          ],
          sites: [],
          doors: [],
        },
      },
    };
    const g = workshop(c, 1.7, 3.2);
    expect(findTarget(g).obj?.id).toBe('bench');
    step(g, { ...NO_INPUT, act: true });
    expect(g.ev.some((e) => e.t === 'open' && e.ui === 'craft')).toBe(true);
  });
  it('keeps the directly faced placed chair ahead of a side seat and a farther table', () => {
    const area = content.areas.workshop_in!;
    const c: Content = {
      ...content,
      areas: {
        ...content.areas,
        workshop_in: { ...area, objects: [{ id: 'stool', type: 'shop_stool', x: 3, y: 4 }], sites: [], doors: [] },
      },
    };
    const g = workshop(c, 2.85, 3.62);
    g.s.dir = 'right';
    g.s.placed.push(
      { k: 1, area: 'workshop_in', item: 'chair', x: 3, y: 3 },
      { k: 2, area: 'workshop_in', item: 'crafting_table', x: 4, y: 3 },
    );
    expect(findTarget(g).placed?.item).toBe('chair');
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.fun).toBeTruthy();
  });
  it('reaches a placed table when an authored seat is to one side', () => {
    const area = content.areas.workshop_in!;
    const c: Content = {
      ...content,
      areas: {
        ...content.areas,
        workshop_in: { ...area, objects: [{ id: 'stool', type: 'shop_stool', x: 2, y: 2 }], sites: [], doors: [] },
      },
    };
    const g = workshop(c, 1.7, 3.2);
    g.s.placed.push({ k: 1, area: 'workshop_in', item: 'crafting_table', x: 1, y: 1 });
    expect(findTarget(g).placed?.item).toBe('crafting_table');
    step(g, { ...NO_INPUT, act: true });
    expect(g.ev.some((e) => e.t === 'open' && e.ui === 'craft')).toBe(true);
  });
  it('reaches a placed crafting table beside a placed chair and can still sit when facing the chair', () => {
    const area = content.areas.workshop_in!;
    const c: Content = {
      ...content,
      areas: { ...content.areas, workshop_in: { ...area, objects: [], sites: [], doors: [] } },
    };
    const g = workshop(c, 1.7, 3.2);
    g.s.placed.push(
      { k: 1, area: 'workshop_in', item: 'crafting_table', x: 1, y: 1 },
      { k: 2, area: 'workshop_in', item: 'chair', x: 2, y: 2 },
    );
    expect(findTarget(g).placed?.item).toBe('crafting_table');
    step(g, { ...NO_INPUT, act: true });
    expect(g.ev.some((e) => e.t === 'open' && e.ui === 'craft')).toBe(true);
    g.s.x = g.rt.px = 2.5;
    g.s.y = g.rt.py = 3;
    expect(findTarget(g).placed?.item).toBe('chair');
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.fun).toBeTruthy();
  });
});
