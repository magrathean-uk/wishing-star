// Package 90 (D111): the island train. The track and stations sit on open ground; the line opens as bridges are
// built (and only ever reaches places she could walk to); a ride takes her from platform to platform, 10 to 20
// seconds a station, with her friends on board, and held X skips it.
import { describe, expect, it } from 'vitest';
import { findPath, rebuildArea, solidAt } from '../src/core/grid.ts';
import { enterArea } from '../src/core/hero.ts';
import { seenAt } from '../src/core/island.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import {
  CAR_GAP,
  closedStationHint,
  consistPoint,
  ENGINE_AHEAD,
  IN_SECS,
  HOP_SECS,
  LEG_MAX,
  LEG_MIN,
  lineKey,
  openStations,
  rideDistance,
  rideSeconds,
  route,
  station,
  stationNear,
  stepTrain,
  trackPoint,
} from '../src/core/train.ts';
import type { Ev, Game, Input, RailStation } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const BRIDGES = ['site_north_bridge', 'site_east_bridge', 'slinky_bridge', 'site_footbridge', 'site_raft'];
const rw = content.railway!;

const fresh = (): Game => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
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
const onPlatform = (g: Game, st: RailStation): void => {
  enterArea(g, 'island', st.px, st.py, 'down');
  rebuildArea(g, 'island');
};

describe('the railway data', () => {
  it('has a station per place on the line and track joining them all', () => {
    expect(rw.stations.map((s) => s.id).sort()).toEqual(
      ['bay', 'bing', 'forest', 'heeler', 'home', 'peppa', 'plains', 'town'].sort(),
    );
    for (const sec of rw.sections) {
      const a = station(fresh(), sec.a)!;
      const b = station(fresh(), sec.b)!;
      const p = sec.path;
      expect([p[0], p[1]]).toEqual([a.x, a.y]);
      expect([p[p.length - 2], p[p.length - 1]]).toEqual([b.x, b.y]);
      // one tile a step, never a jump
      for (let i = 2; i < p.length; i += 2)
        expect(Math.abs(p[i]! - p[i - 2]!) + Math.abs(p[i + 1]! - p[i - 1]!)).toBe(1);
    }
  });

  it('lays the track on ground she can walk, and over water only on its own bridge', () => {
    const g = fresh();
    for (const f of BRIDGES) g.s.flags[f] = 1;
    rebuildArea(g, 'island');
    const isle = content.areas.island!;
    for (const sec of rw.sections)
      for (let i = 0; i < sec.path.length; i += 2) {
        const x = sec.path[i]!;
        const y = sec.path[i + 1]!;
        const bar = isle.barriers.find(
          (b) => x >= b.rect.x && y >= b.rect.y && x < b.rect.x + b.rect.w && y < b.rect.y + b.rect.h,
        );
        if (bar) expect(bar.id, `${sec.a}-${sec.b} at ${x},${y}`).toBe(sec.bridge);
        expect(solidAt(g, 'island', x, y), `${sec.a}-${sec.b} at ${x},${y}`).toBe(false);
      }
  });

  it('puts each platform on open ground beside the stop, and each sign at its end', () => {
    const g = fresh();
    for (const st of rw.stations) {
      for (let y = st.plat.y; y < st.plat.y + st.plat.h; y++)
        for (let x = st.plat.x; x < st.plat.x + st.plat.w; x++) expect(solidAt(g, 'island', x, y)).toBe(false);
      expect(solidAt(g, 'island', st.sx, st.sy)).toBe(true);
      expect(Math.floor(st.px) >= st.plat.x && Math.floor(st.px) < st.plat.x + st.plat.w).toBe(true);
      const o = content.areas.island!.objects.find((m) => m.id === `station_${st.id}`)!;
      expect([o.x, o.y, o.type, o.d]).toEqual([st.sx, st.sy, 'station', st.id]);
    }
  });
});

