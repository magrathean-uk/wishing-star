import * as THREE from 'three';
import { MeshBuilder, type V3 } from './kit.ts';
import type { BipedParts, ChainDef, Dims, Part } from './biped.ts';
import { buildQuad, quadPreset, type QuadSpecies } from './beasts.ts';
import { westernHat, westernHair, westernBelt, westernShirt } from './western.ts';
import { heightFor } from './roster.ts';

const WHITE = 0xfaf6e9,
  INK = 0x251b19;
const IDs = new Set(['woody', 'buzz', 'jessie', 'bo_peep', 'potato', 'alien', 'forky', 'rex']);

/** Two-sided flared cloth, built as strips so both faces respond to light. */
function cape(b: MeshBuilder, s: number): void {
  const colour = new THREE.Color(0x794393);
  const rows = [
    [0.225, 0.13, -0.085],
    [0.1, 0.17, -0.1],
    [-0.06, 0.205, -0.12],
    [-0.25, 0.24, -0.13],
  ] as const;
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i]!,
      d = rows[i + 1]!;
    for (let column = 0; column < 6; column++) {
      const x0 = -1 + column / 3,
        x1 = -1 + (column + 1) / 3;
      const fold = (x: number): number => 0.009 * Math.cos(x * Math.PI * 3);
      for (const face of [-1, 1]) {
        const start = b.pos.length / 3,
          tint = column % 2 ? 0.91 : 1.05;
        for (const [x, y, z] of [
          [a[1] * x0, a[0], a[2] + fold(x0)],
          [a[1] * x1, a[0], a[2] + fold(x1)],
          [d[1] * x0, d[0], d[2] + fold(x0)],
          [d[1] * x1, d[0], d[2] + fold(x1)],
        ] as const) {
          b.pos.push(x * s, y * s, (z + face * 0.002) * s);
          b.nor.push(0, 0, face);
          b.col.push(colour.r * tint, colour.g * tint, colour.b * tint);
        }
        if (face > 0) b.idx.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
        else b.idx.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
      }
    }
  }
  for (const side of [-1, 1])
    b.tube(
      rows.map(([y, x, z]) => [side * x * s, y * s, z * s] as V3),
      rows.map(() => 0.004 * s),
      0x553066,
      { seg: 5, mot: 0 },
    );
}

