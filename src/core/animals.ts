// Farm animals and pets. They are never harmed. Hold their favourite food and they follow; a fenced pen keeps them.
import { give, plotRect, take, toolTier } from './bag.ts';
import { count, hash2, rand } from './cond.ts';
import { findPath, free, solidAt } from './grid.ts';
import { DIRV, nudge, placedAt } from './hero.ts';
import { damage, shyEnder, WAY_EVERY } from './mobs.ts';
import { leadRemaining, place, questEvent, sticker } from './quests.ts';
import type { Actor, AnimalState, Game } from './types.ts';

interface Beast extends Actor {
  kind: 'animal';
  state: AnimalState;
  /** A quest pen, an empty string for a full group, or ordinary food following. */
  destination?: string;
  wait: number;
  tx: number;
  ty: number;
  hint: string;
  /** while led and stuck on something: the way round it, as x, y pairs, and which pair it is heading for */
  path?: number[] | null;
  pi?: number;
  stuck?: number;
  /** the tick it last looked for that way and found none */
  wayT?: number;
  /** seconds she has been out of its sight while it follows (package 57a: then it catches up) */
  lost?: number;
  /** heading for its pen by itself (package 57a) */
  home?: boolean;
  /** Space to leave for the animal just ahead in a narrow passage. */
  queue?: boolean;
}

// Package 57a (G, D62: "the chicken wont follow me ... make it easier, auto follow").
/** She comes this near with the food in her bag and an animal a step asks for starts to follow her. */
export const FOLLOW_START = 5;
/** Further than this from her for CATCH_UP seconds, a follower appears beside her. */
export const LOST_R = 9;
export const CATCH_UP = 2.5;
/** She is this near its pen: it walks in by itself. */
export const PEN_NEAR = 5.5;

export function heldFood(g: Game): string | null {
  const sl = g.s.bag[g.s.hot];
  return sl ? sl.id : null;
}

/** Runtime actors for the animals in this area. */
export function refreshBeasts(g: Game): void {
  const out: Beast[] = [];
  for (const a of g.s.animals) {
    if (a.area !== g.s.area) continue;
    // (one that came through a door with her, package 74, starts afresh where it now is)
    // A restored animal can reuse an earlier key. A newly adopted pet can
    // also move home within this area. Both need their saved location.
    const old = (g.rt.beasts as Beast[]).find((b) => b.state === a && b.area === a.area && b.x === a.x && b.y === a.y);
    if (old) {
      out.push(old);
      continue;
    }
    // Separate an old pile of followers before their first rendered frame.
    // Wild animals and animals already home keep their saved positions.
    if (
      (a.led || a.pet) &&
      Math.abs(a.x - g.s.x) < 4 &&
      Math.abs(a.y - g.s.y) < 4 &&
      out.some((b) => closeTo(a.x, a.y, b.x, b.y, 0.75))
    ) {
      const spot = besideHero(g, a);
      if (spot) {
        a.x = spot.x;
        a.y = spot.y;
      }
    }
    out.push({
      state: a,
      k: a.k,
      id: a.kind,
      kind: 'animal',
      area: a.area,
      x: a.x,
      y: a.y,
      px: a.x,
      py: a.y,
      dir: 'down',
      clip: 'idle',
      ct: hash2(a.k, 3, 9) * 2,
      wait: hash2(a.k, 5, 9) * 3,
      tx: a.x,
      ty: a.y,
      hint: '',
    });
  }
  g.rt.beasts = out;
}

function blocked(g: Game, area: string, x: number, y: number, led: boolean): boolean {
  if (!free(g, area, x, y, 0.25)) return true;
  if (led) return false;
  const p = placedAt(g, area, Math.floor(x), Math.floor(y), 'object');
  return !!p && g.c.items[p.item]?.place?.use === 'gate';
}

/** Animals can jostle in a pen without edging back out through its gate.
 * On an older save an animal may already be outside. Let it walk back in. */
function canMove(g: Game, b: Beast, x: number, y: number): boolean {
  const st = b.state;
  if (blocked(g, b.area, x, y, !!st.led || !!st.pet)) return false;
  const pen = st.pen && !st.pet && g.c.areas[b.area]!.places[st.pen];
  if (!pen) return true;
  const cx = pen.x + 0.5,
    cy = pen.y + 0.5,
    r = pen.r ?? 1.5;
  return Math.abs(x - cx) <= Math.max(r, Math.abs(b.x - cx)) && Math.abs(y - cy) <= Math.max(r, Math.abs(b.y - cy));
}

