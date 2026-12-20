// Landmarks: lighthouse, lookout, windmill, mine mouth, hall gate.
import { type Ctx, doorX } from './common.ts';
import { FL } from './gable.ts';
import { type C, hash3, hex, type Kit, mix, mottle, mul, rng } from './kit.ts';
import {
  doorAt,
  flowerBed,
  hangLantern,
  ivy,
  P,
  plaster,
  plinth,
  signBracket,
  snowLump,
  stoneCourses,
  timberFrame,
  windowAt,
  wing,
} from './parts.ts';

/** four-sided pyramid roof of tiles centred on (0, y, 0) in the current frame */
export function pyramidRoof(
  k: Kit,
  half: number,
  y: number,
  rise: number,
  o: { base: C; alt: C; seed: number; snow: number; tw?: number; th?: number; kind?: 'scallop' | 'shake' },
): void {
  const over = 0.16;
  const hh = half + over;
  const drop = (over * rise) / half;
  const a = rise + drop;
  const L = Math.hypot(a, hh);
  for (let i = 0; i < 4; i++)
    k.at(0, 0, 0, (i * Math.PI) / 2, () => {
      k.tileRoof({
        O: [-hh, y - drop, hh],
        U: [1, 0, 0],
        V: [0, a / L, -hh / L],
        lu: hh * 2,
        lv: L,
        kind: o.kind ?? 'scallop',
        base: o.base,
        alt: o.alt,
        tw: o.tw ?? 0.22,
        th: o.th ?? 0.15,
        seed: o.seed + i,
        snow: o.snow,
        topRatio: 0,
      });
    });
}

function ring(
  k: Kit,
  r: number,
  y: number,
  n: number,
  bw: number,
  bh: number,
  col: C,
  material: 'matte' | 'brass' = 'matte',
): void {
  k.with(material, () => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const len = (Math.PI * 2 * r) / n + 0.02;
      k.at(Math.cos(a) * r, y, Math.sin(a) * r, -a + Math.PI / 2, () =>
        k.box(-len / 2, 0, -bw / 2, len / 2, bh, bw / 2, col, col, 8),
      );
    }
  });
}

