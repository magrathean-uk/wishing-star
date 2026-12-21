// Conifer boughs and the standard pine. Boughs are drooping spines carrying layered needle fronds.
import {
  add,
  bake,
  blob,
  clamp,
  curve,
  facet,
  fbm,
  hex,
  type Kit,
  lerp,
  leaf,
  mix,
  norm,
  type Paint,
  type RGB,
  scl,
  smooth,
  snowed,
  tube,
  type Vec,
} from './kit.ts';
import { barkPaint, litter, roots } from './broadleaf.ts';

export interface ConiferPal {
  shade: RGB;
  mid: RGB;
  light: RGB;
  tip: RGB;
}
export const PINE_PAL: ConiferPal = {
  shade: hex(0x0f2b26),
  mid: hex(0x1d4a38),
  light: hex(0x3a7552),
  tip: hex(0x5f8f62),
};

export interface BoughOpts {
  segs: number;
  length: number;
  droop: number;
  curl: number;
  frondLen: number;
  frondWid: number;
  /** Cards per segment beyond the two sides: top and underside. */
  top: boolean;
  under: boolean;
  spine: boolean;
  pal: ConiferPal;
  snow: number;
  /** Shade multiplier for depth within the tree. */
  ao: number;
  sag?: number;
  /** Draw the tips and central spray of a distant pine. */
  sparse?: boolean;
}

/** Bough path (also used to hang ornaments). */
export function boughPath(o: Vec, az: number, L: number, droop: number, curl: number, steps: number): Vec[] {
  const out: Vec = [Math.cos(az), 0, Math.sin(az)];
  const pts: Vec[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const y = -droop * L * s ** 1.5 * 0.55 + curl * L * s ** 4;
    pts.push([o[0] + out[0] * L * s, o[1] + y, o[2] + out[2] * L * s]);
  }
  return pts;
}

export function bough(k: Kit, origin: Vec, az: number, o: BoughOpts): Vec[] {
  const rng = k.rng;
  const pts = boughPath(origin, az, o.length, o.droop, o.curl, o.segs);
  const out: Vec = [Math.cos(az), 0, Math.sin(az)];
  const sideV: Vec = [-out[2], 0, out[0]];
  const wood: RGB = hex(0x3a2a1e);
  if (o.spine) {
    tube(
      k.solid,
      pts,
      pts.map((_p, i) => 0.032 * (1 - i / o.segs) + 0.008),
      (x, y, z, nx, ny, nz) => bake(snowed(wood, x, y, z, ny, o.snow * 0.8), nx, ny, nz, o.ao * 0.8),
      { sides: 3, tip: true },
    );
  }
  for (let i = 1; i <= o.segs; i++) {
    const s = i / o.segs;
    const q = pts[i];
    const tan = norm([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]]);
    const env = 0.55 + 0.45 * Math.sin(Math.PI * clamp(0.15 + 0.85 * s) * 0.95);
    const fl = o.frondLen * env * (0.9 + rng() * 0.25) * (o.sparse ? 1.32 : 1);
    const tone = clamp(0.35 + 0.5 * (1 - s) + (rng() - 0.5) * 0.3);
    const tipMix = clamp(s * 0.9 + rng() * 0.2);
    for (let side = -1; side <= 1; side += 2) {
      const d = norm(add(add(scl(tan, 0.85), scl(sideV, 0.7 * side)), [0, -(o.sag ?? 0.3) + (rng() - 0.5) * 0.15, 0]));
      if (o.sparse && i !== o.segs) continue;
      const hint = norm([d[0] * 0.4, 0.75, d[2] * 0.4]);
      leaf(
        k.solid,
        q,
        d,
        norm([-d[2], 0.12, d[0]]),
        fl,
        o.frondWid * (o.sparse ? 1.42 : 1),
        mix(o.pal.shade, o.pal.mid, tone),
        mix(o.pal.mid, o.pal.light, tipMix),
        { hint, droop: fl * (o.sag === undefined ? 0.22 : o.sag * 0.4), fold: 0.15 },
        o.ao * (0.88 + s * 0.12),
        o.snow * 0.4,
      );
    }
    if (o.top) {
      const tilt = (rng() - 0.5) * 0.5;
      if (!o.sparse || i === 2) {
        const d = norm(add(add(scl(tan, 0.75), [0, 0.55, 0]), scl(sideV, tilt)));
        leaf(
          k.solid,
          q,
          d,
          sideV,
          fl * (o.sparse ? 1.03 : 0.8),
          o.frondWid * (o.sparse ? 1.68 : 0.8),
          mix(o.pal.mid, o.pal.light, 0.3),
          mix(o.pal.light, o.pal.tip, tipMix),
          { hint: [0, 1, 0.1], droop: fl * 0.1 },
          o.ao,
          o.snow * 0.6,
        );
      }
    }
    if (o.under) {
      const tilt = (rng() - 0.5) * 0.4;
      if (o.sparse) continue;
      const d = norm(add(add(scl(tan, 0.7), [0, -0.5, 0]), scl(sideV, tilt)));
      leaf(
        k.solid,
        q,
        d,
        sideV,
        fl * 0.75,
        o.frondWid * 0.9,
        o.pal.shade,
        mix(o.pal.shade, o.pal.mid, 0.5),
        {
          hint: [0, 0.2, 0.2],
          droop: fl * 0.1,
        },
        o.ao * 0.7,
      );
    }
  }
  return pts;
}

