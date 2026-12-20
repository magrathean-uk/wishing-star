// The greenhouse and its cousins: benches, seed trays, pots, a watering can.
import { hash2 } from '../../../core/cond.ts';
import { type Craft, type Ctx, type Maker, P, tone, type V3 } from './kit.ts';

const POT: [number, number][] = [
  [0.001, 0],
  [0.36, 0],
  [0.4, 0.03],
  [0.47, 0.5],
  [0.52, 0.8],
  [0.6, 0.83],
  [0.62, 0.9],
  [0.62, 1],
  [0.58, 1.03],
  [0.5, 1],
  [0.49, 0.93],
  [0.001, 0.93],
];

/** Terracotta pot; s is the pot's height. Returns the soil line height. */
export function clayPot(
  m: Craft,
  x: number,
  y: number,
  z: number,
  s: number,
  c = P.clay,
  seed = 1,
  band = true,
  seg = 14,
): number {
  m.lathe(c, POT.map((p) => [p[0] * s * 0.62, p[1] * s]) as [number, number][], x, y, z, {
    seg,
    shade: [0.72, 1.06],
  });
  m.col(tone(0x3b2a20, 0.2, seed), x, y + s * 0.86, z, s * 0.28, s * 0.29, s * 0.03, 12);
  if (band) {
    // painted ring under the rim and a chalky bloom of old watering
    m.hoop(P.cream, x, y + s * 0.77, z, s * 0.325, s * 0.012, undefined, 12);
    m.lathe(
      mix2(c),
      [
        [s * 0.33, s * 0.55],
        [s * 0.325, s * 0.56],
        [s * 0.3, s * 0.3],
        [s * 0.295, s * 0.3],
      ],
      x,
      y,
      z,
      { seg: 12 },
    );
  }
  return y + s * 0.88;
}
function mix2(c: number): number {
  return tone(c, 0.02, 3) + 0x060402;
}

type Kind = 'fern' | 'geranium' | 'herb' | 'tulip' | 'ivy' | 'sprout' | 'thrift';

