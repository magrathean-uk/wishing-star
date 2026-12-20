// Landmark towers by the bay and village.
import { FL } from './gable.ts';
import { type Ctx, doorX } from './common.ts';
import { type C, type Kit, hash3, hex, mix, mottle, mul } from './kit.ts';
import { doorAt, P, plaster, snowLump, windowAt, wing } from './parts.ts';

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
  const R0 = 1.211;
  const R1 = 0.779;
  const H = 6.0;
  const rr = (y: number) => R0 + ((R1 - R0) * y) / H;
  const cols: readonly [C, C] = [hex(0xca4830), hex(0xfce7bb)];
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
    // Two lights above the door, and a pair facing out to sea.
    for (let i = 0; i < 4; i++) {
      const y = 2.965 + (i % 2) * 1.491;
      const phi = i < 2 ? 0 : Math.PI;
      const r = rr(y) - 0.004;
      k.at(Math.sin(phi) * r, 0, Math.cos(phi) * r, phi, () =>
        windowAt(k, 0, y, 0.437, 0.574, {
          seed: seed + i,
          trim: P.timberDark,
          arch: true,
          mull: 'cross',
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
    const lr = 0.662;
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
      mottle(hex(0xd9572f), seed + 3, 0.14, 5, 0),
      true,
    );
    k.with('brass', () => {
      k.blob(0, ly + lh + 0.76, 0, 0.07, 0.07, 0.07, P.brass, 6, 3, 0, 1);
      k.box(-0.01, ly + lh + 0.8, -0.01, 0.01, ly + lh + 1.15, 0.01, P.brass, P.brass, 8);
      k.box(-0.15, ly + lh + 1.0, -0.006, 0.15, ly + lh + 1.04, 0.006, P.brass, P.brass, 8);
    });
    if (winter) snowLump(k, 0, ly + lh + 0.5, 0, lr * 0.6, 0.08, lr * 0.6, 7);
  });
  // A raised approach bridges the tower's footing and the fixed door
  // tile. The lantern room above stays aligned with Beacon.
  const zf = tz + 1.152;
  k.at(dX, 0, zf, 0, () => {
    k.blob(0, 1.02, -0.083, 0.603, 1.008, 0.197, hex(0xb69977), 16, 8, 0);
    k.at(0, 0, 0.086, 0, () =>
      doorAt(k, 0, 0.405, 0.802, {
        seed,
        trim: hex(0xb68149),
        col: hex(0x90502c),
        arch: true,
        steps: 0,
        snow: winter,
        h: 1.426,
      }),
    );
  });
  k.with('stone', () => {
    for (let i = 0; i < 5; i++) {
      const top = 0.436 - i * 0.087;
      k.cbox(
        0,
        top / 2,
        zf + 0.114 + i * 0.283,
        1.143 + i * 0.097,
        top,
        0.311,
        P.stoneC,
        winter ? P.snow : hex(0xe2c29d),
      );
    }
  });
}

export function lookout(c: Ctx): void {
  const { k, w, v, winter } = c;
  const timber = hex(0x915020),
    gold = hex(0xc27d36);
  const deck = 2.454,
    top = 4.125,
    seed = 93 + v;
  const beam = (x: number, y: number, z: number, w: number, h: number, d: number, angle: number) => {
    k.at(x, y, z, 0, () => k.cbox(0, 0, 0, w, h, d, mottle(timber, seed, 0.13), undefined, 0), 0, angle);
  };
  k.with('timber', () => {
    for (const side of [-1, 1]) {
      for (const z of [-0.898, 0.691]) {
        beam(side * 1.008, deck / 2, z, 0.205, deck, 0.211, side * 0.054);
        k.cyl(side * 1.073, 0, z, 0.182, 0.143, 0.294, 9, gold);
        beam(side * 0.634, 1.962, z, 0.139, 1.091, 0.132, -side * 0.677);
        beam(side * 0.932, 3.343, z, 0.158, 1.788, 0.151, 0);
      }
      for (const s of [-1, 1])
        k.at(side * 0.996, 1.284, -0.119, Math.PI / 2, () => beam(0, 0, 0, 0.13, 2.262, 0.163, s * 0.797));
    }
    for (let i = -5; i <= 5; i++) k.cbox(i * 0.233, deck, -0.157, 0.218, 0.171, 2.415, woodShade(i), undefined, 0);
    k.cbox(0, deck - 0.073, 1.013, 2.694, 0.233, 0.176, timber, undefined, 0);
    for (let i = 0; i < 4; i++) {
      k.at(0, deck, -0.147, (i * Math.PI) / 2, () => {
        const gap = i === 0;
        for (let j = -4; j <= 4; j++) {
          if (gap && Math.abs(j) < 2) continue;
          k.cbox(j * 0.264, 0.449, 0.991, 0.097, 0.827, 0.106, gold);
        }
        if (gap)
          for (const s of [-1, 1]) k.cbox(s * 0.816, 0.861, 0.991, 0.774, 0.116, 0.155, timber, winter ? P.snow : gold);
        else k.cbox(0, 0.861, 0.991, 2.271, 0.123, 0.163, timber, winter ? P.snow : gold);
      });
    }
    const door = doorX('lookout', w);
    k.at(
      door,
      deck / 2,
      1.237,
      0,
      () => {
        for (const s of [-1, 1]) k.cyl(s * 0.398, -1.228, 0, 0.051, 0.068, 2.563, 8, timber);
        for (let i = 0; i < 9; i++) k.cbox(0, -1.037 + i * 0.271, 0, 0.896, 0.084, 0.155, gold, undefined, 0);
      },
      -0.136,
    );
  });
  for (let i = 0; i < 4; i++)
    k.blob((i < 2 ? -1 : 1) * (0.733 + 0.309 * (i % 2)), deck - 0.041, 1.109, 0.044, 0.051, 0.032, P.iron);
  wing(k, {
    x: 0,
    z: -0.152,
    y0: top,
    len: 2.212,
    span: 2.113,
    wallH: 0.086,
    rise: 0.796,
    rot90: true,
    wall: { kind: 'board', fn: mottle(gold, seed) },
    roof: { kind: 'scallop', base: hex(0xbe5724), alt: hex(0xed8341), tw: 0.341, th: 0.232, snow: c.snow },
    trim: timber,
    over: 0.165,
    seed,
  });
}