/** A shaded layer of needles under each tier. */
export function skirt(
  k: Kit,
  y: number,
  R: number,
  drop: number,
  n: number,
  pal: ConiferPal,
  snow: number,
  rot: number,
): void {
  const centre: Vec = [0, y + 0.12, 0];
  const ring: Vec[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * 6.2832;
    const rr = R * (i % 2 === 0 ? 0.86 : 0.58);
    ring.push([Math.cos(a) * rr, y - drop * (i % 2 === 0 ? 1 : 0.55), Math.sin(a) * rr]);
  }
  // In the chase view we see underneath the largest branches. Each pair
  // of triangles follows one spray in the pine atlas, with its stem on
  // the trunk and the snowy, irregular fringe at the outside of the ring.
  const p = k.solid;
  if (p.texture === 1 && R > 0.7) {
    for (let i = 0; i < ring.length; i += 2) {
      const tip = ring[i];
      const out = norm([tip[0] * 0.4, 0.92, tip[2] * 0.4]);
      const base = mix(pal.shade, pal.mid, 0.56 + 0.21 * fbm(i, y, 0));
      const inner = bake(base, ...out, 0.56);
      const outer = bake(snowed(mix(base, pal.light, 0.28), ...tip, 0.52, snow * 0.75), ...out, 0.87);
      const point = (v: Vec, c: RGB, u: number, t: number) => {
        const j = p.v(...v, ...out, c);
        p.uv[2 * j] = u;
        p.uv[2 * j + 1] = t;
        return j;
      };
      const side = mix(inner, outer, 0.56);
      const start = point(centre, inner, 0.75, 0.47);
      const left = point(ring[(i + 1) % ring.length], side, 0.57, 0.207);
      const end = point(tip, outer, 0.75, 0.018);
      const right = point(ring[(i + ring.length - 1) % ring.length], side, 0.93, 0.207);
      p.tri(start, left, end);
      p.tri(start, end, right);
    }
    return;
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const mid: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const out = norm([mid[0], 0.5, mid[2]]);
    const base = mix(pal.shade, pal.mid, 0.5 + 0.2 * fbm(i, y, 0));
    const col = bake(
      snow > 0 ? snowed(base, mid[0], mid[1], mid[2], out[1], snow * 0.3) : base,
      out[0],
      out[1],
      out[2],
      0.6,
    );
    facet(k.solid, centre, a, b, out, col);
  }
}

