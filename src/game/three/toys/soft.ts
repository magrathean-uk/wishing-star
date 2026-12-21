// Soft sculptures: stitched plush animals, dinosaurs and one carved stone koala. All face +z.
import { C, Kit, type V3 } from './kit.ts';

const nose = 0x2a1d1a;

/** A long, low, patchwork-seamed sausage dog on a knitted scarf. */
export function longDog(): Kit {
  const m = new Kit();
  const fur = 0xcb8d4c;
  const belly = 0xf2dcae;
  const ear = 0x8a5630;
  m.tube(
    fur,
    [
      [0, 0.17, -0.5],
      [0, 0.2, -0.3],
      [0, 0.215, -0.05],
      [0, 0.22, 0.15],
      [0, 0.225, 0.28],
    ],
    0.1,
    0.145,
    { c2: belly, axis: '-y', rad: 12, steps: 22, grain: 0.06 },
  );
  m.blob(belly, 0, 0.15, 0.0, 0.085, 0.07, 0.4, { seg: 10, ao: 0.1 });
  // patchwork saddle and seams
  m.blob(0xa9683a, 0.02, 0.265, -0.2, 0.125, 0.06, 0.16, { seg: 10, rot: [0, 0, 0.1], grain: 0.07 });
  m.blob(0xe5b36c, -0.02, 0.27, 0.06, 0.12, 0.055, 0.11, { seg: 10, rot: [0, 0, -0.12], grain: 0.07 });
  m.thread(
    0x6b4226,
    [
      [0, 0.355, -0.46],
      [0, 0.375, -0.2],
      [0, 0.375, 0.0],
      [0, 0.37, 0.22],
    ],
    0.004,
  );
  for (let i = 0; i < 6; i++) {
    const z = -0.38 + i * 0.13;
    m.thread(
      0x6b4226,
      [
        [-0.026, 0.376, z],
        [0.026, 0.376, z + 0.012],
      ],
      0.004,
    );
  }
  // head
  m.blob(fur, 0, 0.3, 0.38, 0.135, 0.125, 0.14, { c2: belly, axis: '-y' });
  m.blob(0xe7c389, 0, 0.255, 0.5, 0.075, 0.062, 0.1, { c2: belly, axis: '-y', seg: 12 });
  m.blob(nose, 0, 0.285, 0.595, 0.034, 0.026, 0.026, { seg: 10, ao: 0.05, grain: 0 });
  m.blob(0xe58a8a, 0.0, 0.205, 0.545, 0.03, 0.01, 0.045, { seg: 8, ao: 0.05 });
  m.thread(
    nose,
    [
      [0, 0.262, 0.592],
      [0, 0.236, 0.585],
      [-0.03, 0.225, 0.56],
    ],
    0.004,
  );
  m.thread(
    nose,
    [
      [0, 0.236, 0.585],
      [0.03, 0.225, 0.56],
    ],
    0.004,
  );
  m.blob(0x6f4528, -0.07, 0.34, 0.47, 0.055, 0.05, 0.03, { seg: 10, grain: 0.05 });
  m.eye(-0.07, 0.34, 0.495, 0.026);
  m.eye(0.07, 0.34, 0.495, 0.026);
  // brows
  m.thread(
    0x6b4226,
    [
      [-0.1, 0.385, 0.47],
      [-0.07, 0.395, 0.495],
      [-0.04, 0.385, 0.5],
    ],
    0.004,
  );
  m.thread(
    0x6b4226,
    [
      [0.1, 0.385, 0.47],
      [0.07, 0.395, 0.495],
      [0.04, 0.385, 0.5],
    ],
    0.004,
  );
  // long floppy ears, one lifted a little
  for (const s of [-1, 1]) {
    m.tube(
      ear,
      [
        [s * 0.1, 0.38, 0.35],
        [s * 0.15, 0.33, 0.34],
        [s * 0.18, 0.24, 0.35],
        [s * 0.18, 0.17, 0.37],
      ],
      0.04,
      0.052,
      { rad: 8, ao: 0.1 },
    );
    m.blob(0xa4693c, s * 0.186, 0.2, 0.35, 0.012, 0.07, 0.04, { seg: 8, ao: 0 });
  }
  // scarf: knitted rolls and a tail
  m.loop(C.berry, 0, 0.255, 0.27, 0.115, 0.036, { rot: [0.35, 0, 0], seg: 20 });
  m.loop(C.mustard, 0, 0.255, 0.27, 0.118, 0.012, { rot: [0.35, 0, 0], seg: 20 });
  m.blob(C.berry, 0.1, 0.17, 0.3, 0.035, 0.1, 0.03, { rot: [0, 0, 0.12], seg: 8 });
  m.blob(C.mustard, 0.1, 0.075, 0.305, 0.036, 0.012, 0.032, { seg: 8 });
  // stubby legs and paws
  for (const [x, z] of [
    [-0.075, 0.2],
    [0.075, 0.2],
    [-0.075, -0.3],
    [0.075, -0.3],
  ] as const) {
    m.limb(fur, [x, 0.14, z], [x, 0.045, z + 0.01], 0.05, 0.05, { seg: 8 });
    m.blob(belly, x, 0.035, z + 0.03, 0.052, 0.035, 0.07, { seg: 8, ao: 0.1 });
  }
  // curling tail
  m.tube(
    fur,
    [
      [0, 0.2, -0.5],
      [0, 0.26, -0.56],
      [0, 0.36, -0.58],
      [0.0, 0.43, -0.52],
    ],
    0.045,
    0.02,
    { rad: 7 },
  );
  return m;
}