const woodShade = (i: number) => mul(hex(0xb17439), 1 + 0.112 * Math.sin(i * 2.65));

export function windmill(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 900 + v * 4;
  const dX = doorX('windmill', w);
  const R0 = 1.193;
  const R1 = 0.711;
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
    const roofC = [hex(0xc05c23), hex(0xb35320), hex(0xcd6c2a)][v];
    k.lathe(
      [
        [rr(H) + 0.14, H + 0.08],
        [0.749, H + 0.3],
        [0.545, H + 0.55],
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
      const r = [0.816, 0.74, 0.615, 0.452, 0.31][i];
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
      k.blob(0, H + 1.026, 0, 0.145, 0.153, 0.145, hex(0xc66a2b), 10, 5, 0, 1);
      k.box(-0.01, H + 0.96, -0.01, 0.01, H + 1.2, 0.01, P.brass, P.brass, 8);
    });
    // windows and door on the front
    for (const [ph, y] of [
      [0.873, 1.12],
      [-0.873, 1.12],
      [1.987, 1.22],
      [-1.987, 1.22],
    ] as const) {
      const r = rr(y);
      k.at(Math.sin(ph) * (r + 0.033), 0, Math.cos(ph) * (r + 0.033), ph, () =>
        windowAt(k, 0, y, 0.416, 0.548, {
          seed: seed + y * 10,
          trim: P.timberDark,
          arch: true,
          mull: 'cross',
          snow: winter,
          sill: true,
          box: true,
          flowers: FL[v],
          frameW: 0.045,
        }),
      );
    }
  });
  const fr = rr(0.3) - 0.05;
  k.at(0, 0, zc + fr + 0.0, 0, () => {
    doorAt(k, dX, 0.073, 0.742, {
      seed,
      col: hex(0x9f5323),
      trim: P.timber,
      arch: true,
      steps: 0,
      star: false,
      snow: winter,
      h: 1.35,
    });
    k.box(dX - 0.55, 0, 0, dX + 0.55, 0.07, 0.085, mul(P.stoneC, 0.95), P.stoneC, 8);
    k.cbox(0, 0.06, 0.139, 1.06, 0.12, 0.451, hex(0x977960), hex(0xe0c8a1));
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
    k.blob(0, 0, 0.054, 0.198, 0.198, 0.112, hex(0x9e5020), 12, 7, 0, 2);
    k.with('brass', () => k.blob(0, 0, 0.143, 0.092, 0.092, 0.064, P.brass, 9, 5, 0, 1));
    const first = k.parts.matte.pos.length / 3;
    const cloth = hex(0xffedce),
      rail = hex(0xbc6324);
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI / 4 + (i * Math.PI) / 2;
      k.at(
        0,
        0,
        0,
        0,
        () => {
          const wd = 0.385;
          k.cbox(0, 0.782, 0, 0.082, 1.361, 0.081, rail, rail, 0);
          k.cbox(wd, 0.871, 0, 0.052, 1.084, 0.064, rail, rail, 0);
          k.cbox(0.193, 0.832, 0.027, wd, 0.98, 0.045, cloth, cloth, 0);
          k.cbox(0.171, 0.978, 0.055, 0.186, 0.219, 0.018, i % 2 ? hex(0xc89b6b) : hex(0xada771));
          for (let j = 0; j < 5; j++) k.cbox(0.079 + j * 0.045, 1.08, 0.068, 0.011, 0.036, 0.012, rail);
          for (const y of [0.336, 1.327]) k.cbox(wd / 2, y, 0, wd + 0.195, 0.074, 0.129, rail, rail, 0);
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
  // The mill plot is three tiles wide and two deep. Flatten the tower, keeping the
  // sails in their true plane so they still trace circles around the live hub.
  const depth = h * 0.341;
  for (const part of Object.values(k.parts)) {
    for (let j = 2; j < part.pos.length; j += 3) {
      part.pos[j] = part.pos[j] * depth - 0.04;
      part.nor[j] /= depth;
      const len = Math.hypot(part.nor[j - 2], part.nor[j - 1], part.nor[j]) || 1;
      for (let m = j - 2; m <= j; m++) part.nor[m] /= len;
    }
  }
}
