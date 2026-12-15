// Predict nearby transitions from the same collision and door rules that move the hero.
// The caller should sample while moving, not on every render frame.
import { test } from '../../core/cond.ts';
import { DOOR_SLACK, doorInto, regionAt } from '../../core/grid.ts';
import type { Dir, Door, Game } from '../../core/types.ts';

export type TransitionKind = 'door' | 'region' | 'travel' | 'rail' | 'direct';

export interface DestinationHint {
  kind: 'travel' | 'rail' | 'direct';
  area: string;
  /** Destination in world tiles, including the half-tile centre when appropriate. */
  x: number;
  y: number;
  dir?: Dir;
}

export interface AreaIntent {
  /** Stable for one destination, but distinct after changing source area or region. */
  key: string;
  kind: TransitionKind;
  fromArea: string;
  fromRegion: string;
  area: string;
  region: string;
  x: number;
  y: number;
  dir?: Dir;
  /** The entrance in the current area, in tiles, for door transitions. */
  door?: { x: number; y: number };
}

const RADIUS = 5;
const EPSILON = 1e-6;

function validPosition(g: Game, areaId: string, x: number, y: number): boolean {
  const area = g.c.areas[areaId];
  return !!area && Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < area.w && y < area.h;
}

function destination(
  g: Game,
  kind: TransitionKind,
  area: string,
  x: number,
  y: number,
  dir?: Dir,
  door?: Door,
): AreaIntent | null {
  if (!validPosition(g, area, x, y)) return null;
  const source = g.c.areas[g.s.area];
  if (!source || !validPosition(g, g.s.area, g.s.x, g.s.y)) return null;
  const fromRegion = regionAt(source, Math.floor(g.s.x), Math.floor(g.s.y));
  const region = regionAt(g.c.areas[area]!, Math.floor(x), Math.floor(y));
  const origin = door ? `${door.x},${door.y}` : '';
  const position = kind === 'region' ? '' : `${x},${y}`;
  const key = [kind, g.s.area, fromRegion, origin, area, region, position, dir ?? ''].join('|');
  return {
    key,
    kind,
    fromArea: g.s.area,
    fromRegion,
    area,
    region,
    x,
    y,
    dir,
    ...(door ? { door: { x: door.x, y: door.y } } : {}),
  };
}

/** Search only the small neighbourhood used by prefetch. Closed barriers are already in the current solid grid. */
function reachable(g: Game, tx: number, ty: number): boolean {
  const area = g.c.areas[g.s.area]!;
  const solid = g.rt.solid[g.s.area];
  if (!solid || tx < 0 || ty < 0 || tx >= area.w || ty >= area.h || solid[ty * area.w + tx]) return false;
  const sx = Math.floor(g.s.x);
  const sy = Math.floor(g.s.y);
  const seen = new Set<number>([sy * area.w + sx]);
  const queue: [number, number, number][] = [[sx, sy, 0]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y, steps] = queue[i]!;
    if (x === tx && y === ty) return true;
    if (steps >= RADIUS + 2) continue;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= area.w || ny >= area.h) continue;
      const index = ny * area.w + nx;
      if (solid[index] || seen.has(index)) continue;
      seen.add(index);
      queue.push([nx, ny, steps + 1]);
    }
  }
  return false;
}

/**
 * Predict a door or island-region crossing while moving. Explicit travel, rail or direct hints take precedence.
 * Pass actual movement direction, not facing while stationary. A null result cancels the previous intent.
 * An explicit hint must be resolved by its caller from a valid game action and is accepted only inside an area.
 */
export function areaPrefetch(g: Game, motion: { x: number; y: number }, hint?: DestinationHint): AreaIntent | null {
  if (hint) return destination(g, hint.kind, hint.area, hint.x, hint.y, hint.dir);
  const area = g.c.areas[g.s.area];
  if (!area || !validPosition(g, g.s.area, g.s.x, g.s.y)) return null;
  const length = Math.hypot(motion.x, motion.y);
  if (!Number.isFinite(length) || length < EPSILON || !g.rt.solid[g.s.area]) return null;
  const dx = motion.x / length;
  const dy = motion.y / length;

  let best: { door: Door; distance: number } | null = null;
  for (const door of area.doors) {
    if (door.if && !test(g, door.if)) continue;
    const x = door.x + 0.5 - g.s.x;
    const y = door.y + 0.5 - g.s.y;
    const distance = Math.hypot(x, y);
    if (distance > RADIUS || x * dx + y * dy <= EPSILON) continue;
    const into = doorInto(g, area.id, door);
    if (into && dx * into[0] + dy * into[1] <= EPSILON) continue;
    // A walled doorway is entered from the open side, as in moveBody. For an open threshold, use the tile itself.
    const ax = door.x - (into?.[0] ?? 0);
    const ay = door.y - (into?.[1] ?? 0);
    if (!reachable(g, ax, ay)) continue;
    const lateral = into ? Math.abs(into[0] ? y : x) : 0;
    if (lateral > DOOR_SLACK + RADIUS) continue;
    if (!destination(g, 'door', door.to, door.tx + 0.5, door.ty + 0.5, door.dir, door)) continue;
    if (!best || distance < best.distance) best = { door, distance };
  }
  if (best) {
    const door = best.door;
    return destination(g, 'door', door.to, door.tx + 0.5, door.ty + 0.5, door.dir, door);
  }

  // Regions share one physical area. Trace a short line along movement and stop at the first blocked tile.
  if (area.id !== 'island') return null;
  const current = regionAt(area, Math.floor(g.s.x), Math.floor(g.s.y));
  if (!current || current === ' ') return null;
  const solid = g.rt.solid[area.id]!;
  let previousX = Math.floor(g.s.x);
  let previousY = Math.floor(g.s.y);
  for (let distance = 0.5; distance <= RADIUS; distance += 0.5) {
    const x = g.s.x + dx * distance;
    const y = g.s.y + dy * distance;
    if (!validPosition(g, area.id, x, y)) break;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (solid[ty * area.w + tx]) break;
    if (tx !== previousX && ty !== previousY && (solid[previousY * area.w + tx] || solid[ty * area.w + previousX]))
      break;
    previousX = tx;
    previousY = ty;
    const next = regionAt(area, tx, ty);
    if (next && next !== ' ' && next !== current) return destination(g, 'region', area.id, tx + 0.5, ty + 0.5);
  }
  return null;
}