/** A sitting baby kangaroo plush in a little knitted jumper. */
export function joey(): Kit {
  const m = new Kit();
  const fur = 0xb9a187;
  const pale = 0xeee0c4;
  const ear = 0xe3ab9e;
  // pear body
  m.blob(fur, 0, 0.26, -0.01, 0.2, 0.27, 0.19, { c2: pale, axis: '-y', seg: 13 });
  m.blob(pale, 0, 0.27, 0.12, 0.12, 0.2, 0.08, { seg: 12, ao: 0.06 });
  // jumper band and stripe
  m.loop(C.teal, 0, 0.2, -0.005, 0.19, 0.022, { rot: [Math.PI / 2, 0, 0], seg: 22 });
  m.loop(C.mustard, 0, 0.35, -0.005, 0.16, 0.014, { rot: [Math.PI / 2, 0, 0], seg: 22 });
  m.loop(C.cream, 0, 0.12, -0.005, 0.2, 0.012, { rot: [Math.PI / 2, 0, 0], seg: 22 });
  // pouch with a tiny peeking button
  m.rbox(0x9a7d5f, 0, 0.17, 0.17, 0.16, 0.1, 0.03, 0.02, { seg: 2 });
  m.blob(C.brass, 0, 0.2, 0.19, 0.016, 0.016, 0.01, { seg: 8, ao: 0 });
  // head
  m.blob(fur, 0, 0.6, 0.04, 0.15, 0.145, 0.14, { seg: 13 });
  m.blob(0xd8c3a5, 0, 0.56, 0.17, 0.065, 0.055, 0.09, { seg: 12 });
  m.blob(nose, 0, 0.585, 0.255, 0.032, 0.024, 0.022, { seg: 10, ao: 0.05, grain: 0 });
  m.thread(
    nose,
    [
      [0, 0.57, 0.252],
      [0, 0.535, 0.245],
      [-0.03, 0.525, 0.23],
    ],
    0.004,
  );
  m.thread(
    nose,
    [
      [0, 0.535, 0.245],
      [0.03, 0.525, 0.23],
    ],
    0.004,
  );
  m.blob(0xe9a0a0, -0.085, 0.54, 0.13, 0.025, 0.014, 0.01, { seg: 6, ao: 0, grain: 0 });
  m.blob(0xe9a0a0, 0.085, 0.54, 0.13, 0.025, 0.014, 0.01, { seg: 6, ao: 0, grain: 0 });
  m.eye(-0.075, 0.63, 0.165, 0.028);
  m.eye(0.075, 0.63, 0.165, 0.028);
  // tall ears: outer fur, inner felt
  for (const s of [-1, 1]) {
    m.blob(fur, s * 0.1, 0.8, 0.0, 0.05, 0.16, 0.04, { rot: [0, 0, -s * 0.28], seg: 12 });
    m.blob(ear, s * 0.1 - s * 0.004, 0.8, 0.028, 0.03, 0.125, 0.014, { rot: [0, 0, -s * 0.28], seg: 10, ao: 0 });
    // short arms resting on the tummy
    m.limb(fur, [s * 0.17, 0.4, 0.0], [s * 0.15, 0.27, 0.15], 0.04, 0.034, { seg: 8 });
    m.blob(0xd8c3a5, s * 0.145, 0.265, 0.17, 0.034, 0.034, 0.034, { seg: 8 });
    // big hind feet
    m.blob(fur, s * 0.13, 0.05, 0.16, 0.08, 0.05, 0.2, { seg: 12, c2: pale, axis: '-y' });
    m.blob(0x8d7459, s * 0.13, 0.025, 0.31, 0.04, 0.025, 0.04, { seg: 8 });
    m.blob(fur, s * 0.14, 0.17, -0.02, 0.07, 0.11, 0.14, { seg: 10 });
  }
  // thick tapering tail
  m.tube(
    fur,
    [
      [0, 0.1, -0.12],
      [0, 0.07, -0.3],
      [0, 0.04, -0.5],
      [0, 0.04, -0.62],
    ],
    0.075,
    0.025,
    { rad: 10, c2: pale, axis: '-y' },
  );
  m.thread(
    0x8d7459,
    [
      [0, 0.8, 0.0],
      [0, 0.78, 0.0],
    ],
    0.004,
  );
  return m;
}