export function lighthouse(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 700 + v * 5;
  const dX = doorX('lighthouse', w);
  const tz = -h / 2 + 1.35;
  const R0 = 1.05;
  const R1 = 0.66;
  const H = 6.0;
  const rr = (y: number) => R0 + ((R1 - R0) * y) / H;
  const cols: readonly [C, C] =
    v === 0 ? [P.berry, hex(0xeee3c8)] : v === 1 ? [P.indigo, hex(0xeee3c8)] : [hex(0x3c4a44), hex(0xe5cf98)];
  k.at(0, 0, tz, 0, () => {
    // rock footing
    k.lathe(
      [
        [R0 + 0.16, 0],
        [R0 + 0.14, 0.45],
        [R0 + 0.02, 0.55],
      ],
      14,
      mottle(P.stoneB, seed, 0.14, 4, 0.2),
      true,
    );
    const nb = 5;
    const y0 = 0.55;
    const bh = (H - y0) / nb;
    for (let i = 0; i < nb; i++) {
      const ya = y0 + i * bh;
      const yb = ya + bh;
      const c0 = cols[i % 2];
      k.lathe(
        [
          [rr(ya) + 0.005, ya],
          [rr(yb), yb],
        ],
        16,
        mottle(c0, seed + i, 0.07, 2.2, i === 0 ? 0.2 : 0.06),
        false,
      );
      k.lathe(
        [
          [rr(yb) + 0.045, yb - 0.03],
          [rr(yb) + 0.045, yb + 0.03],
          [rr(yb), yb + 0.03],
        ],
        16,
        mul(cols[1], 0.85),
        false,
      );
    }
    // windows spiralling up the seaward side
    for (let i = 0; i < 4; i++) {
      const y = 1.5 + i * 1.15;
      const phi = 0.5 + i * 0.55 - 0.6;
      const r = rr(y) - 0.004;
      k.at(Math.sin(phi) * r, 0, Math.cos(phi) * r, phi, () =>
        windowAt(k, 0, y, 0.26, 0.42, {
          seed: seed + i,
          trim: P.timberDark,
          arch: true,
          mull: 'none',
          snow: winter,
          sill: false,
          frameW: 0.05,
        }),
      );
    }
    // gallery
    const gy = H;
    const gr = rr(H) + 0.32;
    k.lathe(
      [
        [rr(H) + 0.05, gy - 0.2],
        [gr, gy - 0.12],
        [gr, gy + 0.04],
        [gr - 0.02, gy + 0.08],
        [rr(H) - 0.05, gy + 0.08],
      ],
      16,
      mottle(P.stoneC, seed + 9, 0.1, 4, 0),
    );
    ring(k, rr(H) + 0.14, gy - 0.3, 12, 0.08, 0.12, P.stoneB);
    ring(k, gr - 0.04, gy + 0.46, 16, 0.04, 0.05, P.brassDark, 'brass');
    k.with('brass', () => {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        k.box(
          Math.cos(a) * (gr - 0.04) - 0.012,
          gy + 0.08,
          Math.sin(a) * (gr - 0.04) - 0.012,
          Math.cos(a) * (gr - 0.04) + 0.012,
          gy + 0.5,
          Math.sin(a) * (gr - 0.04) + 0.012,
          P.brassDark,
          P.brassDark,
          8,
        );
      }
    });
    if (winter)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        snowLump(k, Math.cos(a) * (gr - 0.15), gy + 0.1, Math.sin(a) * (gr - 0.15), 0.26, 0.05, 0.2, i);
      }
    // lantern room
    const lr = 0.5;
    const ly = gy + 0.08;
    const lh = 0.95;
    // Resting glass. The working light lives on the moving Beacon so a
    // dark tower does not advertise protection in the bay.
    k.with('matte', () =>
      k.lathe(
        [
          [lr * 0.95, ly + 0.1],
          [lr * 0.95, ly + lh],
        ],
        8,
        (_x, y) => mix(hex(0x264e60), hex(0x95c7cf), Math.min(1, (y - ly) / lh)),
        false,
      ),
    );
    k.with('brass', () => {
      k.lathe(
        [
          [lr + 0.05, ly],
          [lr + 0.05, ly + 0.1],
          [lr, ly + 0.1],
        ],
        8,
        P.brassDark,
        true,
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        k.box(
          Math.cos(a) * lr - 0.022,
          ly + 0.1,
          Math.sin(a) * lr - 0.022,
          Math.cos(a) * lr + 0.022,
          ly + lh,
          Math.sin(a) * lr + 0.022,
          P.brass,
          P.brass,
          8,
        );
      }
      k.lathe(
        [
          [lr + 0.08, ly + lh],
          [lr + 0.08, ly + lh + 0.06],
          [lr * 0.9, ly + lh + 0.06],
        ],
        8,
        P.brassDark,
        true,
      );
    });
    // domed copper roof
    k.lathe(
      [
        [lr + 0.14, ly + lh + 0.05],
        [lr + 0.1, ly + lh + 0.2],
        [lr * 0.7, ly + lh + 0.42],
        [lr * 0.3, ly + lh + 0.62],
        [0.03, ly + lh + 0.72],
      ],
      8,
      mottle(hex(0x4a6a60), seed + 3, 0.14, 5, 0),
      true,
    );
    k.with('brass', () => {
      k.blob(0, ly + lh + 0.76, 0, 0.07, 0.07, 0.07, P.brass, 6, 3, 0, 1);
      k.box(-0.01, ly + lh + 0.8, -0.01, 0.01, ly + lh + 1.15, 0.01, P.brass, P.brass, 8);
      k.box(-0.15, ly + lh + 1.0, -0.006, 0.15, ly + lh + 1.04, 0.006, P.brass, P.brass, 8);
    });
    if (winter) snowLump(k, 0, ly + lh + 0.5, 0, lr * 0.6, 0.08, lr * 0.6, 7);
  });
  // keeper's cottage at the foot, door on the front
  const spanW = 2.3;
  const zf = h / 2 - 0.5;
  const zb = tz + 0.2;
  const len = zf - zb;
  const look = {
    plaster: hex(0xe6d8b6),
    roof: v === 1 ? P.slate : P.tile,
    alt: v === 1 ? P.slateAlt : P.tileAlt,
    door: [P.pine, P.berry, P.mustard][v],
  };
  plinth(k, -spanW / 2, spanW / 2, zb, zf, 0.3, seed + 3, winter);
  wing(k, {
    x: 0,
    z: (zf + zb) / 2,
    y0: 0.3,
    len,
    span: spanW,
    rot90: true,
    wall: { fn: plaster(look.plaster, seed + 5), kind: 'plaster', frame: false },
    wallH: 1.55,
    rise: 0.95,
    roof: { kind: 'scallop', base: look.roof, alt: look.alt, tw: 0.24, th: 0.16, snow: c.snow },
    seed: seed + 6,
    trim: P.timber,
    over: 0.16,
    rake: 0.1,
    ends: [true, false],
  });
  k.at(0, 0, zf, 0, () => {
    doorAt(k, dX, 0.3, 0.84, {
      seed,
      col: look.door,
      trim: P.linen,
      arch: true,
      steps: 2,
      star: true,
      snow: winter,
      h: 1.55,
    });
    windowAt(k, dX - 0.78, 1.25, 0.3, 0.5, { seed: seed + 1, trim: P.linen, mull: 'none', box: false });
    windowAt(k, dX + 0.78, 1.25, 0.3, 0.5, { seed: seed + 2, trim: P.linen, mull: 'none', box: false });
    hangLantern(k, dX + 0.55, 1.95, 0, 0.2, 0.8);
  });
  flowerBed(k, 1.0, zf + 0.18, 0.5, seed + 4, FL[v % 3], 0.24);
  void ivy;
  void timberFrame;
  void hash3;
}

