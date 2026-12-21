// Package 90 (G, 28 Nov 2026, D111): "train ride should go all around ... can get off from it? train line grows as
// we fix bridges." The island railway's rules. A station's sign opens the list of stations she can ride to; the
// train pulls in, she (with her guest and her pet) climbs in, it rolls along the track with the island going past,
// and she climbs out on the far platform, free to walk. Each section of track that crosses a broken bridge stays
// shut until that bridge is built; then a short cheerful line says the train goes further. Which sections are open
// follows the bridge flags, so an old save with bridges built has those sections open at once.
// The ride is calm and short: 10 to 20 seconds from one station to the next. Holding X skips to the end.
import { endAct } from './acts.ts';
import { HOLD_TO_SKIP } from './cutscene.ts';
import { endFun } from './fun.ts';
import { free, nearestFree } from './grid.ts';
import { nudge, setClip } from './hero.ts';
import { stepSeen } from './island.ts';
import type {
  Actor,
  AnimalState,
  Dir,
  Game,
  Npc,
  Input,
  RailSection,
  RailStation,
  Railway,
  Rect,
  TrainRt,
} from './types.ts';

/** The station everything is reached from: the line is open from here outwards. */
export const HOME_STATION = 'home';
/** Tiles a second at full speed, and the seconds each station-to-station part of a ride may take. */
export const RIDE_SPEED = 4;
export const LEG_MIN = 10;
export const LEG_MAX = 20;
/** Seconds the train speeds up at the start and slows down at the end. */
export const RAMP = 1.6;
/** Seconds the train takes to pull in, and to climb in or out. */
export const IN_SECS = 2;
export const HOP_SECS = 0.6;
/** How far behind her seat each friend's carriage is, in tiles; the engine is this far ahead. */
export const CAR_GAP = 1.35;
export const ENGINE_AHEAD = 1.45;
/** How near (tiles) she must stand to a station's platform to get on there. */
export const NEAR_STATION = 3.5;
/** The most friends that ride with her (a guest and two animals). */
export const MAX_RIDERS = 3;

export function railway(g: Game): Railway | null {
  return g.c.railway ?? null;
}
export function station(g: Game, id: string): RailStation | null {
  const rw = railway(g);
  if (rw) for (const st of rw.stations) if (st.id === id) return st;
  return null;
}
export function sectionOpen(g: Game, sec: RailSection): boolean {
  return !sec.needs || !!g.s.flags[sec.needs];
}

/** The connected stations reachable from one point using the currently open track. */
function openComponent(g: Game, rw: Railway, start: string): Set<string> {
  const on = new Set<string>([start]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const sec of rw.sections) {
      if (!sectionOpen(g, sec) || on.has(sec.a) === on.has(sec.b)) continue;
      on.add(on.has(sec.a) ? sec.b : sec.a);
      grew = true;
    }
  }
  return on;
}

/** The stations the train reaches now: every station joined to home by open track, in the railway's order. */
export function openStations(g: Game): string[] {
  const rw = railway(g);
  if (!rw) return [];
  const on = openComponent(g, rw, HOME_STATION);
  return rw.stations.filter((s) => on.has(s.id)).map((s) => s.id);
}

/** A useful next repair must join this station's open track to the line from home. */
export function closedStationHint(g: Game, id: string): string {
  const rw = railway(g);
  if (!rw || !station(g, id)) return 'train_shut';
  const open = new Set(openStations(g));
  if (open.has(id)) return 'train_shut';
  const nearby = openComponent(g, rw, id);
  const bridges = new Set(
    rw.sections
      .filter(
        (sec) =>
          !sectionOpen(g, sec) && ((open.has(sec.a) && nearby.has(sec.b)) || (open.has(sec.b) && nearby.has(sec.a))),
      )
      .map((sec) => sec.needs),
  );
  if (bridges.has('site_footbridge') && g.s.quests.p_footbridge && !g.s.quests.p_footbridge.done)
    return 'train_footbridge_active';
  if (bridges.has('slinky_bridge') && g.s.quests.sq_slinky_bridge && !g.s.quests.sq_slinky_bridge.done)
    return 'train_slinky';
  if (bridges.has('site_footbridge')) {
    if (g.s.shards < 1) return 'train_footbridge_first';
    return 'train_footbridge_board';
  }
  if (bridges.has('slinky_bridge')) return 'train_slinky';
  if (bridges.has('site_north_bridge')) return 'train_north';
  if (bridges.has('site_east_bridge')) return 'train_east';
  if (bridges.has('site_raft')) return g.s.shards < 6 ? 'train_raft_first' : 'train_raft';
  return 'train_shut';
}

