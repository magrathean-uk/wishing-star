// The original front, back and side drawings have a soft hat over the ears,
// a short coat with the hood down, bare paws and a leather case in the right paw.
import type { BipedParts } from './biped.ts';
import { MeshBuilder, type V3 } from './kit.ts';
import { panel, piece, profile } from './pattern.ts';

const fur = 0xbf702c,
  honey = 0xe6a354,
  velvet = 0x281811;
const navy = 0x153966,
  blue = 0x204a82,
  fold = 0x0f2a50,
  leather = 0x602f1b,
  brass = 0xffc363;
const turn = Math.PI * 2;

function rainHat(head: MeshBuilder) {
  // Tilt the felt crown, pinch its sides and turn the brim up over the nose.
  // The rolled edge follows the same curve even on the hidden underside.
  const brim = (u: number, v: number): V3 => {
    const a = u * turn,
      x = Math.sin(a),
      z = Math.cos(a);
    const r = 0.165 + v * (0.134 + 0.008 * Math.sin(3 * a + 0.3));
    const slope = 0.008 * x + 0.035 * z + 0.035 * Math.cos(2 * a + 0.3) + 0.009 * Math.sin(3 * a);
    return [x * r - 0.006, 0.334 - 0.115 * v + v * v * slope + 0.018 * z, z * r * 0.828 - 0.012];
  };
  panel(head, 40, 6, 0xc12319, (u, v) => brim(u, 1 - v), true);
  panel(
    head,
    40,
    4,
    0x831b13,
    (u, v) => {
      const [x, y, z] = brim(u, v);
      return [x, y - 0.012, z];
    },
    true,
  );
  const hem: V3[] = [];
  for (let i = 0; i <= 40; i++) {
    const [x, y, z] = brim(i / 40, 1);
    hem.push([x, y - 0.005, z]);
  }
  head.sweep(
    hem,
    hem.map(() => 0.008),
    0xeb3d23,
    6,
  );
  const crown: [number, number, number][] = [
    [0.301, 0.195, -0.006],
    [0.337, 0.197, -0.007],
    [0.36, 0.183, -0.014],
    [0.382, 0.178, -0.017],
    [0.406, 0.181, -0.008],
    [0.42, 0.159, 0.006],
    [0.443, 0.162, 0.013],
    [0.469, 0.15, 0.023],
    [0.487, 0.116, 0.027],
    [0.488, 0.08, 0.025],
    [0.473, 0.021, 0.018],
    [0.47, 0, 0.018],
  ];
  panel(
    head,
    36,
    crown.length - 1,
    0xc92919,
    (u, v) => {
      const n = v * (crown.length - 1),
        i = Math.min(Math.floor(n), crown.length - 2);
      const axis = (k: number) => crown[i]![k]! * (1 - (n - i)) + crown[i + 1]![k]! * (n - i);
      const a = u * turn,
        r = axis(1),
        x = r * Math.sin(a),
        z = r * Math.cos(a);
      const pinch = 1 - 0.105 * Math.exp(-((v - 0.5) ** 2) / 0.031) * Math.cos(2 * a + 0.2);
      return [axis(2) + x * pinch, axis(0) + x * (0.048 + 0.15 * v) + z * (0.111 - 0.29 * v), z * 0.89 - 0.017];
    },
    true,
  );
  // A dark seam is especially legible from the normal high camera.
  for (const [height, r, c] of [
    [0.336, 0.197, 0x841711],
    [0.348, 0.191, 0xed4523],
  ] as const) {
    const seam: V3[] = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i * turn) / 36,
        x = r * Math.sin(a),
        z = r * Math.cos(a);
      seam.push([x - 0.008, height + x * 0.066 + z * 0.084, z * 0.89 - 0.017]);
    }
    head.sweep(
      seam,
      seam.map(() => 0.005),
      c,
      5,
    );
  }
}

