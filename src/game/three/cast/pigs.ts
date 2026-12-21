// Rounded silhouettes, a tapered raised snout and the little line smile
// from the island's pig family. The drawing shows a slightly turned head.
import type { BipedParts } from './biped.ts';
import { lipJoint, marking, roundEye } from './features.ts';
import { MeshBuilder as Brush, hash32, shade, type V3 } from './kit.ts';
import { panel, piece, profile } from './pattern.ts';
import { heightFor } from './roster.ts';

const skin = 0xffaace,
  ink = 0x522536,
  rose = 0xd76090,
  shoe = 0x2a2125,
  pale = 0xfffbf7;
const bright = { seg: 16, mot: 0.008, ao: 0.045 };
const small = { seg: 10, mot: 0, ao: 0.037 };

export function pigParts(id: string): BipedParts | null {
  const dad = id === 'daddy_pig',
    mum = id === 'mummy_pig',
    george = id === 'george';
  if (!(dad || mum || george || id === 'peppa')) return null;
  const colour = dad ? 0x36bebb : mum ? 0xff903e : george ? 0x497ed1 : 0xeb3542;
  const dress = mum || id === 'peppa';
  const scale = heightFor(id, 'biped');
  const make = (name: string, paint: (b: Brush) => void, origin?: V3) => {
    const b = new Brush();
    paint(b);
    return piece(b, id + '.' + name, scale, origin);
  };
  const ankle = 0.045,
    hip = 0.157,
    waist = 0.202,
    neck = 0.525,
    sh = 0.43;
  const w = dad ? 0.262 : mum ? 0.209 : 0.218,
    thick = w * 0.87;
  const width = dad ? 0.228 : 0.218,
    depth = 0.194;
  const brow = (y: number, front: number) => 0.062 * Math.max(0, front) ** 3 * Math.exp(-((y - 0.68) ** 2) / 0.085);
  const skinZ = (x: number, y: number) => {
    const h = (y - 0.16) / 0.203;
    const r = Math.sqrt(Math.max(0.00001, 1 - h * h));
    const front = Math.sqrt(Math.max(0, 1 - (x / (width * r)) ** 2));
    return depth * front * r + brow(h, front);
  };
  const head = make('face', (b) => {
    // Keep the eyes inset into a rounded brow. Draw the rosy patches on
    // the same surface so they stay flush when the family look to the side.
    const skinAt = (yaw: number, lat: number, extra = 0): V3 => {
      const r = Math.cos(lat),
        y = Math.sin(lat),
        front = Math.cos(yaw);
      return [
        Math.sin(yaw) * r * (width + extra),
        0.16 + y * (0.203 + extra),
        front * r * (depth + extra) + brow(y, front),
      ];
    };
    panel(b, 36, 24, skin, (u, v) => skinAt(Math.PI * (u * 2 - 1), Math.PI * (v - 0.5)), true);
    // A smooth shoulder at the bridge of the nose keeps the long snout
    // joined to the face both in profile and from behind.
    b.sweep(
      [
        [0, 0.19, 0.046],
        [0, 0.196, 0.133],
        [0, 0.215, 0.198],
        [0, 0.224, 0.258],
        [0, 0.233, 0.309],
      ],
      [0.151, 0.117, 0.093, 0.082, 0.079],
      skin,
      23,
    );
    b.ell([0, 0.233, 0.306], [0.082, 0.082, 0.026], rose, { ...bright, rot: [-0.185, 0, 0] });
    b.ell([0, 0.234, 0.31], [0.075, 0.075, 0.026], 0xffa5c9, { ...bright, rot: [-0.185, 0, 0] });
    for (const d of [-1, 1]) {
      b.ell([d * 0.031, 0.236, 0.333], [0.012, 0.016, 0.006], 0x994564, small);
      b.ell([d * 0.091, 0.363, -0.047], [0.047, 0.088, 0.046], skin, { ...bright, rot: [-0.139, 0, -d * 0.117] });
      panel(b, 14, 14, 0xf67faa, (u, v) => {
        const a = 2 * v - 1;
        return skinAt(d * 0.848 + (u * 2 - 1) * Math.sqrt(1 - a * a) * 0.292, -0.21 + a * 0.293, 0.0021);
      });
      if (dad) {
        for (let i = 0; i < 7; i++) {
          const x = d * (0.025 + 0.032 * (i % 4)),
            y = i < 4 ? 0.026 : 0.005;
          const z = depth * Math.sqrt(Math.max(0.003, 1 - (x / width) ** 2 - ((y - 0.16) / 0.199) ** 2));
          b.limb([x, y, z + 0.003], [x + d * 0.003, y - 0.013, z + 0.007], 0.0042, 0.0026, 0x864157, small);
        }
        b.ring([d * 0.086, 0.296, 0.19], 0.061, 0.008, shoe, { seg: 22, rot: [-0.05, d * 0.216, 0] });
        b.sweep(
          [
            [d * 0.145, 0.29, 0.177],
            [d * 0.197, 0.23, 0.095],
            [d * 0.222, 0.206, 0.008],
            [d * 0.196, 0.206, -0.098],
            [d * 0.125, 0.206, -0.167],
            [0, 0.206, -0.193],
          ],
          [0.006, 0.006, 0.006, 0.006, 0.006, 0.006],
          shoe,
          7,
        );
      }
    }
    if (dad)
      b.sweep(
        [
          [-0.029, 0.294, 0.201],
          [0, 0.313, 0.215],
          [0.029, 0.294, 0.201],
        ],
        [0.006, 0.006, 0.006],
        shoe,
        8,
      );
  });
  const eyes = new Brush(),
    lids = new Brush();
  const eyeY = 0.296;
  for (const d of [-1, 1]) {
    const x = 0.086 * d;
    // Rounded pink sockets meet the brow at the back. Project each band
    // of the eye onto one dome, without overlapping shells at the rim.
    const w = 0.055,
      h = 0.055;
    const socket = (px: number, py: number) => 0.157 - 0.32 * d * (px - x) - 0.234 * py;
    panel(
      eyes,
      20,
      7,
      skin,
      (u, v) => {
        const a = u * Math.PI * 2,
          t = (v * Math.PI) / 2;
        const px = x + w * Math.cos(t) * Math.sin(a),
          py = h * Math.cos(t) * Math.cos(a);
        return [px, py, socket(px, py) - 0.051 * Math.sin(t)];
      },
      true,
    );
    roundEye(
      eyes,
      lids,
      (px, py) => socket(px, py) + 0.039 * Math.sqrt(Math.max(0, 1 - ((px - x) / w) ** 2 - (py / h) ** 2)),
      x,
      0,
      w,
      h,
      {
        ink: 0x291d24,
        rim: rose,
        pupil: 0.36,
        bulge: 0.051,
        lid: ink,
        closedSkin: (px, py) => skinZ(px, eyeY + py) + 0.001,
      },
    );
    if (mum)
      for (const j of [-1, 0, 1]) {
        const root = x + d * j * 0.021;
        const z = socket(root, 0.037) + 0.022;
        eyes.limb(
          [root, 0.037, z],
          [x + d * (0.009 + j * 0.036), 0.071 - 0.006 * Math.abs(j), z - 0.012],
          0.005,
          0.002,
          ink,
          small,
        );
      }
  }
  const jaw = 0.078;
  const lip = lipJoint(skinZ, jaw, 0.012, scale);
  const mouth = new Brush(),
    voice = new Brush();
  const smile: V3[] = [],
    radii: number[] = [];
  for (let j = -8; j <= 8; j++) {
    const t = j / 8,
      x = t * 0.078,
      y = jaw - 0.021 + 0.047 * t * t;
    smile.push([x, y, skinZ(x, y) + 0.002]);
    radii.push(0.0065 - 0.0037 * t ** 4);
  }
  mouth.sweep(smile, radii, 0x9b3059, 8);
  marking(voice, skinZ, ink, 0, jaw, 0.05, 0.021, 0.004, 20);
  marking(voice, skinZ, 0xf46677, 0, jaw - 0.009, 0.029, 0.009, 0.006, 16);
  const torso = make(
    'dress',
    (b) => {
      profile(
        b,
        [
          [0.139, 0.001, 0.001],
          [0.142, w * 0.42, thick * 0.48],
          [0.156, w * (dress ? 0.994 : 0.708), thick * (dress ? 0.994 : 0.769)],
          [0.187, w * (dress ? 1 : 0.88), thick * (dress ? 1 : 0.901)],
          [0.226, w * 0.976, thick * 0.983],
          [0.284, w * (dress ? 0.932 : 1), thick * (dress ? 0.954 : 1)],
          [0.341, w * (dress ? 0.894 : 0.944), thick * (dress ? 0.917 : 0.949)],
          [0.402, w * 0.841, thick * 0.874],
          [0.452, w * 0.716, thick * 0.743],
          [0.493, w * 0.529, thick * 0.563],
          [0.534, 0.062, 0.068],
          [0.54, 0.001, 0.001],
        ],
        colour,
        0.987,
        30,
      );
      b.sweep(
        [
          [0.01, 0.224, -thick * 0.918],
          [0.061, 0.215, -thick * 1.097],
          [0.114, 0.257, -thick * 1.197],
          [0.11, 0.292, -thick * 1.194],
          [0.077, 0.308, -thick * 1.21],
          [0.047, 0.288, -thick * 1.205],
          [0.051, 0.253, -thick * 1.217],
          [0.094, 0.225, -thick * 1.221],
          [0.143, 0.229, -thick * 1.209],
          [0.181, 0.249, -thick * 1.19],
        ],
        [0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.01],
        skin,
        9,
      );
    },
    [0, waist, 0],
  );
  const upper = 0.103,
    forearm = 0.083;
  function arm(d: number) {
    const sleeve = make('upper', (b) => {
      b.limb([-d * 0.022, 0.013, 0], [0, -upper, 0], 0.019, 0.016, skin, small);
    });
    const hand = make('hand', (b) => {
      b.limb([0, 0.009, 0], [0, -forearm, 0], 0.016, 0.017, skin, small);
      for (const j of [-1, 0, 1])
        b.limb(
          [0, -forearm + 0.003, 0],
          [j * 0.031, -forearm - 0.035 + 0.013 * Math.abs(j), 0.005],
          0.012,
          0.01,
          skin,
          small,
        );
      if (george && d === -1) dinosaur(b);
    });
    return [sleeve, hand] as const;
  }
  const leg1 = 0.057,
    leg2 = hip - ankle - leg1;
  const thigh = make('thigh', (b) => b.limb([0, 0, 0], [0, -leg1, 0], 0.018, 0.017, skin, small));
  const shin = make('leg', (b) => b.limb([0, 0.004, 0], [0, -leg2, 0], 0.017, 0.017, skin, small));
  const foot = make('shoe', (b) => b.ell([0, -0.022, 0.027], [0.061, 0.023, 0.079], shoe, bright));
  const [uArmL, fArmL] = arm(1),
    [uArmR, fArmR] = arm(-1);
  return {
    dims: {
      height: scale,
      hipY: hip * scale,
      waistY: (waist - hip) * scale,
      neckY: (neck - waist) * scale,
      shX: w * 0.805 * scale,
      shY: (sh - waist) * scale,
      arm1: upper * scale,
      arm2: forearm * scale,
      L1: leg1 * scale,
      L2: leg2 * scale,
      ankle: ankle * scale,
      legX: 0.076 * scale,
      eyeY: eyeY * scale,
      mouthY: jaw * scale,
      faceZ: 0.181 * scale,
      topY: 0.465 * scale,
    },
    hips: {},
    torso,
    head,
    eyes: piece(eyes, id + '.eyes', scale),
    lids: piece(lids, id + '.blink', scale),
    mouth: lip.part(mouth, id + '.smile'),
    voice: lip.part(voice, id + '.talk'),
    speech: { tilt: lip.tilt, rest: 0.94, open: 1.15, stretch: 0.26 },
    brows: null,
    uArmL,
    uArmR,
    fArmL,
    fArmR,
    thighL: thigh,
    thighR: thigh,
    shinL: shin,
    shinR: shin,
    footL: foot,
    footR: foot,
    eyeAt: [0, eyeY * scale, 0],
    mouthAt: lip.at,
    browAt: [0, 0.307 * scale, 0.11 * scale],
    gait: dad ? 1.76 : 2.21,
    stride: 0.879,
    energy: dad ? 0.91 : 1.029,
    headScale: 1,
    headYaw: 0.563,
    armOut: 0.63,
    armFwd: 0,
    hunch: 0,
    seed: (hash32(id) % 1000) / 1000,
    hq: true,
    tools: true,
    chains: [],
  };
}

