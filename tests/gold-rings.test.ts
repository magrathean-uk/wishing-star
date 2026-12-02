// G, 22 Nov 2026, on the iPad: "cut the bushes on the bridge: only recognises done, once i cross the bridge"; "play hide
// and seek: hard to open ... it must display a round on the ground to show where to press space"; "place the stand in
// cottage, again, not easy to find". Plain Node, no browser.
import { describe, expect, it } from 'vitest';
import { give, plotRect } from '../src/core/bag.ts';
import { canPlace, placeItem, removeAt } from '../src/core/build.ts';
import { wear } from '../src/core/gear.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { refreshNpcs } from '../src/core/npcs.ts';
import { objective, pollQuests, stepTarget } from '../src/core/quests.ts';
import { HOST_RING, joinAt, joinSpots, placeSpot } from '../src/core/spots.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Dir, Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const DIRS: Dir[] = ['down', 'up', 'left', 'right'];

function playing(): Game {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.rt.talk = null;
  g.rt.q = [];
  g.rt.mobs.length = 0;
  return g;
}

describe('a step to cut things in the way', () => {
  it('the bridge bushes step is done when the last bush is cut, on this side of the bridge', () => {
    const g = playing();
    g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 }, ch2: { step: 0, n: 0, done: false, day: 1 } };
    g.s.tracked = 'ch2';
    enterArea(g, 'island', 56.5, 60.5, 'left');
    g.s.taken.bridge_bush_60 = 1;
    pollQuests(g);
    expect(g.s.quests.ch2!.step).toBe(0);
    g.s.taken.bridge_bush_61 = 1;
    pollQuests(g);
    expect(g.s.quests.ch2!.step).toBe(1);
  });

  it('the bushes go to a real sword cut and the step moves on there and then', () => {
    const g = playing();
    g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 }, ch2: { step: 0, n: 0, done: false, day: 1 } };
    g.s.tracked = 'ch2';
    give(g, 'wood_sword', 1, true);
    wear(g, 'wood_sword');
    enterArea(g, 'island', 54.5, 60.5, 'left');
    g.rt.npcs.length = 0;
    for (const y of [60.5, 61.5]) {
      g.s.x = 54.5;
      g.s.y = y;
      g.s.dir = 'left';
      step(g, { ...NO_INPUT, act: true });
      for (let i = 0; i < 40; i++) step(g, NO_INPUT);
    }
    expect(g.s.taken.bridge_bush_60).toBe(1);
    expect(g.s.taken.bridge_bush_61).toBe(1);
    expect(g.s.quests.ch2!.step).toBeGreaterThan(0);
  });

  it('every step that says to cut or chop through something lists the things in the way', () => {
    for (const q of Object.values(content.quests))
      for (const st of q.steps)
        if (st.t === 'reach' && /^(Cut|Chop) (the|through)\b/.test(st.goal ?? ''))
          expect(st.clear?.length, `${q.id}: ${st.goal}`).toBeGreaterThan(0);
  });
});