function bearFace(head: MeshBuilder, eyes: MeshBuilder, lids: MeshBuilder, mouth: MeshBuilder, voice: MeshBuilder) {
  head.ell([0, 0.008, 0], [0.1, 0.078, 0.083], fur, { seg: 12, mot: 0.14 });
  head.ell([0, 0.18, -0.002], [0.213, 0.196, 0.185], fur, { seg: 26, mot: 0.244 });
  for (const s of [-1, 1]) {
    head.ell([s * 0.177, 0.232, -0.009], [0.058, 0.063, 0.047], fur, { seg: 11, mot: 0.245 });
    head.ell([s * 0.193, 0.232, 0.016], [0.031, 0.038, 0.027], 0x88441f, { seg: 9 });
  }
  // A broken, tapered silhouette round the ruff. The short tufts point
  // out and down with the fur, leaving a clear area for the muzzle and eyes.
  for (let j = 0; j < 3; j++) {
    const y = 0.066 + j * 0.058;
    const r = Math.sqrt(1 - ((y - 0.18) / 0.194) ** 2);
    for (let i = 0; i < 16; i++) {
      const a = 1.01 + i * 0.275 + j * 0.08,
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      const drop = 0.014 + 0.009 * Math.cos(i * 3.65 + j);
      head.blade(
        [x * 0.179, y + 0.03, z * 0.16],
        [x * 0.221, y - drop, z * 0.193],
        0.014,
        0.014,
        [0xc87731, 0xb86528, 0xc07832, 0xb86a2c][(i + j) % 4]!,
        { seg: 6, mot: 0.225 },
      );
    }
  }
  // The crinkled eye sockets, pupils and their glints blink as a unit.
  for (const s of [-1, 1]) {
    const x = s * 0.082;
    eyes.ell([x, 0.194, 0.161], [0.031, 0.033, 0.014], 0x8a481e, { rot: [0, s * 0.44, 0], seg: 12 });
    eyes.ell([x, 0.196, 0.171], [0.023, 0.025, 0.018], 0x21130f, { seg: 14 });
    eyes.ell([x - 0.006, 0.205, 0.187], [0.0063, 0.0063, 0.0032], 0xffefcd, { seg: 7, ao: 0 });
    lids.sweep(
      [
        [s * 0.059, 0.196, 0.178],
        [x, 0.189, 0.176],
        [s * 0.105, 0.195, 0.161],
      ],
      [0.002, 0.006, 0.002],
      velvet,
      7,
    );
  }
  head.ell([0, 0.125, 0.166], [0.106, 0.077, 0.084], honey, { seg: 20, mot: 0.17 });
  head.ell([0, 0.118, 0.194], [0.095, 0.067, 0.064], 0xf2bc77, { seg: 18, mot: 0.175 });
  profile(
    head,
    [
      [0.125, 0, 0, 0, 0.244],
      [0.13, 0.018, 0.016, 0, 0.245],
      [0.149, 0.04, 0.027, 0, 0.246],
      [0.164, 0.042, 0.026, 0, 0.245],
      [0.174, 0.032, 0.02, 0, 0.242],
      [0.178, 0, 0, 0, 0.24],
    ],
    0x241811,
    0.944,
    18,
  );
  head.ell([-0.011, 0.166, 0.268], [0.012, 0.0045, 0.003], 0xc6a383, { rot: [-0.32, 0, 0.1], seg: 7 });
  head.limb([0, 0.129, 0.258], [0, 0.097, 0.259], 0.004, 0.003, 0x50301a, { seg: 6 });
  mouth.sweep(
    [
      [-0.047, 0.122, 0.25],
      [-0.037, 0.106, 0.254],
      [-0.019, 0.09, 0.257],
      [0, 0.087, 0.258],
      [0.02, 0.09, 0.257],
      [0.037, 0.106, 0.254],
      [0.047, 0.123, 0.25],
    ],
    [0.002, 0.005, 0.006, 0.006, 0.006, 0.005, 0.002],
    0x422313,
    7,
  );
  voice.ell([0, 0.104, 0.255], [0.032, 0.014, 0.005], 0x371b12, { seg: 12 });
  rainHat(head);
}

