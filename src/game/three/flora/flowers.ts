// Flowers, the flower bed and the sunflower.
import {
  add,
  bake,
  blob,
  cross,
  curve,
  fbm,
  flat,
  hex,
  type Kit,
  lerp,
  leaf,
  mix,
  norm,
  perp,
  type RGB,
  scl,
  smooth,
  tube,
  type Vec,
} from './kit.ts';
import { stem, lerpV3, basal, bladeAt } from './shared.ts';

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
