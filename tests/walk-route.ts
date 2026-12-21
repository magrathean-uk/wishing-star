// The automated walker tries each direction for half a second and picks
// the best route around obstacles. These key simulations only run in tests.
import { atThreshold, DOOR_SLACK, doorInto, free } from '../src/core/grid.ts';
import { clearable, distAt, guideOf, type GuideRt, routeFrom, stepGuide } from '../src/core/guide.ts';
import type { Game } from '../src/core/types.ts';
import { slide } from '../src/core/walk.ts';

interface Walker extends GuideRt {
  last: number;
  wx: number;
  wy: number;
  direct: boolean;
  has: boolean;
}
const pilots = new WeakMap<Game, Walker>();
export function walker(g: Game): Walker {
  let w = pilots.get(g);
  if (!w) {
    w = { ...guideOf(g), wx: 0, wy: 0, has: false, direct: false, last: -1 };
    pilots.set(g, w);
  }
  return w;
}
export function steer(g: Game): void {
  const w = walker(g);
  stepGuide(g);
  const gd = guideOf(g);
  if (gd.key !== w.key) w.last = -1;
  Object.assign(w, gd);
  if (!g.rt.target) {
    w.has = false;
    return;
  }
  if (gd.aimT === 8) aim(g, w);
}
/** How far ahead along the route the arrow looks, in tiles. */
export const LOOK = 6;
/** Frames a key is tried for: half a second. */
const TRY = 30;
const SPEED = 4.5 / 60;
/** A key the arrow was aimed along stays while it gets her nearer and ends within this many steps of the best. */
const KEEP = 1;
const KEYS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Can she walk from her spot straight to (x, y)? Sampled every fifth of a tile with a slim body. */
function straight(g: Game, x: number, y: number): boolean {
  const sx = g.s.x;
  const sy = g.s.y;
  const d = Math.hypot(x - sx, y - sy);
  const n = Math.max(1, Math.ceil(d / 0.2));
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    if (!free(g, g.s.area, sx + (x - sx) * k, sy + (y - sy) * k, 0.24)) return false;
  }
  return true;
}

/** Where holding a key for half a second from (x, y) takes her, by the game's own walking rule (no doors, no harm). */
const END = { x: 0, y: 0 };
function tryKey(g: Game, x: number, y: number, kx: number, ky: number): typeof END {
  const gd = guideOf(g);
  for (let f = 0; f < TRY; f++) {
    const r = slide(g, g.s.area, x, y, kx * SPEED, ky * SPEED);
    if (r.x === x && r.y === y) break;
    x = r.x;
    y = r.y;
    // the way ends here (a door out, the goal): stop as she would
    if (distAt(g, gd, x, y) === 0) break;
  }
  END.x = x;
  END.y = y;
  return END;
}

/** Does holding the key into this door for half a second take her in, by the game's own walking and door rule? */
function goesIn(g: Game, d: { x: number; y: number }, into: [number, number]): boolean {
  let x = g.s.x;
  let y = g.s.y;
  for (let f = 0; f < TRY; f++) {
    const r = slide(g, g.s.area, x, y, into[0] * SPEED, into[1] * SPEED);
    // (stopped dead: she goes no further this way)
    if (r.x === x && r.y === y) return false;
    x = r.x;
    y = r.y;
    if (atThreshold(d, into, x, y)) return true;
  }
  return false;
}

