// Issue 67: after the credits the goal names the thing to pick up (the star lamp by the Great Tree), not the
// Christmas presents there, and picking it up moves on to putting it in her home.
import { describe, expect, it } from 'vitest';
import { goalLine } from '../src/core/goal.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { worldHint } from '../src/core/hints.ts';
import { place, startQuest } from '../src/core/quests.ts';
import { placeSpot } from '../src/core/spots.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';

describe('the present under the Great Tree', () => {
  it.each([true, false])('says to pick up the star lamp, then to put it at home (Christmas %s)', (xmas) => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.xmas = xmas;
    for (const id in g.s.quests) g.s.quests[id]!.done = true;
    g.rt.mode = 'play';
    g.rt.talk = null;
    g.rt.cut = null;
    g.rt.q = [];
    startQuest(g, 'sq_tree_present');
    g.s.tracked = 'sq_tree_present';
    const goal = goalLine(g)!.text;
    expect(goal).toMatch(/star lamp/);
    expect(goal).not.toMatch(/present/i);
    const drop = g.s.drops.find((d) => d.id === 'star_lamp')!;
    expect(drop).toBeTruthy();
    const tree = place(g, 'great_tree')!;
    expect(Math.hypot(drop.x - tree.x, drop.y - tree.y)).toBeLessThan(2);
    enterArea(g, 'island', drop.x, drop.y + 0.4, 'up');
    for (let i = 0; i < 120 && g.s.quests.sq_tree_present!.step === 0; i++) step(g, NO_INPUT);
    expect(g.s.quests.sq_tree_present!.step).toBe(1);
    expect(goalLine(g)!.text).toBe('Put the star lamp in your home');

    enterArea(g, 'cottage', 4.5, 5.5, 'down');
    const ring = placeSpot(g)!;
    g.s.x = ring.x + 0.5;
    g.s.y = ring.y + ring.h + 0.6;
    expect(findTarget(g)).toMatchObject({ kind: 'questPlace', hint: 'place' });
    for (let i = 0; i < 6; i++) step(g, NO_INPUT);
    expect(worldHint(g, 'sq_tree_present')).toMatchObject({ key: 'Space', icon: 'star_lamp' });
    step(g, { ...NO_INPUT, act: true });
    for (let i = 0; i < 12; i++) step(g, NO_INPUT);
    expect(g.s.placed).toContainEqual(expect.objectContaining({ item: 'star_lamp', x: ring.x, y: ring.y }));
    expect(g.s.quests.sq_tree_present!.done).toBe(true);
  });
});
