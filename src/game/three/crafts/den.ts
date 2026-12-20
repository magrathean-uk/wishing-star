// The koala treehouse (den, cushion, carved koala) and the brass looking glass.
import { hash2 } from '../../../core/cond.ts';
import { type Maker, P, tone, type V3 } from './kit.ts';

const GUM = 0x6f8a6c;
const GUM2 = 0x58765b;

export const make: Record<string, Maker> = {
  tree_den(m, c) {
    const R = 0.82;
    const H = 1.75;
    const rad = (y: number) => R * (1 - y / (H + 0.05)) ** 0.85;
    // ground: trodden earth disc, a ring of mossy stones and fallen leaves
    m.lathe(
      0x4e3d2c,
      [
        [0.001, 0],
        [0.92, 0],
        [0.95, 0.025],
        [0.001, 0.035],
      ],
      0,
      0,
      0,
      { seg: 20 },
    );
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.1;
      if (Math.cos(a) > 0.9 && Math.abs(Math.sin(a)) < 0.45) continue;
      const rr = 0.88 + hash2(i, 1, 1) * 0.03;
      m.blob(
        tone(P.stone, 0.18, i),
        Math.sin(a) * rr,
        0.07,
        Math.cos(a) * rr,
        0.085 + hash2(i, 2, 1) * 0.03,
        0.075,
        0.08,
        [0, a, 0],
      );
      if (i % 2) m.blob(tone(P.moss, 0.15, i), Math.sin(a) * rr, 0.125, Math.cos(a) * rr, 0.07, 0.02, 0.065);
    }
    // inner lining (faces inward) and a round woven floor
    m.lathe(
      0x6b5a3b,
      [
        [0.001, H],
        [rad(1.2) * 0.9, 1.2],
        [rad(0.6) * 0.92, 0.6],
        [R * 0.91, 0.04],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.7, 0.95] },
    );
    m.lathe(
      P.clayDark,
      [
        [0.001, 0.04],
        [0.66, 0.04],
        [0.68, 0.055],
        [0.001, 0.06],
      ],
      0,
      0,
      0,
      { seg: 18 },
    );
    m.hoop(P.mustard, 0, 0.065, 0, 0.55, 0.012, undefined, 20);
    m.hoop(P.berry, 0, 0.066, 0, 0.4, 0.012, undefined, 18);
    m.hoop(P.cream, 0, 0.066, 0, 0.26, 0.01, undefined, 16);
    // outer canvas skin under the leaf thatch
    m.lathe(
      0x7a6c45,
      [
        [0.001, H + 0.02],
        [rad(1.2), 1.2],
        [rad(0.6), 0.6],
        [R + 0.005, 0.04],
        [R - 0.02, 0.0],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.72, 1.0] },
    );
    // lashed poles
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      const top: V3 = [Math.sin(a) * 0.04, H + 0.12, Math.cos(a) * 0.04];
      m.limb(tone(P.oakDark, 0.25, i), [Math.sin(a) * (R + 0.04), 0.06, Math.cos(a) * (R + 0.04)], top, 0.045, 0.02, 6);
    }
    // gum-leaf shingles in staggered rings, leaving the doorway open
    const rings = [0.24, 0.42, 0.6, 0.78, 0.96, 1.12, 1.28, 1.43, 1.57];
    rings.forEach((y, k) => {
      const n = Math.max(7, Math.round(21 * (rad(y) / R)));
      for (let i = 0; i < n; i++) {
        const a = ((i + (k % 2) * 0.5) / n) * Math.PI * 2;
        const r = rad(y) + 0.02;
        if (Math.cos(a) > 0 && Math.abs(Math.sin(a) * r) < 0.42 && y < 1.12 + (k > 4 ? 0 : 0)) continue;
        const col = tone(i % 3 === 0 ? GUM2 : GUM, 0.14, i, k);
        m.leaf(col, Math.sin(a) * r, y + 0.1, Math.cos(a) * r, 0.4, 0.27, [
          0.95 + hash2(i, k, 3) * 0.2,
          a + (hash2(i, k, 4) - 0.5) * 0.3,
          0,
        ]);
      }
    });
    // rope-bound crown with a brass bell and tassel
    m.hoop(P.rope, 0, H - 0.04, 0, 0.1, 0.018, undefined, 12);
    m.hoop(P.rope, 0, H - 0.12, 0, 0.14, 0.016, undefined, 12);
    m.tuft(GUM, 0, H + 0.1, 0, 7, 0.28, 0.8, 5, GUM2, 0.12);
    m.limb(P.oakDark, [0, H, 0], [0, H + 0.3, 0], 0.025, 0.012, 6);
    m.blob(P.mustard, 0, H + 0.31, 0, 0.04, 0.05, 0.04);
    // doorway: bowed saplings, a woven lintel and a blanket pulled aside
    const sapling = (s: number): V3[] => [
      [s * 0.38, 0.07, 0.84],
      [s * 0.4, 0.5, 0.66],
      [s * 0.33, 0.9, 0.46],
      [s * 0.2, 1.1, 0.4],
    ];
    for (const s of [-1, 1]) m.tube(P.oakDark, sapling(s), 0.05, { seg: 14, radial: 6 });
    m.tube(
      P.oak,
      [
        [-0.2, 1.1, 0.4],
        [0, 1.16, 0.38],
        [0.2, 1.1, 0.4],
      ],
      0.045,
      { seg: 10, radial: 6 },
    );
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        m.hoop(P.rope, s * (0.41 - i * 0.03), 0.2 + i * 0.22, 0.8 - i * 0.1, 0.06, 0.012, [0.3, 0, 0], 8);
    }
    for (let i = 0; i < 6; i++) {
      const col = [P.berry, P.cream, P.mustard, P.cream, P.pineGreen, P.cream][i]!;
      m.puff(col, -0.43 - i * 0.012, 0.7 - i * 0.02, 0.68 - i * 0.08, 0.035, 0.7 - i * 0.04, 0.13, [0, -0.5, 0.1]);
    }
    m.hoop(P.brass, -0.5, 0.98, 0.52, 0.04, 0.008, [0, 0.6, 0], 10);
    // a lantern on a bracket and bunting along the eave
    m.tube(
      P.iron,
      [
        [0.45, 0.95, 0.58],
        [0.5, 1.2, 0.58],
        [0.62, 1.3, 0.58],
        [0.7, 1.22, 0.58],
      ],
      0.012,
      { seg: 10, radial: 4 },
    );
    m.col(P.brass, 0.7, 1.0, 0.58, 0.05, 0.06, 0.03, 8);
    m.blob(0xffcb76, 0.7, 1.1, 0.58, 0.055, 0.09, 0.055, undefined, true);
    m.col(P.iron, 0.7, 1.19, 0.58, 0.07, 0.02, 0.04, 8);
    const flag = [P.berry, P.mustard, P.cream, P.woolBlue, P.pineGreen];
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const a = 0.3 + t * 1.9;
      const r = rad(0.95) + 0.04;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      const y = 1.0 - Math.sin(t * Math.PI) * 0.0;
      m.point(flag[i % 5]!, x, y - 0.06, z, 0.045, 0.1).rotation.set(Math.PI, 0, 0);
    }
    m.tube(
      P.rope,
      Array.from({ length: 10 }, (_, i): V3 => {
        const a = 0.3 + (i / 9) * 1.9;
        const r = rad(0.95) + 0.04;
        return [Math.sin(a) * r, 1.0 + Math.sin((i / 9) * Math.PI * 4) * 0.02, Math.cos(a) * r];
      }),
      0.007,
      { seg: 24, radial: 3 },
    );
    // a few stowaway belongings by the door: tin cup, boots, picture book
    m.lathe(
      0x8d9392,
      [
        [0.001, 0],
        [0.04, 0],
        [0.05, 0.1],
        [0.001, 0.1],
      ],
      0.5,
      0.0,
      0.82,
      { seg: 8 },
    );
    m.slab(P.walnut, 0.62, 0.04, 0.74, 0.1, 0.08, 0.16, [0, 0.6, 0]);
    m.slab(P.walnut, 0.74, 0.04, 0.66, 0.1, 0.08, 0.16, [0, 0.9, 0]);
    m.slab(P.pineGreen, -0.55, 0.025, 0.8, 0.17, 0.035, 0.13, [0, 0.3 + (c.variant % 3) * 0.1, 0]);
    if (c.winter)
      for (let i = 0; i < 7; i++)
        m.puff(P.snow, Math.sin(i * 1.3) * 0.5, 1.4 - (i % 3) * 0.4, -0.2 - (i % 2) * 0.2, 0.2, 0.05, 0.15);
  },

  den_cushion(m, c) {
    const col = [0x6b8a74, P.woolBlue, P.wool, P.mustard][c.variant % 4]!;
    // fat tufted pouf: swelling belly, welted seams and a woven top with gentle dimples
    m.lathe(
      col,
      [
        [0.001, 0.0],
        [0.28, 0.0],
        [0.38, 0.05],
        [0.42, 0.13],
        [0.4, 0.21],
        [0.33, 0.27],
        [0.2, 0.3],
        [0.001, 0.29],
      ],
      0,
      0.0,
      0,
      { seg: 20, shade: [0.72, 1.08] },
    );
    m.hoop(P.berry, 0, 0.04, 0, 0.35, 0.014, undefined, 22);
    m.hoop(P.berry, 0, 0.23, 0, 0.375, 0.014, undefined, 22);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.sin(a) * 0.14;
      const z = Math.cos(a) * 0.14;
      m.blob(tone(col, 0.1, i), x, 0.282, z, 0.1, 0.02, 0.1, undefined);
      m.blob(P.cream, x, 0.3, z, 0.022, 0.014, 0.022);
      for (let k = 0; k < 8; k++) {
        const b = (k / 8) * Math.PI * 2 + a;
        if (k % 2) m.leaf(P.cream, x, 0.298, z, 0.07, 0.03, [0.15, b, 0]);
      }
    }
    m.blob(P.cream, 0, 0.3, 0, 0.026, 0.016, 0.026);
    // embroidered star motif in tiny stitches around the belly
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.box(
        i % 2 ? P.mustard : P.cream,
        Math.sin(a) * 0.412,
        0.13,
        Math.cos(a) * 0.412,
        0.04,
        0.012,
        0.012,
      ).rotation.y = a;
      m.blob(P.cream, Math.sin(a) * 0.409, 0.165 + (i % 2) * 0.03, Math.cos(a) * 0.409, 0.012, 0.012, 0.01);
    }
    // corner tassels
    for (const a of [0.6, 2.4, 4.2]) {
      m.limb(
        P.mustard,
        [Math.sin(a) * 0.4, 0.06, Math.cos(a) * 0.4],
        [Math.sin(a) * 0.46, 0.02, Math.cos(a) * 0.46],
        0.016,
        0.012,
        6,
      );
    }
    // a folded wool throw over one side
    m.puff(P.cream, 0.14, 0.33, -0.1, 0.34, 0.06, 0.28, [0, 0.6, 0]);
    m.puff(P.berry, 0.14, 0.36, -0.1, 0.3, 0.022, 0.06, [0, 0.6, 0]).position.set(0.16, 0.366, -0.08);
    m.puff(P.berry, 0.14, 0.36, -0.1, 0.3, 0.022, 0.03, [0, 0.6, 0]).position.set(0.12, 0.366, -0.14);
  },

  tree_koala(m, c) {
    const fur = 0x8f9190;
    const furDark = 0x6e716f;
    const cream = 0xe6dccb;
    // log plinth with growth rings and a sawn top
    m.lathe(
      P.oakDark,
      [
        [0.001, 0],
        [0.36, 0],
        [0.37, 0.02],
        [0.34, 0.2],
        [0.001, 0.2],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.65, 1.0] },
    );
    m.lathe(
      P.oakLight,
      [
        [0.001, 0.2],
        [0.345, 0.2],
        [0.35, 0.215],
        [0.001, 0.22],
      ],
      0,
      0,
      0,
      { seg: 16 },
    );
    for (const r of [0.07, 0.15, 0.23, 0.3]) m.hoop(P.oak, 0, 0.222, 0, r, 0.004, undefined, 16);
    for (let i = 0; i < 6; i++)
      m.blob(tone(P.moss, 0.2, i), Math.sin(i * 1.5) * 0.33, 0.04, Math.cos(i * 1.5) * 0.33, 0.07, 0.04, 0.06);
    // carved, painted figure: haunches, chest, shoulders
    m.blob(furDark, 0, 0.36, -0.03, 0.22, 0.14, 0.2);
    m.blob(fur, 0, 0.6, -0.02, 0.19, 0.27, 0.17);
    m.blob(cream, 0, 0.58, 0.1, 0.12, 0.2, 0.07);
    m.blob(tone(fur, 0.06, 2), 0, 0.84, 0.0, 0.2, 0.17, 0.17);
    // feet
    for (const s of [-1, 1]) {
      m.blob(furDark, s * 0.16, 0.28, 0.15, 0.075, 0.05, 0.12, [0.1, s * 0.2, 0]);
      for (let k = 0; k < 3; k++) m.blob(0x2d2926, s * (0.115 + k * 0.04), 0.275, 0.26, 0.015, 0.012, 0.025);
    }
    // ears: big fluffy, cream inside
    for (const s of [-1, 1]) {
      m.blob(fur, s * 0.2, 1.0, -0.01, 0.1, 0.1, 0.05, [0, 0, 0]);
      m.blob(cream, s * 0.2, 1.0, 0.03, 0.065, 0.065, 0.03);
      m.blob(0xd9ccb5, s * 0.22, 1.01, 0.045, 0.04, 0.04, 0.02);
    }
    // face
    m.blob(0x2b2724, 0, 0.84, 0.17, 0.05, 0.065, 0.04);
    m.blob(0x5a5350, -0.018, 0.86, 0.205, 0.012, 0.012, 0.01);
    for (const s of [-1, 1]) {
      m.blob(0x1b1818, s * 0.085, 0.9, 0.15, 0.021, 0.026, 0.015);
      m.blob(0xffffff, s * 0.09, 0.91, 0.162, 0.006, 0.006, 0.005);
      m.blob(cream, s * 0.1, 0.8, 0.12, 0.07, 0.05, 0.05);
    }
    m.blob(P.berry, 0.0, 0.78, 0.15, 0.025, 0.007, 0.005);
    // arms hugging a eucalyptus branch across the lap
    m.limb(P.oak, [0.32, 0.18, 0.28], [-0.2, 0.55, 0.26], 0.028, 0.02, 7);
    for (const s of [-1, 1]) {
      m.limb(fur, [s * 0.17, 0.72, 0.02], [s * 0.1, 0.52, 0.22], 0.065, 0.05, 8);
      m.blob(furDark, s * 0.09, 0.52, 0.25, 0.055, 0.045, 0.05);
      for (let k = 0; k < 3; k++) m.blob(0x2d2926, s * (0.05 + k * 0.025), 0.5, 0.295, 0.012, 0.012, 0.02);
    }
    for (let i = 0; i < 5; i++) {
      const t = 0.2 + i * 0.16;
      m.leaf(tone(GUM, 0.12, i), 0.32 - t * 0.52, 0.18 + t * 0.37, 0.28, 0.2, 0.08, [0.1 - i * 0.2, 0.6 + i, 0]);
      m.leaf(tone(GUM2, 0.12, i), 0.32 - t * 0.52, 0.18 + t * 0.37, 0.28, 0.17, 0.07, [0.3 + i * 0.1, -0.4 - i, 0]);
    }
    m.tuft(GUM, 0.32, 0.2, 0.28, 5, 0.2, 0.6, 9, GUM2, 0.07);
    // paint wear: bare wood showing on the ear tips and the nose
    for (const s of [-1, 1]) m.blob(P.oakLight, s * 0.22, 1.08, 0.0, 0.025, 0.02, 0.02);
    if (c.winter) m.puff(P.snow, 0, 1.01, -0.02, 0.2, 0.025, 0.12);
  },

  telescope(m, c) {
    const pivot: V3 = [0, 1.12, 0];
    const pitch = 0.36 + (c.variant % 3) * 0.03;
    const d: V3 = [0, Math.sin(pitch), Math.cos(pitch)];
    const at = (u: number): V3 => {
      const t = u > 0.2 ? 0.2 + (u - 0.2) * 0.75 : u;
      return [pivot[0] + d[0] * t, pivot[1] + d[1] * t, pivot[2] + d[2] * t];
    };
    const bandRing = (t: number, r: number, col = P.brassBright, thick = 0.012) => {
      const p = at(t);
      m.hoop(col, p[0], p[1], p[2], r, thick, [-pitch, 0, 0], 14, false, 5);
    };
    // tripod: three timber legs splayed to a wide stance, iron-shod, spreader chain
    const feet: V3[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.52;
      const f: V3 = [Math.sin(a) * 0.72, 0.03, Math.cos(a) * 0.72];
      feet.push(f);
      m.limb(tone(P.walnut, 0.1, i), [Math.sin(a) * 0.04, 1.0, Math.cos(a) * 0.04], f, 0.04, 0.028, 8);
      m.limb(P.oakDark, [Math.sin(a) * 0.04, 1.0, Math.cos(a) * 0.04], [f[0]! * 0.5, 0.5, f[2]! * 0.5], 0.048, 0.04, 8);
      m.col(P.iron, f[0], 0.0, f[2], 0.036, 0.03, 0.09, 8);
      m.blob(P.brass, f[0]! * 0.47, 0.53, f[2]! * 0.47, 0.05, 0.03, 0.05);
      m.hoop(P.brass, f[0]! * 0.84, 0.17, f[2]! * 0.84, 0.03, 0.008, [0.3, a, 0], 8);
    }
    for (let i = 0; i < 3; i++) {
      const a = feet[i]!;
      const b = feet[(i + 1) % 3]!;
      m.tube(
        P.ironWarm,
        [
          [a[0]! * 0.46, 0.54, a[2]! * 0.46],
          [(a[0]! + b[0]!) * 0.2, 0.46, (a[2]! + b[2]!) * 0.2],
          [b[0]! * 0.46, 0.54, b[2]! * 0.46],
        ],
        0.008,
        { seg: 8, radial: 3 },
      );
    }
    // brass crown and yoke
    m.lathe(
      P.brass,
      [
        [0.001, 0.98],
        [0.09, 0.98],
        [0.1, 1.0],
        [0.08, 1.04],
        [0.055, 1.07],
        [0.001, 1.07],
      ],
      0,
      0,
      0,
      { seg: 14, shade: [0.8, 1.1] },
    );
    m.hoop(P.brassBright, 0, 1.03, 0, 0.092, 0.01, undefined, 14);
    for (const s of [-1, 1]) {
      m.slab(P.brass, s * 0.1, 1.07, 0, 0.035, 0.18, 0.09);
      m.slab(P.brassBright, s * 0.12, 1.12, 0, 0.014, 0.05, 0.05);
      m.blob(P.brassBright, s * 0.15, 1.12, 0, 0.028, 0.028, 0.028);
    }
    m.limb(P.brass, [-0.16, 1.12, 0], [0.16, 1.12, 0], 0.014, 0.014, 6);
    // tilt screw with its knurled wheel
    m.limb(P.brass, [0.13, 1.1, 0.0], [0.13, 1.1, -0.15], 0.01, 0.01, 6);
    m.hoop(P.brassBright, 0.13, 1.1, -0.16, 0.04, 0.012, [0, 0.0, 0], 10);
    // tube sections, telescoping out from the eyepiece
    const sec = (t0: number, t1: number, r0: number, r1: number, col: number) =>
      m.limb(col, at(t0), at(t1), r0, r1, 14);
    sec(-0.56, -0.5, 0.03, 0.04, P.walnut); // eye cup
    sec(-0.5, -0.4, 0.04, 0.04, P.brassBright);
    sec(-0.4, 0.14, 0.056, 0.056, P.brass); // rear section, leather bound
    for (let i = 0; i < 6; i++) {
      const t = -0.35 + i * 0.075;
      sec(t, t + 0.05, 0.063, 0.063, i % 2 ? 0x6b4331 : 0x7d5239);
    }
    sec(0.14, 0.2, 0.062, 0.07, P.brassBright);
    sec(0.2, 0.62, 0.07, 0.07, P.brass);
    sec(0.62, 0.68, 0.072, 0.085, P.brassBright);
    sec(0.68, 1.04, 0.085, 0.085, P.brass);
    sec(1.04, 1.18, 0.085, 0.108, P.brass); // flared dew shield
    bandRing(-0.4, 0.06);
    bandRing(0.14, 0.066);
    bandRing(0.2, 0.074);
    bandRing(0.62, 0.075);
    bandRing(0.68, 0.09);
    bandRing(1.18, 0.11, P.brassBright, 0.014);
    bandRing(1.04, 0.09, P.brassBright, 0.008);
    // glass at the objective end, seen deep in the hood
    const g = at(1.12);
    m.blob(0x7fa5ae, g[0], g[1], g[2], 0.09, 0.09, 0.012, [-pitch, 0, 0]);
    m.blob(0xc8e0e0, g[0] - 0.03, g[1] + 0.03, g[2] + 0.015, 0.02, 0.016, 0.005, [-pitch, 0, 0]);
    // finder scope on two brass stirrups
    for (const t of [0.0, 0.42]) {
      const p = at(t);
      m.tube(
        P.brass,
        [
          [p[0], p[1] + 0.06, p[2]],
          [p[0], p[1] + 0.12, p[2]],
          [p[0] + 0.0, p[1] + 0.16, p[2]],
        ],
        0.01,
        { seg: 6, radial: 4 },
      );
      m.hoop(P.brass, p[0], p[1] + 0.17 + t * 0.15, p[2] + t * 0.0, 0.035, 0.008, [-pitch, 0, 0], 10);
    }
    const f0 = at(-0.04);
    const f1 = at(0.55);
    m.limb(P.brassBright, [f0[0], f0[1] + 0.17, f0[2]], [f1[0], f1[1] + 0.22, f1[2]], 0.026, 0.026, 10);
    m.limb(P.brass, [f1[0], f1[1] + 0.22, f1[2]], [f1[0], f1[1] + 0.225 + 0.0, f1[2] + 0.1], 0.03, 0.038, 10);
    // maker's plate, a weighted plumb line under the crown and a leather cap hanging by a cord
    m.slab(P.brassBright, 0, 1.0, 0.1, 0.07, 0.03, 0.006);
    m.tube(
      P.rope,
      [
        [0, 0.98, 0],
        [0, 0.8, 0.02],
        [0, 0.66, 0.0],
      ],
      0.005,
      { seg: 8, radial: 3 },
    );
    m.point(P.brass, 0, 0.62, 0.0, 0.03, 0.08).rotation.x = Math.PI;
    m.lathe(
      0x5a3a2a,
      [
        [0.001, 0],
        [0.1, 0],
        [0.11, 0.0],
        [0.11, 0.045],
        [0.001, 0.05],
      ],
      0.42,
      0.0,
      0.5,
      { seg: 12 },
    );
    // a small sea chart rolled and tied lying at the foot
    m.limb(P.cream, [-0.55, 0.05, 0.6], [-0.2, 0.05, 0.72], 0.045, 0.045, 10);
    m.hoop(P.berry, -0.45, 0.05, 0.63, 0.046, 0.007, [0, 0, 1.3], 8);
    m.blob(0x8d6a42, -0.55, 0.05, 0.6, 0.044, 0.044, 0.01, [0, -0.3, 0]);
  },
};