/** Is this piece of track open (its own bridge built and joined to home)? Closed track is drawn rusty. */
export function trackOpen(g: Game, sec: RailSection, open = openStations(g)): boolean {
  return sectionOpen(g, sec) && open.includes(sec.a) && open.includes(sec.b);
}

/** The station whose platform she stands on or beside, or null. */
export function stationNear(g: Game): RailStation | null {
  const rw = railway(g);
  if (!rw || g.s.area !== 'island') return null;
  let best: RailStation | null = null;
  let bestD = NEAR_STATION;
  for (const st of rw.stations) {
    const cx = st.plat.x + st.plat.w / 2;
    const cy = st.plat.y + st.plat.h / 2;
    const d = Math.max(
      Math.min(Math.abs(g.s.x - cx), Math.abs(g.s.x - (st.sx + 0.5))),
      Math.min(Math.abs(g.s.y - cy), Math.abs(g.s.y - (st.sy + 0.5))),
    );
    if (d < bestD) {
      bestD = d;
      best = st;
    }
  }
  return best;
}

// Package 91 (G, 28 Nov 2026, D113): "train stations are hard to approach (stuff near them or spade in hand doesnt
// make it easy. or picking stuff up too like clams etc." Each station has a zone where Space is the train's first:
// the whole platform (with a little give past its edge) and a tile all round the sign. A held tool, a find lying
// near or a sign beside it no longer take the press there. Round that zone the map is kept clear (see clearRects).

/** How far past the platform's edge (tiles) she still counts as on it. */
export const ZONE_GIVE = 0.3;
/** Tiles round the sign that are part of the zone. */
export const ZONE_SIGN = 1;

/** Is the point (x, y) in this station's zone? */
export function inStationZone(st: RailStation, x: number, y: number): boolean {
  const p = st.plat;
  if (x >= p.x - ZONE_GIVE && x < p.x + p.w + ZONE_GIVE && y >= p.y - ZONE_GIVE && y < p.y + p.h + ZONE_GIVE)
    return true;
  return x >= st.sx - ZONE_SIGN && x < st.sx + 1 + ZONE_SIGN && y >= st.sy - ZONE_SIGN && y < st.sy + 1 + ZONE_SIGN;
}

/** The station whose zone she stands in (on the island, walking), or null. */
export function stationZone(g: Game): RailStation | null {
  const rw = railway(g);
  if (!rw || g.s.area !== 'island' || g.rt.train) return null;
  for (const st of rw.stations) if (inStationZone(st, g.s.x, g.s.y)) return st;
  return null;
}

/**
 * The ground kept clear round a station: the platform and a tile all round it, and the sign and a tile all round
 * it. No find, decor, rock, tree or mob may be there, so she walks straight up from any side and nothing else
 * answers Space. (Signposts, fences, hedges and buildings stay: they belong where they are.)
 */
export function clearRects(st: RailStation): Rect[] {
  const p = st.plat;
  const r = ZONE_SIGN;
  return [
    { x: p.x - 1, y: p.y - 1, w: p.w + 2, h: p.h + 2 },
    { x: st.sx - r, y: st.sy - r, w: 1 + 2 * r, h: 1 + 2 * r },
  ];
}

/** What may stay on a station's clear ground: they belong where they are (anything wider than a tile stays too). */
export const CLEAR_KEEPS: ReadonlySet<string> = new Set([
  'station',
  'signpost',
  'fence',
  'fence_post',
  'plot_fence',
  'stone_wall',
  'hedge',
  'rail_fence',
]);

/** Is the point (x, y) on ground kept clear round any station? (Mobs do not spawn there.) */
export function nearStation(g: Game, x: number, y: number): boolean {
  const rw = railway(g);
  if (!rw || g.s.area !== 'island') return false;
  for (const st of rw.stations)
    for (const r of clearRects(st)) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return true;
  return false;
}