/** Planting of a pot, rooted at (x, y, z). */
export function plant(
  m: Craft,
  kind: Kind,
  x: number,
  y: number,
  z: number,
  k: number,
  seed: number,
  bloom = P.berry,
): void {
  const dark = P.pineGreen;
  switch (kind) {
    case 'fern':
      m.tuft(P.leaf, x, y, z, 9, 0.34 * k, 0.95, seed, tone(dark, 0.1, seed), 0.15 * k);
      m.tuft(P.moss, x, y, z, 4, 0.22 * k, 0.55, seed + 3, P.leaf, 0.12 * k);
      break;
    case 'geranium': {
      m.tuft(tone(P.leaf, 0.1, seed), x, y, z, 9, 0.22 * k, 0.45, seed, dark, 0.2 * k);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.9 + seed;
        const r = 0.05 * k * (1 + (i % 2));
        const hx = x + Math.sin(a) * r;
        const hz = z + Math.cos(a) * r;
        const hy = y + 0.19 * k + (i % 3) * 0.04 * k;
        m.limb(P.moss, [x, y + 0.02, z], [hx, hy, hz], 0.007 * k, 0.005 * k, 5);
        for (let j = 0; j < 5; j++) {
          const b = (j / 5) * Math.PI * 2;
          m.blob(
            tone(bloom, 0.1, seed, j + i),
            hx + Math.sin(b) * 0.034 * k,
            hy + 0.012 * k,
            hz + Math.cos(b) * 0.034 * k,
            0.028 * k,
            0.02 * k,
            0.028 * k,
          );
        }
        m.blob(P.mustard, hx, hy + 0.025 * k, hz, 0.014 * k);
      }
      break;
    }
    case 'herb':
      for (let i = 0; i < 14; i++) {
        const a = hash2(i, seed, 1) * 6.28;
        const r = hash2(i, seed, 2) * 0.07 * k;
        const tip: V3 = [
          x + Math.sin(a) * (r + 0.07 * k),
          y + (0.2 + hash2(i, seed, 3) * 0.13) * k,
          z + Math.cos(a) * (r + 0.07 * k),
        ];
        m.limb(
          tone(P.sage, 0.15, seed, i),
          [x + Math.sin(a) * r * 0.3, y, z + Math.cos(a) * r * 0.3],
          tip,
          0.008 * k,
          0.004 * k,
          4,
        );
        for (let j = 0; j < 3; j++) {
          const t = 0.45 + j * 0.25;
          m.blob(
            tone(P.sage, 0.14, seed, i * 3 + j),
            x + (tip[0] - x) * t,
            y + (tip[1] - y) * t,
            z + (tip[2] - z) * t,
            0.03 * k,
            0.012 * k,
            0.03 * k,
            [0, a, 0.3],
          );
        }
      }
      break;
    case 'tulip':
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + seed;
        const r = 0.04 * k;
        const hx = x + Math.sin(a) * r;
        const hz = z + Math.cos(a) * r;
        const hy = y + (0.27 + (i % 3) * 0.05) * k;
        m.tube(
          P.moss,
          [
            [x, y, z],
            [x + (hx - x) * 0.3, y + hy * 0.001 + 0.13 * k, z + (hz - z) * 0.3],
            [hx, hy, hz],
          ],
          0.0065 * k,
          { seg: 6, radial: 4 },
        );
        const c = [P.berry, P.mustard, 0xd6735c, P.berryDark, P.cream][i]!;
        m.blob(c, hx, hy + 0.025 * k, hz, 0.026 * k, 0.04 * k, 0.026 * k);
        m.blob(tone(c, 0.1, i), hx, hy + 0.05 * k, hz, 0.012 * k, 0.025 * k, 0.012 * k);
      }
      m.tuft(P.leaf, x, y, z, 6, 0.26 * k, 0.8, seed, P.moss, 0.07 * k);
      break;
    case 'ivy': {
      m.tuft(P.pineGreen, x, y, z, 6, 0.2 * k, 0.6, seed, P.leaf, 0.12 * k);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + seed;
        const p: V3[] = [
          [x, y, z],
          [x + Math.sin(a) * 0.1 * k, y + 0.08 * k, z + Math.cos(a) * 0.1 * k],
          [x + Math.sin(a) * 0.17 * k, y - 0.03 * k, z + Math.cos(a) * 0.17 * k],
          [x + Math.sin(a) * 0.19 * k, y - 0.1 * k, z + Math.cos(a) * 0.19 * k],
        ];
        m.tube(P.moss, p, 0.006 * k, { seg: 8, radial: 4 });
        for (let j = 1; j < 4; j++)
          m.leaf(tone(P.leaf, 0.15, seed, i * 4 + j), p[j]![0], p[j]![1], p[j]![2], 0.07 * k, 0.07 * k, [
            Math.PI * 0.6,
            a + 1.5,
            0,
          ]);
      }
      break;
    }
    case 'sprout':
      m.limb(P.moss, [x, y, z], [x + 0.005, y + 0.15 * k, z], 0.011 * k, 0.007 * k, 6);
      m.blob(P.leaf, x - 0.05 * k, y + 0.16 * k, z, 0.055 * k, 0.012 * k, 0.04 * k, [0, 0, 0.35]);
      m.blob(tone(P.leaf, 0.1, 2), x + 0.055 * k, y + 0.17 * k, z, 0.055 * k, 0.012 * k, 0.04 * k, [0, 0, -0.35]);
      m.leaf(P.sage, x + 0.005, y + 0.15 * k, z, 0.09 * k, 0.05 * k, [-1.2, 0.3, 0]);
      m.leaf(P.moss, x + 0.005, y + 0.15 * k, z, 0.07 * k, 0.04 * k, [-1.1, 3.5, 0]);
      break;
    case 'thrift':
      m.tuft(P.sage, x, y, z, 14, 0.15 * k, 0.5, seed, P.moss, 0.03 * k);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.1 + seed;
        const hx = x + Math.sin(a) * 0.075 * k;
        const hz = z + Math.cos(a) * 0.075 * k;
        const hy = y + (0.17 + (i % 3) * 0.03) * k;
        m.limb(P.moss, [x, y + 0.03, z], [hx, hy, hz], 0.005 * k, 0.004 * k, 4);
        m.blob(tone(0xd78a8e, 0.1, i), hx, hy + 0.012 * k, hz, 0.026 * k, 0.022 * k, 0.026 * k);
      }
      break;
  }
}

