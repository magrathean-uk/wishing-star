// The concert has its own wardrobe. Keep the town and quest costumes separate.
// All distances here are drawing units. The stage scales each complete rig once.
import type { BipedParts } from '../cast/biped.ts';
import { MeshBuilder as Brush, TAU, type V3 } from '../cast/kit.ts';
import { panel, piece, profile } from '../cast/pattern.ts';
import { aqua, gold, pearl, portrait, type Singer } from './portrait.ts';

const shell = 0xd0dffe,
  teal = 0x4fc9e5,
  brass = 0xca7632,
  pink = 0xfa87c3,
  ice = 0xe1fcff;
const bead = { seg: 6, mot: 0 };
const waist = 51,
  shoulder = 160,
  neck = 211,
  upper = 113,
  lower = 112;
const thigh = 202,
  shin = 201,
  ankle = 40;
const hip = thigh + shin + ankle;

function stone(b: Brush, x: number, y: number, z: number, r: number, colour: number) {
  b.ell([x, y, z], [r, r, 0.65 * r], colour, bead);
}
function gem(b: Brush, c: V3, r: number, colour: number) {
  const [x, y, z] = c;
  for (const d of [-1, 1])
    b.cone([x, y + d * r * 0.67, z], r, r * 1.38, colour, { seg: 4, rot: [0, 0, d < 0 ? Math.PI : 0] });
}
function jacket(id: Singer, b: Brush, skin: number) {
  const mira = id === 'mira',
    rumi = id === 'rumi';
  const chest = profile(
    b,
    [
      [-18, 43, 31],
      [0, 46, 32],
      [27, 42, 31],
      [50, 43, 32],
      [89, 49, 35],
      [121, 60, 42, 0, 2],
      [141, 64, 41],
      [157, 68, 35],
      [167, 64, 32],
      [177, 27, 23],
      [197, 21, 21],
      [223, 18, 20],
      [233, 1, 1],
    ],
    skin,
    1,
    24,
  );
  const textile = profile(
    b,
    [
      [46, 44, 32],
      [49, 46, 35],
      [88, 52, 38],
      [119, 63, 45, 0, 2],
      [140, 67, 44],
      [157, 69, 37],
      [168, 65, 34],
      [181, 28, 25],
      [186, 24, 23],
      [207, 22, 22],
    ],
    pearl,
    0.94,
    24,
  );
  const braid = (height: number, width: number, colour: number) => {
    panel(b, 26, 1, colour, (u, v) => textile(height + width * v, u * TAU, 1.35), true);
  };
  braid(48, rumi ? 3 : 5, rumi ? shell : gold);
  braid(203, 4, gold);
  if (rumi) {
    for (const d of [-1, 1]) {
      b.sweep(
        [
          textile(54, d * 1.48),
          textile(121, d * 1.49),
          textile(156, d * 1.39),
          textile(174, d * 1.1),
          textile(182, d * 0.82),
        ],
        [1.3, 1.64, 2.65, 2.14, 1.22],
        gold,
        6,
      );
      // Thin bands of light follow the curved skin under her vest.
      b.sweep(
        [chest(8, d * 0.88, 1), chest(24, d * 0.46, 1), chest(33, d * 0.52, 1), chest(46, d * 0.2, 1)],
        [0.41, 2.55, 1.8, 0.6],
        d < 0 ? pink : aqua,
        5,
      );
      b.sweep([chest(4, d * 0.48, 1), chest(17, d * 0.17, 1), chest(32, d * 0.28, 1)], [0.3, 1.65, 0.6], aqua, 5);
    }
    b.limb([0, 181, 26], [0, 196, 25], 1.36, 1.21, gold, bead);
    gem(b, [0, 180, 27], 4.2, gold);
    return;
  }
  if (mira) {
    braid(188, 13, aqua);
    braid(185, 3, gold);
    for (const d of [-1, 1]) {
      // High collar and two turned-back, piped lapels.
      panel(b, 12, 14, d > 0 ? 0xfff9fc : ice, (u, v) => {
        const k = d < 0 ? 1 - u : u;
        return textile(57 + 117 * v, d * (0.703 + k * 2.26), 3.5);
      });
      const edge = [
        textile(59, d * 1.6, 4),
        textile(57, d * 0.77, 4),
        textile(92, d * 0.7, 4),
        textile(134, d * 0.7, 4),
        textile(158, d * 0.7, 4),
        [d * 37, 183, 23] as V3,
        [d * 35, 199, 13] as V3,
      ];
      b.sweep(edge, [1.6, 2.4, 2.3, 2.46, 2.37, 2.75, 2], gold, 6);
      b.sweep([[d * 34, 194, 11], textile(162, d * 0.93, 4), textile(127, d * 0.96, 5)], [4.6, 7, 1.2], ice, 7);
      for (const y of [133, 154])
        b.sweep(
          [textile(y + 21, d * 0.67, 3), textile(y + 8, d * 0.37, 3), textile(y, 0, 3)],
          [1.6, 1.06, 0.91],
          gold,
          5,
        );
    }
    gem(b, [0, 183, 28], 6, gold);
    gem(b, [0, 130, 52], 10, gold);
    stone(b, 0, 131, 59, 5, pearl);
  } else {
    braid(189, 12, gold);
    for (const d of [-1, 1]) {
      b.sweep(
        [textile(48, d * 0.52, 2), textile(95, d * 0.72, 2), textile(138, d * 1, 2), textile(166, d * 0.98, 2)],
        [2.3, 2.7, 2.2, 2],
        gold,
        6,
      );
      b.sweep([textile(179, 0, 3), textile(158, d * 0.47, 3), textile(160, d * 0.1, 3)], [2, 4, 1.8], gold, 6);
    }
    gem(b, [0, 165, 40], 9, gold);
    gem(b, [0, 145, 47], 9, brass);
    gem(b, [0, 145, 51], 6, gold);
    gem(b, [0, 126, 51], 5, teal);
  }
}
function shorts(id: Singer, b: Brush) {
  const cut = profile(
    b,
    [
      [-30, 40, 31],
      [-25, 57, 38],
      [-4, 61, 39],
      [19, 58, 37],
      [36, 51, 34],
      [53, 48, 35],
      [57, 46, 34],
    ],
    pearl,
    0.86,
    24,
  );
  for (const [y, h, c] of [
    [37, 12, gold],
    [49, 3, ice],
    [33, 3, brass],
  ] as const)
    panel(b, 28, 1, c, (u, v) => cut(y + h * v, u * TAU, 1.63), true);
  for (let i = -3; i <= 3; i++) {
    const [x, y, z] = cut(43, i * 0.31, 2.63);
    stone(b, x, y, z, 2.23, pearl);
  }
  if (id === 'rumi') {
    gem(b, [0, 43, 43], 7.7, gold);
    stone(b, 0, 43, 48, 4.3, ice);
    return;
  }
  const d = id === 'mira' ? -1 : 1;
  panel(b, 26, 5, ice, (u, v) => cut(19 - 25 * Math.sin(TAU * u) * d + v * 11, TAU * u, 3.3), true);
  panel(b, 26, 1, teal, (u, v) => cut(18 - 24 * Math.sin(TAU * u) * d + v * 4, TAU * u, 4.1), true);
  if (id === 'mira') {
    gem(b, [-46, 19, 33], 14, gold);
    gem(b, [-46, 19, 44], 8, aqua);
    for (const x of [-12, 3]) {
      b.sweep(
        [
          [-46, 22, 34],
          [-60 + x, -25, 37],
          [-62 + x, -86, 23],
          [-72 + x, -139, 15],
        ],
        [4.53, 6.44, 5.22, 2],
        gold,
        6,
      );
    }
  }
}

