// Package 89: a friend who comes to stay tags along. They arrive with the morning card beside her in the room, follow
// her round the island and through doors (not into the smallest rooms), stay in a save, and go home at dusk.
import { describe, expect, it } from 'vitest';
import { newDay } from '../src/core/clock.ts';
import { DUSK_AT } from '../src/core/cond.ts';
import { BYE_SECS, guestFits, KEEP, SMALL_ROOM, startStay, stayWho } from '../src/core/guests.ts';
import { free, solidAt, TERRAIN, terrainAt } from '../src/core/grid.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { applyFx, charPlace, place, stepTarget } from '../src/core/quests.ts';
import { talkNpc } from '../src/core/npcs.ts';
import { joinAt } from '../src/core/spots.ts';
import { load, migrate, serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { CharDef, Content, Ev, Game, Input, Npc } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const guest = (id: string, flag: string): CharDef => ({
  id,
  name: id,
  role: 'walker',
  group: 'test',
  body: 'biped',
  spots: [{ at: 'mum_garden', if: { flag } }],
  chat: [{ lines: [`${id}: Hello.`] }],
});
const withGuest = (): Content => ({ ...content, chars: { ...content.chars, g1: guest('g1', 't_in') } });

const playing = (g: Game): Game => {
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
    if (g.rt.mode === 'talk' || g.rt.mode === 'card') g.rt.mode = 'play';
    g.rt.talk = null;
  }
  return out;
};
const guestOf = (g: Game): Npc | undefined => g.rt.npcs.find((n) => n.guest);
const near = (g: Game, n: Npc) => Math.hypot(n.x - g.s.x, n.y - g.s.y);

/** A game where g1 is due to come home: she sleeps in the cottage and wakes to their card. */
function arrived(): { g: Game; ev: Ev[] } {
  const g = playing(newGame(withGuest(), { seed: 7, hero: 'ellie' }));
  g.s.flags.t_in = 1;
  enterArea(g, 'cottage', 4.5, 5.5, 'down');
  newDay(g, true);
  const ev = [...g.ev];
  g.ev.length = 0;
  run(g, 2);
  return { g, ev };
}

