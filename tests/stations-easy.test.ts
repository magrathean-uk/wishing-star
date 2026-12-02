// Package 91 (G, 28 Nov 2026, D113): "train stations are hard to approach (stuff near them or spade in hand doesnt
// make it easy. or picking stuff up too like clams etc." On a platform or by its sign Space takes the train first,
// whatever she holds or whatever lies near; off it tools and finds work as before. The ground round each station is
// kept clear of finds, decor, trees, rocks and mobs.
import { describe, expect, it } from 'vitest';
import { give } from '../src/core/bag.ts';
import { rebuildArea, solidAt } from '../src/core/grid.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { CLEAR_KEEPS, clearRects, inStationZone, nearStation, station, stationZone } from '../src/core/train.ts';
import type { AreaDef, Content, Dir, Ev, Game, Input, MapObj } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import island from '../src/data/map/island.json' with { type: 'json' };

const rw = content.railway!;
const isle = content.areas.island!;
const BRIDGES = ['site_north_bridge', 'site_east_bridge', 'slinky_bridge', 'site_footbridge', 'site_raft'];

const fresh = (c: Content = content): Game => {
  const g = newGame(c, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.q = [];
  g.rt.spawnT = 1e9;
  g.rt.npcs.length = 0;
  for (const id in g.s.quests) g.s.quests[id]!.done = true;
  g.s.tracked = null;
  return g;
};
const at = (g: Game, x: number, y: number, dir: Dir): void => {
  enterArea(g, 'island', x, y, dir);
  rebuildArea(g, 'island');
  // (a place she arrives at may start a talk: these checks are about Space while walking)
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
};
const press = (g: Game): Ev[] => {
  const inp: Input = { ...NO_INPUT, act: true };
  step(g, inp);
  const out = [...g.ev];
  g.ev.length = 0;
  return out;
};
const opensTrain = (ev: Ev[], id: string) => ev.some((e) => e.t === 'open' && e.ui === 'train' && e.arg === id);
const DIRS: Dir[] = ['up', 'down', 'left', 'right'];
const signposts = new Set(isle.objects.filter((o) => o.type === 'signpost').map((o) => o.y * 1000 + o.x));

describe('the station zone', () => {
  it('is the whole platform (with a little give) and a tile all round the sign', () => {
    for (const st of rw.stations) {
      const p = st.plat;
      for (let y = p.y; y < p.y + p.h; y++)
        for (let x = p.x; x < p.x + p.w; x++) expect(inStationZone(st, x + 0.5, y + 0.5)).toBe(true);
      expect(inStationZone(st, p.x - 0.2, p.y + 0.5)).toBe(true);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) expect(inStationZone(st, st.sx + dx + 0.5, st.sy + dy + 0.5)).toBe(true);
      // two tiles out from the sign, on the far side from the platform, is not in it
      const ax = Math.sign(st.sx - (p.x + p.w / 2 - 0.5));
      const ay = Math.sign(st.sy - (p.y + p.h / 2 - 0.5));
      expect(inStationZone(st, st.sx + 2 * ax + 0.5, st.sy + 2 * ay + 0.5)).toBe(false);
    }
  });

  it('keeps every station clear of finds, decor, trees and rocks, and mobs off it', () => {
    const g = fresh();
    g.s.area = 'island';
    const bad: string[] = [];
    for (const st of rw.stations)
      for (const r of clearRects(st))
        for (const o of isle.objects) {
          const t = content.objects[o.type];
          if (CLEAR_KEEPS.has(o.type) || (t?.w ?? 1) > 1 || (t?.h ?? 1) > 1) continue;
          if (o.x >= r.x && o.x < r.x + r.w && o.y >= r.y && o.y < r.y + r.h) bad.push(`${st.id}: ${o.id}`);
          expect(nearStation(g, r.x + 0.5, r.y + 0.5)).toBe(true);
        }
    expect(bad).toEqual([]);
    // the railway tool's list matches the map: each thing it names stood on a station's clear ground (a stale list
    // after the map changes would take the wrong things away), and each one it moved stands off that ground, off the
    // track, on ground she walks
    const track = new Set<number>();
    for (const sec of rw.sections)
      for (let i = 0; i < sec.path.length; i += 2) track.add(sec.path[i + 1]! * 1000 + sec.path[i]!);
    const onClear = (x: number, y: number) =>
      rw.stations.some((st) => clearRects(st).some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h));
    const raw = new Map((island as unknown as AreaDef).objects.map((o) => [o.id, o]));
    for (const c of rw.clear ?? []) {
      const o = raw.get(c.id);
      expect(o, c.id).toBeDefined();
      expect(onClear(o!.x, o!.y), `${c.id} was not on a station's ground`).toBe(true);
      if (c.x === undefined || c.y === undefined) continue;
      expect(onClear(c.x, c.y), c.id).toBe(false);
      expect(track.has(c.y * 1000 + c.x), c.id).toBe(false);
      expect(solidAt(g, 'island', c.x, c.y) || content.objects[o!.type]?.solid === false || !!o!.if, c.id).toBe(true);
    }
  });
});