function shoulders(b: Brush, d: number, fringe: boolean) {
  // The shell moves with the upper arm. The three narrow bands and studs
  // follow its curvature even on an overhead reach.
  const wrap = profile(
    b,
    [
      [-12, 28, 32],
      [-9, 31, 34],
      [10, 30, 34],
      [20, 27, 31],
      [26, 20, 24],
      [30, 6, 9],
      [30, 0, 0],
    ],
    aqua,
    0.78,
    14,
  );
  for (const [y, colour] of [
    [-10, gold],
    [15, pearl],
    [21, gold],
  ] as const) {
    panel(b, 16, 1, colour, (u, v) => wrap(y + v * 3, TAU * u, 1.3), true);
  }
  for (let j = -2; j <= 2; j++) {
    const a = j * 0.5;
    const [x, y, z] = wrap(5, a, 1.42);
    stone(b, x, y, z, 3.29, gold);
  }
  if (fringe)
    for (let j = -2; j <= 2; j++) {
      const [x, y, z] = wrap(-9, d * (0.86 + j * 0.33), 0.31);
      b.limb([x, y, z], [x * 0.96, y - 35 - 3 * j, z * 0.82], 2.51, 1.68, gold, bead);
    }
}

function arm(id: Singer, d: number, s: number, skin: number) {
  const sleeve = id !== 'rumi',
    fill = sleeve ? pearl : skin;
  const a = new Brush(),
    f = new Brush();
  const top = profile(
    a,
    [
      [-upper - 3, 14, 14],
      [-upper + 3, 16, 16],
      [-68, 17, 18],
      [-34, 20, 21],
      [0, 22, 22],
      [12, 19, 19],
      [19, 12, 12],
      [22, 2, 2],
    ],
    fill,
    1,
    13,
  );
  if (sleeve) shoulders(a, d, id === 'mira');
  const cuff = profile(
    f,
    [
      [-lower - 3, 11, 11],
      [-lower, 13, 13],
      [-lower + 17, 13, 13],
      [-61, 14, 14],
      [-23, 17, 17],
      [-7, 17, 17],
      [6, 16, 16],
      [15, 7, 7],
      [16, 1, 1],
    ],
    fill,
    1,
    12,
  );
  for (let j = 0; j < 2; j++) {
    const offset = d * (j * 0.85 - 0.23);
    a.sweep(
      [top(-107, offset, 1), top(-74, offset + 0.64, 1), top(-62, offset + 0.39, 1), top(-34, offset - 0.48, 1)],
      [0.32, 2.35, 1.67, 0.2],
      sleeve ? shell : j ? pink : aqua,
      5,
    );
    f.sweep(
      [cuff(-103, offset, 1), cuff(-68, offset - 0.38, 1), cuff(-45, offset + 0.31, 1), cuff(-11, offset + 0.57, 1)],
      [1, 2.3, 2, 0.23],
      j ? aqua : sleeve ? shell : pink,
      5,
    );
  }
  f.cyl([0, -lower + 5, 0], 14.6, 14.1, 9, gold, { seg: 10 });
  f.cyl([0, -lower + 11, 0], 14.23, 14.69, 5, aqua, { seg: 10 });
  f.ell([0, -lower - 9, 0], [11.1, 19, 13.6], skin, { seg: 10 });
  for (let j = 0; j < 4; j++) {
    const z = -9 + j * 6.1;
    f.limb([0, -lower - 18, z], [d * 1.6, -lower - 35 + Math.abs(j - 1.5) * 4, z * 1.07], 4, 2.95, skin, bead);
  }
  f.limb([0, -lower - 4, 7], [-d * 5, -lower - 18, 17], 5.21, 4.1, skin, bead);
  return { arm: piece(a, id + '.sleeve', s), forearm: piece(f, id + '.cuff', s) };
}

