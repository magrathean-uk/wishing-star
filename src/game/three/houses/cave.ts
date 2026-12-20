// Mine mouth and hall gate: rock and stone architecture with timber and brass.
import type { Ctx } from './common.ts';
import { type C, hash3, hex, mix, mottle, mul, rng } from './kit.ts';
import { hangLantern, ivy, P, snowLump, stoneCourses } from './parts.ts';

export function mineMouth(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 1000 + v * 3;
  const rn = rng(seed);
  const rockPal = [hex(0x7e7a72), hex(0x6a6862), hex(0x8f877a), hex(0x5f5f5c)];
  const rockC = (i: number) => mottle(rockPal[(i + v) % 4], seed + i, 0.14, 3, 0.1);
  const zf = h / 2 - 0.55; // front plane of the timber portal
  // dark tunnel
  k.box(-0.95, 0, -0.9, 0.95, 1.95, zf, hex(0x0f0d0b), hex(0x0a0908), 8 | 16);
  k.face([-0.95, 0, zf - 0.001], [1.9, 0, 0], [0, 1.95, 0], hex(0x241d17));
  // gradient into darkness
  k.face([-0.95, 0, zf + 0.002], [1.9, 0, 0], [0, 1.95, 0], (x, y) =>
    mix(hex(0x2a2018), hex(0x0b0907), Math.min(1, (y / 1.9) * 0.6 + Math.abs(x) * 0.2)),
  );
  // rock mass as overlapping boulders: flanks, header and a hill behind
  const blobs: [number, number, number, number, number, number][] = [
    // x, y, z, rx, ry, rz
    [-1.55, 0.9, 0.35, 0.62, 1.0, 0.85],
    [1.55, 0.9, 0.35, 0.62, 1.0, 0.85],
    [-1.65, 0.45, 0.9, 0.38, 0.5, 0.35],
    [1.7, 0.4, 0.85, 0.34, 0.45, 0.35],
    [-1.4, 1.9, 0.0, 0.8, 0.8, 0.95],
    [1.4, 1.9, 0.0, 0.8, 0.8, 0.95],
    [-0.5, 2.25, 0.1, 0.8, 0.55, 0.75],
    [0.55, 2.3, 0.1, 0.8, 0.5, 0.75],
    [0.0, 2.45, -0.3, 1.0, 0.7, 0.8],
    [-1.0, 2.7, -0.55, 1.0, 0.8, 0.9],
    [1.0, 2.75, -0.55, 1.0, 0.8, 0.9],
    [0.0, 2.95, -0.85, 1.4, 0.75, 0.7],
    [-1.6, 1.4, -0.7, 0.55, 1.3, 0.7],
    [1.6, 1.4, -0.7, 0.55, 1.3, 0.7],
    [-0.2, 1.0, -1.1, 1.4, 1.2, 0.5],
  ];
  blobs.forEach((b0, i) => {
    const b = [b0[0] * 0.8, Math.max(b0[1], b0[4] * 1.11), b0[2] * 0.88, b0[3] * 0.88, b0[4], b0[5] * 0.88];
    const sx = b[3] * (0.95 + rn() * 0.05);
    k.with('stone', () => k.blob(b[0], b[1], b[2], sx, b[4], b[5], rockC(i), 10, 6, 0.22, i));
    if (winter) snowLump(k, b[0], b[1] + b[4] * 0.72, b[2], b[3] * 0.75, b[4] * 0.2, b[5] * 0.75, i);
  });
  // mossy tufts and little rubble
  for (let i = 0; i < 6; i++) {
    const x = (hash3(i, 3, seed, 1) - 0.5) * 3.6;
    if (Math.abs(x) < 1.2) continue;
    k.blob(
      x,
      0.14,
      zf - 0.1 + hash3(i, 4, seed, 2) * 0.4,
      0.2,
      0.12,
      0.17,
      mottle(hex(0x59733c), seed + i, 0.2, 5, 0),
      6,
      3,
      0.2,
      i,
    );
  }
  for (let i = 0; i < 7; i++) {
    const x = (hash3(i, 7, seed, 1) - 0.5) * 3.2;
    k.blob(x, 0.07, zf + 0.1 + hash3(i, 5, seed, 2) * 0.2, 0.1, 0.07, 0.08, rockC(i + 3), 5, 2, 0.2, i);
  }
  // timber portal: two posts, cap beam, plank header
  k.mat('timber');
  const tf = mottle(hex(0x5e4330), seed, 0.1, 4, 0.1);
  for (const sx of [-1, 1]) {
    k.at(sx * 1.0, 0, zf, 0, () => {
      k.box(-0.11, 0, -0.1, 0.11, 2.0, 0.12, tf, tf, 8);
      k.box(-0.14, 0, -0.12, 0.14, 0.14, 0.14, P.stoneB, P.stoneC, 8);
      // diagonal bracing to the cap
      k.at(-sx * 0.2, 1.75, 0.0, 0, () => k.box(-0.045, -0.3, -0.03, 0.045, 0.3, 0.06, tf, tf, 8), 0, sx * 0.8);
    });
  }
  k.box(-1.25, 1.98, zf - 0.14, 1.25, 2.22, zf + 0.14, tf, mul(P.timberLight, 0.95), 8);
  k.box(-1.15, 2.22, zf - 0.1, 1.15, 2.4, zf + 0.1, mul(hex(0x6b4e35), 0.95), hex(0x7a5a3d), 8);
  for (let i = 0; i < 6; i++)
    k.box(-1.1 + i * 0.4, 2.22, zf + 0.1, -1.1 + i * 0.4 + 0.015, 2.4, zf + 0.115, P.dark, P.dark, 8);
  // hand painted pick and star plaque in brass
  k.with('brass', () => {
    k.box(-0.28, 2.27, zf + 0.115, 0.28, 2.33, zf + 0.13, P.brassDark, P.brassDark, 8);
    k.at(0, 2.3, zf + 0.14, 0, () => {
      k.box(-0.012, -0.12, 0, 0.012, 0.12, 0.012, P.brass, P.brass, 8);
      k.box(-0.14, 0.09, 0, 0.14, 0.12, 0.012, P.brass, P.brass, 8);
    });
  });
  // rail stub, sleepers
  for (let i = 0; i < 4; i++)
    k.box(-0.62, 0.0, zf - 0.7 + i * 0.3, 0.62, 0.045, zf - 0.7 + i * 0.3 + 0.12, P.timberDark, P.timberGrey, 8);
  k.mat('matte');
  for (const sx of [-0.4, 0.4])
    k.box(sx - 0.025, 0.045, zf - 0.8, sx + 0.025, 0.085, zf + 0.5, P.iron, mix(P.iron, P.stoneC, 0.3), 8);
  hangLantern(k, 1.22, 1.9, zf + 0.12, 0.0, 1.0);
  k.with('brass', () => {
    k.box(1.22, 1.92, zf + 0.1, 1.24, 2.0, zf + 0.12, P.iron, P.iron, 8);
  });
  for (const sx of [-1, 1]) ivy(k, sx * 1.08, 2.44, 1.54 + sx * 0.33, sx + seed, zf + 0.16, 0.08);
  void stoneCourses;
  void w;
  void (undefined as unknown as C);
}