function duffle(hips: MeshBuilder, torso: MeshBuilder) {
  // Both halves overlap at the waist so the seams meet when he turns.
  profile(
    hips,
    [
      [-0.094, 0, 0],
      [-0.093, 0.19, 0.157],
      [-0.081, 0.204, 0.164],
      [0, 0.197, 0.16],
      [0.065, 0.187, 0.151],
      [0.104, 0.174, 0.142],
      [0.105, 0, 0],
    ],
    navy,
    0.89,
  );
  profile(
    hips,
    [
      [-0.09, 0.199, 0.161],
      [-0.08, 0.206, 0.166],
      [-0.074, 0.204, 0.165],
    ],
    fold,
    0.89,
  );
  profile(
    torso,
    [
      [-0.056, 0, 0],
      [-0.05, 0.191, 0.157],
      [0.024, 0.191, 0.155],
      [0.141, 0.174, 0.146],
      [0.225, 0.155, 0.123],
      [0.267, 0.112, 0.084],
      [0.28, 0, 0],
    ],
    navy,
    0.89,
  );
  hips.limb([0, -0.083, 0.165], [0, 0.094, 0.143], 0.004, 0.004, fold, { seg: 5 });
  torso.limb([0, -0.047, 0.157], [0, 0.206, 0.136], 0.005, 0.004, fold, { seg: 5 });
  // Folded hood and the two flaps framing the neck.
  torso.ell([0, 0.201, -0.1], [0.159, 0.105, 0.1], fold, { seg: 16 });
  torso.ell([0, 0.212, -0.109], [0.157, 0.099, 0.097], navy, { seg: 16 });
  torso.ell([0, 0.234, -0.073], [0.175, 0.055, 0.135], blue, { seg: 16 });
  for (const s of [-1, 1]) {
    torso.sweep(
      [
        [s * 0.009, 0.186, 0.139],
        [s * 0.072, 0.221, 0.115],
        [s * 0.143, 0.24, 0.049],
        [s * 0.15, 0.242, -0.021],
        [s * 0.112, 0.253, -0.11],
        [0, 0.263, -0.156],
      ],
      [0.01, 0.027, 0.042, 0.04, 0.038, 0.027],
      blue,
      10,
    );
    const facing: V3 = [0, s * 0.54, 0];
    hips.box([s * 0.137, -0.013, 0.124], [0.093, 0.107, 0.023], 0.013, fold, { rot: facing });
    hips.box([s * 0.14, -0.011, 0.13], [0.088, 0.095, 0.017], 0.012, blue, { rot: facing });
    hips.box([s * 0.142, 0.032, 0.135], [0.097, 0.027, 0.021], 0.008, navy, { rot: facing });
    hips.ell([s * 0.147, 0.025, 0.145], [0.008, 0.008, 0.006], brass, { seg: 6 });
  }
  for (const [b, y, z] of [
    [hips, 0.018, 0.16],
    [torso, 0.057, 0.153],
    [torso, 0.159, 0.144],
  ] as const) {
    for (const s of [-1, 1]) {
      b.ell([0.077 * s, y, z - 0.011], [0.019, 0.019, 0.011], leather, { rot: [0, s * 0.41, 0], seg: 8 });
      b.limb([0.078 * s, y, z - 0.004], [0.009 * s, y, z + 0.015], 0.006, 0.005, 0xd49b55, { seg: 6 });
    }
    b.limb([-0.01, y - 0.025, z + 0.016], [0.003, y + 0.025, z + 0.018], 0.01, 0.012, brass, { seg: 8 });
    b.limb([-0.011, y + 0.001, z + 0.023], [0.011, y, z + 0.022], 0.004, 0.004, leather, { seg: 5 });
  }
  torso.sweep(
    [
      [-0.096, 0.271, 0.09],
      [-0.037, 0.222, 0.159],
      [0.021, 0.191, 0.168],
      [0.081, 0.175, 0.169],
    ],
    [0.004, 0.004, 0.004, 0.004],
    0xf6d799,
    6,
  );
  torso.box([0.098, 0.137, 0.173], [0.074, 0.108, 0.012], 0.008, 0xffdb8b, { rot: [0, 0, 0.382] });
  torso.ell([0.082, 0.174, 0.18], [0.007, 0.007, 0.003], leather, { seg: 7 });
  for (let j = 0; j < 3; j++)
    torso.limb(
      [0.074 + j * 0.005, 0.134 - j * 0.012, 0.18],
      [0.116 + j * 0.005, 0.151 - j * 0.012, 0.18],
      0.002,
      0.002,
      0xa16130,
      { seg: 4 },
    );
}

function suitcase(paw: MeshBuilder) {
  paw.sweep(
    [
      [-0.071, -0.198, 0],
      [-0.065, -0.154, 0],
      [-0.035, -0.141, 0],
      [0.043, -0.142, 0],
      [0.05, -0.198, 0],
    ],
    [0.01, 0.012, 0.012, 0.012, 0.01],
    leather,
    7,
  );
  paw.box([-0.014, -0.274, 0], [0.219, 0.188, 0.118], 0.022, leather);
  paw.box([-0.014, -0.274, 0.01], [0.215, 0.177, 0.111], 0.019, 0x9b5226);
  for (const s of [-1, 1]) {
    const x = -0.014 + s * 0.065;
    paw.box([x, -0.274, 0], [0.012, 0.191, 0.136], 0.004, 0x723716);
    paw.box([x, -0.193, 0.067], [0.026, 0.029, 0.008], 0.005, brass);
    for (const y of [-0.353, -0.196]) paw.box([-0.014 + s * 0.094, y, 0.053], [0.032, 0.032, 0.033], 0.01, 0xd99c4b);
  }
}

