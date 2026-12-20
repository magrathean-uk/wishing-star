import { describe, expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import { newGame } from '../src/core/state.ts';
import { enterArea } from '../src/core/hero.ts';
import { activeSpot, npcBeside, npcNear, refreshNpcs, stepNpcs, talkNpc } from '../src/core/npcs.ts';
import { skipTalk } from '../src/core/talk.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { charPlace, stepTarget } from '../src/core/quests.ts';
import { load, serialize } from '../src/core/save.ts';
import { NIGHT_AT } from '../src/core/cond.ts';

function mapChat() {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.cut = g.rt.talk = null;
  g.rt.q.length = 0;
  g.s.quests.prologue!.step = 2;
  g.s.x = 7.5;
  g.s.y = 5.5;
  g.s.dir = 'right';
  refreshNpcs(g);
  const dad = g.rt.npcs.find((n) => n.id === 'dad')!;
  talkNpc(g, dad.k);
  expect(g.rt.talk).toBeTruthy();
  for (let t = 0; t < 90; t++) step(g, NO_INPUT);
  expect(g.rt.npcs).toContain(dad);
  skipTalk(g);
  step(g, NO_INPUT);
  expect(g.s.quests.prologue?.step).toBe(3);
  expect(g.rt.departures?.length).toBe(2);
  return g;
}

describe('when a conversation changes where a neighbour belongs', () => {
  it('takes a clear route to the door, spaced apart, without blocking it or giving an extra talk', () => {
    const g = mapChat();
    const before = serialize(g);
    const trips = g.rt.departures!;
    const keys = trips.map((t) => t.person.k);
    const crossed: string[] = [];
    let closest = 100;
    let walks = 0;
    for (let tick = 0; tick < 420; tick++) {
      if (tick % 13 === 0) refreshNpcs(g);
      expect(g.rt.npcs.some((n) => keys.includes(n.k))).toBe(false);
      if (trips.length === 2 && !trips[0]!.crossed && !trips[1]!.crossed) {
        const [u, v] = trips.map((t) => t.person);
        closest = Math.min(closest, Math.hypot(u!.x - v!.x, u!.y - v!.y));
      }
      for (const { person: n, door, crossed: done } of trips) {
        if (done === 1) {
          expect(n.x).toBe(door!.x + 0.5);
          expect(n.y).toBe(door!.y + 0.5);
          crossed.push(n.id);
        }
        if (n.clip === 'walk') walks++;
        expect(Math.hypot(n.x - n.px, n.y - n.py)).toBeLessThan(0.05);
        expect(g.rt.solid.cottage![Math.floor(n.y) * 16 + Math.floor(n.x)]).toBe(0);
      }
      stepNpcs(g);
    }
    expect(closest).toBeGreaterThan(0.9);
    expect(walks).toBeGreaterThan(240);
    expect(crossed.sort()).toEqual(['dad', 'mum']);
    expect(trips).toHaveLength(0);
    expect(serialize(g)).toBe(before);
    expect(stepTarget(g, 'prologue')).toEqual(charPlace(g, 'grandad'));
  });

  it('keeps the doorway clear when she steps outside first, and brings them through in turn', () => {
    const g = mapChat();
    for (let t = 0; t < 45; t++) stepNpcs(g);
    enterArea(g, 'island', 74.5, 77.5, 'up');
    const pair = g.rt.npcs.filter((n) => n.id === 'dad' || n.id === 'mum');
    expect(pair.length).toBe(2);
    expect(pair.every((n) => n.hidden)).toBe(true);
    expect(npcNear(g)).toBeNull();
    expect(npcBeside(g)).toBeNull();
    const seen = new Map<string, number>();
    const home = new Set<string>();
    for (let t = 0; t < 750; t++) {
      stepNpcs(g);
      if (t % 30 === 0) refreshNpcs(g);
      for (const n of pair) {
        if (n.hidden) continue;
        if (!seen.has(n.id)) {
          seen.set(n.id, t);
          expect(Math.hypot(n.x - 74.5, n.y - 76.5)).toBeLessThan(0.2);
        }
        if (n.x === n.hx && n.y === n.hy) home.add(n.id);
      }
    }
    expect(seen.get('dad')! - seen.get('mum')!).toBeGreaterThan(32);
    expect(seen.get('dad')!).toBeLessThanOrEqual(120);
    expect(home.size).toBe(2);
    expect(g.rt.departures).toHaveLength(0);
    expect(g.rt.npcs.filter((n) => n.id === 'mum')).toHaveLength(1);
  });

  it('replans around Amelia and keeps the quest marker on a traveller', () => {
    const g = mapChat();
    enterArea(g, 'island', 74.5, 77.5, 'up');
    for (let t = 0; t < 188; t++) stepNpcs(g);
    const n = g.rt.npcs.find((o) => o.id === 'mum')!;
    g.s.x = n.path![n.pi + 2]! + 0.5;
    g.s.y = n.path![n.pi + 3]! + 0.5;
    let gaveWay = false;
    let nearest = Infinity;
    for (let i = 0; i < 600 && n.relocating; i++) {
      expect(charPlace(g, 'mum')).toMatchObject({ area: 'island', x: Math.floor(n.x), y: Math.floor(n.y) });
      stepNpcs(g);
      gaveWay ||= !!n.yielded;
      nearest = Math.min(nearest, Math.hypot(n.x - g.s.x, n.y - g.s.y));
    }
    expect(gaveWay).toBe(true);
    expect(nearest).toBeGreaterThan(0.75);
    expect([n.x, n.y]).toEqual([n.hx, n.hy]);
  });

  it('walks round newly placed furniture and waves if every route closes', () => {
    for (const closed of [false, true]) {
      const g = mapChat();
      const trip = g.rt.departures!.find((t) => t.person.id === 'mum')!;
      const n = trip.person;
      const solid = g.rt.solid.cottage!;
      const w = g.c.areas.cottage!.w;
      const x = n.path![0]!,
        y = n.path![1]!;
      if (closed) solid.fill(1, y * w, (y + 1) * w);
      else solid[x + w * y] = 1;
      let wave = false;
      for (let i = 0; i < 500 && !trip.crossed; i++) {
        stepNpcs(g);
        wave ||= n.clip === 'wave';
        expect(solid[Math.floor(n.y) * w + Math.floor(n.x)]).toBe(0);
      }
      expect(wave).toBe(closed);
      expect(trip.crossed).toBe(1);
      expect(trip.door === undefined).toBe(closed);
    }
  });

  it('resumes a mid-exit save with the same map and story, without a second pair of parents', () => {
    const g = mapChat();
    for (let i = 0; i < 75; i++) stepNpcs(g);
    const s = serialize(g);
    expect(s).not.toMatch(/"departures"|"relocating"/);
    const next = load(content, s);
    expect(next.s.quests.prologue?.step).toBe(3);
    expect(next.s.bag).toEqual(g.s.bag);
    expect(next.rt.departures).toBeUndefined();
    expect(next.rt.npcs.some((n) => n.id === 'dad' || n.id === 'mum')).toBe(false);
    enterArea(next, 'island', 74.5, 77.5, 'down');
    expect(next.rt.npcs.filter((n) => n.id === 'dad' || n.id === 'mum')).toHaveLength(2);
  });

  it('keeps the clock on the map in sync with a daytime trader and a night stall', () => {
    const g = newGame(content, { hero: 'ellie' });
    g.s.flags.trader = 1;
    g.s.shards = 6;
    const trader = Object.values(content.chars).find((c) => c.spots.some((s) => s.at === 'square_s' && s.dayOnly))!;
    g.s.home[trader.id] = 1;
    g.s.home.baku = 1;
    for (const night of [false, true, false]) {
      g.s.time = night ? NIGHT_AT : 30;
      expect(Boolean(activeSpot(g, trader))).toBe(!night);
      expect(Boolean(charPlace(g, trader.id))).toBe(!night);
      expect(Boolean(charPlace(g, 'baku'))).toBe(night);
    }
  });
});
