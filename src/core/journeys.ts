// Crossing a door is a short-lived part of walking. Only the story decides where
// to find someone after loading a save or returning to an area later.
import { test } from './cond.ts';
import { findPath, solidAt } from './grid.ts';
import type { Dir, Door, Game, Npc } from './types.ts';

export function face(n: { dir: Dir }, dx: number, dy: number): void {
  n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
}

export function setClip(n: Npc, clip: Npc['clip']): void {
  if (n.clip !== clip) {
    n.clip = clip;
    n.ct = 0;
  }
}

/** One fixed step along a flat tile path. The final step lands exactly at its centre. */
export function walkPath(n: Npc, speed: number): void {
  const path = n.path!;
  const tx = path[n.pi]! + 0.5;
  const ty = path[n.pi + 1]! + 0.5;
  const dx = tx - n.x;
  const dy = ty - n.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= speed / 60) {
    n.x = tx;
    n.y = ty;
    n.pi += 2;
    if (n.pi >= path.length) {
      n.path = null;
      setClip(n, 'idle');
    }
  } else {
    n.x += (dx / dist) * (speed / 60);
    n.y += (dy / dist) * (speed / 60);
    face(n, dx, dy);
    setClip(n, 'walk');
  }
}

function route(g: Game, x: number, y: number, tx: number, ty: number): number[] | null {
  const a = g.c.areas[g.s.area]!;
  const grid = g.rt.solid[a.id]!;
  const sx = Math.floor(x),
    sy = Math.floor(y);
  // Route around the player where possible. Never mark a shared collision tile,
  // and always allow a one-tile doorway even if she is standing in it.
  const px = Math.floor(g.s.x),
    py = Math.floor(g.s.y);
  const find = (solid: Uint8Array) => findPath(solid, a.w, a.h, sx, sy, tx, ty, 0, 4096);
  if ((px !== sx || py !== sy) && (px !== tx || py !== ty)) {
    const avoid = grid.slice();
    avoid[py * a.w + px] = 1;
    const around = find(avoid);
    if (around) return around;
  }
  return find(grid);
}

const nearby = (g: Game, x: number, y: number) => (x - g.s.x) ** 2 + (y - g.s.y) ** 2 < 26 * 26;

function secondsToDoor(g: Game, n: Npc): number {
  const path = n.path;
  if (!path) return 0;
  let x = n.x,
    y = n.y,
    length = 0;
  for (let i = n.pi; i < path.length; i += 2) {
    const nx = path[i]! + 0.5,
      ny = path[i + 1]! + 0.5;
    length += Math.hypot(nx - x, ny - y);
    x = nx;
    y = ny;
  }
  return Math.max(0, n.wait) + length / (g.c.chars[n.id]?.speed ?? 2.15);
}

function leave(g: Game, n: Npc, door?: Door, path: number[] | null = null): void {
  const queue = (g.rt.departures ??= []);
  n.path = path;
  n.pi = 0;
  n.mark = 0;
  n.pastime = undefined;
  n.relocating = false;
  // Leave a gap at the door even when the second walker has the shorter route.
  n.wait = door ? 0.32 : 1.12;
  for (const other of queue) {
    if (!door || other.door !== door || other.crossed) continue;
    const gap = secondsToDoor(g, n) - secondsToDoor(g, other.person);
    if (Math.abs(gap) < 0.8) n.wait += 0.8 - gap;
  }
  setClip(n, door ? 'idle' : 'wave');
  queue.push({ person: n, door, crossed: 0 });
}

/** The old speaker is no longer selectable but stays in view right up to the exit. */
export function headOut(g: Game, n: Npc, to?: string): void {
  if (n.hidden || !nearby(g, n.x, n.y)) return;
  // The postmistress sits in a fixed armchair behind her desk. Close the
  // counter with a wave, rather than walking the furniture into the post office.
  if (n.id === 'aunty') {
    leave(g, n);
    return;
  }
  const a = g.c.areas[n.area]!;
  const distance = (d: Door) => (d.x + 0.5 - n.x) ** 2 + (d.y + 0.5 - n.y) ** 2;
  const doors = a.doors
    .filter((d) => test(g, d.if))
    .sort((u, v) => Number(v.to === to) - Number(u.to === to) || distance(u) - distance(v));
  for (const door of doors.slice(0, 4)) {
    const path = route(g, n.x, n.y, door.x, door.y);
    if (!path?.length) continue;
    leave(g, n, door, path);
    return;
  }
  // A player-built fence can close the last path. Use the game's goodbye
  // effect only when the person really has no way out.
  leave(g, n);
}

/** A change within this area is real movement: she can walk up and speak to them on the way. */
export function walkToSpot(g: Game, n: Npc, x: number, y: number): boolean {
  if (n.id === 'aunty' || (!nearby(g, x, y) && !nearby(g, n.hx, n.hy))) return false;
  const path = route(g, x, y, Math.floor(n.hx), Math.floor(n.hy));
  if (!path?.length) return false;
  n.x = n.px = x;
  n.y = n.py = y;
  n.relocating = true;
  n.path = path;
  n.pi = 0;
  n.wait = 0.36;
  return true;
}

