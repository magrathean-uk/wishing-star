import type { BipedParts } from './biped.ts';
import { marking, ovalSurface, roundEye, section, type Surface } from './features.ts';
import { MeshBuilder, type V3 } from './kit.ts';
import { panel, piece, profile, type Ring } from './pattern.ts';

const ink = 0x291c19,
  white = 0xfff6e6;
const astronaut: Ring[] = [
  [-0.014, 0, 0, 0, 0.041],
  [-0.007, 0.075, 0.047, 0, 0.052],
  [0.008, 0.107, 0.057, 0, 0.062],
  [0.036, 0.123, 0.068, 0, 0.062],
  [0.062, 0.129, 0.075, 0, 0.058],
  [0.088, 0.128, 0.083, 0, 0.05],
  [0.116, 0.132, 0.09, 0, 0.044],
  [0.145, 0.135, 0.095, 0, 0.04],
  [0.175, 0.134, 0.092, 0, 0.04],
  [0.205, 0.125, 0.087, 0, 0.036],
  [0.232, 0.111, 0.077, 0, 0.032],
  [0.253, 0.089, 0.065, 0, 0.026],
  [0.271, 0.054, 0.039, 0, 0.02],
  [0.278, 0, 0, 0, 0.018],
];

function chin(x: number, y: number) {
  const { rx, rz, z } = section(astronaut, y);
  return z + rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
}
function eyebrow(b: MeshBuilder, skin: Surface, x: number, y: number, half: number, paint: number) {
  const line: V3[] = [];
  for (let i = -4; i <= 4; i++) {
    const t = i / 4,
      px = x + half * t,
      py = y + half * 0.34 * (1 - t * t);
    line.push([px, py, skin(px, py) + 0.0022]);
  }
  b.sweep(line, [0.0021, 0.005, 0.0059, 0.0049, 0.0021], paint, 6);
}

function face(id: string, b: MeshBuilder, colour: number): Surface {
  if (id === 'buzz') {
    profile(b, astronaut, colour, 1, 32);
    b.ell([0, 0.134, 0.134], [0.022, 0.021, 0.015], colour, { seg: 14 });
    const dimple: V3[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = i * 0.52 - 0.67;
      const x = 0.008 * Math.cos(a),
        y = 0.033 + 0.006 * Math.sin(a);
      dimple.push([x, y, chin(x, y) + 0.0015]);
    }
    b.sweep(dimple, [0.0007, 0.002, 0.0013, 0.0004], 0xbd7855, 4);
    return chin;
  }
  const [cy, w, h, z] =
    id === 'forky'
      ? ([0.15, 0.14, 0.15, 0.06] as const)
      : id === 'potato'
        ? ([0, 0.24, 0.3, 0.14] as const)
        : id === 'alien'
          ? ([0.18, 0.19, 0.15, 0.12] as const)
          : ([0.14, 0.15, 0.16, 0.12] as const);
  b.ell([0, cy, 0], [w, h, z], colour, { seg: 28, mot: 0.005 });
  const surface = ovalSurface(cy, w, h, z);
  if (id === 'forky') {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.057;
      const tip = 0.323 - 0.014 * (i % 2);
      b.limb([x * 0.88, 0.239, 0], [x, tip, 0], 0.026, 0.012, colour, { seg: 9, mot: 0 });
    }
    eyebrow(b, surface, 0, 0.221, 0.095, 0xd62621);
  }
  if (id === 'jessie') {
    for (const side of [-1, 1])
      for (let i = -1; i <= 1; i++) {
        marking(b, surface, 0xb85431, side * (0.087 + i * 0.011), i === 0 ? 0.111 : 0.104, 0.0039, 0.0038, 0.0018, 9);
      }
  }
  return surface;
}

function snout(head: MeshBuilder, mouth: MeshBuilder, colour: number) {
  // Set the teeth in the lip and the nostrils in the muzzle. The jaw hinge
  // moves the whole chin when Rex speaks instead of a line hidden inside.
  const upper = ovalSurface(0.125, 0.16, 0.082, 0.139, 0.119);
  head.ell([0, 0.125, 0.119], [0.16, 0.082, 0.139], colour, { seg: 25 });
  for (const d of [-1, 1]) {
    marking(head, upper, 0x255712, 0.067 * d, 0.157, 0.012, 0.009, 0.002, 12);
    head.ell([d * 0.05, 0.238, 0.068], [0.047, 0.053, 0.038], colour, { seg: 16 });
  }
  head.ell([0, 0.071, 0.177], [0.132, 0.03, 0.072], ink, { seg: 20 });
  mouth.ell([0, 0.051, 0.165], [0.139, 0.031, 0.104], colour, { seg: 20 });
  mouth.ell([0, 0.074, 0.169], [0.125, 0.015, 0.085], ink, { seg: 16 });
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.035,
      y = 0.086 + Math.abs(i) * 0.006;
    head.cone([x, y, upper(x, y + 0.003) - 0.004], 0.011, 0.029, white, { seg: 7, rot: [Math.PI, 0, 0] });
  }
}