/**
 * An animal whose body overlaps something solid (a fence went up beside it, or it brushed a corner) could
 * never move again, because every step from there is also "blocked". It walks to the middle of the nearest
 * clear tile first. Returns true while it is doing that.
 */
function unstick(g: Game, b: Beast): boolean {
  if (free(g, b.area, b.x, b.y, 0.25)) return false;
  const tx = Math.floor(b.x);
  const ty = Math.floor(b.y);
  let bx = 0;
  let by = 0;
  let bd = 1e9;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const cx = tx + dx + 0.5;
      const cy = ty + dy + 0.5;
      if (!free(g, b.area, cx, cy, 0.25)) continue;
      const d = Math.hypot(cx - b.x, cy - b.y);
      if (d < bd) {
        bd = d;
        bx = cx;
        by = cy;
      }
    }
  if (bd > 1e8) return false;
  const sp = 3 / 60;
  if (bd <= sp) {
    b.x = bx;
    b.y = by;
  } else {
    b.x += ((bx - b.x) / bd) * sp;
    b.y += ((by - b.y) / bd) * sp;
  }
  return true;
}

export function stepAnimals(g: Game): void {
  const s = g.s;
  const food = heldFood(g);
  const beasts = g.rt.beasts as Beast[];
  if (!beasts.length) return;
  chooseHerd(g, beasts);
  for (const b of beasts) {
    const st = b.state;
    const def = g.c.animals[st.kind]!;
    b.px = b.x;
    b.py = b.y;
    b.ct += 1 / 60;
    // package 74 (I10): her own pet doing a trick stands where it is; indoors it lies down on the rug
    if (st.pet && petStep(g, b)) {
      continue;
    }
    if (!st.pen && unstick(g, b)) {
      continue;
    }
    const dx = s.x - b.x;
    const dy = s.y - b.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    if (st.pet && st.kind === 'wolf') {
      if (dist > 14) {
        const spot = besideHero(g, st);
        if (spot) {
          b.x = b.px = spot.x;
          b.y = b.py = spot.y;
        }
      } else if (dist > 1.6) {
        const sp = 4.3 / 60;
        const mx = (dx / dist) * sp;
        const my = (dy / dist) * sp;
        if (!blocked(g, b.area, b.x + mx, b.y, true)) b.x += mx;
        if (!blocked(g, b.area, b.x, b.y + my, true)) b.y += my;
        b.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
        setClip(b, 'walk');
      } else setClip(b, 'idle');
      // He helps in a fight: a nip at any mob that comes close, about once every 2 seconds.
      b.wait -= 1 / 60;
      if (b.wait <= 0) {
        b.wait = 2;
        for (const m of g.rt.mobs) {
          // He leaves creepers alone: a nip stops the fuse, and she sometimes needs that pop to open a cracked rock.
          if (
            m.gone ||
            m.calm ||
            shyEnder(g, m) ||
            g.c.mobs[m.id]?.role !== 'hostile' ||
            g.c.mobs[m.id]?.ai === 'creeper'
          )
            continue;
          if (Math.hypot(m.x - b.x, m.y - b.y) < 2.2) {
            damage(g, m, 1, m.x - b.x, m.y - b.y);
            setClip(b, 'hop');
            break;
          }
        }
      }
      continue;
    }
    const pen = b.destination;
    const wants = !st.pen && !st.pet && (pen === undefined ? food === def.food && dist < 6.5 : !!pen);
    if (wants && !st.led) {
      st.led = true;
      g.rt.leading = st.k;
      g.ev.push({ t: 'sfx', id: def.sfx, x: b.x, y: b.y });
      g.ev.push({ t: 'fx', id: 'heart', x: b.x, y: b.y - 0.8 });
    } else if (!wants && st.led) {
      st.led = false;
      b.home = false;
      b.path = null;
      if (g.rt.leading === st.k) g.rt.leading = 0;
    }
    if (st.led) {
      leadStep(g, b, dist, pen ?? '');
      const inPen = penAt(g, b.area, b.x, b.y);
      if (inPen && (!pen || inPen === pen)) {
        const pen = inPen;
        b.home = false;
        b.path = null;
        st.pen = pen;
        st.led = false;
        const centre = g.c.areas[b.area]!.places[pen];
        st.hx = b.tx = centre ? centre.x + 0.5 : b.x;
        st.hy = b.ty = centre ? centre.y + 0.5 : b.y;
        b.wait = 2;
        if (g.rt.leading === st.k) g.rt.leading = 0;
        g.ev.push({ t: 'fx', id: 'confetti', x: b.x, y: b.y });
        g.ev.push({ t: 'sfx', id: def.sfx, x: b.x, y: b.y });
        g.ev.push({ t: 'toast', kind: 'info', text: 'animal_home' });
        g.ev.push({ t: 'act', kind: 'lead', id: st.kind });
        sticker(g, 'animal_' + st.kind);
        questEvent(g, 'lead', st.kind, 1, pen);
      }
    } else {
      b.wait -= 1 / 60;
      const yard = st.pen && g.c.areas[b.area]!.places[st.pen];
      if (yard && Math.max(Math.abs(b.x - yard.x - 0.5), Math.abs(b.y - yard.y - 0.5)) > (yard.r ?? 1.5)) {
        b.tx = yard.x + 0.5;
        b.ty = yard.y + 0.5;
        b.wait = 2;
      } else if (b.wait <= 0) {
        b.wait = 2 + rand(g) * 5;
        const r = yard ? Math.min(yard.r ?? 1.5, 1.6) : st.pen ? 1.6 : 3;
        b.tx = (yard ? yard.x + 0.5 : st.hx) + (rand(g) * 2 - 1) * r;
        b.ty = (yard ? yard.y + 0.5 : st.hy) + (rand(g) * 2 - 1) * r;
        if (rand(g) < 0.25) setClip(b, 'hop');
      }
      const mx = b.tx - b.x;
      const my = b.ty - b.y;
      const d = Math.hypot(mx, my);
      if (d > 0.15) {
        const sp = 1.1 / 60;
        const sx = (mx / d) * sp;
        const sy = (my / d) * sp;
        if (canMove(g, b, b.x + sx, b.y + sy)) {
          b.x += sx;
          b.y += sy;
          b.dir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? 'left' : 'right') : my < 0 ? 'up' : 'down';
          if (b.clip !== 'hop') setClip(b, 'walk');
        } else {
          b.tx = b.x;
          b.ty = b.y;
        }
      } else if (b.clip !== 'hop' || b.ct > 0.6) setClip(b, 'idle');
    }
  }
  separateAnimals(g, beasts);
}

