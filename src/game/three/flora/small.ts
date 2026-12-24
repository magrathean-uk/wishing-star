import {
  add,
  bake,
  bead,
  blob,
  clamp,
  cross,
  curve,
  dot,
  fbm,
  flat,
  hash2,
  hex,
  type Kit,
  lerp,
  leaf,
  mix,
  norm,
  type Part,
  perp,
  ribbon,
  type RGB,
  scl,
  smooth,
  snowed,
  sub,
  tube,
  type Vec,
} from './kit.ts';

const GREENS: [RGB, RGB, RGB][] = [
  [hex(0x2c4a22), hex(0x4e7a2a), hex(0x8aa83e)],
  [hex(0x1f3d28), hex(0x356a38), hex(0x6a9a4a)],
  [hex(0x35522a), hex(0x5a8636), hex(0xa0b84c)],
  [hex(0x264a30), hex(0x3f7440), hex(0x7aa854)],
  [hex(0x3a4a22), hex(0x667a2e), hex(0xa8a43e)],
];

// ---------------------------------------------------------------- bush
export function makeBush(k: Kit, v: number): void {
  const rng = k.rng;
  const g = GREENS[v % 5];
  // Distinct habits: rounded, upright, low spreading, flowering mound, open berry bush.
  const habits = [
    { n: 6, spread: 0.86, height: 1, leafLen: 0.22, leafWid: 0.17 },
    { n: 5, spread: 0.65, height: 1.32, leafLen: 0.26, leafWid: 0.09 },
    { n: 7, spread: 1.12, height: 0.72, leafLen: 0.18, leafWid: 0.12 },
    { n: 6, spread: 0.9, height: 0.88, leafLen: 0.2, leafWid: 0.16 },
    { n: 5, spread: 1.02, height: 1.1, leafLen: 0.25, leafWid: 0.11 },
  ];
  const habit = habits[v % 5];
  const n = habit.n;
  const R = 0.34;
  const berries = v === 2 || v === 4 || k.winter;
  const spots: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng() * 0.6;
    const rr = i === 0 ? 0 : 0.2 + rng() * 0.2;
    spots.push([
      Math.cos(a) * rr * habit.spread,
      (0.28 + rng() * 0.2 + (i === 0 ? 0.12 : 0)) * habit.height,
      Math.sin(a) * rr * habit.spread,
    ]);
  }
  const cr = { x: 0, y: 0.4, R: 0.55 };
  for (const c of spots) {
    const r = R * (0.85 + rng() * 0.3);
    blob(
      k.solid,
      c[0],
      c[1],
      c[2],
      r * 0.876 * habit.spread,
      r * 0.712 * habit.height,
      r * 0.876 * habit.spread,
      (x, y, z, nx, ny, nz) => {
        const d = Math.hypot(x - cr.x, (y - cr.y) * 1.2, z) / cr.R;
        const ao = 0.55 + 0.45 * smooth(0.1, 1, d);
        let base = mix(g[0], g[1], 0.4 + 0.3 * fbm(x * 4, y * 4, z * 4));
        if (k.winter) base = snowed(base, x, y, z, ny, 0.42);
        return bake(base, nx, ny, nz, ao * (0.7 + 0.3 * smooth(0, 0.5, y)));
      },
      { canopy: true, detail: 1, bump: 0.41, seed: rng() * 20 },
    );
    for (let j = 0; j < 27; j++) {
      const y = 1 - (j + rng()) / 16.25;
      const a = j * 2.39996 + 0.61 * rng();
      const l = Math.sqrt(1 - y * y);
      const d: Vec = [Math.sin(a) * l, y, Math.cos(a) * l];
      const q: Vec = [
        c[0] + d[0] * r * habit.spread,
        c[1] + d[1] * r * 0.88 * habit.height,
        c[2] + d[2] * r * habit.spread,
      ];
      const t0 = norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
      const u = norm(add(add(scl(t0, 0.8), scl(d, 0.6)), [0, 0.1, 0]));
      const tone = rng();
      const acc = rng() < 0.12;
      leaf(
        k.solid,
        q,
        u,
        perp(u),
        habit.leafLen,
        habit.leafWid,
        mix(g[0], g[1], tone),
        acc ? hex(0xc79a2c) : mix(g[1], g[2], tone),
        { hint: norm([d[0], d[1] + 0.4, d[2]]), droop: 0.02, fold: 0.1 },
        0.7 + 0.3 * clamp(d[1] + 0.5),
        k.winter ? 0.3 : 0,
      );
    }
  }
  if (berries) {
    const col = k.winter ? hex(0xb0222c) : v === 2 ? hex(0x8a2c48) : hex(0xb0222c);
    for (let i = 0; i < (k.winter ? 11 : 8); i++) {
      const c = spots[Math.floor(rng() * spots.length)];
      const d = norm([rng() - 0.5, rng() * 0.6, rng() - 0.5]);
      bead(
        k.gloss,
        [c[0] + d[0] * 0.3 * habit.spread, c[1] + d[1] * 0.25 * habit.height, c[2] + d[2] * 0.3 * habit.spread],
        0.036,
        col,
        1,
        0.6,
      );
    }
  }
  if (v === 3 && !k.winter) {
    for (let i = 0; i < 6; i++) {
      const c = spots[Math.floor(rng() * spots.length)];
      const d = norm([rng() - 0.5, 0.6, rng() - 0.5]);
      const q: Vec = [
        c[0] + d[0] * 0.3 * habit.spread,
        c[1] + d[1] * 0.26 * habit.height,
        c[2] + d[2] * 0.3 * habit.spread,
      ];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * 6.28;
        const u = norm([Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9]);
        leaf(k.solid, q, u, perp(u), 0.07, 0.05, hex(0xe8c8d0), hex(0xf6e6e6), { hint: [0, 1, 0] });
      }
    }
  }
  // twiggy stems at the foot
  for (let i = 0; i < 3; i++) {
    const a = rng() * 6.28;
    tube(
      k.solid,
      [
        [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1],
        [Math.cos(a) * 0.14, 0.18, Math.sin(a) * 0.14],
      ],
      [0.02, 0.014],
      flat(hex(0x4a382a)),
      { sides: 4 },
    );
  }
  k.env = 0.9;
}