/** A route over open track: tile centres from one stop to the other, the stations on the way, and each part's length. */
export interface Route {
  pts: number[];
  via: string[];
  legLen: number[];
}

/** The shortest way by open track from one station to another, or null when the train cannot go there. */
export function route(g: Game, from: string, to: string): Route | null {
  const rw = railway(g);
  if (!rw || from === to) return null;
  const open = openStations(g);
  if (!open.includes(from) || !open.includes(to)) return null;
  // a few stations: a plain search for the shortest way is plenty
  const dist: Record<string, number> = { [from]: 0 };
  const prev: Record<string, RailSection> = {};
  const done = new Set<string>();
  const secs: RailSection[] = rw.sections;
  for (;;) {
    let u = '';
    for (const id in dist) if (!done.has(id) && (u === '' || dist[id]! < dist[u]!)) u = id;
    if (u === '' || u === to) break;
    done.add(u);
    for (const sec of secs) {
      if (!sectionOpen(g, sec) || (sec.a !== u && sec.b !== u)) continue;
      const v: string = sec.a === u ? sec.b : sec.a;
      const d = dist[u]! + sec.path.length / 2 - 1;
      if (dist[v] === undefined || d < dist[v]!) {
        dist[v] = d;
        prev[v] = sec;
      }
    }
  }
  if (dist[to] === undefined) return null;
  const legs: { sec: RailSection; fwd: boolean }[] = [];
  for (let v = to; v !== from; ) {
    const sec: RailSection = prev[v]!;
    const fwd = sec.b === v;
    legs.push({ sec, fwd });
    v = fwd ? sec.a : sec.b;
  }
  legs.reverse();
  const pts: number[] = [];
  const via: string[] = [from];
  const legLen: number[] = [];
  for (const { sec, fwd } of legs) {
    const p = sec.path;
    const n = p.length / 2;
    // each part begins where the last ended: its first tile is not repeated
    for (let i = pts.length ? 1 : 0; i < n; i++) {
      const j = fwd ? i : n - 1 - i;
      pts.push(p[j * 2]! + 0.5, p[j * 2 + 1]! + 0.5);
    }
    legLen.push(n - 1);
    via.push(fwd ? sec.b : sec.a);
  }
  return { pts, via, legLen };
}

/** Seconds one part of a ride takes. */
export function legSeconds(len: number): number {
  return Math.max(LEG_MIN, Math.min(LEG_MAX, len / RIDE_SPEED));
}

/** Seconds the train waits at a station where it turns back the way it came. */
export const DWELL = 1.2;

/** Is the route's distance `d` a station where the train turns back? */
function turnsAt(T: TrainRt, d: number): boolean {
  for (const r of T.rev) if (r === d) return true;
  return false;
}

/** Seconds of riding in all (each turn back adds a short wait at its station). */
export function rideSeconds(T: TrainRt): number {
  let t = DWELL * T.rev.length;
  for (const lt of T.legT) t += lt;
  return t;
}

/** How far along a run of `total` seconds the slow-ended clock is after `t` (0 to total - ramp). */
function ramped(t: number, total: number): number {
  const a = Math.min(RAMP, total / 2);
  const u = t < a ? (t * t) / (2 * a) : t > total - a ? total - a - (total - t) ** 2 / (2 * a) : t - a / 2;
  return (u * total) / (total - a);
}

/**
 * How far along the route (tiles) the train is after `t` seconds of riding. It runs from turn to turn (a station where
 * the track goes back the way it came, or the ends): speeding up for RAMP seconds, keeping each part's own pace,
 * slowing to a stop, waiting DWELL seconds at a turn, then on.
 */
