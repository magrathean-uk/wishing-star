// Package 89 (G, 28 Nov 2026): a friend who comes to stay tags along. The morning card ("has come to stay", or a
// friend who came to see her with a present) puts them in the room beside her; for the rest of that day they follow
// her round the island as her pet does, come through doors with her, wait outside the smallest rooms and stay out of
// the picture in a scene or a mini-game. At dusk they wave, say goodbye and go home. The stay is saved (`s.stay`), so
// a save made during it loads with the guest beside her. Pure and deterministic: no pathfinding every step (a way
// round is asked for only when stuck, at most every STUCK_EVERY steps).
import { DUSK_AT } from './cond.ts';
import { findPath, free } from './grid.ts';
import { DIRV } from './hero.ts';
import type { Game, Npc, Place } from './types.ts';

/** A room this small (tiles, width times height) has no space for a guest: they wait outside the door. */
export const SMALL_ROOM = 72;
/** The guest keeps about this far behind her, and starts to walk when she is further. */
export const KEEP = 1.3;
/** Further than this they hurry; further than LOST for LOST_SECS they are there beside her in a puff. */
export const HURRY = 2.6;
export const LOST = 9;
export const LOST_SECS = 2;
/** Seconds of waving goodbye at dusk before they go home. */
export const BYE_SECS = 1.6;
/** Steps between two tries at a way round when stuck. */
const STUCK_EVERY = 20;

/** The friend staying with her today, or '' (no stay, a stale one, or the guest is the hero she is playing). */
export function stayWho(g: Game): string {
  const st = g.s.stay;
  if (!st || st.day !== g.s.day) return '';
  const c = g.c.chars[st.who];
  if (!c || st.who === g.s.hero || !canStay(g, st.who)) return '';
  return st.who;
}

/** Who can tag along: a friend drawn walking (not one drawn only standing, a mob or an animal). */
export function canStay(g: Game, who: string): boolean {
  const c = g.c.chars[who];
  return !!c && c.role !== 'fixed' && c.role !== 'hostile' && c.role !== 'animal' && c.role !== 'boss';
}

/** Can the guest be in this area with her? (not the smallest rooms) */
export function guestFits(g: Game, area: string): boolean {
  const a = g.c.areas[area];
  if (!a) return false;
  return !a.indoor || a.w * a.h > SMALL_ROOM;
}

/** A friend has come to stay (from the morning card): they are with her from now until dusk. */
export function startStay(g: Game, who: string): void {
  if (!canStay(g, who)) return;
  g.s.stay = { who, day: g.s.day };
  g.rt.dirty = true;
}

/** The stay is over: they go home (back to their own spots), with a puff where they stood. */
export function endStay(g: Game): void {
  const who = g.s.stay?.who ?? '';
  g.s.stay = null;
  const n = who ? g.rt.npcs.find((m) => m.id === who && m.guest) : undefined;
  if (n) {
    g.ev.push({ t: 'fx', id: 'puff', x: n.x, y: n.y });
    g.ev.push({ t: 'sfx', id: 'pop', x: n.x, y: n.y });
  }
  g.rt.dirty = true;
}

/** Where the guest is now, for the quest star and the hints: with her (or null when nobody is staying). */
export function guestPlace(g: Game, id: string): Place | null {
  if (!id || stayWho(g) !== id) return null;
  if (guestFits(g, g.s.area)) return { area: g.s.area, x: Math.floor(g.s.x), y: Math.floor(g.s.y) };
  // waiting outside this small room's door
  const d = g.c.areas[g.s.area]?.doors[0];
  return d ? { area: d.to, x: d.tx, y: d.ty } : null;
}

/** A free spot beside her for the guest, preferring a side and keeping the doorway clear. */
export function besideHer(g: Game, area: string): { x: number; y: number } {
  const s = g.s;
  const [fx, fy] = DIRV[s.dir];
  let fallback: { x: number; y: number } | null = null;
  for (const r of [1, 1.6])
    for (const [ox, oy] of [
      [-fy, fx],
      [fy, -fx],
      [-fx, -fy],
      [fx, fy],
    ] as const) {
      const x = s.x + ox * r;
      const y = s.y + oy * r;
      if (!free(g, area, x, y, 0.3)) continue;
      const at = { x, y };
      fallback ??= at;
      const door = g.c.areas[area]!.doors.some((d) => d.x === Math.floor(x) && d.y === Math.floor(y));
      if (!door) return at;
    }
  return fallback ?? { x: s.x, y: s.y };
}

/** The guest's runtime person, made beside her (refreshNpcs keeps the one already here). */
export function guestNpc(g: Game, who: string, old: Npc | undefined, k: () => number): Npc {
  const s = g.s;
  if (old?.guest && old.area === s.area) return old;
  const at = besideHer(g, s.area);
  return {
    k: k(),
    id: who,
    kind: 'npc',
    area: s.area,
    x: at.x,
    y: at.y,
    px: at.x,
    py: at.y,
    dir: s.dir,
    clip: 'idle',
    ct: 0,
    hx: at.x,
    hy: at.y,
    roam: 0,
    path: null,
    pi: 0,
    wait: 0,
    mark: 0,
    talkT: 0,
    guest: true,
    pass: true,
  };
}