/** Re-plan once if she walks across the route. A narrow passage is still usable
 * if she stays on the doorstep. Ordinary walks never need these extra checks. */
function checkRoute(g: Game, n: Npc, tx: number, ty: number): void {
  if (n.path) {
    const x = n.path[n.pi]!,
      y = n.path[n.pi + 1]!;
    if (!solidAt(g, n.area, x, y)) {
      const d = (n.x - g.s.x) ** 2 + (n.y - g.s.y) ** 2;
      if (d > 2.2 ** 2) n.yielded = false;
      if (n.yielded || d > 1.55 ** 2 || (x + 0.5 - g.s.x) ** 2 + (y + 0.5 - g.s.y) ** 2 >= Math.min(0.85 ** 2, d))
        return;
      n.yielded = true;
      n.wait = 0.45;
      face(n, g.s.x - n.x, g.s.y - n.y);
      setClip(n, 'idle');
    }
  }
  n.path = route(g, n.x, n.y, tx, ty);
  n.pi = 0;
  if (!n.path?.length) n.path = null;
}

export function stepRelocation(g: Game, n: Npc): void {
  if (g.rt.mode !== 'play') {
    setClip(n, 'idle');
    return;
  }
  if (n.wait > 0) {
    n.wait = Math.max(0, n.wait - 1 / 60);
    setClip(n, 'idle');
    return;
  }
  if (n.hidden) n.hidden = false;
  // Talking, a hug, stepping aside or building a fence may invalidate the route.
  checkRoute(g, n, Math.floor(n.hx), Math.floor(n.hy));
  if (n.wait > 0) return;
  if (n.path) walkPath(n, g.c.chars[n.id]?.speed ?? 2.1);
  if (!n.path) {
    n.relocating = false;
    n.wait = 2;
    setClip(n, 'idle');
  }
}

/** Carry a just-crossed doorway through the area change when she follows someone outside. */
export function meetTravellers(g: Game, next: Npc[]): void {
  const queue = g.rt.departures;
  if (!queue?.length) return;
  for (let i = queue.length - 1; i >= 0; i--) {
    const { person, door, crossed } = queue[i]!;
    const sameArea = person.area === g.s.area;
    const n = next.find((o) => o.id === person.id);
    if (sameArea && !n && person.id !== g.s.hero) continue;
    if (n && !n.guest) {
      if (sameArea && !crossed) walkToSpot(g, n, person.x, person.y);
      else if (door && door.to === g.s.area && Math.hypot(g.s.x - door.tx - 0.5, g.s.y - door.ty - 0.5) < 3) {
        const inside = g.c.areas[g.s.area]!.doors.find(
          (d) => d.to === person.area && Math.abs(d.x - door.tx) <= 1 && Math.abs(d.y - door.ty) <= 1,
        );
        if (walkToSpot(g, n, (inside?.x ?? door.tx) + 0.5, (inside?.y ?? door.ty) + 0.5)) {
          // Walk out behind her if she left first, or already be a few paces
          // ahead if she waited in the cottage for them to go.
          // Cap a long wait, preserving the gap between parents sharing a door.
          const ahead = queue.slice(0, i).filter((t) => t.door === door && !t.crossed).length;
          n.wait = crossed ? 0 : Math.min(1.2 + ahead * 0.78, secondsToDoor(g, person));
          n.hidden = !crossed;
          for (let t = 0; t < crossed && n.relocating; t++) stepRelocation(g, n);
          n.px = n.x;
          n.py = n.y;
        }
      }
    }
    queue.splice(i, 1);
  }
}

export function stepDepartures(g: Game): void {
  const queue = g.rt.departures;
  if (!queue?.length) return;
  for (let i = queue.length - 1; i >= 0; i--) {
    const trip = queue[i]!;
    const n = trip.person;
    n.px = n.x;
    n.py = n.y;
    if (trip.crossed) {
      if (++trip.crossed > 120) queue.splice(i, 1);
      continue;
    }
    if (g.rt.mode !== 'play' || g.rt.talk || g.rt.sayLater) continue;
    n.ct += 1 / 60;
    if (n.wait > 0) {
      n.wait -= 1 / 60;
      continue;
    }
    if (!trip.door) {
      g.ev.push({ t: 'fx', id: 'puff', x: n.x, y: n.y });
      trip.crossed = 1;
      continue;
    }
    checkRoute(g, n, trip.door.x, trip.door.y);
    if (n.wait > 0) continue;
    if (!n.path) {
      trip.door = undefined;
      setClip(n, 'wave');
      n.wait = 1;
      continue;
    }
    if (n.path?.length) walkPath(n, g.c.chars[n.id]?.speed ?? 2.15);
    if (!n.path?.length) trip.crossed = 1;
  }
}