export function rideDistance(T: TrainRt, t: number): number {
  const n = T.legT.length;
  if (t <= 0) return 0;
  let t0 = 0;
  let li = 0;
  while (li < n) {
    let lj = li + 1;
    while (lj < n && !turnsAt(T, T.legD[lj]!)) lj++;
    let runT = 0;
    for (let k = li; k < lj; k++) runT += T.legT[k]!;
    if (t < t0 + runT) {
      let lt = ramped(t - t0, runT);
      for (let k = li; k < lj; k++) {
        const legT = T.legT[k]!;
        if (lt <= legT || k === lj - 1) {
          const legLen = (T.legD[k + 1] ?? T.len) - T.legD[k]!;
          return Math.min(T.len, T.legD[k]! + (Math.min(lt, legT) / legT) * legLen);
        }
        lt -= legT;
      }
    }
    t0 += runT;
    if (lj >= n) return T.len;
    // waiting at the turn
    if (t < t0 + DWELL) return T.legD[lj]!;
    t0 += DWELL;
    li = lj;
  }
  return T.len;
}

/**
 * The point `d` tiles along the route, written into `out` (no allocation: the view calls this every frame). Before
 * the start and past the end it carries on straight, as the track does through a station.
 */
export function trackPoint(pts: number[], d: number, out: { x: number; y: number; dx: number; dy: number }): void {
  const n = pts.length / 2;
  if (n < 2) {
    out.x = pts[0] ?? 0;
    out.y = pts[1] ?? 0;
    out.dx = 1;
    out.dy = 0;
    return;
  }
  let i = Math.floor(d);
  if (i < 0) i = 0;
  if (i > n - 2) i = n - 2;
  const x0 = pts[i * 2]!;
  const y0 = pts[i * 2 + 1]!;
  const dx = pts[i * 2 + 2]! - x0;
  const dy = pts[i * 2 + 3]! - y0;
  const f = d - i;
  out.x = x0 + dx * f;
  out.y = y0 + dy * f;
  out.dx = dx;
  out.dy = dy;
}

/**
 * Where a part of the train is: `o` tiles ahead of her seat (the engine) or behind it (her friends' carriages), with
 * the route at `d`. Where the route turns back at a station, the train does as a real one does: it stops with her at
 * the platform and goes back with the engine now at the rear, pushing; a part that would fold round the turn stays on
 * the straight rails past the stop instead. Written into `out`, no allocation.
 */
export function consistPoint(
  T: TrainRt,
  d: number,
  o: number,
  out: { x: number; y: number; dx: number; dy: number },
): void {
  let flips = 0;
  let prev = Number.NEGATIVE_INFINITY;
  let next = Number.POSITIVE_INFINITY;
  for (const r of T.rev) {
    if (d >= r) {
      flips++;
      if (r > prev) prev = r;
    } else if (r < next) next = r;
  }
  const off = flips % 2 ? -o : o;
  const e = d + off;
  const r = off > 0 && e > next ? next : off < 0 && e < prev ? prev : Number.NaN;
  if (Number.isNaN(r)) {
    trackPoint(T.pts, e, out);
    return;
  }
  // the straight rails past the stop: on from the turn the way the train came in
  trackPoint(T.pts, r - 0.5, out);
  const ux = out.dx;
  const uy = out.dy;
  trackPoint(T.pts, r, out);
  const k = Math.abs(e - r);
  out.x += ux * k;
  out.y += uy * k;
  out.dx = off > 0 ? ux : -ux;
  out.dy = off > 0 ? uy : -uy;
}

const P = { x: 0, y: 0, dx: 0, dy: 0 };

function dirOf(dx: number, dy: number, was: Dir): Dir {
  if (dx > 0.5) return 'right';
  if (dx < -0.5) return 'left';
  if (dy > 0.5) return 'down';
  if (dy < -0.5) return 'up';
  return was;
}