// ---------------------------------------------------------------- hedge (tiles along X)
export function makeHedge(k: Kit, v: number, w: number, d: number): void {
  const rng = k.rng;
  const g = GREENS[v % 5];
  const W = Math.max(1, w);
  const D = Math.min(0.78, Math.max(0.6, d * 0.7));
  const nb = Math.max(2, Math.round(W * 2));
  const H = [0.78, 0.9, 0.7][v % 3];
  const lowerStem = flat(hex(0x4a382a));
  for (let i = 0; i < nb * 2; i++) {
    const x = -W / 2 + ((i + 0.5) / (nb * 2)) * W;
    tube(
      k.solid,
      [
        [x, 0, (rng() - 0.5) * 0.2],
        [x + (rng() - 0.5) * 0.05, 0.3, (rng() - 0.5) * 0.2],
      ],
      [0.022, 0.016],
      lowerStem,
      { sides: 4 },
    );
  }
  for (let i = 0; i < nb; i++) {
    const cx = -W / 2 + ((i + 0.5) / nb) * W;
    const rx = (W / nb) * 0.62;
    for (let row = 0; row < 2; row++) {
      const cy = ((0.34 + row * 0.22) * H) / 0.78 + (v === 2 ? Math.sin(i * 2.4) * 0.045 : 0);
      const cz = (row === 0 ? -1 : 1) * 0.04;
      blob(
        k.solid,
        cx,
        cy + 0.12,
        cz,
        rx,
        (0.3 * H) / 0.78,
        D * 0.55,
        (x, y, z, nx, ny, nz) => {
          const dd = Math.hypot((x - cx) / rx, (z - cz) / (D * 0.55)) / 1.1;
          let base = mix(g[0], g[1], 0.35 + 0.3 * fbm(x * 5, y * 5, z * 5));
          if (k.winter) base = snowed(base, x, y, z, ny, 0.5);
          return bake(base, nx, ny, nz, (0.6 + 0.4 * smooth(0.1, 1, dd)) * (0.65 + 0.35 * smooth(0.1, 0.8, y)));
        },
        { canopy: true, detail: 1, bump: 0.18, seed: i * 3 + row, sag: 0.1 },
      );
    }
    // leaf cards over the whole trimmed face
    for (let j = 0; j < 14; j++) {
      const a = rng() * 6.28;
      const top = rng() < 0.45;
      const q: Vec = top
        ? [cx + (rng() - 0.5) * rx * 1.6, H - 0.03 - rng() * 0.05, (rng() - 0.5) * D * 0.8]
        : [cx + (rng() - 0.5) * rx * 1.7, 0.25 + rng() * 0.45, Math.sign(Math.cos(a) + 0.2) * D * 0.5];
      const out: Vec = top ? [0, 1, 0] : [0, 0.2, Math.sign(q[2])];
      const u = norm(add(scl(norm([rng() - 0.5, 0.15, rng() - 0.5]), 0.8), scl(out, 0.4)));
      const tone = rng();
      const acc = rng() < 0.08;
      leaf(
        k.solid,
        q,
        u,
        perp(u),
        v === 1 ? 0.25 : 0.21,
        v === 1 ? 0.085 : v === 2 ? 0.17 : 0.14,
        mix(g[0], g[1], tone),
        acc ? hex(0xc79a2c) : mix(g[1], g[2], tone),
        { hint: norm([out[0], out[1] + 0.3, out[2]]), droop: 0.02, fold: 0.1 },
        0.78 + 0.22 * q[1],
        k.winter ? 0.3 : 0,
      );
    }
  }
  if (v === 4 || k.winter) {
    for (let i = 0; i < nb * 3; i++) {
      const x = -W / 2 + rng() * W;
      bead(k.gloss, [x, 0.4 + rng() * 0.4, (rng() < 0.5 ? -1 : 1) * D * 0.48], 0.03, hex(0xa81f2c), 1, 0.6);
    }
  }
  k.env = 0.78;
}

// ---------------------------------------------------------------- stems, flowers
function stem(k: Kit, base: Vec, top: Vec, bend: Vec, r: number, col: RGB): Vec[] {
  const mid = add(lerpV3(base, top, 0.55), bend);
  const p = curve([base, mid, top], 4);
  tube(
    k.solid,
    p,
    p.map((_q, i) => r * (1 - 0.3 * (i / (p.length - 1)))),
    flat(col, 1, k.winter ? 0.4 : 0, 0.3),
    { sides: 3 },
  );
  return p;
}
const lerpV3 = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

type Bloom = 'poppy' | 'cornflower' | 'buttercup' | 'cosmos' | 'daisy';
const BLOOMS: Record<
  Bloom,
  { n: number; len: number; wid: number; cols: [RGB, RGB]; centre: RGB; cup: number; stamen?: RGB }
> = {
  poppy: {
    n: 5,
    len: 0.12,
    wid: 0.13,
    cols: [hex(0xa81d22), hex(0xcc3a2c)],
    centre: hex(0x201418),
    cup: 0.55,
    stamen: hex(0x2a1c26),
  },
  cornflower: { n: 9, len: 0.1, wid: 0.045, cols: [hex(0x3f5fa8), hex(0x7a98d4)], centre: hex(0x4a2f6a), cup: 0.25 },
  buttercup: { n: 5, len: 0.095, wid: 0.1, cols: [hex(0xd09a1c), hex(0xf0cf48)], centre: hex(0xc86a18), cup: 0.6 },
  cosmos: { n: 8, len: 0.12, wid: 0.075, cols: [hex(0xb85a78), hex(0xe0a0b2)], centre: hex(0xd9a82c), cup: 0.2 },
  daisy: { n: 13, len: 0.1, wid: 0.035, cols: [hex(0xe6e0cc), hex(0xfaf6ea)], centre: hex(0xd89c1c), cup: 0.15 },
};