function trowel(m: Craft, x: number, y: number, z: number, yaw: number): void {
  const t = m.slab(P.oakDark, 0, 0, 0, 0.034, 0.03, 0.12);
  t.position.set(x, y + 0.02, z);
  t.rotation.y = yaw;
  const blade = m.slab(0x8d9296, 0, 0, 0, 0.05, 0.008, 0.12);
  blade.position.set(x + Math.sin(yaw) * 0.12, y + 0.014, z + Math.cos(yaw) * 0.12);
  blade.rotation.y = yaw;
  const ferrule = m.slab(P.brass, 0, 0, 0, 0.026, 0.026, 0.03);
  ferrule.position.set(x + Math.sin(yaw) * 0.065, y + 0.02, z + Math.cos(yaw) * 0.065);
  ferrule.rotation.y = yaw;
}

function sack(m: Craft, x: number, y: number, z: number, s: number, c: number, seed: number, tie = P.rope): void {
  m.blob(c, x, y + 0.14 * s, z, 0.16 * s, 0.14 * s, 0.13 * s);
  m.blob(tone(c, 0.06, seed), x + 0.015 * s, y + 0.23 * s, z, 0.13 * s, 0.1 * s, 0.1 * s);
  m.blob(tone(c, 0.1, seed + 1), x, y + 0.31 * s, z, 0.07 * s, 0.07 * s, 0.06 * s);
  m.hoop(tie, x, y + 0.285 * s, z, 0.06 * s, 0.009 * s, undefined, 10);
  m.leaf(tone(c, 0.1, seed + 2), x, y + 0.3 * s, z, 0.09 * s, 0.1 * s, [-0.9, 0.5, 0]);
  m.leaf(tone(c, 0.1, seed + 3), x, y + 0.3 * s, z, 0.08 * s, 0.1 * s, [-0.8, 2.6, 0]);
}

/** Slatted nursery tray full of dark loam and rows of seedlings. */
function seedTray(
  m: Craft,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  seed: number,
  rows = 4,
  cols = 3,
): void {
  const h = 0.07;
  m.slab(P.pine, x, y + h * 0.1, z, w, 0.016, d);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      m.slab(tone(P.pine, 0.12, seed, i + s), x + s * (w / 2 - 0.009), y + 0.025 + i * 0.026, z, 0.018, 0.022, d);
      m.slab(
        tone(P.oakLight, 0.12, seed, i + 5 * s),
        x,
        y + 0.025 + i * 0.026,
        z + s * (d / 2 - 0.009),
        w,
        0.022,
        0.018,
      );
    }
  }
  m.slab(0x3a2a20, x, y + 0.055, z, w - 0.034, 0.02, d - 0.034);
  m.slab(0x4b3829, x + 0.01, y + 0.062, z, w - 0.08, 0.01, d - 0.07);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const px = x + (i / (rows - 1) - 0.5) * (w - 0.1);
      const pz = z + (j / (cols - 1) - 0.5) * (d - 0.1);
      const h2 = hash2(i, j, seed);
      if (h2 < 0.14) continue;
      const k = 0.55 + h2 * 0.55;
      m.limb(P.sage, [px, y + 0.06, pz], [px, y + 0.06 + 0.06 * k, pz], 0.005, 0.0035, 4);
      m.blob(tone(P.leaf, 0.14, i * 5 + j), px - 0.017 * k, y + 0.12 * k + 0.003, pz, 0.025 * k, 0.006, 0.016 * k, [
        0,
        0.4 * (i - j),
        0.45,
      ]);
      m.blob(tone(P.moss, 0.14, i * 3 + j), px + 0.017 * k, y + 0.12 * k + 0.003, pz, 0.025 * k, 0.006, 0.016 * k, [
        0,
        0.4 * (i - j),
        -0.45,
      ]);
    }
  }
  // wooden label stake
  m.slab(P.cream, x + w * 0.38, y + 0.15, z + d / 2 - 0.03, 0.045, 0.06, 0.006, [0, 0, 0.1]);
  m.slab(P.pine, x + w * 0.38, y + 0.085, z + d / 2 - 0.03, 0.008, 0.1, 0.006);
  m.slab(P.berry, x + w * 0.38, y + 0.155, z + d / 2 - 0.026, 0.02, 0.006, 0.004, [0, 0, 0.1]);
}