function spots(m: Kit, hex: number, list: V3[], r: number): void {
  for (const p of list) m.blob(hex, p[0], p[1], p[2], r, r * 0.45, r, { seg: 8, ao: 0, grain: 0.04 });
}

function toeFoot(m: Kit, hex: number, x: number, y: number, z: number, s: number, toe: number): void {
  m.blob(hex, x, y, z, 0.07 * s, 0.045 * s, 0.1 * s, { seg: 10 });
  for (let i = -1; i <= 1; i++)
    m.blob(toe, x + i * 0.03 * s, y - 0.01, z + 0.09 * s, 0.017 * s, 0.015 * s, 0.022 * s, { seg: 6, ao: 0 });
}

/** Berry-red tyrant plush: big head, tiny arms, a tail for balance. */
export function dinoRed(): Kit {
  const m = new Kit();
  const skin = 0xc8423a;
  const belly = 0xf1cf9b;
  m.blob(skin, 0, 0.42, -0.02, 0.2, 0.25, 0.3, { c2: belly, axis: '-y', rot: [0.32, 0, 0], seg: 13 });
  m.tube(
    skin,
    [
      [0, 0.38, -0.18],
      [0, 0.3, -0.4],
      [0, 0.2, -0.6],
      [0, 0.17, -0.8],
    ],
    0.14,
    0.03,
    { rad: 10, c2: belly, axis: '-y' },
  );
  // head: big skull, brow ridges, snout and jaw
  m.blob(skin, 0, 0.74, 0.3, 0.17, 0.15, 0.2, { seg: 13, rot: [0.1, 0, 0] });
  m.blob(skin, 0, 0.7, 0.46, 0.115, 0.09, 0.14, { seg: 12 });
  m.blob(belly, 0, 0.62, 0.43, 0.1, 0.045, 0.14, { seg: 10, ao: 0.08 });
  m.blob(0x9d2c33, 0, 0.665, 0.46, 0.085, 0.015, 0.12, { seg: 8, ao: 0 });
  for (let i = -3; i <= 3; i++) {
    const t = (i + 3) / 6;
    m.cone(0xfff3da, i * 0.032, 0.655, 0.43 + (1 - Math.abs(i) / 3) * 0.04 + 0.02 * t, 0.012, 0.035, {
      rot: [Math.PI, 0, 0],
      seg: 6,
      ao: 0,
      grain: 0,
    });
  }
  for (const s of [-1, 1]) {
    m.blob(0xa63036, s * 0.095, 0.83, 0.37, 0.05, 0.03, 0.07, { rot: [0.2, 0, -s * 0.3], seg: 8 });
    m.eye(s * 0.1, 0.795, 0.4, 0.03);
    m.blob(0x7f242b, s * 0.035, 0.76, 0.58, 0.012, 0.012, 0.01, { seg: 6, ao: 0, grain: 0 });
    // tiny arms
    m.limb(skin, [s * 0.16, 0.5, 0.18], [s * 0.2, 0.4, 0.3], 0.03, 0.026, { seg: 8 });
    m.blob(belly, s * 0.2, 0.39, 0.315, 0.026, 0.026, 0.026, { seg: 6 });
    // big thighs and feet
    m.blob(skin, s * 0.17, 0.25, -0.03, 0.1, 0.17, 0.16, { seg: 12 });
    m.limb(skin, [s * 0.17, 0.17, 0.0], [s * 0.17, 0.06, 0.06], 0.07, 0.055, { seg: 8 });
    toeFoot(m, skin, s * 0.17, 0.04, 0.12, 1.1, belly);
  }
  // soft back ridge
  for (let i = 0; i < 7; i++) {
    const z = 0.14 - i * 0.12;
    const y = 0.66 - i * 0.07 - Math.max(0, i - 3) * 0.04;
    m.cone(0x9d2c33, 0, y, z, 0.034 - i * 0.002, 0.08, { rot: [-0.3, 0, 0], seg: 8, grain: 0.03 });
  }
  m.thread(
    0x7f242b,
    [
      [0, 0.7, 0.03],
      [0, 0.6, -0.12],
      [0, 0.42, -0.3],
    ],
    0.004,
  );
  return m;
}