/** Called each step of play from stepIsland: the stay ends at dusk (a guest beside her waves first) or on a new day. */
export function stepStay(g: Game): void {
  const st = g.s.stay;
  if (!st) return;
  const over = st.day !== g.s.day || g.s.time >= DUSK_AT || !g.c.chars[st.who];
  if (!over) return;
  const n = g.rt.npcs.find((m) => m.id === st.who && m.guest);
  // beside her: the goodbye wave runs in stepGuest and ends the stay when it is done
  if (n && st.day === g.s.day && g.rt.mode === 'play') {
    if (n.bye === undefined) {
      n.bye = BYE_SECS;
      n.clip = 'wave';
      n.ct = 0;
      n.path = null;
      g.ev.push({ t: 'fx', id: 'word', x: n.x, y: n.y - 2.2, item: 'say:bye' });
      g.ev.push({ t: 'fx', id: 'heart', x: n.x, y: n.y - 1.4 });
    }
    return;
  }
  if (!n || st.day !== g.s.day) endStay(g);
}

/**
 * One step of the guest beside her (from stepNpcs). While she talks to them they face her;
 * otherwise they follow a little behind, find a way round when stuck, and are there beside her in a puff when lost.
 */
export function stepGuest(g: Game, n: Npc): void {
  const s = g.s;
  const rt = g.rt;
  // never in her way: she walks through her guest (a follower that blocks a lane would trap her)
  n.pass = true;
  if (n.bye !== undefined) {
    n.bye -= 1 / 60;
    face(n, s.x - n.x, s.y - n.y);
    setClip(n, 'wave');
    if (n.bye <= 0) endStay(g);
    return;
  }
  const dx = s.x - n.x;
  const dy = s.y - n.y;
  const dist = Math.hypot(dx, dy);
  if (rt.talk?.npc === n.k) {
    face(n, dx, dy);
    const speaking = rt.talk.who === n.id && rt.talk.shown < rt.talk.text.length;
    setClip(n, speaking ? 'talk' : 'idle');
    n.path = null;
    return;
  }
  // a wave or a cheer that is playing out
  if (n.talkT > 0) {
    n.talkT -= 1 / 60;
    if (n.talkT <= 0) setClip(n, 'idle');
    return;
  }
  // she is busy (a talk with someone else, a scene, building, fishing): they wait where they are, turned to her
  if (rt.mode !== 'play') {
    if (dist > 0.5) face(n, dx, dy);
    setClip(n, 'idle');
    return;
  }
  // lost: after a moment out of sight they are beside her again
  if (dist > LOST) {
    n.lost = (n.lost ?? 0) + 1 / 60;
    if (n.lost >= LOST_SECS) {
      n.lost = 0;
      const at = besideHer(g, s.area);
      n.x = n.px = at.x;
      n.y = n.py = at.y;
      n.path = null;
      g.ev.push({ t: 'fx', id: 'puff', x: at.x, y: at.y });
      return;
    }
  } else n.lost = 0;
  if (dist <= KEEP) {
    n.path = null;
    n.stuck = 0;
    if (dist > 0.3) face(n, dx, dy);
    setClip(n, 'idle');
    return;
  }
  // quicker than her when behind, so a straight walk never loses them
  const sp = (dist > HURRY ? 5.2 : 3.8) / 60;
  let gx = dx;
  let gy = dy;
  if (n.path) {
    const tx = n.path[n.pi];
    const ty = n.path[n.pi + 1];
    if (tx === undefined || ty === undefined || dist < 1.8) n.path = null;
    else {
      gx = tx + 0.5 - n.x;
      gy = ty + 0.5 - n.y;
      if (Math.hypot(gx, gy) < 0.2) {
        n.pi += 2;
        gx = dx;
        gy = dy;
      }
    }
  }
  const gl = Math.hypot(gx, gy) || 0.001;
  const mx = (gx / gl) * Math.min(sp, gl);
  const my = (gy / gl) * Math.min(sp, gl);
  const ox = n.x;
  const oy = n.y;
  if (free(g, n.area, n.x + mx, n.y, 0.25)) n.x += mx;
  if (free(g, n.area, n.x, n.y + my, 0.25)) n.y += my;
  face(n, n.x - ox || gx, n.y - oy || gy);
  setClip(n, 'walk');
  const moved = Math.hypot(n.x - ox, n.y - oy);
  n.stuck = moved < sp * 0.4 ? (n.stuck ?? 0) + 1 : 0;
  // stuck on a corner: the shortest way round, asked for once and not again for a while
  if ((n.stuck ?? 0) >= STUCK_EVERY && !n.path) {
    n.stuck = 0;
    const a = g.c.areas[n.area]!;
    const way = findPath(
      rt.solid[n.area]!,
      a.w,
      a.h,
      Math.floor(n.x),
      Math.floor(n.y),
      Math.floor(s.x),
      Math.floor(s.y),
      1,
      400,
    );
    if (way?.length) {
      n.path = way;
      n.pi = 0;
    }
  }
}

function setClip(n: Npc, clip: Npc['clip']): void {
  if (n.clip !== clip) {
    n.clip = clip;
    n.ct = 0;
  }
}
function face(n: Npc, dx: number, dy: number): void {
  if (!dx && !dy) return;
  n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
}
