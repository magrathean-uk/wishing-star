// The map and help card use a walking route around walls. The HUD points
// straight at the destination, or at the next door on the way to its area.
import { toolTier } from './bag.ts';
import { test } from './cond.ts';
import { barrierAt, doorInto, flood, free, solidAt } from './grid.ts';
import type { Game, MapObj, Place } from './types.ts';
import { HALF } from './walk.ts';

export interface GuideRt {
  /** what the distances were worked out for: the goal tile and area, her area, the world's revision */
  key: string;
  /** steps to the goal from each tile of the area `distArea` (-1: no way) */
  dist: Int32Array;
  distArea: string;
  /** the steps lead to an open tile of this area, so whoever has a number can walk to anyone else who has one */
  plain: boolean;
  /** the goal has moved on over the same ground since: the steps are worked out again when somebody reads them */
  moved: Place | null;
  /** no way to the goal from where she is today (and a barrier's hint when one is in the way, '' if not) */
  none: boolean;
  why: string;
  /** the goal is somewhere else: off the screen or in another area (with a little give either way) */
  far: boolean;
  /** Frames to the next barrier check and the next moving goal update. */
  aimT: number;
  coolT: number;
  /** the goal is in another area: the first door in this area on the way there (null: none, or the goal is here) */
  door: { x: number; y: number; to: string } | null;
  /** she is outside and that door leads into a house (or a cave, the Mine, the Hall): the line says "Go into" */
  house: boolean;
  /** that door is close and on the screen ("Go into this house"), with a little give so the line does not flicker */
  doorNear: boolean;
}

/**
 * Half the screen in tiles at the game's zoom (1920 by 1080 at 80 pixels a tile): beyond FAR the line says the going.
 * The doing comes back only within NEAR, 3 tiles closer, so the line does not flip while she stands or walks a little.
 */
const FAR_X = 12.5;
const FAR_Y = 7;
const NEAR_X = FAR_X - 3;
const NEAR_Y = FAR_Y - 3;
/** A door this close (in tiles) is close and on the screen; it stops being so only past DOOR_OUT. */
const DOOR_IN_X = 7;
const DOOR_IN_Y = 4;
const DOOR_OUT_X = 9;
const DOOR_OUT_Y = 5.5;
const KEYS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Goes up when a way may have changed. A flower that is picked changes the world, not the ways. */
function waysRev(g: Game): number {
  return g.rt.worldRev - g.rt.pickRev;
}

export function guideOf(g: Game): GuideRt {
  const rt = g.rt;
  if (!rt.guide)
    rt.guide = {
      key: '',
      dist: new Int32Array(0),
      distArea: '',
      plain: false,
      moved: null,
      none: false,
      why: '',
      far: false,
      aimT: 0,
      coolT: 0,
      door: null,
      house: false,
      doorNear: false,
    };
  return rt.guide;
}

/** The first door on the way to another area (breadth first), normally through doors she may use now. */
export function doorTowards(
  g: Game,
  from: string,
  to: string,
  ignoreConditions = false,
): { x: number; y: number; to: string } | null {
  if (from === to) return null;
  const seen = new Set([from]);
  const q: { area: string; first: { x: number; y: number; to: string } | null }[] = [{ area: from, first: null }];
  while (q.length) {
    const cur = q.shift()!;
    for (const d of g.c.areas[cur.area]?.doors ?? []) {
      if (seen.has(d.to) || (!ignoreConditions && d.if && !test(g, d.if))) continue;
      const first = cur.first ?? { x: d.x, y: d.y, to: d.to };
      if (d.to === to) return first;
      seen.add(d.to);
      q.push({ area: d.to, first });
    }
  }
  return null;
}

/** Where a place appears on the island map, using its island entrance for rooms. */
export function islandProjection(g: Game, p: { area: string; x: number; y: number }): { x: number; y: number } | null {
  const island = g.c.areas.island;
  if (!island) return null;
  if (p.area === island.id) return p;
  const direct = island.doors.find((d) => d.to === p.area);
  if (direct) return { x: direct.x, y: direct.y };
  const out = g.c.areas[p.area]?.doors.find((d) => d.to === island.id);
  if (out) return { x: out.tx, y: out.ty };
  // The map shows the entrance even if a condition on the way in has since closed.
  const entrance = doorTowards(g, island.id, p.area, true);
  return entrance ? { x: entrance.x, y: entrance.y } : null;
}

/** Where the way in this area ends: the goal's tile, or the door out towards its area. */
function routeEnd(g: Game, tgt: Place): { x: number; y: number } | null {
  if (tgt.area === g.s.area) return { x: Math.floor(tgt.x + 0.5), y: Math.floor(tgt.y + 0.5) };
  return doorTowards(g, g.s.area, tgt.area);
}

