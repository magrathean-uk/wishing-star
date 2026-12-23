// The goal line (package 53a): it shows the current step of the quest she is on, never another quest's while this one
// has a step left; a quest she chooses or is in the middle of becomes the one she is on; a den shows itself; the star
// sits on the enemy a fight step counts.
import { describe, expect, it } from 'vitest';
import { give } from '../src/core/bag.ts';
import { count } from '../src/core/cond.ts';
import { goalLine } from '../src/core/goal.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { canReach, guideOf, routeFrom, stepGuide } from '../src/core/guide.ts';
import { hintRoute, worldHint } from '../src/core/hints.ts';
import { makeMob } from '../src/core/mobs.ts';
import { goingRows, questHint } from '../src/core/questpage.ts';
import {
  finishQuest,
  objective,
  offered,
  place,
  pollQuests,
  questEvent,
  startQuest,
  stepTarget,
  talkTo,
} from '../src/core/quests.ts';
import { boot, newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { cast } from '../src/core/talk.ts';
import type { Game, Step } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

it('keeps the walkable area separate when two slots share a map revision', () => {
  const [open, closed] = [fresh(), fresh()] as const;
  for (const g of [open, closed]) {
    Object.assign(g.s, { area: 'island', x: 10.5, y: 12.5 });
    rebuildArea(g, 'island');
    const w = g.c.areas.island!.w;
    const ground = g.rt.solid.island!;
    ground.fill(1);
    ground.fill(0, 12 * w + 10, 12 * w + 17);
    if (g === closed) ground[12 * w + 13] = 1;
  }
  expect(open.rt.worldRev).toBe(closed.rt.worldRev);
  expect(canReach(open, 16, 12)).toBe(true);
  expect(canReach(closed, 16, 12)).toBe(false);
  expect(canReach(open, 16, 12)).toBe(true);
});

it('moves the clue and star from the actual stone to the hall once the gate is open', () => {
  const g = fresh();
  g.s.area = 'island';
  g.s.x = 129;
  g.s.y = 99.5;
  g.s.tracked = 'ch7';
  g.s.quests.ch7 = {
    step: content.quests.ch7!.steps.findIndex((st) => st.t === 'reach' && st.place === 'hall_entry'),
    n: 0,
    done: false,
  };
  g.s.shards = 6;
  expect(stepTarget(g, 'ch7')).toMatchObject({ area: 'island', x: 128.5, y: 98 });
  expect(objective(g, 'ch7')).toMatch(/stone/);
  g.s.flags.hall_open = 1;
  g.rt.target = stepTarget(g, 'ch7');
  stepGuide(g);
  expect(g.rt.target?.area).toBe('hall');
  expect(objective(g, 'ch7')).toMatch(/through/);
  expect(goalLine(g)?.text).not.toMatch(/stone/);
});

const fresh = (): Game => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.card = null;
  g.rt.q = [];
  g.rt.spawnT = 1e9;
  for (const id of g.c.questOrder) g.s.quests[id] = { step: 0, n: 0, done: true };
  g.s.tracked = null;
  return g;
};
const reopen = (g: Game, id: string, stepNo = 0): void => {
  g.s.quests[id] = { step: stepNo, n: 0, done: false };
};
describe.each(['forest', 'crater'])('the %s den notice', (den) => {
  const id = 'j_den_' + den;
  it('pays once if the two waves were cleared before taking the job', () => {
    const g = fresh();
    delete g.s.quests[id];
    g.s.dens[den] = 2;
    g.s.flags['den_' + den] = 1;
    const before = g.s.emeralds;
    const job = content.quests[id]!;
    expect(offered(g, job)).toBe(true);
    startQuest(g, id, true);
    expect(g.s.quests[id]?.done).toBe(true);
    expect(offered(g, job)).toBe(false);
    startQuest(g, id, true);
    pollQuests(g);
    expect(g.s.emeralds).toBe(before + job.rewards!.emeralds!);
  });
  it('keeps the goal at the den until it is clear, even after other fights', () => {
    const g = fresh();
    delete g.s.quests[id];
    startQuest(g, id, true);
    questEvent(g, 'defeat', 'skeleton', 10);
    pollQuests(g);
    expect(g.s.quests[id]?.done).toBeFalsy();
    g.s.dens[den] = 2;
    pollQuests(g);
    expect(g.s.quests[id]?.done).toBe(true);
  });
});
const mains = (g: Game): string[] => g.c.questOrder.filter((id) => g.c.quests[id]!.kind === 'main');
/** The first quest (of these kinds) with a step of this type, and that step's index. */
function withStep(g: Game, t: Step['t'], kinds: string[], skip: string[] = []): [string, number] {
  for (const id of g.c.questOrder) {
    const def = g.c.quests[id]!;
    if (!kinds.includes(def.kind) || skip.includes(id)) continue;
    const i = def.steps.findIndex((s) => s.t === t);
    if (i >= 0) return [id, i];
  }
  throw new Error(`no ${t} step`);
}