/** Gentle long-necked green plush with freckled back. */
export function dinoGreen(): Kit {
  const m = new Kit();
  const skin = 0x5aa65e;
  const belly = 0xece2ae;
  m.blob(skin, 0, 0.36, 0, 0.22, 0.2, 0.34, { c2: belly, axis: '-y', seg: 13 });
  m.tube(
    skin,
    [
      [0, 0.44, 0.22],
      [0, 0.62, 0.34],
      [0, 0.88, 0.4],
      [0, 1.02, 0.5],
    ],
    0.09,
    0.048,
    { rad: 10, c2: belly, axis: '-z', steps: 20 },
  );
  m.blob(skin, 0, 1.04, 0.54, 0.075, 0.062, 0.1, { seg: 12 });
  m.blob(0x8cc977, 0, 1.0, 0.61, 0.05, 0.035, 0.05, { seg: 8 });
  m.blob(nose, 0, 1.03, 0.655, 0.014, 0.01, 0.01, { seg: 6, ao: 0, grain: 0 });
  m.thread(
    nose,
    [
      [-0.03, 0.985, 0.625],
      [0, 0.975, 0.645],
      [0.03, 0.985, 0.625],
    ],
    0.004,
  );
  for (const s of [-1, 1]) {
    m.eye(s * 0.058, 1.07, 0.565, 0.02);
    m.thread(
      nose,
      [
        [s * 0.06, 1.1, 0.56],
        [s * 0.075, 1.115, 0.545],
      ],
      0.004,
    );
    m.blob(0xe9a08e, s * 0.07, 1.0, 0.575, 0.022, 0.014, 0.008, { seg: 6, ao: 0, grain: 0 });
    m.blob(0x3f8647, s * 0.065, 1.1, 0.5, 0.018, 0.04, 0.012, { rot: [0, 0, -s * 0.3], seg: 6 });
    // four pillar legs with round feet
    for (const z of [0.2, -0.2]) {
      m.limb(skin, [s * 0.14, 0.3, z], [s * 0.14, 0.06, z], 0.075, 0.07, { seg: 10 });
      m.blob(belly, s * 0.14, 0.035, z + 0.025, 0.08, 0.04, 0.09, { seg: 10 });
    }
  }
  m.tube(
    skin,
    [
      [0, 0.34, -0.3],
      [0, 0.26, -0.56],
      [0, 0.17, -0.8],
      [0, 0.2, -0.98],
    ],
    0.11,
    0.02,
    { rad: 10, c2: belly, axis: '-y' },
  );
  spots(
    m,
    0x3f8647,
    [
      [0.1, 0.55, 0.06],
      [-0.09, 0.56, -0.08],
      [0.06, 0.55, -0.22],
      [-0.13, 0.5, 0.12],
      [0.14, 0.48, -0.03],
      [-0.04, 0.545, 0.2],
      [0.02, 0.46, -0.36],
    ],
    0.045,
  );
  m.thread(
    0x3f8647,
    [
      [0, 0.56, 0.3],
      [0, 0.57, 0.0],
      [0, 0.53, -0.3],
    ],
    0.004,
  );
  return m;
}

/** Mustard plated plush with a spiked tail. */
export function dinoYellow(): Kit {
  const m = new Kit();
  const skin = 0xf0c23f;
  const belly = 0xfbe9b4;
  const plate = 0xe9792b;
  m.blob(skin, 0, 0.34, -0.03, 0.22, 0.24, 0.38, { c2: belly, axis: '-y', seg: 13, rot: [-0.08, 0, 0] });
  m.tube(
    skin,
    [
      [0, 0.32, 0.28],
      [0, 0.26, 0.4],
      [0, 0.23, 0.5],
    ],
    0.1,
    0.07,
    { rad: 10 },
  );
  m.blob(skin, 0, 0.24, 0.54, 0.08, 0.07, 0.11, { seg: 12 });
  m.blob(0xf7d97a, 0, 0.21, 0.6, 0.05, 0.035, 0.05, { seg: 8 });
  m.blob(nose, 0, 0.235, 0.65, 0.013, 0.01, 0.01, { seg: 6, ao: 0, grain: 0 });
  m.thread(
    nose,
    [
      [-0.03, 0.2, 0.635],
      [0, 0.192, 0.65],
      [0.03, 0.2, 0.635],
    ],
    0.004,
  );
  for (const s of [-1, 1]) {
    m.eye(s * 0.062, 0.275, 0.575, 0.022);
    m.blob(0xe9a08e, s * 0.07, 0.205, 0.58, 0.02, 0.012, 0.008, { seg: 6, ao: 0, grain: 0 });
    m.limb(skin, [s * 0.15, 0.24, 0.2], [s * 0.15, 0.06, 0.22], 0.07, 0.06, { seg: 10 });
    m.blob(belly, s * 0.15, 0.035, 0.25, 0.07, 0.036, 0.085, { seg: 10 });
    m.limb(skin, [s * 0.16, 0.26, -0.22], [s * 0.16, 0.06, -0.24], 0.08, 0.065, { seg: 10 });
    m.blob(belly, s * 0.16, 0.035, -0.19, 0.075, 0.036, 0.09, { seg: 10 });
  }
  // back plates, tall in the middle, soft leaf shapes with a stitched midrib
  const heights = [0.09, 0.14, 0.18, 0.2, 0.17, 0.12, 0.08];
  for (let i = 0; i < 7; i++) {
    const z = 0.24 - i * 0.105;
    const y = 0.52 - Math.abs(i - 2.5) * 0.012 - (i > 3 ? (i - 3) * 0.035 : 0);
    const k = heights[i]!;
    const flip = i % 2 ? 1 : -1;
    m.blob(i % 2 ? plate : 0xf3a03a, flip * 0.022, y + k * 0.7, z, 0.022, k, 0.07, {
      seg: 10,
      rot: [0, 0, flip * 0.16],
      grain: 0.04,
    });
    m.thread(
      0xb85a1d,
      [
        [flip * 0.022, y + 0.01, z],
        [flip * 0.022 + flip * 0.032 * 0.5, y + k * 1.4, z],
      ],
      0.004,
    );
  }
  m.tube(
    skin,
    [
      [0, 0.3, -0.34],
      [0, 0.22, -0.55],
      [0, 0.16, -0.76],
      [0, 0.22, -0.92],
    ],
    0.12,
    0.025,
    { rad: 10, c2: belly, axis: '-y' },
  );
  for (const [z, y, s] of [
    [-0.62, 0.27, 1],
    [-0.74, 0.21, 0.9],
    [-0.86, 0.2, 0.75],
  ] as const)
    for (const side of [-1, 1])
      m.cone(0xfff0cc, side * 0.045, y, z, 0.022 * s, 0.1 * s, { rot: [0, 0, -side * 0.9], seg: 7, ao: 0.05 });
  return m;
}