/** Prefer animals already following. Then invite only the nearest ones the
 * quest still needs. The player can keep their usual item in hand. */
function chooseHerd(g: Game, beasts: Beast[]): void {
  const { s } = g;
  for (const b of beasts) b.destination = undefined;
  for (const id in s.quests) {
    const q = s.quests[id]!;
    const def = g.c.quests[id];
    const st = q.done ? undefined : def?.steps[q.step];
    if (!def || st?.t !== 'lead') continue;
    const food = g.c.animals[st.animal]?.food;
    if (!food || !count(g, food)) continue;
    for (const b of beasts) if (b.id === st.animal) b.destination = '';
    let left = leadRemaining(g, def, q.step, st);
    while (left-- > 0) {
      let closest: Beast | undefined;
      let score = Infinity;
      for (const b of beasts) {
        if (b.id !== st.animal || b.state.pet || b.state.pen || b.destination) continue;
        const d = (b.x - s.x) ** 2 + (b.y - s.y) ** 2;
        if (!b.state.led && d >= FOLLOW_START ** 2) continue;
        const rank = b.state.led ? -1 / (1 + d) : d;
        if (rank < score) {
          score = rank;
          closest = b;
        }
      }
      if (!closest) break;
      closest.destination = st.pen;
    }
  }
}

const spacing = 1.24;
function closeTo(x: number, y: number, u: number, v: number, r = spacing): boolean {
  const dx = x - u,
    dy = y - v;
  return Math.abs(dx) < r && Math.abs(dy) < r && dx * dx + dy * dy < r * r;
}

function giveWay(g: Game, b: Beast, dx: number, dy: number): void {
  if (canMove(g, b, b.x + dx, b.y + dy)) {
    b.x += dx;
    b.y += dy;
    return;
  }
  // Side by side in a one-tile gap. Step back along the passage instead
  // of pushing both animals against the walls on every frame.
  if (!b.state.led || b.home || !b.queue) return;
  const ax = Math.abs(dx) < Math.abs(dy) ? Math.sign(b.x - g.s.x) * 0.044 : 0;
  const ay = ax ? 0 : Math.sign(b.y - g.s.y) * 0.044;
  if (canMove(g, b, b.x + ax, b.y + ay)) {
    b.x += ax;
    b.y += ay;
  }
}