function bloomAt(k: Kit, kind: Bloom, c: Vec, face: Vec, scale: number): void {
  const b = BLOOMS[kind];
  const rng = k.rng;
  const f = norm(face);
  const s0 = perp(f);
  const s1 = cross(f, s0);
  const rot = rng() * 6.28;
  for (let i = 0; i < b.n; i++) {
    const a = rot + (i / b.n) * 6.2832;
    const rd = add(scl(s0, Math.cos(a)), scl(s1, Math.sin(a)));
    const u = norm(add(scl(rd, 1), scl(f, b.cup)));
    const t = 0.5 + 0.5 * rng();
    leaf(
      k.solid,
      c,
      u,
      norm(cross(u, f)),
      b.len * scale,
      b.wid * scale,
      mix(b.cols[0], b.cols[1], t * 0.5),
      mix(b.cols[0], b.cols[1], t),
      { hint: norm(add(f, [0, 0.4, 0])), fold: 0.1 },
      1.0,
      0,
    );
  }
  if (kind === 'poppy' || kind === 'cornflower') {
    // second inner ring
    for (let i = 0; i < Math.round(b.n * 0.8); i++) {
      const a = rot + 0.4 + (i / (b.n * 0.8)) * 6.2832;
      const rd = add(scl(s0, Math.cos(a)), scl(s1, Math.sin(a)));
      const u = norm(add(scl(rd, 0.7), scl(f, b.cup * 1.4)));
      leaf(
        k.solid,
        c,
        u,
        norm(cross(u, f)),
        b.len * scale * 0.78,
        b.wid * scale * 0.8,
        b.cols[0],
        mix(b.cols[0], b.cols[1], 0.6),
        { hint: norm(add(f, [0, 0.4, 0])), fold: 0.1 },
        0.9,
      );
    }
  }
  const cc = add(c, scl(f, 0.012 * scale));
  blob(k.gloss, cc[0], cc[1], cc[2], 0.032 * scale, 0.022 * scale, 0.032 * scale, flat(b.centre, 0.95), {
    detail: 1,
    bump: 0.15,
    cutY: -2,
  });
}

function basal(k: Kit, c: Vec, n: number, len: number, wid: number, col: [RGB, RGB]): void {
  const rng = k.rng;
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28;
    const u = norm([Math.cos(a), 0.45 + rng() * 0.35, Math.sin(a)]);
    leaf(
      k.solid,
      c,
      u,
      perp(u),
      len * (0.8 + rng() * 0.4),
      wid,
      col[0],
      col[1],
      { hint: [0, 1, 0.1], droop: 0.04, fold: 0.15 },
      0.8,
      k.winter ? 0.5 : 0,
    );
  }
}

function flowerCluster(k: Kit, kind: Bloom, spread: number, count: number, hMin: number, hMax: number): void {
  const rng = k.rng;
  const leafCol: [RGB, RGB] = [hex(0x34602c), hex(0x6a9a40)];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 6.28 + rng();
    const r = i === 0 ? 0.02 : spread * (0.4 + 0.6 * rng());
    const base: Vec = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const h = lerp(hMin, hMax, rng());
    const lean = norm([Math.cos(a), 0, Math.sin(a)]);
    const top: Vec = [base[0] + lean[0] * 0.07, h, base[2] + lean[2] * 0.07];
    stem(k, base, top, [lean[0] * 0.05, 0, lean[2] * 0.05], 0.013, hex(0x4a7a34));
    // a pair of leaves on the stem
    for (let l = 0; l < 2; l++) {
      const t = 0.25 + l * 0.2;
      const p = lerpV3(base, top, t);
      const u = norm([Math.cos(a + 2 + l * 3), 0.5, Math.sin(a + 2 + l * 3)]);
      leaf(
        k.solid,
        p,
        u,
        perp(u),
        0.17,
        0.045,
        leafCol[0],
        leafCol[1],
        { hint: [0, 1, 0], droop: 0.04 },
        0.85,
        k.winter ? 0.5 : 0,
      );
    }
    bloomAt(k, kind, top, [lean[0] * 0.5 + 0.25, 1, lean[2] * 0.5 + 0.45], 1 + rng() * 0.15);
    if (rng() < 0.5) {
      // a bud
      const bt: Vec = [base[0] - lean[0] * 0.08, h * 0.7, base[2] - lean[2] * 0.08];
      stem(k, base, bt, [0, 0, 0], 0.01, hex(0x4a7a34));
      blob(k.solid, bt[0], bt[1] + 0.02, bt[2], 0.022, 0.032, 0.022, flat(BLOOMS[kind].cols[0], 0.95), {
        detail: 0,
        bump: 0,
      });
    }
  }
  basal(k, [0, 0.01, 0], 5, 0.2, 0.06, leafCol);
}

const KIND_OF: Record<string, Bloom> = {
  flower_red: 'poppy',
  flower_blue: 'cornflower',
  flower_yellow: 'buttercup',
  flower_pink: 'cosmos',
  flower_white: 'daisy',
};
export function makeFlower(k: Kit, type: string, v: number): void {
  const kind = KIND_OF[type];
  flowerCluster(k, kind, 0.22 + 0.02 * (v % 3), 3 + (v % 2), 0.32, 0.5);
  k.env = 0.55;
}
const ORDER: Bloom[] = ['poppy', 'cornflower', 'buttercup', 'cosmos', 'daisy'];
export function makeLoneFlower(k: Kit, v: number): void {
  const kind = ORDER[v % 5];
  const rng = k.rng;
  flowerCluster(k, kind, 0.1, 1, 0.42, 0.52);
  // a few grass blades at the foot
  for (let i = 0; i < 4; i++)
    bladeAt(k, [(rng() - 0.5) * 0.25, 0, (rng() - 0.5) * 0.25], 0.22 + rng() * 0.12, rng() * 6.28);
  k.env = 0.55;
}

