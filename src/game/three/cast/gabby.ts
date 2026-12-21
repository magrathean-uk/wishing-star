// One drawing grid from sole (0) to ear tip (900). The face is measured
// from the chin. All the facial details follow the same curved surface.
import { Color } from 'three';
import type { BipedParts } from './biped.ts';
import { section } from './features.ts';
import { MeshBuilder, TAU, type V3 } from './kit.ts';
import { panel, piece, profile, type Ring } from './pattern.ts';

const skin = 0xe99d60,
  brown = 0x4b2f1b,
  pupil = 0x160f13,
  ivory = 0xfff5db,
  pink = 0xd62b64,
  thread = 0xff9cac,
  denim = 0x345894,
  coral = 0xe36569;
const eyeY = 124,
  lipY = 49,
  tilt = Math.atan(0.414);

const skull: Ring[] = [
  [-1, 0, 0, 0, 27],
  [2, 20, 30, 0, 32],
  [7, 38, 48, 0, 33],
  [13, 56, 64, 0, 30],
  [22, 78, 80, 0, 25],
  [32, 95, 95, 0, 18],
  [44, 109, 106, 0, 12],
  [56, 119, 115, 0, 7],
  [68, 126, 121, 0, 5],
  [75, 129, 124, 0, 4],
  [80, 131, 125, 0, 4],
  [85, 132, 126, 0, 4],
  [90, 133, 127, 0, 4],
  [96, 134, 128, 0, 4],
  [104, 135, 129, 0, 4],
  [115, 136, 130, 0, 3],
  [127, 136, 131, 0, 2],
  [148, 135, 130, 0, 1],
  [174, 131, 126],
  [202, 122, 118],
  [228, 108, 104],
  [252, 88, 86],
  [273, 59, 59],
  [286, 30, 29],
  [289, 0, 0],
];

// Sculpt the bridge, tip and cheeks directly into the face. An extra
// ellipsoid here leaves a bright seam when the head turns in sunlight.
function relief(x: number, y: number) {
  const nose = (x / 21) ** 2 + ((y - 84) / 11.5) ** 2;
  return (
    9.3 * Math.exp(-0.73 * nose ** 1.45) +
    3.2 * Math.exp(-((x * x) / 222 + ((y - 100) / 27) ** 2)) +
    5 * Math.exp(-(((Math.abs(x) - 80) / 34) ** 2 + ((y - 90) / 31) ** 2))
  );
}
function cheek(x: number, y: number) {
  const r = section(skull, y);
  return r.z + r.rz * Math.sqrt(Math.max(0, 1 - (x / r.rx) ** 2)) + relief(x, y);
}
function headShape(b: MeshBuilder) {
  const start = b.pos.length;
  panel(
    b,
    52,
    skull.length - 1,
    skin,
    (u, v) => {
      const k = v * (skull.length - 1),
        i = Math.min(Math.floor(k), skull.length - 2);
      const y = skull[i]![0] + (k - i) * (skull[i + 1]![0] - skull[i]![0]);
      const r = section(skull, y),
        ang = TAU * u - 0.65 * Math.sin(TAU * u);
      const x = r.rx * Math.sin(ang),
        c = Math.cos(ang);
      return [x, y, r.z + r.rz * c + (c > 0 ? relief(x, y) : 0)];
    },
    true,
  );
  const blush = new Color(0xe46545);
  for (let i = start; i < b.pos.length; i += 3) {
    const x = Math.abs(b.pos[i]!),
      y = b.pos[i + 1]!;
    if (b.pos[i + 2]! < 35) continue;
    const warm = 0.59 * Math.exp(-(((x - 84) / 33) ** 2 + ((y - 83) / 26) ** 2));
    b.col[i]! += (blush.r - b.col[i]!) * warm;
    b.col[i + 1]! += (blush.g - b.col[i + 1]!) * warm;
    b.col[i + 2]! += (blush.b - b.col[i + 2]!) * warm;
  }
  for (const d of [-1, 1]) {
    b.ell([132 * d, 107, 8], [22, 28, 17], skin, { seg: 14, rot: [0, 0, -d * 0.27] });
    b.ell([138 * d, 107, 18], [10, 18, 7], 0xc37548, { seg: 10, rot: [0, 0, -d * 0.27] });
  }
}

