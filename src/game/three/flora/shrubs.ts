// Bush and hedge.
import {
  add,
  bake,
  bead,
  blob,
  cross,
  fbm,
  flat,
  hex,
  type Kit,
  leaf,
  mix,
  norm,
  perp,
  scl,
  smooth,
  snowed,
  sub,
  tube,
  type Vec,
} from './kit.ts';
import { GREENS } from './shared.ts';

// ---------------------------------------------------------------- bush
export function makeBush(k: Kit, v: number): void {
  const rng = k.rng;
  const g = GREENS[v % 5];
  // Distinct habits: rounded, upright, low spreading, flowering mound, open berry bush.
  // The number of leaves keeps the tablet model within its triangle budget.
  const habits = [
    { n: 6, spread: 0.92, height: 1, leafLen: 0.23, leafWid: 0.17, leaves: 210, top: 1.19 },
    { n: 5, spread: 0.96, height: 1.32, leafLen: 0.27, leafWid: 0.11, leaves: 174, top: 1.28 },
    { n: 7, spread: 1.17, height: 0.72, leafLen: 0.2, leafWid: 0.13, leaves: 330, top: 0.77 },
    { n: 6, spread: 0.99, height: 0.88, leafLen: 0.21, leafWid: 0.16, leaves: 210, top: 0.87 },
    { n: 5, spread: 1.2, height: 1.1, leafLen: 0.25, leafWid: 0.12, leaves: 290, top: 1.19 },
  ];
  const habit = habits[v % 5];
  const n = habit.n;
  const R = 0.34;
  const berries = v === 2 || v === 4 || k.winter;
  const spots: Vec[] = [];
  const radii: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng() * 0.6;
    const rr = i === 0 ? 0 : 0.24 + rng() * 0.2;
    spots.push([
      Math.cos(a) * rr * habit.spread,
      (0.3 + rng() * 0.2 + (i === 0 ? 0.2 : 0)) * habit.height,
      Math.sin(a) * rr * habit.spread,
    ]);
    radii.push(R * (0.85 + rng() * 0.3));
  }
  // A small shady heart, deep under the leaves, so the ground does not show through the middle.
  blob(
    k.solid,
    0,
    0.34 * habit.height,
    0,
    0.33 * habit.spread,
    0.27 * habit.height,
    0.33 * habit.spread,
    (x, y, z, nx, ny, nz) => bake(mix(g[0], g[1], 0.25 + 0.2 * fbm(x * 6, y * 6, z * 6)), nx, ny, nz, 0.72),
    { canopy: true, detail: 0, bump: 0.3, seed: v },
  );
  // Point on a clump's surface; f < 1 goes in under the outer leaves.
  const at = (i: number, d: Vec, f: number): Vec => [
    spots[i][0] + d[0] * radii[i] * habit.spread * f,
    spots[i][1] + d[1] * radii[i] * 0.88 * habit.height * f,
    spots[i][2] + d[2] * radii[i] * habit.spread * f,
  ];
  const buried = (q: Vec, own: number): boolean =>
    spots.some(
      (c, i) =>
        i !== own &&
        Math.hypot(
          (q[0] - c[0]) / (radii[i] * habit.spread),
          (q[1] - c[1]) / (radii[i] * 0.88 * habit.height),
          (q[2] - c[2]) / (radii[i] * habit.spread),
        ) < 0.72,
    );
  for (let j = 0; j < habit.leaves; j++) {
    const own = j % n;
    // Three leaves in five make the lit outer layer, the rest fill in the shade behind it.
    const outer = j % 5 < 3;
    let d: Vec = [0, 1, 0];
    let q: Vec = at(own, d, 1);
    for (let tries = 0; tries < 8; tries++) {
      const y = 1 - rng() * 1.6;
      const a = rng() * 6.2832;
      const l = Math.sqrt(Math.max(0, 1 - y * y));
      d = [Math.sin(a) * l, y, Math.cos(a) * l];
      q = at(own, d, outer ? 1 : 0.7);
      if (!buried(q, own) && q[1] > 0.1) break;
    }
    // Leaves lie along the surface and hang a little, tip outwards.
    const t0 = norm([rng() - 0.5, rng() - 0.7, rng() - 0.5]);
    const u = norm(add(sub(t0, scl(d, t0[0] * d[0] + t0[1] * d[1] + t0[2] * d[2])), scl(d, 0.45)));
    const len = habit.leafLen * (0.85 + rng() * 0.3);
    const o = sub(q, scl(u, len * 0.5));
    o[1] = Math.max(0.13, o[1]);
    const lift = smooth(0.1, 0.8, q[1]);
    const tone = outer ? 0.35 + rng() * 0.65 : rng() * 0.45;
    const acc = outer && rng() < 0.1;
    leaf(
      k.solid,
      o,
      u,
      norm(cross(d, u)),
      len,
      habit.leafWid,
      mix(g[0], g[1], tone),
      acc ? hex(0xc79a2c) : mix(g[1], g[2], tone),
      { hint: norm([d[0], d[1] + 0.5, d[2]]), droop: 0.03, fold: 0.1 },
      (outer ? 0.78 : 0.55) + 0.24 * lift,
      k.winter && outer ? 0.34 : 0,
    );
  }
  // Somewhere on the outside of the bush, seen from above or from the side.
  const outside = (low: number): [number, Vec] => {
    let i = 0;
    let d: Vec = [0, 1, 0];
    for (let tries = 0; tries < 8; tries++) {
      i = Math.floor(rng() * n);
      d = norm([rng() - 0.5, low + rng() * 0.5, rng() - 0.5]);
      if (!buried(at(i, d, 1.06), i)) break;
    }
    return [i, d];
  };
  if (berries) {
    const col = k.winter ? hex(0xb0222c) : v === 2 ? hex(0x8a2c48) : hex(0xb0222c);
    for (let i = 0; i < (k.winter ? 11 : 9); i++) {
      const [c, d] = outside(-0.05);
      bead(k.gloss, at(c, d, 1.1), 0.036, col, 0, 0.6);
    }
  }
  if (v === 3 && !k.winter) {
    for (let i = 0; i < 6; i++) {
      const [c, d] = outside(0.25);
      const q = at(c, d, 1.14);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * 6.28;
        const u = norm([Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9]);
        leaf(k.solid, q, u, perp(u), 0.07, 0.05, hex(0xe8c8d0), hex(0xf6e6e6), { hint: [0, 1, 0] });
      }
    }
  }
  // twiggy stems at the foot
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.28 + rng();
    tube(
      k.solid,
      [
        [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05],
        [Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2],
      ],
      [0.024, 0.014],
      flat(hex(0x4a382a)),
      { sides: 4 },
    );
  }
  k.fitHeight(habit.top, 0);
  k.env = 0.9;
}

