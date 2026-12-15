// Package 89 (G, 28 Nov 2026): when characters do something together, they do it on screen. A hug is the two of them
// moving together and holding for a beat (a small friend, like Koala, is lifted into the bigger one's arms); a
// piggyback is one carrying the other on their back for a few steps; a high five is two hands up and a clap; a dance
// is both of them bopping and twirling side by side. Each act is a short run (`rt.act`) worked out from its start
// and its clock alone, so the view can ask for a pose between two ticks. Every clip used is a drawn clip with frames
// (idle, walk, cheer, wave, laugh, hop): nobody is a still picture moved by code. Walking off ends it early.
import type { FunPose } from './fun.ts';
import { free, nearestFree } from './grid.ts';
import type { ActKind, ActRun, Dir, Game, Input, Npc } from './types.ts';

/** The friend comes over in this long, and walking off ends an act only after this long. */
export const ACT_IN = 0.45;
export const ACT_LOCK = 0.6;
/** A friend this much smaller than the other is lifted into their arms for a hug, or carried (not carrying). */
export const SMALL = 0.82;
/** How far a piggyback goes at most, in tiles, and how fast. */
export const PIGGY_FAR = 3;
const PIGGY_SPEED = 2;
const HUG_SECS = 2.4;
/** Side by side, the hug's two middles are this far apart before they lean in (both stay in sight). */
const HUG_GAP = 0.8;
/** A high five and a dance stand a little further apart. */
const FIVE_GAP = 0.85;
const DANCE_GAP = 1;
/** Lifted into the other's arms: how far to the side and how high (a share of the bigger one's height). */
const HOLD_SIDE = 0.2;
const HOLD_LIFT = 0.17;
const FIVE_SECS = 1.7;
const DANCE_SECS = 3;

/** How tall a character is drawn, in tiles. */
function tallOf(g: Game, id: string): number {
  return g.c.chars[id]?.tall ?? 2;
}

/** The hero carries a much smaller friend. Otherwise, the friend carries the hero. */
export function piggyCarrier(g: Game, friend: string): 0 | 1 {
  return tallOf(g, friend) < tallOf(g, g.s.hero) * SMALL ? 0 : 1;
}

/** The act this friend does with her: their own (data), or a high five from a friend staying with her today. */
export function actOf(g: Game, id: string): ActKind | null {
  const c = g.c.chars[id];
  if (!c) return null;
  if (c.act) return c.act;
  return g.s.stay?.who === id && g.s.stay.day === g.s.day && c.role !== 'fixed' ? 'five' : null;
}

/** Once a game day, the first time she talks to a friend with an act (and no quest business), they do it. */
export function actDue(g: Game, id: string): ActKind | null {
  const kind = actOf(g, id);
  if (!kind || g.s.flags['act:' + id] === g.s.day) return null;
  return kind;
}