function smile(mouth: MeshBuilder, skin: Surface, id: string, y: number) {
  const stamp = (colour: number, offset: number, w: number, h: number, raise: number) => {
    marking(mouth, skin, colour, 0, y + offset, w, h, raise);
  };
  if (id === 'forky') {
    stamp(0x277dbc, 0, 0.062, 0.021, 0.0027);
    stamp(white, 0.002, 0.046, 0.009, 0.004);
  } else if (id === 'alien') {
    stamp(0x39201e, 0, 0.05, 0.031, 0.0031);
    stamp(0xf294a0, -0.012, 0.029, 0.01, 0.005);
    stamp(white, 0.013, 0.037, 0.007, 0.005);
  } else if (id === 'potato') {
    stamp(0x491918, 0, 0.088, 0.049, 0.005);
    stamp(0xd62b34, -0.014, 0.067, 0.026, 0.0074);
    stamp(white, 0.015, 0.051, 0.01, 0.0074);
  } else if (id === 'jessie') {
    const lip = (w: number, lo: number, hi: number, raise: number, paint: number) => {
      panel(mouth, 18, 4, paint, (u, v) => {
        const t = u * 2 - 1,
          x = t * w;
        const py =
          y + 0.023 + (1 - (x / 0.051) ** 2) * ((hi + lo) / 2 + (v - 0.5) * (hi - lo) * Math.sqrt(1 - 0.99 * t * t));
        return [x, py, skin(x, py) + raise];
      });
    };
    lip(0.05, -0.049, -0.006, 0.003, 0x66111c);
    lip(0.042, -0.023, -0.01, 0.0048, white);
    lip(0.025, -0.042, -0.032, 0.0054, 0xf07879);
  } else {
    const points: V3[] = [];
    for (let i = -5; i <= 5; i++) {
      const t = i / 5,
        x = t * 0.046,
        py = y + 0.022 * t * t - 0.011;
      points.push([x, py, skin(x, py) + 0.002]);
    }
    mouth.sweep(points, [0.0022, 0.0054, 0.006, 0.0054, 0.0022], 0x6e211b, 6);
  }
}

export function toyFace(id: string, s: number, colour: number, b: MeshBuilder) {
  const start = b.pos.length;
  const faceSkin = face(id, b, colour);
  const eyes = new MeshBuilder(),
    lids = new MeshBuilder(),
    mouth = new MeshBuilder(),
    brows = new MeshBuilder();
  const eyeY = id === 'rex' ? 0.24 : id === 'potato' ? 0.182 : id === 'alien' ? 0.205 : 0.165;
  const mouthY = id === 'rex' ? 0.092 : id === 'alien' ? 0.108 : id === 'potato' ? -0.02 : 0.071;
  const eyeCount = id === 'alien' ? 3 : 2;
  const browY = 0.216;
  if (id === 'rex') snout(b, mouth, colour);
  else smile(mouth, faceSkin, id, mouthY);
  for (let i = 0; i < eyeCount; i++) {
    const x = (i - (eyeCount - 1) * 0.5) * (id === 'alien' ? 0.09 : 0.1);
    if (id === 'forky' || id === 'potato') {
      const size = id === 'potato' ? 1.18 : i === 0 ? 1.13 : 0.87;
      roundEye(eyes, lids, faceSkin, x, eyeY, size * 0.039, size * 0.047, { rim: ink, bulge: 0.46 });
    } else if (id === 'alien') {
      roundEye(eyes, lids, faceSkin, x, eyeY, 0.034, 0.044, { bulge: 0.53 });
    } else if (id === 'rex') {
      const socket = ovalSurface(0.238, 0.047, 0.053, 0.038, 0.068);
      roundEye(eyes, lids, (px, py) => socket(px - x, py), x, eyeY, 0.034, 0.043, { bulge: 0.24 });
    } else {
      const woody = id === 'woody';
      const iris = id === 'jessie' ? 0x489a44 : id === 'bo_peep' ? 0x4692a2 : 0x4971a8;
      roundEye(eyes, lids, faceSkin, x, eyeY, woody ? 0.0175 : 0.034, woody ? 0.036 : 0.044, {
        dot: woody,
        iris,
        lashes: id === 'bo_peep' || id === 'jessie',
      });
      const tone = id === 'jessie' ? 0xa62f1c : id === 'bo_peep' ? 0x8e571b : id === 'buzz' ? 0x67338e : 0x583622;
      eyebrow(brows, faceSkin, x, browY, 0.024, tone);
    }
  }
  // Centre the mouth on the tangent, with small enough movement that
  // its edges stay on the cheeks at both ends of the speech cycle.
  const rex = id === 'rex',
    z = rex ? 0.145 : faceSkin(0, mouthY);
  const tilt = rex ? 0 : Math.atan((faceSkin(0, mouthY + 0.006) - faceSkin(0, mouthY - 0.006)) / 0.012);
  const lips = piece(mouth, 'toy.' + id + '.mouth', s, [0, mouthY, z]);
  lips.matte!.rotateX(-tilt);
  const speech: NonNullable<BipedParts['speech']> = {
    tilt,
    rest: rex ? 1 : id === 'jessie' ? 0.84 : 0.73,
    open: rex ? 1.34 : 1.16,
    stretch: rex ? 0 : 0.37,
  };
  for (let i = start; i < b.pos.length; i++) b.pos[i]! *= s;
  return {
    eyes: piece(eyes, 'toy.' + id + '.eyes', s, [0, eyeY, 0]),
    lids: piece(lids, 'toy.' + id + '.lids', s, [0, eyeY, 0]),
    brows: brows.pos.length ? piece(brows, 'toy.' + id + '.brows', s, [0, browY, 0]) : null,
    mouth: lips,
    speech,
    eyeAt: [0, eyeY * s, 0] as V3,
    mouthAt: [0, mouthY * s, z * s] as V3,
    browAt: [0, browY * s, 0] as V3,
  };
}