function eye(head: MeshBuilder, eyes: MeshBuilder, lids: MeshBuilder, d: number) {
  const x = d * 64;
  // The iris, pupil and white share their boundary vertices. A stack
  // of coloured discs reads as separate, floating eyes in profile.
  const surface = (px: number, py: number) =>
    cheek(px, py) + 6.8 * (1 - ((px - x) / 31.8) ** 2 - ((py - eyeY) / (py < eyeY ? 22.3 : 26.2)) ** 2);
  const iris = x - d * 3;
  const circle =
    (cx: number, cy: number, w: number, h: number, low = h) =>
    (a: number): [number, number] => [cx + w * Math.sin(a), cy + (Math.cos(a) < 0 ? low : h) * Math.cos(a)];
  const centre = circle(iris, eyeY, 0, 0),
    pupilEdge = circle(iris, eyeY + 1.35, 19.8, 19.25);
  const irisEdge = circle(iris, eyeY, 22.5, 21.5),
    outline = circle(x, eyeY, 32.7, 27, 23.3);
  const layer = (a: ReturnType<typeof circle>, b: typeof a, h: number, paint: number) => {
    panel(
      eyes,
      28,
      h,
      paint,
      (u, v) => {
        const start = a(u * TAU),
          end = b(u * TAU);
        const px = start[0] + (end[0] - start[0]) * v,
          py = start[1] + (end[1] - start[1]) * v;
        return [px, py, surface(px, py) + 0.35];
      },
      true,
    );
  };
  layer(centre, pupilEdge, 3, 0x100c10);
  layer(pupilEdge, irisEdge, 1, 0x65301c);
  layer(irisEdge, outline, 2, 0xfffef9);
  panel(
    eyes,
    12,
    2,
    0xffffff,
    (u, v) => {
      const px = iris - 8 + 5.1 * v * Math.sin(u * TAU),
        py = eyeY + 7 + 5.1 * v * Math.cos(u * TAU);
      return [px, py, surface(px, py) + 1];
    },
    true,
  );
  const top: V3[] = [],
    closed: V3[] = [],
    brow: V3[] = [];
  for (let i = -5; i <= 5; i++) {
    const t = i / 5,
      a = t * 1.53,
      px = x + d * 31.8 * Math.sin(a),
      py = eyeY + 26.5 * Math.cos(a);
    top.push([px, py, surface(px, py) + 1.46]);
    const q = x + d * 28 * t,
      r = eyeY - 5 + 11 * t * t;
    closed.push([q, r, cheek(q, r) + 1.6]);
    const s = x + d * 36 * t,
      h = 168 + 11.5 * (1 - t * t) - 8 * t;
    brow.push([s, h, cheek(s, h) + 1.9]);
  }
  eyes.sweep(top, [0.36, 1.08, 1.8, 1.96, 0.6], pupil, 6);
  lids.sweep(closed, [0.58, 2.3, 2.6, 2.1, 0.58], brown, 6);
  head.sweep(brow, [0.6, 5.4, 6.45, 5.86, 5.1, 4.9, 4, 3.2, 2.1, 0.5], 0x7c4f30, 8);
}

function smile(m: MeshBuilder) {
  // Share every seam, including the corners. Overlapping lip decals leave
  // tiny moving dots in the mouth when the face fills a tablet screen.
  const edge = (u: number, row: number) => {
    const t = u * 2 - 1,
      q = 1 - t * t;
    const lip = 0.95 * Math.cos(t * 13) * Math.exp(-7 * t * t);
    const h = [-39, -28, -28 + 5.8 * Math.max(0, 1 - 3.1 * t * t), -16, -6 - lip][row]!;
    return 66 + h * q;
  };
  for (const [i, paint] of [0xc55555, 0xeb6969, 0x902834, 0xb44449].entries()) {
    panel(m, 32, 2, paint, (u, v) => {
      const x = (2 * u - 1) * 45;
      const y = edge(u, i) * (1 - v) + edge(u, i + 1) * v;
      return [x, y, cheek(x, y) + 1.85 + 0.54 * Math.sin(((i + v) * Math.PI) / 2) ** 2];
    });
  }
}