export function lookout(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 800 + v * 4;
  const dX = doorX('lookout', w);
  const B = 1.7;
  const zc = -0.1;
  const baseH = 1.9;
  const stoneP = [P.stoneA, P.stoneB, P.stoneC, P.stoneD];
  k.box(-B / 2, 0, zc - B / 2, B / 2, baseH, zc + B / 2, hex(0x3d3832), P.stoneB, 8);
  const so = { seed, palette: stoneP, depth: 0.05, rowH: 0.21 };
  k.at(0, 0, zc + B / 2, 0, () => stoneCourses(k, -B / 2, B / 2, 0, baseH, so));
  k.at(0, 0, zc - B / 2, Math.PI, () => stoneCourses(k, -B / 2, B / 2, 0, baseH, { ...so, seed: seed + 1 }));
  k.at(B / 2, 0, zc, Math.PI / 2, () => stoneCourses(k, -B / 2, B / 2, 0, baseH, { ...so, seed: seed + 2 }));
  k.at(-B / 2, 0, zc, -Math.PI / 2, () => stoneCourses(k, -B / 2, B / 2, 0, baseH, { ...so, seed: seed + 3 }));
  k.at(0, 0, zc + B / 2 + 0.0, 0, () => {
    doorAt(k, dX, 0, 0.74, {
      seed,
      col: [P.pine, P.berry, P.indigo][v],
      trim: P.stoneC,
      arch: true,
      steps: 0,
      star: false,
      snow: winter,
      h: 1.4,
    });
  });
  // narrow slit windows
  for (const sx of [-1, 1])
    k.at((sx * B) / 2, 0, zc, (sx * Math.PI) / 2, () =>
      windowAt(k, 0, 1.0, 0.18, 0.5, {
        seed: seed + 5,
        trim: P.stoneC,
        mull: 'none',
        arch: true,
        snow: winter,
        sill: false,
      }),
    );
  // cantilevered deck with rail and corbels
  const dy = baseH;
  const D = 2.4;
  const tdeck = mottle(P.timberLight, seed + 2, 0.1, 5, 0);
  k.box(
    -D / 2,
    dy,
    zc - D / 2,
    D / 2,
    dy + 0.12,
    zc + D / 2,
    tdeck,
    mottle(mul(P.timberLight, 1.1), seed + 3, 0.1, 6, 0),
    8,
  );
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      k.at(
        sx * (B / 2 - 0.1),
        dy,
        zc + sz * (B / 2 - 0.1),
        Math.atan2(sx, sz),
        () => k.box(-0.05, -0.4, 0, 0.05, 0.0, 0.5, P.timber, P.timber, 8),
        0,
      );
  const rh = 0.55;
  const nP = 6;
  for (const side of [0, 1, 2, 3]) {
    k.at(0, 0, zc, (side * Math.PI) / 2, () => {
      const zz = D / 2 - 0.05;
      for (let i = 0; i <= nP; i++) {
        const x = -D / 2 + 0.05 + (i * (D - 0.1)) / nP;
        k.box(x - 0.025, dy + 0.12, zz - 0.025, x + 0.025, dy + 0.12 + rh, zz + 0.025, P.timberLight, P.timberLight, 8);
      }
      k.box(
        -D / 2,
        dy + 0.12 + rh,
        zz - 0.04,
        D / 2,
        dy + 0.12 + rh + 0.06,
        zz + 0.04,
        P.timberLight,
        P.timberLight,
        8,
      );
    });
  }
  // timber watch cabin
  const cb = 1.3;
  const cy0 = dy + 0.12;
  const ch = 1.05;
  const cf = mottle(hex(0x9a7a56), seed + 6, 0.08, 3, 0);
  k.box(-cb / 2, cy0, zc - cb / 2, cb / 2, cy0 + ch, zc + cb / 2, cf, cf, 8 | 4);
  for (let i = 0; i < 4; i++)
    k.at(0, 0, zc, (i * Math.PI) / 2, () => {
      k.at(0, 0, cb / 2, 0, () => {
        timberFrame(k, -cb / 2, cb / 2, cy0, cy0 + ch, { seed: seed + i, posts: 2, col: P.timberDark, t: 0.08 });
        windowAt(k, 0, cy0 + 0.55, 0.6, 0.42, {
          seed: seed + 10 + i,
          trim: P.timberDark,
          mull: 'grid',
          snow: winter,
          sill: false,
          lit: 1.15,
        });
      });
    });
  k.at(0, 0, zc, 0, () =>
    pyramidRoof(k, cb / 2 + 0.1, cy0 + ch, 1.0, {
      base: [P.shake, hex(0x5b6a4a), P.slate][v],
      alt: [P.shakeAlt, hex(0x6f7c54), P.slateAlt][v],
      seed,
      snow: c.snow,
    }),
  );
  // brass beacon lantern at the peak
  k.at(0, 0, zc, 0, () => {
    const py = cy0 + ch + 1.0 + 0.0;
    k.with('brass', () => {
      k.box(-0.012, py - 0.05, -0.012, 0.012, py + 0.2, 0.012, P.brass, P.brass, 8);
      k.lathe(
        [
          [0.0, py + 0.2],
          [0.07, py + 0.2],
          [0.1, py + 0.33],
          [0.0, py + 0.33],
        ],
        8,
        P.brassDark,
        true,
      );
    });
    k.with('glow', () =>
      k.lathe(
        [
          [0.075, py + 0.2],
          [0.095, py + 0.32],
        ],
        8,
        hex(0xffe29a),
        false,
      ),
    );
    k.with('brass', () => k.blob(0, py + 0.4, 0, 0.05, 0.05, 0.05, P.brass, 6, 3, 0, 1));
  });
  void h;
  void w;
  void rng;
  void plaster;
}