describe('the line grows with the bridges', () => {
  it('names a repair that joins a shut station to the open line', () => {
    const g = fresh();
    expect(closedStationHint(g, 'bing')).toBe('train_footbridge_first');
    g.s.shards = 1;
    expect(closedStationHint(g, 'bing')).toBe('train_footbridge_board');
    g.s.quests.sq_slinky_bridge = { step: 0, n: 0 };
    expect(closedStationHint(g, 'bing')).toBe('train_slinky');
    g.s.quests.p_footbridge = { step: 0, n: 0 };
    expect(closedStationHint(g, 'bing')).toBe('train_footbridge_active');
    delete g.s.quests.sq_slinky_bridge;
    delete g.s.quests.p_footbridge;
    expect(closedStationHint(g, 'peppa')).toBe('train_north');
    expect(closedStationHint(g, 'plains')).toBe('train_east');
    expect(closedStationHint(g, 'missing')).toBe('train_shut');
    g.s.flags.site_north_bridge = 1;
    expect(closedStationHint(g, 'plains')).toBe('train_east');
    g.s.shards = 6;
    expect(closedStationHint(g, 'plains')).toBe('train_east');

    g.s.flags.site_footbridge = 1;
    expect(openStations(g)).toContain('bing');
    delete g.s.flags.site_footbridge;
    g.s.flags.slinky_bridge = 1;
    expect(openStations(g)).toContain('bing');

    const onlySlinky = fresh();
    onlySlinky.c = {
      ...content,
      railway: { ...rw, sections: rw.sections.filter((sec) => sec.needs !== 'site_footbridge') },
    };
    expect(closedStationHint(onlySlinky, 'bing')).toBe('train_slinky');
    onlySlinky.c = { ...content, railway: { ...rw, sections: [] } };
    expect(closedStationHint(onlySlinky, 'bing')).toBe('train_shut');

    const onlyRaft = fresh();
    onlyRaft.s.flags.site_north_bridge = 1;
    onlyRaft.c = {
      ...content,
      railway: { ...rw, sections: rw.sections.filter((sec) => sec.needs !== 'site_east_bridge') },
    };
    expect(closedStationHint(onlyRaft, 'forest')).toBe('train_raft_first');
    onlyRaft.s.shards = 6;
    expect(closedStationHint(onlyRaft, 'forest')).toBe('train_raft');
  });

  it('starts with the home stations and opens a part with each bridge', () => {
    const g = fresh();
    expect(openStations(g).sort()).toEqual(['bay', 'heeler', 'home', 'town']);
    g.s.flags.site_north_bridge = 1;
    expect(openStations(g)).toContain('peppa');
    g.s.flags.site_east_bridge = 1;
    expect(openStations(g)).toEqual(expect.arrayContaining(['plains', 'forest']));
    expect(openStations(g)).not.toContain('bing');
    g.s.flags.site_footbridge = 1;
    expect(openStations(g)).toContain('bing');
  });

  it('never takes her anywhere she could not walk to, with any bridges built', () => {
    const isle = content.areas.island!;
    for (let m = 0; m < 1 << BRIDGES.length; m++) {
      const g = fresh();
      BRIDGES.forEach((f, i) => {
        if (m & (1 << i)) g.s.flags[f] = 1;
      });
      rebuildArea(g, 'island');
      const home = station(g, 'home')!;
      for (const id of openStations(g)) {
        const st = station(g, id)!;
        const way = findPath(
          g.rt.solid.island!,
          isle.w,
          isle.h,
          Math.floor(home.px),
          Math.floor(home.py),
          Math.floor(st.px),
          Math.floor(st.py),
          0,
          200000,
        );
        expect(way, `${id} with ${BRIDGES.filter((_, i) => m & (1 << i)).join(' ')}`).not.toBeNull();
      }
    }
  });

  it('takes the shortest open way, and none over a closed bridge', () => {
    const g = fresh();
    expect(route(g, 'home', 'plains')).toBeNull();
    g.s.flags.site_east_bridge = 1;
    const r = route(g, 'home', 'plains')!;
    expect(r.via).toEqual(['home', 'town', 'plains']);
    expect(r.legLen.reduce((a, b) => a + b, 0)).toBe(r.pts.length / 2 - 1);
    const back = route(g, 'plains', 'home')!;
    expect(back.via).toEqual(['plains', 'town', 'home']);
    expect(back.pts.slice(0, 2)).toEqual(r.pts.slice(-2));
  });

  it('says once that the train goes further when a bridge is built, never for an old save', () => {
    const g = fresh();
    g.s.flags.site_north_bridge = 1;
    // (a save with the bridge already built: the first look notes it quietly)
    let ev = run(g, 40);
    expect(ev.some((e) => e.t === 'toast' && e.text === 'train_further')).toBe(false);
    // (building it rebuilds the world)
    g.s.flags.site_east_bridge = 1;
    g.rt.dirty = true;
    ev = run(g, 40);
    expect(ev.filter((e) => e.t === 'toast' && e.text === 'train_further')).toHaveLength(1);
    ev = run(g, 40);
    expect(ev.some((e) => e.t === 'toast' && e.text === 'train_further')).toBe(false);
    expect(lineKey(g)).toMatch(/1/);
  });
});