function bladeAt(k: Kit, b: Vec, h: number, a: number, col?: [RGB, RGB]): void {
  const out: Vec = [Math.cos(a), 0, Math.sin(a)];
  const bend = 0.1 + 0.12 * k.rng();
  const pts: Vec[] = [
    b,
    add(b, [out[0] * bend * 0.3, h * 0.5, out[2] * bend * 0.3]),
    add(b, [out[0] * bend * 1.2, h * 0.9, out[2] * bend * 1.2]),
    add(b, [out[0] * bend * 2.1, h * 0.95, out[2] * bend * 2.1]),
  ];
  const c = col ?? [hex(0x3c6a2c), hex(0x8aa83e)];
  ribbon(
    k.solid,
    pts,
    [0.016, 0.02, 0.012, 0.002],
    [-out[2], 0, out[0]],
    c[0],
    c[1],
    norm([out[0] * 0.3, 1, out[2] * 0.3]),
    0.85,
    k.winter ? 0.4 : 0,
  );
}

export function makeFlowerBed(k: Kit, v: number): void {
  const rng = k.rng;
  // low turned soil with a stone rim, then mixed planting
  const soil = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB =>
    bake(
      k.winter
        ? mix(hex(0x4a3a2c), hex(0xe9eff5), 0.55 * smooth(0.3, 0.9, ny))
        : mix(hex(0x3f2d20), hex(0x5a4330), 0.5 + 0.5 * fbm(x * 12, y * 12, z * 12)),
      nx,
      ny,
      nz,
      0.9,
    );
  blob(k.solid, 0, 0.02, 0, 0.44, 0.07, 0.4, soil, { detail: 2, bump: 0.08, seed: v, cutY: -0.1 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.2832;
    const rr = 0.44;
    blob(
      k.solid,
      Math.cos(a) * rr,
      0.035,
      Math.sin(a) * rr * 0.92,
      0.075,
      0.05,
      0.065,
      (x, y, z, nx, ny, nz) =>
        bake(
          k.winter
            ? mix(hex(0x8a847a), hex(0xe9eff5), 0.5 * smooth(0.4, 0.9, ny))
            : mix(hex(0x8a8274), hex(0xb0a690), 0.5 + 0.5 * fbm(x * 15, y * 15, z * 15)),
          nx,
          ny,
          nz,
          0.92,
        ),
      { detail: 0, bump: 0.2, seed: i },
    );
  }
  const kinds: Bloom[] = [ORDER[v % 5], ORDER[(v + 1) % 5], ORDER[(v + 2) % 5], ORDER[(v + 3) % 5]];
  const count = k.winter ? 4 : 11;
  const leafCol: [RGB, RGB] = [hex(0x34602c), hex(0x6a9a40)];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 6.28 * 1.6 + rng() * 0.4;
    const r = 0.05 + 0.3 * Math.sqrt(i / count);
    const base: Vec = [Math.cos(a) * r, 0.04, Math.sin(a) * r * 0.9];
    const top: Vec = [base[0] * 1.03, 0.22 + rng() * 0.18, base[2] * 1.03];
    stem(k, base, top, [0, 0, 0], 0.011, hex(0x4a7a34));
    const u = norm([Math.cos(a + 1.5), 0.5, Math.sin(a + 1.5)]);
    leaf(
      k.solid,
      lerpV3(base, top, 0.3),
      u,
      perp(u),
      0.13,
      0.04,
      leafCol[0],
      leafCol[1],
      { hint: [0, 1, 0], droop: 0.03 },
      0.85,
      k.winter ? 0.5 : 0,
    );
    bloomAt(k, kinds[i % 4], top, [0.2, 1, 0.5], 0.8);
  }
  if (k.winter) {
    // hardy green tufts so the bed is not empty
    basal(k, [0.1, 0.04, 0.05], 5, 0.18, 0.06, [hex(0x2c4a2a), hex(0x4f7a3c)]);
    basal(k, [-0.2, 0.04, -0.1], 5, 0.16, 0.06, [hex(0x2c4a2a), hex(0x4f7a3c)]);
  } else {
    basal(k, [0.05, 0.04, 0.0], 6, 0.2, 0.06, leafCol);
  }
  k.env = 0.5;
}

export function makeGrassTuft(k: Kit, v: number): void {
  const rng = k.rng;
  const dry = v === 3 || (k.winter && v % 2 === 0);
  const cols: [RGB, RGB] = dry ? [hex(0x7a6a34), hex(0xc4aa5a)] : [hex(0x35602a), hex(0x93b04a)];
  const n = [15, 12, 18, 11, 16][v % 5];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 * 2.3 + rng();
    const r = 0.03 + rng() * (v === 2 ? 0.18 : 0.12);
    bladeAt(
      k,
      [Math.cos(a) * r, 0, Math.sin(a) * r],
      (0.2 + rng() * 0.2) * [1, 1.35, 0.72, 1.15, 0.9][v % 5],
      a + (v === 4 ? 0.8 : 0),
      rng() < 0.2 ? [cols[0], mix(cols[1], hex(0xd8c06a), 0.6)] : cols,
    );
  }
  k.env = 0.4;
}

