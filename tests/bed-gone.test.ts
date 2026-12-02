// A "Sleep in your bed" step when she has picked her bed up: the line says to put it down and the star stays away.
import { describe, expect, it } from 'vitest';
import { placeItem, removeAt } from '../src/core/build.ts';
import { count } from '../src/core/cond.ts';
import { goalLine } from '../src/core/goal.ts';
import { enterArea } from '../src/core/hero.ts';
import { stepTarget } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';

function sleepStep(home: string) {
  const g = newGame(content, { seed: 7 });
  g.s.quests.prologue!.done = true;
  g.s.quests[home] = { step: content.quests[home]!.steps.findIndex((s) => s.t === 'sleep'), n: 0 };
  g.s.tracked = home;
  enterArea(g, 'cottage', 3.5, 4.5, 'up');
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.rt.talk = null;
  g.rt.q = [];
  step(g, NO_INPUT);
  return g;
}

describe.each(['home1', 'home2'])('%s sleep step without a bed', (home) => {
  it('points at the bed while it stands', () => {
    const g = sleepStep(home);
    expect(stepTarget(g, home)).not.toBeNull();
    expect(goalLine(g)?.text).not.toBe(content.strings.goal_bed_down);
  });

  it('tells her to put the bed down once it is in her bag, and aims at nothing', () => {
    const g = sleepStep(home);
    const bed = g.s.placed.find((p) => p.item === 'bed')!;
    expect(removeAt(g, bed.x, bed.y)).toBe(true);
    for (let i = 0; i < 21; i++) step(g, NO_INPUT);
    expect(count(g, 'bed')).toBe(1);
    expect(g.rt.target).toBeNull();
    expect(stepTarget(g, home)).toBeNull();
    const goal = goalLine(g)!;
    expect(goal.text).toBe(content.strings.goal_bed_down);
    expect(goal.far).toBe(false);
    expect(goal.inside).toBe(false);
  });

  it("away from her room the star still leads home, and the line is the step's own", () => {
    const g = sleepStep(home);
    const bed = g.s.placed.find((p) => p.item === 'bed')!;
    removeAt(g, bed.x, bed.y);
    enterArea(g, 'island', 86.5, 76.5, 'down');
    step(g, NO_INPUT);
    expect(stepTarget(g, home)?.area).toBe('cottage');
    expect(goalLine(g)?.text).not.toBe(content.strings.goal_bed_down);
  });

  it('goes back to the bed once it is put down again', () => {
    const g = sleepStep(home);
    const bed = g.s.placed.find((p) => p.item === 'bed')!;
    removeAt(g, bed.x, bed.y);
    step(g, NO_INPUT);
    expect(placeItem(g, 'bed', bed.x, bed.y)).toBe(true);
    expect(stepTarget(g, home)).not.toBeNull();
    expect(goalLine(g)?.text).not.toBe(content.strings.goal_bed_down);
  });
});
