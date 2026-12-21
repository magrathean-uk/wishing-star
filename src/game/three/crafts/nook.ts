// Nanny's nook: stove, knitting basket, bookshelf, table, cocoa and the cat's bed.
import { hash2 } from '../../../core/cond.ts';
import { type Craft, type Maker, P, tone, type V3 } from './kit.ts';

const BOOKS = [0x874243, 0x37635c, 0x396e77, 0xa4612c, 0x693746, 0x363545, 0x6c5a34, 0x5d6b3e];

/** A run of cloth-bound spines along X with gilt bands, labels and one leaning volume. */
export function bookRow(
  m: Craft,
  x0: number,
  x1: number,
  y: number,
  z: number,
  depth: number,
  seed: number,
  maxH: number,
): void {
  let x = x0;
  let i = 0;
  while (x < x1 - 0.04) {
    const t = 0.03 + hash2(i, seed, 1) * 0.034;
    if (x + t > x1) break;
    const h = maxH * (0.66 + hash2(i, seed, 2) * 0.34);
    const c = tone(BOOKS[(i * 5 + seed) % 8]!, 0.1, i, seed);
    const d = depth * (0.82 + hash2(i, seed, 3) * 0.16);
    const cx = x + t / 2;
    m.slab(c, cx, y + h / 2, z, t * 0.95, h, d);
    const front = z + d / 2;
    for (const k of [0.1, 0.88]) m.box(P.brass, cx, y + h * k, front + 0.001, t * 0.97, 0.011, 0.006);
    if (i % 3 !== 1) m.box(P.cream, cx, y + h * 0.58, front + 0.002, t * 0.66, 0.042, 0.005);
    else for (const k of [0.32, 0.4]) m.box(P.brassBright, cx, y + h * k, front + 0.001, t * 0.99, 0.006, 0.005);
    x += t + 0.002;
    i++;
  }
  const rest = x1 - x;
  if (rest > 0.07) {
    const h = maxH * 0.84;
    const c = tone(BOOKS[(seed + 3) % 8]!, 0.1, 5, seed);
    m.slab(c, x + 0.04 + rest * 0.35, y + h / 2 - 0.004, z, 0.04, h, depth * 0.88, [0, 0, -0.28]);
  }
}

/** Plain stack of books lying flat, each a little off true. */
export function bookStack(
  m: Craft,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  n: number,
  seed: number,
): number {
  let top = y;
  for (let i = 0; i < n; i++) {
    const t = 0.035 + hash2(i, seed, 4) * 0.03;
    const ww = w * (0.8 + hash2(i, seed, 5) * 0.2);
    const c = tone(BOOKS[(i * 3 + seed) % 8]!, 0.1, i, seed);
    const yaw = (hash2(i, seed, 6) - 0.5) * 0.4;
    m.slab(c, x + (hash2(i, seed, 7) - 0.5) * 0.02, top + t / 2, z, ww, t, d * (0.85 + hash2(i, seed, 8) * 0.15), [
      0,
      yaw,
      0,
    ]);
    // page block seen on the long side
    m.slab(
      P.cream,
      x + Math.sin(yaw) * 0.002,
      top + t / 2,
      z + Math.cos(yaw) * (d * 0.45),
      ww * 0.94,
      t * 0.72,
      0.014,
      [0, yaw, 0],
    );
    m.box(P.brass, x - ww * 0.5 + 0.004, top + t / 2, z, 0.006, t * 0.9, d * 0.8);
    top += t;
  }
  return top;
}