/** Is the goal off the screen (or in another area)? With a little give so the line does not flicker at the edge. */
function farFrom(g: Game, tgt: Place, was: boolean): boolean {
  if (tgt.area !== g.s.area) return true;
  const dx = Math.abs(tgt.x + 0.5 - g.s.x);
  const dy = Math.abs(tgt.y + 0.5 - g.s.y);
  return was ? dx > NEAR_X || dy > NEAR_Y : dx > FAR_X || dy > FAR_Y;
}

let queue = new Int32Array(0);

/**
 * A thing in the way that she can clear with a tool she owns (a thorn bush, a web, a rock fall, a fallen tree):
 * the way goes through it, so the arrow leads her to it and its Space prompt does the rest.
 */
export function clearable(g: Game, area: string, k: number, cracked = false): boolean {
  const oi = g.rt.objAt[area]?.[k] ?? -1;
  if (oi < 0) return false;
  const o = g.c.areas[area]!.objects[oi]!;
  const t = g.c.objects[o.type];
  const node = t?.node;
  // (a cracked rock is a secret pocket a creeper's bang opens, never the way)
  if (!node || (t.cracked && !cracked) || node.regrow || !node.tool || g.s.nodes[o.id] !== undefined) return false;
  return toolTier(g, node.tool) >= (node.tier ?? 1);
}

// What shuts a tile off from a place: an object's index, or one of these (not reached, nothing, a closed barrier).
const UNREACHED = -1;
const OPEN = -2;
const BARRED = -3;
// Worked out again only when the place, the world or her tools change.
const shutOff = new WeakMap<Uint8Array, { key: string; by: Int32Array }>();

/**
 * The thing that shuts her out of a place for now: the one nearest the place that her tools cannot clear yet. Null when
 * there is a way (also one she can clear herself), and when a closed barrier or solid ground is what stops her there.
 */
export function blockerOf(g: Game, tgt: Place): MapObj | null {
  const a = g.c.areas[tgt.area];
  const ground = g.rt.solid[tgt.area];
  // from a room, the way starts at its door on the island
  const from = tgt.area === g.s.area ? g.s : tgt.area === 'island' ? islandProjection(g, g.s) : null;
  if (!a || !ground || !from) return null;
  const tools = `${toolTier(g, 'axe')}:${toolTier(g, 'pick')}:${toolTier(g, 'sword')}:${toolTier(g, 'bow')}`;
  const key = `${tgt.x}:${tgt.y}:${waysRev(g)}:${tools}`;
  let cached = shutOff.get(ground);
  if (cached?.key !== key) {
    cached = { key, by: shutOffBy(g, tgt) };
    shutOff.set(ground, cached);
  }
  const by = cached.by[Math.floor(from.y) * a.w + Math.floor(from.x)] ?? UNREACHED;
  return by >= 0 ? a.objects[by]! : null;
}

/** Out from the place over open ground first, then on through what is shut, each tile keeping the first thing passed. */
function shutOffBy(g: Game, tgt: Place): Int32Array {
  const a = g.c.areas[tgt.area]!;
  const ground = g.rt.solid[tgt.area]!;
  const objAt = g.rt.objAt[tgt.area]!;
  const by = new Int32Array(a.w * a.h).fill(UNREACHED);
  const end = tgt.y * a.w + tgt.x;
  by[end] = OPEN;
  let ring = [end];
  while (ring.length) {
    const shut: [tile: number, by: number][] = [];
    // (the ring grows as it goes, until no open ground is left)
    for (let i = 0; i < ring.length; i++) {
      const k = ring[i]!;
      const x = k % a.w;
      const y = (k - x) / a.w;
      for (const [ox, oy] of KEYS) {
        const nx = x + ox;
        const ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= a.w || ny >= a.h) continue;
        const nk = ny * a.w + nx;
        if (by[nk] !== UNREACHED) continue;
        if (!ground[nk] || clearable(g, tgt.area, nk, true)) {
          by[nk] = by[k]!;
          ring.push(nk);
          continue;
        }
        const oi = objAt[nk]!;
        const node = oi >= 0 ? g.c.objects[a.objects[oi]!.type]?.node : undefined;
        const gone = !!node?.tool && !node.regrow;
        if (!gone && !barrierAt(g, tgt.area, nx, ny)) continue;
        shut.push([nk, by[k] === OPEN ? (gone ? oi : BARRED) : by[k]!]);
      }
    }
    ring = [];
    for (const [k, what] of shut) {
      if (by[k] !== UNREACHED) continue;
      by[k] = what;
      ring.push(k);
    }
  }
  return by;
}

