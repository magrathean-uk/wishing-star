// The café and the wool shop are landmarks on the original map.
// Their elliptic walls keep the front step on the same door tile.
import { type Ctx, doorX } from './common.ts';
import { type C, type Kit, type V3, hex, mix, mul, mottle } from './kit.ts';
import { doorAt, P } from './parts.ts';

const pi = Math.PI,
  tau = 2 * pi;
const honey = hex(0xf1ab55),
  nut = hex(0x954520),
  lightWood = hex(0xc86d2b);
const sides = [-1, 1];
type Profile = readonly (readonly [radius: number, y: number])[];

/** A lathe with an oval footprint, continuous normals and optional lobes. */
function oval(k: Kit, profile: Profile, depth: number, colour: C, lobes = 0, seed = 0, steps = 40): void {
  const tint = mottle(colour, seed, 0.17, 4);
  const rings = profile.map(([r, y], j) => {
    const [ra, ya] = profile[Math.max(0, j - 1)]!,
      [rb, yb] = profile[Math.min(j + 1, profile.length - 1)]!;
    const dy = yb - ya,
      dr = ra - rb;
    return Array.from({ length: steps }, (_, i) => {
      const a = (tau * i) / steps,
        x = Math.sin(a),
        z = Math.cos(a);
      const lobe = lobes * Math.cos(5 * a);
      const w = r * (1 + lobe);
      const p: V3 = [w * x, y + lobe * y * 0.25, w * z * depth];
      const len = Math.hypot(dy * x, dr, (dy * z) / depth) || 1;
      const n: V3 = [(dy * x) / len, dr / len, (dy * z) / depth / len];
      return { p, n, c: mul(tint(...p), 1 + 2 * lobe) };
    });
  });
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < steps; i++) {
      const next = (i + 1) % steps;
      const row = [rings[j - 1]![i]!, rings[j - 1]![next]!, rings[j]![next]!, rings[j]![i]!];
      k.poly(
        row.map((v) => v.p),
        row.map((v) => v.c),
        row.map((v) => v.n),
      );
    }
}

function footing(k: Kit, rx: number, rz: number, winter: boolean): void {
  k.with('stone', () => {
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24,
        x = Math.sin(a),
        z = Math.cos(a);
      const width = (Math.hypot(rx * z, rz * x) * tau) / 24;
      const c = mul(hex(0xd4ac82), 0.85 + 0.12 * Math.sin(i * 4.2));
      k.at(rx * x, 0, rz * z, Math.atan2(rz * x, rx * z), () => {
        k.cbox(0, 0.219, 0, width * 0.985, 0.438, 0.221, c, mul(c, 1.1));
        if (winter) k.blob(0, 0.427, 0, width * 0.56, 0.092, 0.163, P.snow, 7, 3, 0.12, i);
      });
    }
  });
}

function roundWindow(k: Kit, r: number, winter: boolean): void {
  k.at(
    0,
    0,
    0,
    0,
    () => {
      k.lathe(
        [
          [r + 0.075, -0.19],
          [r + 0.138, 0.006],
          [r + 0.111, 0.092],
          [r + 0.041, 0.16],
          [r - 0.005, 0.15],
        ],
        22,
        nut,
        false,
      );
      k.lathe(
        [
          [r + 0.117, 0.079],
          [r + 0.074, 0.157],
          [r + 0.032, 0.165],
          [r - 0.011, 0.129],
        ],
        22,
        lightWood,
        false,
      );
      k.with('glow', () => k.cyl(0, 0.084, 0, r + 0.012, r + 0.012, 0.04, 22, P.glowBot));
    },
    pi / 2,
  );
  k.cbox(0, 0, 0.157, r * 2, 0.068, 0.052, nut);
  k.cbox(0, 0, 0.162, 0.068, r * 2, 0.056, nut);
  if (winter)
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.365;
      k.blob((r + 0.05) * Math.sin(a), (r + 0.05) * Math.cos(a), 0.098, 0.144, 0.077, 0.155, P.snow, 7, 4, 0.08, i + 4);
    }
}
function step(k: Kit, x: number, z: number, width: number, winter: boolean): void {
  for (const i of [0, 1]) {
    const d = 0.36 - i * 0.106;
    const y = 0.128 + i * 0.128;
    k.blob(x, y - 0.042, z, width - i * 0.067, 0.105, d, hex(0xd8ad7f), 20, 6, 0.016, i);
    k.cbox(x, y / 2, z - 0.034, (width - i * 0.067) * 1.52, y, d * 0.92, hex(0xbb8359));
    if (winter) k.blob(x, y + 0.052, z + 0.018, width - i * 0.065, 0.053, d, P.snow, 17, 4, 0.068, i);
  }
}