export function hallGate(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 1100 + v * 3;
  const zf = h / 2 - 0.25;
  const zb = -h / 2 + 0.2;
  const Wd = w - 0.1;
  const Hh = 3.0;
  const pal = [
    [P.stoneA, P.stoneC, P.stoneB],
    [hex(0xa59b8a), hex(0xb2a894), hex(0x8f8777)],
    [hex(0x8d9096), hex(0x9a9ca0), hex(0x7a7d82)],
  ][v];
  // body
  k.box(-Wd / 2, 0, zb, Wd / 2, Hh, zf, hex(0x4a443d), pal[0], 8);
  const so = { seed, palette: pal, depth: 0.06, rowH: 0.24, maxW: 0.7 };
  k.at(0, 0, zf, 0, () => stoneCourses(k, -Wd / 2, Wd / 2, 0, Hh, so));
  k.at(0, 0, zb, Math.PI, () => stoneCourses(k, -Wd / 2, Wd / 2, 0, Hh, { ...so, seed: seed + 1 }));
  for (const sx of [-1, 1])
    k.at((sx * Wd) / 2, 0, (zf + zb) / 2, (sx * Math.PI) / 2, () =>
      stoneCourses(k, -(zf - zb) / 2, (zf - zb) / 2, 0, Hh, { ...so, seed: seed + 2 + sx }),
    );
  // crenellations
  const nM = Math.round(Wd / 0.5);
  for (let i = 0; i < nM; i++) {
    if (i % 2) continue;
    const x = -Wd / 2 + (i * Wd) / nM;
    const m = mul(pal[i % 3], 0.95);
    k.box(x, Hh, zf - 0.28, x + Wd / nM, Hh + 0.34, zf, m, mul(m, 1.12), 8);
    if (winter) snowLump(k, x + Wd / nM / 2, Hh + 0.34, zf - 0.14, Wd / nM / 2, 0.05, 0.15, i);
  }
  for (let i = 0; i < nM; i++) {
    if (i % 2) continue;
    const x = -Wd / 2 + (i * Wd) / nM;
    k.box(x, Hh, zb, x + Wd / nM, Hh + 0.34, zb + 0.28, pal[2], pal[0], 8);
  }
  k.box(-Wd / 2, Hh - 0.14, zf - 0.02, Wd / 2, Hh, zf + 0.1, mul(pal[1], 1.05), mul(pal[1], 1.15), 8);
  // arched portal with voussoirs and carved double doors
  k.at(0, 0, zf + 0.0, 0, () => {
    const r = 0.9;
    const ys = 1.6;
    const wood = mottle(hex(0x4a3224), seed, 0.1, 5, 0.1);
    const pts: [number, number, number][] = [
      [-r, 0, 0.07],
      [r, 0, 0.07],
      [r, ys, 0.07],
    ];
    for (let i = 1; i < 12; i++) {
      const a = (i / 12) * Math.PI;
      pts.push([Math.cos(a) * r, ys + Math.sin(a) * r, 0.07]);
    }
    pts.push([-r, ys, 0.07]);
    k.poly(
      pts,
      pts.map((p) => mul(wood(p[0], p[1], 0), 0.85 + (p[1] / 2.5) * 0.2)),
      pts.map(() => [0, 0, 1] as const),
    );
    // plank grooves and brass bands
    for (let i = 1; i < 10; i++) {
      const gx = -r + (2 * r * i) / 10;
      const gh = ys + Math.sqrt(Math.max(0, r * r - gx * gx));
      k.box(gx - 0.008, 0, 0.07, gx + 0.008, gh - 0.03, 0.078, P.dark, P.dark, 8);
    }
    k.box(-0.012, 0, 0.07, 0.012, ys + r - 0.03, 0.09, P.dark, P.dark, 8);
    k.with('brass', () => {
      for (const fy of [0.45, 1.25, 2.0]) {
        const hw = fy > ys ? Math.sqrt(Math.max(0, r * r - (fy - ys) ** 2)) : r;
        k.box(-hw + 0.03, fy - 0.05, 0.078, hw - 0.03, fy + 0.05, 0.095, P.brassDark, P.brass, 8);
        for (let i = 0; i < 7; i++)
          k.blob(-hw + 0.12 + (i * (2 * hw - 0.24)) / 6, fy, 0.105, 0.025, 0.025, 0.018, P.brass, 5, 2, 0, i);
      }
      for (const sx of [-1, 1])
        k.at(
          sx * 0.2,
          1.1,
          0.11,
          0,
          () =>
            k.lathe(
              [
                [0.06, 0],
                [0.06, 0.012],
              ],
              8,
              P.brass,
              true,
            ),
          Math.PI / 2,
        );
      // star medallion
      const pts2: [number, number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const rr = i % 2 === 0 ? 0.3 : 0.13;
        pts2.push([Math.cos(a) * rr, 1.55 + Math.sin(a) * rr, 0.12]);
      }
      k.poly(
        pts2,
        [P.brass],
        pts2.map(() => [0, 0, 1] as const),
      );
    });
    k.with('glow', () => {
      const gp: [number, number, number][] = [];
      for (let i = 0; i < 12; i++)
        gp.push([Math.cos((i / 12) * 6.283) * 0.09, 1.55 + Math.sin((i / 12) * 6.283) * 0.09, 0.125]);
      k.poly(
        gp,
        [hex(0xfff0b8)],
        gp.map(() => [0, 0, 1] as const),
      );
    });
    // voussoirs
    const nv = 13;
    for (let i = 0; i < nv; i++) {
      const a0 = (i / nv) * Math.PI;
      const a1 = ((i + 1) / nv) * Math.PI;
      const r0 = r;
      const r1 = r + 0.2 + (i % 2) * 0.04;
      const m = mul(pal[i % 3], 1.0 + (i % 2) * 0.1);
      const p = (a: number, rr2: number, z: number): [number, number, number] => [
        Math.cos(a) * rr2,
        ys + Math.sin(a) * rr2,
        z,
      ];
      k.quad(
        p(a0, r0, 0.14),
        p(a1, r0, 0.14),
        p(a1, r1, 0.14),
        p(a0, r1, 0.14),
        [mul(m, 0.95), mul(m, 0.95), m, m],
        [
          [0, 0, 1],
          [0, 0, 1],
          [0, 0, 1],
          [0, 0, 1],
        ],
      );
      k.quad(p(a0, r1, 0.14), p(a1, r1, 0.14), p(a1, r1, 0.0), p(a0, r1, 0.0), mul(m, 0.8));
      k.quad(p(a0, r0, 0.0), p(a1, r0, 0.0), p(a1, r0, 0.14), p(a0, r0, 0.14), mul(m, 0.7));
    }
    for (const sx of [-1, 1])
      for (let j = 0; j < 4; j++) {
        const m = mul(pal[(j + 1) % 3], 1 + (j % 2) * 0.1);
        k.box(
          sx * (r + 0.2) - (sx > 0 ? 0.2 : 0),
          j * (ys / 4),
          0,
          sx * (r + 0.2) + (sx > 0 ? 0 : 0.2),
          (j + 1) * (ys / 4) - 0.02,
          0.14,
          m,
          mul(m, 1.1),
          8,
        );
      }
    // threshold steps
    for (let i = 0; i < 2; i++)
      k.box(
        -1.35 + i * 0.1,
        0,
        0.0,
        1.35 - i * 0.1,
        0.09 * (2 - i),
        0.14 + (i + 1) * 0.05,
        mul(P.stoneC, 0.95 - i * 0.05),
        mul(P.stoneC, 1.1),
        8,
      );
    // great star above the arch, plus banners
    k.at(0, 3.0 - 0.0, 0, 0, () => void 0);
  });
  // round corner turrets with conical slate caps and glowing slits
  for (const sx of [-1, 1])
    k.at(sx * (Wd / 2 - 0.45), 0, zf - 0.3, 0, () => {
      const r = 0.42;
      const th = Hh + 0.75;
      k.lathe(
        [
          [r + 0.1, 0],
          [r + 0.08, 0.3],
          [r, 0.34],
        ],
        12,
        mottle(pal[1], seed + 7, 0.12, 4, 0.2),
        true,
      );
      k.lathe(
        [
          [r, 0.34],
          [r - 0.03, th],
        ],
        12,
        mottle(pal[0], seed + 8, 0.12, 5, 0.08),
        false,
      );
      for (let i = 0; i < 9; i++)
        k.lathe(
          [
            [r - 0.005 + 0.04, 0.34 + i * 0.42],
            [r + 0.045, 0.34 + i * 0.42 + 0.03],
            [r - 0.01, 0.34 + i * 0.42 + 0.03],
          ],
          12,
          mul(pal[(i + 1) % 3], 0.8),
          false,
        );
      k.lathe(
        [
          [r + 0.08, th - 0.04],
          [r + 0.08, th + 0.1],
          [r - 0.03, th + 0.1],
        ],
        12,
        mul(pal[1], 1.1),
        true,
      );
      for (let i = 0; i < 2; i++) {
        const a = Math.PI / 2 - 0.5 + i * 1.0;
        k.at(Math.cos(a) * (r - 0.01), 0, Math.sin(a) * (r - 0.01), Math.PI / 2 - a, () => {
          k.with('glow', () =>
            k.quad(
              [-0.05, 1.5, 0.012],
              [0.05, 1.5, 0.012],
              [0.05, 2.1, 0.012],
              [-0.05, 2.1, 0.012],
              [hex(0xffc060), hex(0xffc060), hex(0xe8923a), hex(0xe8923a)],
            ),
          );
          k.box(-0.07, 1.46, 0, 0.07, 1.5, 0.04, P.timberDark, P.timberDark, 8);
        });
      }
      k.lathe(
        [
          [r + 0.1, th + 0.1],
          [r + 0.08, th + 0.3],
          [r * 0.6, th + 0.85],
          [r * 0.2, th + 1.35],
          [0.0, th + 1.5],
        ],
        12,
        mottle(winter ? mix(P.slate, P.snow, 0.5) : P.slate, seed + 9, 0.14, 8, 0),
        true,
      );
      k.with('brass', () => {
        k.box(-0.01, th + 1.45, -0.01, 0.01, th + 1.8, 0.01, P.brass, P.brass, 8);
        k.blob(0, th + 1.84, 0, 0.05, 0.05, 0.05, P.brass, 6, 3, 0, 3);
      });
    });
  void ivy;
  void hangLantern;
  void hash3;
  void rng;
}