/** Start an act with a friend standing here (`k` is their runtime key). Returns false when it cannot be done. */
export function startAct(g: Game, kind: ActKind, k: number, onDone?: () => void): boolean {
  const s = g.s;
  const rt = g.rt;
  const n = rt.npcs.find((m) => m.k === k);
  if (!n || rt.fun || rt.act) return false;
  s.flags['act:' + n.id] = s.day;
  const ht = tallOf(g, s.hero);
  const nt = tallOf(g, n.id);
  // the friend comes to the side of her they are on (the open side when that one is blocked)
  let side: 1 | -1 = n.x >= s.x ? 1 : -1;
  const gap = kind === 'hug' ? HUG_GAP : kind === 'five' ? FIVE_GAP : kind === 'dance' ? DANCE_GAP : 0;
  if (gap && !free(g, s.area, s.x + side * gap, s.y, 0.2) && free(g, s.area, s.x - side * gap, s.y, 0.2))
    side = side > 0 ? -1 : 1;
  const run: ActRun = {
    onDone,
    kind,
    npc: k,
    id: n.id,
    t: 0,
    secs: kind === 'hug' ? HUG_SECS : kind === 'five' ? FIVE_SECS : DANCE_SECS,
    side,
    hx: s.x,
    hy: s.y,
    nx: n.x,
    ny: n.y,
    ht,
    nt,
    // a hug lifts the smaller one into the other's arms; a piggyback is given by the bigger one (the friend when even)
    small: nt < ht * SMALL ? 1 : ht < nt * SMALL ? 0 : -1,
    carry: 1,
    far: 0,
    walk: 0,
    lx: s.x,
    ly: s.y,
    quad: g.c.chars[n.id]?.body !== 'biped',
    beat: -1,
  };
  if (kind === 'piggy') {
    run.carry = piggyCarrier(g, n.id);
    // along the way with the most room, at most PIGGY_FAR tiles
    let best = 0;
    let dir: 1 | -1 = side;
    for (const d of [side, side > 0 ? -1 : 1] as const) {
      let far = 0;
      for (let x = 0.5; x <= PIGGY_FAR + 1e-6; x += 0.5) {
        if (!free(g, s.area, s.x + d * x, s.y, 0.3)) break;
        far = x;
      }
      if (far > best) {
        best = far;
        dir = d;
      }
    }
    run.side = dir;
    run.far = best;
    run.walk = Math.max(1.2, best / PIGGY_SPEED);
    run.secs = 0.85 + run.walk + 0.65;
    // the rider (her or the friend) gets down just behind the carrier at the end of the walk, on open ground
    const ex = s.x + dir * best;
    run.lx = ex - dir * 0.9;
    run.ly = s.y;
    if (!free(g, s.area, run.lx, run.ly, 0.28)) {
      run.lx = s.x;
      run.ly = s.y;
    }
  }
  rt.act = run;
  n.path = null;
  n.talkT = 0;
  g.ev.push({ t: 'sfx', id: kind === 'dance' ? 'chime' : kind === 'piggy' ? 'hop' : 'giggle' });
  g.ev.push({ t: 'act', kind: 'together', id: kind });
  s.counts['act:' + kind] = (s.counts['act:' + kind] ?? 0) + 1;
  return true;
}

/** Start an act with someone by their character id, when they are here (the prologue's hug from Mum). */
export function actWith(g: Game, kind: ActKind, id: string): boolean {
  const n = g.rt.npcs.find((m) => m.id === id);
  return !!n && startAct(g, kind, n.k);
}

const ease = (k: number): number => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};