// A striped canvas hood with a rolled edge and seven scallops.
function canopy(k: Kit, winter: boolean): void {
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const colour = i % 2 ? hex(0xe34830) : hex(0xffebc4);
    const point = (a: number, t: number): V3 => {
      const w = 0.86 + 0.13 * Math.sin(t);
      return [w * Math.sin(a), 1.958 + Math.cos(a) * (0.621 - 0.568 * Math.sin(t)), 2.0 - 0.505 * Math.cos(t)];
    };
    const left = (i / bands - 0.5) * pi * 0.9,
      right = ((i + 1) / bands - 0.5) * pi * 0.9;
    for (let j = 0; j < 7; j++) {
      const a = (j * pi) / 14,
        b = ((j + 1) * pi) / 14;
      const p = point(left, a),
        q = point(right, a),
        r = point(right, b),
        s = point(left, b);
      k.quad(q, p, s, r, colour);
    }
    const [xl, yl, z] = point(left, pi / 2),
      [xr, yr] = point(right, pi / 2);
    k.blob((xl + xr) * 0.5, (yl + yr) * 0.5 - 0.023, z, (xr - xl) * 0.542, 0.134, 0.047, colour, 9, 5, 0);
    if (winter) {
      const [x, y] = point((left + right) / 2, 0);
      k.blob(x, y, 1.606, 0.223, 0.112, 0.124, P.snow, 8, 4, 0.1, i);
    }
  }
  for (const side of sides) {
    k.cyl(side * 0.827, 1.59, 1.685, 0.047, 0.047, 0.427, 8, nut);
    k.with('brass', () => k.blob(side * 0.827, 1.59, 1.685, 0.088, 0.103, 0.088, honey, 9, 5, 0.02));
  }
}

export function cafe(c: Ctx): void {
  const { k, winter, v } = c;
  const skin: Profile = [
    [0.01, 0.11],
    [1.31, 0.11],
    [1.69, 0.327],
    [1.94, 0.645],
    [2.147, 0.993],
    [2.279, 1.494],
    [2.32, 2.03],
    [2.26, 2.58],
    [2.09, 3.073],
    [1.876, 3.463],
    [1.527, 3.784],
    [1.123, 3.997],
    [0.822, 4.028],
    [0.558, 3.928],
    [0.323, 3.753],
    [0.05, 3.636],
  ];
  k.at(0, 0, -0.199, 0, () => {
    footing(k, 1.747, 1.335, winter);
    oval(k, skin, 0.755, [hex(0xd5321c), hex(0xc92623), hex(0xec4220)][v]!, 0.027, 42);
    if (winter)
      oval(
        k,
        [
          [1.84, 3.545],
          [1.64, 3.808],
          [1.149, 4.083],
          [0.83, 4.133],
          [0.456, 4],
          [0.024, 3.793],
        ],
        0.781,
        P.snow,
        0.046,
        7,
      );
    k.at(
      0,
      3.606,
      0,
      0,
      () => {
        k.with('timber', () =>
          k.lathe(
            [
              [0.163, 0],
              [0.118, 0.687],
              [0.175, 1.103],
              [0.177, 1.205],
            ],
            12,
            mottle(nut, v, 0.16, 3),
          ),
        );
        k.cyl(0, 1.205, 0, 0.16, 0.16, 0.012, 12, winter ? P.snow : lightWood);
      },
      0,
      0.136,
    );
    // The leaf is folded along its midrib, with a curled tip.
    const point = (t: number, edge: number): V3 => {
      const y = Math.sin(t * pi);
      return [
        -0.047 + t * 1.839,
        4.302 + 0.73 * t + 0.19 * y + edge * 0.429 * y,
        0.004 + y * (0.18 - Math.abs(edge) * 0.17) - edge * 0.302 * y,
      ];
    };
    for (let i = 0; i < 15; i++) {
      const a = i / 15,
        b = (i + 1) / 15;
      for (const side of sides) {
        const col = mix(hex(0x356415), hex(0xb2cb40), 0.24 + side * 0.13 + Math.sin(a * pi) * 0.39);
        const p = point(a, 0),
          q = point(b, 0),
          r = point(b, side),
          s = point(a, side);
        // Use the same diagonal on each side of the fold. A second
        // overlapping strip leaves thin, flickering bars along the blade.
        if (side > 0) k.quad(p, q, r, s, col);
        else k.quad(q, p, s, r, col);
      }
      k.blob(...point(a, 0), 0.138, 0.036, 0.034, hex(0xc8d764), 6, 3, 0);
      if (winter && i > 2) k.blob(...point(a, 1), 0.165, 0.081, 0.108, P.snow, 6, 3, 0.09, i);
    }
  });
  // Rounded stone entrance, raised proud of the fruit.
  k.blob(0, 1.019, 1.426, 0.702, 0.976, 0.197, nut, 21, 9, 0.02);
  k.at(0, 0, 1.675, 0, () =>
    doorAt(k, 0, 0.274, 1.018, {
      seed: 43,
      trim: lightWood,
      col: nut,
      glassTop: true,
      arch: true,
      steps: 0,
      h: 1.488,
    }),
  );
  k.at(0, 1.238, 1.682, 0, () => roundWindow(k, 0.327, false));
  step(k, 0, 1.655, 0.813, winter);
  for (const side of sides) k.at(side * 1.469, 1.527, 1.213, side * 0.594, () => roundWindow(k, 0.387, winter));
  k.at(0, 3.052, 1.456, 0, () => roundWindow(k, 0.409, winter), -0.271);
  canopy(k, winter);
}