/** Handmade, jointed toy models. Coordinates in each builder are local to its joint. */
export function toyParts(id: string): BipedParts | null {
  if (!IDs.has(id)) return null;
  const H = heightFor(id, 'biped');
  const s = H * (id === 'potato' ? 1.3 : 1);
  const v = (x: number, y: number, z: number): V3 => [x * s, y * s, z * s];
  const part = (b: MeshBuilder, name: string): Part => ({ matte: b.build(`toy.${id}.${name}`) });
  const ell = (
    b: MeshBuilder,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    c: number,
  ): void => {
    b.ell(v(x, y, z), v(rx, ry, rz), c, { seg: 9, mot: 0.012 });
  };
  const box = (b: MeshBuilder, x: number, y: number, z: number, w: number, h: number, d: number, c: number): void => {
    b.box(v(x, y, z), v(w, h, d), 0.012 * s, c, { mot: 0.01 });
  };
  const limb = (b: MeshBuilder, a: V3, c: V3, r: number, col: number): void => {
    b.limb(v(...a), v(...c), r * s, r * s, col, { seg: 7, mot: 0.01 });
  };
  const cyl = (b: MeshBuilder, x: number, y: number, z: number, r: number, h: number, c: number): void => {
    b.cyl(v(x, y, z), r * s, r * s, h * s, c, { seg: 12, mot: 0.01 });
  };
  const toy = id === 'woody' || id === 'jessie';
  const short = id === 'alien' || id === 'potato';
  const D: Dims = {
    hipY: (id === 'potato' ? 0.15 : id === 'alien' ? 0.25 : id === 'forky' ? 0.075 : id === 'rex' ? 0.32 : 0.33) * s,
    L1: (id === 'forky' ? 0.02 : id === 'potato' ? 0.05 : id === 'alien' ? 0.1 : 0.14) * s,
    L2: (id === 'forky' ? 0.02 : id === 'potato' ? 0.05 : id === 'alien' ? 0.1 : 0.14) * s,
    ankle: 0.04 * s,
    legX: (id === 'buzz' ? 0.083 : id === 'forky' ? 0.025 : id === 'rex' ? 0.1 : short ? 0.095 : 0.07) * s,
    shX: (id === 'potato' ? 0.22 : id === 'buzz' ? 0.17 : short ? 0.16 : 0.13) * s,
    waistY: 0.07 * s,
    shY: (id === 'forky' ? 0.46 : id === 'potato' ? 0.18 : 0.22) * s,
    neckY: (id === 'forky' ? 0.525 : id === 'potato' ? 0.18 : id === 'rex' ? 0.33 : 0.27) * s,
    arm1: (id === 'rex' ? 0.08 : id === 'potato' ? 0.1 : 0.14) * s,
    arm2: (id === 'rex' ? 0.07 : id === 'potato' ? 0.09 : 0.13) * s,
    eyeY: 0.14 * s,
    mouthY: 0.07 * s,
    faceZ: 0.14 * s,
    topY: 0.32 * s,
    height: H,
  };
  const shell = id === 'buzz' ? new MeshBuilder() : null;
  const hip = new MeshBuilder(),
    torso = new MeshBuilder(),
    head = new MeshBuilder();
  const eyes = new MeshBuilder(),
    lids = new MeshBuilder(),
    brows = new MeshBuilder(),
    mouth = new MeshBuilder();
  const skin =
    id === 'alien'
      ? 0x9fe112
      : id === 'rex'
        ? 0x69bd24
        : id === 'forky'
          ? WHITE
          : id === 'potato'
            ? 0xb86b2c
            : 0xffc99a;
  const top =
    id === 'woody'
      ? 0xf6bd22
      : id === 'jessie'
        ? WHITE
        : id === 'buzz'
          ? WHITE
          : id === 'bo_peep'
            ? 0x87c6e6
            : id === 'alien'
              ? 0x1977cb
              : skin;
  const pants = toy ? 0x315b99 : id === 'buzz' ? WHITE : id === 'bo_peep' ? 0x9bceec : id === 'alien' ? 0x1457ba : skin;
  const shoe = toy
    ? 0x7b3518
    : id === 'buzz'
      ? 0x633393
      : id === 'potato' || id === 'alien'
        ? 0x1743a0
        : id === 'forky'
          ? 0xc69b6c
          : id === 'rex'
            ? 0x529b19
            : 0x544039;
  if (toy) {
    ell(hip, 0, 0, 0, 0.13, 0.075, 0.09, pants);
    box(hip, 0, -0.005, 0.095, 0.006, 0.09, 0.01, 0x263f6e);
  } else if (id !== 'forky') ell(hip, 0, 0, 0, id === 'rex' ? 0.18 : short ? 0.16 : 0.13, 0.1, 0.09, pants);
  else ell(hip, 0, 0, 0, 0.085, 0.035, 0.035, WHITE);
  if (toy) {
    westernBelt(hip, s, id === 'jessie');
    if (id === 'woody') {
      ell(hip, 0.135, -0.015, 0.01, 0.045, 0.075, 0.055, 0x814319);
      box(hip, 0.135, 0.025, 0.05, 0.07, 0.018, 0.025, 0xd5a745);
    }
  }
  if (id === 'buzz') {
    ell(hip, 0, 0.019, 0, 0.153, 0.079, 0.116, WHITE);
    ell(hip, 0, 0.056, 0, 0.156, 0.043, 0.119, 0x8dc62c);
    box(hip, 0, 0.045, 0.092, 0.075, 0.025, 0.025, WHITE);
  }
  if (id !== 'potato' && id !== 'forky') ell(torso, 0, 0.13, 0, short ? 0.17 : 0.135, 0.16, 0.09, top);
  if (toy || id === 'bo_peep') limb(torso, [0, 0.202, 0], [0, 0.31, 0], 0.059, skin);
  if (toy) {
    westernShirt(torso, s, id === 'jessie');
    if (id === 'woody') {
      for (const x of [-0.085, 0.085]) {
        ell(torso, x, 0.17, 0.077, 0.047, 0.12, 0.025, WHITE);
        for (let i = 0; i < 3; i++)
          ell(
            torso,
            x + (i % 2 ? 0.014 : -0.01),
            0.09 + i * 0.065,
            0.1,
            i % 2 ? 0.023 : 0.015,
            i % 2 ? 0.014 : 0.025,
            0.006,
            INK,
          );
      }
      box(torso, 0, 0.16, -0.087, 0.25, 0.23, 0.025, WHITE);
      for (const [x, y] of [
        [-0.07, 0.22],
        [0.04, 0.2],
        [-0.02, 0.12],
        [0.08, 0.09],
      ] as const)
        ell(torso, x, y, -0.107, 0.025, 0.025, 0.008, INK);
      torso.star(v(0.05, 0.18, -0.115), 0.025 * s, 0.008 * s, 0xe2b43a, { rot: [0, Math.PI, 0] });
      ell(torso, 0, 0.25, 0.09, 0.07, 0.028, 0.035, 0xc83220);
      torso.cone(v(0, 0.225, 0.105), 0.07 * s, 0.085 * s, 0xc83220, {
        seg: 9,
        rot: [Math.PI, 0, 0],
        scl: [1, 1, 0.22],
      });
      ell(torso, 0.105, 0.245, 0.07, 0.025, 0.025, 0.025, 0xaf261c);
      torso.blade(v(0.105, 0.245, 0.07), v(0.16, 0.19, 0.075), 0.022 * s, 0.012 * s, 0xc83220, { seg: 7 });
      torso.blade(v(0.105, 0.245, 0.07), v(0.18, 0.225, 0.055), 0.02 * s, 0.012 * s, 0xc83220, { seg: 7 });
      torso.blade(v(0.03, 0.24, -0.09), v(0.13, 0.17, -0.13), 0.025 * s, 0.012 * s, 0xc83220, { seg: 7 });
      for (const y of [0.1, 0.16, 0.22]) {
        box(torso, 0, y, 0.095, 0.18, 0.004, 0.008, 0xc88819);
      }
      for (const x of [-0.045, 0.045]) box(torso, x, 0.15, 0.095, 0.004, 0.15, 0.008, 0xc88819);
    }
  }
  if (id === 'buzz') {
    ell(torso, 0, 0.058, 0, 0.148, 0.091, 0.123, WHITE);
    for (const y of [0.015, 0.047]) ell(torso, 0, y, 0, 0.151, 0.028, 0.126, 0x47354c);
    torso.ell(v(0, 0.167, 0.031), v(0.182, 0.126, 0.111), 0x88c52a, { seg: 15 });
    for (const side of [-1, 1]) {
      torso.tube(
        [v(0, 0.086, 0.136), v(0.099 * side, 0.102, 0.129), v(0.151 * side, 0.117, 0.082)],
        [0.008 * s, 0.008 * s, 0.008 * s],
        0x50336c,
        { seg: 6 },
      );
      box(torso, 0.163 * side, 0.188, -0.094, 0.067, 0.257, 0.093, 0x89c333);
      box(torso, 0.163 * side, 0.305, -0.094, 0.054, 0.041, 0.082, 0xbe2540);
      box(torso, 0.163 * side, 0.191, -0.146, 0.046, 0.129, 0.024, 0x572479);
    }
    box(torso, 0, 0.212, 0.137, 0.105, 0.019, 0.013, 0x56256f);
    torso.star(v(0, 0.214, 0.147), 0.019 * s, 0.006 * s, 0xafcff6);
    torso.cyl(v(0, 0.246, 0.006), 0.176 * s, 0.165 * s, 0.042 * s, WHITE, { seg: 19, scl: [1, 1, 0.894] });
    torso.cyl(v(0, 0.259, 0.006), 0.183 * s, 0.181 * s, 0.024 * s, 0x663189, { seg: 19, scl: [1, 1, 0.884] });
    ell(torso, 0.08, 0.16, 0.132, 0.034, 0.034, 0.015, 0x421f3c);
    ell(torso, 0.08, 0.16, 0.149, 0.026, 0.026, 0.009, 0xe13643);
    for (let i = 0; i < 3; i++) {
      ell(torso, -0.09 + i * 0.034, 0.15, 0.14, 0.014, 0.035, 0.012, 0x40214e);
      ell(torso, -0.09 + i * 0.034, 0.15, 0.151, 0.008, 0.027, 0.006, 0xa960c9);
    }
    torso.ell(v(0, 0.077, 0.052), v(0.151, 0.021, 0.082), WHITE, { seg: 16 });
    for (const x of [-0.16, 0.16]) {
      ell(torso, x, 0.235, -0.055, 0.032, 0.075, 0.045, 0x8bc62b);
      ell(torso, x, 0.29, -0.055, 0.027, 0.018, 0.035, 0xc93031);
    }
  }
  if (id === 'buzz') {
    box(torso, 0, 0.17, -0.105, 0.25, 0.25, 0.09, WHITE);
    box(torso, 0, 0.19, -0.16, 0.16, 0.13, 0.025, 0x713491);
    for (const x of [-0.09, 0.09]) {
      box(torso, x, 0.16, -0.16, 0.055, 0.19, 0.035, WHITE);
      for (const y of [0.13, 0.17]) box(torso, x, y, -0.182, 0.04, 0.014, 0.008, 0xdd3039);
      ell(torso, x, 0.05, -0.16, 0.04, 0.025, 0.035, 0x63378d);
    }
  }
  if (id === 'bo_peep') {
    cape(torso, s);
    ell(torso, 0, 0.22, 0.05, 0.15, 0.045, 0.09, 0x754687);
    ell(torso, 0, 0.13, 0.085, 0.115, 0.085, 0.02, 0x8bcbe9);
    box(torso, 0, 0.09, 0.105, 0.235, 0.045, 0.018, 0xf2a8c4);
    for (const x of [-0.075, 0.075]) {
      box(torso, x, 0.17, 0.098, 0.025, 0.14, 0.015, 0xf2a8c4);
    }
    box(torso, 0, 0.23, 0.103, 0.12, 0.023, 0.018, 0xeed8e7);
    ell(torso, 0, 0.228, 0.139, 0.031, 0.03, 0.011, 0x5c285a);
    ell(torso, 0, 0.228, 0.147, 0.024, 0.024, 0.01, 0xffd254);
  }
  if (id === 'potato') {
    ell(torso, 0, 0.12, 0, 0.08, 0.1, 0.07, skin);
  }
  if (id === 'rex') {
    ell(torso, 0, 0.12, 0, 0.19, 0.18, 0.12, skin);
    limb(torso, [0, 0.22, 0], [0, 0.34, 0], 0.065, skin);
    ell(torso, 0, 0.29, 0.06, 0.055, 0.08, 0.025, 0xd5d97a);
    ell(torso, 0, 0.12, 0.105, 0.12, 0.155, 0.035, 0xd5d97a);
    for (let i = 0; i < 5; i++)
      for (let j = -2; j <= 2; j++) ell(torso, j * 0.04, 0.025 + i * 0.052, 0.137, 0.015, 0.007, 0.004, 0xc2c870);
    for (let row = 0; row < 7; row++) {
      const y = -0.02 + row * 0.047,
        t = (y - 0.12) / 0.18,
        ring = Math.sqrt(Math.max(0, 1 - t * t));
      for (let i = 0; i < 12; i++) {
        const a = ((i + (row % 2) * 0.5) * Math.PI) / 6,
          x = Math.cos(a) * 0.19 * ring,
          z = Math.sin(a) * 0.12 * ring;
        if (z > 0 && Math.abs(x) < 0.12) continue;
        torso.ell(v(x, y, z), v(0.009, 0.007, 0.007), row % 2 ? 0x78c936 : 0x5fab26, { seg: 5, mot: 0 });
      }
    }
  }
  if (id === 'alien') {
    ell(torso, 0, 0.285, 0, 0.045, 0.025, 0.045, skin);
    ell(torso, 0, 0.23, 0, 0.17, 0.035, 0.1, 0x7029a0);
    box(torso, 0, 0.035, 0.09, 0.3, 0.035, 0.02, 0x172b78);
    box(torso, 0, 0.035, 0.105, 0.07, 0.034, 0.015, 0x8757b2);
    torso.star(v(0.09, 0.16, 0.09), 0.02 * s, 0.008 * s, 0xa9dd51);
  }
  if (id === 'forky') {
    limb(torso, [0, -0.07, 0], [0, 0.56, 0], 0.025, WHITE);
    limb(torso, [-0.13, 0.46, 0], [0.13, 0.46, 0], 0.012, 0xd82e2c);
  }
  // Faces are built on the neck pivot; eye and mouth geometries animate separately.
  const hy = short ? 0.18 : 0.14;
  if (id === 'potato') head.ell(v(0, 0, 0), v(0.24, 0.3, 0.14), skin, { seg: 16, mot: 0.015 });
  else if (id === 'forky') head.ell(v(0, 0.15, 0), v(0.14, 0.15, 0.06), skin, { seg: 16, mot: 0 });
  else head.ell(v(0, hy, 0), v(short ? 0.19 : 0.15, short ? 0.15 : 0.16, 0.12), skin, { seg: 16, mot: 0.015 });
  if (id === 'forky') {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.065;
      head.cone(v(x, 0.285, 0), 0.028 * s, 0.08 * s, WHITE, { seg: 7 });
    }
    head.tube(
      [v(-0.1, 0.26, 0.061), v(-0.03, 0.28, 0.065), v(0.04, 0.275, 0.065), v(0.1, 0.25, 0.061)],
      [0.008 * s, 0.008 * s, 0.008 * s, 0.008 * s],
      0xd33133,
      { seg: 6 },
    );
  }
  if (id === 'rex') {
    ell(head, 0, -0.005, 0.085, 0.065, 0.065, 0.03, 0xd5d97a);
    for (let row = 0; row < 5; row++) {
      const t = -0.5 + row * 0.24,
        radius = Math.sqrt(1 - t * t);
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + ((i + 0.5 * (row % 2)) * Math.PI) / 7;
        head.ell(
          v(Math.cos(a) * 0.145 * radius, 0.14 + t * 0.155, Math.sin(a) * 0.115 * radius),
          v(0.007, 0.006, 0.006),
          row % 2 ? 0x78c936 : 0x5fab26,
          { seg: 5, mot: 0 },
        );
      }
    }
    ell(head, 0, 0.11, 0.12, 0.16, 0.09, 0.14, skin);
    for (const side of [-1, 1]) ell(head, side * 0.07, 0.155, 0.24, 0.014, 0.01, 0.008, 0x235914);
    ell(head, 0, 0.075, 0.21, 0.12, 0.032, 0.055, INK);
    head.tube(
      [v(-0.125, 0.1, 0.2), v(-0.09, 0.06, 0.24), v(0, 0.047, 0.265), v(0.09, 0.06, 0.24), v(0.125, 0.1, 0.2)],
      [0.005 * s, 0.005 * s, 0.005 * s, 0.005 * s, 0.005 * s],
      0x214914,
      { seg: 6 },
    );
    for (let i = -3; i <= 3; i++)
      head.cone(v(i * 0.037, 0.083 + Math.abs(i) * 0.004, 0.26 - Math.abs(i) * 0.008), 0.012 * s, 0.028 * s, WHITE, {
        seg: 5,
        rot: [Math.PI, 0, 0],
      });
    ell(head, 0, 0.05, 0.21, 0.13, 0.025, 0.07, skin);
  }
  if (id === 'alien') {
    for (const x of [-1, 1])
      head.blade(v(x * 0.15, 0.19, 0), v(x * 0.29, 0.29, 0), 0.055 * s, 0.035 * s, skin, { seg: 9 });
    limb(head, [0, 0.3, 0], [0, 0.39, 0], 0.012, skin);
    ell(head, 0, 0.4, 0, 0.027, 0.027, 0.027, skin);
  }
  if (id === 'potato') {
    cyl(head, 0, 0.292, 0, 0.169, 0.031, INK);
    ell(head, 0, 0.321, 0, 0.129, 0.092, 0.115, INK);
    cyl(head, 0, 0.314, 0, 0.131, 0.019, 0x403337);
    ell(head, 0, 0.104, 0.143, 0.069, 0.059, 0.052, 0xec6217);
    for (const x of [-1, 1]) {
      ell(head, x * 0.235, 0.17, 0, 0.045, 0.07, 0.03, 0xf49caa);
      ell(head, x * 0.246, 0.17, 0.023, 0.025, 0.045, 0.012, 0xd7608b);
    }
    for (const side of [-1, 1]) ell(head, side * 0.066, 0.044, 0.15, 0.089, 0.039, 0.029, INK);
    for (const side of [-1, 1])
      head.tube(
        [
          v(side * 0.094, 0.051, 0.155),
          v(side * 0.138, 0.037, 0.14),
          v(side * 0.165, 0.051, 0.11),
          v(side * 0.168, 0.077, 0.105),
        ],
        [0.019 * s, 0.027 * s, 0.018 * s, 0.004 * s],
        INK,
        { seg: 7 },
      );
  }
  if (toy || id === 'bo_peep') {
    for (const x of [-1, 1]) ell(head, x * 0.15, 0.14, 0, 0.033, 0.045, 0.027, skin);
    ell(head, 0, 0.117, 0.118, 0.021, 0.022, 0.019, skin);
  }
  if (toy) {
    westernHat(head, s, id === 'jessie');
    westernHair(head, s, id === 'jessie');
    if (id === 'jessie') {
      for (const side of [-1, 1]) {
        head.ell(v(0.09 * side, 0.097, 0.089), v(0.035, 0.018, 0.007), 0xf39876, { rot: [0, 0.55 * side, 0], seg: 10 });
        for (let i = -1; i <= 1; i++)
          ell(
            head,
            (0.09 + 0.013 * i) * side,
            0.101 + (i === 0 ? 0.006 : 0),
            0.097 - i * 0.008,
            0.0045,
            0.004,
            0.003,
            0xb85431,
          );
      }
    }
  }
  if (id === 'buzz') {
    shell?.ell(v(0, 0.17, -0.024), v(0.221, 0.221, 0.225), 0x9bddff, { seg: 24, mot: 0, ao: 0 });
    // Only the collar has a rim. The curved white reflections sit on the visor.
    head.ring(v(0, 0.015, -0.025), 0.155 * s, 0.013 * s, 0x89bdce, {
      seg: 22,
      rot: [Math.PI * 0.5, 0, 0],
      scl: [1, 1.012, 0.64],
    });
    head.ring(v(0, 0.01, -0.04), 0.15 * s, 0.007 * s, 0xd9eaf6, { seg: 24, rot: [Math.PI / 2, 0, 0] });
    head.tube(
      [v(-0.191, 0.193, 0.091), v(-0.177, 0.245, 0.092), v(-0.151, 0.289, 0.092), v(-0.109, 0.336, 0.081)],
      [0.002 * s, 0.008 * s, 0.009 * s, 0.002 * s],
      WHITE,
      { seg: 5 },
    );
    head.ell(v(0, 0.16, -0.046), v(0.161, 0.165, 0.142), 0x682d8e, { seg: 16 });
    head.ell(v(0, 0.226, -0.029), v(0.162, 0.121, 0.135), 0x74399a, { seg: 17 });
    head.ell(v(0, 0.082, -0.063), v(0.139, 0.096, 0.112), 0x682d8e, { seg: 15 });
    for (const side of [-1, 1]) ell(head, side * 0.13, 0.12, 0, 0.04, 0.12, 0.085, 0x67338e);
    head.ell(v(0, 0.137, 0.046), v(0.135, 0.146, 0.089), skin, { seg: 21, mot: 0.012 });
    head.ell(v(0, 0.066, 0.067), v(0.126, 0.08, 0.065), skin, { seg: 16, mot: 0.012 });
    ell(head, 0, 0.134, 0.134, 0.023, 0.022, 0.016, skin);
    head.tube(
      [
        v(0.007, 0.026, 0.124),
        v(-0.006, 0.028, 0.126),
        v(-0.008, 0.038, 0.128),
        v(0.006, 0.04, 0.128),
        v(0.009, 0.036, 0.127),
      ],
      [0.002 * s, 0.002 * s, 0.002 * s, 0.002 * s, 0.002 * s],
      0xbd7855,
      { seg: 4 },
    );
  }
  if (id === 'bo_peep') {
    ell(head, 0, 0.23, -0.04, 0.15, 0.12, 0.09, 0xe7bc45);
    for (const side of [-1, 1])
      head.blade(v(0, 0.27, 0.095), v(side * 0.11, 0.19, 0.08), 0.055 * s, 0.018 * s, 0xe7bc45, { seg: 8 });
    ell(head, 0, 0.32, -0.03, 0.075, 0.065, 0.065, 0xe7bc45);
    ell(head, 0.12, 0.3, -0.02, 0.035, 0.035, 0.035, 0xd970a0);
    head.blade(v(0.13, 0.3, -0.02), v(0.2, 0.35, -0.035), 0.042 * s, 0.018 * s, 0xf28db6, { seg: 8 });
    head.blade(v(0.13, 0.3, -0.02), v(0.2, 0.25, -0.035), 0.042 * s, 0.018 * s, 0xf28db6, { seg: 8 });
  }
  const eyeCount = id === 'alien' ? 3 : 2;
  for (let i = 0; i < eyeCount; i++) {
    const x = (i - (eyeCount - 1) / 2) * (id === 'alien' ? 0.09 : 0.1);
    const darkEye = id === 'woody';
    if (id === 'potato') {
      ell(eyes, x, 0, 0, 0.054, 0.059, 0.017, INK);
      ell(eyes, x, 0, 0.012, 0.047, 0.051, 0.013, WHITE);
      ell(eyes, x, 0, 0.022, 0.022, 0.03, 0.007, INK);
      ell(eyes, x - 0.007, 0.012, 0.029, 0.006, 0.008, 0.003, WHITE);
    } else if (id === 'forky') {
      const z = i === 0 ? 1.15 : 0.85;
      ell(eyes, x, 0, 0, 0.038 * z, 0.047 * z, 0.014, INK);
      ell(eyes, x, 0, 0.012, 0.031 * z, 0.039 * z, 0.008, WHITE);
      ell(eyes, x, -0.002, 0.02, 0.016 * z, 0.022 * z, 0.006, INK);
      ell(eyes, x - 0.005, 0.01, 0.026, 0.005, 0.006, 0.003, WHITE);
    } else if (darkEye) {
      ell(eyes, x, 0, 0, 0.0175, 0.038, 0.011, INK);
      ell(eyes, x - 0.005, 0.014, 0.011, 0.004, 0.007, 0.003, WHITE);
    } else {
      ell(eyes, x, 0, 0, 0.034, 0.044, 0.012, WHITE);
      const iris = id === 'jessie' ? 0x489a44 : id === 'bo_peep' ? 0x4692a2 : id === 'buzz' ? 0x4971a8 : INK;
      ell(eyes, x, -0.002, 0.013, 0.021, 0.029, 0.008, iris);
      ell(eyes, x, -0.002, 0.02, 0.011, 0.021, 0.005, INK);
      ell(eyes, x - 0.006, 0.011, 0.026, 0.006, 0.008, 0.003, WHITE);
    }
    // Closed lids use the same surface position as the eyes.
    ell(lids, x, 0, 0, 0.034, 0.044, 0.011, skin);
    limb(lids, [x - 0.026, 0, 0.012], [x + 0.026, 0, 0.012], 0.003, INK);
    if (toy || id === 'buzz' || id === 'bo_peep') {
      const browCol = id === 'jessie' ? 0xa62f1c : id === 'bo_peep' ? 0xb68225 : id === 'buzz' ? 0x67338e : 0x583622;
      brows.tube(
        [v(x - 0.025, 0.008, 0), v(x, 0.018, 0.008), v(x + 0.025, 0.009, 0)],
        [0.004 * s, 0.006 * s, 0.004 * s],
        browCol,
        { seg: 5, mot: 0 },
      );
      if (id === 'jessie' || id === 'bo_peep') {
        for (const d of [-1, 1]) limb(eyes, [x + d * 0.024, 0.025, 0.012], [x + d * 0.033, 0.04, 0.012], 0.0025, INK);
      }
    }
  }
  if (id === 'alien') {
    ell(mouth, 0, 0, 0, 0.05, 0.035, 0.012, 0x39201e);
    ell(mouth, 0, -0.012, 0.012, 0.03, 0.012, 0.006, 0xf294a0);
    ell(mouth, 0, 0.014, 0.013, 0.035, 0.007, 0.005, WHITE);
  } else if (id === 'forky') {
    ell(mouth, 0, 0, 0, 0.065, 0.028, 0.012, 0x277dbc);
    ell(mouth, 0, 0.008, 0.012, 0.043, 0.009, 0.005, WHITE);
  } else if (id === 'jessie') {
    // Raise both corners with the same curve on the lips, teeth and tongue.
    ell(mouth, 0, -0.006, 0.012, 0.049, 0.033, 0.014, 0x66111c);
    ell(mouth, 0, -0.025, 0.028, 0.024, 0.01, 0.005, 0xe47075);
    ell(mouth, 0, 0.009, 0.03, 0.042, 0.009, 0.006, WHITE);
    for (let i = 0; i < mouth.pos.length; i += 3) {
      const u = mouth.pos[i] / s;
      mouth.pos[i + 1] += s * u * u * 6.92;
      mouth.pos[i + 2] -= s * u * u * 7.21;
    }
  } else if (id === 'potato') {
    ell(mouth, 0, 0, 0, 0.091, 0.063, 0.015, 0x491918);
    ell(mouth, 0, -0.012, 0.014, 0.072, 0.052, 0.008, 0xed3139);
    ell(mouth, 0, 0.014, 0.015, 0.045, 0.007, 0.005, WHITE);
  } else
    mouth.tube(
      [v(-0.045, 0.012, 0), v(-0.025, -0.008, 0.006), v(0, -0.013, 0.009), v(0.025, -0.008, 0.006), v(0.045, 0.012, 0)],
      [0.006 * s, 0.006 * s, 0.006 * s, 0.006 * s, 0.006 * s],
      0x6e211b,
      { seg: 5, mot: 0 },
    );
  // Bend the elbow around the crook. Work in the forearm frame so it stays upright
  // in the carrying pose and still follows the hand through an explicit gesture.
  const carry: [number, number, number] = [0.15, -0.57, 0.89];
  const arm = (upper: boolean, staff = false, side = 1): Part => {
    const b = new MeshBuilder();
    const len = id === 'rex' ? (upper ? 0.08 : 0.07) : id === 'potato' ? (upper ? 0.1 : 0.09) : upper ? 0.14 : 0.13;
    const colour = id === 'forky' ? 0xd82e2c : id === 'potato' ? WHITE : upper || toy || id === 'buzz' ? top : skin;
    if (id === 'forky') {
      b.tube(
        [v(0, 0, 0), v(side * 0.015, -len * 0.32, 0.006), v(side * 0.006, -len * 0.7, 0), v(0, -len, 0)],
        [0.011 * s, 0.011 * s, 0.011 * s, 0.011 * s],
        colour,
        { seg: 6 },
      );
    } else
      limb(b, [0, 0, 0], [0, -(id === 'buzz' && !upper ? len - 0.03 : len), 0], id === 'buzz' ? 0.055 : 0.04, colour);
    if (!upper && toy) ell(b, 0, -0.09, 0, 0.047, 0.029, 0.045, id === 'woody' ? 0xe6a922 : 0xf4be27);
    if (id === 'jessie' && !upper) {
      b.cyl(v(0, -0.078, 0), 0.048 * s, 0.052 * s, 0.06 * s, 0xffc720, { seg: 11 });
      for (const y of [-0.055, -0.094]) b.cyl(v(0, y, 0), 0.052 * s, 0.053 * s, 0.007 * s, 0xad351e, { seg: 11 });
    }
    if (id === 'woody') {
      for (const y of [-0.025, -0.065, -0.105])
        b.ring(v(0, y, 0), 0.041 * s, 0.002 * s, 0xc88b1b, { seg: 10, rot: [Math.PI / 2, 0, 0] });
      for (const x of [-0.022, 0.022]) limb(b, [x, 0, 0.034], [x, -0.13, 0.034], 0.002, 0xc88b1b);
    }
    if (!upper && id === 'buzz') ell(b, 0, -0.065, 0, 0.05, 0.028, 0.056, 0x82bf2d);
    if (id === 'buzz') {
      if (upper) {
        cyl(b, 0, -0.111, 0, 0.056, 0.021, 0x453451);
        ell(b, 0, -0.038, 0, 0.065, 0.078, 0.065, WHITE);
      } else {
        cyl(b, 0, -0.046, 0, 0.062, 0.035, 0x82bf2d);
        ell(b, 0, -0.092, 0, 0.064, 0.049, 0.067, WHITE);
        ell(b, side * 0.046, -0.129, 0.027, 0.023, 0.031, 0.027, 0x6d3591);
      }
    }
    if (!upper && id === 'bo_peep') ell(b, 0, -0.055, 0, 0.044, 0.022, 0.041, 0xe891b7);
    if (upper && id === 'buzz') ell(b, 0, -0.005, 0, 0.069, 0.066, 0.073, 0x87c52b);
    if (!upper) {
      const hand = id === 'buzz' ? 0x6d3591 : id === 'potato' ? WHITE : id === 'forky' ? 0xd82e2c : skin;
      if (id === 'forky') {
        for (const x of [-1, 0, 1]) limb(b, [0, -len, 0], [x * 0.035, -len - 0.035, 0.01], 0.009, hand);
      } else
        ell(
          b,
          0,
          -len,
          0,
          id === 'buzz' ? 0.058 : 0.045,
          id === 'buzz' ? 0.055 : 0.046,
          id === 'buzz' ? 0.052 : 0.039,
          hand,
        );
      if (id === 'rex') {
        for (const x of [-0.024, 0, 0.024]) ell(b, x, -len - 0.032, 0.02, 0.01, 0.016, 0.012, 0xe6e7af);
      }
      if (id !== 'forky' && id !== 'rex') {
        ell(b, 0.032, -len + 0.006, 0.018, 0.02, 0.026, 0.02, hand);
        for (const x of [-0.023, -0.008, 0.008, 0.023]) ell(b, x, -len - 0.028, 0.018, 0.009, 0.017, 0.014, hand);
      }
    }
    if (!upper && staff && id === 'bo_peep') {
      const inverse = new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(-carry[0], carry[1], 0))
        .multiply(new THREE.Matrix4().makeRotationX(-carry[2]))
        .invert();
      function staffPoint(x: number, y: number): V3 {
        const p = new THREE.Vector3(-x, y, 0).applyMatrix4(inverse);
        return v(-0.027 + p.x, -len + p.y, 0.023 + p.z);
      }
      const crook = [
        [0, -0.362],
        [0, 0.204],
        [0.007, 0.225],
        [0.027, 0.243],
        [0.057, 0.246],
        [0.077, 0.235],
        [0.088, 0.216],
        [0.087, 0.199],
        [0.077, 0.192],
      ];
      b.tube(
        crook.map(([x, y]) => staffPoint(x!, y!)),
        crook.map(() => 0.012 * s),
        0x168fa9,
        { seg: 9 },
      );
      b.ell(staffPoint(0, -0.362), v(0.014, 0.014, 0.014), 0x137f9d);
      b.ell(staffPoint(0.077, 0.192), v(0.014, 0.015, 0.014), 0x36b8c7);
    }
    return part(b, upper ? 'upperarm' : 'forearm');
  };
  const leg = (upper: boolean): Part => {
    const b = new MeshBuilder();
    const length = id === 'forky' ? 0.02 : id === 'potato' ? 0.05 : id === 'alien' ? 0.1 : 0.14;
    if (id === 'rex') {
      ell(b, 0, -length * 0.4, 0, upper ? 0.095 : 0.067, length * 0.6, 0.08, skin);
      b.limb(v(0, 0, 0), v(0, -length, 0), 0.065 * s, 0.038 * s, skin, { seg: 9, mot: 0.02 });
    } else if (id === 'woody' && !upper) {
      b.limb(v(0, 0, 0), v(0, -length, 0), 0.05 * s, 0.047 * s, 0x305998, { seg: 10 });
      b.cyl(v(0, -0.081, 0), 0.063 * s, 0.055 * s, 0.124 * s, 0x844420, { seg: 12 });
      b.cyl(v(0, -0.026, 0), 0.066 * s, 0.066 * s, 0.018 * s, 0xb4622e, { seg: 12 });
      for (const side of [-1, 1])
        b.tube(
          [v(0.047 * side, -0.028, 0.043), v(0.024 * side, -0.061, 0.055), v(0, -0.035, 0.062)],
          [0.004 * s, 0.004 * s, 0.004 * s],
          0xe99f4c,
          { seg: 4 },
        );
    } else if (id === 'jessie' && !upper) {
      b.limb(v(0, 0, 0), v(0, -length, 0), 0.052 * s, 0.064 * s, WHITE, { seg: 10, caps: false, mot: 0.01 });
      ell(b, 0, 0, 0, 0.052, 0.052, 0.052, WHITE);
    } else limb(b, [0, 0, 0], [0, -length, 0], id === 'forky' ? 0.024 : 0.052, id === 'jessie' ? WHITE : pants);
    if (id === 'bo_peep') {
      ell(b, 0, -length * 0.5, 0, 0.065, length * 0.52, 0.06, pants);
      if (!upper) ell(b, 0, -length * 0.88, 0, 0.055, 0.018, 0.053, WHITE);
    }
    if (id === 'jessie') {
      if (upper) box(b, 0, -0.04, 0.051, 0.018, 0.102, 0.012, 0x315b99);
      for (const x of [-0.027, 0.028])
        ell(b, x, -length * (x < 0 ? 0.3 : 0.7), upper ? -0.055 : -0.063, 0.022, 0.027, 0.009, INK);
      ell(b, -0.023, -length * 0.3, upper ? 0.049 : 0.055, 0.027, 0.03, 0.005, INK);
      ell(b, -0.01, -length * 0.42, upper ? 0.052 : 0.061, 0.015, 0.018, 0.005, INK);
      ell(b, 0.025, -length * 0.72, upper ? 0.049 : 0.064, 0.028, 0.031, 0.005, INK);
      ell(b, 0.01, -length * 0.63, upper ? 0.052 : 0.065, 0.014, 0.018, 0.005, INK);
    }
    if (id === 'buzz') {
      if (upper) {
        b.limb(v(0, -0.01, 0), v(0, -length + 0.016, 0), 0.067 * s, 0.061 * s, WHITE, { seg: 14 });
        cyl(b, 0, -length + 0.013, 0, 0.066, 0.022, 0x463844);
      } else {
        b.limb(v(0, 0, 0), v(0, -length + 0.032, 0), 0.062 * s, 0.069 * s, WHITE, { seg: 14 });
        ell(b, 0, 0, 0.053, 0.064, 0.037, 0.024, 0x8fcc31);
        cyl(b, 0, -length + 0.028, 0, 0.07, 0.027, 0x83c52a);
      }
    }
    return part(b, upper ? 'thigh' : 'shin');
  };
  const foot = (): Part => {
    const b = new MeshBuilder();
    if (id === 'forky') box(b, 0, -0.017, 0.035, 0.16, 0.035, 0.055, shoe);
    else if (toy) {
      ell(b, 0, 0.009, -0.009, 0.057, 0.045, 0.056, shoe);
      ell(b, 0, -0.006, 0.037, 0.063, 0.034, 0.099, shoe);
      box(b, 0, -0.032, 0.033, 0.121, 0.016, 0.188, 0x4d2515);
      ell(b, 0, 0.031, -0.008, 0.058, 0.012, 0.051, 0xa75a29);
    } else if (id === 'buzz') {
      ell(b, 0, 0.016, 0, 0.062, 0.056, 0.063, WHITE);
      ell(b, 0, 0.006, 0.04, 0.079, 0.045, 0.099, shoe);
      ell(b, 0, 0.048, 0.031, 0.069, 0.017, 0.064, WHITE);
      box(b, 0, -0.034, 0.04, 0.149, 0.012, 0.186, 0x392044);
    } else if (id === 'potato') {
      ell(b, 0, 0.004, 0.041, 0.095, 0.043, 0.117, 0x1462cd);
      ell(b, 0, -0.027, 0.045, 0.096, 0.013, 0.12, 0x142d68);
    } else {
      ell(b, 0, -0.008, 0.035, id === 'rex' ? 0.1 : 0.065, 0.032, 0.09, shoe);
      if (id === 'rex') for (const x of [-0.06, 0, 0.06]) ell(b, x, -0.018, 0.11, 0.026, 0.02, 0.035, 0x315c17);
      if (id === 'bo_peep') {
        ell(b, 0, 0.025, 0, 0.048, 0.05, 0.05, skin);
        box(b, 0, -0.015, 0.05, 0.1, 0.025, 0.12, 0x513b35);
      }
    }
    return part(b, 'foot');
  };
  const chains: ChainDef[] = [];
  if (id === 'jessie') {
    const segs: ChainDef['segs'] = [];
    for (let i = 0; i < 6; i++) {
      const braid = new MeshBuilder();
      // A continuous yarn core closes the joins even when the braid swings.
      braid.limb(v(0, 0.008, 0), v(0, -0.067, 0), 0.022 * s, 0.023 * s, 0xb32510, { seg: 7 });
      for (const side of [-1, 1]) {
        braid.ell(
          v(side * 0.012, -0.027 + (i % 2 ? 1 : -1) * side * 0.009, 0),
          v(0.026, 0.048, 0.031),
          side === 1 ? 0xd03c1a : 0xab2514,
          { seg: 8, rot: [0, 0, -side * 0.466] },
        );
      }
      if (i === 5) {
        ell(braid, 0, -0.057, 0, 0.037, 0.014, 0.034, 0xf4c832);
        for (const side of [-1, 1])
          braid.blade(v(0, -0.064, 0.022), v(0.043 * side, -0.045, 0.044), 0.019 * s, 0.014 * s, 0xffce31, { seg: 7 });
        braid.blade(v(0, -0.062, 0), v(0.017, -0.107, 0), 0.028 * s, 0.018 * s, 0xc53614, { seg: 8 });
      }
      segs.push({ part: part(braid, `braid${i}`), len: 0.061 * s });
    }
    chains.push({
      name: 'braid',
      parent: 'head',
      at: [0.139 * s, 0.157 * s, 0.041 * s],
      segs,
      base: [0, -0.06],
      stream: 0.015,
      sway: 0.018,
      wind: 0.015,
      freq: 1.5,
      phase: 0.4,
      axis: 2,
      side: 1,
    });
  }
  if (id === 'rex') {
    const tail = new MeshBuilder();
    tail.tube([v(0, 0, 0), v(0, -0.025, -0.2), v(0, 0.05, -0.4)], [0.1 * s, 0.06 * s, 0.008 * s], skin, {
      seg: 9,
      mot: 0.02,
    });
    tail.tube([v(0, -0.086, 0), v(0, -0.08, -0.2), v(0, 0.043, -0.39)], [0.025 * s, 0.018 * s, 0.004 * s], 0xd5d97a, {
      seg: 8,
      mot: 0.02,
    });
    chains.push({
      name: 'tail',
      parent: 'hips',
      at: [0, 0, -0.07 * s],
      segs: [{ part: part(tail, 'tail'), len: 0.3 * s }],
      base: [0, 0],
      stream: 0.2,
      sway: 0.1,
      wind: 0.05,
      freq: 1,
      phase: 0,
      axis: 1,
      side: 1,
    });
  }
  const mouthPart = part(mouth, 'mouth');
  if (id === 'jessie') mouthPart.matte?.scale(1, 1.72, 0.523);
  if (id === 'potato' || id === 'alien') mouthPart.matte?.scale(1, 1.7, 1);
  return {
    dims: D,
    hips: part(hip, 'hips'),
    torso: part(torso, 'torso'),
    head: { ...part(head, 'head'), glass: shell?.build('toy.buzz.visor') },
    eyes: part(eyes, 'eyes'),
    lids: part(lids, 'lids'),
    mouth: mouthPart,
    brows: brows.pos.length ? part(brows, 'brows') : null,
    uArmL: arm(true, false, 1),
    uArmR: arm(true, false, -1),
    fArmL: arm(false, false, 1),
    fArmR: arm(false, true, -1),
    thighL: leg(true),
    thighR: leg(true),
    shinL: leg(false),
    shinR: leg(false),
    footL: foot(),
    footR: foot(),
    chains,
    eyeAt: v(
      0,
      id === 'rex' ? 0.24 : id === 'potato' ? 0.185 : hy + 0.025,
      id === 'potato'
        ? 0.11
        : id === 'forky'
          ? 0.06
          : id === 'rex'
            ? 0.11
            : id === 'buzz'
              ? 0.133
              : toy || id === 'bo_peep'
                ? 0.11
                : 0.12,
    ),
    mouthAt: v(
      0,
      id === 'potato' ? -0.015 : id === 'jessie' ? 0.067 : hy - 0.07,
      id === 'potato' ? 0.138 : id === 'forky' ? 0.065 : id === 'buzz' ? 0.125 : id === 'jessie' ? 0.107 : 0.106,
    ),
    browAt: v(0, hy + (toy ? 0.071 : 0.083), id === 'buzz' ? 0.119 : 0.099),
    gait: 1.8,
    stride: 1,
    energy: 1,
    headScale: toy || id === 'bo_peep' ? 1.18 : id === 'buzz' ? 1.08 : 1,
    holdR: id === 'bo_peep' ? carry : undefined,
    armFwd: id === 'rex' ? 0.35 : 0,
    hunch: 0,
    seed: 0.3,
    hq: true,
    armOut: id === 'forky' ? 0.65 : id === 'rex' ? 0.55 : 0.15,
    tools: true,
  };
}

