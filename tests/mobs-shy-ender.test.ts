// An enderman nobody has hit is peaceful: it must not take the place of an enemy, nor pile up (src/core/mobs.ts).
import { describe, expect, it } from 'vitest';
import { NIGHT_AT } from '../src/core/cond.ts';
import { enterArea } from '../src/core/hero.ts';
import { makeMob, shyEnder, stepMobs } from '../src/core/mobs.ts';
import { newGame } from '../src/core/state.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const ZONE = 'plains_night';
/** A night in the plains, with nothing about yet. */
function plains(): Game {
  const g = newGame(content, { seed: 3, hero: 'ellie' });
  enterArea(g, 'island', 115.5, 50.5, 'right');
  g.s.time = NIGHT_AT + 20;
  g.rt.mobs.length = 0;
  g.rt.spawnT = 0;
  return g;
}
const foes = (g: Game) => g.rt.mobs.filter((m) => !m.gone && !shyEnder(g, m));

describe('shy endermen in the plains', () => {
  it('leave room for enemies', () => {
    const g = plains();
    for (const dy of [-3, 3]) makeMob(g, 'enderman', g.s.x + 4, g.s.y + dy, ZONE);
    for (let i = 0; i < 60 * 60 && !foes(g).length; i++) stepMobs(g);
    expect(foes(g).length).toBeGreaterThan(0);
  });

  it('never grow into a crowd: one far from her goes when the zone is full', () => {
    const g = plains();
    const max = content.areas.island!.zones.find((z) => z.id === ZONE)!.max + 2;
    const first = Array.from({ length: max }, (_, i) => makeMob(g, 'enderman', g.s.x + 20, g.s.y - 1 + i, ZONE));
    for (let i = 0; i < 60 * 20; i++) {
      stepMobs(g);
      expect(g.rt.mobs.filter((m) => m.zone === ZONE && !m.gone).length).toBeLessThanOrEqual(max);
    }
    expect(first.some((m) => m.gone)).toBe(true);
  });

  it('count again as enemies once they are angry', () => {
    const g = plains();
    for (const dy of [-3, 3]) makeMob(g, 'enderman', g.s.x + 4, g.s.y + dy, ZONE).phase = 1;
    // (one look for a spawn: with two enemies about, nothing more comes)
    stepMobs(g);
    expect(g.rt.mobs).toHaveLength(2);
  });
});