export function travellingBear(height: number): BipedParts {
  const h = height / 1.074;
  const part = (b: MeshBuilder, name: string, at?: V3) => piece(b, 'storybook.paddington.' + name, h, at);
  const hips = new MeshBuilder(),
    torso = new MeshBuilder(),
    head = new MeshBuilder(),
    eyes = new MeshBuilder(),
    lids = new MeshBuilder(),
    mouth = new MeshBuilder(),
    voice = new MeshBuilder();
  bearFace(head, eyes, lids, mouth, voice);
  duffle(hips, torso);
  function side(s: number) {
    const sleeve = new MeshBuilder(),
      paw = new MeshBuilder(),
      thigh = new MeshBuilder(),
      shin = new MeshBuilder(),
      foot = new MeshBuilder();
    sleeve.limb([-s * 0.031, 0, 0], [0, -0.116, 0], 0.063, 0.058, navy, { seg: 12 });
    paw.limb([0, 0.009, 0], [s * 0.007, -0.089, 0], 0.056, 0.051, navy, { seg: 12 });
    paw.cyl([s * 0.007, -0.081, 0], 0.057, 0.059, 0.038, blue, { seg: 12 });
    paw.ell([s * 0.044, -0.082, 0.044], [0.013, 0.013, 0.009], brass, { seg: 8 });
    paw.ell([s * 0.01, -0.128, 0], [0.045, 0.051, 0.05], fur, { seg: 12, mot: 0.23 });
    paw.ell([-s * 0.024, -0.12, 0.03], [0.021, 0.029, 0.026], fur, { seg: 8 });
    if (s === -1) suitcase(paw);
    thigh.limb([0, -0.01, 0], [0, -0.094, 0], 0.067, 0.056, fur, { seg: 10 });
    shin.limb([0, 0.012, 0], [0, -0.092, 0], 0.054, 0.051, fur, { seg: 11, mot: 0.22 });
    foot.ell([0, -0.021, 0.022], [0.067, 0.04, 0.089], fur, { seg: 14, mot: 0.2 });
    for (let i = -1; i <= 1; i++)
      foot.ell([i * 0.032, -0.036, 0.086 - 0.011 * i * i], [0.023, 0.024, 0.031], 0xc57930, { seg: 8 });
    return [
      part(sleeve, 'arm' + s),
      part(paw, 'hand' + s),
      part(thigh, 'thigh' + s),
      part(shin, 'shin' + s),
      part(foot, 'foot' + s),
    ] as const;
  }
  const [uArmL, fArmL, thighL, shinL, footL] = side(1),
    [uArmR, fArmR, thighR, shinR, footR] = side(-1);
  return {
    dims: {
      height,
      hipY: 0.251 * h,
      L1: 0.095 * h,
      L2: 0.095 * h,
      ankle: 0.061 * h,
      legX: 0.08 * h,
      waistY: 0.07 * h,
      neckY: 0.265 * h,
      shY: 0.195 * h,
      shX: 0.185 * h,
      arm1: 0.116 * h,
      arm2: 0.128 * h,
      eyeY: 0.196 * h,
      mouthY: 0.098 * h,
      faceZ: 0.18 * h,
      topY: 0.49 * h,
    },
    hips: part(hips, 'hips'),
    torso: part(torso, 'torso'),
    head: part(head, 'head'),
    eyes: part(eyes, 'eyes', [0, 0.196, 0]),
    lids: part(lids, 'lids', [0, 0.196, 0]),
    eyeAt: [0, 0.196 * h, 0],
    mouth: part(mouth, 'mouth', [0, 0.098, 0]),
    voice: part(voice, 'voice', [0, 0.098, 0]),
    mouthAt: [0, 0.098 * h, 0],
    brows: null,
    browAt: [0, 0, 0],
    chains: [],
    uArmL,
    fArmL,
    uArmR,
    fArmR,
    thighL,
    shinL,
    footL,
    thighR,
    shinR,
    footR,
    gait: 1.78,
    stride: 0.8,
    energy: 0.93,
    headScale: 1,
    wideWave: true,
    holdR: [0, 0, 0.059, 0.285],
    armFwd: 0,
    hunch: 0,
    seed: 0.3,
    hq: true,
    armOut: 0.226,
    tools: true,
  };
}