function curls(b: MeshBuilder) {
  // A closed crown under the curls. Lift the front hairline above the
  // eyebrows, wrap behind the visible ears and leave the neck free.
  panel(
    b,
    64,
    11,
    0x422c19,
    (u, v) => {
      const a = TAU * u + 0.09 * Math.sin(v * 7.5) + 0.26 * v;
      const f = Math.cos(a);
      const base = -0.55 + 1.19 * Math.max(0, f) ** 1.2;
      const p = base + (Math.PI / 2 - base) * v;
      const ridge = (2.9 * Math.cos(u * TAU * 19) + 1.3 * Math.sin(u * TAU * 12)) * Math.cos(p);
      const r = 151 + ridge;
      return [r * Math.cos(p) * Math.sin(a), 151 + r * Math.sin(p), -10 + (r + 5) * Math.cos(p) * f];
    },
    true,
  );
  // Strands share the surface of each lock. Winding the vertex colours
  // along it keeps fine, warm highlights in the same draw as the hair.
  const lock = (points: V3[], radii: number[], colour: number, n: number) => {
    const start = b.col.length;
    b.sweep(points, radii, colour, n);
    for (let k = start; k < b.col.length; k += 3) {
      const i = (k - start) / 3,
        s = i % n,
        t = Math.floor(i / n);
      const streak = 1 + 0.43 * Math.cos((s * Math.PI * 2) / 3 + 0.19 * t) + 0.18 * Math.cos(s * 1.46 - 0.11 * t);
      for (let ch = 0; ch < 3; ch++) b.col[k + ch]! *= streak;
    }
  };
  // Sections stay horizontal as they spiral. Tilting a thick tube into
  // these tight bends makes it turn inside out and produces hard seams.
  const shades = [0x49301b, 0x553823, 0x56391e, 0x402919, 0x4d311b];
  const strand = (a: number, i: number, front: boolean) => {
    const dx = Math.sin(a),
      dz = Math.cos(a);
    const length = (front ? 353 : 452) + 25 * Math.cos(i * 1.78) - (i % 3) * 7;
    const loops = (front ? 28 : 26) + 2.74 * Math.sin(i * 2.39);
    const sway = 8.3 + 2.53 * Math.cos(i * 3.87);
    const start = b.col.length;
    const n = front ? 10 : 8;
    panel(
      b,
      n,
      34,
      shades[i % 5]!,
      (u, t) => {
        const phase = loops * t + i * 2.12 + 0.7 * Math.sin(7 * t + 0.8 * i);
        const y = (front ? 206 : 299) - length * t;
        // At the part, each lock grows out of the same dome. Round the
        // crown before the waves fall free behind the ears.
        const root = front ? 1 : Math.min(1, t * 3.5);
        const flare = front
          ? 1 - 0.59 * Math.max(0, 1 - t * 3.33) ** 2
          : Math.sqrt(Math.max(0, 1 - Math.max(0, (y - 151) / 151) ** 2));
        const a = -u * TAU + 0.18 * Math.sin(phase * 0.52) + 0.72 * t;
        const r =
          (front ? 1 : Math.min(1, 34 * t)) *
          (0.61 + 0.39 * root) *
          (1 - 0.962 * t ** 6) *
          (1.015 + 0.064 * Math.cos(3 * a + 4 * t));
        const wave = (0.3 + 0.7 * root) * (sway * Math.cos(phase) + 2.6 * Math.sin(phase * 0.53));
        const twist = (3 + root * (sway - 0.5)) * Math.sin(phase);
        const cross = (front ? 20 : 25) * r * Math.sin(a);
        const radial = (front ? 18 : 23) * r * Math.cos(a);
        return [
          ((front ? 153 : 161 - (1 - root) * 39) * flare + wave + radial + 11 * root * Math.sin(t * Math.PI)) * dx +
            (cross + twist) * dz,
          y,
          -9 +
            ((front ? 136 : 136 - (1 - root) * 5) * flare + wave + radial) * dz -
            76 * t * root -
            (cross + twist) * dx,
        ];
      },
      true,
    );
    for (let k = start; k < b.col.length; k += 3) {
      const index = (k - start) / 3,
        s = index % n,
        t = Math.floor(index / n);
      const roots = front ? 0.94 : Math.min(1, 0.53 + t * 0.056);
      const groove =
        0.85 + 0.54 * Math.cos(s * Math.PI + 0.25 * Math.sin(t * 0.39)) + 0.25 * Math.sin(s * 2.37 + 0.12 * t);
      for (let ch = 0; ch < 3; ch++) b.col[k + ch]! *= groove * roots;
    }
  };
  for (let i = 0; i < 19; i++) strand(Math.PI + (i - 9) * 0.194, i, false);
  for (const d of [-1, 1]) {
    strand(d * 1.59, d + 4, true);
    strand(d * 1.88, d + 6, true);
  }
  // Side part, waved front sections and little curls at the temples.
  for (const d of [-1, 1]) {
    const fringe: V3[] =
      d < 0
        ? [
            [39, 269, 90],
            [1, 256, 103],
            [-42, 259, 98],
            [-78, 241, 97],
            [-97, 208, 90],
            [-120, 184, 76],
            [-129, 151, 54],
            [-123, 126, 52],
            [-120, 104, 54],
            [-115, 97, 58],
          ]
        : [
            [23, 267, 92],
            [47, 252, 112],
            [71, 232, 107],
            [100, 213, 91],
            [116, 187, 81],
            [127, 165, 65],
            [132, 142, 49],
            [129, 120, 51],
            [125, 105, 53],
            [120, 101, 56],
          ];
    const widths = [16, 29, 32, 27, 21, 18, 14, 9, 5, 0.8];
    lock(fringe, widths, 0x4d361f, 16);
    for (const strand of [-1, 0, 1]) {
      const band = fringe.map(
        ([x, y, z], j): V3 => [
          x + d * strand * widths[j]! * 0.27,
          y + strand * widths[j]! * 0.4,
          z + widths[j]! * 0.937,
        ],
      );
      b.sweep(band, [0.35, 3.4, 2.6, 2.1, 0.3], strand === 0 ? 0x352115 : 0x654524, 5);
    }
  }
}