/** Blue three-horned plush with a frill rimmed in warm dots. */
export function dinoBlue(): Kit {
  const m = new Kit();
  const skin = 0x4f89c8;
  const belly = 0xdbe9f2;
  const frill = 0x34629f;
  m.blob(skin, 0, 0.34, -0.06, 0.24, 0.24, 0.34, { c2: belly, axis: '-y', seg: 13 });
  // frill: a soft shield behind the head with beads round its rim
  m.blob(frill, 0, 0.62, 0.27, 0.23, 0.2, 0.04, { rot: [-0.28, 0, 0], seg: 13, c2: 0x7aa4d6, axis: 'z' });
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (0.06 + (i / 10) * 0.88);
    m.blob(
      i % 2 ? C.mustard : C.coral,
      Math.cos(a) * 0.235,
      0.62 + Math.sin(a) * 0.2 * 0.955 - 0.025,
      0.27 + Math.sin(a) * 0.045 * 0.28,
      0.034,
      0.034,
      0.03,
      { seg: 7, ao: 0.05 },
    );
  }
  m.blob(skin, 0, 0.56, 0.41, 0.15, 0.14, 0.16, { seg: 14 });
  m.blob(0xd9b48a, 0, 0.5, 0.56, 0.065, 0.065, 0.08, { seg: 10 });
  m.cone(0xd9b48a, 0, 0.525, 0.61, 0.045, 0.08, { rot: [Math.PI / 2 - 0.2, 0, 0], seg: 8 });
  for (const s of [-1, 1]) {
    m.cone(0xfff1d1, s * 0.085, 0.68, 0.47, 0.03, 0.17, { rot: [0.55, 0, -s * 0.08], seg: 8, ao: 0.05 });
    m.eye(s * 0.1, 0.6, 0.53, 0.026);
    m.blob(0xe9a08e, s * 0.1, 0.51, 0.5, 0.025, 0.015, 0.01, { seg: 6, ao: 0, grain: 0 });
    m.limb(skin, [s * 0.16, 0.28, 0.18], [s * 0.16, 0.06, 0.2], 0.075, 0.065, { seg: 10 });
    m.blob(belly, s * 0.16, 0.035, 0.235, 0.07, 0.036, 0.085, { seg: 10 });
    m.limb(skin, [s * 0.18, 0.3, -0.24], [s * 0.18, 0.06, -0.26], 0.085, 0.07, { seg: 10 });
    m.blob(belly, s * 0.18, 0.035, -0.21, 0.075, 0.036, 0.09, { seg: 10 });
  }
  m.cone(0xfff1d1, 0, 0.58, 0.6, 0.026, 0.11, { rot: [Math.PI / 2 - 0.3, 0, 0], seg: 8, ao: 0.05 });
  m.tube(
    skin,
    [
      [0, 0.3, -0.3],
      [0, 0.22, -0.5],
      [0, 0.17, -0.68],
    ],
    0.1,
    0.025,
    { rad: 10, c2: belly, axis: '-y' },
  );
  m.thread(
    frill,
    [
      [0, 0.55, 0.3],
      [0, 0.78, 0.27],
    ],
    0.005,
  );
  spots(
    m,
    0x34629f,
    [
      [0.1, 0.56, -0.06],
      [-0.11, 0.55, 0.0],
      [0.0, 0.575, -0.2],
      [0.12, 0.52, -0.2],
    ],
    0.045,
  );
  return m;
}