function leg(id: Singer, d: number, s: number, skin: number) {
  const a = new Brush(),
    f = new Brush(),
    shoe = new Brush();
  const rumi = id === 'rumi',
    boot = rumi ? 175 : id === 'zoey' ? 125 : 62;
  const upperLeg = profile(
    a,
    [
      [-thigh - 6, 19, 19],
      [-thigh + 12, 20, 21],
      [-123, 24, 24],
      [-69, 28, 30],
      [-18, 30, 33],
      [12, 29, 32],
      [21, 20, 22],
      [26, 0, 0],
    ],
    skin,
    1,
    13,
  );
  profile(
    a,
    [
      [-55, 30, 33],
      [-52, 32, 35],
      [-18, 33, 35],
      [9, 31, 33],
      [23, 15, 22],
    ],
    pearl,
    0.89,
    14,
  );
  a.cyl([0, -52, 0], 33, 33, 5, rumi ? ice : aqua, { seg: 14, scl: [1, 1, 1.09] });
  if (rumi) {
    for (let i = 0; i < 2; i++) {
      a.sweep(
        [
          upperLeg(-193, d * i),
          upperLeg(-154, d * i + 0.88),
          upperLeg(-117, d * i + 0.55),
          upperLeg(-62, d * i + 0.89),
        ],
        [0.38, 2.3, 2.5, 0.64],
        i ? pink : aqua,
        5,
      );
    }
  }
  profile(
    f,
    [
      [-shin, 13, 15],
      [-146, 15, 15],
      [-67, 21, 23, 0, -2],
      [-9, 19, 19],
      [4, 19, 20],
      [14, 13, 14],
      [18, 0, 0],
    ],
    skin,
    1,
    14,
  );
  const laces = profile(
    f,
    [
      [-shin - 3, 18, 21],
      [-shin + 15, 17, 19],
      [-shin + boot * 0.62, 22, 24, 0, -2],
      [-shin + boot, 24, 26, 0, -1],
      [-shin + boot + 5, 22, 24],
    ],
    pearl,
    0.91,
    14,
  );
  panel(f, 16, 1, rumi ? gold : aqua, (u, v) => laces(-shin + boot - 7 + 9 * v, TAU * u, 1.3), true);
  for (let j = 0; j < Math.floor(boot / 25); j++) {
    const y = -shin + 11 + 21 * j;
    f.sweep(
      [laces(y, -0.57, 1.4), laces(y + 6, 0, 1.4), laces(y + 11, 0.57, 1.4)],
      [2.35, 2.11, 2.4],
      rumi ? gold : shell,
      6,
    );
  }
  if (rumi) {
    for (const side of [-1, 1]) {
      f.sweep(
        [laces(-shin + 2, side * 0.54), laces(-shin + 82, side * 0.57), laces(-shin + 163, side * 0.56)],
        [1.87, 2.15, 2.68],
        gold,
        6,
      );
    }
    gem(f, [0, -shin + boot - 4, 27], 8.1, gold);
    stone(f, 0, -shin + boot - 5, 33, 4, aqua);
  }
  profile(
    shoe,
    [
      [-ankle, 21, 35, 0, 15],
      [-ankle + 3, 22, 36, 0, 15],
      [-ankle + 12, 22, 37, 0, 15],
      [-ankle + 20, 21, 37, 0, 15],
      [-ankle + 26, 21, 33, 0, 11],
      [-6, 19, 26, 0, 6],
      [7, 18.3, 22],
      [10, 16, 17],
      [12, 2, 4],
    ],
    pearl,
    0.77,
    16,
  );
  shoe.cyl([0, -ankle + 3, 15], 22, 21.5, 6, rumi ? gold : teal, { seg: 18, scl: [1, 1, 1.7] });
  shoe.ell([0, -ankle + 1, 15], [21.52, 1, 36.5], brass, { seg: 10 });
  return { thigh: piece(a, id + '.shorts', s), shin: piece(f, id + '.boot', s), sole: piece(shoe, id + '.shoe', s) };
}