function easeApart(g: Game, b: Beast, other: { x: number; y: number }, r: number, paired?: Beast): void {
  if (!closeTo(b.x, b.y, other.x, other.y, r)) return;
  const dx = b.x - other.x,
    dy = b.y - other.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const push = Math.min(0.044, (r - d) * (paired ? 0.5 : 1));
  const mx = d > 0.001 ? (dx * push) / d : push * (b.k % 2 ? -1 : 1),
    my = d > 0.001 ? (dy * push) / d : 0;
  // Give the animal taking a route around a corner or into a pen
  // priority. A second follower could otherwise undo its entire step.
  if (paired && b.state.led && paired.state.led && !paired.home && !b.home) {
    const behind =
      !!b.destination !== !!paired.destination
        ? !b.destination
        : Math.hypot(b.x - g.s.x, b.y - g.s.y) > Math.hypot(paired.x - g.s.x, paired.y - g.s.y);
    (behind ? b : paired).queue = true;
  }
  const yieldBy = b.home || b.path || (b.destination && paired && !paired.destination) ? 0.2 : 1;
  giveWay(g, b, mx * yieldBy, my * yieldBy);
  if (paired) {
    const amount = paired.home || paired.path || (paired.destination && !b.destination) ? 0.2 : 1;
    giveWay(g, paired, -mx * amount, -my * amount);
  }
}

/** Only the animals yield. The player and their guest can always pass. */
function separateAnimals(g: Game, beasts: Beast[]): void {
  for (const b of beasts) b.queue = false;
  const guest = g.rt.npcs.find((n) => n.guest && !n.hidden && n.area === g.s.area);
  for (let i = 0; i < beasts.length; i++) {
    const b = beasts[i]!;
    if (Math.abs(b.x - g.s.x) > 14 || Math.abs(b.y - g.s.y) > 14) continue;
    for (let j = i + 1; j < beasts.length; j++) {
      const other = beasts[j]!;
      easeApart(g, b, other, spacing, other);
    }
    if (guest) easeApart(g, b, guest, spacing);
    // A pet may need to cross the doorway before it can reach its bed.
    if (b.state.led || (b.state.pet && !g.c.areas[b.area]?.indoor)) easeApart(g, b, g.s, 0.98);
  }
  for (const b of beasts) {
    b.state.x = b.x;
    b.state.y = b.y;
  }
}
/**
 * One step of an animal she leads: it keeps up with her (a little quicker than she walks when it falls behind),
 * finds its way round fences, trees and water, appears beside her when it has been out of sight a moment, and
 * walks into its pen by itself once she brings it near (package 57a).
 */
function leadStep(g: Game, b: Beast, dist: number, pen: string): void {
  const s = g.s;
  const a = g.c.areas[b.area]!;
  // near the pen (her and it): it goes in by itself, through the gap or the gate
  const home = pen ? place(g, pen) : null;
  const goHome =
    !!home &&
    home.area === b.area &&
    Math.hypot(home.x + 0.5 - s.x, home.y + 0.5 - s.y) < PEN_NEAR &&
    Math.hypot(home.x + 0.5 - b.x, home.y + 0.5 - b.y) < PEN_NEAR + 3;
  if (goHome !== !!b.home) {
    b.home = goHome;
    b.path = null;
    b.wayT = undefined;
    b.stuck = goHome ? 9 : 0;
  }
  // left behind: after a moment out of sight it is there beside her
  if (dist > LOST_R) {
    b.lost = (b.lost ?? 0) + 1 / 60;
    if (b.lost > CATCH_UP) {
      b.lost = 0;
      const spot = besideHero(g, b.state);
      if (spot) {
        const { x, y } = spot;
        b.x = b.px = x;
        b.y = b.py = y;
        b.path = null;
        g.ev.push({ t: 'fx', id: 'puff', x, y });
        g.ev.push({ t: 'sfx', id: g.c.animals[b.id]?.sfx ?? 'pop', x, y });
        return;
      }
    }
  } else b.lost = 0;
  let tx = s.x;
  let ty = s.y;
  if (b.home && home) {
    tx = home.x + 0.5;
    ty = home.y + 0.5;
  }
  const far = Math.hypot(tx - b.x, ty - b.y);
  if (!b.home && far <= (b.queue ? 2.55 : 1.35)) {
    b.path = null;
    setClip(b, 'idle');
    return;
  }
  // quicker than her when it has fallen behind, so it never loses her on a straight walk
  const sp = (dist > 2.6 ? 5.2 : 3.9) / 60;
  let gx = tx - b.x;
  let gy = ty - b.y;
  // Plan the approach to a known gate immediately. For ordinary following
  // only search when a fence or wall has actually blocked the animal.
  if (b.stuck && b.stuck > 8 && !b.path && (b.wayT === undefined || g.rt.tick - b.wayT >= WAY_EVERY)) {
    b.stuck = 0;
    const way = findPath(
      g.rt.solid[b.area]!,
      a.w,
      a.h,
      Math.floor(b.x),
      Math.floor(b.y),
      Math.floor(tx),
      Math.floor(ty),
      b.home ? 0 : 1,
      6000,
    );
    b.path = way && way.length >= 2 && way.length < 200 ? way : null;
    b.wayT = b.path ? undefined : g.rt.tick;
    b.pi = 0;
  }
  if (b.path) {
    // The path is a flat list of x, y pairs (see findPath in grid.ts).
    const i = (b.pi ?? 0) * 2;
    if (i + 1 >= b.path.length) b.path = null;
    else {
      gx = b.path[i]! + 0.5 - b.x;
      gy = b.path[i + 1]! + 0.5 - b.y;
      if (Math.hypot(gx, gy) < 0.2) {
        b.pi = (b.pi ?? 0) + 1;
        gx = tx - b.x;
        gy = ty - b.y;
      }
    }
  }
  const gl = Math.hypot(gx, gy) || 0.001;
  const mx = (gx / gl) * Math.min(sp, gl);
  const my = (gy / gl) * Math.min(sp, gl);
  const ox = b.x;
  const oy = b.y;
  if (!blocked(g, b.area, b.x + mx, b.y, true)) b.x += mx;
  if (!blocked(g, b.area, b.x, b.y + my, true)) b.y += my;
  // A sheep pressed against a fence by a second follower can rock back
  // and forth without ever standing still. Count blocked steps as well.
  const blockedStep = (mx !== 0 && b.x === ox) || (my !== 0 && b.y === oy);
  b.stuck = blockedStep || Math.hypot(b.x - ox, b.y - oy) < sp * 0.5 ? (b.stuck ?? 0) + 1 : 0;
  if (b.stuck > 40) {
    // still stuck on its way: start the way again from where it is
    b.path = null;
    b.stuck = 9;
  }
  b.dir = Math.abs(gx) > Math.abs(gy) ? (gx < 0 ? 'left' : 'right') : gy < 0 ? 'up' : 'down';
  setClip(b, 'walk');
}

