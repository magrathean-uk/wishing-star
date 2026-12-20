// The mason's yard: stone bench, forge fire, dressed block and anvil.
import { hash2 } from '../../../core/cond.ts';
import { type Craft, type Maker, P, tone, type V3 } from './kit.ts';

function chips(m: Craft, x: number, z: number, r: number, n: number, seed: number, col = P.stoneLight): void {
  for (let i = 0; i < n; i++) {
    const a = hash2(i, seed, 1) * 6.28;
    const d = Math.sqrt(hash2(i, seed, 2)) * r;
    const s = 0.012 + hash2(i, seed, 3) * 0.02;
    m.blob(tone(col, 0.14, i, seed), x + Math.sin(a) * d, s * 0.4, z + Math.cos(a) * d, s, s * 0.6, s * 0.8, [0, a, 0]);
  }
}

function flame(m: Craft, x: number, y: number, z: number, h: number, seed: number): void {
  const cols = [0xe0541f, 0xff8a2b, 0xffc04a, 0xfff0b0];
  for (let i = 0; i < 4; i++) {
    const a = hash2(i, seed, 1) * 6.28;
    const lean = (hash2(i, seed, 2) - 0.5) * 0.12;
    const r = (0.07 - i * 0.012) * h * 3;
    const hh = h * (1 - i * 0.18) * (0.8 + hash2(i, seed, 3) * 0.3);
    m.limb(
      cols[i]!,
      [x + Math.sin(a) * 0.04 * (4 - i) * h * 2, y, z + Math.cos(a) * 0.04 * (4 - i) * h * 2],
      [x + lean * 2, y + hh, z + lean],
      r,
      0.004,
      7,
      true,
    );
  }
}