describe('the gold ring round a mini-game start', () => {
  it('anywhere in a game post ring, facing any way, Space starts its game', () => {
    const g = playing();
    g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 } };
    enterArea(g, 'island', 61.5, 10.5, 'down');
    g.rt.npcs.length = 0;
    rebuildArea(g, 'island');
    const post = joinSpots(g).find((sp) => sp.game === 'puddles' && sp.obj >= 0)!;
    expect(post).toBeTruthy();
    for (const r of [1, post.r - 0.05])
      for (let a = 0; a < 8; a++)
        for (const d of DIRS) {
          const x = post.x + Math.cos((a * Math.PI) / 4) * r;
          const y = post.y + Math.sin((a * Math.PI) / 4) * r;
          if (Math.floor(x) === 61 && Math.floor(y) === 8) continue;
          g.s.x = x;
          g.s.y = y;
          g.s.dir = d;
          expect(joinAt(g)?.game, `r ${r} at ${a} facing ${d}`).toBe('puddles');
          const t = findTarget(g);
          expect(t.kind === 'obj' && t.obj?.id === 'puddle_post', `r ${r} at ${a} facing ${d}`).toBe(true);
        }
    g.s.x = post.x + 0.5;
    g.s.y = post.y + 1.2;
    g.s.dir = 'down';
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.mini?.game).toBe('puddles');
  });

  it('a host who walks about has a ring under their feet; Space in it plays, facing away', () => {
    const g = playing();
    g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 } };
    enterArea(g, 'island', 30.5, 75.5, 'down');
    refreshNpcs(g);
    const pando = g.rt.npcs.find((n) => n.id === 'pando');
    expect(pando, 'Pando is about in the park').toBeTruthy();
    g.rt.npcs = [pando!];
    const sp = joinSpots(g).find((j) => j.k === pando!.k)!;
    expect(sp.game).toBe('hide');
    expect(sp.r).toBe(HOST_RING);
    g.s.x = pando!.x + 1.2;
    g.s.y = pando!.y;
    g.s.dir = 'right';
    const t = findTarget(g);
    expect(t.kind).toBe('npc');
    expect(t.k).toBe(pando!.k);
    expect(t.hint).toBe('play');
    g.s.x = pando!.x + HOST_RING + 0.6;
    expect(joinAt(g)).toBeNull();
  });

  it('in a post ring, facing Mum, Space talks to her; facing away, it plays (issue 2)', () => {
    // home, day 2: the one tile between Mum and the hide-and-seek post is inside the post's ring
    const g = playing();
    g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 }, ch1: { step: 99, n: 0, done: true, day: 1 } };
    g.s.flags.day2 = 1;
    g.s.day = 2;
    enterArea(g, 'island', 86.5, 74.5, 'up');
    refreshNpcs(g);
    rebuildArea(g, 'island');
    const mum = g.rt.npcs.find((n) => n.id === 'mum')!;
    expect(mum, 'Mum is home on day 2').toBeTruthy();
    mum.x = 86.5;
    mum.y = 73.5;
    mum.mark = 0;
    g.rt.npcs = [mum];
    const post = content.areas.island!.objects[joinAt(g)!.obj]!;
    expect(post.id).toBe('home_hide_post');
    let t = findTarget(g);
    expect([t.kind, t.k, t.hint]).toEqual(['npc', mum.k, 'talk']);
    g.s.dir = 'down';
    t = findTarget(g);
    expect([t.kind, t.obj?.id, t.hint]).toEqual(['obj', 'home_hide_post', 'play']);
  });

  it('the playground chest above the hide post opens from all 3 free sides; facing nothing, the ring plays (issue 2)', () => {
    const h = playing();
    h.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 }, ch1: { step: 99, n: 0, done: true, day: 1 } };
    h.s.stars.hide = 1;
    h.s.flags.day2 = 1;
    enterArea(h, 'island', 30.5, 68.5, 'down');
    h.rt.npcs.length = 0;
    rebuildArea(h, 'island');
    for (const [x, y, d] of [
      [30.5, 68.5, 'down'],
      [29.5, 69.5, 'right'],
      [31.5, 69.5, 'left'],
    ] as const) {
      h.s.x = x;
      h.s.y = y;
      h.s.dir = d;
      const u = findTarget(h);
      expect([u.kind, u.obj?.id], `at ${x}, ${y} facing ${d}`).toEqual(['obj', 'chest_playground']);
    }
    h.s.x = 29.5;
    h.s.y = 69.5;
    h.s.dir = 'down';
    expect(joinAt(h)?.game).toBe('hide');
    expect(findTarget(h).obj?.id).toBe('pando_hide_post');
  });
});

describe('the gold ring where a place step thing goes', () => {
  function home1(): Game {
    const g = playing();
    g.s.quests = { home1: { step: 2, n: 0, done: false, day: 1 } };
    g.s.tracked = 'home1';
    expect(content.quests.home1!.steps[2]).toMatchObject({ t: 'place', item: 'armour_stand' });
    give(g, 'armour_stand', 1, true);
    enterArea(g, 'cottage', 4.5, 5.5, 'down');
    g.rt.npcs = [];
    return g;
  }

  it('in the cottage the stand has a spot, the line says what to press, and the star points there', () => {
    const g = home1();
    const sp = placeSpot(g)!;
    expect(sp).toBeTruthy();
    expect(objective(g, 'home1')).toBe('Put the armour stand in the gold ring. Press Space.');
    expect(stepTarget(g, 'home1')).toEqual({ area: 'cottage', x: sp.x, y: sp.y });
  });

  it('Space beside the ring, facing away, puts the stand there and the step is done', () => {
    const g = home1();
    const sp = placeSpot(g)!;
    g.s.x = sp.x + 0.5;
    g.s.y = sp.y + sp.h + 0.6;
    g.s.dir = 'down';
    const t = findTarget(g);
    expect(t.kind).toBe('questPlace');
    step(g, { ...NO_INPUT, act: true });
    expect(g.s.placed.some((p) => p.item === 'armour_stand' && p.x === sp.x && p.y === sp.y)).toBe(true);
    for (let i = 0; i < 12; i++) step(g, NO_INPUT);
    expect(g.s.quests.home1!.step).toBe(3);
  });

  it('out on the island, away from home, there is no ring and the line is the step goal', () => {
    const g = home1();
    enterArea(g, 'island', 40.5, 60.5, 'down');
    expect(placeSpot(g)).toBeNull();
    expect(objective(g, 'home1')).toBe('Place the stand in your cottage');
  });

  it('every place step in the game gets a spot at home', () => {
    for (const q of Object.values(content.quests))
      q.steps.forEach((st, i) => {
        if (st.t !== 'place') return;
        const g = playing();
        g.s.quests = { [q.id]: { step: i, n: 0, done: false, day: 1 } };
        g.s.tracked = q.id;
        give(g, st.item, st.n ?? 1, true);
        const where = content.items[st.item]?.place?.where;
        if (where === 'plot' || st.where === 'plot') {
          const gate = content.areas.island!.places.plot_gate!;
          enterArea(g, 'island', gate.x + 0.5, gate.y + 2.5, 'down');
        } else enterArea(g, 'cottage', 4.5, 5.5, 'down');
        g.rt.npcs = [];
        expect(placeSpot(g), `${q.id} step ${i}: ${st.item}`).not.toBeNull();
      });
  });
});