/** Ride from the station she is at to `to`. False (and a short line) when the train cannot go there now. */
export function startRide(g: Game, to: string): boolean {
  const s = g.s;
  const rt = g.rt;
  if (rt.train || rt.mode !== 'play') return false;
  const at = stationZone(g) ?? stationNear(g);
  if (!at) return false;
  const r = route(g, at.id, to);
  if (!r) {
    nudge(g, 'train_shut');
    g.ev.push({ t: 'sfx', id: 'nope' });
    return false;
  }
  const legT = r.legLen.map(legSeconds);
  const legD: number[] = [];
  let d = 0;
  for (const n of r.legLen) {
    legD.push(d);
    d += n;
  }
  // the stations where the track goes back the way it came: the train stops there and turns
  const rev: number[] = [];
  for (let i = 1; i < legD.length; i++) {
    const k = legD[i]!;
    const p = r.pts;
    if (
      p[k * 2]! - p[k * 2 - 2]! === p[k * 2]! - p[k * 2 + 2]! &&
      p[k * 2 + 1]! - p[k * 2 - 1]! === p[k * 2 + 1]! - p[k * 2 + 3]!
    )
      rev.push(k);
  }
  // her friends near her: her guest (not one already waving goodbye), her pet and an animal she leads
  const near = (x: number, y: number) => Math.abs(x - s.x) < 8 && Math.abs(y - s.y) < 8;
  const npcs: number[] = [];
  for (const n of rt.npcs) if (n.guest && !n.bye && near(n.x, n.y) && npcs.length < MAX_RIDERS) npcs.push(n.k);
  const animals: number[] = [];
  for (const a of s.animals)
    if (a.area === s.area && (a.pet || a.led) && near(a.x, a.y) && npcs.length + animals.length < MAX_RIDERS)
      animals.push(a.k);
  rt.train = {
    from: at.id,
    to,
    via: r.via,
    pts: r.pts,
    len: r.pts.length / 2 - 1,
    legT,
    legD,
    rev,
    phase: 'in',
    t: 0,
    rideT: 0,
    d: 0,
    hold: 0,
    leg: -1,
    npcs,
    animals,
    x0: s.x,
    y0: s.y,
  };
  // Leave ordinary chases behind while preserving quest and den encounters.
  rt.mobs = rt.mobs.filter((m) => m.tag === 'story' || m.tag?.startsWith('den:'));
  if (rt.fun) endFun(g);
  if (rt.act) endAct(g);
  // Normal movement pauses for the whole ride. Settle the last walking
  // frame now or the renderer loops it while everyone waits to board.
  rt.px = s.x;
  rt.py = s.y;
  setClip(g, 'idle');
  for (const group of [rt.npcs, rt.beasts, rt.mobs]) {
    for (const a of group) {
      if (a.area !== s.area) continue;
      a.px = a.x;
      a.py = a.y;
      if (a.clip === 'walk') {
        a.clip = 'idle';
        a.ct = 0;
      }
    }
  }
  rt.hint = '';
  s.counts.train_rides = (s.counts.train_rides ?? 0) + 1;
  if (s.counts.train_rides === 1) nudge(g, 'train_skip', 6);
  g.ev.push({ t: 'sfx', id: 'toot' });
  g.ev.push({ t: 'act', kind: 'train', id: to });
  return true;
}

/** She sits in her carriage at `d` along the route; her friends ride in the carriages behind, one each in turn. */
function seat(g: Game, T: TrainRt, d: number): void {
  const s = g.s;
  const rt = g.rt;
  rt.px = s.x;
  rt.py = s.y;
  trackPoint(T.pts, d, P);
  s.x = P.x;
  s.y = P.y;
  s.dir = dirOf(P.dx, P.dy, s.dir);
  // (a friend who has gone keeps their carriage, so the view's carriages and these always agree)
  let i = 0;
  for (const k of T.npcs) {
    i++;
    const n = npcByKey(g, k);
    if (!n) continue;
    consistPoint(T, d, -CAR_GAP * i, P);
    n.px = n.x;
    n.py = n.y;
    n.x = P.x;
    n.y = P.y;
    n.dir = dirOf(P.dx, P.dy, n.dir);
    n.clip = 'idle';
    n.path = null;
  }
  for (const k of T.animals) {
    i++;
    consistPoint(T, d, -CAR_GAP * i, P);
    const a = animalByKey(g, k);
    if (a) {
      a.x = P.x;
      a.y = P.y;
    }
    const b = beastByKey(g, k);
    if (b) {
      b.px = b.x;
      b.py = b.y;
      b.x = P.x;
      b.y = P.y;
      b.dir = dirOf(P.dx, P.dy, b.dir);
      b.clip = 'idle';
    }
  }
}

