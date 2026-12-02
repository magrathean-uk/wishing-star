// Package 89: interactions are acted out on screen. A hug brings the two together and holds (Koala is lifted into her
// arms), a piggyback carries the rider on the carrier's back for a few steps, a high five claps, a dance bops; the
// first talk of the day starts it; walking off ends it; both end on open ground.
import { describe, expect, it } from 'vitest';
import { ACT_LOCK, actAt, actDue, actPose, startAct } from '../src/core/acts.ts';
import { free } from '../src/core/grid.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { refreshNpcs, talkNpc } from '../src/core/npcs.ts';
import { give } from '../src/core/bag.ts';
import { wear } from '../src/core/gear.ts';
import { applyFx, questEvent } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Ev, Game, Input, Npc } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const fresh = (hero = 'ellie'): Game => {
  const g = newGame(content, { seed: 7, hero });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.q = [];
  g.rt.spawnT = 1e9;
  for (const id in g.s.quests) g.s.quests[id]!.done = true;
  return g;
};
const run = (g: Game, n: number, inp: Input = NO_INPUT): Ev[] => {
  const out: Ev[] = [];
  for (let i = 0; i < n; i++) {
    step(g, inp);
    out.push(...g.ev);
    g.ev.length = 0;
  }
  return out;
};
/** Press Space through a talk until it closes. */
const finishTalk = (g: Game): Ev[] => {
  const out: Ev[] = [];
  for (let i = 0; i < 400 && g.rt.talk; i++)
    out.push(...run(g, 1, i % 6 === 0 ? { ...NO_INPUT, act: true } : NO_INPUT));
  return out;
};
/** Put someone beside her on open ground, in her area, and return them. */
const beside = (g: Game, id: string, at: string): Npc => {
  const p = content.areas.island!.places[at]!;
  let x = p.x + 0.5;
  let y = p.y + 0.5;
  // an open row of 6 tiles to the right for her and the friend
  outer: for (let dy = 0; dy < 12; dy++)
    for (let dx = -6; dx < 6; dx++) {
      let ok = true;
      for (let i = -4; i <= 5; i++) if (!free(g, 'island', x + dx + i, y + dy, 0.35)) ok = false;
      if (ok) {
        x += dx;
        y += dy;
        break outer;
      }
    }
  // (already moved in, not waiting for a morning card)
  g.s.home[id] = 1;
  enterArea(g, 'island', x, y, 'right');
  refreshNpcs(g);
  let n = g.rt.npcs.find((m) => m.id === id);
  if (!n) throw new Error(`${id} is not here`);
  n.x = n.px = x + 1;
  n.y = n.py = y;
  n.hx = n.x;
  n.hy = n.y;
  n.roam = 0;
  n = g.rt.npcs.find((m) => m.id === id)!;
  return n;
};

