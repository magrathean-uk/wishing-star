import { describe, expect, it } from 'vitest';
import { count } from '../src/core/cond.ts';
import { buy, craft, recipeList } from '../src/core/craft.ts';
import { free } from '../src/core/grid.ts';
import { findTarget } from '../src/core/hero.ts';
import { seenShare } from '../src/core/island.ts';
import { lampShines } from '../src/core/lamp.ts';
import { potHint } from '../src/core/pots.ts';
import { load, serialize } from '../src/core/save.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game } from '../src/core/types.ts';
import { Celebration, gardenCue } from '../src/game/three/celebration.ts';
import { visitState } from '../src/game/three/visit.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { Land } from '../src/game/three/land.ts';
import { lensX, lensY, sight, throughGlass } from '../src/game/three/sights.ts';
import { startLook } from '../src/core/lookout.ts';
import { pages, preview } from '../src/game/three/destinations.ts';
import sheet from '../src/game/three/textures/postcards.json';
import { games, journeys, outings, type Outing } from '../src/game/viewMode.ts';

function idle(g: Game, ticks = 60) {
  for (let i = 0; i < ticks; i++) step(g, NO_INPUT);
}
function press(g: Game) {
  g.ev.length = 0;
  step(g, { ...NO_INPUT, act: true, hold: true });
}

it('keeps the hall accessible after leaving a visit, including older visits saved beyond the gate', () => {
  const g = visitState('hall');
  expect(g.s.flags.hall_open).toBe(1);
  expect(g.s.flags.socket_6).toBe(1);
  delete g.s.flags.hall_open;
  delete g.s.flags.socket_6;
  const restored = load(g.c, serialize(g));
  expect(restored.s.flags.hall_open).toBe(1);
});

it('starts the party when visiting the lit tree in the square', () => {
  const g = visitState('square');
  Object.assign(g.s, { x: 78.5, y: 59.5, dir: 'up' });
  expect(findTarget(g).hint).toBe('replay');
  press(g);
  expect(g.rt.cut?.replay).toBeDefined();
});
const action: Record<Outing, string> = {
  lighthouse: 'lamp',
  greenhouse: 'grow',
  cafe: 'stall',
  school: 'quiz',
  lookout: 'look',
  workshop: 'table',
  trail: 'cut',
  crater: 'mine',
  treehouse: 'build',
  mill: 'fix', // Mend the old mill
  treasure: 'boat',
  fireworks: 'talk',
};