export function makeFern(k: Kit, v: number): void {
  const rng = k.rng;
  const n = [8, 6, 10, 7, 9][v % 5];
  const g = GREENS[(v + 1) % 5];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832 + rng() * 0.4;
    const out: Vec = [Math.cos(a), 0, Math.sin(a)];
    const side: Vec = [-out[2], 0, out[0]];
    const L = (0.55 + rng() * 0.2) * [1, 0.78, 1.08, 0.88, 0.96][v % 5];
    const rise = (0.45 + rng() * 0.3) * [1, 1.45, 0.72, 1.1, 0.9][v % 5];
    const pts: Vec[] = [];
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      pts.push([out[0] * L * t * 0.9, 0.02 + rise * Math.sin(t * 2.0) * 0.5 - L * 0.3 * t * t, out[2] * L * t * 0.9]);
    }
    tube(
      k.solid,
      pts,
      pts.map((_q, j) => 0.012 * (1 - j / 6) + 0.003),
      flat(hex(0x4a6a2c)),
      { sides: 3, tip: true },
    );
    for (let j = 1; j < 6; j++) {
      const t = j / 6;
      const q = pts[j];
      const tan = norm(sub(pts[j + 1] ?? pts[j], pts[j - 1]));
      const ll = 0.2 * Math.sin(Math.PI * (0.1 + 0.9 * t) * 0.95) + 0.05;
      for (const sg of [-1, 1]) {
        const d = norm(add(add(scl(tan, 0.35), scl(side, sg)), [0, -0.15, 0]));
        leaf(
          k.solid,
          q,
          d,
          norm([-d[2], 0.3, d[0]]),
          ll,
          [0.075, 0.05, 0.085, 0.065, 0.055][v % 5],
          mix(g[0], g[1], 0.5),
          mix(g[1], g[2], t),
          { hint: [0, 1, 0.1], droop: 0.03, fold: 0.1 },
          0.75 + 0.25 * t,
          k.winter ? 0.4 : 0,
        );
      }
    }
  }
  k.env = 0.6;
}

/** A narrow blade that tapers to a point. Two triangles a step, one at the tip. */
function reedBlade(p: Part, pts: Vec[], widths: number[], side: Vec, base: RGB, tip: RGB, ao: number, snow: number) {
  const n = pts.length - 1;
  const normal = norm(cross(side, sub(pts[n], pts[0])));
  // Mostly upward light, leaning to the face of the blade, so neighbours differ.
  const lit = norm([normal[0] * 0.45, 1, normal[2] * 0.45]);
  const flip = dot(cross(sub(pts[1], pts[0]), side), lit) > 0;
  const put = (q: Vec, i: number): number => {
    let c = mix(base, tip, (i / n) ** 1.4);
    if (snow > 0) c = snowed(c, q[0], q[1], q[2], lit[1], snow * (i / n));
    const cc = bake(c, lit[0], lit[1], lit[2], ao * (0.66 + 0.34 * smooth(0, 0.5, q[1])));
    return p.v(q[0], q[1], q[2], lit[0], lit[1], lit[2], cc);
  };
  let prev: number[] = [];
  for (let i = 0; i < n; i++) {
    const w = widths[i];
    const cur = [put(add(pts[i], scl(side, w)), i), put(sub(pts[i], scl(side, w)), i)];
    if (i > 0) {
      if (flip) p.quad(prev[0], prev[1], cur[1], cur[0]);
      else p.quad(prev[0], cur[0], cur[1], prev[1]);
    }
    prev = cur;
  }
  const end = put(pts[n], n);
  if (flip) p.tri(prev[0], prev[1], end);
  else p.tri(prev[0], end, prev[1]);
}

export function makeReeds(k: Kit, v: number): void {
  const rng = k.rng;
  const light = k.solid.compact;
  const cols: [RGB, RGB][] = [
    [hex(0x2f4a22), hex(0x6e9038)],
    [hex(0x44602a), hex(0x93a64a)],
    [hex(0x586a2c), hex(0xb4b056)],
    [hex(0x3a5630), hex(0x7ea050)],
    [hex(0x6e6232), hex(0xceb068)],
  ];
  const n = (light ? 44 : 62) + ((v * 3) % 5);
  const wind = v * 1.3;
  for (let i = 0; i < n; i++) {
    // A golden-angle spiral fills the clump without rows or bare wedges.
    const a = i * 2.4 + v + rng() * 0.8;
    const edge = Math.sqrt((i + 0.5) / n);
    const r = edge * (0.25 + rng() * 0.09);
    const b: Vec = [Math.cos(a) * r, -0.02, Math.sin(a) * r];
    const h = lerp(1.45, 0.72, edge) * (0.72 + rng() * 0.45);
    // Outer blades fan away from the middle, and all of them give a little to one wind.
    const lx = Math.cos(a) * (0.08 + 0.3 * edge * rng()) + Math.cos(wind) * 0.1;
    const lz = Math.sin(a) * (0.08 + 0.3 * edge * rng()) + Math.sin(wind) * 0.1;
    const kink = i % 11 === 6 ? 0.45 : 0.04 + rng() * 0.16;
    const at = (t: number): Vec => [
      b[0] + lx * h * t * t * 1.15,
      b[1] + h * (t - kink * t ** 4),
      b[2] + lz * h * t * t * 1.15,
    ];
    const ts = light ? [0, 0.42, 0.74, 1] : [0, 0.3, 0.57, 0.8, 1];
    const w = 0.016 + rng() * 0.013;
    const turn = a + Math.PI / 2 + (rng() - 0.5) * 1.6;
    const c = cols[i % 9 === 4 ? 4 : (i + v) % 4];
    reedBlade(
      k.solid,
      ts.map(at),
      ts.map((t) => w * (t < 0.3 ? 0.8 + t * 0.67 : 1 - ((t - 0.3) / 0.7) ** 2 * 0.75)),
      [Math.cos(turn), 0, Math.sin(turn)],
      c[0],
      c[1],
      0.82 + 0.22 * rng(),
      k.winter ? 0.38 : 0,
    );
  }
  // bulrush heads: rounded brown spikes with a thin dry tip
  const heads = 4 + (v % 2);
  const brown = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
    const fur = mix(hex(0x4c2a16), hex(0x8a582e), 0.5 + 0.5 * fbm(x * 30, y * 30, z * 30));
    return bake(k.winter ? snowed(fur, x, y, z, ny, 0.8) : fur, nx, ny, nz, 0.95);
  };
  for (let i = 0; i < heads; i++) {
    const a = i * 2.4 + v * 1.9;
    const r = 0.05 + rng() * 0.13;
    const b: Vec = [Math.cos(a) * r, -0.02, Math.sin(a) * r];
    const h = 0.98 + rng() * 0.42;
    const sway = 0.08 + rng() * 0.2;
    const top = add(b, [Math.cos(a) * sway, h, Math.sin(a) * sway]);
    const sp = curve([b, add(b, [Math.cos(a) * sway * 0.2, h * 0.55, Math.sin(a) * sway * 0.2]), top], 3);
    tube(
      k.solid,
      sp,
      sp.map((_q, j) => 0.015 - j * 0.0018),
      flat(hex(0x84943e)),
      { sides: 3 },
    );
    const axis = norm(sub(top, sp[2]));
    const up = (d: number): Vec => add(top, scl(axis, d));
    const long = 0.2 + rng() * 0.08;
    tube(k.solid, [up(-0.02), up(0.012), up(long - 0.03), up(long)], [0.012, 0.038, 0.037, 0.01], brown, {
      sides: 6,
    });
    tube(k.solid, [up(long - 0.01), up(long + 0.14 + rng() * 0.08)], [0.011, 0.002], flat(hex(0xb09a52)), {
      sides: 3,
    });
  }
  k.env = 1.5;
}