function setClip(b: Beast, clip: Beast['clip']): void {
  if (b.clip !== clip) {
    b.clip = clip;
    b.ct = 0;
  }
}

/** Which pen is this spot in? Named pens on the map, or any fenced-off part of the home plot. */
export function penAt(g: Game, area: string, x: number, y: number): string | null {
  const a = g.c.areas[area]!;
  for (const name in a.places) {
    if (!name.startsWith('pen_')) continue;
    const p = a.places[name]!;
    const r = p.r ?? 1.5;
    if (Math.abs(x - (p.x + 0.5)) <= r && Math.abs(y - (p.y + 0.5)) <= r) {
      const need = g.c.strings['penflag:' + name];
      if (need && !g.s.flags[need]) continue;
      return name;
    }
  }
  if (area !== 'island') return null;
  const plot = plotRect(g);
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (sx < plot.x || sy < plot.y || sx >= plot.x + plot.w || sy >= plot.y + plot.h) return null;
  // Flood out from the animal: if the space is closed in by fences and gates within 80 tiles, it is a pen.
  const seen = new Set<number>();
  const stack = [sy * 1000 + sx];
  seen.add(stack[0]!);
  while (stack.length) {
    const k = stack.pop()!;
    const cx = k % 1000;
    const cy = (k - cx) / 1000;
    if (cx < plot.x || cy < plot.y || cx >= plot.x + plot.w || cy >= plot.y + plot.h) return null;
    if (seen.size > 80) return null;
    for (let d = 0; d < 4; d++) {
      const nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0);
      const ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      const nk = ny * 1000 + nx;
      if (seen.has(nk)) continue;
      if (solidAt(g, area, nx, ny)) continue;
      const p = placedAt(g, area, nx, ny, 'object');
      if (p && g.c.items[p.item]?.place?.use === 'gate') continue;
      seen.add(nk);
      stack.push(nk);
    }
  }
  return 'pen_home';
}

export const ANIMAL_REACH = 1.75;
/** After Space on an animal it stands still this long, so it cannot wander out of reach mid-pat. */
export const ANIMAL_HOLD = 1.5;