describe('the goal line', () => {
  it('stays on the quest she is on while a quest that starts by itself begins', () => {
    const g = fresh();
    const [a, b] = mains(g);
    reopen(g, a!, 1);
    g.s.tracked = a!;
    delete g.s.quests[b!];
    startQuest(g, b!);
    expect(g.s.tracked).toBe(a);
    expect(goalLine(g)!.text).toBe(objective(g, a!));
  });

  it('moves to the next open main quest when hers is done', () => {
    const g = fresh();
    const [a, b] = mains(g);
    reopen(g, a!, g.c.quests[a!]!.steps.length);
    reopen(g, b!, 0);
    g.s.tracked = a!;
    finishQuest(g, a!);
    expect(g.s.tracked).toBe(b);
  });

  it('follows a quest she takes herself', () => {
    const g = fresh();
    const [a] = mains(g);
    reopen(g, a!, 1);
    g.s.tracked = a!;
    const side = g.c.questOrder.find((id) => g.c.quests[id]!.kind === 'side')!;
    delete g.s.quests[side];
    startQuest(g, side, true);
    // package 69: while a story step is left, a job she takes goes into the quest book; picking it there moves the line
    expect(g.s.tracked).toBe(a);
    step(g, { ...NO_INPUT, cmd: { c: 'track', quest: side } });
    expect(g.s.tracked).toBe(side);
  });

  it('follows the quest whose person she talks to for its step', () => {
    const g = fresh();
    const [a] = mains(g);
    reopen(g, a!, 0);
    g.s.tracked = a!;
    const [qid, i] = withStep(g, 'talk', ['side', 'friend', 'main'], [a!]);
    reopen(g, qid, i);
    const st = g.c.quests[qid]!.steps[i] as Step & { t: 'talk' };
    expect(talkTo(g, cast(g, st.who))).toBe(true);
    expect(g.s.tracked).toBe(qid);
  });

  it('follows the quest whose X she stands on', () => {
    const g = fresh();
    const [a] = mains(g);
    reopen(g, a!, 0);
    g.s.tracked = a!;
    const id = 'sq_dad_trail';
    reopen(g, id, 0);
    const st = g.c.quests[id]!.steps[0]!;
    const p = place(g, st.mark!)!;
    g.s.area = p.area;
    g.s.x = p.x + 0.5;
    g.s.y = p.y + 0.5;
    for (let k = 0; k < 25; k++) step(g, NO_INPUT);
    expect(g.s.tracked).toBe(id);
  });

  // review story-13: chapters 1 and 2 both open, she goes over the west bridge first; the line, star, H hint and
  // bedtime card (all read the tracked quest) follow the chapter whose step she has just done
  it('follows another open chapter when she does one of its steps', () => {
    const g = fresh();
    reopen(g, 'ch1', 0);
    reopen(g, 'ch2', 0);
    g.s.tracked = 'ch1';
    g.s.taken.bridge_bush_60 = 1;
    g.s.taken.bridge_bush_61 = 1;
    pollQuests(g);
    expect(g.s.quests.ch2!.step).toBe(1);
    expect(g.s.tracked).toBe('ch2');
    expect(goalLine(g)!.text).toBe(objective(g, 'ch2'));
  });

  it('stays on her chapter while she stands in its region, though a step of another chapter is done too', () => {
    const g = fresh();
    reopen(g, 'ch1', 0);
    reopen(g, 'ch2', 0);
    g.s.tracked = 'ch1';
    // she is in Heeler Heights (chapter 1's region): one fight there can finish a step in two chapters at once
    const island = g.c.areas.island!;
    const code = g.c.regions.heeler!.code;
    const y = island.region.findIndex((row) => row.includes(code));
    g.s.area = 'island';
    g.s.x = island.region[y]!.indexOf(code) + 0.5;
    g.s.y = y + 0.5;
    g.s.taken.bridge_bush_60 = 1;
    g.s.taken.bridge_bush_61 = 1;
    pollQuests(g);
    expect(g.s.quests.ch2!.step).toBe(1);
    expect(g.s.tracked).toBe('ch1');
  });

  it('shows the den while she fights one', () => {
    const g = fresh();
    const [a] = mains(g);
    reopen(g, a!, 0);
    g.s.tracked = a!;
    g.rt.den = { id: Object.keys(g.c.dens)[0]!, wave: 1, left: 2 };
    const gl = goalLine(g)!;
    expect(gl.den).toBe(true);
    expect(gl.text).toBe(g.c.strings.goal_den!.replace('{w}', '1'));
  });

  // package 57a (D62): a led animal follows with the food anywhere in the bag, so no slot key is named; without the
  // food the line says to get it first
  it('a lead step names no slot key, and asks for the food when she has none', () => {
    const g = fresh();
    const [qid, i] = withStep(g, 'lead', ['main', 'side', 'friend']);
    reopen(g, qid, i);
    g.s.tracked = qid;
    const st = g.c.quests[qid]!.steps[i] as Step & { t: 'lead' };
    const food = g.c.animals[st.animal]!.food!;
    g.s.bag.fill(null);
    g.s.bag[0] = { id: 'stick', n: 1 };
    expect(goalLine(g)!.text).toMatch(/^Get /);
    g.s.bag[5] = { id: food, n: 3 };
    g.s.hot = 0;
    const text = goalLine(g)!.text;
    expect(text).not.toMatch(/press/i);
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(6);
  });

  it('puts the star on the nearest enemy a fight step counts', () => {
    const g = fresh();
    const [qid, i] = withStep(g, 'defeat', ['main']);
    reopen(g, qid, i);
    g.s.tracked = qid;
    const st = g.c.quests[qid]!.steps[i] as Step & { t: 'defeat' };
    const mob = st.mob === 'any' ? 'zombie' : st.mob;
    // out on open ground (package 60: the star sits only on an enemy she can walk to)
    g.s.area = 'island';
    g.s.x = 80.5;
    g.s.y = 64.5;
    rebuildArea(g, 'island');
    g.rt.mobs.length = 0;
    const far = makeMob(g, mob, g.s.x + 8, g.s.y, st.zone ?? '');
    const near = makeMob(g, mob, g.s.x + 3, g.s.y + 1, st.zone ?? '');
    const t = stepTarget(g, qid)!;
    expect(t.x + 0.5).toBeCloseTo(near.x);
    expect(t.y + 0.5).toBeCloseTo(near.y);
    expect(g.rt.targetUp).toBeGreaterThan(0);
    near.gone = true;
    expect(stepTarget(g, qid)!.x + 0.5).toBeCloseTo(far.x);
  });
});