export function makeLily(k: Kit, v: number): void {
  const rng = k.rng;
  const pads = 3 + (v % 2);
  const padCol: [RGB, RGB] = [hex(0x2f5a32), hex(0x5a8e44)];
  for (let p = 0; p < pads; p++) {
    const a = (p / pads) * 6.28 + rng();
    const r = p === 0 ? 0.05 : 0.22 + rng() * 0.15;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r * 0.9;
    const R = 0.17 + rng() * 0.07;
    const notch = rng() * 6.28;
    const seg = 14;
    const y = 0.025 + 0.004 * p;
    const col = (x: number, z: number): RGB =>
      mix(
        padCol[0],
        padCol[1],
        clamp(0.55 + 0.5 * fbm(x * 8, 0, z * 8) + (0.4 - Math.hypot(x - cx, z - cz) * 1.6) * 0.3),
      );
    const centre = k.solid.v(cx, y + 0.012, cz, 0, 1, 0, bake(col(cx, cz), 0, 1, 0, 1));
    const ring: number[] = [];
    for (let s = 0; s < seg; s++) {
      const ang = notch + 0.35 + (s / (seg - 1)) * (6.2832 - 0.7);
      const x = cx + Math.cos(ang) * R;
      const z = cz + Math.sin(ang) * R;
      ring.push(k.solid.v(x, y + 0.03 * 0 + 0.018, z, 0, 1, 0, bake(col(x, z), 0, 1, 0, 0.9)));
    }
    for (let s = 0; s < seg - 1; s++) k.solid.tri(centre, ring[s + 1], ring[s]);
  }
  // blossom
  const fc: Vec = [0.04 + 0.1 * Math.cos(v), 0.05, 0.03 + 0.1 * Math.sin(v)];
  const pink = v % 2 === 0 ? [hex(0xd69aae), hex(0xf6e4e4)] : [hex(0xe8e4d4), hex(0xfaf6ea)];
  if (!k.winter) {
    for (let ring = 0; ring < 2; ring++) {
      const n = ring === 0 ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832 + ring * 0.4;
        const u = norm([Math.cos(a) * (1 - ring * 0.35), 0.35 + ring * 0.8, Math.sin(a) * (1 - ring * 0.35)]);
        leaf(
          k.solid,
          fc,
          u,
          norm([-u[2], 0, u[0]]),
          0.12 - ring * 0.02,
          0.05,
          pink[0],
          pink[1],
          { hint: [0, 1, 0.1], fold: 0.1 },
          1.0,
        );
      }
    }
    blob(k.gloss, fc[0], fc[1] + 0.03, fc[2], 0.025, 0.02, 0.025, flat(hex(0xe0b030), 0.95), {
      detail: 1,
      bump: 0.1,
      cutY: -1,
    });
  }
  k.env = 0.1;
}