/** Aim the walker: the key that walks her furthest along the way, and the point on the route it walks towards. */
function aim(g: Game, gd: Walker): void {
  gd.has = false;
  gd.direct = false;
  if (gd.distArea !== g.s.area) return;
  const here = distAt(g, gd, g.s.x, g.s.y);
  if (here < 0) return;
  if (here === 0) {
    // on a door's tile (she came along its front): the way is into it
    const tx = Math.floor(g.s.x);
    const ty = Math.floor(g.s.y);
    const d = g.c.areas[g.s.area]!.doors.find((o) => o.x === tx && o.y === ty);
    const into = d ? doorInto(g, g.s.area, d) : null;
    if (into) {
      gd.wx = g.s.x + into[0] * 3;
      gd.wy = g.s.y + into[1] * 3;
      gd.has = true;
      return;
    }
  }
  const route = routeFrom(g, LOOK + 1);
  // package 68: a door is gone through by walking into it: near the door the walker leads to the tile in front of
  // it, then into it (a key along its front would only walk her across it)
  if (here <= 3 && route.length >= 2) {
    const ex = route.at(-2)!;
    const ey = route.at(-1)!;
    const d = g.c.areas[g.s.area]!.doors.find((o) => o.x === ex && o.y === ey);
    const into = d && distAt(g, gd, ex + 0.5, ey + 0.5) === 0 ? doorInto(g, g.s.area, d) : null;
    if (into) {
      const fx = ex - into[0];
      const fy = ey - into[1];
      // across the door's line (how far off its middle) and along it (0 on the door, 1 in front of it)
      const off = into[0] ? Math.abs(g.s.y - (ey + 0.5)) : Math.abs(g.s.x - (ex + 0.5));
      const back = into[0] ? (ex + 0.5 - g.s.x) * into[0] : (ey + 0.5 - g.s.y) * into[1];
      // (G, 22 Nov 2026: only when holding that key really takes her in: at the door's edge a press into the wall
      // can slide her round the corner and off the door, and the walker flipped between "in" and "along" for ever)
      if (off < DOOR_SLACK && back > -0.5 && back < 2 && goesIn(g, { x: ex, y: ey }, into)) {
        gd.wx = g.s.x + into[0] * 3;
        gd.wy = g.s.y + into[1] * 3;
        gd.has = true;
        gd.direct = false;
        return;
      }
      if (Math.abs(g.s.x - (fx + 0.5)) + Math.abs(g.s.y - (fy + 0.5)) <= 2.5) {
        gd.wx = fx + 0.5;
        gd.wy = fy + 0.5;
        gd.has = true;
        gd.direct = false;
        return;
      }
    }
  }
  if (here <= LOOK && route.length >= 2 && straight(g, route.at(-2)! + 0.5, route.at(-1)! + 0.5)) gd.direct = true;
  // a thing to clear (a thorn bush, a rock fall) within 3 steps of the way, or right beside her on it: point at
  // it, so she walks up to it and its Space prompt says the rest
  {
    const a = g.c.areas[g.s.area]!;
    const solid = g.rt.solid[g.s.area]!;
    const hx = Math.floor(g.s.x);
    const hy = Math.floor(g.s.y);
    const ok = (nx: number, ny: number): boolean => {
      if (nx < 0 || ny < 0 || nx >= a.w || ny >= a.h) return false;
      const k = ny * a.w + nx;
      return gd.dist[k]! >= 0 && gd.dist[k]! < here && !!solid[k] && clearable(g, g.s.area, k, true);
    };
    // package 69: of the things to clear on the way, the nearest to her (never the first in a list)
    let cx = -1;
    let cy = -1;
    let cd = 1e9;
    const consider = (nx: number, ny: number) => {
      if (!ok(nx, ny)) return;
      const d = (nx + 0.5 - g.s.x) ** 2 + (ny + 0.5 - g.s.y) ** 2;
      if (d < cd) {
        cd = d;
        cx = nx;
        cy = ny;
      }
    };
    const at = (nx: number, ny: number): boolean => {
      gd.wx = nx + 0.5;
      gd.wy = ny + 0.5;
      // one tile off on both axes: point along the side that is walled, so the key slides her round to face it
      const ox = nx - hx;
      const oy = ny - hy;
      if (Math.abs(ox) === 1 && Math.abs(oy) === 1) {
        if (solid[hy * a.w + hx + ox]) gd.wy = g.s.y + oy * 0.4;
        else gd.wx = g.s.x + ox * 0.4;
      }
      gd.has = true;
      gd.direct = false;
      return true;
    };
    for (const [ox, oy] of KEYS) consider(hx + ox, hy + oy);
    for (let j = 2; j < Math.min(route.length, 8); j += 2) consider(route[j]!, route[j + 1]!);
    if (cx >= 0 && at(cx, cy)) return;
  }
  // the key that ends nearest the goal; when none gets nearer in one go (she would pass the mouth of a lane), the
  // key whose next press does best, so following the walker never goes back and forth
  let bk = -1;
  let bd = here;
  let tk = -1;
  let td = here;
  // package 68: a key that only gets her on by the corner help sliding her round a bush or a cliff corner is not
  // shown while a key that walks her straight along its way also gets her nearer (run c 0090: the walker pointed
  // left into a cliff because the slide round a bush beside it ended a little nearer than walking up)
  let sk = -1;
  let sd = here;
  const ends = [-1, -1, -1, -1];
  const steady = [false, false, false, false];
  for (let i = 0; i < 4; i++) {
    const [kx, ky] = KEYS[i]!;
    const e = tryKey(g, g.s.x, g.s.y, kx, ky);
    const ex = e.x;
    const ey = e.y;
    const end = distAt(g, gd, ex, ey);
    if (end < 0) continue;
    const along = (ex - g.s.x) * kx + (ey - g.s.y) * ky;
    const side = Math.abs(kx ? ey - g.s.y : ex - g.s.x);
    ends[i] = end;
    steady[i] = end < here && along >= 1 && side <= along * 0.5;
    if (steady[i] && end < sd) {
      sd = end;
      sk = i;
    }
    if (end < bd) {
      bd = end;
      bk = i;
    }
    if (end >= here)
      for (let j = 0; j < 4; j++) {
        const [jx, jy] = KEYS[j]!;
        if (jx === -kx && jy === -ky) continue;
        const e2 = tryKey(g, ex, ey, jx, jy);
        const d2 = distAt(g, gd, e2.x, e2.y);
        if (d2 >= 0 && d2 < td) {
          td = d2;
          tk = i;
        }
      }
  }
  if (sk >= 0) bk = sk;
  if (bk < 0) bk = tk;
  // issue (G, 22 Nov 2026: "very rapid moving and bounces around"): the key it was aimed along last time stays
  // while it still gets her nearer, walks straight when the best one does, and ends within KEEP steps of the best
  const lk = gd.last;
  if (bk >= 0 && lk >= 0 && lk !== bk && ends[lk]! >= 0 && ends[lk]! < here && (sk < 0 || steady[lk])) {
    if (ends[lk]! <= (ends[bk]! >= 0 ? ends[bk]! : here) + KEEP) bk = lk;
  }
  gd.last = bk;
  if (bk >= 0) {
    // the route ahead as far as that key leads: the furthest route point that lies mainly that way
    const [kx, ky] = KEYS[bk]!;
    for (let j = route.length - 2; j >= 2; j -= 2) {
      const dx = route[j]! + 0.5 - g.s.x;
      const dy = route[j + 1]! + 0.5 - g.s.y;
      const along = dx * kx + dy * ky;
      if (along > 0.3 && along >= Math.abs(kx ? dy : dx) * 1.05) {
        gd.wx = route[j]! + 0.5;
        gd.wy = route[j + 1]! + 0.5;
        gd.has = true;
        return;
      }
    }
    gd.wx = g.s.x + kx * 3;
    gd.wy = g.s.y + ky * 3;
    gd.has = true;
    return;
  }
  // no key gets her nearer in half a second (she is on the goal, or in a tight spot): the next route tile
  if (route.length >= 4) {
    gd.wx = route[2]! + 0.5;
    gd.wy = route[3]! + 0.5;
    gd.has = true;
  }
}