function headband(b: MeshBuilder) {
  const arch: V3[] = [];
  for (let i = -7; i <= 7; i++) {
    const a = i * 0.11;
    arch.push([141 * Math.sin(a), 154 + 142 * Math.cos(a), 44]);
  }
  b.sweep(arch, [3, 7, 8, 7, 3], 0xf9e7f0, 8);
  for (const d of [-1, 1]) {
    // Plush shell, recessed ear pad, then a few glints on the fabric.
    // Both sides of every seam share a contour, even at the pointed tip.
    const ear = (a: number, q: number, z: number): V3 => {
      const r = (1 + 0.15 * Math.cos(3 * a)) * q,
        x = Math.sin(a) * r,
        y = Math.cos(a) * r;
      return [d * 91 + 52 * x + d * 15 * y, 286 + 57 * y, z - 10 * y];
    };
    const shell = (from: number, to: number, back: number, front: number, paint: number, fur = false) => {
      const start = b.pos.length;
      panel(b, 30, 2, paint, (u, v) => ear(-u * TAU, from + v * (to - from), back + v * (front - back)), true);
      if (d > 0 && fur)
        for (let k = start; k < b.pos.length; k += 3) {
          const edge = b.pos[k]! + b.pos[k + 1]! * 0.7;
          const shade = 1 - 0.967 * Math.min(1, Math.max(0, (edge - 316) / 9));
          for (let c = 0; c < 3; c++) b.col[k + c]! *= shade;
        }
    };
    const soft = 0xf6f0f7;
    shell(0, 0.84, 18, 30, soft, true);
    shell(0.84, 1, 30, 51, soft, true);
    shell(1, 0.87, 51, 73, soft, true);
    shell(0.87, 0.65, 73, 80, soft, true);
    shell(0.65, 0.55, 80, 78, 0xff89b4);
    shell(0.55, 0, 78, 75, 0xff4285);
    for (let k = 0; k < 22; k++) {
      const q = Math.sqrt((k + 0.25) / 22) * 0.48;
      const [x, y, z] = ear(2.4 * k, q, 76.1 + q * 5);
      const w = k % 6 === 0 ? 2.15 : 1.05;
      panel(b, 1, 1, k % 3 === 0 ? 0xffffff : 0xffbdd7, (u, v) => [x + w * (u + v - 1), y + w * (v - u), z]);
    }
  }
}