export function animalNear(g: Game): Beast | null {
  const s = g.s;
  const [fx, fy] = DIRV[s.dir];
  // Of the animals in reach, one with a gift ready comes first (in a full pen she must not pat the wrong cow
  // for ever); otherwise the nearest.
  let best: Beast | null = null;
  let bestReady = false;
  let bestD = 1e9;
  for (const b of g.rt.beasts as Beast[]) {
    const dx = b.x - s.x;
    const dy = b.y - s.y;
    const d2 = dx * dx + dy * dy;
    // An animal wanders, so its reach is wider than a person's (npcs.ts, 1.55 tiles): 1.75 tiles in front of her
    // (within 60 degrees) and any facing within 1 tile (package 51). The wolf at her heels keeps the old short
    // reach in front only, or he would take Space from everything she does.
    const st = b.state;
    // one that follows her (package 57a) needs no key, so it never takes Space from what she is doing
    if (!st || st.led) continue;
    const ahead = dx * fx + dy * fy;
    if (st.pet && st.kind === 'wolf') {
      if (d2 > 1.7 || ahead < 0.5 * Math.sqrt(d2)) continue;
    } else {
      if (d2 > ANIMAL_REACH * ANIMAL_REACH) continue;
      if (d2 > 1 && ahead < 0.5 * Math.sqrt(d2)) continue;
    }
    const def = g.c.animals[st.kind]!;
    const ready = !!(st.ready && def.gives);
    b.hint = ready ? 'collect' : 'pat';
    if (best && bestReady && !ready) continue;
    if (!best || (ready && !bestReady) || d2 < bestD) {
      best = b;
      bestReady = ready;
      bestD = d2;
    }
  }
  return best;
}

// ---------------------------------------------------------------- her pet indoors, and its tricks (package 74, I10)
// Her pet comes through a door with her (the wolf from anywhere, the cat when it is near her), lies down on a rug or
// a mat in the room (else beside the door, off the way in) and comes out with her. Space on her own pet, when it has
// nothing to give, does a trick in turn: sit, spin, a little jump, with its word and a heart. Animals are never solid
// to her, so a pet can never block a door or a path.

/** A pet this near her when she goes through a door comes too (the wolf always does). */
export const PET_COME = 8;
/** How long a trick lasts, in seconds; the tricks in turn (1 sit, 2 spin, 3 jump). */
export const TRICK_SECS = 1.2;
export const TRICKS = 3;
const SPIN: readonly Beast['dir'][] = ['down', 'right', 'up', 'left'];

function besideHero(g: Game, a: AnimalState): { x: number; y: number } | undefined {
  const { s } = g;
  const [fx, fy] = DIRV[s.dir];
  for (const r of [1.08, 1.55, 2.1]) {
    for (const [back, across] of [
      [1, 0],
      [0, 1],
      [0, -1],
      [-1, 0],
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      const x = s.x - r * (fx * back + fy * across),
        y = s.y - r * (fy * back - fx * across);
      if (!free(g, a.area, x, y, 0.25)) continue;
      if (s.animals.some((o) => o.k !== a.k && o.area === a.area && closeTo(x, y, o.x, o.y))) continue;
      if (g.rt.npcs.some((n) => n.guest && !n.hidden && n.area === a.area && closeTo(x, y, n.x, n.y))) continue;
      return { x, y };
    }
  }
}

/** Her pets come through a door with her: into a room when near her, and out of a room always. */
export function petsFollow(g: Game, from: string, to: string, ox: number, oy: number): void {
  const s = g.s;
  const fromIn = !!g.c.areas[from]?.indoor;
  const toIn = !!g.c.areas[to]?.indoor;
  for (const a of s.animals) {
    if (!a.pet || a.area !== from) continue;
    if (a.kind !== 'wolf' && !fromIn && !(toIn && Math.hypot(a.x - ox, a.y - oy) < PET_COME)) continue;
    a.area = to;
    const spot = besideHero(g, a) ?? s;
    a.x = spot.x;
    a.y = spot.y;
  }
}

/** Where a pet lies down in a room: the middle of a rug or a mat (on the map or put down by her), else the free floor nearest the middle. */
export function petRest(g: Game, area: string): { x: number; y: number } | null {
  const a = g.c.areas[area]!;
  for (const o of a.objects)
    if (/(^|_)(rug|mat|playmat)(_|$)/.test(o.type)) {
      const t = g.c.objects[o.type];
      return { x: o.x + (t?.w ?? 1) / 2, y: o.y + (t?.h ?? 1) / 2 };
    }
  for (const p of g.s.placed) {
    if (p.area !== area || !/(^|_)(rug|mat)(_|$)/.test(p.item)) continue;
    const d = g.c.items[p.item]?.place;
    return { x: p.x + (d?.w ?? 1) / 2, y: p.y + (d?.h ?? 1) / 2 };
  }
  // package 78: no rug or mat: the free floor tile nearest the middle of the room's floor, never the tile in front of
  // a door (or beside one) and never under a thing
  const door = a.doors[0];
  if (!door) return null;
  const covered = new Set<number>();
  const cover = (x: number, y: number, w: number, h: number) => {
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) covered.add(ty * a.w + tx);
  };
  for (const o of a.objects) {
    const t = g.c.objects[o.type];
    cover(o.x, o.y, t?.w ?? 1, t?.h ?? 1);
  }
  for (const p of g.s.placed) {
    if (p.area !== area) continue;
    const d = g.c.items[p.item]?.place;
    cover(p.x, p.y, d?.w ?? 1, d?.h ?? 1);
  }
  const open = (x: number, y: number) =>
    !solidAt(g, area, x, y) && !covered.has(y * a.w + x) && free(g, area, x + 0.5, y + 0.5, 0.3);
  // the middle of the floor: the middle of the box round every tile one can stand on
  let x0 = a.w;
  let y0 = a.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++)
      if (!solidAt(g, area, x, y)) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return null;
  const mx = (x0 + x1 + 1) / 2;
  const my = (y0 + y1 + 1) / 2;
  let best: { x: number; y: number } | null = null;
  let bd = 1e9;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (!open(x, y) || a.doors.some((dr) => Math.abs(dr.x - x) <= 1 && Math.abs(dr.y - y) <= 1)) continue;
      const d = Math.hypot(x + 0.5 - mx, y + 0.5 - my);
      if (d < bd - 1e-9) {
        bd = d;
        best = { x: x + 0.5, y: y + 0.5 };
      }
    }
  return best;
}