function dinosaur(b: Brush) {
  const green = 0x68b939;
  b.ell([0, -0.077, 0.053], [0.054, 0.072, 0.055], green, bright);
  b.limb([0, -0.061, 0.067], [-0.026, 0.008, 0.076], 0.045, 0.027, green, bright);
  b.ell([-0.031, 0.027, 0.089], [0.042, 0.048, 0.054], green, bright);
  b.ell([-0.044, 0.015, 0.116], [0.034, 0.026, 0.042], green, small);
  for (const d of [-1, 1]) {
    b.ell([-0.036 + d * 0.025, 0.042, 0.128], [0.011, 0.011, 0.009], pale, small);
    b.ell([-0.036 + d * 0.025, 0.043, 0.136], [0.006, 0.006, 0.005], shoe, small);
    b.limb([d * 0.03, -0.092, 0.065], [d * 0.064, -0.145, 0.087], 0.014, 0.012, green, small);
    b.ell([d * 0.064, -0.146, 0.091], [0.018, 0.011, 0.024], green, small);
    b.limb([d * 0.033, -0.056, 0.07], [d * 0.077, -0.039, 0.096], 0.012, 0.011, green, small);
  }
  b.limb([0, -0.097, 0.041], [-0.018, -0.179, -0.053], 0.038, 0.004, green, small);
  for (let i = 0; i < 6; i++)
    b.cone([-0.011, -0.022 - i * 0.023, 0.017 - i * 0.004], 0.021, 0.033, shade(green, 0.75), {
      rot: [-1.16, 0, 0],
      seg: 5,
    });
}