describe('Space in the station zone', () => {
  it('takes the train from every platform tile and round the sign, spade and rod in hand, facing any way', () => {
    const g = fresh();
    for (const f of BRIDGES) g.s.flags[f] = 1;
    give(g, 'wood_spade', 1, true);
    give(g, 'fishing_rod', 1, true);
    for (const st of rw.stations) {
      const spots: [number, number][] = [];
      for (let y = st.plat.y; y < st.plat.y + st.plat.h; y++)
        for (let x = st.plat.x; x < st.plat.x + st.plat.w; x++) spots.push([x + 0.5, y + 0.5]);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (dx || dy) spots.push([st.sx + dx + 0.5, st.sy + dy + 0.5]);
      for (const [x, y] of spots)
        for (const d of DIRS) {
          at(g, x, y, d);
          // (a spot round the sign may be a wall or water she cannot stand in: only where she can stand)
          if (Math.abs(g.s.x - x) > 0.01 || Math.abs(g.s.y - y) > 0.01) continue;
          if (solidAt(g, 'island', Math.floor(x), Math.floor(y))) continue;
          expect(stationZone(g)?.id, `${st.id} at ${x},${y}`).toBe(st.id);
          const t = findTarget(g);
          // (a signpost she faces still answers: Travel)
          const fx = Math.floor(x + (d === 'left' ? -0.85 : d === 'right' ? 0.85 : 0));
          const fy = Math.floor(y + (d === 'up' ? -0.85 : d === 'down' ? 0.85 : 0));
          if (signposts.has(fy * 1000 + fx)) {
            expect(t.hint, `${st.id} at ${x},${y} facing a signpost`).toBe('signpost');
            continue;
          }
          expect(t.hint, `${st.id} at ${x},${y} facing ${d}`).toBe('train');
          expect(opensTrain(press(g), st.id), `${st.id} at ${x},${y}`).toBe(true);
          g.rt.swingT = 0;
        }
    }
  });

  it('beats a shell lying right beside the platform, which still hops into her bag', () => {
    const bay = rw.stations.find((s) => s.id === 'bay')!;
    const shell: MapObj = { id: 'test_shell', type: 'shell_pink', x: bay.plat.x, y: bay.plat.y + 1 };
    const c: Content = {
      ...content,
      areas: { ...content.areas, island: { ...isle, objects: [...isle.objects, shell] } },
    };
    const g = fresh(c);
    give(g, 'wood_spade', 1, true);
    at(g, bay.plat.x + 0.5, bay.plat.y + 0.5, 'down');
    expect(findTarget(g).hint).toBe('train');
    expect(opensTrain(press(g), 'bay')).toBe(true);
  });

  it('leaves a station the line has not reached to the usual rules: its sign still says why', () => {
    const g = fresh();
    give(g, 'wood_spade', 1, true);
    const bing = station(g, 'bing')!;
    at(g, bing.plat.x + 0.5, bing.plat.y + 0.5, 'left');
    expect(stationZone(g)?.id).toBe('bing');
    expect(findTarget(g).hint).not.toBe('train');
    // facing the sign from the platform's end
    at(g, bing.sx - 0.5, bing.sy + 0.5, 'right');
    const ev = press(g);
    expect(opensTrain(ev, 'bing')).toBe(false);
    expect(g.rt.nudge).toBe(content.strings.train_footbridge_first);
    g.rt.nudgeT = 0;
    g.s.shards = 1;
    press(g);
    expect(g.rt.nudge).toBe(content.strings.train_footbridge_board);
    g.s.flags.site_footbridge = 1;
    expect(opensTrain(press(g), 'bing')).toBe(true);
    delete g.s.flags.site_footbridge;
    g.s.flags.slinky_bridge = 1;
    expect(opensTrain(press(g), 'bing')).toBe(true);
  });

  it('leaves tools working just off the zone: the spade digs the sand there', () => {
    const g = fresh();
    give(g, 'wood_spade', 1, true);
    const bay = station(g, 'bay')!;
    // somewhere a tile or two off the platform at Sandy Bay (all sand) where no shell lies near
    let digs = 0;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 5; dx++) {
        const x = bay.plat.x + dx + 0.5;
        const y = bay.plat.y + dy + 0.5;
        at(g, x, y, dy < 0 ? 'up' : 'down');
        if (Math.abs(g.s.x - x) > 0.01 || Math.abs(g.s.y - y) > 0.01 || stationZone(g)) continue;
        if (findTarget(g).hint === 'dig') digs++;
      }
    expect(digs).toBeGreaterThan(5);
  });
});