/** Where she (who 0) or the friend (who 1) is at time t of the act, in tiles. */
const AT = { x: 0, y: 0 };
export function actAt(r: ActRun, who: 0 | 1, t = r.t): { x: number; y: number } {
  const inK = ease(t / ACT_IN);
  if (r.kind === 'piggy') {
    // the carrier comes to stand in front of the rider, then walks; the rider is on their back
    const walkK = ease((t - 0.85) / r.walk);
    const cx0 = r.carry ? r.nx : r.hx;
    const cy0 = r.carry ? r.ny : r.hy;
    const cx = cx0 + (r.hx - cx0) * inK + r.side * r.far * walkK;
    const cy = cy0 + (r.hy + 0.04 - cy0) * inK;
    const carrier = r.carry ? 1 : 0;
    if (who === carrier) {
      AT.x = cx;
      AT.y = cy;
      return AT;
    }
    // the rider: on the back (a little behind, drawn behind), then down beside at the end
    const offK = ease((t - (r.secs - 0.6)) / 0.45);
    const bx = cx - r.side * 0.16;
    const by = cy - 0.06;
    // the friend who rides first walks over to her
    const rx0 = r.carry ? r.hx : r.nx;
    const ry0 = r.carry ? r.hy : r.ny;
    const upK = ease((t - 0.2) / 0.5);
    const lx = r.lx;
    const ly = r.ly;
    AT.x = rx0 + (bx - rx0) * upK + (lx - bx) * offK;
    AT.y = ry0 + (by - ry0) * upK + (ly - by) * offK;
    return AT;
  }
  if (r.kind === 'hug' && r.small >= 0) {
    // lifted into the other's arms: the big one stands still, the small one is held just in front of them
    const bigIsHer = r.small === 1;
    const bx = bigIsHer ? r.hx : r.hx - r.side * HOLD_SIDE;
    const by = bigIsHer ? r.hy : r.hy - 0.07;
    if ((who === 0) === bigIsHer) {
      AT.x = bigIsHer ? r.hx : r.nx + (bx - r.nx) * inK;
      AT.y = bigIsHer ? r.hy : r.ny + (by - r.ny) * inK;
      return AT;
    }
    if (who === 0) {
      AT.x = r.hx;
      AT.y = r.hy;
      return AT;
    }
    const outK = ease((t - (r.secs - 0.45)) / 0.4);
    const hx = bx + r.side * HOLD_SIDE;
    const hy = by + 0.07;
    AT.x = r.nx + (hx - r.nx) * inK + (r.hx + r.side * 0.9 - hx) * outK;
    AT.y = r.ny + (hy - r.ny) * inK + (r.hy - hy) * outK;
    return AT;
  }
  if (who === 0) {
    AT.x = r.hx;
    AT.y = r.hy;
    return AT;
  }
  const gap = r.kind === 'hug' ? HUG_GAP : r.kind === 'five' ? FIVE_GAP : DANCE_GAP;
  // a hug ends with a step back
  const back = r.kind === 'hug' ? ease((t - (r.secs - 0.5)) / 0.35) * 0.35 : 0;
  const mx = r.hx + r.side * (gap + back);
  // in a hug the shorter one is a hair nearer the front, so their arms round the other show (not hidden behind)
  const my = r.hy + (r.kind === 'hug' ? (r.nt < r.ht ? 0.05 : -0.05) : 0);
  AT.x = r.nx + (mx - r.nx) * inK;
  AT.y = r.ny + (my - r.ny) * inK;
  return AT;
}

/** Which way each faces at time t. */
export function actDir(r: ActRun, who: 0 | 1, t = r.t): Dir {
  const toFriend: Dir = r.side > 0 ? 'right' : 'left';
  const toHer: Dir = r.side > 0 ? 'left' : 'right';
  if (r.kind === 'piggy') return r.side > 0 ? 'right' : 'left';
  if (r.kind === 'hug' && r.small >= 0) return t < ACT_IN && who === 1 ? toHer : 'down';
  if (r.kind === 'dance' && t > 1.3 && t < 1.9) {
    // a twirl in the middle
    const spin: Dir[] = ['down', 'right', 'up', 'left'];
    return spin[(Math.floor((t - 1.3) / 0.15) + who * 2) % 4]!;
  }
  if (r.kind === 'dance' && t >= ACT_IN) return 'down';
  return who ? toHer : toFriend;
}