/** Her pet's own step: a trick, or indoors the walk to its rest. True when it did its step here. */
function petStep(g: Game, b: Beast): boolean {
  if (b.trick) {
    b.trickT = (b.trickT ?? 0) + 1 / 60;
    if (b.trick === 2) b.dir = SPIN[Math.floor(b.trickT / 0.15) % 4]!;
    if (b.trickT >= TRICK_SECS) {
      b.trick = 0;
      b.trickT = 0;
      b.dir = 'down';
      setClip(b, 'idle');
    }
    return true;
  }
  if (!g.c.areas[b.area]?.indoor) {
    b.rest = false;
    return false;
  }
  if (b.rest) {
    setClip(b, 'idle');
    // a little sleep now and then
    if (Math.floor(b.ct * 60) % 360 === 0) g.ev.push({ t: 'fx', id: 'zzz', x: b.x, y: b.y - 0.6 });
    return true;
  }
  const to = petRest(g, b.area);
  if (!to) {
    b.rest = true;
    return true;
  }
  if (b.path === undefined) {
    const a = g.c.areas[b.area]!;
    const way = findPath(
      g.rt.solid[b.area]!,
      a.w,
      a.h,
      Math.floor(b.x),
      Math.floor(b.y),
      Math.floor(to.x),
      Math.floor(to.y),
      0,
      2000,
    );
    b.path = way ?? null;
    b.pi = 0;
  }
  // along the way, then to the spot itself; a pet is never solid, so a straight last step is fine
  let gx = to.x;
  let gy = to.y;
  const i = (b.pi ?? 0) * 2;
  if (b.path && i + 1 < b.path.length) {
    gx = b.path[i]! + 0.5;
    gy = b.path[i + 1]! + 0.5;
  }
  const dx = gx - b.x;
  const dy = gy - b.y;
  const d = Math.hypot(dx, dy);
  const sp = 2.6 / 60;
  if (d <= sp) {
    b.x = gx;
    b.y = gy;
    if (b.path && i + 1 < b.path.length) b.pi = (b.pi ?? 0) + 1;
    else {
      b.rest = true;
      b.dir = 'down';
      setClip(b, 'idle');
    }
  } else {
    b.x += (dx / d) * sp;
    b.y += (dy / d) * sp;
    b.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    setClip(b, 'walk');
  }
  return true;
}

/** Space on her own pet with nothing to give: the next trick in turn, its word and a heart. */
function petTrick(g: Game, b: Beast | undefined, kind: string, x: number, y: number): void {
  const n = g.rt.tricks ?? 0;
  g.rt.tricks = n + 1;
  if (b) {
    b.trick = (n % TRICKS) + 1;
    b.trickT = 0;
    setClip(b, b.trick === 1 ? 'look' : b.trick === 3 ? 'hop' : 'idle');
  }
  g.ev.push({ t: 'fx', id: 'heart', x, y: y - 0.8 });
  const word = animalWord(g, kind);
  if (word) g.ev.push({ t: 'fx', id: 'word', x, y: y - 1.1, item: word });
}

/**
 * Package 71 (D78): the word an animal says when stroked: the strings line 'say:<kind>', or '' when it has none.
 * Package 74 (D79, idea I1): every animal kind has one (tests/joys.test.ts checks it).
 */