export function toyQuad(id: string): ReturnType<typeof buildQuad> | null {
  const sp: QuadSpecies | null =
    id === 'hamm' ? 'coinpig' : id === 'slinky' ? 'springdog' : id === 'bullseye' ? 'horse' : null;
  if (!sp) return null;
  const preset = quadPreset(sp, 0.37);
  const q =
    id === 'slinky'
      ? { ...preset, legH: 0.2, r: 0.18, coat: 0xc5782d, coat2: 0xf0ba73 }
      : id === 'bullseye'
        ? { ...preset, coat: 0xa75526, coat2: 0x54291b }
        : { ...preset, legH: 0.14 };
  const height = heightFor(id, 'quad');
  const k = (height * 0.62) / (q.legH + q.r * 1.8 + q.neck * 0.5);
  const look = {
    ...q,
    len: q.len * k,
    r: q.r * k,
    legH: q.legH * k,
    neck: q.neck * k,
    ...(id === 'hamm' ? { coat: 0xe9ad9f, coat2: 0xf0b9ae } : {}),
  };
  const result = buildQuad(look);
  if (id === 'hamm' || id === 'slinky') {
    const { r, len, neck } = look;
    const body = new MeshBuilder();
    if (id === 'hamm') {
      body.ell([0, 0, 0], [r * 0.98, r, len * 0.54], 0xe9ad9f, { seg: 16, mot: 0.015 });
      body.box([0, r * 0.98, 0], [r * 0.35, r * 0.025, r * 0.06], r * 0.01, 0x6e4942, { mot: 0 });
    } else {
      body.ell([0, 0, len * 0.3], [r, r, len * 0.22], 0xc5782d, { seg: 12, mot: 0.02 });
      body.ell([0, 0, -len * 0.3], [r * 0.92, r * 0.92, len * 0.21], 0xc5782d, { seg: 12, mot: 0.02 });
      const coil: V3[] = [];
      const radii: number[] = [];
      for (let i = 0; i <= 72; i++) {
        const angle = (i * Math.PI * 2) / 8;
        coil.push([Math.cos(angle) * r * 0.83, Math.sin(angle) * r * 0.83, -len * 0.29 + (i / 72) * len * 0.58]);
        radii.push(r * 0.055);
      }
      body.sweep(coil, radii, 0xb3b5b7, 6);
    }
    result.body.matte?.dispose();
    result.body = { matte: body.build(`toy.${id}.body`) };
    const nk = new MeshBuilder();
    nk.limb([0, 0, 0], [0, neck * 0.45, neck * 0.8], r * 0.5, r * 0.46, look.coat, { seg: 10, mot: 0.02 });
    if (id === 'slinky')
      nk.ring([0, neck * 0.2, neck * 0.4], r * 0.48, r * 0.08, 0x52a243, { rot: [Math.PI / 2 - 0.4, 0, 0], seg: 14 });
    result.neck.matte?.dispose();
    result.neck = { matte: nk.build(`toy.${id}.neck`) };
    if (id === 'hamm') {
      const hr = r * 0.62;
      const face = new MeshBuilder();
      face.ell([0, 0, 0], [hr * 1.32, hr * 1.27, hr * 1.1], 0xe9ad9f, { seg: 16, mot: 0.01 });
      face.ell([0, -hr * 0.25, hr * 0.93], [hr * 0.78, hr * 0.72, hr * 0.32], 0xf2b6a8, { seg: 14, mot: 0.01 });
      for (const side of [-1, 1])
        face.ell([side * hr * 0.27, -hr * 0.27, hr * 1.24], [hr * 0.12, hr * 0.2, hr * 0.055], 0xb9716c, {
          seg: 8,
          mot: 0,
        });
      for (const side of [-1, 1])
        face.blade(
          [side * hr * 0.5, hr * 0.85, hr * 0.6],
          [side * hr * 0.8, hr * 0.9, hr * 0.45],
          hr * 0.055,
          hr * 0.035,
          0x643c38,
          { seg: 6 },
        );
      face.ell([0, -hr * 0.87, hr * 1.1], [hr * 0.48, hr * 0.14, hr * 0.07], 0x863e3d, { seg: 9, mot: 0 });
      face.ell([0, -hr * 0.84, hr * 1.16], [hr * 0.31, hr * 0.035, hr * 0.025], WHITE, { seg: 8, mot: 0 });
      result.head.matte?.dispose();
      result.head = { matte: face.build('toy.hamm.head') };
      const eye = new MeshBuilder(),
        lid = new MeshBuilder();
      for (const side of [-1, 1]) {
        eye.ell([side * hr * 0.68, hr * 0.64, hr * 0.73], [hr * 0.13, hr * 0.16, hr * 0.07], INK, { seg: 9, mot: 0 });
        eye.ell([side * hr * 0.66, hr * 0.69, hr * 0.79], [hr * 0.035, hr * 0.04, hr * 0.015], WHITE, {
          seg: 6,
          mot: 0,
        });
        lid.ell([side * hr * 0.68, hr * 0.64, hr * 0.73], [hr * 0.14, hr * 0.16, hr * 0.07], look.coat, {
          seg: 8,
          mot: 0,
        });
      }
      result.eyes.matte?.dispose();
      result.eyes = { matte: eye.build('toy.hamm.eyes') };
      result.lids.matte?.dispose();
      result.lids = { matte: lid.build('toy.hamm.lids') };
      result.earAt = [hr * 0.83, hr * 0.94, -hr * 0.02];
      for (const side of [-1, 1]) {
        const ear = new MeshBuilder();
        ear.cone([0, hr * 0.24, 0], hr * 0.35, hr * 0.65, look.coat, {
          seg: 8,
          scl: [1, 1, 0.55],
          rot: [0, 0, -side * 0.25],
        });
        ear.cone([0, hr * 0.23, hr * 0.08], hr * 0.2, hr * 0.43, 0xd78787, {
          seg: 7,
          scl: [1, 1, 0.4],
          rot: [0, 0, -side * 0.25],
        });
        const replacement = { matte: ear.build(`toy.hamm.ear.${side}`) };
        if (side === 1) {
          result.earL.matte?.dispose();
          result.earL = replacement;
        } else {
          result.earR.matte?.dispose();
          result.earR = replacement;
        }
      }
      const up = new MeshBuilder(),
        lo = new MeshBuilder(),
        width = r * 0.23;
      up.limb([0, width * 1.6, 0], [0, -result.u, 0], width * 1.25, width, look.coat, { seg: 10, mot: 0.02 });
      lo.limb([0, 0, 0], [0, -result.l + width * 0.8, 0], width, width * 0.75, look.coat, { seg: 10, mot: 0.02 });
      lo.ell([0, -result.l + width * 0.28, width * 0.2], [width * 0.75, width * 0.3, width * 0.9], 0x392422, {
        seg: 8,
        mot: 0,
      });
      const old = new Set([result.upF.matte, result.upB.matte, result.loF.matte, result.loB.matte]);
      for (const geo of old) geo?.dispose();
      const upper = { matte: up.build('toy.hamm.leg.upper') },
        lower = { matte: lo.build('toy.hamm.leg.lower') };
      result.upF = result.upFR = result.upB = result.upBR = upper;
      result.loF = result.loFR = result.loB = result.loBR = lower;
      result.bodyY += 0.015;
    }
    if (id === 'slinky') {
      const face = new MeshBuilder();
      face.ell([0, 0, 0], [r * 0.7, r * 0.68, r * 0.65], 0xc5782d, { seg: 12, mot: 0.02 });
      face.ell([0, -r * 0.2, r * 0.52], [r * 0.55, r * 0.33, r * 0.48], 0xf2bd76, { seg: 12, mot: 0.02 });
      face.ell([0, -r * 0.05, r * 0.93], [r * 0.2, r * 0.14, r * 0.15], 0x291a17, { seg: 9, mot: 0 });
      face.ell([0, -r * 0.34, r * 0.86], [r * 0.3, r * 0.09, r * 0.08], 0x52281d, { seg: 9, mot: 0 });
      face.ell([0, -r * 0.38, r * 0.92], [r * 0.18, r * 0.045, r * 0.03], 0xed7980, { seg: 8, mot: 0 });
      face.ell([0, r * 0.54, -r * 0.03], [r * 0.36, r * 0.2, r * 0.4], 0x75412a, { seg: 9, mot: 0.02 });
      face.ell([0, -r * 0.59, r * 0.22], [r * 0.55, r * 0.12, r * 0.34], 0x4b9d3e, { seg: 10, mot: 0.01 });
      face.ell([0, -r * 0.68, r * 0.43], [r * 0.1, r * 0.12, r * 0.035], 0xe7ba33, { seg: 7, mot: 0 });
      result.head.matte?.dispose();
      const faceGeo = face.build('toy.slinky.head');
      faceGeo.scale(1.18, 1.18, 1.18);
      result.head = { matte: faceGeo };
      const eye = new MeshBuilder(),
        closed = new MeshBuilder();
      for (const side of [-1, 1]) {
        eye.ell([side * r * 0.3, r * 0.18, r * 0.53], [r * 0.2, r * 0.24, r * 0.11], WHITE, { seg: 9, mot: 0 });
        eye.ell([side * r * 0.3, r * 0.18, r * 0.64], [r * 0.1, r * 0.14, r * 0.06], INK, { seg: 8, mot: 0 });
        closed.ell([side * r * 0.3, r * 0.18, r * 0.53], [r * 0.2, r * 0.24, r * 0.11], 0xc5782d, { seg: 9, mot: 0 });
      }
      result.eyes.matte?.dispose();
      const eyeGeo = eye.build('toy.slinky.eyes');
      eyeGeo.scale(1.18, 1.18, 1.18);
      result.eyes = { matte: eyeGeo };
      result.lids.matte?.dispose();
      const lidGeo = closed.build('toy.slinky.lids');
      lidGeo.scale(1.18, 1.18, 1.18);
      result.lids = { matte: lidGeo };
      const tail = new MeshBuilder();
      const spring: V3[] = [];
      const widths: number[] = [];
      for (let i = 0; i <= 27; i++) {
        const a = (i * Math.PI * 2) / 9;
        spring.push([Math.cos(a) * r * 0.09, (i / 27) * r * 0.6, Math.sin(a) * r * 0.09]);
        widths.push(r * 0.025);
      }
      tail.sweep(spring, widths, 0xb3b5b7, 6);
      tail.ell([0, r * 0.65, 0], [r * 0.15, r * 0.15, r * 0.15], 0x74402a, { seg: 8, mot: 0 });
      for (const p of result.tail) p.matte?.dispose();
      result.tail = [{ matte: tail.build('toy.slinky.tail') }];
      result.tailLen = r * 0.65;
      result.earAt = [r * 0.65, r * 0.55, 0];
      for (const side of [-1, 1]) {
        const ear = new MeshBuilder();
        ear.blade([0, 0, 0], [side * r * 0.28, -r * 1.5, 0], r * 0.4, r * 0.16, 0x75412a, { seg: 9 });
        const replacement = { matte: ear.build(`toy.slinky.ear.${side}`) };
        if (side === 1) {
          result.earL.matte?.dispose();
          result.earL = replacement;
        } else {
          result.earR.matte?.dispose();
          result.earR = replacement;
        }
      }
    }
  }
  if (id === 'bullseye') {
    const { r, len, neck } = look;
    const hr = r * 0.62 * 1.5;
    const body = new MeshBuilder();
    body.ell([0, 0, 0], [r * 0.96, r, len * 0.52], look.coat, { seg: 14, mot: 0.025 });
    body.ell([0, r * 0.02, len * 0.27], [r, r, len * 0.25], look.coat, { seg: 12, mot: 0.025 });
    body.ell([0, 0, -len * 0.27], [r * 0.95, r * 0.95, len * 0.25], look.coat, { seg: 12, mot: 0.025 });
    body.ell([0, r * 0.94, 0], [r * 0.75, r * 0.18, len * 0.22], 0x68351c, { seg: 12, mot: 0.02 });
    body.ell([0, r * 1.08, -len * 0.04], [r * 0.48, r * 0.12, len * 0.15], 0x9e5c27, { seg: 10, mot: 0.02 });
    body.cyl([0, r * 1.25, len * 0.08], r * 0.065, r * 0.09, r * 0.25, 0x6e371b, { seg: 8 });
    for (const side of [-1, 1]) {
      body.ell([side * r * 0.79, r * 0.5, -len * 0.05], [r * 0.08, r * 0.31, len * 0.17], 0x9e5c27, {
        seg: 10,
        mot: 0.02,
      });
      body.limb(
        [side * r * 0.62, r * 0.9, -len * 0.08],
        [side * r * 0.92, -r * 0.35, -len * 0.08],
        r * 0.055,
        r * 0.045,
        0x73401d,
        { seg: 7 },
      );
      body.ring([side * r * 0.92, -r * 0.42, -len * 0.08], r * 0.14, r * 0.035, 0xe4ae33, {
        rot: [0, Math.PI / 2, 0],
        seg: 10,
      });
    }
    result.body.matte?.dispose();
    result.body = { matte: body.build('toy.bullseye.body') };
    const h = new MeshBuilder();
    h.ell([0, hr * 0.12, 0], [hr * 0.9, hr * 1.1, hr * 0.95], look.coat, { seg: 12, mot: 0.02 });
    h.ell([0, -hr * 0.32, hr * 0.75], [hr * 0.76, hr * 0.55, hr * 0.9], 0xe69d6c, { seg: 12, mot: 0.02 });
    h.ell([0, -hr * 0.5, hr * 1.45], [hr * 0.57, hr * 0.2, hr * 0.15], 0x54291b, { seg: 10, mot: 0 });
    h.ell([0, -hr * 0.45, hr * 1.56], [hr * 0.4, hr * 0.075, hr * 0.035], WHITE, { seg: 8, mot: 0 });
    for (const side of [-1, 1])
      h.ell([side * hr * 0.42, -hr * 0.15, hr * 1.53], [hr * 0.1, hr * 0.13, hr * 0.05], 0x642f22, { seg: 7, mot: 0 });
    for (let i = -1; i <= 1; i++)
      h.blade(
        [i * hr * 0.18, hr * 0.85, -hr * 0.08],
        [i * hr * 0.23, hr * 1.55, hr * 0.05],
        hr * 0.2,
        hr * 0.12,
        0x552819,
        { seg: 7 },
      );
    h.ring([0, -hr * 0.25, hr * 1.27], hr * 0.65, hr * 0.035, 0x6a391f, { seg: 16, scl: [1, 0.65, 1] });
    for (const side of [-1, 1])
      h.tube(
        [
          [side * hr * 0.62, -hr * 0.2, hr * 1.2],
          [side * hr * 0.7, hr * 0.12, hr * 0.55],
          [side * hr * 0.65, hr * 0.35, 0],
        ],
        [hr * 0.035, hr * 0.035, hr * 0.035],
        0x6a391f,
        { seg: 6 },
      );
    result.head.matte?.dispose();
    result.head = { matte: h.build('toy.bullseye.head') };
    const e = new MeshBuilder(),
      lid = new MeshBuilder();
    for (const side of [-1, 1]) {
      e.ell([side * hr * 0.48, hr * 0.35, hr * 0.75], [hr * 0.3, hr * 0.34, hr * 0.13], WHITE, { seg: 10, mot: 0 });
      e.ell([side * hr * 0.48, hr * 0.34, hr * 0.87], [hr * 0.14, hr * 0.19, hr * 0.07], INK, { seg: 8, mot: 0 });
      e.ell([side * hr * 0.45, hr * 0.42, hr * 0.94], [hr * 0.045, hr * 0.06, hr * 0.025], WHITE, { seg: 6, mot: 0 });
      lid.ell([side * hr * 0.48, hr * 0.35, hr * 0.75], [hr * 0.3, hr * 0.34, hr * 0.13], look.coat, {
        seg: 9,
        mot: 0,
      });
    }
    result.eyes.matte?.dispose();
    result.eyes = { matte: e.build('toy.bullseye.eyes') };
    result.lids.matte?.dispose();
    result.lids = { matte: lid.build('toy.bullseye.lids') };
    result.earAt = [hr * 0.67, hr * 0.96, -hr * 0.06];
    for (const side of [-1, 1]) {
      const ear = new MeshBuilder();
      ear.blade([0, 0, 0], [side * hr * 0.24, hr * 0.95, 0], hr * 0.26, hr * 0.12, look.coat, { seg: 8 });
      ear.blade([0, hr * 0.12, hr * 0.1], [side * hr * 0.2, hr * 0.8, hr * 0.1], hr * 0.13, hr * 0.04, 0xf1a383, {
        seg: 7,
      });
      const part = { matte: ear.build(`toy.bullseye.ear.${side}`) };
      if (side === 1) {
        result.earL.matte?.dispose();
        result.earL = part;
      } else {
        result.earR.matte?.dispose();
        result.earR = part;
      }
    }
    const nk = new MeshBuilder();
    nk.limb([0, 0, 0], [0, neck * 0.8, neck * 0.55], r * 0.52, r * 0.36, look.coat, { seg: 10, mot: 0.02 });
    nk.tube(
      [
        [0, 0, -r * 0.3],
        [0, neck * 0.45, -r * 0.29],
        [0, neck * 0.8, neck * 0.4 - r * 0.25],
      ],
      [r * 0.12, r * 0.14, r * 0.1],
      0x552819,
      { seg: 8 },
    );
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      nk.blade(
        [0, neck * 0.12 + t * neck * 0.72, -r * 0.25 + t * neck * 0.5],
        [0, neck * 0.16 + t * neck * 0.72, -r * 0.52 + t * neck * 0.5],
        r * 0.12,
        r * 0.09,
        0x552819,
        { seg: 7 },
      );
    }
    result.neck.matte?.dispose();
    result.neck = { matte: nk.build('toy.bullseye.neck') };
    const tail = new MeshBuilder();
    tail.blade([0, 0, 0], [0, -r * 1.0, r * 0.38], r * 0.24, r * 0.15, 0x552819, { seg: 9 });
    for (const d of [-1, 0, 1])
      tail.blade([d * r * 0.07, -r * 0.5, r * 0.2], [d * r * 0.12, -r * 1.35, r * 0.5], r * 0.1, r * 0.07, 0x552819, {
        seg: 7,
      });
    for (const p of result.tail) p.matte?.dispose();
    result.tail = [{ matte: tail.build('toy.bullseye.tail') }];
    result.tailLen = r;
  }
  if (id === 'slinky' || id === 'bullseye') {
    const lower = new Set([result.loF.matte, result.loB.matte]);
    for (const geometry of lower) {
      geometry?.translate(0, 0.01, 0);
      geometry?.computeBoundingBox();
      geometry?.computeBoundingSphere();
    }
  }
  return result;
}