export function makeSunflower(k: Kit, v: number): void {
  const rng = k.rng;
  const H = 1.25 + 0.15 * (v % 3);
  const top: Vec = [0.08, H, 0.06];
  const sp = curve([[0, 0, 0], [-0.03, H * 0.5, 0.02], [0.0, H * 0.85, 0.05], top], 8);
  tube(
    k.solid,
    sp,
    sp.map((_q, i) => 0.032 * (1 - 0.35 * (i / 8))),
    (x, y, z, nx, ny, nz) =>
      bake(mix(hex(0x4a6a2a), hex(0x6f8a3a), 0.5 + 0.5 * fbm(x * 20, y * 4, z * 20)), nx, ny, nz, 0.75 + 0.25 * y),
    { sides: 5, ridge: 0.1 },
  );
  // broad leaves
  for (let i = 0; i < 5; i++) {
    const t = 0.15 + i * 0.14;
    const q = sp[Math.round(t * 8)];
    const a = i * 2.4 + v;
    const u = norm([Math.cos(a), 0.35 - i * 0.04, Math.sin(a)]);
    leaf(
      k.solid,
      q,
      u,
      perp(u),
      0.4 - i * 0.03,
      0.3,
      hex(0x2f5a28),
      hex(0x5a8a36),
      { hint: [0, 1, 0.15], droop: 0.1, fold: 0.15 },
      0.85,
      0,
    );
  }
  const f = norm([0.45, 0.35, 0.82]);
  const s0 = perp(f);
  const s1 = cross(f, s0);
  // sepals behind, petals in two rings
  for (let ring = 0; ring < 2; ring++) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + ring * 0.22;
      const rd = add(scl(s0, Math.cos(a)), scl(s1, Math.sin(a)));
      const u = norm(add(scl(rd, 1), scl(f, 0.12 + ring * 0.2)));
      const t = rng();
      leaf(
        k.solid,
        add(top, scl(f, -0.01 * ring)),
        u,
        norm(cross(u, f)),
        0.22 - ring * 0.03,
        0.075,
        mix(hex(0xc98a10), hex(0xe2a712), t),
        mix(hex(0xe2a712), hex(0xf0c640), t),
        { hint: norm(add(f, [0, 0.3, 0])), fold: 0.1 },
        0.9 + ring * 0.08,
      );
    }
  }
  // seed disc: lumpy dome, spiral-ish tones
  blob(
    k.solid,
    top[0] + f[0] * 0.02,
    top[1] + f[1] * 0.02,
    top[2] + f[2] * 0.02,
    0.13,
    0.05,
    0.13,
    (x, y, z, nx, ny, nz) => {
      const r = Math.hypot(x - top[0], y - top[1], z - top[2]);
      const sp2 = Math.sin(Math.atan2(z - top[2], x - top[0]) * 11 + r * 90);
      const c = mix(hex(0x3a2418), hex(0x6a4624), smooth(-0.5, 1, sp2) * 0.6 + smooth(0.0, 0.12, r) * 0.2);
      return bake(c, nx, ny, nz, 0.95);
    },
    { detail: 2, bump: 0.05, seed: v },
  );
  k.env = H + 0.2;
}

export function makeMushroom(k: Kit, v: number): void {
  const rng = k.rng;
  const n = 5 + (v % 2);
  for (let i = 0; i < n; i++) {
    const a = i * 2.3 + v;
    const r = i === 0 ? 0 : 0.14 + rng() * 0.14;
    const b: Vec = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const big = i === 0 ? 1 : 0.5 + rng() * 0.35;
    const h = 0.17 * big + 0.04;
    const red = i % 3 !== 2;
    const capR = (red ? 0.11 : 0.085) * big + 0.025;
    const lean: Vec = [(rng() - 0.5) * 0.05, 0, (rng() - 0.5) * 0.05];
    const top: Vec = [b[0] + lean[0], h, b[2] + lean[2]];
    const sp = curve([b, add(b, [lean[0] * 0.3, h * 0.5, lean[2] * 0.3]), top], 3);
    tube(
      k.solid,
      sp,
      [0.028 * big + 0.01, 0.022 * big + 0.008, 0.02 * big + 0.007, 0.02 * big + 0.007],
      (_x, y, _z, nx, ny, nz) =>
        bake(mix(hex(0xe8dec6), hex(0xc4b898), smooth(0.2, 0, y)), nx, ny, nz, 0.8 + 0.2 * smooth(0, h, y)),
      { sides: 6 },
    );
    blob(
      k.solid,
      top[0],
      top[1] + 0.01,
      top[2],
      capR,
      capR * 0.62,
      capR,
      (x, y, z, nx, ny, nz) => {
        if (red) {
          const spot = Math.abs(fbm(x * 55, y * 55, z * 55)) > 0.62 && ny > 0.3;
          const c = spot ? hex(0xf0e6cc) : mix(hex(0x9a1c24), hex(0xc02e2a), smooth(0.2, 1, ny));
          return bake(k.winter && ny > 0.5 ? mix(c, hex(0xe9eff5), 0.5) : c, nx, ny, nz, 0.95);
        }
        return bake(mix(hex(0x7a5232), hex(0xa27a4c), smooth(0.2, 1, ny)), nx, ny, nz, 0.95);
      },
      { detail: k.constrained ? 0 : 2, bump: 0.04, seed: i, cutY: 0.0 },
    );
    if (k.constrained) continue;
    // pale gill skirt under the cap
    blob(k.solid, top[0], top[1] + 0.005, top[2], capR * 0.92, 0.012, capR * 0.92, flat(hex(0xd8ccb0), 0.7), {
      detail: 1,
      bump: 0,
    });
  }
  basal(k, [0, 0.0, 0], 4, 0.14, 0.05, [hex(0x3c5a28), hex(0x6a8a3c)]);
  blob(
    k.solid,
    0.05,
    0.015,
    0.02,
    0.26,
    0.03,
    0.22,
    (x, y, z, nx, ny, nz) =>
      bake(mix(hex(0x4a6a2a), hex(0x7a9a3c), 0.5 + 0.5 * fbm(x * 12, y * 12, z * 12)), nx, ny, nz, 0.85),
    { detail: k.constrained ? 0 : 1, bump: 0.3, cutY: -0.1 },
  );
  k.env = 0.3;
}