function jacket(b: MeshBuilder) {
  b.cyl([0, 175, 0], 29, 29, 84, skin, { seg: 20 });
  const shirt = profile(
    b,
    [
      [-13, 0, 0],
      [-12, 67, 50],
      [-6, 66, 51],
      [45, 59, 45],
      [87, 57, 44],
      [125, 65, 45],
      [142, 63, 38],
      [158, 34, 32],
      [158, 0, 0],
    ],
    ivory,
    0.94,
    32,
  );
  // The little cat ears are knitted into the edge of each dark stripe.
  // Share that outline with the lighter row below, even on the waist.
  for (let row = 0; row < 3; row++) {
    const bottom = 6 + row * 59;
    const cat = [0.59, -0.6, 0.31][row]!;
    const outline = (a: number) => {
      const x = (a - cat) * 58;
      return bottom + 9 * Math.exp(-((x / 14) ** 4)) + 7 * Math.exp(-(((Math.abs(x) - 8) / 4.5) ** 2));
    };
    panel(b, 56, 3, 0x262330, (u, v) => {
      const a = (u - 0.5) * Math.PI;
      const h = outline(a);
      return shirt(h + (bottom + 29 - h) * v, a, 1.55);
    });
    panel(b, 16, 3, 0x262330, (u, v) => shirt(bottom + 29 * v, (u + 0.5) * Math.PI, 1.65));
  }
  // Hem curves up to leave the front of the striped shirt visible.
  const cardigan = (u: number, v: number): V3 => {
    const start = 0.82 - 0.36 * v;
    const angle = start + u * (TAU - start * 2);
    const y = 50 + 31 * Math.max(0, Math.cos(angle)) ** 2;
    return shirt(y + (155 - y) * v, angle, 8);
  };
  panel(b, 40, 10, pink, cardigan);
  const hem: V3[] = [];
  for (let i = 0; i <= 20; i++) hem.push(cardigan(i / 20, 0));
  b.sweep(hem, [3.3, 4.1, 3.3], 0xbe2559, 7);
  for (const d of [-1, 1]) {
    const edge: V3[] = [];
    for (let i = 0; i <= 8; i++) edge.push(cardigan(d > 0 ? 0 : 1, i / 8));
    b.sweep(edge, [3.8, 4.2, 5.3], 0xec477c, 7);
    b.sweep(
      [
        [d * 24, 149, 39],
        [d * 39, 163, 30],
        [d * 48, 167, 6],
        [d * 45, 163, -24],
        [0, 151, -44],
      ],
      [5, 16, 19, 25, 29],
      pink,
      10,
    );
    b.sweep(
      [
        [d * 36, 151, 44],
        [d * 35, 137, 48],
        [d * 37, 123, 50],
      ],
      [1.85, 1.68],
      thread,
      6,
    );
    b.ell([d * 37, 120, 50], [5.6, 6, 5.5], 0xbd1745, { seg: 9 });
    b.ell([d * 37 - 1.7, 122, 55], [1.6, 1.8, 1], 0xffdcdc, { seg: 6 });
  }
}

function jeans(b: MeshBuilder) {
  const hips = profile(
    b,
    [
      [-31, 0, 0],
      [-27, 31, 22],
      [-13, 54, 37],
      [6, 64, 44],
      [32, 63, 45],
      [52, 60, 42],
      [53, 0, 0],
    ],
    denim,
    0.89,
    28,
  );
  for (const d of [-1, 1]) {
    const pocket: V3[] = [];
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      pocket.push(hips(42 - 27 * Math.sin((t * Math.PI) / 2), d * (0.47 + 0.91 * t), 1.1));
    }
    b.sweep(pocket, [1, 1.2], 0xb6886a, 5);
  }
  b.sweep([hips(41, 0, 1), hips(13, 0, 1), hips(-6, 0, 1)], [0.87, 1, 0.5], 0xb6886a, 5);
}