describe('a friend who comes to stay', () => {
  it('arrives with the morning card and stands beside her in the room', () => {
    const { g, ev } = arrived();
    expect(ev.some((e) => e.t === 'arrive' && e.who === 'g1')).toBe(true);
    expect(g.s.stay).toEqual({ who: 'g1', day: g.s.day });
    expect(stayWho(g)).toBe('g1');
    const n = guestOf(g);
    expect(n?.id).toBe('g1');
    expect(n!.area).toBe('cottage');
    expect(near(g, n!)).toBeLessThan(2);
    // only one of them: not also at their own spot
    expect(g.rt.npcs.filter((x) => x.id === 'g1').length).toBe(1);
    // the quest star finds them with her
    expect(charPlace(g, 'g1')?.area).toBe('cottage');
  });

  it('follows her round the island and never blocks her', () => {
    const { g } = arrived();
    enterArea(g, 'island', 80.5, 80.5, 'right');
    run(g, 2);
    const n = guestOf(g)!;
    expect(n.area).toBe('island');
    expect(near(g, n)).toBeLessThan(2.2);
    // she walks away for 2 seconds, then stops: they catch up and stand close by
    const sx = g.s.x;
    run(g, 120, { ...NO_INPUT, mx: 1 });
    run(g, 30, { ...NO_INPUT, my: 1 });
    expect(Math.hypot(g.s.x - sx, 0)).toBeGreaterThan(3);
    run(g, 150);
    expect(near(g, guestOf(g)!)).toBeLessThan(KEEP + 0.6);
    expect(guestOf(g)!.pass).toBe(true);
  });

  it('comes through doors with her, but waits outside the smallest rooms', () => {
    const { g } = arrived();
    expect(guestFits(g, 'cottage')).toBe(true);
    const small = content.areas.lookout_in!;
    expect(small.w * small.h).toBeLessThanOrEqual(SMALL_ROOM);
    enterArea(g, 'island', 90.5, 102.5, 'down');
    expect(guestOf(g)?.area).toBe('island');
    enterArea(g, 'lookout_in', 3.5, 3.5, 'up');
    expect(guestOf(g)).toBeUndefined();
    // the quest star finds them waiting outside the door
    expect(charPlace(g, 'g1')).toEqual({ area: 'island', x: 90, y: 102 });
    enterArea(g, 'island', 90.5, 102.5, 'down');
    const n = guestOf(g);
    expect(n?.area).toBe('island');
    expect(near(g, n!)).toBeLessThan(2);
  });

  it('arrives beside her clear of the doorway on real house and cave transitions', () => {
    const { g } = arrived();
    enterArea(g, 'island', 74.5, 77.5, 'down');
    for (const [area, x, y, dir] of [
      ['cottage', 6.5, 7.5, 'up'],
      ['island', 74.5, 77.5, 'down'],
      ['cave', 5.5, 6.5, 'up'],
      ['island', 107.5, 9.5, 'down'],
    ] as const) {
      enterArea(g, area, x, y, dir);
      const n = guestOf(g)!;
      expect(n, area).toBeDefined();
      expect(free(g, area, n.x, n.y, 0.3), area).toBe(true);
      expect(near(g, n), area).toBeGreaterThan(0.5);
      expect(near(g, n), area).toBeLessThan(2);
      expect(
        content.areas[area]!.doors.some((d) => d.x === Math.floor(n.x) && d.y === Math.floor(n.y)),
        area,
      ).toBe(false);
    }
  });

  it('never takes her Space from a thing she faces: the sand ahead is dug, not a chat', () => {
    const { g } = arrived();
    const isl = content.areas.island!;
    // a sand tile with open sand to its left to stand on
    let at: [number, number] | null = null;
    for (let y = 1; y < isl.h - 1 && !at; y++)
      for (let x = 2; x < isl.w - 1 && !at; x++)
        if (TERRAIN[terrainAt(isl, x, y)]?.name === 'sand' && TERRAIN[terrainAt(isl, x - 1, y)]?.name === 'sand') {
          enterArea(g, 'island', x - 0.5, y + 0.5, 'right');
          if (free(g, 'island', x - 0.5, y + 0.5, 0.3) && !solidAt(g, 'island', x, y)) at = [x, y];
        }
    expect(at).not.toBe(null);
    applyFx(g, { give: { wood_spade: 1 } });
    const n = guestOf(g)!;
    // the guest stands right where she is looking
    n.x = n.px = at![0] + 0.5;
    n.y = n.py = at![1] + 0.5;
    expect(findTarget(g).kind).toBe('sand');
  });

  it('a mini-game host staying with her brings no gold ring along', () => {
    const { g } = arrived();
    g.s.stay = { who: 'sam', day: g.s.day };
    enterArea(g, 'island', 80.5, 80.5, 'down');
    const n = guestOf(g)!;
    expect(n.id).toBe('sam');
    expect(joinAt(g)).toBe(null);
  });

  it('tracks a visiting game host and falls back to their usual mark after the visit', () => {
    const g = playing(newGame(content, { seed: 7, hero: 'ellie' }));
    g.s.shards = 2;
    g.s.stay = { who: 'sam', day: g.s.day };
    g.s.quests.sq_sam_race = { step: 0, n: 0 };
    g.s.tracked = 'sq_sam_race';
    enterArea(g, 'island', 70.5, 75.5, 'down');
    const n = guestOf(g)!;
    n.x = n.px = 72.5;
    n.y = n.py = 75.5;
    expect(stepTarget(g, 'sq_sam_race')).toEqual({ area: 'island', x: n.x - 0.5, y: n.y - 0.5 });
    expect(g.rt.targetUp).toBe(content.chars.sam!.tall ?? 2);
    n.x = n.px = 73.25;
    expect(stepTarget(g, 'sq_sam_race')).toEqual({ area: 'island', x: n.x - 0.5, y: n.y - 0.5 });
    g.s.quests.sq_robin_hide = { step: 0, n: 0 };
    expect(stepTarget(g, 'sq_robin_hide')).toEqual(place(g, 'school_yard'));
    talkNpc(g, n.k);
    expect(g.rt.mini?.game).toBe('race');

    enterArea(g, 'lookout_in', 3.5, 3.5, 'up');
    expect(guestOf(g)).toBeUndefined();
    expect(stepTarget(g, 'sq_sam_race')).toEqual({ area: 'island', x: 90, y: 102 });
    g.s.stay = null;
    expect(stepTarget(g, 'sq_sam_race')).toEqual(place(g, 'sam'));
  });

  it('a save made during the stay loads with the guest beside her', () => {
    const { g } = arrived();
    enterArea(g, 'island', 80.5, 80.5, 'down');
    run(g, 5);
    const json = serialize(g);
    const g2 = load(withGuest(), json);
    expect(g2.s.stay?.who).toBe('g1');
    const n = guestOf(g2);
    expect(n?.id).toBe('g1');
    expect(near(g2, n!)).toBeLessThan(2);
  });

  it('waves goodbye at dusk and goes home', () => {
    const { g } = arrived();
    enterArea(g, 'island', 80.5, 80.5, 'down');
    run(g, 2);
    g.s.time = DUSK_AT - 0.5;
    const ev = run(g, 40);
    expect(ev.some((e) => e.t === 'fx' && e.id === 'word' && e.item === 'say:bye')).toBe(true);
    expect(guestOf(g)?.clip).toBe('wave');
    run(g, Math.ceil(BYE_SECS * 60) + 5);
    expect(g.s.stay).toBe(null);
    expect(stayWho(g)).toBe('');
    // They are no longer a guest. They walk the rest of the way back to their spot.
    expect(guestOf(g)).toBeUndefined();
    const home = content.areas.island!.places.mum_garden!;
    const n = g.rt.npcs.find((x) => x.id === 'g1');
    expect(n?.relocating).toBe(true);
    expect(near(g, n!)).toBeLessThan(3);
    run(g, 60);
    expect(n?.clip).toBe('walk');
    run(g, 60 * 9);
    expect(n?.relocating).toBe(false);
    expect(n && Math.hypot(n.x - home.x - 0.5, n.y - home.y - 0.5)).toBeLessThan(0.1);
  });

  it('the stay ends on the next morning even if she was away from them', () => {
    const { g } = arrived();
    enterArea(g, 'lookout_in', 3.5, 3.5, 'up');
    newDay(g, true);
    expect(g.s.stay).toBe(null);
  });

  it('a friend who comes to see her with a present stays too', () => {
    const g = playing(newGame(content, { seed: 3, hero: 'ellie' }));
    // a comfortable cottage and a met friend who visits
    for (let i = 0; i < 25; i++) g.s.placed.push({ k: 9000 + i, item: furniture()[i]!, area: 'cottage', x: 1, y: 1 });
    g.s.met.bingo = 1;
    let who = '';
    for (let d = 0; d < 30 && !who; d++) {
      newDay(g, true);
      g.ev.length = 0;
      if (g.s.visit && g.c.chars[g.s.visit.who]?.visit) who = g.s.visit.who;
    }
    expect(who).toBe('bingo');
    expect(g.s.stay?.who).toBe('bingo');
  });

  it('a friend drawn only standing does not tag along', () => {
    const g = playing(newGame(content, { seed: 7, hero: 'ellie' }));
    expect(content.chars.hamm!.role).toBe('fixed');
    startStay(g, 'hamm');
    expect(g.s.stay).toBe(null);
  });

  it('an old save with no stay loads with nobody staying', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const raw = JSON.parse(serialize(g));
    delete raw.stay;
    const s = migrate(content, raw);
    expect(s.stay).toBe(null);
  });
});

function furniture(): string[] {
  return Object.keys(content.items).filter((id) => content.items[id]!.kind === 'furniture');
}