/** Steps from every open tile of her area to the way's end (4 neighbours; a solid end counts its open neighbours). */
function workOut(g: Game, gd: GuideRt, tgt: Place, cracked = false): void {
  const area = g.s.area;
  const a = g.c.areas[area]!;
  const solid = g.rt.solid[area]!;
  const n = a.w * a.h;
  if (gd.dist.length !== n) gd.dist = new Int32Array(n);
  gd.dist.fill(-1);
  gd.distArea = area;
  gd.moved = null;
  gd.plain = false;
  const end = routeEnd(g, tgt);
  if (!end) return;
  if (queue.length < n) queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const seed = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= a.w || y >= a.h) return;
    const k = y * a.w + x;
    if (solid[k] || gd.dist[k]! >= 0) return;
    gd.dist[k] = 0;
    queue[tail++] = k;
  };
  seed(end.x, end.y);
  gd.plain = tail > 0 && tgt.area === area && !cracked;
  // a door two tiles wide (the Mine's, the gate's): every tile of it is the way out
  // (package 68: a door is gone through by walking into it, so the way reaches it only from its front)
  const front = new Map<number, [number, number]>();
  if (tgt.area !== area) {
    const to = g.c.areas[area]!.doors.find((d) => d.x === end.x && d.y === end.y)?.to;
    for (const d of g.c.areas[area]!.doors) {
      if (d.to !== to) continue;
      seed(d.x, d.y);
      const into = doorInto(g, area, d);
      if (into) front.set(d.y * a.w + d.x, into);
    }
  }
  // a goal on a solid tile (a person's spot, a workbench, a thing in the water): the open tiles round it
  for (let r = 1; r <= 2 && tail === 0; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) seed(end.x + dx, end.y + dy);
  while (head < tail) {
    const k = queue[head++]!;
    const x = k % a.w;
    const y = (k - x) / a.w;
    const d = gd.dist[k]! + 1;
    const into = front.get(k);
    for (const [ox, oy] of KEYS) {
      if (into && (ox !== -into[0] || oy !== -into[1])) continue;
      const nx = x + ox;
      const ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= a.w || ny >= a.h) continue;
      const nk = ny * a.w + nx;
      if (gd.dist[nk]! >= 0 || (solid[nk] && !clearable(g, area, nk, cracked))) continue;
      gd.dist[nk] = d;
      queue[tail++] = nk;
    }
  }
}

/** Steps to the goal from a spot, or -1. */
export function distAt(g: Game, gd: GuideRt, x: number, y: number): number {
  if (gd.moved) workOut(g, gd, gd.moved);
  return stepsAt(g, gd, x, y);
}
/** The same without looking whether the goal has moved: right about there being a way, not about its length. */
function stepsAt(g: Game, gd: GuideRt, x: number, y: number): number {
  const a = g.c.areas[gd.distArea];
  if (!a) return -1;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= a.w || ty >= a.h) return -1;
  return gd.dist[ty * a.w + tx]!;
}

/** The route from her tile downhill to the goal, as tiles: x0, y0, x1, y1, ... (for the map's dotted line). */
export function routeFrom(g: Game, max = 400): number[] {
  const gd = guideOf(g);
  const out: number[] = [];
  // with no goal the distances are still those of the last one: that way must not be drawn
  if (!g.rt.target || gd.distArea !== g.s.area || !gd.dist.length) return out;
  const a = g.c.areas[gd.distArea]!;
  let x = Math.floor(g.s.x);
  let y = Math.floor(g.s.y);
  let d = distAt(g, gd, x + 0.5, y + 0.5);
  if (d < 0) return out;
  out.push(x, y);
  while (d > 0 && out.length < max * 2) {
    let moved = false;
    for (const [ox, oy] of KEYS) {
      const nx = x + ox;
      const ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= a.w || ny >= a.h) continue;
      const nd = gd.dist[ny * a.w + nx]!;
      if (nd >= 0 && nd < d) {
        x = nx;
        y = ny;
        d = nd;
        moved = true;
        break;
      }
    }
    if (!moved) break;
    out.push(x, y);
  }
  return out;
}

/**
 * An enemy walks on: she and its new tile are both on the ground that the steps were worked out for, so there is a way
 * as before. Only the map and the help card read its length, and most fights open neither.
 */
function sameGround(g: Game, gd: GuideRt, tgt: Place): boolean {
  if (!gd.plain || tgt.area !== g.s.area || gd.distArea !== g.s.area) return false;
  const x = Math.floor(tgt.x + 0.5);
  const y = Math.floor(tgt.y + 0.5);
  return !solidAt(g, tgt.area, x, y) && stepsAt(g, gd, x, y) >= 0 && stepsAt(g, gd, g.s.x, g.s.y) >= 0;
}

