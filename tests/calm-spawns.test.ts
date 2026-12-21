import { describe, expect, it } from 'vitest';
import { NIGHT_AT } from '../src/core/cond.ts';
import { enterArea } from '../src/core/hero.ts';
import { damage, explode, makeMob, mobCaps, NORMAL_SPAWN_GAP, stepMobs } from '../src/core/mobs.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

function field(gentle: boolean) {
  const g = newGame(content, { seed: 3, hero: 'ellie' });
  g.s.opts.gentle = gentle;
  enterArea(g, 'island', 115.5, 50.5, 'right');
  g.s.time = NIGHT_AT + 20;
  g.rt.mobs.length = 0;
  g.rt.spawnT = 0;
  return g;
}

describe('calmer normal encounters', () => {
  it('keeps at most two mobs and one creeper awake', () => {
    expect(mobCaps(field(false))).toEqual({ all: 2, creepers: 1 });
    expect(mobCaps(field(true))).toEqual({ all: 2, creepers: 1 });
  });

  it('waits after an ambient spawn, but keeps retrying when no spawn is possible', () => {
    const g = field(false);
    for (let i = 0; i < 60 * 30 && !g.rt.mobs.length; i++) stepMobs(g);
    expect(g.rt.mobs.length).toBeGreaterThan(0);
    expect(g.rt.spawnT).toBeGreaterThan(NORMAL_SPAWN_GAP - 0.1);
    g.rt.mobs.length = 0;
    for (let i = 0; i < 60 * 10; i++) stepMobs(g);
    expect(g.rt.mobs.length).toBe(0);
  });

  it('gives normal mode a rest after a defeat or explosion, without changing gentle timing', () => {
    for (const gentle of [false, true]) {
      const g = field(gentle);
      const zombie = makeMob(g, 'zombie', g.s.x + 1, g.s.y);
      zombie.tag = 'story';
      damage(g, zombie, 999, 1, 0);
      expect(g.rt.spawnT).toBe(gentle ? 0 : NORMAL_SPAWN_GAP);
      expect(g.s.counts['mob:zombie']).toBe(1);
      g.rt.spawnT = 0;
      const creeper = makeMob(g, 'creeper', g.s.x + 5, g.s.y);
      explode(g, creeper, 5);
      expect(g.rt.spawnT).toBe(gentle ? 0 : NORMAL_SPAWN_GAP);
      expect(g.s.counts.booms).toBe(1);
    }
  });
});
