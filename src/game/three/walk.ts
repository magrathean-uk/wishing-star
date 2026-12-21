// A mouse request becomes ordinary input, one fixed tick at a time. No
// teleporting, no direct command to an NPC, no way through a locked door.
import { besideSite, cartRepair, openSite } from '../../core/sites.ts';
import { doorInto, findPath, free } from '../../core/grid.ts';
import { findTarget, type Target } from '../../core/hero.ts';
import { ASIDE_AFTER } from '../../core/people.ts';
import type { Actor, Game, Input, Pt } from '../../core/types.ts';

type Aim =
  | { kind: 'walk' }
  | { kind: 'object'; id: string }
  | { kind: 'site'; id: string }
  | { kind: 'actor'; actor: Actor }
  | { kind: 'fish' };
export type Destination = Pt & Aim;

export function clickAt(g: Game, pos: Pt): Destination | null {
  const { s, c, rt } = g,
    a = c.areas[s.area]!;
  const x = Math.floor(pos.x),
    y = Math.floor(pos.y);
  if (x < 0 || y < 0 || x >= a.w || y >= a.h) return null;
  const at = { x: x + 0.5, y: y + 0.5 };
  // At the mill and lookout the future door is the building marker.
  // It becomes an entrance only after the project is complete.
  for (const site of a.sites) {
    if (!openSite(g, site)) continue;
    const b = site.rect;
    if ((x === site.at.x && y === site.at.y) || (x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h))
      return { kind: 'site', id: site.id, x: site.at.x + 0.5, y: site.at.y + 0.5 };
  }
  if (a.doors.some((d) => d.x === x && d.y === y)) {
    // The outer part of a doorstep is ordinary walkable ground.
    if (a.id === 'island' && pos.y - y > 0.65) return { ...pos, kind: 'walk' };
    return { ...at, kind: 'walk' };
  }
  const i = y * a.w + x;
  const o = a.objects[rt.objAt[s.area]?.[i] ?? -1];
  if (o) {
    const repair = cartRepair(g, o);
    if (repair) return { kind: 'site', id: repair.id, x: repair.at.x + 0.5, y: repair.at.y + 0.5 };
    const type = c.objects[o.type]!;
    if (type.interact || type.node) return { ...at, kind: 'object', id: o.id };
    if (type.solid && (type.w ?? 1) >= 3) {
      // A house roof can be picked from any side. Use its own doorway.
      const door = a.doors.find((d) => d.x >= o.x && d.x < o.x + (type.w ?? 1) && d.y === o.y + (type.h ?? 1));
      if (door) return { kind: 'walk', x: door.x + 0.5, y: door.y + 0.5 };
    }
  }
  if ('wWqu'.includes(a.terrain[y][x]) && g.s.pouch.fishing_rod) return { ...at, kind: 'fish' };
  return free(g, s.area, pos.x, pos.y) ? { ...pos, kind: 'walk' } : { ...at, kind: 'walk' };
}

function matches(dest: Destination, found: Target): boolean {
  switch (dest.kind) {
    case 'actor':
      return dest.actor.kind === 'mob'
        ? found.kind === 'swing'
        : (found.kind === 'npc' || found.kind === 'animal') && found.k === dest.actor.k;
    case 'site':
      return (found.kind === 'site' || found.kind === 'project') && found.site?.id === dest.id;
    case 'object':
      return found.obj?.id === dest.id;
    case 'fish':
      return found.kind === 'water' || found.kind === 'feed';
    default:
      return false;
  }
}

// Remove grid corners only where the same footprint the world uses fits
// along the *whole* shortcut, including the bridge at both ends.
function clear(g: Game, x: number, y: number, b: Pt): boolean {
  const dx = b.x - x,
    dy = b.y - y;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 10));
  for (let i = 1; i <= n; i++) if (!free(g, g.s.area, x + (dx * i) / n, y + (dy * i) / n)) return false;
  return true;
}

export function pathTo(g: Game, dest: Destination): Pt[] | null {
  const { s, rt, c } = g,
    a = c.areas[s.area]!;
  // A raft or bridge can span water. The marker may be on the other
  // bank, even when the nearest edge is already within reach.
  if (dest.kind === 'site') {
    if (matches(dest, findTarget(g))) return [];
    const site = a.sites.find((b) => b.id === dest.id);
    if (site) {
      const r = site.rect;
      let distance = Math.hypot(s.x - dest.x, s.y - dest.y);
      let bank: Pt | undefined;
      for (let x = r.x - 0.5; x <= r.x + r.w + 0.5; x++)
        for (let y = r.y - 0.5; y <= r.y + r.h + 0.5; y++) {
          const d = Math.hypot(s.x - x, s.y - y);
          if (d >= distance || !besideSite(g, site, { x, y }) || !free(g, s.area, x, y)) continue;
          distance = d;
          bank = { x, y };
        }
      if (bank) {
        const path = pathTo(g, { kind: 'walk', ...bank });
        if (path) return path;
      }
    }
  }
  const tx = Math.floor(dest.x),
    ty = Math.floor(dest.y),
    sx = Math.floor(s.x),
    sy = Math.floor(s.y);
  const solid = rt.solid[s.area];
  if (!solid || tx < 0 || ty < 0 || tx >= a.w || ty >= a.h) return null;
  // A tap on the door is a request to enter, even if she is standing
  // beside it. Approach the sill from the front before the last step.
  const door =
    dest.kind === 'walk' && dest.x === tx + 0.5 && dest.y === ty + 0.5 && a.doors.find((d) => d.x === tx && d.y === ty);
  const into = door && doorInto(g, a.id, door);
  if (into) {
    const front = { x: tx + 0.5 - into[0], y: ty + 0.5 - into[1] };
    const sill = { x: tx + 0.5 + into[0] * 0.1, y: ty + 0.5 + into[1] * 0.1 };
    if (free(g, a.id, front.x, front.y) && !a.doors.some((d) => d.x === tx - into[0] && d.y === ty - into[1])) {
      const path = pathTo(g, { kind: 'walk', ...front });
      if (path) return [...path, sill];
    }
  }
  const near = dest.kind === 'actor' || dest.kind === 'fish' || (dest.kind !== 'walk' && solid[ty * a.w + tx]) ? 1 : 0;
  if (!near && solid[ty * a.w + tx]) return null;
  const path = findPath(solid, a.w, a.h, sx, sy, tx, ty, near, 1600);
  // Do not send a child on a tour of the island for a click on the far
  // bank of a river. A long detour can start with another click.
  if (!path || path.length > Math.max(24, 6 * Math.hypot(dest.x - s.x, dest.y - s.y))) return null;
  const points: Pt[] = [{ x: sx + 0.5, y: sy + 0.5 }];
  for (let i = 0; i < path.length; i += 2) points.push({ x: path[i] + 0.5, y: path[i + 1] + 0.5 });
  if (!near && free(g, s.area, dest.x, dest.y)) points.push({ x: dest.x, y: dest.y });
  let x = s.x,
    y = s.y;
  const simple: Pt[] = [];
  for (let i = 0; i < points.length; ) {
    let next = points.length - 1;
    for (; next > i; next--) if (clear(g, x, y, points[next])) break;
    const point = points[next];
    simple.push(point);
    x = point.x;
    y = point.y;
    i = next + 1;
  }
  return simple;
}

