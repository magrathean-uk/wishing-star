// Broadleaf trees: a grown skeleton (trunk, roots, forked limbs, twigs) carrying lobes of layered leaf sprays.
import {
  add,
  bake,
  bead,
  blob,
  clamp,
  curve,
  fbm,
  hex,
  type Kit,
  lerp,
  leaf,
  mix,
  norm,
  type Paint,
  perp,
  type RGB,
  scl,
  smooth,
  snowed,
  sub,
  tube,
  type Vec,
  cross,
  dot,
} from './kit.ts';

export interface Pal {
  shade: RGB;
  mid: RGB;
  light: RGB;
  accent: RGB;
}
export interface BarkPal {
  dark: RGB;
  mid: RGB;
  light: RGB;
  mark: RGB;
}
export interface Style {
  hMin: number;
  hMax: number;
  trunkR: number;
  forkH: number;
  limbN: [number, number];
  /** Limb elevation above horizontal, radians. */
  elev: [number, number];
  crownR: number;
  crownV: number;
  lobeR: number;
  fill: number;
  sprays: number;
  leafLen: number;
  leafWid: number;
  droop: number;
  fan: number;
  /** 0..1 how strongly leaves hang down rather than lie on the lobe. */
  hang: number;
  pal: Pal;
  bark: BarkPal;
  barkKind: 'rough' | 'birch' | 'gum';
  fruit?: { col: RGB; r: number; n: number; keep: number };
  flowers?: { cols: RGB[]; n: number };
  pods?: boolean;
  bare: boolean;
  /** Draws the leaf sprays closer in, where the cards are large for the lobe. */
  tuck?: number;
  /** How far twigs reach, relative to crown radius (bare winter and summer detail). */
  twigs: number;
  gnarl: number;
}

/** Variant silhouettes: height 0..1 in the style range, crown width, lean, twin trunk, crown tilt. */
const SHAPES = [
  { h: 0.55, w: 1.0, lean: 0.05, twin: false },
  { h: 0.2, w: 1.22, lean: 0.1, twin: false },
  { h: 1.0, w: 0.82, lean: 0.03, twin: false },
  { h: 0.7, w: 1.05, lean: 0.34, twin: false },
  { h: 0.4, w: 1.12, lean: 0.12, twin: true },
];
export const shapeOf = (v: number) => SHAPES[((v % 5) + 5) % 5];

export function barkPaint(k: Kit, b: BarkPal, kind: Style['barkKind'], seed: number, snowAmt: number): Paint {
  return (x, y, z, nx, ny, nz) => {
    const n = fbm(x * 9 + seed, y * 2.4, z * 9);
    let c: RGB;
    if (kind === 'birch') {
      const band = fbm(x * 3 + seed, y * 17, z * 3);
      c = mix(b.light, b.mid, smooth(-0.2, 0.6, n));
      if (band > 0.42 || (band < -0.62 && n > 0.1)) c = mix(c, b.mark, 0.85);
    } else if (kind === 'gum') {
      const band = fbm(x * 4 + seed, y * 4.5, z * 4);
      c = mix(b.mid, n > 0 ? b.light : b.dark, Math.abs(n) * 0.9);
      if (band > 0.35) c = mix(c, b.mark, 0.6);
    } else {
      const ridge = Math.abs(fbm(x * 13 + seed, y * 1.6, z * 13));
      c = mix(b.mid, ridge > 0.35 ? b.dark : b.light, Math.abs(n) * 0.9);
    }
    // darker and damper near the ground
    const ao = 0.62 + 0.38 * smooth(0.0, 1.0, y);
    if (k.winter && snowAmt > 0) c = snowed(c, x, y, z, ny, snowAmt);
    return bake(c, nx, ny, nz, ao);
  };
}

interface Tip {
  p: Vec;
  d: Vec;
  r: number;
}

export interface Crown {
  cx: number;
  cy: number;
  cz: number;
  R: number;
  V: number;
}