function npcByKey(g: Game, k: number): Npc | null {
  for (const n of g.rt.npcs) if (n.k === k) return n;
  return null;
}
function animalByKey(g: Game, k: number): AnimalState | null {
  for (const a of g.s.animals) if (a.k === k) return a;
  return null;
}
function beastByKey(g: Game, k: number): (Actor & { tx?: number; ty?: number; path?: unknown }) | null {
  for (const b of g.rt.beasts) if (b.k === k) return b;
  return null;
}

/** She climbs between the platform (x0, y0) and her seat; k goes 0 to 1. */
function hop(g: Game, x0: number, y0: number, x1: number, y1: number, k: number): void {
  const s = g.s;
  g.rt.px = s.x;
  g.rt.py = s.y;
  const e = k * k * (3 - 2 * k);
  s.x = x0 + (x1 - x0) * e;
  s.y = y0 + (y1 - y0) * e;
}

/** The tiles round her, nearest first, where her friends step down. */
const ROUND: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, 1],
  [0, -1],
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-2, 0],
  [2, 0],
];

/** Her friends step down beside her, each on a free tile of open ground of their own. */
function getOff(g: Game, T: TrainRt): void {
  const s = g.s;
  const tx = Math.floor(s.x);
  const ty = Math.floor(s.y);
  let next = 0;
  const spot = (): { x: number; y: number } => {
    while (next < ROUND.length) {
      const [dx, dy] = ROUND[next++]!;
      if (free(g, s.area, tx + dx + 0.5, ty + dy + 0.5, 0.28)) return { x: tx + dx + 0.5, y: ty + dy + 0.5 };
    }
    const o = nearestFree(g, s.area, tx, ty, 4);
    return o ? { x: o.x + 0.5, y: o.y + 0.5 } : { x: s.x, y: s.y };
  };
  for (const k of T.npcs) {
    const n = npcByKey(g, k);
    if (!n) continue;
    const p = spot();
    n.x = n.px = p.x;
    n.y = n.py = p.y;
  }
  for (const k of T.animals) {
    const p = spot();
    const a = animalByKey(g, k);
    if (a) {
      a.x = p.x;
      a.y = p.y;
    }
    // (an animal's own wander target and way round things start afresh from here)
    const b = beastByKey(g, k);
    if (b) {
      b.x = b.px = b.tx = p.x;
      b.y = b.py = b.ty = p.y;
      b.path = null;
    }
  }
}

/** An area change interrupts the ride: leave its passengers safely at the departure point. */
export function cancelRide(g: Game): void {
  const T = g.rt.train;
  if (!T) return;
  g.s.x = g.rt.px = T.x0;
  g.s.y = g.rt.py = T.y0;
  getOff(g, T);
  g.rt.train = null;
  g.rt.skip = 0;
}

/** The ride ends: she is on the far platform, free to walk. */
export function endRide(g: Game): void {
  const T = g.rt.train;
  if (!T) return;
  const st = station(g, T.to);
  const s = g.s;
  g.rt.train = null;
  if (st) {
    s.x = g.rt.px = st.px;
    s.y = g.rt.py = st.py;
    s.dir = st.axis === 'h' ? (st.py > st.y + 0.5 ? 'down' : 'up') : st.px > st.x + 0.5 ? 'right' : 'left';
  }
  getOff(g, T);
  g.rt.safeT = Math.max(g.rt.safeT, 3);
  g.rt.skip = 0;
  g.rt.dirty = true;
  g.rt.saveDue = true;
  g.ev.push({ t: 'sfx', id: 'bell' });
  g.ev.push({ t: 'act', kind: 'train_off', id: T.to });
}

/** Announces the next place the train will stop at the start of each leg. */
function nextStop(g: Game, T: TrainRt): void {
  let li = 0;
  while (li + 1 < T.legD.length && T.d >= T.legD[li + 1]!) li++;
  if (li === T.leg) return;
  T.leg = li;
  let stop = li + 1;
  while (stop < T.legD.length && !turnsAt(T, T.legD[stop]!)) stop++;
  const st = station(g, T.via[stop] ?? '');
  if (st) nudge(g, (g.c.strings.train_next ?? '{stop}').replace('{stop}', st.label), 5);
}