/** Violet duck-billed plush with a long swept crest. */
export function dinoPurple(): Kit {
  const m = new Kit();
  const skin = 0x8d60b9;
  const belly = 0xe9daf4;
  const crest = 0x6a3f9a;
  m.blob(skin, 0, 0.4, -0.04, 0.2, 0.24, 0.32, { c2: belly, axis: '-y', seg: 13, rot: [0.18, 0, 0] });
  m.tube(
    skin,
    [
      [0, 0.5, 0.2],
      [0, 0.66, 0.3],
      [0, 0.78, 0.34],
    ],
    0.1,
    0.075,
    { rad: 10, c2: belly, axis: '-z' },
  );
  m.blob(skin, 0, 0.86, 0.37, 0.1, 0.09, 0.12, { seg: 12 });
  // wide flat duck-bill
  m.blob(0xb68fd4, 0, 0.83, 0.5, 0.075, 0.035, 0.1, { seg: 12 });
  m.blob(nose, -0.02, 0.84, 0.595, 0.008, 0.006, 0.006, { seg: 6, ao: 0, grain: 0 });
  m.blob(nose, 0.02, 0.84, 0.595, 0.008, 0.006, 0.006, { seg: 6, ao: 0, grain: 0 });
  m.thread(
    nose,
    [
      [-0.05, 0.815, 0.575],
      [0, 0.808, 0.595],
      [0.05, 0.815, 0.575],
    ],
    0.004,
  );
  m.tube(
    crest,
    [
      [0, 0.93, 0.4],
      [0, 1.0, 0.3],
      [0, 1.03, 0.14],
      [0, 0.97, -0.02],
    ],
    0.03,
    0.017,
    { rad: 8, steps: 16 },
  );
  m.tube(
    0xcdb2e8,
    [
      [0, 0.935, 0.395],
      [0, 1.0, 0.3],
      [0, 1.025, 0.15],
    ],
    0.012,
    0.008,
    { rad: 6, caps: false },
  );
  for (const s of [-1, 1]) {
    m.eye(s * 0.082, 0.9, 0.42, 0.024);
    m.blob(0xe9a08e, s * 0.085, 0.82, 0.43, 0.022, 0.013, 0.008, { seg: 6, ao: 0, grain: 0 });
    m.limb(skin, [s * 0.17, 0.5, 0.12], [s * 0.2, 0.36, 0.22], 0.04, 0.034, { seg: 8 });
    m.blob(belly, s * 0.2, 0.35, 0.235, 0.034, 0.034, 0.034, { seg: 8 });
    m.blob(skin, s * 0.15, 0.24, -0.08, 0.1, 0.16, 0.15, { seg: 12 });
    m.limb(skin, [s * 0.15, 0.15, -0.04], [s * 0.15, 0.06, 0.02], 0.065, 0.055, { seg: 8 });
    toeFoot(m, skin, s * 0.15, 0.04, 0.08, 1.05, belly);
  }
  m.tube(
    skin,
    [
      [0, 0.36, -0.22],
      [0, 0.26, -0.46],
      [0, 0.17, -0.7],
      [0, 0.18, -0.9],
    ],
    0.12,
    0.022,
    { rad: 10, c2: belly, axis: '-y' },
  );
  for (let i = 0; i < 6; i++)
    m.blob(crest, 0, 0.62 - i * 0.07, -0.02 - i * 0.1, 0.1 - i * 0.012, 0.014, 0.022, {
      seg: 8,
      rot: [0.15, 0, 0],
      ao: 0.05,
      grain: 0.04,
    });
  return m;
}

