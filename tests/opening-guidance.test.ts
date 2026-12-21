import { describe, expect, it } from 'vitest';
import { goalLine } from '../src/core/goal.ts';
import { guideOf, onTheWay, routeFrom, stepGuide } from '../src/core/guide.ts';
import { stepTarget } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import { enterArea } from '../src/core/hero.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { joinAt, joinSpots } from '../src/core/spots.ts';
import { walkRoute } from './arrow-walk.ts';

function atGrandadStep(): Game {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.spawnT = 1e9;
  g.s.quests.prologue = { step: 3, n: 0, done: false };
  g.s.tracked = 'prologue';
  enterArea(g, 'island', 75, 78, 'down');
  g.rt.target = stepTarget(g, 'prologue');
  stepGuide(g);
  return g;
}

describe('the first trip to Grandad', () => {
  it('names the destination and tells her to follow the visible route arrow', () => {
    const g = atGrandadStep();
    expect(goalLine(g)?.text).toBe("Grandad's workshop. Follow the arrow.");
    expect(g.rt.target?.label).toBe("Grandad's workshop");
    expect(routeFrom(g).length).toBeGreaterThan(0);
    expect(guideOf(g).none).toBe(false);
    const path = routeFrom(g, 6);
    expect(onTheWay(g, path.at(-2)! + 0.5, path.at(-1)! + 0.5)).toBe(true);
  });

  it('keeps the optional claw ring out of the opening route while its normal action remains available', () => {
    const g = atGrandadStep();
    const claw = joinSpots(g).find((spot) => spot.game === 'claw');
    expect(claw).toBeDefined();
    expect(claw?.wanted).toBe(false);
    expect(claw?.showRing).toBe(false);
    g.s.x = g.rt.px = claw!.x;
    g.s.y = g.rt.py = claw!.y;
    expect(joinAt(g)?.game).toBe('claw');

    g.s.quests.prologue!.step = 4;
    const laterClaw = joinSpots(g).find((spot) => spot.game === 'claw');
    expect(laterClaw?.showRing).toBe(true);
  });

  it('has a walkable route from the cottage to Grandad around the live map obstacles', () => {
    const g = atGrandadStep();
    expect(walkRoute(g)).toBeNull();
  });
});