// The wool baskets sit either side of Nanny's green door.
function yarn(k: Kit, x: number, z: number, single: boolean, winter: boolean): void {
  const r = single ? 0.225 : 0.326;
  const straw = hex(0xd08332);
  k.at(x, 0, z, 0, () => {
    k.lathe(
      [
        [r * 0.7, 0],
        [r, 0.26],
        [r, 0.363],
        [r * 0.879, 0.392],
        [r * 0.81, 0.303],
      ],
      14,
      nut,
    );
    for (let j = 0; j < 4; j++) {
      const y = 0.07 + j * 0.084,
        w = r * (0.78 + j * 0.083);
      k.cyl(0, y, 0, w, w + 0.012, 0.046, 15, straw);
    }
    for (let i = 0; i < 13; i++) {
      const a = (i * tau) / 13;
      k.at(0, 0, 0, a, () => k.cbox(0, 0.209, r * 0.894, 0.03, 0.305, 0.032, honey), -0.001);
    }
    for (let i = 0; i < (single ? 1 : 3); i++) {
      const w = single ? 0.148 : 0.121;
      const col = hex([0xd85782, 0x55a294, 0xe8ae51][i]!);
      k.at(
        single ? 0 : (i - 1) * 0.167,
        i === 1 ? 0.489 : 0.417,
        i % 2 ? -0.063 : 0.016,
        0,
        () => {
          k.blob(0, 0, 0, w, w, w, col, 10, 5, 0);
          for (let j = -2; j <= 2; j++) {
            const arc = w * Math.sqrt(1 - j * j * 0.109);
            k.cyl(0, j * w * 0.33, 0, arc, arc, 0.012, 10, mul(col, 1.14));
          }
        },
        0.152,
        0.74 - i * 0.39,
      );
    }
    if (winter) k.blob(0, 0.374, r * 0.667, r, 0.069, r * 0.417, P.snow, 8, 4, 0.091);
  });
}

function thatch(k: Kit, base: number, w: number, top: number, inner: number, winter: boolean, seed: number): void {
  const gold = hex(0xd48c2a),
    depth = 0.69;
  // Each layer is tightly tied above and splays out into individual
  // bunches underneath. Keep the lower edge visible through snow.
  const count = Math.round(27 + w * 10);
  const low = (a: number) => base + 0.035 * Math.sin(6 * a) + 0.021 * Math.cos(11 * a);
  const edge = (a: number, r: number, y: number): V3 => [r * Math.sin(a), y, r * Math.cos(a) * depth];
  const rand = (i: number) => Math.sin(1.87 * i + seed);
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count,
      b = ((i + 1) * tau) / count;
    const colour = mul(gold, 1 + 0.16 * rand(i));
    const p = edge(a, w, low(a)),
      q = edge(b, w, low(b)),
      u = edge(a, inner, top),
      v = edge(b, inner, top);
    k.quad(p, q, v, u, [honey, honey, colour, colour]);
    k.quad(q, p, edge(a, inner, base), edge(b, inner, base), nut);
    const mid = (a + b) / 2;
    const tip = edge(mid, w + 0.011, low(mid) - 0.107 - 0.042 * rand(i + 8));
    k.tri(p, tip, q, colour);
    k.tri(p, u, tip, mul(colour, 0.86));
    const stalk = (t: number, d = 0): V3 =>
      edge(mid + d, inner * (1 - t) + w * t + 0.013, low(mid) * t + top * (1 - t));
    for (const j of [0, -0.049, 0.047]) {
      k.tri(stalk(0.15, j), stalk(0.97, j - 0.019), stalk(0.973, j + 0.013), mul(honey, 1 + rand(i) * 0.2));
    }
    if (winter) {
      const outside = (a: number) => w - 0.137 + 0.024 * Math.cos(9 * a);
      const snow = (a: number) => edge(a, outside(a), low(a) + 0.232);
      k.quad(snow(a), snow(b), edge(b, inner + 0.031, top + 0.132), edge(a, inner + 0.031, top + 0.132), P.snow);
      if (i % 2 === 0)
        k.at(...snow(a), Math.atan2(depth * Math.sin(a), Math.cos(a)), () => {
          k.blob(0, 0, 0, w * 0.174, 0.117, 0.115, P.snow, 9, 4, 0.089, i);
        });
    }
  }
}