export function animalWord(g: Game, kind: string): string {
  return g.c.strings[`say:${kind}`] ? `say:${kind}` : '';
}

export function animalAct(g: Game, k: number): void {
  const st = g.s.animals.find((a) => a.k === k);
  if (!st) return;
  const b = (g.rt.beasts as Beast[]).find((x) => x.k === k);
  if (b) {
    b.tx = b.x;
    b.ty = b.y;
    b.wait = Math.max(b.wait, ANIMAL_HOLD);
  }
  const def = g.c.animals[st.kind]!;
  if (st.ready && def.gives) {
    if (def.gives.needs && count(g, def.gives.needs) === 0 && toolTier(g, 'bucket') === 0) {
      nudge(g, 'need_bucket');
      return;
    }
    st.ready = false;
    give(g, def.gives.item, 1);
    g.ev.push({ t: 'fx', id: 'pop', x: st.x, y: st.y, item: def.gives.item, n: 1 });
    g.ev.push({ t: 'act', kind: 'collect', id: def.gives.item });
  } else if (st.pet) {
    // package 74 (I10): her own pet does a trick
    petTrick(g, b, st.kind, st.x, st.y);
    g.ev.push({ t: 'act', kind: 'pat', id: st.kind });
  } else {
    g.ev.push({ t: 'fx', id: 'heart', x: st.x, y: st.y - 0.8 });
    g.ev.push({ t: 'act', kind: 'pat', id: st.kind });
    // package 71 (D78): a stroked animal says its word, which pops up over it for a moment
    const word = animalWord(g, st.kind);
    if (word) g.ev.push({ t: 'fx', id: 'word', x: st.x, y: st.y - 1.1, item: word });
  }
  g.ev.push({ t: 'sfx', id: def.sfx, x: st.x, y: st.y });
}

/** Morning: every animal in a pen has something for her. */
export function animalsMorning(g: Game): void {
  for (const a of g.s.animals) if (a.pen && g.c.animals[a.kind]?.gives) a.ready = true;
}

/** The nearest wild animal of a kind becomes her pet. A wolf follows her everywhere; a cat goes to live at the cottage. */
export function adoptPet(g: Game, kind: string): void {
  const s = g.s;
  if (s.pets.some((p) => p.kind === kind)) return;
  let best: AnimalState | null = null;
  let bestD = 1e9;
  for (const a of s.animals) {
    if (a.kind !== kind || a.pet) continue;
    const d = a.area === s.area ? Math.hypot(a.x - s.x, a.y - s.y) : 1e6;
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  if (!best) {
    best = { k: s.nextK++, kind, area: s.area, x: s.x + 1, y: s.y, hx: s.x + 1, hy: s.y };
    s.animals.push(best);
  }
  best.pet = true;
  best.pen = 'pet';
  s.pets.push({ kind, name: g.c.animals[kind]?.name ?? kind });
  if (kind === 'cat') {
    const home = place(g, 'mailbox');
    if (home) {
      best.area = home.area;
      best.x = best.hx = home.x + 2.5;
      best.y = best.hy = home.y + 0.5;
    }
  }
  sticker(g, 'animal_' + kind);
  g.ev.push({ t: 'fx', id: 'heart', x: best.x, y: best.y - 0.8, n: 4 });
  g.ev.push({ t: 'toast', kind: 'info', text: kind === 'wolf' ? 'pet_wolf' : 'pet_cat' });
  g.rt.dirty = true;
}

export function addAnimal(g: Game, kind: string, at: string): AnimalState | null {
  const p = place(g, at);
  if (!p) return null;
  const a: AnimalState = {
    k: g.s.nextK++,
    kind,
    area: p.area,
    x: p.x + 0.5,
    y: p.y + 0.5,
    hx: p.x + 0.5,
    hy: p.y + 0.5,
  };
  g.s.animals.push(a);
  return a;
}
/** More animals of a kind join the herd nearest a pen (the herd places are named herd_<kind>_<n>). */
export function restock(g: Game, kind: string, pen: string, n: number): void {
  const to = place(g, pen);
  if (!to) return;
  let best = '';
  let bd = Infinity;
  const a = g.c.areas[to.area]!;
  for (const name in a.places) {
    if (!name.startsWith('herd_' + kind + '_')) continue;
    const p = a.places[name]!;
    const d = Math.hypot(p.x - to.x, p.y - to.y);
    if (d < bd) {
      bd = d;
      best = name;
    }
  }
  if (!best) return;
  for (let i = 0; i < n; i++) {
    const b = addAnimal(g, kind, best);
    if (b) b.x += (i % 3) - 1;
  }
  g.rt.dirty = true;
}
export { take };
