// Package 51 (G: "hard to pick up dog"): small finds on the ground are walked over, so Space reaches them from on
// top or beside them facing any way; a wandering animal has a wider reach and stands still once patted; the quest's
// one wins when several things are in reach. Plain Node, no browser.
import { describe, expect, it } from 'vitest';
import { ANIMAL_REACH, addAnimal, refreshBeasts } from '../src/core/animals.ts';
import { count, NIGHT_AT } from '../src/core/cond.ts';
import { rebuildArea, TERRAIN } from '../src/core/grid.ts';
import { enterArea, findTarget, PICK_REACH } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Dir, Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const DIRS: Dir[] = ['down', 'up', 'left', 'right'];
const playing = (): Game => {
  const g = newGame(content, { seed: 3, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  g.s.area = 'island';
  g.rt.npcs.length = 0;
  g.rt.mobs.length = 0;
  rebuildArea(g, 'island');
  return g;
};
const dog = content.areas.island.objects.find((o) => o.id === 'long_dog_5')!;

describe('reach', () => {
  it('looks at indoor household objects when facing them', () => {
    for (const [area, x, y, dir, line] of [
      ['post_in', 10.5, 2.5, 'up', 'A bag of post.'],
      ['post_in', 1.5, 5.5, 'down', 'A barrel.'],
      ['vh1_in', 8.5, 2.5, 'up', 'Fresh bread.'],
      ['vh1_in', 10.5, 2.5, 'right', 'A sack of flour.'],
      ['vh3_in', 7.5, 2.5, 'up', 'A milk tin.'],
      ['doll_in', 1.5, 2.5, 'up', 'A bed.'],
      ['keeper_in', 2.5, 3.5, 'left', 'A bed.'],
      ['cafe_in', 5.5, 2.5, 'up', 'A crate of apples.'],
    ] as const) {
      const g = playing();
      Object.assign(g.s, { area, x, y, dir });
      if (line === 'A bag of post.') {
        // The two nearby pickups keep priority until she has collected them.
        g.s.taken.p_post_parcel_2 = 1;
        g.s.taken.find_post_in = 1;
      }
      rebuildArea(g, area);
      expect(findTarget(g).hint, area).toBe('look');
      step(g, { ...NO_INPUT, act: true });
      expect(g.rt.nudge, area).toBe(line);
    }
  });

  it('keeps real parcels usable and indoor scenery quiet when facing away', () => {
    const g = playing();
    Object.assign(g.s, { area: 'post_in', x: 9.5, y: 2.5, dir: 'up' });
    rebuildArea(g, 'post_in');
    expect(findTarget(g).obj?.id).toBe('p_post_parcel_2');
    step(g, { ...NO_INPUT, act: true });
    expect(g.s.taken.p_post_parcel_2).toBeTruthy();

    const h = playing();
    Object.assign(h.s, { area: 'vh1_in', x: 8.5, y: 2.5, dir: 'down' });
    rebuildArea(h, 'vh1_in');
    expect(findTarget(h).kind).not.toBe('scenery');

    const outdoor = playing();
    outdoor.s.flags.site_post_box = 1;
    Object.assign(outdoor.s, { x: 96.5, y: 55.5, dir: 'up' });
    rebuildArea(outdoor, 'island');
    expect(findTarget(outdoor).kind).not.toBe('scenery');
  });

  it('keeps nearby chests and work features available when a prop is directly ahead', () => {
    for (const [area, x, y, dir, id] of [
      ['post_in', 10.5, 2.5, 'up', 'p_post_parcel_2'],
      ['doll_in', 2.5, 1.5, 'left', 'find_doll_in'],
      ['lighthouse_in', 1.5, 4.5, 'up', 'find_lighthouse_in'],
      ['mill_in', 3.5, 2.5, 'left', 'mill_stones'],
    ] as const) {
      const g = playing();
      Object.assign(g.s, { area, x, y, dir });
      rebuildArea(g, area);
      expect(findTarget(g).obj?.id, area).toBe(id);
    }
  });

  it('keeps Grandad’s marked workshop conversation when facing a barrel', () => {
    const g = playing();
    for (const id of ['prologue', 'ch1', 'ch2', 'home2']) g.s.quests[id] = { step: 0, n: 0, done: true };
    g.s.quests.ch3 = { step: 0, n: 0 };
    g.s.tracked = 'ch3';
    g.s.shards = 2;
    g.s.time = NIGHT_AT + 20;
    enterArea(g, 'workshop_in', 6.5, 2.5, 'up');

    expect(findTarget(g).kind).toBe('npc');
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.talk?.text).toBe('The next shard is over the river. Mend the bridge!');
  });

  it('reaches the workshop bench from its corner while a deliberate stool interaction still sits', () => {
    const make = (x: number, y: number, dir: Dir): Game => {
      const g = playing();
      g.s.area = 'workshop_in';
      g.s.shards = 2;
      g.s.time = NIGHT_AT + 20;
      g.s.x = g.rt.px = x;
      g.s.y = g.rt.py = y;
      g.s.dir = dir;
      rebuildArea(g, g.s.area);
      return g;
    };
    for (const [x, y, dir] of [
      [3.5, 2.5, 'up'],
      [1.5, 2.5, 'up'],
      [3.5, 1.5, 'left'],
    ] as const) {
      const g = make(x, y, dir);
      expect(findTarget(g).obj?.id).toBe('grandad_bench_in');
      step(g, { ...NO_INPUT, act: true });
      expect(g.ev.some((e) => e.t === 'open' && e.ui === 'craft')).toBe(true);
    }
    const g = make(3.5, 2.5, 'left');
    expect(findTarget(g).obj?.id).toBe('w_shop_stool_1');
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.fun).toBeTruthy();
  });
  it('explains why the spade will not dig when she already carries 99 sand', () => {
    const g = playing();
    g.s.x = 4.5;
    g.s.y = 61.5;
    g.s.dir = 'down';
    g.s.pouch.wood_spade = 1;
    g.s.bag[0] = { id: 'sand', n: 98 };
    expect(findTarget(g).hint).toBe('dig');
    step(g, { ...NO_INPUT, act: true });
    for (let i = 0; i < 60; i++) step(g, NO_INPUT);
    expect(count(g, 'sand')).toBe(99);

    expect(findTarget(g).hint).toBe('sand_full');
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.swingT).toBeLessThanOrEqual(0);
    expect(count(g, 'sand')).toBe(99);
    expect(g.rt.nudge).toBe('You have plenty of sand. Put some in a chest first.');
  });

  it('a long dog is picked up from on it or beside it, facing any way', () => {
    const g = playing();
    const cx = dog.x + 0.5;
    const cy = dog.y + 0.5;
    for (const r of [0, 0.5, 1, PICK_REACH - 0.05])
      for (let a = 0; a < 8; a++)
        for (const d of DIRS) {
          g.s.x = cx + Math.cos((a * Math.PI) / 4) * r;
          g.s.y = cy + Math.sin((a * Math.PI) / 4) * r;
          g.s.dir = d;
          const t = findTarget(g);
          expect(t.kind === 'obj' && t.obj?.id === dog.id, `r ${r} dir ${a} facing ${d}`).toBe(true);
          expect(t.hint).toBe('pickup');
        }
    // further than that it is not lit, so the prompt never shows for nothing
    g.s.x = cx + PICK_REACH + 0.3;
    g.s.y = cy;
    g.s.dir = 'left';
    expect(findTarget(g).obj?.id).not.toBe(dog.id);
    // and Space does what the prompt says
    g.s.x = cx;
    g.s.y = cy;
    g.s.dir = 'up';
    g.rt.px = g.s.x;
    g.rt.py = g.s.y;
    step(g, { ...NO_INPUT, act: true });
    expect(g.s.taken[dog.id]).toBe(1);
  });

  it('a wandering animal is reached from 1.75 tiles and stands still once patted', () => {
    const g = playing();
    g.s.x = dog.x + 3.5;
    g.s.y = dog.y - 2.5;
    g.rt.px = g.s.x;
    g.rt.py = g.s.y;
    g.s.dir = 'right';
    const st = addAnimal(g, 'chicken', 'heeler_dog')!;
    st.x = st.hx = g.s.x + ANIMAL_REACH - 0.1;
    st.y = st.hy = g.s.y;
    refreshBeasts(g);
    const t = findTarget(g);
    expect(t.kind).toBe('animal');
    expect(t.k).toBe(st.k);
    step(g, { ...NO_INPUT, act: true });
    const x = st.x;
    const y = st.y;
    for (let i = 0; i < 80; i++) step(g, NO_INPUT);
    expect(Math.hypot(st.x - x, st.y - y)).toBeLessThan(0.05);
  });

  it('when a friend and a find are both in reach, the one the quest points at wins, else the nearer', () => {
    const g = playing();
    g.s.x = dog.x + 1.1;
    g.s.y = dog.y + 0.5;
    g.s.dir = 'right';
    const npc = { k: 999, id: 'bingo', x: g.s.x + 1.4, y: g.s.y };
    (g.rt.npcs as unknown as (typeof npc)[]).push(npc);
    // the dog is nearer: Space picks it up
    expect(findTarget(g).kind).toBe('obj');
    // the tracked step points at the friend: she wins
    g.rt.target = { area: 'island', x: Math.floor(npc.x), y: Math.floor(npc.y) } as Game['rt']['target'];
    expect(findTarget(g).kind).toBe('npc');
  });
  it('with a spade and a rod, a signpost or a boat beside her still answers Space over sand or water ahead (issue 3)', () => {
    const g = playing();
    const isl = content.areas.island;
    const tool = (type: string) => Object.keys(content.items).find((k) => content.items[k]!.tool?.type === type)!;
    const tools = { [tool('spade')]: 1, [tool('rod')]: 1 };
    const ground = (x: number, y: number) => TERRAIN[isl.terrain[y]?.charAt(x) ?? ''];
    const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const seen = new Set<string>();
    for (const [id, spots] of [
      [
        'sp_bay',
        [
          [79, 98],
          [81, 98],
          [80, 97],
          [80, 99],
        ],
      ],
      ['boat_island', [[63, 115]]],
    ] as const)
      for (const [x, y] of spots)
        for (const d of DIRS) {
          const ahead = ground(x + STEP[d][0], y + STEP[d][1]);
          if (!ahead?.water && ahead?.name !== 'sand') continue;
          g.s.x = x + 0.5;
          g.s.y = y + 0.5;
          g.s.dir = d;
          g.s.pouch = {};
          const before = findTarget(g);
          // only where she does not face it: the thing is beside her
          if (before.obj?.id !== id || !before.beside) continue;
          g.s.pouch = { ...tools };
          const t = findTarget(g);
          expect([t.kind, t.obj?.id, t.beside], `${id} from ${x}, ${y} facing ${d}`).toEqual(['obj', id, true]);
          seen.add(id);
        }
    expect([...seen].sort()).toEqual(['boat_island', 'sp_bay']);
    // with nothing usable beside her, sand ahead is dug and water ahead is fished
    const objAt = g.rt.objAt.island!;
    const clear = (x: number, y: number) => {
      for (let oy = -2; oy <= 2; oy++)
        for (let ox = -2; ox <= 2; ox++) if (objAt[(y + oy) * isl.w + x + ox]! >= 0) return false;
      return true;
    };
    for (const [want, hint] of [
      ['sand', 'dig'],
      ['water', 'fish'],
    ] as const) {
      let done = false;
      for (let y = 60; y < isl.h - 3 && !done; y++)
        for (let x = 3; x < isl.w - 3 && !done; x++) {
          const here = ground(x, y);
          const ahead = ground(x, y + 1);
          if (here?.name !== 'sand' || !clear(x, y) || (want === 'sand' ? ahead?.name !== 'sand' : !ahead?.water))
            continue;
          g.s.x = x + 0.5;
          g.s.y = y + 0.5;
          g.s.dir = 'down';
          const t = findTarget(g);
          expect([t.kind, t.hint], `${want} at ${x}, ${y}`).toEqual([want, hint]);
          done = true;
        }
      expect(done, want).toBe(true);
    }
  });

  it('digs the open sand at the three beach tiles beside the banana trees', () => {
    const g = playing();
    g.s.pouch.wood_spade = 1;
    for (const [x, y, dir] of [
      [65.5, 101.5, 'down'],
      [65.5, 101.5, 'left'],
      [67.5, 101.5, 'down'],
      [67.5, 101.5, 'right'],
      [65.5, 103.5, 'down'],
      [65.5, 103.5, 'up'],
      [65.5, 103.5, 'right'],
    ] as const) {
      Object.assign(g.s, { x, y, dir });
      expect(findTarget(g).hint, `${x}, ${y} facing ${dir}`).toBe('dig');
    }
    Object.assign(g.s, { x: 65.5, y: 101.5, dir: 'right' });
    expect(findTarget(g).hint).toBe('shake');
    Object.assign(g.s, { x: 66.5, y: 103.5, dir: 'up' });
    expect(findTarget(g).obj?.id).toBe('chest_bananas');
  });
});