/** One step of a ride. True while it runs (the rest of the world waits, as it does for a card). */
export function stepTrain(g: Game, inp: Input): boolean {
  const T = g.rt.train;
  if (!T) return false;
  const rt = g.rt;
  const dt = 1 / 60;
  // held X skips to the far platform, as it skips a story scene (let go first if X was down already)
  if (inp.holdX && !rt.skipHeld && T.phase !== 'off') {
    T.hold = Math.min(1, T.hold + (inp.holdXSeconds ?? dt) / HOLD_TO_SKIP);
    if (T.hold >= 1 - 1e-9) {
      rt.skipHeld = true;
      T.hold = 0;
      T.phase = 'off';
      T.t = 0;
      T.rideT = rideSeconds(T);
      T.d = T.len;
      seat(g, T, T.len);
      // (the last "Next stop" line goes: she is there)
      rt.nudgeT = 0;
    }
  } else if (!inp.holdX) T.hold = 0;
  rt.skip = T.hold;
  T.t += dt;
  const to = station(g, T.to);
  switch (T.phase) {
    case 'in':
      // the train rolls in along the track to the platform; she waits
      rt.px = g.s.x;
      rt.py = g.s.y;
      if (T.t >= IN_SECS - 1e-9) {
        T.phase = 'on';
        T.t = 0;
      }
      break;
    case 'on': {
      trackPoint(T.pts, 0, P);
      hop(g, T.x0, T.y0, P.x, P.y, Math.min(1, T.t / HOP_SECS));
      if (T.t >= HOP_SECS - 1e-9) {
        T.phase = 'ride';
        T.t = 0;
        seat(g, T, 0);
        g.ev.push({ t: 'sfx', id: 'toot' });
      }
      break;
    }
    case 'ride':
      if (inp.act && T.leg >= 0 && T.leg + 1 < T.via.length - 1) {
        const stop = T.leg + 1;
        const platform = station(g, T.via[stop]!);
        if (platform && openStations(g).includes(T.via[stop]!)) {
          T.requestedStop = stop;
          nudge(g, 'Getting off at ' + platform.label + '!', 4);
        }
      }
      T.rideT += dt;
      T.d = rideDistance(T, T.rideT);
      if (T.requestedStop !== undefined && T.d >= T.legD[T.requestedStop]!) {
        T.to = T.via[T.requestedStop]!;
        T.len = T.d = T.legD[T.requestedStop]!;
        seat(g, T, T.d);
        T.phase = 'off';
        T.t = 0;
        rt.nudgeT = 0;
        break;
      }
      seat(g, T, T.d);
      stepSeen(g);
      nextStop(g, T);
      if (T.rideT >= rideSeconds(T) - 1e-9) {
        T.phase = 'off';
        T.t = 0;
      }
      break;
    case 'off':
      trackPoint(T.pts, T.len, P);
      hop(g, P.x, P.y, to?.px ?? P.x, to?.py ?? P.y, Math.min(1, T.t / HOP_SECS));
      if (T.t >= HOP_SECS - 1e-9) endRide(g);
      break;
  }
  return true;
}

/** Which pieces of track are open, as a key (one letter a section), to see the line grow. */
export function lineKey(g: Game): string {
  const rw = railway(g);
  if (!rw) return '';
  const open = openStations(g);
  let k = '';
  for (const sec of rw.sections) k += trackOpen(g, sec, open) ? '1' : '0';
  return k;
}

/**
 * Says so when the line has grown since she last looked (a bridge was built): "Toot toot! The train goes further now."
 * The first look after a load only notes what is open, so an old save does not hear it again.
 */
export function watchLine(g: Game): void {
  if (!railway(g) || g.rt.mode !== 'play' || g.rt.train) return;
  // only when the world has changed (a bridge built rebuilds it), so it costs nothing step to step
  if (g.rt.trainRev === g.rt.worldRev) return;
  g.rt.trainRev = g.rt.worldRev;
  const now = lineKey(g);
  const was = g.rt.trainOpen;
  g.rt.trainOpen = now;
  if (was === undefined || was === now) return;
  let more = false;
  for (let i = 0; i < now.length; i++) if (now[i] === '1' && was[i] !== '1') more = true;
  if (!more) return;
  g.ev.push({ t: 'toast', kind: 'info', text: 'train_further' });
  g.ev.push({ t: 'sfx', id: 'toot' });
}