describe('plot placement steps', () => {
  function setup(qid: 'home1' | 'home3', item: string): Game {
    const g = playing();
    const index = content.quests[qid]!.steps.findIndex((st) => st.t === 'place' && st.item === item);
    g.s.quests = { [qid]: { step: index, n: 0, done: false, day: 1 } };
    g.s.tracked = qid;
    give(g, item, 8, true);
    enterArea(g, 'cottage', 4.5, 5.5, 'down');
    g.rt.npcs = [];
    return g;
  }

  function put(g: Game, item: string): [number, number] {
    const a = g.c.areas[g.s.area]!;
    for (let y = 1; y < a.h - 1; y++)
      for (let x = 1; x < a.w - 1; x++)
        if (canPlace(g, item, x, y) === null) {
          expect(placeItem(g, item, x, y)).toBe(true);
          return [x, y];
        }
    throw new Error(`No space for ${item}`);
  }

  it.each([
    ['home1', 'sign_item'],
    ['home3', 'torch'],
  ] as const)('%s ignores legal cottage placements and directs the player to the plot', (qid, item) => {
    const g = setup(qid, item);
    const initial = g.s.quests[qid]!.step;
    for (let i = 0; i < 4; i++) put(g, item);
    pollQuests(g);
    expect(g.s.quests[qid]!.step).toBe(initial);
    expect(placeSpot(g)).toBeNull();
    expect(stepTarget(g, qid)).toMatchObject({ area: 'island' });
    const plot = plotRect(g);
    enterArea(g, 'island', plot.x + 3.5, plot.y + 3.5, 'down');
    expect(placeSpot(g)?.area).toBe('island');
  });

  it('completes the sign step on a legal plot placement', () => {
    const g = setup('home1', 'sign_item');
    const initial = g.s.quests.home1!.step;
    const plot = plotRect(g);
    enterArea(g, 'island', plot.x + 3.5, plot.y + 3.5, 'down');
    put(g, 'sign_item');
    expect(g.s.quests.home1!.step).toBe(initial + 1);
  });

  it('ignores matching island placements outside the plot', () => {
    const g = setup('home1', 'sign_item');
    const initial = g.s.quests.home1!.step;
    const plot = plotRect(g);
    g.s.placed.push({ k: 100, item: 'sign_item', area: 'island', x: plot.x - 1, y: plot.y });
    pollQuests(g);
    expect(g.s.quests.home1!.step).toBe(initial);
  });

  it('counts existing plot torches, but not a torch picked up and placed again', () => {
    const g = setup('home3', 'torch');
    const initial = g.s.quests.home3!.step;
    const plot = plotRect(g);
    enterArea(g, 'island', plot.x + 3.5, plot.y + 3.5, 'down');
    const [x, y] = put(g, 'torch');
    for (let i = 0; i < 4; i++) {
      expect(removeAt(g, x, y)).toBe(true);
      expect(placeItem(g, 'torch', x, y)).toBe(true);
      expect(g.s.quests.home3!.step).toBe(initial);
    }
    expect(g.s.quests.home3!.n).toBe(1);
    put(g, 'torch');
    put(g, 'torch');
    expect(g.s.quests.home3!.step).toBe(initial);
    put(g, 'torch');
    expect(g.s.quests.home3!.step).toBe(initial + 1);
  });

  it('polling accepts four pre-existing plot torches and a pre-existing plot sign', () => {
    for (const [qid, item, n] of [
      ['home1', 'sign_item', 1],
      ['home3', 'torch', 4],
    ] as const) {
      const g = setup(qid, item);
      const initial = g.s.quests[qid]!.step;
      const plot = plotRect(g);
      // These items were placed before the step became active.
      for (let i = 0; i < n; i++) g.s.placed.push({ k: 100 + i, item, area: 'island', x: plot.x + i, y: plot.y });
      pollQuests(g);
      expect(g.s.quests[qid]!.step).toBe(initial + 1);
    }
  });
});