describe('Short visits around the island', () => {
  it('shows a matching picture and one clear route to each stop', () => {
    const seen: string[] = [];
    for (const page of ['visits', 'places', 'games'] as const) {
      const rows = pages[page];
      expect(rows[rows.length / 2 - 1]!.next).toBe(page === 'visits' ? 'places' : 'visits');
      expect(rows.at(-1)).toEqual({ label: 'Back' });
      for (const [index, row] of rows.entries()) {
        const card = preview(page, index);
        if (row.visit) {
          seen.push(row.visit);
          expect(card?.visit).toBe(row.visit);
          expect(card?.hint.length).toBeGreaterThan(9);
        } else if (row.next) expect(sheet.names).toContain(card?.visit);
        else expect(card).toBe(null);
      }
    }
    expect(seen).toEqual([...journeys, ...outings, ...games]);
    expect(sheet.names).toEqual(seen);
  });
  it('centres the four landmarks while leaving the child in the room', () => {
    const g = visitState('lookout'),
      isle = g.c.areas.island!;
    const land = new Land(isle, isle.w, g.c.railway);
    const shots = new Set<string>();
    for (const room of Object.values(g.c.areas)) {
      for (const obj of room.objects) {
        if (g.c.objects[obj.type]?.interact !== 'look') continue;
        const rig = new CameraRig();
        const h = visitState('lookout');
        h.s.area = room.id;
        startLook(h, obj);
        rig.zoomBy(-0.23);
        rig.turn(1);
        const view = h.rt.look!;
        shots.add(sight(view.id).label);
        const before = serialize(h);
        const pose = throughGlass(view, true);
        for (const t of [0, 0.4, 1.4, 2.6, 3.98]) {
          view.t = t;
          rig.update(h, land, { x: h.s.x, z: h.s.y }, 1 / 60, false);
          const loc = sight(view.id),
            centre = rig.project(loc.x, loc.z, loc.y);
          expect(centre.x).toBeCloseTo(lensX, 3);
          expect(centre.y).toBeCloseTo(lensY, 3);
          expect(throughGlass(view, true)).toEqual(pose);
        }
        expect(serialize(h)).toBe(before);
        expect(h.s.area).toBe(room.id);
      }
    }
    expect(shots.size).toBe(4);
  });
  it('has one distinct save name for every stop', () => {
    const all = [...journeys, ...outings, ...games];
    expect(new Set(all).size).toBe(all.length);
    expect(journeys.length).toEqual(outings.length);
  });
  it.each([true, false])('sets off the garden display once on the night step, reduced %s', (reduced) => {
    const g = visitState('fireworks');
    const cues: string[] = [];
    for (let i = 0; i < 415; i++) {
      g.ev.length = 0;
      step(g, { ...NO_INPUT, act: i % 49 === 1 });
      for (const ev of g.ev) if (gardenCue(g, ev) && ev.t === 'reward') cues.push(ev.id);
    }
    expect(cues).toEqual(['sq_king_fireworks:4']);
    const sky = Celebration.garden(140.5, 106.5);
    const beat: number[] = [];
    const sounds = (rise: boolean, hue: number) => beat.push((rise ? -1 : 1) * (hue + 1));
    expect(sky.headroom(0)).toBe(0);
    for (let i = 0; i < 37; i++) sky.update(1 / 25, undefined, reduced, 70, sounds);
    expect(sky.root.children[0]!.visible).toBe(true);
    expect(sky.headroom(3)).toBe(1);
    expect(sky.headroom(9)).toBe(0);
    if (reduced) expect(sky.warmth).toBe(0);
    for (let i = 0; i < 160; i++) sky.update(1 / 25, undefined, reduced, 70, sounds);
    expect(beat.filter((b) => b > 0)).toEqual([1, 3, 4, 1, 4, 3]);
    expect(beat.filter((b) => b < 0)).toHaveLength(6);
    expect(sky.headroom(0)).toBe(0);
    expect(sky.finished).toBe(true);
    expect(sky.root.children[0]!.visible).toBe(false);
    sky.dispose();
  });
  it.each(outings)('puts %s in reach on first entry and reload', (id) => {
    const g = visitState(id);
    expect(free(g, g.s.area, g.s.x, g.s.y)).toBe(true);
    idle(g, 120);
    expect(g.rt.mode).toBe('play');
    expect(g.rt.hint).toBe(action[id]);
    const h = load(g.c, serialize(g));
    idle(h, 80);
    expect([h.s.x, h.s.y, h.s.area, h.s.tracked, h.s.shards]).toEqual([
      g.s.x,
      g.s.y,
      g.s.area,
      g.s.tracked,
      g.s.shards,
    ]);
    expect(h.rt.hint).toBe(action[id]);
    const target = findTarget(h).obj;
    press(h);
    switch (id) {
      case 'lighthouse':
        expect(lampShines(h)).toBe(true);
        break;
      case 'greenhouse':
        expect(h.s.crops).toHaveLength(3);
        expect(potHint(h, 2)).toBe('wait');
        idle(h, 22 * 60);
        expect(potHint(h, 2)).toBe('pick');
        press(h);
        expect(count(h, 'sunflower')).toBeGreaterThan(0);
        break;
      case 'school':
        expect(h.rt.mini?.game).toBe('quiz');
        break;
      case 'cafe':
        expect(h.ev).toContainEqual({ t: 'open', ui: 'shop', arg: 'cafe_counter' });
        expect(buy(h, 'cafe_counter', 0)).toBe(true);
        expect(count(h, 'cookie')).toBe(1);
        break;
      case 'workshop':
        expect(h.ev).toContainEqual({ t: 'open', ui: 'craft', arg: 'table' });
        expect(recipeList(h, 'table')[0]).toBe('iron_sword');
        expect(craft(h, 'iron_sword')).toBe(true);
        expect(count(h, 'iron_sword')).toBe(1);
        break;
      case 'lookout':
        expect(h.rt.look).toBeTruthy();
        expect(seenShare(h)).toBe(1);
        break;
      case 'trail':
        idle(h);
        expect(h.s.taken[target!.id]).toBe(1);
        expect(count(h, 'string')).toBeGreaterThan(0);
        expect(count(h, 'bow')).toBe(1);
        expect(count(h, 'stone_axe')).toBe(1);
        break;
      case 'crater':
        idle(h);
        for (let k = 0; k < 3; k++) {
          press(h);
          idle(h, 38);
        }
        expect(count(h, 'gold_ore')).toBe(2);
        break;
      case 'treehouse':
        expect(h.s.flags.site_treehouse).toBe(1);
        expect(h.rt.cut?.id).toBe('minions_treehouse');
        expect(count(h, 'torch')).toBe(4);
        break;
      case 'mill':
        expect(h.s.flags.site_mill).toBe(1);
        expect(h.s.quests.p_mill?.done).toBe(true);
        expect(count(h, 'bread')).toBe(3);
        break;
      case 'treasure': {
        const p = h.c.areas.island!.places.treasure_landing!;
        expect([h.s.x, h.s.y]).toEqual([p.x + 0.5, p.y + 0.5]);
        expect(count(h, 'iron_spade')).toBe(1);
        expect(h.s.flags.dad_key).toBe(1);
        idle(h);
        press(h);
        expect(h.s.x).toBeGreaterThan(80);
        break;
      }
      case 'fireworks':
        for (let i = 0; i < 12 && !h.s.quests.sq_king_fireworks?.done; i++) {
          idle(h, 52);
          press(h);
        }
        expect(h.s.quests.sq_king_fireworks?.done).toBe(true);
        expect(count(h, 'rocket_item')).toBe(1);
        break;
    }
    expect(g.s.counts.crafted ?? 0).toBe(0);
  });
});