/** Plaited wicker basket: zigzag weave rows, binding bands and a rolled rim. Returns the wall radius function. */
export function basket(
  m: Craft,
  x: number,
  y: number,
  z: number,
  r0: number,
  r1: number,
  h: number,
  col = 0xb98c55,
  seg = 18,
): (yy: number) => number {
  const rows = Math.max(6, Math.round(h / 0.016));
  const rad = (yy: number) => r0 + (r1 - r0) * Math.min(1, Math.max(0, yy / h));
  const prof: [number, number][] = [
    [0.001, 0],
    [r0 - 0.015, 0],
  ];
  for (let i = 0; i <= rows; i++) {
    const yy = (i / rows) * h;
    prof.push([rad(yy) + (i % 2) * 0.012, yy + 0.006]);
  }
  prof.push(
    [r1 + 0.005, h + 0.005],
    [r1 - 0.012, h + 0.01],
    [r1 - 0.025, h - 0.02],
    [r0 * 0.8, h * 0.22],
    [0.001, h * 0.22],
  );
  m.lathe(col, prof, x, y, z, { seg, shade: [0.68, 1.08] });
  for (const t of [0.12, 0.38, 0.64, 0.88]) {
    m.hoop(
      tone(col, 0.14, Math.round(t * 10)),
      x,
      y + h * t,
      z,
      rad(h * t) + 0.014,
      0.0065,
      undefined,
      seg + 4,
      false,
      4,
    );
  }
  m.hoop(tone(col, 0.2, 3), x, y + h + 0.005, z, r1 - 0.004, 0.016, undefined, seg + 6, false, 5);
  m.hoop(tone(col, 0.2, 4), x, y + 0.012, z, r0 + 0.004, 0.012, undefined, seg, false, 4);
  return rad;
}