// A neighbour needs half a second of walking towards them before they
// start to move. Allow a few more steps to clear the lane. Direct input
// still cancels the route on the very next tick.
const blockedTicks = Math.ceil(60 * ASIDE_AFTER) + 14;

export class Walk {
  points: Pt[] = [];
  aim: Destination | null = null;
  marker: Pt | null = null;
  refused = false;
  age = 0;
  private area = '';
  private rev = 0;
  private stuck = 0;
  private distance = Infinity;
  private turned = false;
  private until = 0;
  private at = 0;

  clear(): void {
    this.aim = null;
    this.points = [];
    this.marker = null;
  }
  request(g: Game, dest: Destination): boolean {
    this.clear();
    this.until = g.rt.tick + 540;
    this.age = 0;
    this.area = g.s.area;
    this.aim = dest;
    return this.plan(g);
  }
  private plan(g: Game): boolean {
    const dest = this.aim!;
    const path = pathTo(g, dest);
    this.rev = g.rt.worldRev;
    this.refused = !path;
    this.marker = path?.at(-1) ?? { x: dest.x, y: dest.y };
    this.points = path ?? [];
    this.stuck = 0;
    this.distance = Infinity;
    this.turned = false;
    this.at = 0;
    if (!path) {
      this.aim = null;
      this.age = 0;
    }
    return !!path;
  }
  remaining(): readonly Pt[] {
    return this.aim ? this.points.slice(this.at) : [];
  }
  step(g: Game, input: Input): void {
    const { s, rt } = g;
    if (!this.marker) return;
    this.age += 1 / 60;
    if (
      rt.mode !== 'play' ||
      rt.paused ||
      rt.cut ||
      rt.talk ||
      rt.train ||
      rt.fun ||
      rt.act ||
      rt.hurtT > 0 ||
      s.area !== this.area ||
      input.mx ||
      input.my ||
      input.act ||
      input.back ||
      input.fire ||
      input.use ||
      input.emote ||
      input.cmd ||
      rt.tick > this.until
    ) {
      this.clear();
      return;
    }
    const dest = this.aim;
    if (!dest) {
      if (this.age > 0.45) this.clear();
      return;
    }
    if (rt.swingT > 0) return;
    if (dest.kind === 'actor') {
      const a = dest.actor;
      if (a.area !== s.area || a.hidden || ('gone' in a && a.gone)) {
        this.clear();
        return;
      }
      if (Math.hypot(a.x - dest.x, a.y - dest.y) > 0.53) {
        dest.x = a.x;
        dest.y = a.y;
        if (!this.plan(g)) return;
      }
    }
    if (dest.kind !== 'walk' && matches(dest, findTarget(g))) {
      input.act = true;
      input.hold = true;
      this.clear();
      return;
    }
    if (this.rev !== rt.worldRev && !this.plan(g)) return;
    while (this.at < this.points.length) {
      const point = this.points[this.at];
      const dx = point.x - s.x,
        dy = point.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.082) {
        this.at++;
        this.distance = Infinity;
        this.stuck = 0;
        continue;
      }
      if (dist + 0.003 < this.distance) {
        this.distance = dist;
        this.stuck = 0;
      } else if (++this.stuck > blockedTicks) {
        this.clear();
        return;
      }
      // stepHero normalises a two-axis input by sqrt(2). Feed the desired
      // direction in that convention and let the ordinary walk set speed.
      if (Math.abs(dx) < 0.023) input.my = Math.sign(dy);
      else if (Math.abs(dy) < 0.023) input.mx = Math.sign(dx);
      else {
        input.mx = (Math.SQRT2 * dx) / dist;
        input.my = (Math.SQRT2 * dy) / dist;
      }
      return;
    }
    if (dest.kind !== 'walk' && !this.turned) {
      const dx = dest.x - s.x,
        dy = dest.y - s.y;
      if (Math.abs(dx) > Math.abs(dy)) input.mx = Math.sign(dx);
      else input.my = Math.sign(dy);
      this.turned = true;
      return;
    }
    this.aim = null;
    this.age = 0;
  }
}