export function windmill(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 900 + v * 4;
  const dX = doorX('windmill', w);
  const R0 = 0.9;
  const R1 = 0.6;
  const H = 2.75;
  const rr = (y: number) => R0 + ((R1 - R0) * y) / H;
  const zc = 0.0;
  k.at(0, 0, zc, 0, () => {
    const stoneH = 1.2;
    k.lathe(
      [
        [R0 + 0.08, 0],
        [R0 + 0.05, 0.25],
        [rr(0.3), 0.3],
      ],
      14,
      mottle(P.stoneB, seed, 0.16, 4, 0.25),
      true,
    );
    k.lathe(
      [
        [rr(0.3) + 0.002, 0.3],
        [rr(stoneH), stoneH],
      ],
      14,
      mottle(P.stoneC, seed + 1, 0.16, 5, 0.1),
      false,
    );
    for (let i = 0; i < 34; i++) {
      const a = hash3(i, 1, seed, 2) * 6.283;
      const y = 0.4 + hash3(i, 2, seed, 3) * (stoneH - 0.5);
      const r = rr(y);
      k.at(Math.cos(a) * r, y, Math.sin(a) * r, -a + Math.PI / 2, () =>
        k.blob(
          0,
          0,
          0.0,
          0.11,
          0.065,
          0.045,
          mul([P.stoneA, P.stoneC, P.stoneD][i % 3], 0.9 + hash3(i, 5, seed, 4) * 0.3),
          5,
          2,
          0.1,
          i,
        ),
      );
    }
    k.lathe(
      [
        [rr(stoneH) + 0.04, stoneH - 0.03],
        [rr(stoneH) + 0.04, stoneH + 0.04],
        [rr(stoneH), stoneH + 0.04],
      ],
      14,
      hex(0xd6cdb4),
      false,
    );
    const wcol = [hex(0xe9dfc5), hex(0xe2d3b0), hex(0xd6cbb8)][v];
    k.lathe(
      [
        [rr(stoneH), stoneH + 0.04],
        [rr(H), H],
      ],
      14,
      plaster(wcol, seed + 2, 0.12),
      false,
    );
    k.lathe(
      [
        [rr(H) + 0.1, H - 0.02],
        [rr(H) + 0.14, H + 0.05],
        [rr(H) - 0.02, H + 0.1],
      ],
      14,
      P.timberDark,
      true,
    );
    // dome roof, cedar shingles by banded colours
    const roofC = [P.shake, hex(0x5a4a3a), hex(0x4f5a4a)][v];
    k.lathe(
      [
        [rr(H) + 0.14, H + 0.08],
        [0.58, H + 0.3],
        [0.48, H + 0.55],
        [0.3, H + 0.74],
        [0.1, H + 0.88],
        [0, H + 0.92],
      ],
      14,
      mottle(roofC, seed + 3, 0.2, 9, 0),
      true,
    );
    for (let i = 0; i < 5; i++) {
      const y = H + 0.16 + i * 0.15;
      const r = [0.62, 0.54, 0.46, 0.34, 0.2][i];
      k.lathe(
        [
          [r + 0.025, y],
          [r, y + 0.03],
        ],
        14,
        mul(roofC, 0.75),
        false,
      );
    }
    if (winter) snowLump(k, 0, H + 0.62, 0, 0.36, 0.1, 0.36, 3);
    k.with('brass', () => {
      k.blob(0, H + 0.96, 0, 0.05, 0.05, 0.05, P.brass, 6, 3, 0, 1);
      k.box(-0.01, H + 0.96, -0.01, 0.01, H + 1.2, 0.01, P.brass, P.brass, 8);
    });
    // windows and door on the front
    for (const [ph, y] of [
      [0.6, 1.55],
      [-0.62, 1.7],
      [1.7, 1.6],
    ] as const) {
      const r = rr(y);
      k.at(Math.sin(ph) * (r - 0.02), 0, Math.cos(ph) * (r - 0.02), ph, () =>
        windowAt(k, 0, y, 0.26, 0.38, {
          seed: seed + y * 10,
          trim: P.timberDark,
          arch: true,
          mull: 'cross',
          snow: winter,
          sill: false,
          frameW: 0.045,
        }),
      );
    }
  });
  const fr = rr(0.3) - 0.05;
  k.at(0, 0, zc + fr + 0.0, 0, () => {
    doorAt(k, dX, 0.0, 0.7, {
      seed,
      col: [P.pine, P.berry, P.indigo][v],
      trim: P.timber,
      arch: true,
      steps: 0,
      star: false,
      snow: winter,
      h: 1.35,
    });
    k.box(dX - 0.55, 0, 0, dX + 0.55, 0.07, 0.085, mul(P.stoneC, 0.95), P.stoneC, 8);
    signBracket(k, 0.72, 1.85, 'loaf', seed, 0.08);
  });
  // sails: X shape on a hub at the front of the cap
  const hubY = H + 0.2;
  const hubZ = rr(H) + 0.3;
  k.at(0, hubY, hubZ, 0, () => {
    k.with('brass', () =>
      k.at(
        0,
        0,
        -0.3,
        0,
        () =>
          k.lathe(
            [
              [0.12, 0.0],
              [0.12, 0.3],
            ],
            8,
            P.brassDark,
            true,
          ),
        Math.PI / 2,
      ),
    );
    k.blob(0, 0, 0.0, 0.1, 0.1, 0.1, P.timberDark, 7, 3, 0, 2);
    const first = k.parts.matte.pos.length / 3;
    const cloth = mix(hex(0xe9dfc6), hex(0xcfc3a6), 0.3);
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI / 4 + (i * Math.PI) / 2;
      k.at(
        0,
        0,
        0,
        0,
        () => {
          const S = 1.42;
          const wd = 0.28;
          k.box(-0.025, 0.1, -0.03, 0.025, S, 0.03, P.timberDark, P.timberDark, 8);
          // lattice frame offset to one side
          k.box(0.025, 0.28, -0.025, 0.045, S, 0.03, P.timber, P.timber, 8);
          k.box(0.025 + wd, 0.28, -0.025, 0.045 + wd, S, 0.03, P.timber, P.timber, 8);
          const nr = 6;
          for (let r = 0; r <= nr; r++) {
            const yy = 0.28 + (r * (S - 0.28 - 0.03)) / nr;
            k.box(0.025, yy, -0.025, 0.045 + wd, yy + 0.03, 0.03, P.timber, P.timber, 8);
            if (r < nr) {
              const y2 = 0.28 + ((r + 1) * (S - 0.28 - 0.03)) / nr;
              k.quad(
                [0.045, yy + 0.03, 0.012],
                [0.025 + wd, yy + 0.03, 0.012],
                [0.025 + wd, y2, 0.012],
                [0.045, y2, 0.012],
                [mul(cloth, 0.92), mul(cloth, 0.92), cloth, cloth],
                [
                  [0, 0, 1],
                  [0, 0, 1],
                  [0, 0, 1],
                  [0, 0, 1],
                ],
              );
            }
          }
        },
        0,
        ang,
      );
    }
    // Record only the four sails, after the hub and shaft. The shared
    // vertex shader uses this pivot for the painted and shadow passes.
    const skin = k.parts.matte;
    const count = skin.pos.length / 3;
    skin.uv ??= new Array(count * 2).fill(0);
    for (let i = first; i < count; i++) {
      skin.uv[2 * i] = -4;
      skin.uv[2 * i + 1] = hubY;
    }
  });
  void ivy;
  void h;
  void w;
}