function sleeves(upper: MeshBuilder, forearm: MeshBuilder, d: number) {
  upper.limb([d * -3, 0, 0], [0, -88, 0], 28, 23.5, pink, { seg: 11, mot: 0.08, caps: false });
  upper.ell([-d * 3, 0, 0], [28, 28, 28], pink, { seg: 12 });
  forearm.limb([0, 0, 0], [0, -68, 0], 23.8, 20, pink, { seg: 13, mot: 0.08 });
  forearm.cyl([0, -71, 0], 22, 21, 17, 0xc5215c, { seg: 18, mot: 0.17 });
  forearm.ell([0, -92, 0], [19, 24, 13], skin, { seg: 11 });
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 8;
    forearm.ell([x, -110 + (i - 1) ** 2, 1.7], [4.8, 17 - (i - 1) ** 2, 6.2], skin, {
      seg: 7,
      rot: [0, 0, x * 0.013],
      mot: 0,
    });
  }
  forearm.ell([-d * 16, -95, 7], [7, 16, 7], skin, { seg: 8, rot: [-0.12, 0, -d * 0.51] });
}
function trainer(b: MeshBuilder, d: number) {
  const shoe = profile(
    b,
    [
      [-47, 0, 0, 0, 15],
      [-45, 27, 47, 0, 15],
      [-36, 29, 48, 0, 15],
      [-18, 27, 42, 0, 11],
      [-7, 23, 29, 0, 1],
      [2, 21, 22],
      [5, 14, 15],
      [5, 0, 0],
    ],
    ivory,
    0.86,
    22,
  );
  profile(
    b,
    [
      [-51, 0, 0, 0, 15],
      [-50, 27, 48, 0, 15],
      [-47, 29, 50, 0, 15],
      [-41, 30, 50, 0, 15],
      [-40, 28, 48, 0, 15],
      [-40, 0, 0, 0, 15],
    ],
    coral,
    0.87,
    22,
  );
  panel(b, 14, 5, 0xf27576, (u, v) => shoe(-42 + 19 * v, (2 * u - 1) * (1.14 - 0.63 * v * v), 1.6));
  for (let j = 0; j < 3; j++) {
    const y = -8 - 5.2 * j;
    b.sweep([shoe(y, -0.39, 2.2), shoe(y + 0.6, 0, 3), shoe(y, 0.39, 2.2)], [1.5, 2.3, 1.5], 0xc62040, 6);
  }
  b.sweep(
    [shoe(-8, d * 1.9, 1), shoe(-3, d * 2.6, 1), shoe(-3, d * 3.14, 1), shoe(-3, d * 3.63, 1), shoe(-8, d * 4.32, 1)],
    [2.1, 2.5, 2.1],
    coral,
    6,
  );
  b.ell(shoe(-28, 1.43 * d, 1), [2.3, 4.6, 5], pink, { seg: 7 });
  for (let k = -1; k <= 1; k++)
    b.ell(shoe(-20 + Math.abs(k) * 1.6, d * (1.43 + 0.115 * k), 1), [1.8, 2, 2], pink, { seg: 6 });
}