// Dad's third X lies past the fallen gum tree, which only chapter 4's stone axe clears. Until then the trail says so and
// leads to the open chapter, and a chapter picked in the quest book is not taken back by standing at the X.
describe("the third X of Dad's trail", () => {
  const TRAIL = 'sq_dad_trail';
  /** Close the game and open it again from its save. */
  const reopened = (old: Game): Game => {
    const g = boot(content, structuredClone(old.s));
    g.rt.mode = 'play';
    g.rt.talk = null;
    g.rt.cut = null;
    g.rt.card = null;
    g.rt.q = [];
    g.rt.spawnT = 1e9;
    return g;
  };
  /** Two key pieces found, these story quests done and the next one open; she stands in the Square. */
  const onTrail = (done: string[], open: string): Game => {
    const g = newGame(content, { seed: 29, hero: 'ellie' });
    for (const id of done) g.s.quests[id] = { step: content.quests[id]!.steps.length, n: 0, done: true };
    g.s.shards = done.includes('ch3') ? 3 : 2;
    if (done.includes('ch3')) g.s.flags.site_north_bridge = 1;
    g.s.flags['guidance:home2'] = 1;
    reopen(g, open);
    reopen(g, TRAIL, 2);
    give(g, 'key_piece', 2, true);
    g.s.tracked = TRAIL;
    Object.assign(g.s, { area: 'island', x: 80.5, y: 64.5 });
    return reopened(g);
  };
  const marketDay = (): Game => onTrail(['prologue', 'ch1', 'ch2', 'home1'], 'home2');
  const standAtX = (g: Game): void => {
    const x3 = place(g, 'trail_x3')!;
    Object.assign(g.s, { area: x3.area, x: x3.x + 0.5, y: x3.y + 0.5 });
  };
  const wait = (g: Game, steps = 40): void => {
    for (let k = 0; k < steps; k++) step(g, NO_INPUT);
  };

  it.each([
    { name: 'Market Day', open: 'home2', done: ['prologue', 'ch1', 'ch2', 'home1'] },
    { name: 'Warm and Bright', open: 'home3', done: ['prologue', 'ch1', 'ch2', 'home1', 'home2', 'ch3'] },
  ])('names the fallen tree and leads to $name while the grove is shut', ({ name, open, done }) => {
    const g = onTrail(done, open);
    for (const now of [g, reopened(g)]) {
      wait(now);
      expect(now.s.tracked).toBe(TRAIL);
      const text = `The fallen gum tree is in the way: follow "${name}" first.`;
      expect(goalLine(now)).toMatchObject({ qid: TRAIL, text, inside: false });
      // the Journal's row keeps only the first sentence: it must still name the chapter
      expect(goingRows(now).find((row) => row.id === TRAIL)?.next).toBe(text);
      expect(now.rt.target).not.toBeNull();
      expect(now.rt.target).toEqual(stepTarget(now, open));
      expect(guideOf(now).none).toBe(false);
      expect(routeFrom(now).length).toBeGreaterThan(2);
      // H and the Journal's hint lead to the chapter as well, never to the X she cannot reach
      const h = worldHint(now, TRAIL);
      expect(h).toEqual(worldHint(now, open));
      expect(h.at).not.toEqual(place(now, 'trail_x3'));
      expect(hintRoute(now, h)).toEqual(routeFrom(now));
      expect(questHint(now, TRAIL).text).toBe(text);
    }
  });

  it('says the same from inside her cottage', () => {
    const g = marketDay();
    const bed = place(g, 'bed_side')!;
    Object.assign(g.s, { area: bed.area, x: bed.x + 0.5, y: bed.y + 0.5 });
    wait(g);
    expect(goalLine(g)!.text).toBe('The fallen gum tree is in the way: follow "Market Day" first.');
  });

  it('still leads home when the story step is a thing to make', () => {
    const g = marketDay();
    g.s.quests.home2!.step = content.quests.home2!.steps.findIndex((st) => st.t === 'craft');
    wait(g);
    expect(stepTarget(g, 'home2')).toBeNull();
    expect(g.rt.target).toEqual(place(g, 'bed'));
    expect(goalLine(g)!.text).toMatch(/^The fallen gum tree is in the way: follow /);
  });

  it('leads to the X again once the tree is gone, with both key pieces kept', () => {
    const g = onTrail(['prologue', 'ch1', 'ch2', 'home1', 'home2', 'ch3'], 'home3');
    wait(g);
    g.s.taken.fallen_gum = 1;
    g.rt.dirty = true;
    for (const now of [g, reopened(g)]) {
      wait(now);
      expect(now.rt.target).toEqual(place(now, 'trail_x3'));
      expect(guideOf(now).none).toBe(false);
      expect(routeFrom(now).length).toBeGreaterThan(2);
      expect(goalLine(now)!.text).toBe(objective(now, TRAIL));
      expect(count(now, 'key_piece')).toBe(2);
    }
  });

  it('keeps the chapter she picked while she stands at the X, also after reopening the game', () => {
    const g = marketDay();
    standAtX(g);
    step(g, { ...NO_INPUT, cmd: { c: 'track', quest: 'home2' } });
    wait(g);
    expect(g.s.tracked).toBe('home2');
    const again = reopened(g);
    wait(again);
    expect(again.s.tracked).toBe('home2');
    // five steps away and back again
    again.s.x -= 5;
    wait(again);
    standAtX(again);
    wait(again);
    expect(again.s.tracked).toBe('home2');
    // she changes her mind
    step(again, { ...NO_INPUT, cmd: { c: 'track', quest: TRAIL } });
    wait(again);
    expect(again.s.tracked).toBe(TRAIL);
  });

  it('goes back to the trail when she digs up the piece', () => {
    const g = marketDay();
    standAtX(g);
    step(g, { ...NO_INPUT, cmd: { c: 'track', quest: 'home2' } });
    wait(g);
    expect(g.s.tracked).toBe('home2');
    give(g, 'wood_spade', 1, true);
    wait(g);
    expect(count(g, 'key_piece')).toBe(3);
    expect(g.s.quests[TRAIL]!.step).toBe(3);
    expect(g.s.tracked).toBe(TRAIL);
  });
});