/** An original mossy bush-sprite plush: pillow body, leafy tuft, four stubby feet. */
export function creeperPlush(): Kit {
  const m = new Kit();
  const moss = 0x6fa653;
  m.rbox(moss, 0, 0.36, 0, 0.36, 0.5, 0.28, 0.08, { seg: 2, c2: 0x9cc86c, axis: 'y', grain: 0.08 });
  // patchwork squares in slightly different greens
  m.rbox(0x4d8643, -0.09, 0.18, 0.141, 0.12, 0.1, 0.012, 0.01, { seg: 1 });
  m.rbox(0x84b95f, 0.1, 0.24, 0.141, 0.1, 0.12, 0.012, 0.01, { seg: 1 });
  m.rbox(0x4d8643, 0.1, 0.45, -0.141, 0.14, 0.12, 0.012, 0.01, { seg: 1 });
  m.rbox(0x4d8643, 0.181, 0.4, 0.04, 0.012, 0.12, 0.1, 0.01, { seg: 1 });
  // face: two bead eyes, a stitched smile, rosy cheeks
  m.eye(-0.09, 0.47, 0.143, 0.032);
  m.eye(0.09, 0.47, 0.143, 0.032);
  m.thread(
    0x2d3a22,
    [
      [-0.07, 0.39, 0.142],
      [-0.03, 0.365, 0.15],
      [0.03, 0.365, 0.15],
      [0.07, 0.39, 0.142],
    ],
    0.006,
  );
  for (const s of [-1, 1]) m.blob(0xe89a90, s * 0.14, 0.41, 0.143, 0.032, 0.02, 0.01, { seg: 8, ao: 0, grain: 0 });
  // leaf tuft
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    m.blob(i % 2 ? 0x4d8643 : 0x8dc063, Math.sin(a) * 0.06, 0.66, Math.cos(a) * 0.04, 0.035, 0.1, 0.012, {
      rot: [Math.cos(a) * 0.5, a, -Math.sin(a) * 0.5],
      seg: 8,
      ao: 0.05,
    });
  }
  m.cyl(0x6b4d33, 0, 0.62, 0, 0.018, 0.022, 0.07, { seg: 7 });
  // stubby feet and little arm nubs
  for (const [x, z] of [
    [-0.11, 0.07],
    [0.11, 0.07],
    [-0.11, -0.07],
    [0.11, -0.07],
  ] as const)
    m.rbox(0x4a7a3f, x, 0.065, z, 0.12, 0.13, 0.11, 0.04, { seg: 2 });
  for (const s of [-1, 1]) m.blob(moss, s * 0.2, 0.33, 0.02, 0.05, 0.075, 0.05, { seg: 8, rot: [0, 0, s * 0.3] });
  return m;
}

/** Lime-green little alien: big head, stalk antennae, stitched grin, star jumper. */
export function alienPlush(): Kit {
  const m = new Kit();
  const skin = 0x93d45f;
  m.blob(skin, 0, 0.52, 0, 0.25, 0.22, 0.22, { seg: 14, c2: 0xb6e585, axis: 'y' });
  m.blob(0x5ea747, 0, 0.42, 0.04, 0.2, 0.05, 0.19, { seg: 10, ao: 0 });
  // body in a plum jumper
  m.blob(C.plum, 0, 0.2, 0, 0.16, 0.19, 0.14, { seg: 14, grain: 0.07 });
  m.loop(C.lilac, 0, 0.3, 0, 0.14, 0.02, { rot: [Math.PI / 2, 0, 0] });
  m.loop(C.mustard, 0, 0.15, 0, 0.155, 0.014, { rot: [Math.PI / 2, 0, 0] });
  m.rbox(C.mustard, 0, 0.2, 0.135, 0.07, 0.07, 0.014, 0.01, { seg: 1, rot: [0, 0, Math.PI / 4] });
  // eyes: large dark almonds
  for (const s of [-1, 1]) {
    m.blob(0x161320, s * 0.105, 0.54, 0.185, 0.075, 0.095, 0.04, {
      seg: 12,
      rot: [0, 0, -s * 0.28],
      ao: 0.03,
      grain: 0,
    });
    m.blob(0xfff3dc, s * 0.085, 0.575, 0.222, 0.02, 0.026, 0.01, { seg: 6, ao: 0, grain: 0 });
    m.blob(0x7f6bd0, s * 0.12, 0.505, 0.218, 0.014, 0.014, 0.008, { seg: 6, ao: 0, grain: 0 });
    // antenna stalks with glossy bobbles
    m.tube(
      skin,
      [
        [s * 0.1, 0.7, 0.0],
        [s * 0.15, 0.82, 0.0],
        [s * 0.19, 0.9, 0.02],
      ],
      0.018,
      0.012,
      { rad: 6 },
    );
    m.blob(C.coral, s * 0.19, 0.93, 0.02, 0.045, 0.045, 0.045, { seg: 10 });
    // arms and feet
    m.limb(skin, [s * 0.15, 0.27, 0.0], [s * 0.26, 0.2, 0.08], 0.035, 0.03, { seg: 8 });
    m.blob(0xb6e585, s * 0.27, 0.195, 0.09, 0.034, 0.034, 0.034, { seg: 8 });
    m.blob(C.mustard, s * 0.07, 0.04, 0.04, 0.07, 0.04, 0.09, { seg: 10 });
  }
  m.blob(0x4f8f3d, 0, 0.455, 0.2, 0.012, 0.008, 0.01, { seg: 6, ao: 0, grain: 0 });
  m.thread(
    0x2f5a28,
    [
      [-0.06, 0.4, 0.205],
      [-0.03, 0.385, 0.215],
      [0.03, 0.385, 0.215],
      [0.06, 0.4, 0.205],
    ],
    0.005,
  );
  return m;
}