describe('acts on screen', () => {
  it('Koala hugs her: the first talk of the day says so, then Koala is lifted into her arms', () => {
    const g = fresh('ellie');
    const n = beside(g, 'koala', 'mum_garden');
    expect(actDue(g, 'koala')).toBe('hug');
    talkNpc(g, n.k);
    expect(g.rt.talk?.lines.join(' ')).toContain('hug');
    finishTalk(g);
    const r = g.rt.act!;
    expect(r.kind).toBe('hug');
    expect(r.small).toBe(1);
    run(g, 60);
    // held in her arms: in front of her, lifted, laughing, and she laughs too
    const k = g.rt.npcs.find((m) => m.k === n.k)!;
    expect(Math.abs(k.x - g.s.x)).toBeLessThan(0.3);
    expect(k.y).toBeGreaterThan(g.s.y);
    const kp = actPose(r, 1);
    expect(kp.lift).toBeGreaterThan(0.2);
    expect(kp.clip).toBe('laugh');
    expect(actPose(r, 0).clip).toBe('laugh');
    const ev = run(g, 200);
    expect(g.rt.act).toBe(null);
    expect(ev.some((e) => e.t === 'fx' && e.id === 'heart')).toBe(true);
    // once a day: the next talk is small talk
    expect(actDue(g, 'koala')).toBe(null);
  });

  it('when Koala plays, Ellie lifts Koala into a hug', () => {
    const g = fresh('koala');
    const n = beside(g, 'ellie', 'mum_garden');
    expect(startAct(g, 'hug', n.k)).toBe(true);
    expect(g.rt.act!.small).toBe(0);
    run(g, 60);
    expect(actPose(g.rt.act!, 0).lift).toBeGreaterThan(0.2);
  });

  it('Robin gives her a piggyback: she rides on Robin back while Robin walks a few steps', () => {
    const g = fresh('ellie');
    g.s.shards = 2;
    const n = beside(g, 'robin', 'robin');
    talkNpc(g, n.k);
    expect(g.rt.talk!.text).toBe('Piggyback ride? Hop on my back!');
    finishTalk(g);
    const r = g.rt.act!;
    expect(r.kind).toBe('piggy');
    expect(r.carry).toBe(1);
    expect(r.far).toBeGreaterThanOrEqual(1);
    const x0 = g.s.x;
    run(g, Math.round(60 * (0.85 + r.walk * 0.5)));
    const robin = g.rt.npcs.find((m) => m.k === n.k)!;
    // on her back: just behind and drawn behind, lifted, cheering; Robin walks
    expect(Math.abs(g.s.x - robin.x)).toBeLessThan(0.3);
    expect(g.s.y).toBeLessThan(robin.y);
    expect(actPose(r, 0).lift).toBeGreaterThan(0.4);
    expect(actPose(r, 0).clip).toBe('cheer');
    expect(actPose(r, 1).clip).toBe('walk');
    run(g, 400);
    expect(g.rt.act).toBe(null);
    // they went somewhere, and she stands on open ground
    expect(Math.abs(g.s.x - x0)).toBeGreaterThan(0.4);
    expect(free(g, g.s.area, g.s.x, g.s.y, 0.28)).toBe(true);
  });

  it('Robin asks for a ride when the taller hero is the carrier', () => {
    const g = fresh('woody');
    g.s.shards = 2;
    const n = beside(g, 'robin', 'robin');
    talkNpc(g, n.k);
    expect(g.rt.talk!.text).toBe('Piggyback ride? Can I hop on your back?');
    finishTalk(g);
    expect(g.rt.act?.kind).toBe('piggy');
    expect(g.rt.act?.carry).toBe(0);
  });

  it('a high five claps between them, a dance bops; walking off ends an act early', () => {
    const g = fresh('ellie');
    g.s.shards = 2;
    const n = beside(g, 'sam', 'sam');
    expect(startAct(g, 'five', n.k)).toBe(true);
    const ev = run(g, 60);
    expect(ev.some((e) => e.t === 'fx' && e.id === 'word' && e.item === 'say:five')).toBe(true);
    run(g, 60);
    expect(g.rt.act).toBe(null);
    expect(startAct(g, 'dance', n.k)).toBe(true);
    run(g, Math.round(60 * ACT_LOCK) + 2, { ...NO_INPUT, mx: 1 });
    expect(g.rt.act).toBe(null);
  });

  it('a quest waiting for their game comes first: the act waits for the next talk', () => {
    const g = fresh('ellie');
    g.s.shards = 2;
    const qid = g.c.questOrder.find((id) => g.c.quests[id]!.steps.some((st) => st.t === 'mini' && st.game === 'race'))!;
    const i = g.c.quests[qid]!.steps.findIndex((st) => st.t === 'mini' && st.game === 'race');
    g.s.quests[qid] = { step: i, n: 0 };
    const n = beside(g, 'sam', 'sam');
    talkNpc(g, n.k);
    expect(g.rt.mini?.game).toBe('race');
    expect(g.rt.act ?? null).toBe(null);
    expect(actDue(g, 'sam')).toBe('five');
  });

  it("in a host's gold ring the prompt says Talk while their act is due, then Play (review people-24)", () => {
    const g = fresh('ellie');
    g.s.shards = 2;
    const n = beside(g, 'robin', 'robin');
    g.rt.npcs = [n];
    g.s.dir = 'left';
    expect(actDue(g, 'robin')).toBe('piggy');
    let t = findTarget(g);
    expect([t.kind, t.k, t.hint]).toEqual(['npc', n.k, 'talk']);
    // the piggyback is done for today: now the ring offers her game
    g.s.flags['act:robin'] = g.s.day;
    t = findTarget(g);
    expect([t.kind, t.k, t.hint]).toEqual(['npc', n.k, 'play']);
  });

  it("a quest waiting for a host's game skips the act, so the ring says Play (review people-24)", () => {
    const g = fresh('ellie');
    g.s.shards = 2;
    const qid = g.c.questOrder.find((id) => g.c.quests[id]!.steps.some((st) => st.t === 'mini' && st.game === 'race'))!;
    const i = g.c.quests[qid]!.steps.findIndex((st) => st.t === 'mini' && st.game === 'race');
    g.s.quests[qid] = { step: i, n: 0 };
    const n = beside(g, 'sam', 'sam');
    g.rt.npcs = [n];
    expect(actDue(g, 'sam')).toBe('five');
    const t = findTarget(g);
    expect([t.kind, t.k, t.hint]).toEqual(['npc', n.k, 'play']);
  });

  it("Mum's hug is acted out every time and fills her hearts", () => {
    const g = fresh('ellie');
    const n = beside(g, 'mum', 'mum_garden');
    g.s.hp = 2;
    talkNpc(g, n.k);
    finishTalk(g);
    expect(g.rt.act?.kind).toBe('hug');
    expect(g.s.hp).toBe(g.s.maxHp);
    // side by side: they lean in towards each other
    run(g, 50);
    const r = g.rt.act!;
    expect(r.small).toBe(-1);
    expect(Math.sign(actPose(r, 0).ang)).toBe(r.side);
    const mum = actAt(r, 1);
    expect(Math.abs(mum.x - g.s.x)).toBeLessThan(0.9);
  });

  it('Mum hugs after the home fight when nearby and restores both kinds of hearts', () => {
    const g = fresh();
    const fight = content.quests.home1!.steps.findIndex((s) => s.t === 'defeat' && s.mob === 'zombie');
    g.s.quests.home1 = { step: fight, n: 0 };
    const plot = content.areas.island!.places.plot_mid!;
    enterArea(g, plot.area, plot.x + 0.5, plot.y + 0.5, 'down');
    give(g, 'iron_helmet');
    wear(g, 'iron_helmet');
    g.s.hp = 1;
    g.s.shield = 0;
    questEvent(g, 'defeat', 'zombie');
    expect(g.s.hp).toBe(1);
    questEvent(g, 'defeat', 'zombie');
    expect(g.s.quests.home1!.step).toBe(fight + 1);
    expect(g.s.hp).toBe(g.s.maxHp);
    expect(g.s.shield).toBeGreaterThan(0);
    run(g, 65);
    expect(g.rt.talk?.text).toBe('You kept our home safe! Now a hug, and bed.');
    expect(g.rt.act).toBeFalsy();
    const mum = g.rt.npcs.find((n) => n.id === 'mum')!;
    expect(g.rt.q.length).toBeGreaterThan(0);
    const events = finishTalk(g);
    expect(g.rt.fun).toBeFalsy();
    expect(events).toContainEqual({ t: 'act', kind: 'together', id: 'hug' });
    expect(g.rt.act?.kind).toBe('hug');
    expect(g.rt.act?.npc).toBe(mum.k);
  });

  it('does not pull Mum from far away for the home fight hug', () => {
    const g = fresh();
    beside(g, 'mum', 'mum_garden');
    const fight = content.quests.home1!.steps.findIndex((s) => s.t === 'defeat' && s.mob === 'zombie');
    g.s.quests.home1 = { step: fight, n: 1 };
    g.s.hp = 1;
    questEvent(g, 'defeat', 'zombie');
    expect(g.s.hp).toBe(g.s.maxHp);
    run(g, 65);
    const mum = g.rt.npcs.find((n) => n.id === 'mum')!;
    mum.x = mum.px = mum.hx = g.s.x + 10;
    mum.y = mum.py = mum.hy = g.s.y;
    finishTalk(g);
    run(g, 1);
    expect(g.rt.act).toBeFalsy();
    expect(mum.x).toBeGreaterThan(g.s.x + 3);
  });

  it('restores hearts without moving anyone when Mum is absent after the home fight', () => {
    const g = fresh();
    const fight = content.quests.home1!.steps.findIndex((s) => s.t === 'defeat' && s.mob === 'zombie');
    g.s.quests.home1 = { step: fight, n: 1 };
    g.s.hp = 1;
    questEvent(g, 'defeat', 'zombie');
    expect(g.s.hp).toBe(g.s.maxHp);
    run(g, 65);
    g.rt.npcs = g.rt.npcs.filter((n) => n.id !== 'mum');
    finishTalk(g);
    run(g, 1);
    expect(g.rt.act).toBeFalsy();
  });

  it('keeps the prologue hug effect and its on-screen action', () => {
    const g = fresh();
    const mum = beside(g, 'mum', 'mum_garden');
    const prologue = content.quests.prologue!.steps.find((s) => s.t === 'talk' && s.who === 'mum')!;
    g.s.hp = 1;
    applyFx(g, prologue.fx!);
    expect(g.s.hp).toBe(g.s.maxHp);
    run(g, 1);
    expect(g.rt.act?.kind).toBe('hug');
    expect(g.rt.act?.npc).toBe(mum.k);
  });
});