export const make: Record<string, Maker> = {
  plant_bench(m, c) {
    const top = 0.74;
    const len = 2.92;
    // trestle legs with chamfered shoulders, scarf braces and a low slatted shelf
    for (const x of [-1.32, -0.44, 0.44, 1.32]) {
      for (const z of [-0.33, 0.33]) {
        m.slab(tone(P.oakDark, 0.1, x * 7, z), x, 0.34, z, 0.075, 0.68, 0.075);
        m.slab(P.iron, x, 0.02, z, 0.085, 0.04, 0.085);
      }
      m.slab(P.oakDark, x, 0.64, 0, 0.065, 0.06, 0.72);
      m.slab(P.oakDark, x, 0.27, 0, 0.06, 0.05, 0.7);
    }
    for (const z of [-0.33, 0.33]) {
      m.slab(P.oak, 0, 0.665, z, len - 0.1, 0.07, 0.05);
      m.slab(P.oakDark, 0, 0.255, z, len - 0.1, 0.05, 0.05);
      for (const s of [-1, 1]) {
        m.between(P.oak, [s * 0.46, 0.64, z], [s * 0.88, 0.3, z], 0.022, true);
        m.between(P.oak, [s * 1.3, 0.64, z], [s * 0.9, 0.3, z], 0.022, true);
      }
    }
    m.boards(P.oakLight, 0, 0.225, 0, len - 0.12, 0.022, 0.66, 5, 31);
    m.boards(P.pine, 0, top - 0.02, 0, len, 0.04, 0.84, 7, 11);
    // low lip along the front and the ends, so pots do not wander
    m.slab(P.oak, 0, top + 0.03, 0.415, len, 0.05, 0.03);
    for (const s of [-1, 1]) m.slab(P.oak, s * (len / 2 - 0.015), top + 0.03, 0, 0.03, 0.05, 0.84);

    // water stains and moss on the weathered top
    for (let i = 0; i < 5; i++) {
      m.blob(
        tone(0x6d7b48, 0.2, i),
        -1.2 + i * 0.55 + hash2(i, 2, 2) * 0.2,
        top + 0.0,
        0.2 + hash2(i, 3, 3) * 0.2,
        0.05 + hash2(i, 4, 4) * 0.03,
        0.004,
        0.025,
      );
    }

    const bloom = [P.berry, 0xc6573f, 0xd6735c, P.berryDark][Math.abs(c.variant) % 4]!;
    // on the bench, left to right
    let s = clayPot(m, -1.05, top, 0.03, 0.27, P.clay, 1, true, 10);
    plant(m, 'fern', -1.05, s, 0.03, 1.1, 1);
    seedTray(m, -0.52, top, 0.04, 0.42, 0.3, 4, 3, 3);
    s = clayPot(m, 0.02, top, -0.05, 0.3, P.clayDark, 2, true, 10);
    plant(m, 'geranium', 0.02, s, -0.05, 1.3, 2, bloom);
    s = clayPot(m, 0.5, top, 0.07, 0.22, P.clay, 3, true, 10);
    plant(m, 'herb', 0.5, s, 0.07, 1.2, 3);
    s = clayPot(m, 0.95, top, -0.08, 0.26, mixClay(), 4, true, 10);
    plant(m, 'tulip', 0.95, s, -0.08, 1.2, 4);
    s = clayPot(m, 1.25, top, 0.18, 0.16, P.clay, 5, true, 10);
    plant(m, 'sprout', 1.25, s, 0.18, 1.2, 5);
    trowel(m, 0.72, top + 0.005, 0.3, 0.5);
    // under the bench: stacked pots, a sack of compost, canes and a crate of bulbs
    for (let i = 0; i < 2; i++)
      clayPot(m, -1.1 + i * 0.012, 0.235 + i * 0.1, 0.02 - i * 0.01, 0.2, tone(P.clay, 0.1, i), i + 9, false, 9);
    sack(m, -0.45, 0.236, 0.04, 1.35, tone(0x9c8a62, 0.05, 1), 3);
    m.slab(P.pine, 0.4, 0.31, 0.02, 0.52, 0.16, 0.34);
    for (const s2 of [-1, 1]) m.slab(P.oakDark, 0.4 + s2 * 0.24, 0.31, 0.02, 0.03, 0.18, 0.36);
    for (let i = 0; i < 9; i++) {
      m.blob(
        tone(0xcfa968, 0.15, i),
        0.25 + (i % 3) * 0.15,
        0.4,
        -0.07 + Math.floor(i / 3) * 0.09,
        0.045,
        0.038,
        0.045,
      );
      m.point(0xb59053, 0.25 + (i % 3) * 0.15, 0.44, -0.07 + Math.floor(i / 3) * 0.09, 0.012, 0.03);
    }
    for (let i = 0; i < 8; i++) {
      m.limb(
        tone(0xa58a4d, 0.12, i),
        [0.95 + i * 0.012, 0.236, 0.14],
        [1.0 + i * 0.01 + (i % 3) * 0.02, 0.62, 0.15 + (i % 2) * 0.02],
        0.008,
        0.007,
        5,
      );
    }
    m.hoop(P.rope, 1.0, 0.45, 0.15, 0.03, 0.007, [0, 0, 0], 8);
    m.slab(P.walnut, 1.1, 0.26, -0.1, 0.34, 0.03, 0.22, [0, 0.2, 0]);
    m.slab(P.clayDark, 1.14, 0.3, -0.1, 0.22, 0.06, 0.16, [0, 0.2, 0]);
  },

  seed_tray(m, c) {
    seedTray(m, 0, 0.01, 0, 0.78, 0.52, 8 + c.variant, 6, 4);
    // two seed packets, an old pencil and a scatter of spilled seeds
    m.slab(P.cream, 0.26, 0.052, 0.34, 0.12, 0.012, 0.085, [0, 0.4, 0]);
    m.slab(P.berry, 0.26, 0.06, 0.34, 0.1, 0.004, 0.025, [0, 0.4, 0]);
    m.slab(P.sage, -0.2, 0.052, 0.36, 0.1, 0.012, 0.075, [0, -0.3, 0]);
    m.slab(P.mustard, -0.2, 0.06, 0.36, 0.08, 0.004, 0.02, [0, -0.3, 0]);
    m.limb(P.mustard, [-0.05, 0.028, 0.37], [0.1, 0.028, 0.32], 0.007, 0.007, 6);
    m.point(P.iron, 0.103, 0.028, 0.319, 0.007, 0.02).rotation.z = -Math.PI / 2;
    for (let i = 0; i < 12; i++)
      m.blob(
        tone(0x6a4a30, 0.2, i),
        -0.35 + hash2(i, 1, 1) * 0.7,
        0.014,
        0.34 + hash2(i, 2, 1) * 0.04,
        0.006,
        0.004,
        0.006,
      );
  },

  green_pot(m, c) {
    const kind: Kind[] = ['geranium', 'fern', 'tulip', 'ivy'];
    const s = clayPot(m, 0, 0.03, 0, 0.55, P.clay, 11);
    m.lathe(
      P.clayDark,
      [
        [0.001, 0],
        [0.2, 0],
        [0.235, 0.035],
        [0.245, 0.04],
        [0.001, 0.04],
      ],
      0,
      0,
      0,
      { seg: 14 },
    );
    // painted leaf motif around the belly, hand lettered dots under the rim
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.leaf(P.cream, Math.sin(a) * 0.3, 0.16, Math.cos(a) * 0.3, 0.1, 0.05, [-0.2, a, 0]);
      m.blob(P.berry, Math.sin(a + 0.5) * 0.322, 0.3, Math.cos(a + 0.5) * 0.322, 0.017, 0.017, 0.007, [0, a + 0.5, 0]);
    }
    plant(m, kind[Math.abs(c.variant) % 4]!, 0, s, 0, 1.5, 12, P.berry);
  },

  watering_can(m, c) {
    m.position.z = -0.11;
    const body = c.variant % 2 ? 0x4e6f74 : 0x4f7a6d;
    // seamed tin drum with rolled rim and stamped base ring
    m.lathe(
      body,
      [
        [0.001, 0.0],
        [0.17, 0.0],
        [0.185, 0.02],
        [0.185, 0.2],
        [0.17, 0.235],
        [0.17, 0.27],
        [0.15, 0.275],
      ],
      0,
      0.02,
      0,
      { seg: 18, shade: [0.74, 1.06] },
    );
    m.hoop(0x9aa09f, 0, 0.275, 0, 0.16, 0.012, undefined, 18);
    m.hoop(0x9aa09f, 0, 0.032, 0, 0.18, 0.012, undefined, 18);
    m.hoop(0x9aa09f, 0, 0.12, 0, 0.187, 0.007, undefined, 18);
    m.lathe(
      0x2c3636,
      [
        [0.15, 0.275],
        [0.12, 0.27],
        [0.001, 0.27],
      ],
      0,
      0.02,
      0,
      { seg: 14 },
    );
    m.slab(0x8d9392, 0.0, 0.2, 0.15, 0.018, 0.17, 0.014);
    // long spout with a conical brass-washed rose
    const a: V3 = [0, 0.14, 0.15];
    const b: V3 = [0, 0.5, 0.5];
    m.limb(body, a, b, 0.045, 0.024, 10);
    m.limb(0x9aa09f, [0, 0.35, 0.365], [0, 0.37, 0.385], 0.034, 0.034, 10);
    const rose = m.col(P.brass, 0, 0, 0, 0.026, 0.07, 0.07, 14);
    rose.position.set(0, 0.485, 0.485);
    rose.rotation.x = Math.atan2(0.35, 0.36);
    for (let i = 0; i < 7; i++) {
      const q = i === 0 ? 0 : (i / 6) * Math.PI * 2;
      const rr = i === 0 ? 0 : 0.04;
      m.blob(
        0x2c2a26,
        Math.cos(q) * rr,
        0.534 + Math.sin(q) * rr * 0.717 + 0.007,
        0.535 - Math.sin(q) * rr * 0.697 + 0.007,
        0.008,
      );
    }
    // looped back handle and top bar handle
    m.tube(
      body,
      [
        [0, 0.06, -0.18],
        [0, 0.03, -0.3],
        [0, 0.18, -0.34],
        [0, 0.32, -0.25],
        [0, 0.26, -0.1],
      ],
      0.016,
      { seg: 18, radial: 6 },
    );
    m.tube(
      body,
      [
        [0, 0.285, -0.155],
        [0, 0.46, -0.1],
        [0, 0.5, 0.02],
        [0, 0.44, 0.14],
        [0, 0.29, 0.14],
      ],
      0.015,
      { seg: 18, radial: 6 },
    );
    m.studs(0x9aa09f, [-0.012, 0.29, -0.15], [0.012, 0.29, -0.15], 2, 0.012);
    // splashes of old paint and a dent
    m.blob(P.cream, 0.1, 0.12, 0.16, 0.035, 0.014, 0.01, [0.2, 0.55, 0]);
    m.blob(0x8d9392, -0.15, 0.1, 0.09, 0.014, 0.04, 0.012, [0, -0.9, 0]);
    // a drip of water on the lip
    m.blob(0x9cc2cc, 0.0, 0.44, 0.585, 0.007, 0.011, 0.007);
  },

  her_pot(m, c) {
    // her own pot: saucer, a glazed pot hand painted with a gold star
    m.lathe(
      P.clayDark,
      [
        [0.001, 0],
        [0.26, 0],
        [0.31, 0.03],
        [0.33, 0.06],
        [0.3, 0.055],
        [0.001, 0.04],
      ],
      0,
      0,
      0,
      { seg: 18, shade: [0.8, 1.05] },
    );
    const s = clayPot(m, 0, 0.04, 0, 0.5, [P.clay, 0xb36d48, 0xa05a3c][Math.abs(c.variant) % 3]!, 21, false);
    m.hoop(P.cream, 0, 0.04 + 0.39, 0, 0.292, 0.018, undefined, 18);
    m.hoop(P.berry, 0, 0.04 + 0.35, 0, 0.275, 0.009, undefined, 18);
    // star painted on the belly
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m.slab(P.brassBright, 0, 0.22, 0.293, 0.025, 0.085, 0.006, [0, 0, a]).position.set(
        Math.sin(a) * 0.035,
        0.22 + Math.cos(a) * 0.035,
        0.293,
      );
    }
    m.blob(P.brassBright, 0, 0.22, 0.294, 0.024, 0.024, 0.006);
    // The live crop is planted by the player. Leave the soil bare.
    m.blob(0x3d2c22, 0, s - 0.02, 0, 0.21, 0.04, 0.21);
    for (let i = 0; i < 6; i++)
      m.blob(tone(P.stone, 0.2, i), Math.sin(i * 1.7) * 0.15, s + 0.015, Math.cos(i * 1.7) * 0.15, 0.018, 0.012, 0.018);
    // painted label stake
    m.slab(P.pine, 0.17, s + 0.1, 0.1, 0.012, 0.22, 0.008, [0, 0, -0.08]);
    m.slab(P.cream, 0.18, s + 0.21, 0.1, 0.1, 0.07, 0.01, [0, 0, -0.08]);
    m.blob(P.berry, 0.18, s + 0.215, 0.108, 0.02, 0.02, 0.004);
  },

  keeper_pot(m, c) {
    // blue salt-glazed crock with a white stripe, sea thrift spilling over the rim
    const col = 0x3b5c78;
    m.lathe(
      col,
      [
        [0.001, 0],
        [0.16, 0],
        [0.19, 0.04],
        [0.22, 0.2],
        [0.2, 0.3],
        [0.215, 0.33],
        [0.2, 0.36],
        [0.17, 0.34],
        [0.17, 0.3],
        [0.001, 0.3],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.7, 1.08] },
    );
    m.hoop(P.cream, 0, 0.2, 0, 0.222, 0.014, undefined, 16);
    m.hoop(P.cream, 0, 0.12, 0, 0.206, 0.01, undefined, 16);
    m.hoop(0x6f8fa5, 0, 0.34, 0, 0.205, 0.01, undefined, 16);
    for (const s of [-1, 1])
      m.tube(
        col,
        [
          [s * 0.21, 0.3, 0],
          [s * 0.27, 0.28, 0],
          [s * 0.28, 0.2, 0],
          [s * 0.22, 0.17, 0],
        ],
        0.014,
        { seg: 8, radial: 5 },
      );
    m.blob(0x3c2f27, 0, 0.3, 0, 0.17, 0.03, 0.17);
    plant(m, 'thrift', 0, 0.31, 0, 2.6, 7 + c.variant);
    for (let i = 0; i < 5; i++)
      m.blob(tone(P.stone, 0.2, i), Math.sin(i * 2.3) * 0.12, 0.33, Math.cos(i * 2.3) * 0.12, 0.016, 0.01, 0.016);
  },
};
export type { Ctx };

function mixClay(): number {
  return tone(P.clay, 0.05, 6) + 0x0a0200;
}