export const make: Record<string, Maker> = {
  stone_bench(m, c) {
    const L = 2.7;
    const zc = 0.12;
    // two block piers with moulded caps and a long limestone seat with a worn dip
    for (const s of [-1, 1]) {
      const x = s * 0.95;
      m.slab(P.stoneDark, x, 0.04, zc, 0.5, 0.08, 0.5);
      for (let i = 0; i < 2; i++)
        m.slab(tone(P.stone, 0.12, i + s * 3), x + (i - 0.5) * 0.02, 0.15 + i * 0.1, zc, 0.38 - i * 0.02, 0.12, 0.38, [
          0,
          (i + s) * 0.03,
          0,
        ]);
      m.slab(tone(P.stoneLight, 0.1, s), x, 0.36, zc, 0.5, 0.06, 0.5);
      // scrolled ends carved on the front
      m.hoop(P.stoneDark, x, 0.24, zc + 0.2, 0.06, 0.012, [0, 0, 0], 12);
      m.hoop(P.stoneDark, x, 0.17, zc + 0.2, 0.035, 0.01, [0, 0, 0], 10);
    }
    m.slab(tone(P.stoneLight, 0.04, 1), 0, 0.44, zc, L, 0.1, 0.5);
    m.slab(tone(P.stone, 0.08, 3), 0, 0.395, zc, L - 0.02, 0.01, 0.52);
    for (let i = 0; i < 10; i++)
      m.blob(tone(P.stoneLight, 0.06, i), -0.8 + i * 0.18, 0.488, zc, 0.12, 0.007, 0.2, [0, 0.1 * (i % 3), 0]);
    // moulded nosing, chisel marks, lichen and a few carved initials
    m.slab(P.stoneLight, 0, 0.5, zc + 0.255, L + 0.02, 0.025, 0.02);
    for (let i = 0; i < 22; i++)
      m.box(
        tone(P.stoneDark, 0.14, i),
        -1.2 + i * 0.11,
        0.2 + (i % 2) * 0.004 + 0.24,
        zc + 0.255,
        0.02 + (i % 3) * 0.01,
        0.003,
        0.004,
      ).rotation.z = 0.6;
    for (let i = 0; i < 6; i++)
      m.blob(
        tone(i % 2 ? 0xa8b080 : 0x7e9a58, 0.15, i),
        -1.0 + hash2(i, 5, 1) * 2,
        0.493,
        zc - 0.1 + hash2(i, 6, 1) * 0.3,
        0.05 + hash2(i, 7, 1) * 0.04,
        0.004,
        0.04,
      );
    m.slab(P.stoneDark, 0.1, 0.495, zc + 0.12, 0.05, 0.004, 0.015, [0, 0.4, 0]);
    m.slab(P.stoneDark, 0.1, 0.495, zc + 0.12, 0.05, 0.004, 0.015, [0, -0.4, 0]);
    // a lunch cloth and a mallet left on the seat
    m.puff(P.linen, -0.55, 0.51, zc + 0.02, 0.22, 0.02, 0.2, [0, 0.3, 0]);
    m.puff(P.berry, -0.55, 0.525, zc + 0.02, 0.22, 0.006, 0.04, [0, 0.3, 0]);
    m.slab(P.oak, 0.82, 0.55, zc - 0.05, 0.12, 0.09, 0.09, [0, 0.4, 0]);
    m.limb(P.oakLight, [0.82, 0.5, zc - 0.05], [0.64, 0.5, zc + 0.04], 0.016, 0.014, 6);
    chips(m, 1.2, 0.4, 0.2, 6, 2);
    if (c.winter) {
      m.puff(P.snow, 0, 0.51, zc, L, 0.03, 0.46);
      m.puff(P.snow, 0.9, 0.51, zc + 0.02, 0.4, 0.04, 0.4);
    }
  },

  mason_fire(m, c) {
    m.scale.setScalar(0.84);
    // forge hearth: ring of fitted stones round an iron fire basket full of burning logs
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (let row = 0; row < 3; row++) {
        const aa = a + (row % 2) * 0.13;
        m.slab(
          tone(P.stone, 0.15, i * 3 + row),
          Math.sin(aa) * 0.37,
          0.07 + row * 0.12,
          Math.cos(aa) * 0.37,
          0.26,
          0.115,
          0.14,
          [0, aa, 0],
        );
      }
    }
    m.lathe(
      P.stoneDark,
      [
        [0.001, 0.0],
        [0.44, 0.0],
        [0.45, 0.04],
        [0.001, 0.05],
      ],
      0,
      0,
      0,
      { seg: 14 },
    );
    m.lathe(
      0x3a312b,
      [
        [0.001, 0.33],
        [0.3, 0.33],
        [0.31, 0.37],
        [0.001, 0.37],
      ],
      0,
      0,
      0,
      { seg: 14 },
    );
    // grate, with bars glowing at the middle
    m.hoop(P.iron, 0, 0.35, 0, 0.3, 0.015, undefined, 18, false, 5);
    for (let i = 0; i < 6; i++) m.box(P.iron, 0, 0.35, 0, 0.58, 0.02, 0.02).rotation.y = (i * Math.PI) / 6;
    // logs and embers
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      const d = 0.2;
      m.limb(
        tone(P.oakDark, 0.2, i),
        [Math.sin(a) * d, 0.42 + (i % 2) * 0.05, Math.cos(a) * d],
        [-Math.sin(a) * d, 0.5 + (i % 3) * 0.03, -Math.cos(a) * d],
        0.05,
        0.045,
        7,
      );
      m.limb(
        0xff7a2b,
        [Math.sin(a) * d * 0.95, 0.435 + (i % 2) * 0.05, Math.cos(a) * d * 0.95],
        [Math.sin(a) * d * 1.15, 0.43 + (i % 2) * 0.05, Math.cos(a) * d * 1.15],
        0.042,
        0.04,
        6,
        true,
      );
    }
    m.blob(0xff6a1f, 0, 0.42, 0, 0.26, 0.05, 0.26, undefined, true);
    m.blob(0xffb246, 0, 0.5, 0, 0.14, 0.08, 0.14, undefined, true);
    flame(m, 0.0, 0.5, 0.0, 0.5, 1 + c.variant);
    flame(m, 0.14, 0.5, 0.08, 0.34, 3);
    flame(m, -0.12, 0.5, -0.1, 0.38, 6);
    flame(m, -0.1, 0.5, 0.14, 0.3, 9);
    for (let i = 0; i < 8; i++)
      m.blob(
        0xffcf6a,
        Math.sin(i * 2.4) * 0.15,
        0.62 + hash2(i, 1, 1) * 0.5,
        Math.cos(i * 2.4) * 0.15,
        0.008,
        0.008,
        0.008,
        undefined,
        true,
      );
    // bellows at the back, with leather ribs and an iron nozzle toward the fire
    m.slab(P.oakDark, 0.0, 0.18, -0.62, 0.3, 0.025, 0.46, [0.0, 0.0, 0]);
    for (let i = 0; i < 5; i++) {
      const s = 1 - Math.abs(i - 2) * 0.06;
      m.puff(tone(0x6b4331, 0.1, i), 0.0, 0.24 + i * 0.03, -0.62, 0.26 * s, 0.026, 0.4 * s);
    }
    m.slab(P.oak, 0.0, 0.41, -0.6, 0.3, 0.03, 0.46, [0.08, 0, 0]);
    m.limb(P.oakLight, [0.0, 0.43, -0.4], [0.0, 0.56, -0.05 - 0.45], 0.017, 0.017, 6);
    m.limb(P.iron, [0.0, 0.2, -0.4], [0.0, 0.3, -0.2], 0.03, 0.015, 6);
    m.studs(P.brass, [-0.12, 0.3, -0.4], [0.12, 0.3, -0.4], 5, 0.01);
    // poker and tongs hung on a stone, with a water trough bucket
    m.tube(
      P.iron,
      [
        [0.5, 0.0, 0.3],
        [0.5, 0.35, 0.3],
        [0.45, 0.5, 0.1],
      ],
      0.012,
      { seg: 10, radial: 4 },
    );
    m.tube(
      P.iron,
      [
        [0.54, 0.0, 0.3],
        [0.56, 0.3, 0.28],
        [0.5, 0.52, 0.1],
      ],
      0.012,
      { seg: 10, radial: 4 },
    );
    m.blob(P.iron, 0.5, 0.35, 0.3, 0.025);
    chips(m, -0.55, 0.45, 0.15, 5, 4, 0x3d3430);
    if (c.winter) m.blob(P.snow, 0.35, 0.37, -0.35, 0.08, 0.012, 0.06);
  },

  mason_block(m, c) {
    m.scale.setScalar(0.96);
    // timber sledge and rollers under a squared limestone block, half dressed
    for (const x of [-0.28, 0.28]) m.slab(P.oakDark, x, 0.04, 0, 0.12, 0.08, 0.86);
    for (const z of [-0.3, 0.3]) m.slab(P.oak, 0, 0.1, z, 0.74, 0.05, 0.08);
    m.limb(P.oak, [-0.4, 0.04, 0.46], [0.4, 0.04, 0.46], 0.04, 0.04, 8);
    const bx = 0.74;
    const by = 0.5;
    const bz = 0.62;
    m.slab(tone(P.stoneLight, 0.05, 1), 0, 0.13 + by / 2, 0, bx, by, bz);
    // dressed left half: fine diagonal tooling; right half still rough with pitched face
    for (let i = 0; i < 12; i++)
      m.box(tone(0x978f7d, 0.08, i), -0.18, 0.13 + by + 0.001, -0.26 + i * 0.047, 0.34, 0.003, 0.012).rotation.y = 0.5;
    for (let i = 0; i < 9; i++)
      m.blob(
        tone(P.stone, 0.16, i),
        0.2 + (i % 3) * 0.1 - 0.1,
        0.13 + by + 0.008,
        -0.2 + Math.floor(i / 3) * 0.2,
        0.07,
        0.014,
        0.07,
        [0, i, 0],
      );
    // carved relief on the front: a rosette and drafted margins
    m.slab(tone(P.stoneDark, 0.04, 2), 0, 0.13 + by / 2, bz / 2 + 0.004, bx - 0.12, by - 0.12, 0.008);
    m.slab(tone(P.stoneLight, 0.04, 6), 0, 0.13 + by / 2, bz / 2 + 0.012, bx - 0.2, by - 0.2, 0.01);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      m.blob(
        i % 2 ? P.stoneLight : tone(P.stone, 0.04, i),
        Math.sin(a) * 0.09,
        0.13 + by / 2 + Math.cos(a) * 0.09,
        bz / 2 + 0.028,
        0.045,
        0.045,
        0.014,
      );
    }
    m.blob(P.stoneLight, 0, 0.13 + by / 2, bz / 2 + 0.035, 0.04, 0.04, 0.014);
    // mallet and point chisel resting on top, a plumb bob on a cord and a square
    m.limb(P.oakLight, [0.12, 0.13 + by + 0.04, 0.0], [0.34, 0.13 + by + 0.04, 0.12], 0.018, 0.016, 6);
    m.slab(P.oak, 0.1, 0.13 + by + 0.075, -0.02, 0.1, 0.1, 0.1, [0, 0.5, 0]);
    m.limb(P.iron, [-0.1, 0.13 + by + 0.012, 0.15], [0.05, 0.13 + by + 0.012, 0.12], 0.012, 0.007, 6);
    m.blob(P.iron, -0.11, 0.13 + by + 0.012, 0.15, 0.016);
    m.tube(
      P.rope,
      [
        [0.33, 0.13 + by, 0.28],
        [0.33, 0.45, 0.4],
        [0.33, 0.3, 0.44],
      ],
      0.004,
      { seg: 10, radial: 3 },
    );
    m.point(P.brass, 0.33, 0.24, 0.44, 0.022, 0.07).rotation.x = Math.PI;
    m.slab(P.oak, -0.3, 0.13 + by + 0.012, -0.25, 0.22, 0.012, 0.03, [0, 0.0, 0]);
    m.slab(P.oak, -0.4, 0.13 + by + 0.012, -0.16, 0.03, 0.012, 0.2);
    chips(m, 0.0, 0.05, 0.5, 14, 3 + c.variant);
    // stone dust on the shoulders, masons' mark scratched on the side
    for (let i = 0; i < 6; i++)
      m.blob(0xd8d2c4, -0.25 + i * 0.1, 0.13 + by + 0.012, 0.2, 0.04, 0.003, 0.025, [0, i, 0]);
    m.box(P.stoneDark, bx / 2 + 0.003, 0.4, 0.0, 0.004, 0.12, 0.005).rotation.x = 0.4;
    m.box(P.stoneDark, bx / 2 + 0.003, 0.4, 0.0, 0.004, 0.12, 0.005).rotation.x = -0.4;
  },

  mason_anvil(m, c) {
    m.scale.setScalar(0.78);
    // stump base: an oak round with bark, adze marks and an iron band
    m.lathe(
      P.oakDark,
      [
        [0.001, 0],
        [0.3, 0],
        [0.33, 0.03],
        [0.31, 0.3],
        [0.001, 0.31],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.62, 1.0] },
    );
    m.lathe(
      P.oakLight,
      [
        [0.001, 0.31],
        [0.3, 0.31],
        [0.3, 0.33],
        [0.001, 0.335],
      ],
      0,
      0,
      0,
      { seg: 16 },
    );
    for (const r of [0.07, 0.14, 0.21, 0.27]) m.hoop(P.oak, 0, 0.335, 0, r, 0.004, undefined, 16);
    m.hoop(P.iron, 0, 0.13, 0, 0.32, 0.016, undefined, 18);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      m.box(tone(P.oak, 0.2, i), Math.sin(a) * 0.318, 0.22, Math.cos(a) * 0.318, 0.05, 0.1, 0.012).rotation.y = a;
    }
    const y0 = 0.335;
    // cast-iron body: feet, waist, face, horn and heel with pritchel and hardy holes
    m.slab(P.ironWarm, 0, y0 + 0.04, 0, 0.5, 0.08, 0.24);
    m.slab(P.iron, 0, y0 + 0.13, 0, 0.3, 0.14, 0.2);
    m.slab(P.ironWarm, 0, y0 + 0.2, 0, 0.62, 0.1, 0.26);
    m.slab(0x6b6e73, 0, y0 + 0.255, 0.0, 0.46, 0.018, 0.255);
    m.slab(P.iron, -0.28, y0 + 0.215, 0, 0.12, 0.07, 0.24, [0, 0, 0.3]);
    m.limb(P.ironWarm, [-0.3, y0 + 0.215, 0], [-0.66, y0 + 0.235, 0], 0.115, 0.012, 12).scale.z = 0.95;
    m.slab(P.iron, 0.3, y0 + 0.225, 0, 0.16, 0.06, 0.24);
    m.box(P.soot, 0.2, y0 + 0.268, 0, 0.04, 0.003, 0.04);
    m.hoop(P.soot, 0.3, y0 + 0.268, 0.0, 0.015, 0.003, undefined, 8);
    m.slab(0x8a8d92, 0, y0 + 0.267, 0.12, 0.44, 0.006, 0.01);
    // a hot bar glowing on the face, scale flakes, tongs and a farrier's hammer
    m.limb(0xff7f2a, [-0.12, y0 + 0.29, 0.02], [0.2, y0 + 0.29, -0.02], 0.022, 0.02, 7, true);
    m.limb(0xffd27a, [-0.1, y0 + 0.31, 0.02], [0.12, y0 + 0.31, 0.0], 0.007, 0.007, 5, true);
    for (let i = 0; i < 6; i++)
      m.blob(
        tone(0x3a3a3f, 0.2, i),
        0.1 + hash2(i, 1, 1) * 0.2 - 0.12,
        y0 + 0.272,
        0.05 + hash2(i, 2, 1) * 0.08,
        0.012,
        0.004,
        0.01,
      );
    // chisel set on a leather roll, hammer lying beside the stump
    m.limb(P.oakLight, [0.34, 0.03, 0.35], [0.72, 0.03, 0.46], 0.022, 0.02, 7);
    m.slab(P.iron, 0.3, 0.05, 0.34, 0.09, 0.08, 0.17, [0, 0.35, 0]);
    for (let i = 0; i < 4; i++)
      m.limb(
        tone(P.ironWarm, 0.1, i),
        [0.45 + i * 0.07, 0.02, -0.22],
        [0.45 + i * 0.07, 0.02, -0.42 + i * 0.01],
        0.011,
        0.007,
        5,
      );
    m.puff(0x6b4331, 0.55, 0.016, -0.32, 0.32, 0.02, 0.22, [0, 0.1, 0]);
    // tongs resting across the horn
    m.tube(
      P.ironWarm,
      [
        [-0.45, y0 + 0.26, 0.18],
        [-0.1, y0 + 0.27, 0.12],
        [0.2, y0 + 0.28, 0.1],
        [0.5, y0 + 0.4, 0.3],
      ],
      0.009,
      { seg: 14, radial: 4 },
    );
    m.tube(
      P.ironWarm,
      [
        [-0.45, y0 + 0.26, 0.2],
        [-0.1, y0 + 0.27, 0.16],
        [0.2, y0 + 0.285, 0.14],
        [0.5, y0 + 0.4, 0.34],
      ],
      0.009,
      { seg: 14, radial: 4 },
    );
    // scattered sparks on the stump face
    for (let i = 0; i < 5; i++)
      m.blob(
        0xffc860,
        -0.15 + i * 0.09,
        y0 + 0.31 + (i % 2) * 0.04,
        0.14 + (i % 3) * 0.04,
        0.007,
        0.007,
        0.007,
        undefined,
        true,
      );
    void ({} as V3);
    void c;
  },
};