describe('a ride', () => {
  it('waits still on the platform even if she summons the train in mid-stride', () => {
    const g = fresh();
    onPlatform(g, station(g, 'home')!);
    const walker = g.rt.npcs.find((a) => a.area === g.s.area)!;
    Object.assign(walker, { px: walker.x - 0.1, py: walker.y + 0.08, clip: 'walk' });
    Object.assign(g.rt, { px: g.s.x + 0.1, py: g.s.y - 0.1, clip: 'walk', ct: 1.4 });
    run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: 'town' } });
    expect(g.rt.train?.phase).toBe('in');
    expect(g.rt).toMatchObject({ px: g.s.x, py: g.s.y, clip: 'idle', ct: 0 });
    expect(walker).toMatchObject({ px: walker.x, py: walker.y, clip: 'idle' });
    run(g, 60);
    expect(g.rt.clip).toBe('idle');
  });
  it('clears cloud along the travelled track but not the track skipped over', () => {
    const board = (): Game => {
      const g = fresh();
      g.s.flags.site_east_bridge = 1;
      onPlatform(g, station(g, 'home')!);
      g.s.seen = '';
      run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: 'plains' } });
      return g;
    };
    const ridden = board();
    const T = ridden.rt.train!;
    const middle = { x: 0, y: 0, dx: 0, dy: 0 };
    trackPoint(T.pts, T.len * 0.65, middle);
    expect(seenAt(ridden, middle.x, middle.y)).toBe(false);
    const rideTicks = Math.ceil((IN_SECS + 2 * HOP_SECS + rideSeconds(T)) * 60) + 3;
    for (let i = 0; i < rideTicks && ridden.rt.train; i++) step(ridden, NO_INPUT);
    expect(ridden.rt.train).toBeNull();
    expect(seenAt(ridden, middle.x, middle.y)).toBe(true);

    const skipped = board();
    run(skipped, 4, { ...NO_INPUT, holdX: true, holdXSeconds: 0.25 });
    expect(skipped.rt.train?.phase).toBe('off');
    run(skipped, Math.ceil(HOP_SECS * 60) + 1);
    expect(skipped.rt.train).toBeNull();
    expect(seenAt(skipped, middle.x, middle.y)).toBe(false);
  });

  it('pulls in, takes her and her guest along the track, and lets her off on the far platform', () => {
    const g = fresh();
    const home = station(g, 'home')!;
    const bay = station(g, 'bay')!;
    onPlatform(g, home);
    expect(stationNear(g)?.id).toBe('home');
    const n = g.rt.npcs[0]!;
    n.guest = true;
    n.x = n.px = home.px + 1;
    n.y = n.py = home.py;
    run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: 'bay' } });
    const T = g.rt.train!;
    expect(T.from).toBe('home');
    expect(T.npcs).toEqual([n.k]);
    let steps = 0;
    let seen = 0;
    const p = { x: 0, y: 0, dx: 0, dy: 0 };
    while (g.rt.train && steps < 60 * 120) {
      run(g, 1);
      steps++;
      const R = g.rt.train;
      if (R?.phase === 'ride' && steps % 30 === 0) {
        // she sits on the track; her guest rides behind
        trackPoint(R.pts, R.d, p);
        expect(Math.hypot(g.s.x - p.x, g.s.y - p.y)).toBeLessThan(1e-6);
        expect(Math.hypot(n.x - g.s.x, n.y - g.s.y)).toBeLessThan(2);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(5);
    const secs = steps / 60 - IN_SECS - HOP_SECS * 2;
    expect(secs).toBeGreaterThanOrEqual(LEG_MIN - 0.1);
    expect(secs).toBeLessThanOrEqual(LEG_MAX * T.legT.length + 0.1);
    expect(g.rt.mode).toBe('play');
    expect([g.s.x, g.s.y]).toEqual([bay.px, bay.py]);
    expect(Math.hypot(n.x - g.s.x, n.y - g.s.y)).toBeLessThan(5);
    expect(g.s.counts.train_rides).toBe(1);
  });

  it('keeps each part of every ride between 10 and 20 seconds, moving smoothly and never folding', () => {
    let turns = 0;
    const seatP = { x: 0, y: 0, dx: 0, dy: 0 };
    const other = { x: 0, y: 0, dx: 0, dy: 0 };
    for (const from of rw.stations)
      for (const to of rw.stations) {
        if (from === to) continue;
        const g = fresh();
        for (const f of BRIDGES) g.s.flags[f] = 1;
        onPlatform(g, from);
        run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: to.id } });
        const T = g.rt.train!;
        expect(T, `${from.id} to ${to.id}`).toBeTruthy();
        for (const t of T.legT) expect(t >= LEG_MIN && t <= LEG_MAX).toBe(true);
        turns += T.rev.length;
        let last = 0;
        for (let t = 0; t <= rideSeconds(T) + 0.01; t += 1 / 30) {
          const d = rideDistance(T, t);
          expect(d).toBeGreaterThanOrEqual(last - 1e-9);
          expect(d - last).toBeLessThan(0.4);
          last = d;
          // the engine and the carriages keep their places round her seat, also where the train turns back at a
          // station (it would fold over itself there if each part simply followed the route)
          trackPoint(T.pts, d, seatP);
          for (const o of [ENGINE_AHEAD, -CAR_GAP, -2 * CAR_GAP]) {
            consistPoint(T, d, o, other);
            const gap = Math.hypot(other.x - seatP.x, other.y - seatP.y);
            expect(gap, `${from.id} to ${to.id}, ${t.toFixed(2)} s, part at ${o}`).toBeGreaterThan(0.9);
            expect(gap).toBeLessThan(Math.abs(o) + 1e-6);
          }
        }
        expect(rideDistance(T, rideSeconds(T))).toBe(T.len);
      }
    // (some rides turn back at home or the Square, where three lines meet)
    expect(turns).toBeGreaterThan(0);
  });

  it('ends at once on the far platform when X is held', () => {
    const g = fresh();
    onPlatform(g, station(g, 'home')!);
    run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: 'town' } });
    run(g, 200);
    expect(g.rt.train?.phase).toBe('ride');
    run(g, 61, { ...NO_INPUT, holdX: true });
    run(g, Math.ceil(HOP_SECS * 60) + 1);
    expect(g.rt.train).toBeNull();
    const town = station(g, 'town')!;
    expect([g.s.x, g.s.y]).toEqual([town.px, town.py]);
  });

  it('lets her request an earlier platform without changing ordinary through rides', () => {
    const g = fresh();
    onPlatform(g, station(g, 'bay')!);
    run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: 'town' } });
    const ride = g.rt.train!;
    for (let i = 0; i < 600 && ride.leg < 0; i++) step(g, NO_INPUT);
    step(g, { ...NO_INPUT, act: true });
    expect(ride.requestedStop).toBe(1);
    for (let i = 0; i < 3600 && g.rt.train; i++) step(g, NO_INPUT);
    expect(g.rt.train).toBeNull();
    expect(g.s.x).toBe(station(g, 'home')!.px);
    expect(g.s.y).toBe(station(g, 'home')!.py);
  });

  it('announces the real next stop on each leg of a through journey', () => {
    const g = fresh();
    onPlatform(g, station(g, 'bay')!);
    run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: 'town' } });
    const ride = g.rt.train!;
    expect(ride.via).toEqual(['bay', 'home', 'town']);
    expect(ride.rev).toEqual([]);

    const announcements: string[] = [];
    for (let i = 0; g.rt.train && i < 60 * 60; i++) {
      const leg = ride.leg;
      step(g, NO_INPUT);
      if (ride.leg !== leg) announcements.push(g.rt.nudgeT > 0 ? g.rt.nudge : '');
    }
    expect(g.rt.train).toBeNull();
    expect(announcements).toEqual(['Next stop: Wishing Square!', 'Next stop: Wishing Square!']);
  });

  it('says "Next stop" only for a station the train stops at: the end, or where it turns back', () => {
    let passed = 0;
    let turned = 0;
    for (const from of rw.stations)
      for (const to of rw.stations) {
        if (from === to) continue;
        const g = fresh();
        for (const f of BRIDGES) g.s.flags[f] = 1;
        onPlatform(g, from);
        run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: to.id } });
        const T = g.rt.train!;
        const want: string[] = [];
        for (let i = 1; i < T.via.length; i++) {
          const stops = i === T.via.length - 1 || T.rev.includes(T.legD[i]!);
          const label = station(g, T.via[i]!)!.label;
          if (stops) want.push(label);
          else passed++;
          if (stops && i < T.via.length - 1) turned++;
        }
        const said: string[] = [];
        let last = '';
        for (let n = 0; T && g.rt.train && n < 60 * 400; n++) {
          stepTrain(g, NO_INPUT);
          if (g.rt.nudgeT > 0 && g.rt.nudge !== last) {
            last = g.rt.nudge;
            said.push(last);
          }
        }
        const next = said.filter((l) => l.startsWith('Next stop'));
        expect(next, `${from.id} to ${to.id}`).toEqual(want.map((l) => `Next stop: ${l}!`));
        // (a station it only passes gets no "Next stop" line at all)
        for (const id of T.via.slice(1, -1))
          if (!T.rev.includes(T.legD[T.via.indexOf(id)]!))
            expect(next.some((l) => l.includes(station(g, id)!.label))).toBe(false);
      }
    // (the line has stations the train only passes, and stations where it turns back)
    expect(passed).toBeGreaterThan(0);
    expect(turned).toBeGreaterThan(0);
  });

  it('will not leave for a station the line does not reach yet', () => {
    const g = fresh();
    onPlatform(g, station(g, 'home')!);
    run(g, 1, { ...NO_INPUT, cmd: { c: 'train', to: 'peppa' } });
    expect(g.rt.train ?? null).toBeNull();
  });
});