/** Called every step of play: cheap unless the distances must be worked out again. */
export function stepGuide(g: Game): void {
  const gd = guideOf(g);
  const tgt = g.rt.target;
  if (!tgt) {
    gd.key = '';
    gd.none = false;
    gd.far = false;
    gd.door = null;
    gd.house = false;
    gd.doorNear = false;
    return;
  }
  gd.far = farFrom(g, tgt, gd.far);
  const s = g.s;
  // (a new axe opens the way through a fallen tree at once)
  const ways = `:${s.area}:${waysRev(g)}/${toolTier(g, 'axe')}${toolTier(g, 'pick')}${toolTier(g, 'sword')}`;
  const key = `${tgt.area}:${Math.floor(tgt.x + 0.5)}:${Math.floor(tgt.y + 0.5)}${ways}`;
  if (gd.coolT > 0) gd.coolT--;
  // a goal that moves (an enemy) is worked out again at most four times a second; a new area or goal at once
  // package 69: a goal that jumps (from a step's mark to the enemy it spawned, from one enemy to another) is new too
  if (key !== gd.key) {
    const [, ox, oy] = gd.key.split(':');
    const jump = Math.abs(Number(ox) - Math.floor(tgt.x + 0.5)) + Math.abs(Number(oy) - Math.floor(tgt.y + 0.5)) > 3;
    const fresh = jump || !gd.key.startsWith(`${tgt.area}:`) || !gd.key.endsWith(ways);
    if (fresh || gd.coolT <= 0) {
      gd.key = key;
      gd.coolT = 15;
      if (!fresh && sameGround(g, gd, tgt)) gd.moved = { area: tgt.area, x: tgt.x, y: tgt.y };
      else workOut(g, gd, tgt);
      gd.door = tgt.area === s.area ? null : doorTowards(g, s.area, tgt.area);
      gd.house = !!gd.door && !g.c.areas[s.area]?.indoor && !!g.c.areas[gd.door.to]?.indoor;
      if (fresh) gd.doorNear = false;
      // no way without breaking a cracked rock (chapter 7's diamond ledge): then that is the way
      if (stepsAt(g, gd, s.x, s.y) < 0) workOut(g, gd, tgt, true);
      gd.aimT = 0;
    }
  }
  if (gd.house && gd.door) {
    const dx = Math.abs(gd.door.x + 0.5 - s.x);
    const dy = Math.abs(gd.door.y + 0.5 - s.y);
    gd.doorNear = gd.doorNear ? dx <= DOOR_OUT_X && dy <= DOOR_OUT_Y : dx <= DOOR_IN_X && dy <= DOOR_IN_Y;
  } else gd.doorNear = false;
  if (--gd.aimT <= 0) {
    gd.aimT = 8;
    gd.none = stepsAt(g, gd, s.x, s.y) < 0;
    gd.why = '';
    if (gd.none) {
      // a closed barrier on the straight way there says what is missing ("Build the bridge first" and the like)
      const end = routeEnd(g, tgt);
      if (end) {
        const hx = Math.floor(s.x);
        const hy = Math.floor(s.y);
        const n = Math.max(Math.abs(end.x - hx), Math.abs(end.y - hy));
        for (let i = 1; i <= n && !gd.why; i++) {
          const b = barrierAt(
            g,
            s.area,
            Math.round(hx + ((end.x - hx) * i) / n),
            Math.round(hy + ((end.y - hy) * i) / n),
          );
          if (b) gd.why = b.hint;
        }
      }
    }
  }
}

/** Can she stand on this spot and reach the goal from it? (for tests) */
export function onTheWay(g: Game, x: number, y: number): boolean {
  return free(g, g.s.area, x, y, HALF) && distAt(g, guideOf(g), x, y) >= 0;
}

// Two saves can have the same area and revision but different bridges,
// gates or placed blocks. Share a flood fill only within its own grid.
const reachable = new WeakMap<Uint8Array, { revision: number; tiles: Uint8Array }>();

/** Can she walk to (or right beside) this spot from where she stands? (a fight's star never sits on a mob over water) */
export function canReach(g: Game, x: number, y: number): boolean {
  const s = g.s;
  const a = g.c.areas[s.area];
  if (!a) return false;
  const hx = Math.floor(s.x);
  const hy = Math.floor(s.y);
  const ground = g.rt.solid[s.area]!;
  let cached = reachable.get(ground);
  if (cached?.revision !== waysRev(g) || !cached.tiles[hy * a.w + hx]) {
    cached = { revision: waysRev(g), tiles: flood(ground, a.w, a.h, hx, hy) };
    reachable.set(ground, cached);
  }
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx >= 0 && ny >= 0 && nx < a.w && ny < a.h && cached.tiles[ny * a.w + nx]) return true;
    }
  return false;
}