// ---------------------------------------------------------------- hedge (tiles along X)
// The clipped outline across the hedge: how far out (as a share of half the depth) and how high.
const CLIP: [number, number][] = [
  [0.78, 0],
  [1, 0.34],
  [0.93, 0.76],
  [0.5, 0.97],
  [-0.5, 0.97],
  [-0.93, 0.76],
  [-1, 0.34],
  [-0.78, 0],
];

export function makeHedge(k: Kit, v: number, w: number, d: number): void {
  const rng = k.rng;
  const g = GREENS[v % 5];
  const W = Math.max(1, w);
  const D = Math.min(0.78, Math.max(0.6, d * 0.7));
  // Nearly a tile deep, so that a run from north to south has no notches.
  const half = D * 0.69;
  const H = [0.93, 1.07, 0.85][v % 3];
  const spans = Math.round(W * 3);
  const paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    let base = mix(g[0], g[1], 0.55 + 0.35 * fbm(x * 5, y * 5, z * 5));
    if (k.winter) base = snowed(base, x, y, z, ny, 0.4);
    return bake(base, nx, ny, nz, 0.6 + 0.4 * smooth(0, 0.6, y));
  };
  // One clipped body from end to end. Both ends are left smooth so that tiles meet.
  const rings: number[] = [];
  for (let i = 0; i <= spans; i++) {
    const x = -W / 2 + (i / spans) * W;
    const inside = i > 0 && i < spans;
    const first = k.solid.verts;
    for (let j = 0; j < CLIP.length; j++) {
      const [cz, cy] = CLIP[j];
      const swell = inside && cy > 0 ? 1 + 0.09 * fbm(i * 2.3 + v, j * 1.7, 0.4) : 1;
      const z = cz * half * swell;
      const y = cy * H * (cy > 0.5 ? swell : 1);
      const nz = cz * (cy > 0.9 ? 0.45 : 1);
      const ny = cy > 0.9 ? 1 : cy > 0.7 ? 0.55 : 0.05;
      const [ax, ay, az] = norm([0, ny, nz]);
      const at = k.solid.v(x, y, z, ax, ay, az, paint(x, y, z, ax, ay, az));
      k.solid.uv[2 * at] = -3;
    }
    rings.push(first);
  }
  for (let i = 0; i < spans; i++) {
    for (let j = 0; j < CLIP.length - 1; j++) {
      const a = rings[i] + j;
      const b = rings[i + 1] + j;
      k.solid.quad(a, b, b + 1, a + 1);
    }
  }
  for (const side of [-1, 1]) {
    const first = k.solid.verts;
    for (const [cz, cy] of CLIP) {
      const x = (side * W) / 2;
      const at = k.solid.v(x, cy * H, cz * half, side, 0, 0, paint(x, cy * H, cz * half, side, 0, 0));
      k.solid.uv[2 * at] = -3;
    }
    for (let j = 1; j < CLIP.length - 1; j++) {
      if (side > 0) k.solid.tri(first, first + j + 1, first + j);
      else k.solid.tri(first, first + j, first + j + 1);
    }
  }
  // Small leaves lie close over the body: mostly the two long faces and the top, a few on the ends.
  const length = v === 1 ? 0.25 : 0.22;
  const width = v === 1 ? 0.13 : v === 2 ? 0.18 : 0.16;
  const clothe = (q: Vec, out: Vec, along: Vec): void => {
    const u = norm(add(along, scl(out, 0.22 + rng() * 0.2)));
    const o = sub(q, scl(u, length * 0.5));
    o[1] = Math.max(0.13, o[1]);
    const tone = 0.2 + rng() * 0.8;
    const acc = rng() < 0.07;
    leaf(
      k.solid,
      o,
      u,
      norm(cross(out, u)),
      length,
      width,
      mix(g[0], g[1], tone),
      acc ? hex(0xc79a2c) : mix(g[1], g[2], tone),
      { hint: norm([out[0], out[1] + 0.45, out[2]]), droop: 0.01, fold: 0.1 },
      0.72 + 0.3 * smooth(0, 0.8, q[1]),
      k.winter ? 0.24 : 0,
    );
  };
  const tilt = (): number => (rng() - 0.5) * 2;
  for (let i = 0; i < Math.round(W); i++) {
    const x0 = -W / 2 + i;
    // long faces: two staggered rows of six on each side
    for (const side of [-1, 1]) {
      for (let j = 0; j < 12; j++) {
        const row = Math.floor(j / 6);
        const x = x0 + ((j % 6) + 0.25 + row * 0.5 + rng() * 0.2 - 0.1) / 6;
        const y = H * (0.2 + row * 0.36 + rng() * 0.24);
        clothe([x, y, side * (half + 0.015)], [0, 0.15, side], norm([tilt(), tilt() * 0.7, 0]));
      }
    }
    // shoulders, which round off the clipped edge
    for (const side of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const x = x0 + (j + 0.3 + rng() * 0.4) / 6;
        const out = norm([0, 0.8, side * 0.6]);
        clothe([x, H * (0.86 + rng() * 0.1), side * half * 0.8], out, [
          rng() < 0.5 ? -1 : 1,
          tilt() * 0.2,
          tilt() * 0.4,
        ]);
      }
    }
    for (let j = 0; j < 12; j++) {
      const x = x0 + ((j % 6) + 0.2 + rng() * 0.6) / 6;
      const z = half * ((j < 6 ? -0.3 : 0.3) + tilt() * 0.18);
      clothe([x, H * (0.98 + rng() * 0.05), z], [0, 1, 0], norm([tilt(), tilt() * 0.45, tilt()]));
    }
  }
  // the two ends of this piece
  for (const side of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const q: Vec = [side * (W / 2 + 0.015), H * (0.35 + j * 0.35), half * tilt() * 0.4];
      clothe(q, [side, 0.1, 0], norm([0, tilt() * 0.6, tilt()]));
    }
  }
  if (v === 4 || k.winter) {
    for (let i = 0; i < Math.round(W * 5); i++) {
      const x = -W / 2 + rng() * W;
      const y = H * (0.3 + rng() * 0.55);
      bead(k.gloss, [x, y, (i % 2 ? -1 : 1) * (half + 0.05)], 0.03, hex(0xa81f2c), 0, 0.6);
    }
  }
  k.fitHeight([1, 1.14, 0.92][v % 3], 0);
  k.env = 0.78;
}