export function nannyNook(c: Ctx): void {
  const { k, w, winter, v } = c;
  const dx = doorX('nanny_nook', w);
  k.at(0, 0, -0.157, 0, () => {
    oval(
      k,
      [
        [1.42, 0.007],
        [1.56, 0.37],
        [1.653, 1.27],
        [1.615, 2.16],
        [1.24, 2.567],
      ],
      0.669,
      hex(0xe1a567),
      0,
      v,
    );
    footing(k, 1.513, 1.008, winter);
    for (let i = 0; i < 2; i++) {
      const a = i === 0 ? -1.047 : 0.657;
      k.at(1.635 * Math.sin(a), 1.216, 1.113 * Math.cos(a), a * 0.534, () => roundWindow(k, 0.292, winter));
    }
    k.at(-0.93, 0, -0.418, 0, () => {
      k.with('stone', () => {
        for (let i = 0; i < 5; i++)
          k.cyl(0, 2.468 + i * 0.198, 0, 0.228, 0.22, 0.183, 9, mul(P.stoneA, 1 + 0.16 * Math.sin(i)));
      });
      k.lathe(
        [
          [0.239, 3.403],
          [0.284, 3.468],
          [0.284, 3.625],
          [0.153, 3.65],
          [0.153, 3.49],
        ],
        10,
        P.brick,
        false,
      );
      k.cyl(0, 3.49, 0, 0.154, 0.154, 0.016, 10, P.timberDark);
      if (winter) k.blob(0, 3.648, 0, 0.299, 0.087, 0.289, P.snow);
      k.flue(3.657);
    });
    thatch(k, 1.97, 1.93, 2.63, 1.38, winter, 2);
    thatch(k, 2.415, 1.596, 3.04, 0.913, winter, 6);
    thatch(k, 2.869, 1.09, 3.436, 0.16, winter, 5);
    for (let i = -3; i <= 3; i++)
      k.at(
        0,
        3.346,
        0,
        0,
        () => {
          k.cyl(0, 0, 0, 0.083, 0.064, 0.423 - Math.abs(i) * 0.035, 7, i % 2 ? honey : lightWood);
        },
        0.159 * Math.sin(i),
        i * 0.21,
      );
    k.cyl(0, 3.411, 0, 0.159, 0.149, 0.086, 12, nut);
    if (winter) k.blob(0, 3.708, 0, 0.265, 0.086, 0.155, P.snow, 9, 5, 0.052);
  });
  k.at(dx, 0.968, 0.954, -0.143, () => {
    k.at(
      0,
      0,
      0,
      0,
      () => {
        k.lathe(
          [
            [0.758, -0.27],
            [0.827, 0.017],
            [0.791, 0.13],
            [0.675, 0.192],
            [0.62, 0.18],
          ],
          28,
          lightWood,
          false,
        );
        k.cyl(0, 0.047, 0, 0.684, 0.688, 0.089, 28, mottle(hex(0x66702e), v, 0.17, 4));
      },
      pi / 2,
    );
    for (let i = -4; i <= 4; i++) {
      const x = 0.132 * i;
      k.cbox(x, 0, 0.138, 0.014, 2 * Math.sqrt(0.642 ** 2 - x * x), 0.019, hex(0x364825));
    }
    for (const y of [-0.284, 0.284]) {
      k.cbox(-0.549, y, 0.188, 0.404, 0.078, 0.075, P.iron);
      k.blob(-0.394, y, 0.242, 0.046, 0.044, 0.027, P.brass, 7, 3, 0);
    }
    k.with('brass', () => k.blob(0.426, 0, 0.224, 0.096, 0.096, 0.076, honey, 10, 6, 0));
  });
  step(k, dx, 1.134, 0.715, winter);
  yarn(k, 0.726, 1.056, false, winter);
  yarn(k, 1.289, 0.767, true, winter);
  yarn(k, -1.404, 0.95, true, winter);
}