function leg(thigh: MeshBuilder, shin: MeshBuilder, d: number) {
  thigh.limb([0, 0, 0], [0, -136, 0], 32, 27, denim, { seg: 13 });
  const calf = profile(
    shin,
    [
      [-111, 0, 0],
      [-110, 27, 26],
      [-56, 26, 25],
      [-9, 27.1, 27],
      [4, 26, 26],
      [15, 22, 21],
      [23, 14, 13],
      [26, 0, 0],
    ],
    denim,
    0.98,
    18,
  );
  shin.cyl([0, -107, 0], 28, 28, 9, 0xde8781, { seg: 18, mot: 0.14 });
  // Bare ankles continue into the shoes, even at full knee bend.
  shin.limb([0, -104, 0], [0, -130, 0], 16, 16, skin, { seg: 10 });
  if (d > 0) {
    const patch = (size: number, raise: number, col: number) => {
      panel(shin, 20, 3, col, (u, v) => {
        const t = 2 * u - 1;
        const ears = 8 * Math.exp(-(((Math.abs(t) - 0.69) / 0.22) ** 2));
        const y = -42 + size * Math.sqrt(1 - t * t) * (v * (18 + ears) - 9);
        return calf(y, 0.15 + 0.49 * t * size, raise);
      });
    };
    patch(1.17, 1.35, 0x371935);
    patch(1, 2.53, 0xf4698e);
    for (const side of [-1, 1])
      for (const j of [-1, 1])
        shin.sweep(
          [calf(-42 + 2 * j, 0.15 + side * 0.37, 3.3), calf(-42 + 4 * j, 0.15 + side * 0.74, 2.6)],
          [0.9, 0.44],
          pupil,
          4,
        );
  }
}

export function gabbyParts(height: number): BipedParts {
  const s = height / 900;
  const hips = new MeshBuilder(),
    torso = new MeshBuilder(),
    head = new MeshBuilder(),
    eyes = new MeshBuilder(),
    lids = new MeshBuilder(),
    mouth = new MeshBuilder();
  jeans(hips);
  jacket(torso);
  headShape(head);
  for (const d of [-1, 1]) eye(head, eyes, lids, d);
  smile(mouth);
  curls(head);
  headband(head);
  const lips = piece(mouth, 'gabby.lips', s, [0, lipY, 115]);
  lips.matte!.rotateX(-tilt);
  const side = (d: number) => {
    const upper = new MeshBuilder(),
      lower = new MeshBuilder(),
      thigh = new MeshBuilder(),
      shin = new MeshBuilder(),
      shoe = new MeshBuilder();
    sleeves(upper, lower, d);
    leg(thigh, shin, d);
    trainer(shoe, d);
    return {
      upper: piece(upper, 'gabby.sleeve', s),
      lower: piece(lower, 'gabby.cuff', s),
      thigh: piece(thigh, 'gabby.jeans', s),
      shin: piece(shin, 'gabby.shin', s),
      shoe: piece(shoe, 'gabby.trainer', s),
    };
  };
  const l = side(1),
    r = side(-1);
  return {
    dims: {
      height,
      hipY: 317 * s,
      L1: 136 * s,
      L2: 130 * s,
      ankle: 51 * s,
      legX: 32 * s,
      shX: 66 * s,
      waistY: 46 * s,
      shY: 132 * s,
      neckY: 185 * s,
      arm1: 88 * s,
      arm2: 91 * s,
      eyeY: eyeY * s,
      mouthY: lipY * s,
      faceZ: 130 * s,
      topY: 352 * s,
    },
    hips: piece(hips, 'gabby.hips', s),
    torso: piece(torso, 'gabby.shirt', s),
    head: piece(head, 'gabby.head', s),
    eyes: piece(eyes, 'gabby.eyes', s, [0, eyeY, 0]),
    lids: piece(lids, 'gabby.blink', s, [0, eyeY, 0]),
    brows: null,
    mouth: lips,
    speech: { tilt, rest: 0.92, open: 1.2, stretch: 0.18 },
    eyeAt: [0, eyeY * s, 0],
    mouthAt: [0, lipY * s, 115 * s],
    browAt: [0, 0, 0],
    uArmL: l.upper,
    uArmR: r.upper,
    fArmL: l.lower,
    fArmR: r.lower,
    thighL: l.thigh,
    thighR: r.thigh,
    shinL: l.shin,
    shinR: r.shin,
    footL: l.shoe,
    footR: r.shoe,
    gait: 1.8,
    stride: 0.84,
    energy: 1,
    headScale: 1,
    chains: [],
    wideWave: true,
    armFwd: 0.06,
    hunch: 0,
    seed: 0.3,
    hq: true,
    armOut: 0.16,
    tools: true,
  };
}