/** Root flare: buttress roots running out and under the soil. */
export function roots(k: Kit, n: number, r: number, bark: Paint, visible = true): void {
  const rng = k.rng;
  const a0 = rng() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283 + (rng() - 0.5) * 0.5;
    const d: Vec = [Math.cos(a), 0, Math.sin(a)];
    const reach = r * (1.8 + rng() * 1.0);
    // Keep the random sequence for the trunk and every branch above it.
    if (!visible) continue;
    const pts = curve(
      [
        [d[0] * r * 0.5, r * 2.0, d[2] * r * 0.5],
        [d[0] * r * 1.0, r * 0.9, d[2] * r * 1.0],
        [d[0] * reach * 0.65, r * 0.3, d[2] * reach * 0.65],
        [d[0] * reach, -0.03, d[2] * reach],
      ],
      4,
    );
    const rad = pts.map((_p, j) => r * (0.78 - 0.17 * j) * (j === pts.length - 1 ? 0.45 : 1));
    tube(
      k.solid,
      pts,
      rad.map((x) => Math.max(0.012, x)),
      bark,
      { sides: 5, ridge: 0.15, seed: i },
    );
  }
}

/** Ground-level touches: leaf litter in summer, small drifts of snow in winter. */
export function litter(k: Kit, r: number, pal: Pal, n: number): void {
  const rng = k.rng;
  if (k.winter) {
    for (let i = 0; i < 3; i++) {
      const a = rng() * 6.28;
      const rr = r * (1.5 + rng() * 1.6);
      const s = 0.18 + rng() * 0.18;
      blob(
        k.solid,
        Math.cos(a) * rr,
        0.01,
        Math.sin(a) * rr,
        s,
        0.07,
        s * 0.8,
        (x, y, z, nx, ny, nz) => bake(snowed(pal.shade, x, y, z, 1, 1), nx, ny, nz, 0.98),
        { detail: k.constrained ? 0 : 1, bump: 0.25, seed: i * 3, cutY: -0.2 },
      );
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28;
    const rr = r * (1.2 + rng() * 3.2);
    const ang = rng() * 6.28;
    const u: Vec = [Math.cos(ang), 0.02, Math.sin(ang)];
    const c = mix(pal.accent, pal.shade, rng() * 0.6);
    leaf(
      k.solid,
      [Math.cos(a) * rr, 0.012, Math.sin(a) * rr],
      norm(u),
      norm([-u[2], 0.05, u[0]]),
      0.13,
      0.08,
      mix(c, pal.mid, 0.3),
      c,
      {
        hint: [0, 1, 0],
      },
    );
  }
}

/** Which way is out of the whole crown, leaning up: the soft normal that lights a leaf. */
function crownHint(cr: Crown, q: Vec, d: Vec): Vec {
  const out = norm([q[0] - cr.cx, (q[1] - cr.cy) / Math.max(0.5, cr.V / cr.R), q[2] - cr.cz]);
  return norm([out[0] * 0.55 + d[0] * 0.5, out[1] * 0.5 + d[1] * 0.5 + 0.3, out[2] * 0.55 + d[2] * 0.5]);
}

// Spread by the golden angle and drawn without the random sequence, so the branches stay where they are.
// Tablets get fewer cards. None of the three levels spends more triangles than the core it replaces.
function innerLeaves(k: Kit, st: Style, cr: Crown, c: Vec, r: number, seed: number, snowAmt: number): void {
  const n = k.constrained ? 10 : k.solid.compact ? 8 : 14;
  for (let i = 0; i < n; i++) {
    const a = seed + i * 2.39996;
    const h = 0.9 - ((i + 0.5) / n) * 1.3;
    const flat = Math.sqrt(1 - h * h);
    const d: Vec = [Math.cos(a) * flat, h, Math.sin(a) * flat];
    const q: Vec = [c[0] + d[0] * r * 0.3, c[1] + d[1] * r * 0.36, c[2] + d[2] * r * 0.3];
    const u = norm([Math.cos(a + 0.5), h * 0.55 - st.hang * 0.6, Math.sin(a + 0.5)]);
    const s = norm([-u[2], ((i % 3) - 1) * 0.8, u[0]]);
    const L = r * (k.constrained ? 0.7 : 0.62) * (0.88 + 0.12 * (i % 3));
    const lift = 0.5 + 0.5 * h;
    leaf(
      k.solid,
      q,
      u,
      s,
      L,
      Math.max(0.1, L * clamp(st.leafWid / st.leafLen, 0.35, 0.75)),
      mix(st.pal.shade, st.pal.mid, 0.2 + 0.3 * lift),
      mix(st.pal.shade, st.pal.mid, 0.5 + 0.4 * lift),
      { hint: crownHint(cr, q, d), droop: st.droop * L * 0.5, fold: 0.1 },
      0.76 + 0.22 * lift,
      snowAmt * 0.3,
    );
  }
}

function emitLobe(k: Kit, st: Style, cr: Crown, c: Vec, r: number, snowAmt: number, bare: boolean): void {
  const rng = k.rng;
  const pal = st.pal;
  k.env = Math.max(k.env, c[1] + r * 0.9 + st.leafLen * 0.5);
  if (bare) return;
  // A bed of shaded leaves fills the heart of the lobe. A solid core read as a smooth ball.
  innerLeaves(k, st, cr, c, r, rng() * 50, snowAmt);
  const n = Math.ceil(st.sprays * 1.72);
  for (let i = 0; i < n; i++) {
    // surface directions biased upward so the top reads fuller than the belly
    let d = norm([rng() - 0.5, rng() * 1.45 - 0.614, rng() - 0.5]);
    if (rng() < 0.25) d = norm([d[0], Math.abs(d[1]) + 0.3, d[2]]);
    // Every third spray reaches further and every third sits back, so the outline is lumpy and the leaves overlap.
    const reach = r * [0.76, 0.64, 0.5][i % 3]! * (st.tuck ?? 1);
    const q: Vec = [c[0] + d[0] * reach, c[1] + d[1] * reach * 0.94, c[2] + d[2] * reach];
    const hint = crownHint(cr, q, d);
    const dist = Math.hypot((q[0] - cr.cx) / cr.R, (q[1] - cr.cy) / cr.V, (q[2] - cr.cz) / cr.R);
    const ao = 0.7 + 0.34 * smooth(0.2, 1.05, dist);
    // Light tops over shaded undersides show one tier of leaves from the next.
    const tone = clamp(rng() * 0.35 + 0.65 * (d[1] * 0.5 + 0.5));
    const acc = rng() < 0.13;
    for (let j = 0; j < st.fan; j++) {
      const spread = (j - (st.fan - 1) / 2) * 0.62;
      const tx = rng() - 0.5,
        ty = rng() - 0.5,
        tz = rng() - 0.5;
      const ang = rng() * 6.28;
      const length = st.leafLen * (0.8 + rng() * 0.45);
      const width = st.leafWid * (0.85 + rng() * 0.3);
      // Sample every spray, then draw just four wider ones on exactly
      // the same branches. Skipping a draw must not reseed later limbs.
      if (k.constrained && (i >= 4 || j !== i % st.fan)) continue;
      // A tucked crown draws large cards, so it leaves out the middle one of each spray to stay in budget.
      if (st.tuck && !k.constrained && j === 1) continue;
      const t0 = norm([tx, ty, tz]);
      const tg = norm(sub(t0, scl(d, dot(t0, d))));
      let u = norm(add(add(scl(tg, 0.85), scl(d, 0.5)), [0, 0.18 - st.hang * 1.1, 0]));
      const s0 = perp(u);
      const s1 = cross(u, s0);
      const s = norm(add(scl(s0, Math.cos(ang)), scl(s1, Math.sin(ang))));
      u = norm(add(u, scl(s, spread)));
      const cb = acc ? mix(pal.mid, pal.accent, 0.25) : mix(pal.shade, pal.mid, 0.25 + 0.75 * tone);
      const ct = acc ? mix(pal.mid, pal.accent, 0.7) : mix(pal.mid, pal.light, tone * 0.85);
      const L = length * (k.constrained ? 1.36 : 1);
      leaf(
        k.solid,
        q,
        u,
        s,
        L,
        width * (k.constrained ? 1.43 : 1),
        cb,
        ct,
        { hint, droop: st.droop * L, fold: 0.1 },
        ao,
        // Snow settles on the upper tiers and leaves green below them.
        snowAmt * (d[1] > 0.3 ? 0.46 : 0.2),
      );
    }
  }
}

function bareTwigs(k: Kit, st: Style, tip: Tip, bark: Paint, n: number): void {
  const rng = k.rng;
  for (let i = 0; i < n; i++) {
    const side = perp(tip.d);
    const rot = cross(tip.d, side);
    const a = rng() * 6.28;
    const dir = norm(add(add(tip.d, scl(side, Math.cos(a) * 0.8)), add(scl(rot, Math.sin(a) * 0.8), [0, 0.22, 0])));
    const L = (0.3 + rng() * 0.32) * (st.twigs || 1);
    if (k.constrained && i > 0) continue;
    const p1 = add(tip.p, scl(dir, L * 0.5));
    const p2 = add(add(tip.p, scl(dir, L)), [0, -0.03, 0]);
    tube(k.solid, [tip.p, p1, p2], [0.02, 0.014, 0.005], bark, { sides: 3, tip: true });
  }
}

function limb(
  k: Kit,
  st: Style,
  bark: Paint,
  start: Vec,
  dir: Vec,
  length: number,
  r0: number,
  depth: number,
  maxDepth: number,
  tips: Tip[],
): void {
  const rng = k.rng;
  const segs = 4;
  const pts: Vec[] = [start];
  let d = norm(dir);
  let p = start;
  const wob = 0.3 * st.gnarl;
  for (let i = 1; i <= segs; i++) {
    d = norm(
      add(d, [
        (rng() - 0.5) * wob,
        (rng() - 0.5) * wob * 0.5 + 0.05 - 0.05 * (i / segs) * (depth + 1) * 0.6,
        (rng() - 0.5) * wob,
      ]),
    );
    p = add(p, scl(d, length / segs));
    pts.push(p);
  }
  const r1 = r0 * (depth === maxDepth ? 0.4 : 0.55);
  const rad = pts.map((_q, i) => lerp(r0, r1, i / segs));
  const sm = k.constrained
    ? depth === 0
      ? [start, pts[2], p]
      : [start, p]
    : curve(pts, k.solid.compact ? (depth === 0 ? 4 : 2) : depth === 0 ? 5 : 3);
  const smr = sm.map((_q, i) => lerp(r0, r1, i / (sm.length - 1)));
  tube(k.solid, sm, smr, bark, {
    sides: depth === 0 ? 6 : 4,
    ridge: 0.1,
    seed: depth * 7 + length,
    tip: depth === maxDepth,
  });
  void rad;
  if (depth >= maxDepth) {
    tips.push({ p, d, r: r1 });
    return;
  }
  const kids = depth === 0 ? 3 : 2;
  for (let i = 0; i < kids; i++) {
    const t = i === kids - 1 ? 1 : 0.4 + 0.45 * (i / Math.max(1, kids - 1)) + rng() * 0.12;
    const idx = Math.min(segs, Math.max(1, Math.round(t * segs)));
    const sp = pts[idx];
    const side = perp(d);
    const rot = cross(d, side);
    const a = rng() * 6.28;
    let nd =
      t === 1 ? d : norm(add(add(d, scl(side, Math.cos(a) * 0.95)), add(scl(rot, Math.sin(a) * 0.95), [0, 0.2, 0])));
    nd = norm(add(nd, [0, st.elev[0] > 0.7 ? 0.25 : 0.05, 0]));
    limb(k, st, bark, sp, nd, length * (t === 1 ? 0.72 : 0.58), lerp(r0, r1, t) * 0.78, depth + 1, maxDepth, tips);
  }
}

/** Build a broadleaf tree into the kit. Returns the final top height for fitting. */
export function growBroadleaf(k: Kit, st: Style, variant: number): void {
  const rng = k.rng;
  const sh = shapeOf(variant);
  const target = lerp(st.hMin, st.hMax, sh.h);
  const bark = barkPaint(k, st.bark, st.barkKind, variant * 3.7, 0.6);
  const R = st.crownR * sh.w;
  const trunkR = st.trunkR * lerp(0.9, 1.1, sh.w - 0.8);
  const lean: Vec = [Math.cos(variant * 2.1) * sh.lean, 0, Math.sin(variant * 2.1) * sh.lean];
  const forkH = st.forkH * lerp(0.85, 1.2, sh.h);
  const bareNow = k.winter && st.bare;

  const trunks = sh.twin ? 2 : 1;
  const tips: Tip[] = [];
  const cr: Crown = { cx: lean[0] * 3, cy: forkH + st.crownV * 0.95, cz: lean[2] * 3, R, V: st.crownV };
  for (let t = 0; t < trunks; t++) {
    const ang = variant * 1.3 + t * Math.PI;
    const off: Vec = trunks === 2 ? [Math.cos(ang) * trunkR * 1.1, 0, Math.sin(ang) * trunkR * 1.1] : [0, 0, 0];
    const tr = trunks === 2 ? trunkR * 0.78 : trunkR;
    const th = forkH * (t === 0 ? 1 : 1.12);
    const top: Vec = [off[0] + lean[0] * th * 1.4 + (t === 1 ? 0.12 : 0), th, off[2] + lean[2] * th * 1.4];
    const ctrl: Vec[] = [
      [off[0], -0.06, off[2]],
      [off[0] + lean[0] * 0.2 + (rng() - 0.5) * 0.04, th * 0.33, off[2] + lean[2] * 0.2],
      [lerp(off[0], top[0], 0.7) + (rng() - 0.5) * 0.06, th * 0.68, lerp(off[2], top[2], 0.7) + (rng() - 0.5) * 0.05],
      top,
    ];
    const path = k.constrained ? ctrl : curve(ctrl, 9);
    const radii = path.map((_q, i) => {
      const u = i / (path.length - 1);
      const flare = 1 + 0.9 * (1 - u) ** 5;
      return tr * lerp(1, 0.78, u) * flare;
    });
    tube(k.solid, path, radii, bark, { sides: 9, ridge: 0.14, seed: variant + t, cap: false });
    roots(k, trunks === 2 ? 4 : 6, tr, bark, !k.constrained);
    const n = Math.max(3, Math.round(lerp(st.limbN[0], st.limbN[1], rng()) / trunks));
    const a0 = rng() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + (rng() - 0.5) * 0.6;
      const el = lerp(st.elev[0], st.elev[1], rng());
      const dir: Vec = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
      const reach = (R * 0.82 * lerp(0.75, 1.05, rng())) / Math.max(0.35, Math.cos(el));
      const ln = Math.min(reach, R * 1.6);
      limb(k, st, bark, add(top, [0, -0.02 * i, 0]), dir, ln / (trunks === 2 ? 1.1 : 1), tr * 0.62, 0, 1, tips);
    }
  }

  for (const tp of tips) k.env = Math.max(k.env, tp.p[1] + 0.12);
  const snowLeaves = k.winter && !st.bare ? 1 : 0;
  // lobes at limb tips, then fill lobes through the crown volume
  const lobeSpots: Vec[] = [];
  const fromTips = Math.min(tips.length, Math.round(st.fill * 0.5));
  for (let i = 0; i < fromTips; i++) {
    const tp = tips[Math.floor((i * tips.length) / fromTips)];
    lobeSpots.push(add(tp.p, scl(tp.d, st.lobeR * 0.25)));
  }
  for (let i = fromTips; i < st.fill; i++) {
    const a = rng() * 6.283;
    const e = rng();
    const rad = lerp(0.1, 0.78, Math.sqrt(rng())) * R;
    const y = cr.cy + (e * 1.5 - 0.45) * st.crownV * 0.95;
    lobeSpots.push([cr.cx + Math.cos(a) * rad, y, cr.cz + Math.sin(a) * rad]);
  }
  for (const c of lobeSpots) {
    const edge = clamp(Math.hypot(c[0] - cr.cx, c[2] - cr.cz) / R);
    const r = st.lobeR * lerp(1.15, 0.8, edge) * (0.85 + rng() * 0.3);
    emitLobe(k, st, cr, c, r, snowLeaves, bareNow);
  }

  if (bareNow) {
    for (const tp of tips) bareTwigs(k, st, tp, bark, 3);
    // the odd russet leaf that never let go
    for (let i = 0; i < 12 && tips.length; i++) {
      const tp = tips[Math.floor(rng() * tips.length)];
      const q = add(tp.p, [(rng() - 0.5) * 0.4, (rng() - 0.3) * 0.3, (rng() - 0.5) * 0.4]);
      const c = mix(st.pal.accent, hex(0x8a4a22), 0.5 + rng() * 0.4);
      const u = norm([rng() - 0.5, -0.2 - rng() * 0.5, rng() - 0.5]);
      leaf(k.solid, q, u, perp(u), 0.17, 0.1, c, mix(c, st.pal.accent, 0.4), { hint: [0, 0.8, 0.3], droop: 0.03 });
    }
  } else {
    // a few thin twigs show through the foliage
    if (!k.constrained) for (let i = 0; i < Math.min(tips.length, 8); i++) bareTwigs(k, st, tips[i], bark, 1);
  }

  if (st.fruit) {
    const f = st.fruit;
    const n = bareNow ? f.keep : f.n;
    for (let i = 0; i < n; i++) {
      // Spread the crop round the outside, with a twig even on a bare winter tree.
      const stem =
        bareNow && tips.length ? tips[Math.floor((i * tips.length) / n)]!.p : lobeSpots[i % lobeSpots.length]!;
      const a = Math.atan2(stem[0] - cr.cx, stem[2] - cr.cz) + (rng() - 0.5) * 0.63;
      const rr = bareNow ? 0.031 : st.lobeR * (0.74 + rng() * 0.12);
      const r = f.r * (0.93 + rng() * 0.18);
      const q: Vec = [stem[0] + Math.sin(a) * rr, stem[1] - 1.56 * r - rng() * rr * 0.54, stem[2] + Math.cos(a) * rr];
      const bud = add(q, [0.028, r * 1.26, 0.017]);
      tube(k.solid, [stem, bud, q], [0.021, 0.016, 0.011], () => st.bark.mid, { sides: 4 });
      const col = mix(f.col, hex(0xffb240), rng() < 0.2 ? 0.31 : 0);
      bead(k.gloss, q, r, col, 1, 0.69);
      bead(k.lit, add(q, [-r * 0.23, r * 0.71, r * 0.58]), r * 0.136, hex(0xffdf8c), 0);
      if (!bareNow) {
        const u = norm([Math.sin(a + 1.3), 0.32, Math.cos(a + 1.3)]);
        leaf(k.solid, bud, u, perp(u), 0.19, 0.109, st.pal.mid, st.pal.light, { hint: [0, 0.8, 0.3], droop: 0.04 });
      }
    }
  }
  if (st.flowers && !bareNow) {
    const fl = st.flowers;
    for (let i = 0; i < fl.n; i++) {
      const c = lobeSpots[Math.floor(rng() * lobeSpots.length)];
      const d = norm([rng() - 0.5, 0.5 + rng() * 0.6, rng() - 0.5]);
      const rr = st.lobeR * (st.tuck ? 0.72 : 0.86);
      const q: Vec = [c[0] + d[0] * rr, c[1] + d[1] * rr * 0.9, c[2] + d[2] * rr];
      const col = fl.cols[Math.floor(rng() * fl.cols.length)];
      const up: Vec = norm([d[0], d[1] + 0.3, d[2]]);
      const s0 = perp(up);
      const s1 = cross(up, s0);
      for (let pI = 0; pI < 5; pI++) {
        const a = (pI / 5) * 6.283 + rng();
        const u = norm(add(up, add(scl(s0, Math.cos(a) * 1.25), scl(s1, Math.sin(a) * 1.25))));
        const cc = mix(col, hex(0xf0b040), rng() * 0.25);
        leaf(k.solid, q, u, norm(cross(u, up)), 0.2, 0.13, mix(cc, col, 0.5), cc, { hint: up, droop: 0.02 }, 1.05);
      }
    }
  }
  if (st.pods && bareNow) {
    for (let i = 0; i < 16; i++) {
      const tp = tips[Math.floor(rng() * tips.length)];
      const q = add(tp.p, [(rng() - 0.5) * 0.3, -0.04, (rng() - 0.5) * 0.3]);
      const c = hex(0x3d2a1c);
      const pts: Vec[] = [q, add(q, [0.03, -0.18, 0]), add(q, [0.05, -0.42, 0.02])];
      tube(k.solid, pts, [0.025, 0.03, 0.012], (x, y, z, nx, ny, nz) => bake(snowed(c, x, y, z, ny, 0.8), nx, ny, nz), {
        sides: 4,
        tip: true,
      });
    }
  }
  litter(k, trunkR, st.pal, k.constrained ? 3 : 18);
  k.fitTo(target, k.env, 0.25);
  void sub;
}