export const make: Record<string, Maker> = {
  nook_stove(m, c) {
    const enamel = [0x7a2a31, 0x2f4a45, 0x3c4a60, 0x7a2a31][c.variant % 4]!;
    const tile = P.cream;
    // cast iron plinth with ball feet
    m.slab(P.iron, 0, 0.1, 0, 0.64, 0.05, 0.54);
    for (const x of [-0.27, 0.27]) for (const z of [-0.21, 0.21]) m.blob(P.ironWarm, x, 0.04, z, 0.045, 0.04, 0.045);
    // enamelled body with iron plates top and bottom, and moulded cornice
    m.slab(enamel, 0, 0.45, 0, 0.58, 0.6, 0.5);
    m.slab(tone(enamel, 0.05, 2), 0, 0.45, 0.254, 0.5, 0.52, 0.01);
    m.slab(P.iron, 0, 0.77, 0, 0.64, 0.06, 0.56);
    m.slab(P.ironWarm, 0, 0.805, 0, 0.58, 0.022, 0.5);
    for (const x of [-0.17, 0.17]) {
      m.hoop(P.iron, x, 0.82, -0.02, 0.1, 0.012, undefined, 14);
      m.hoop(P.soot, x, 0.822, -0.02, 0.07, 0.006, undefined, 12);
    }
    // front door: black frame, mica window glowing like banked coals
    m.slab(P.iron, 0, 0.5, 0.272, 0.36, 0.34, 0.03);
    m.slab(P.ember, 0, 0.51, 0.292, 0.25, 0.2, 0.012, undefined, true);
    m.slab(0xffd27a, 0, 0.46, 0.3, 0.17, 0.07, 0.006, undefined, true);
    m.slab(0xd1501f, 0, 0.58, 0.3, 0.2, 0.04, 0.006, undefined, true);
    for (const x of [-0.045, 0.045]) m.slab(P.iron, x, 0.51, 0.3, 0.014, 0.2, 0.012);
    m.slab(P.iron, 0, 0.51, 0.3, 0.25, 0.012, 0.012);
    m.limb(P.brassBright, [0.16, 0.42, 0.292], [0.16, 0.58, 0.292], 0.01, 0.01, 6);
    m.blob(P.brassBright, 0.16, 0.58, 0.3, 0.017);
    m.blob(P.brassBright, 0.16, 0.42, 0.3, 0.017);
    // ash drawer and the draft wheel
    m.slab(P.iron, 0, 0.22, 0.262, 0.3, 0.1, 0.02);
    m.slab(P.brass, 0, 0.22, 0.278, 0.1, 0.018, 0.016);
    m.hoop(P.brass, 0, 0.35, 0.272, 0.028, 0.006, [0, 0, 0], 10);
    // glazed tile panel around the sides and a brass rail with a drying mitt
    for (const s of [-1, 1]) {
      m.slab(tile, s * 0.296, 0.45, 0, 0.012, 0.44, 0.4);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          m.box(tone(P.glass, 0.1, i * 3 + j, s), s * 0.304, 0.3 + j * 0.14, -0.13 + i * 0.13, 0.004, 0.112, 0.108);
      m.tube(
        P.brass,
        [
          [s * 0.33, 0.62, 0.2],
          [s * 0.38, 0.62, 0.2],
          [s * 0.38, 0.62, -0.2],
          [s * 0.33, 0.62, -0.2],
        ],
        0.011,
        { seg: 10, radial: 5 },
      );
    }
    m.puff(P.wool, 0.385, 0.5, 0.05, 0.02, 0.2, 0.12);
    m.puff(P.mustard, 0.385, 0.38, 0.05, 0.022, 0.05, 0.12);
    // pipe: collar, elbow, long run to the ceiling
    m.col(P.iron, 0, 0.8, -0.1, 0.075, 0.07, 0.05, 12);
    m.col(P.ironWarm, 0, 0.85, -0.1, 0.058, 0.058, 0.62, 12);
    m.hoop(P.brass, 0, 1.0, -0.1, 0.06, 0.009, undefined, 12);
    m.hoop(P.brass, 0, 1.35, -0.1, 0.06, 0.009, undefined, 12);
    m.col(P.iron, 0, 1.47, -0.1, 0.075, 0.075, 0.03, 12);
    // kettle singing on the hob
    m.lathe(
      P.copper,
      [
        [0.001, 0],
        [0.1, 0],
        [0.12, 0.03],
        [0.115, 0.1],
        [0.08, 0.15],
        [0.05, 0.17],
        [0.001, 0.17],
      ],
      0.17,
      0.83,
      0.07,
      { seg: 12, shade: [0.78, 1.08] },
    );
    m.hoop(P.brassBright, 0.17, 0.91, 0.07, 0.118, 0.006, undefined, 12);
    m.limb(P.copper, [0.19, 0.89, 0.13], [0.27, 1.02, 0.21], 0.026, 0.014, 8);
    m.tube(
      P.ironWarm,
      [
        [0.07, 0.93, 0.07],
        [0.12, 1.07, 0.07],
        [0.22, 1.07, 0.07],
        [0.27, 0.93, 0.07],
      ],
      0.01,
      { seg: 10, radial: 4 },
    );
    m.blob(P.brass, 0.17, 1.01, 0.07, 0.022, 0.016, 0.022);
    m.blob(0xf4efe6, 0.28, 1.08, 0.22, 0.011, 0.024, 0.011);
    m.blob(0xf4efe6, 0.285, 1.13, 0.225, 0.014, 0.028, 0.014);
    // log basket's kindling at its foot
    for (let i = 0; i < 4; i++)
      m.limb(
        tone(P.oakLight, 0.2, i),
        [-0.2 + i * 0.1, 0.02, 0.36],
        [-0.18 + i * 0.1, 0.03 + (i % 2) * 0.015, 0.47],
        0.018,
        0.018,
        6,
      );
    m.blob(P.ember, 0, 0.12, 0.29, 0.07, 0.02, 0.02, undefined, true);
  },

  knit_basket(m, c) {
    m.scale.setScalar(0.82);
    m.position.z = -0.04;
    basket(m, 0, 0, 0, 0.29, 0.44, 0.25, 0xb98c55, 20);
    // arching handle, leather-wrapped at the crown
    m.tube(
      0x8c6a3d,
      [
        [-0.43, 0.25, 0],
        [-0.4, 0.5, 0],
        [0, 0.63, 0],
        [0.4, 0.5, 0],
        [0.43, 0.25, 0],
      ],
      0.025,
      { seg: 20, radial: 6 },
    );
    m.limb(P.oakDark, [-0.1, 0.62, 0], [0.1, 0.62, 0], 0.03, 0.03, 8);
    // yarn: wound balls with crossing strands, loose ends trailing
    const wool: [number, number, number, number, number][] = [
      [-0.12, 0.2, 0.05, 0.14, P.wool],
      [0.13, 0.2, -0.06, 0.13, P.mustard],
      [0.0, 0.25, 0.14, 0.12, c.variant % 2 ? P.woolBlue : P.cream],
      [0.0, 0.2, -0.2, 0.11, P.pineGreen],
    ];
    wool.forEach(([x, y, z, r, col], i) => {
      m.blob(col, x, y, z, r, r * 0.95, r);
      for (let k = 0; k < 2; k++)
        m.hoop(tone(col, 0.12, i, k), x, y, z, r * 0.985, 0.0075, [k * 1.1 + i, k * 0.9, k * 0.5], 12);
    });
    m.tube(
      P.wool,
      [
        [-0.1, 0.3, 0.12],
        [-0.2, 0.3, 0.3],
        [-0.3, 0.2, 0.46],
        [-0.1, 0.01, 0.55],
      ],
      0.007,
      { seg: 12, radial: 4 },
    );
    m.tube(
      P.mustard,
      [
        [0.2, 0.28, 0.0],
        [0.38, 0.28, 0.2],
        [0.42, 0.1, 0.3],
      ],
      0.007,
      { seg: 8, radial: 4 },
    );
    // knitting needles, a work-in-progress striped scarf hanging off the rim
    m.limb(0xd8c08a, [-0.05, 0.2, 0.0], [0.18, 0.62, -0.18], 0.011, 0.007, 6);
    m.limb(0xd8c08a, [0.08, 0.2, -0.05], [0.0, 0.62, -0.22], 0.011, 0.007, 6);
    m.blob(0xd8c08a, 0.18, 0.62, -0.18, 0.016);
    m.blob(0xd8c08a, 0.0, 0.62, -0.22, 0.016);
    const stripes = [P.wool, P.cream, P.mustard, P.cream, P.wool, P.pineGreen, P.cream];
    for (let i = 0; i < 7; i++) {
      m.puff(stripes[i]!, 0.455, 0.225 - i * 0.032, 0.0, 0.02, 0.034, 0.17);
      if (i < 4) m.puff(stripes[i]!, 0.35 + i * 0.035, 0.275, 0.0, 0.036, 0.024, 0.17);
      for (let k = 0; k < 4; k++)
        m.box(i % 2 ? P.cream : P.wool, 0.46, 0.225 - i * 0.032, -0.065 + k * 0.043, 0.004, 0.026, 0.004);
    }
    for (let k = 0; k < 5; k++)
      m.limb(P.wool, [0.46, 0.0, -0.08 + k * 0.04], [0.465, -0.0 + 0.04, -0.08 + k * 0.04], 0.006, 0.006, 4);
  },

  nook_books(m, c) {
    const w = 0.82;
    const h = 1.52;
    const d = 0.36;
    const wood = P.walnut;
    // plinth and carcass with moulded cornice
    m.slab(P.oakDark, 0, 0.045, 0, w + 0.02, 0.09, d + 0.01);
    for (const s of [-1, 1]) m.slab(tone(wood, 0.06, s), s * (w / 2 - 0.02), h / 2, 0, 0.04, h - 0.1, d);
    m.slab(tone(wood, 0.04, 3), 0, h / 2, -d / 2 + 0.012, w - 0.04, h - 0.1, 0.02);
    m.slab(P.oakDark, 0, h - 0.04, 0, w + 0.04, 0.05, d + 0.04);
    m.slab(wood, 0, h - 0.005, 0.01, w + 0.08, 0.04, d + 0.07);
    m.slab(P.oak, 0, h + 0.03, 0.01, w + 0.02, 0.03, d + 0.02);
    for (let i = 0; i < 7; i++) m.blob(P.brass, -0.3 + i * 0.1, h - 0.065, d / 2 + 0.025, 0.012, 0.012, 0.012);
    const ys = [0.1, 0.38, 0.65, 0.92, 1.18];
    ys.forEach((y, i) => {
      m.slab(tone(wood, 0.08, i, 9), 0, y, 0, w - 0.04, 0.03, d - 0.02);
      m.slab(P.oak, 0, y + 0.002, d / 2 - 0.006, w - 0.04, 0.03, 0.012);
    });
    const left = -w / 2 + 0.045;
    const right = w / 2 - 0.045;
    // bottom: atlases and a stack lying flat
    const tw = bookStack(m, -0.12, 0.115, 0.0, 0.5, 0.27, 5, 3);
    m.slab(0x4b6a5b, 0.26, 0.115 + 0.12, 0.0, 0.2, 0.24, 0.2, [0, 0, 0]);
    m.box(P.brass, 0.26, 0.115 + 0.12, 0.101, 0.2, 0.012, 0.004);
    void tw;
    bookRow(m, left, right, ys[1]! + 0.015, -0.01, d * 0.8, c.variant + 1, 0.23);
    // brass carriage clock between the books
    bookRow(m, left, -0.1, ys[2]! + 0.015, -0.01, d * 0.8, c.variant + 2, 0.24);
    m.slab(P.brass, 0.17, ys[2]! + 0.1, 0.0, 0.2, 0.17, 0.1);
    m.slab(P.cream, 0.17, ys[2]! + 0.1, 0.052, 0.13, 0.12, 0.006);
    m.hoop(P.brassBright, 0.17, ys[2]! + 0.1, 0.056, 0.065, 0.007, [0, 0, 0], 14);
    m.box(P.iron, 0.17, ys[2]! + 0.11, 0.06, 0.006, 0.05, 0.003);
    m.box(P.iron, 0.185, ys[2]! + 0.1, 0.06, 0.04, 0.005, 0.003);
    m.tube(
      P.brass,
      [
        [0.07, ys[2]! + 0.19, 0],
        [0.17, ys[2]! + 0.23, 0],
        [0.27, ys[2]! + 0.19, 0],
      ],
      0.008,
      { seg: 8, radial: 4 },
    );
    m.slab(P.brassBright, 0, 0, 0, 0.22, 0.02, 0.12).position.set(0.17, ys[2]! + 0.027, 0);
    bookRow(m, 0.3, right, ys[2]! + 0.015, -0.01, d * 0.8, c.variant + 5, 0.23);
    // an ivy cutting in a jar and a candle stub
    bookRow(m, left + 0.2, right, ys[3]! + 0.015, -0.01, d * 0.8, c.variant + 3, 0.22);
    m.lathe(
      P.glass,
      [
        [0.001, 0],
        [0.04, 0],
        [0.05, 0.03],
        [0.05, 0.1],
        [0.04, 0.12],
        [0.036, 0.12],
        [0.036, 0.04],
        [0.001, 0.04],
      ],
      left + 0.09,
      ys[3]! + 0.015,
      0.02,
      { seg: 10 },
    );
    m.limb(P.moss, [left + 0.09, ys[3]! + 0.05, 0.02], [left + 0.1, ys[3]! + 0.27, 0.04], 0.006, 0.004, 5);
    m.tuft(P.leaf, left + 0.1, ys[3]! + 0.26, 0.04, 6, 0.1, 0.4, 6, P.pineGreen, 0.07);
    bookRow(m, left, right - 0.18, ys[4]! + 0.015, -0.01, d * 0.8, c.variant + 4, 0.22);
    // top: a framed print, a berry-red tin and a trailing fern
    m.slab(P.oakDark, -0.12, h + 0.14, 0.0, 0.26, 0.19, 0.025, [-0.1, 0, 0]);
    m.slab(P.pineGreen, -0.12, h + 0.14, 0.015, 0.2, 0.13, 0.01, [-0.1, 0, 0]);
    m.slab(P.mustard, -0.1, h + 0.14, 0.022, 0.07, 0.07, 0.004, [-0.1, 0, 0]);
    m.lathe(
      P.berry,
      [
        [0.001, 0],
        [0.08, 0],
        [0.085, 0.01],
        [0.085, 0.1],
        [0.09, 0.11],
        [0.09, 0.14],
        [0.001, 0.14],
      ],
      0.22,
      h + 0.045,
      0.02,
      { seg: 12, shade: [0.8, 1.05] },
    );
    m.hoop(P.brass, 0.22, h + 0.115, 0.02, 0.087, 0.006, undefined, 12);
    m.tuft(P.leaf, 0.22, h + 0.18, 0.02, 7, 0.13, 0.6, 3, P.pineGreen, 0.06);
  },

  nook_table(m, c) {
    const top = 0.72;
    const cloth = [P.cream, 0xd9c8a2, 0xe3d6bc, 0xd5bb8f][c.variant % 4]!;
    // turned pedestal on three splayed, scrolled feet
    m.lathe(
      P.walnut,
      [
        [0.001, 0.07],
        [0.04, 0.07],
        [0.05, 0.2],
        [0.075, 0.26],
        [0.045, 0.3],
        [0.04, 0.45],
        [0.06, 0.5],
        [0.04, 0.56],
        [0.05, 0.64],
        [0.09, 0.69],
        [0.001, 0.69],
      ],
      0,
      0,
      0,
      { seg: 12, shade: [0.8, 1.05] },
    );
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      m.tube(
        P.walnut,
        [
          [Math.sin(a) * 0.05, 0.28, Math.cos(a) * 0.05],
          [Math.sin(a) * 0.2, 0.19, Math.cos(a) * 0.2],
          [Math.sin(a) * 0.3, 0.05, Math.cos(a) * 0.3],
          [Math.sin(a) * 0.35, 0.025, Math.cos(a) * 0.35],
        ],
        0.027,
        { seg: 10, radial: 5 },
      );
      m.blob(P.oakDark, Math.sin(a) * 0.35, 0.03, Math.cos(a) * 0.35, 0.034, 0.025, 0.034);
    }
    // round top with beaded edge and a ring of inlay
    m.lathe(
      P.oak,
      [
        [0.001, 0.685],
        [0.36, 0.69],
        [0.385, 0.705],
        [0.385, 0.735],
        [0.37, 0.745],
        [0.001, 0.745],
      ],
      0,
      0,
      0,
      { seg: 24 },
    );
    m.hoop(P.oakDark, 0, 0.746, 0, 0.3, 0.005, undefined, 24);
    m.hoop(P.brassBright, 0, 0.747, 0, 0.26, 0.004, undefined, 24);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.blob(P.oakLight, Math.sin(a) * 0.14, top + 0.026, Math.cos(a) * 0.14, 0.026, 0.004, 0.012, [0, a, 0]);
    }
    // crocheted doily and a folded napkin
    m.lathe(
      cloth,
      [
        [0.001, 0.748],
        [0.24, 0.749],
        [0.26, 0.753],
        [0.001, 0.753],
      ],
      0,
      0,
      0,
      { seg: 20 },
    );
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      m.blob(cloth, Math.sin(a) * 0.255, 0.753, Math.cos(a) * 0.255, 0.032, 0.004, 0.032);
    }
    m.hoop(tone(cloth, 0.1, 3), 0, 0.756, 0, 0.14, 0.006, undefined, 18);
    m.hoop(tone(cloth, 0.1, 4), 0, 0.756, 0, 0.2, 0.005, undefined, 20);
    m.slab(P.berry, 0.2, 0.765, 0.14, 0.14, 0.014, 0.1, [0, 0.5, 0]);
    m.slab(tone(P.berry, 0.1, 2), 0.2, 0.775, 0.14, 0.12, 0.012, 0.09, [0, 0.5, 0]);
  },

  nook_cocoa(m, c) {
    // small footed tray, a mug with a chocolate skin and mallow, a plate of shortbread
    m.slab(P.oak, 0, 0.03, 0, 0.7, 0.04, 0.46);
    m.slab(P.oakDark, 0, 0.065, 0.225, 0.7, 0.04, 0.025);
    m.slab(P.oakDark, 0, 0.065, -0.225, 0.7, 0.04, 0.025);
    for (const s of [-1, 1]) m.slab(P.oakDark, s * 0.335, 0.065, 0, 0.03, 0.04, 0.42);
    m.slab(P.cream, 0, 0.056, 0, 0.62, 0.006, 0.38);
    for (const x of [-0.28, 0.28]) for (const z of [-0.18, 0.18]) m.blob(P.oakDark, x, 0.022, z, 0.03, 0.02, 0.03);
    const mugCol = [P.berry, 0x3d5f78, P.cream, 0x5d7a45][c.variant % 4]!;
    m.lathe(
      P.cream,
      [
        [0.001, 0.05],
        [0.09, 0.05],
        [0.13, 0.065],
        [0.14, 0.07],
        [0.001, 0.065],
      ],
      -0.12,
      0,
      0.03,
      { seg: 16 },
    );
    m.lathe(
      mugCol,
      [
        [0.001, 0.075],
        [0.075, 0.075],
        [0.085, 0.09],
        [0.09, 0.2],
        [0.095, 0.205],
        [0.08, 0.21],
        [0.078, 0.2],
        [0.07, 0.1],
        [0.001, 0.1],
      ],
      -0.12,
      0,
      0.03,
      { seg: 16, shade: [0.8, 1.06] },
    );
    m.lathe(
      0x4a2c1f,
      [
        [0.001, 0.188],
        [0.078, 0.19],
        [0.001, 0.196],
      ],
      -0.12,
      0,
      0.03,
      { seg: 14 },
    );
    m.hoop(P.cream, -0.12, 0.15, 0.03, 0.09, 0.009, undefined, 16);
    m.tube(
      mugCol,
      [
        [-0.03, 0.18, 0.03],
        [0.02, 0.19, 0.03],
        [0.04, 0.13, 0.03],
        [-0.025, 0.1, 0.03],
      ],
      0.014,
      { seg: 10, radial: 5 },
    );
    for (const [x, z] of [
      [-0.14, 0.01],
      [-0.095, 0.04],
      [-0.125, 0.065],
    ] as [number, number][])
      m.puff(0xf3ead9, x, 0.2, z, 0.04, 0.032, 0.04, [0, x * 20, 0]);
    m.limb(P.crust, [-0.07, 0.15, 0.0], [-0.18, 0.31, -0.07], 0.01, 0.01, 6);
    m.blob(P.cream, -0.18, 0.31, -0.07, 0.011, 0.011, 0.011);
    // wisps of steam
    for (let i = 0; i < 3; i++)
      m.tube(
        0xf2ede6,
        [
          [-0.12 + i * 0.03 - 0.03, 0.22, 0.03],
          [-0.15 + i * 0.03, 0.3, 0.02 + i * 0.01],
          [-0.1 + i * 0.03, 0.38, 0.04],
          [-0.14 + i * 0.03, 0.46, 0.03],
        ],
        0.008 - i * 0.001,
        { seg: 10, radial: 3 },
      );
    // shortbread fingers on a plate, with a dusting of sugar
    m.lathe(
      P.cream,
      [
        [0.001, 0.05],
        [0.07, 0.05],
        [0.14, 0.075],
        [0.15, 0.08],
        [0.001, 0.06],
      ],
      0.18,
      0,
      0.0,
      { seg: 16 },
    );
    m.hoop(P.woolBlue, 0.18, 0.078, 0.0, 0.125, 0.005, undefined, 16);
    for (let i = 0; i < 4; i++) {
      m.slab(tone(0xd0a15e, 0.1, i), 0.18 + (i - 1.5) * 0.045, 0.09 + (i % 2) * 0.016, 0.0, 0.038, 0.026, 0.13, [
        0,
        0,
        (i - 1.5) * 0.06,
      ]);
      m.box(0xe9d6a8, 0.18 + (i - 1.5) * 0.045, 0.105 + (i % 2) * 0.016, 0, 0.012, 0.004, 0.11);
    }
    m.puff(0xf4e8d4, 0.12, 0.062, 0.12, 0.05, 0.014, 0.03);
  },

  nook_catbed(m, c) {
    const felt = [0x8b3d3d, 0x3c5c65, 0x6b4a6a, 0x8a6a3a][c.variant % 4]!;
    // round woven base, a fat stitched bolster and a worn cushion
    m.lathe(
      0xa77e4e,
      [
        [0.001, 0],
        [0.32, 0],
        [0.38, 0.03],
        [0.4, 0.08],
        [0.001, 0.07],
      ],
      0,
      0,
      0,
      { seg: 18, shade: [0.7, 1.05] },
    );
    m.hoop(felt, 0, 0.14, 0, 0.3, 0.1, undefined, 22, false, 8);
    m.hoop(tone(felt, 0.1, 5), 0, 0.2, 0, 0.3, 0.02, undefined, 22, false, 5);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      m.box(0xd4b684, Math.sin(a) * 0.3, 0.205, Math.cos(a) * 0.3, 0.008, 0.008, 0.07).rotation.y = a;
    }
    m.lathe(
      tone(felt, 0.15, 2),
      [
        [0.001, 0.07],
        [0.2, 0.07],
        [0.215, 0.1],
        [0.19, 0.13],
        [0.001, 0.14],
      ],
      0,
      0,
      0,
      { seg: 16 },
    );
    m.lathe(
      P.cream,
      [
        [0.001, 0.13],
        [0.16, 0.115],
        [0.18, 0.125],
        [0.12, 0.145],
        [0.001, 0.15],
      ],
      0.01,
      0,
      0,
      { seg: 14 },
    );
    // a faded patchwork blanket thrown across, a wool mouse and a fish
    m.puff(P.mustard, 0.12, 0.155, -0.02, 0.28, 0.035, 0.26, [0, 0.4, 0]);
    m.puff(P.woolBlue, 0.12, 0.17, -0.02, 0.17, 0.02, 0.14, [0, 0.4, 0]);
    m.puff(P.wool, 0.01, 0.17, 0.1, 0.1, 0.02, 0.12, [0, 0.4, 0]);
    m.blob(P.stoneLight, -0.28, 0.12, 0.45, 0.06, 0.045, 0.045, [0, 0.5, 0]);
    m.blob(0xe9b6a4, -0.3, 0.12, 0.49, 0.015, 0.015, 0.008);
    m.tube(
      P.wool,
      [
        [-0.23, 0.11, 0.42],
        [-0.15, 0.06, 0.4],
        [-0.1, 0.03, 0.46],
      ],
      0.005,
      { seg: 8, radial: 3 },
    );
    m.blob(0x6b8fa3, 0.28, 0.035, 0.43, 0.07, 0.03, 0.03, [0, 0.4, 0.1]);
    m.point(0x6b8fa3, 0.35, 0.036, 0.41, 0.025, 0.05).rotation.set(0, 0, -Math.PI / 2);
    m.blob(P.cream, 0.24, 0.05, 0.435, 0.008);
    // tufts of fur trodden into the cushion
    for (let i = 0; i < 6; i++)
      m.blob(0xc0864a, -0.1 + hash2(i, 1, 1) * 0.3, 0.178, hash2(i, 2, 2) * 0.2 - 0.1, 0.03, 0.006, 0.012, [0, i, 0]);
  },
};

export type { V3 };