/** How each looks at time t (the view's puppet takes lift, sway, tilt, clip and alpha as on a swing). */
const POSE0: FunPose = { lift: 0, sway: 0, ang: 0, clip: 'idle', alpha: 1 };
const POSE1: FunPose = { lift: 0, sway: 0, ang: 0, clip: 'idle', alpha: 1 };
export function actPose(r: ActRun, who: 0 | 1, at?: number): FunPose {
  const p = who ? POSE1 : POSE0;
  const t = at === undefined ? r.t : Math.max(0, Math.min(r.secs, at));
  p.lift = 0;
  p.sway = 0;
  p.ang = 0;
  p.alpha = 1;
  p.clip = 'idle';
  const left = r.secs - t;
  // the friend walks over first
  if (who === 1 && t < ACT_IN && r.kind !== 'piggy') {
    p.clip = 'walk';
    return p;
  }
  switch (r.kind) {
    case 'hug': {
      const hold = Math.max(0, Math.min(1, (t - ACT_IN) / 0.25, (left - 0.5) / 0.25));
      if (r.small >= 0) {
        const lifted = (who === 1) === (r.small === 1);
        const tall = r.small === 1 ? r.ht : r.nt;
        if (lifted) {
          p.lift = tall * HOLD_LIFT * hold;
          p.clip = 'laugh';
        } else p.clip = hold > 0.5 ? 'laugh' : 'idle';
        // a gentle rock from side to side, both together
        p.ang = 5 * Math.sin((t - ACT_IN) * 5) * hold;
        if (left < 0.5 && lifted) p.clip = 'cheer';
        break;
      }
      // side by side: they lean in and squeeze
      const lean = who ? -r.side : r.side;
      p.ang = 8 * lean * hold;
      p.sway = 0.07 * lean * hold;
      p.lift = 0.05 * hold * Math.abs(Math.sin((t - ACT_IN) * 6));
      p.clip = left < 0.5 ? 'cheer' : 'idle';
      break;
    }
    case 'piggy': {
      const carrier = r.carry ? 1 : 0;
      const walking = t > 0.85 && t < 0.85 + r.walk;
      if (who === carrier) {
        p.clip = walking || t < ACT_IN ? 'walk' : 'idle';
        break;
      }
      // up on the back with a hop, a little bob while carried, a hop down at the end
      const upK = ease((t - 0.35) / 0.4);
      const offK = ease((t - (r.secs - 0.6)) / 0.45);
      const ct = carrier ? r.nt : r.ht;
      const hop = 0.35 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.35) / 0.4)));
      const down = 0.3 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - (r.secs - 0.6)) / 0.45)));
      p.lift = ct * 0.3 * upK * (1 - offK) + hop * (1 - upK * 0.6) + down;
      if (walking) p.lift += 0.05 * Math.abs(Math.sin((t - 0.85) * 11));
      p.clip = t < 0.35 ? 'walk' : left < 0.2 ? 'idle' : 'cheer';
      break;
    }
    case 'five': {
      const clap = 0.75;
      if (t < clap) {
        p.clip = 'wave';
        // reaching in for the clap
        p.ang = 6 * (who ? -r.side : r.side) * ease((t - ACT_IN) / 0.3);
      } else {
        p.clip = 'cheer';
        p.lift = 0.18 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - clap) / 0.45)));
      }
      break;
    }
    case 'dance': {
      const ph = t - ACT_IN;
      if (r.quad && who === 1) {
        p.clip = 'hop';
        p.lift = 0.15 * Math.abs(Math.sin(ph * 6));
        break;
      }
      p.clip = Math.floor(ph / 0.4) % 2 ? 'wave' : 'cheer';
      p.sway = 0.1 * Math.sin(ph * 7.5 + who);
      p.lift = 0.1 * Math.abs(Math.sin(ph * 7.5));
      break;
    }
  }
  return p;
}