export function pineTrunk(k: Kit, h: number, r: number, bark: Paint, lean: number, seed: number): void {
  const path = curve(
    [
      [0, -0.05, 0],
      [lean * 0.2, h * 0.3, 0],
      [lean * 0.7, h * 0.65, lean * 0.2],
      [lean, h, lean * 0.3],
    ],
    7,
  );
  const radii = path.map((_q, i) => {
    const u = i / (path.length - 1);
    return r * lerp(1, 0.12, u ** 0.8) * (1 + 0.9 * (1 - u) ** 6);
  });
  tube(k.solid, path, radii, bark, { sides: 8, ridge: 0.18, seed, tip: true });
}

const PINE_SHAPES = [
  { h: 0.5, tiers: 7, w: 1.0 },
  { h: 0.1, tiers: 6, w: 1.12 },
  { h: 1.0, tiers: 8, w: 0.88 },
  { h: 0.75, tiers: 7, w: 0.96 },
  { h: 0.3, tiers: 6, w: 1.05 },
];

export function makePine(k: Kit, variant: number): void {
  const rng = k.rng;
  const sh = PINE_SHAPES[variant % 5];
  const H = lerp(3.6, 4.6, sh.h);
  const trunkR = 0.16;
  const bark = barkPaint(
    k,
    { dark: hex(0x2a1d16), mid: hex(0x51382a), light: hex(0x7a5a40), mark: hex(0x20170f) },
    'rough',
    variant * 2.3,
    0.5,
  );
  const lean = (rng() - 0.5) * 0.14;
  pineTrunk(k, H * 0.97, trunkR, bark, lean, variant);
  roots(k, 5, trunkR, bark, !k.constrained);
  const y0 = 1.15;
  const top = H * 0.93;
  const Rmax = 1.2 * sh.w;
  for (let t = 0; t < sh.tiers; t++) {
    const u = t / (sh.tiers - 1);
    const y = lerp(y0, top - 0.35, u);
    const R = Rmax * (1 - u) ** 0.85 + 0.22;
    const n = Math.round(lerp(5, 8, 1 - u));
    const rot = rng() * 6.28;
    skirt(k, y - 0.05, R, 0.28 + 0.1 * (1 - u), n + 1, PINE_PAL, k.winter ? 1 : 0, rot);
    for (let i = 0; i < n; i++) {
      const az = rot + (i / n) * 6.2832 + (rng() - 0.5) * 0.35;
      bough(k, [lean * u * 0.9, y + 0.08, lean * 0.3 * u], az, {
        segs: 3,
        sparse: k.constrained,
        length: R * (0.92 + rng() * 0.2),
        droop: 0.4 + 0.25 * (1 - u),
        curl: 0.1,
        frondLen: 0.55 * (0.75 + 0.35 * (1 - u)),
        frondWid: 0.3,
        top: true,
        under: true,
        spine: false,
        pal: PINE_PAL,
        snow: k.winter ? 0.9 : 0,
        ao: 0.7 + 0.3 * u,
      });
    }
  }
  // the leader: a small upright brush
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    const d = norm([Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55]);
    leaf(
      k.solid,
      [lean, top - 0.3, lean * 0.3],
      d,
      norm([-d[2], 0, d[0]]),
      0.5,
      0.15,
      PINE_PAL.mid,
      PINE_PAL.tip,
      { hint: [0, 1, 0] },
      1,
      k.winter ? 0.8 : 0,
    );
  }
  k.env = H;
  if (k.constrained) return;
  // pine cones and needle litter at the foot
  const cone: RGB = hex(0x6a4528);
  for (let i = 0; i < 3; i++) {
    const a = rng() * 6.28;
    blob(
      k.solid,
      Math.cos(a) * 0.45,
      0.05,
      Math.sin(a) * 0.45,
      0.07,
      0.045,
      0.045,
      (x, y, z, nx, ny, nz) =>
        bake(mix(cone, hex(0x33210f), 0.5 * (0.5 + 0.5 * fbm(x * 30, y * 30, z * 30))), nx, ny, nz, 0.9),
      {
        detail: 1,
        bump: 0.2,
      },
    );
  }
  litter(k, trunkR, { shade: hex(0x3a2a1c), mid: hex(0x6a4a26), light: hex(0x8a6a38), accent: hex(0x8a5a2a) }, 14);
  k.fitTo(H, H, 0);
  void smooth;
}
