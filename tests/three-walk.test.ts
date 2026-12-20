import { describe, expect, it } from 'vitest';
import { free, rebuildArea } from '../src/core/grid.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';
import { Walk, clickAt, pathTo } from '../src/game/three/walk.ts';

function island(x = 78.94, y = 49.25) {
  const g = newGame(content, { seed: 71, hero: 'ellie', xmas: false });
  Object.assign(g.s, { area: 'island', x, y });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [], spawnT: 1e6, mobs: [], beasts: [], npcs: [] });
  for (const q of Object.values(g.s.quests)) q.done = true;
  rebuildArea(g, 'island');
  const walk = new Walk();
  const go = () => {
    for (let i = 0; i < 540 && walk.aim; i++) {
      const input = { ...NO_INPUT };
      walk.step(g, input);
      const { x, y } = g.s;
      step(g, input);
      g.ev.length = 0;
      if (g.s.area !== 'island') break;
      expect(Math.hypot(x - g.s.x, y - g.s.y)).toBeLessThan(0.076);
      expect(free(g, 'island', g.s.x, g.s.y)).toBe(true);
    }
  };
  return { g, walk, go };
}

describe('point and walk', () => {
  it('cannot walk through the broken bridge and walks the whole repaired crossing', () => {
    const { g, walk, go } = island();
    const target = { kind: 'walk' as const, x: 79.4, y: 42.6 };
    expect(pathTo(g, target)).toBeNull();
    g.s.flags.site_north_bridge = 1;
    rebuildArea(g, 'island');
    expect(walk.request(g, target)).toBe(true);
    go();
    expect(Math.hypot(g.s.x - target.x, g.s.y - target.y)).toBeLessThan(0.1);
  });
  it('checks whether a repair is available and uses its hand-in point', () => {
    const { g } = island();
    const point = { x: 79.3, y: 45.5 };
    expect(clickAt(g, point)?.kind).not.toBe('site');
    g.s.flags.plan_north = 1;
    expect(clickAt(g, point)).toMatchObject({ kind: 'site', id: 'north_bridge', x: 78.5, y: 48.5 });
    g.s.flags.site_north_bridge = 1;
    rebuildArea(g, 'island');
    expect(clickAt(g, point)?.kind).toBe('walk');
  });
  it('a key, a lost heart, a pause or a change of room cancels the remaining steps', () => {
    for (const mode of ['key', 'hit', 'pause', 'room']) {
      const { g, walk } = island();
      expect(walk.request(g, { kind: 'walk', x: 78.5, y: 50.5 })).toBe(true);
      const input = { ...NO_INPUT };
      if (mode === 'key') input.mx = 1;
      if (mode === 'hit') g.rt.hurtT = 0.3;
      if (mode === 'pause') g.rt.paused = true;
      if (mode === 'room') g.s.area = 'cottage';
      const before = { ...input };
      walk.step(g, input);
      expect(input).toEqual(before);
      expect(walk.aim).toBeNull();
    }
  });
  it('goes around an apple tree, then picks that tree through the ordinary action key', () => {
    const { g, walk, go } = island(72.5, 56.5);
    expect(walk.request(g, { kind: 'walk', x: 69.5, y: 56.5 })).toBe(true);
    expect(walk.points.length).toBeGreaterThan(1);
    go();
    expect(Math.hypot(g.s.x - 69.5, g.s.y - 56.5)).toBeLessThan(0.1);
    const target = clickAt(g, { x: 70.5, y: 56.5 })!;
    expect(target).toMatchObject({ kind: 'object', id: 'apple_tree_1' });
    expect(walk.request(g, target)).toBe(true);
    go();
    for (let n = 0; n < 28; n++) step(g, NO_INPUT);
    expect(g.s.nodes.apple_tree_1).toBeDefined();
  });
});