/** Sounds and sparkles on the beats of an act. */
function beats(g: Game, r: ActRun): void {
  const mark = (at: number, i: number): boolean => {
    if (r.beat >= i || r.t < at) return false;
    r.beat = i;
    return true;
  };
  const her = actAt(r, 0);
  const hx = her.x;
  const hy = her.y;
  switch (r.kind) {
    case 'hug':
      if (mark(ACT_IN + 0.35, 0)) {
        const mx = r.small >= 0 ? hx : hx + (r.side * HUG_GAP) / 2;
        g.ev.push({ t: 'fx', id: 'heart', x: mx, y: hy - Math.min(r.ht, r.nt) - 0.2, n: 3 });
        g.ev.push({ t: 'sfx', id: 'heart' });
      }
      break;
    case 'piggy':
      if (mark(0.5, 0)) g.ev.push({ t: 'sfx', id: 'boing' });
      if (mark(1.1, 1)) {
        const f = actAt(r, r.carry ? 0 : 1);
        g.ev.push({ t: 'fx', id: 'word', x: f.x, y: f.y - 2.6, item: 'say:wheee' });
        g.ev.push({ t: 'sfx', id: 'giggle' });
      }
      if (mark(r.secs - 0.3, 2)) g.ev.push({ t: 'sfx', id: 'hop' });
      break;
    case 'five':
      if (mark(0.75, 0)) {
        const x = hx + r.side * 0.42;
        const y = hy - Math.min(r.ht, r.nt) * 0.8;
        g.ev.push({ t: 'fx', id: 'sparkle', x, y, n: 2 });
        g.ev.push({ t: 'fx', id: 'word', x, y: y - 0.7, item: 'say:five' });
        g.ev.push({ t: 'sfx', id: 'pop' });
      }
      break;
    case 'dance': {
      const i = Math.floor((r.t - ACT_IN) / 0.5);
      if (r.t >= ACT_IN && i > r.beat) {
        r.beat = i;
        g.ev.push({ t: 'sfx', id: i % 2 ? 'twinkle' : 'chime' });
        if (i % 2 === 0) g.ev.push({ t: 'fx', id: 'sparkle', x: hx + r.side * 0.5, y: hy - 1.6 });
      }
      break;
    }
  }
}

/** One step of an act, from stepHero. True while it runs (she does nothing else meanwhile). */
export function stepAct(g: Game, inp: Input): boolean {
  const r = g.rt.act;
  if (!r) return false;
  const s = g.s;
  if (!g.rt.npcs.some((n) => n.k === r.npc)) {
    endAct(g);
    return false;
  }
  r.t += 1 / 60;
  if (r.t > ACT_LOCK && (inp.mx || inp.my || inp.use || inp.fire || inp.emote)) {
    endAct(g);
    return false;
  }
  const at = actAt(r, 0);
  s.x = at.x;
  s.y = at.y;
  s.dir = actDir(r, 0);
  beats(g, r);
  if (r.t >= r.secs) {
    endAct(g);
    r.onDone?.();
    return false;
  }
  return true;
}

/** The friend in an act: placed by the act each step, after the people have taken theirs. */
export function stepActFriend(g: Game): void {
  const r = g.rt.act;
  if (!r) return;
  const n = g.rt.npcs.find((m) => m.k === r.npc);
  if (!n) return;
  const at = actAt(r, 1);
  n.x = at.x;
  n.y = at.y;
  n.dir = actDir(r, 1);
  n.path = null;
  n.wait = 2;
  n.talkT = 0;
  n.pass = true;
}

/** The act is over (or she walked off): both stand on open ground where they are. */
export function endAct(g: Game): void {
  const r = g.rt.act;
  if (!r) return;
  const s = g.s;
  g.rt.act = null;
  const spot = (x: number, y: number, r0: number): { x: number; y: number } => {
    if (free(g, s.area, x, y, r0)) return { x, y };
    const out = nearestFree(g, s.area, Math.floor(x), Math.floor(y), 6);
    return out ? { x: out.x + 0.5, y: out.y + 0.5 } : { x, y };
  };
  const her = spot(s.x, s.y, 0.28);
  s.x = her.x;
  s.y = her.y;
  g.rt.px = her.x;
  g.rt.py = her.y;
  g.rt.clip = 'idle';
  g.rt.ct = 0;
  const n: Npc | undefined = g.rt.npcs.find((m) => m.k === r.npc);
  if (n) {
    const at = spot(n.x, n.y, 0.25);
    n.x = n.px = at.x;
    n.y = n.py = at.y;
    n.clip = 'idle';
    n.ct = 0;
    n.wait = 2;
  }
  if (r.t > 1) g.ev.push({ t: 'fx', id: 'heart', x: her.x, y: her.y - 1 });
}