export function makeWheat(k: Kit, _v: number): void {
  const rng = k.rng;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28;
    const r = Math.sqrt(rng()) * 0.3;
    const b: Vec = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const h = 0.75 + rng() * 0.3;
    const la = rng() * 6.28;
    const bend = 0.04 + rng() * 0.14;
    const top: Vec = [b[0] + Math.cos(la) * bend, h, b[2] + Math.sin(la) * bend];
    const sp = curve([b, add(b, [Math.cos(la) * bend * 0.1, h * 0.5, Math.sin(la) * bend * 0.1]), top], 4);
    const straw = mix(hex(0xa88a3c), hex(0xd2b45a), rng());
    tube(
      k.solid,
      sp,
      sp.map(() => 0.009),
      flat(straw, 0.9),
      { sides: 3 },
    );
    // ear: grain pairs
    const dir = norm([Math.cos(la) * 0.4, 1, Math.sin(la) * 0.4]);
    const side = perp(dir);
    const ear = mix(hex(0xc29a38), hex(0xe2c460), rng());
    for (let g = 0; g < 5; g++) {
      const q = add(top, scl(dir, g * 0.032));
      for (const sg of [-1, 1]) {
        const u = norm(add(scl(dir, 0.8), scl(side, 0.35 * sg)));
        leaf(
          k.solid,
          q,
          u,
          norm(cross(u, side)),
          0.09,
          0.02,
          ear,
          mix(ear, hex(0xf0dc90), 0.5),
          { hint: [0, 1, 0.2], fold: 0.1 },
          1.0,
        );
      }
    }
    const tip = add(top, scl(dir, 0.17));
    tube(
      k.solid,
      [add(top, scl(dir, 0.1)), tip, add(tip, scl(dir, 0.12))],
      [0.004, 0.003, 0.001],
      flat(hex(0xdcc678), 1),
      { sides: 3, tip: true },
    );
    if (i < 8) {
      const bb: Vec = sp[1];
      const u = norm([Math.cos(a + 1.5), 0.5, Math.sin(a + 1.5)]);
      leaf(k.solid, bb, u, perp(u), 0.3, 0.03, hex(0x8a8a3a), hex(0xc4b058), { hint: [0, 1, 0.1], droop: 0.1 });
    }
  }
  k.env = 1.1;
}

export function makePumpkin(k: Kit, v: number): void {
  const rng = k.rng;
  const dims: [number, number, number, number][] = [
    [0, 0, 0.3, 0.26],
    [0.34, 0.12, 0.16, 0.13],
  ];
  const ribs = 10;
  for (let pI = 0; pI < dims.length; pI++) {
    const [cx, cz, R, H] = dims[pI];
    const rings = 8;
    const seg = ribs * 2;
    const ids: number[][] = [];
    for (let j = 0; j <= rings; j++) {
      const lat = -Math.PI / 2 + (j / rings) * Math.PI;
      const row: number[] = [];
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * 6.2832;
        const rib = 1 + 0.09 * Math.cos(a * ribs);
        const rr = Math.cos(lat) * R * rib * (lat < -1.2 ? 0.9 : 1);
        let y = H + Math.sin(lat) * H * 0.95;
        if (j === rings) y -= 0.05;
        const x = cx + Math.cos(a) * rr;
        const z = cz + Math.sin(a) * rr;
        const nx = Math.cos(a) * Math.cos(lat);
        const ny = Math.sin(lat);
        const nz = Math.sin(a) * Math.cos(lat);
        const ribShade = 1.0 + 0.14 * Math.cos(a * ribs);
        const base = mix(hex(0xd0651c), hex(0xee9238), clamp(0.5 + 0.5 * Math.cos(a * ribs)) * 0.7 + (pI ? 0.2 : 0));
        const c = k.winter ? mix(base, hex(0x8a5a3a), 0.2) : base;
        const col = bake(c, nx, ny, nz, ribShade * (0.7 + 0.3 * smooth(-1, 1, Math.sin(lat))));
        row.push(k.gloss.v(x, Math.max(0.005, y), z, nx, ny, nz, col));
      }
      ids.push(row);
    }
    for (let j = 0; j < rings; j++) {
      for (let s = 0; s < seg; s++) {
        k.gloss.tri(ids[j][s], ids[j][s + 1], ids[j + 1][s + 1]);
        k.gloss.tri(ids[j][s], ids[j + 1][s + 1], ids[j + 1][s]);
      }
    }
    // stem
    const st: Vec[] = [
      [cx, H * 1.9, cz],
      [cx + 0.02, H * 2.1, cz + 0.01],
      [cx + 0.07, H * 2.3, cz + 0.03],
    ];
    tube(
      k.solid,
      [[cx, H * 1.85, cz], ...st],
      [0.05 * R * 3, 0.04 * R * 3, 0.035 * R * 3, 0.03 * R * 3],
      (x, y, z, nx, ny, nz) =>
        bake(mix(hex(0x4a5a2a), hex(0x7a6a3a), smooth(0, 1, fbm(x * 30, y * 30, z * 30))), nx, ny, nz, 0.9),
      { sides: 5, tip: true, ridge: 0.15 },
    );
  }
  // vine with big lobed leaves and tendrils
  const vine = curve(
    [
      [0.1, 0.52, -0.1],
      [-0.2, 0.2, -0.3],
      [-0.5, 0.05, -0.25],
      [-0.45, 0.03, 0.15],
      [-0.3, 0.03, 0.4],
    ],
    10,
  );
  tube(
    k.solid,
    vine,
    vine.map((_q, i) => 0.02 * (1 - i / 11) + 0.006),
    flat(hex(0x4a6a2a)),
    { sides: 4, tip: true },
  );
  for (let i = 0; i < 4; i++) {
    const q = vine[2 + i * 2];
    const a = i * 2.1 + v;
    const u = norm([Math.cos(a), 0.25, Math.sin(a)]);
    leaf(
      k.solid,
      add(q, [0, 0.0, 0]),
      u,
      perp(u),
      0.36,
      0.34,
      hex(0x2c5a2a),
      hex(0x5a8e3a),
      { hint: [0, 1, 0.15], droop: 0.04, fold: 0.1 },
      0.85,
      k.winter ? 0.4 : 0,
    );
    leaf(
      k.solid,
      q,
      norm([-u[2], 0.2, u[0]]),
      u,
      0.26,
      0.24,
      hex(0x2c5a2a),
      hex(0x4a7a34),
      { hint: [0, 1, 0.15], droop: 0.03 },
      0.8,
    );
  }
  void rng;
  void hash2;
  k.env = 0.7;
}