/** A carved, mossy stone koala clinging to a gum stump on a plinth. */
export function koalaStatue(winter: boolean): Kit {
  const m = new Kit();
  const rock = 0xa9a79a;
  const dark = 0x7d7d73;
  const e = { grain: 0.09, ao: 0.28 };
  // plinth: two weathered courses
  m.rbox(C.stoneDark, 0, 0.07, 0, 0.78, 0.14, 0.72, 0.03, { seg: 1, ...e });
  m.rbox(0x8e8d83, 0, 0.19, 0, 0.66, 0.11, 0.6, 0.03, { seg: 1, ...e, seed: 3 });
  // carved gum-trunk
  m.cyl(0x8a8574, -0.08, 0.6, -0.1, 0.17, 0.12, 0.8, { seg: 12, grain: 0.1, ao: 0.3 });
  m.cyl(0x7b7766, -0.08, 1.0, -0.1, 0.13, 0.11, 0.06, { seg: 12 });
  for (let i = 0; i < 4; i++)
    m.thread(
      0x6c6859,
      [
        [-0.08 + (i - 1.5) * 0.06, 0.2, 0.08],
        [-0.08 + (i - 1.5) * 0.05, 0.6, 0.06],
        [-0.08 + (i - 1.5) * 0.045, 0.9, 0.04],
      ],
      0.007,
    );
  m.tube(
    0x8a8574,
    [
      [0.04, 0.8, -0.1],
      [0.24, 0.92, -0.06],
      [0.4, 0.96, 0.0],
    ],
    0.045,
    0.025,
    { rad: 8 },
  );
  // koala body, hugging
  m.blob(rock, 0.0, 0.58, 0.12, 0.2, 0.28, 0.17, { seg: 13, grain: 0.1, ao: 0.3, rot: [-0.08, 0, 0] });
  m.blob(0xbab8aa, 0.0, 0.52, 0.27, 0.11, 0.16, 0.05, { seg: 12, grain: 0.07 });
  m.blob(rock, 0.0, 0.9, 0.17, 0.17, 0.15, 0.15, { seg: 13, grain: 0.1, ao: 0.25 });
  m.blob(dark, 0.0, 0.86, 0.3, 0.05, 0.075, 0.04, { seg: 10, grain: 0.04 });
  for (const s of [-1, 1]) {
    m.blob(rock, s * 0.17, 0.99, 0.15, 0.1, 0.1, 0.045, { seg: 12, grain: 0.09, rot: [0, -s * 0.3, 0] });
    m.blob(0xcfcdbf, s * 0.17, 0.99, 0.185, 0.065, 0.065, 0.02, { seg: 10, grain: 0.04 });
    m.blob(0x4b4a44, s * 0.07, 0.93, 0.285, 0.022, 0.022, 0.015, { seg: 8, ao: 0, grain: 0 });
    m.limb(rock, [s * 0.18, 0.68, 0.14], [s * 0.15, 0.7, -0.07], 0.06, 0.055, { seg: 9, grain: 0.1 });
    m.limb(rock, [s * 0.14, 0.38, 0.1], [s * 0.15, 0.36, -0.08], 0.07, 0.06, { seg: 9, grain: 0.1 });
  }
  // moss clinging in the cracks and carved gum leaves
  m.blob(C.moss, 0.2, 0.15, 0.28, 0.12, 0.03, 0.08, { seg: 8, grain: 0.1 });
  m.blob(0x5b8246, -0.22, 0.14, 0.3, 0.1, 0.03, 0.06, { seg: 8, grain: 0.1 });
  m.blob(0x62894c, -0.2, 0.34, 0.06, 0.07, 0.04, 0.04, { seg: 8, grain: 0.1 });
  for (let i = 0; i < 5; i++) {
    const a = 0.5 + i * 0.55;
    m.blob(
      i % 2 ? 0x6e8f5b : 0x839e68,
      0.3 + Math.cos(a) * 0.05,
      0.92 + Math.sin(a) * 0.05,
      0.01 + i * 0.012,
      0.07,
      0.016,
      0.028,
      { rot: [0, 0, a], seg: 8, grain: 0.06, ao: 0.1 },
    );
  }
  if (winter) {
    m.snow(0, 0.145, 0.2, 0.3, 0.025, 0.2);
    m.snow(0, 1.02, 0.17, 0.12, 0.03, 0.1);
    m.snow(0, 0.84, 0.13, 0.14, 0.035, 0.1);
    m.snow(-0.08, 1.04, -0.1, 0.13, 0.03, 0.12);
  }
  return m;
}