// Each yield is a safe interruption point for a low-power tablet.
export function* stageParts(id: Singer): Generator<void, BipedParts> {
  const skin = id === 'zoey' ? 0xffb593 : id === 'rumi' ? 0xffb5a2 : 0xffb7ab;
  const height = id === 'mira' ? 2.39 : id === 'zoey' ? 2.104 : 2.258;
  const crown = id === 'rumi' ? 227 : 193;
  const s = height / (hip + waist + neck + crown);
  const torso = new Brush(),
    hips = new Brush();
  jacket(id, torso, skin);
  shorts(id, hips);
  yield;
  const L = arm(id, 1, s, skin);
  yield;
  const R = arm(id, -1, s, skin);
  yield;
  const left = leg(id, 1, s, skin);
  yield;
  const right = leg(id, -1, s, skin);
  yield;
  const face = yield* portrait(id, skin, s);
  return {
    dims: {
      hipY: hip * s,
      L1: thigh * s,
      L2: shin * s,
      legX: 30 * s,
      shX: 67 * s,
      waistY: waist * s,
      shY: shoulder * s,
      neckY: neck * s,
      arm1: upper * s,
      arm2: lower * s,
      eyeY: 83 * s,
      mouthY: 32 * s,
      faceZ: 77 * s,
      topY: crown * s,
      height,
      ankle: ankle * s,
    },
    hips: piece(hips, id + '.belt', s),
    torso: piece(torso, id + '.coat', s),
    ...face,
    uArmL: L.arm,
    uArmR: R.arm,
    fArmL: L.forearm,
    fArmR: R.forearm,
    thighL: left.thigh,
    thighR: right.thigh,
    shinL: left.shin,
    shinR: right.shin,
    footL: left.sole,
    footR: right.sole,
    gait: 1.92,
    stride: 0.95,
    energy: 0.95,
    headScale: 1,
    armFwd: 0.038,
    hunch: 0,
    wideWave: true,
    seed: id === 'zoey' ? 0.63 : id === 'mira' ? 0.21 : 0.94,
    hq: true,
    armOut: 0.13,
    tools: false,
  };
}
