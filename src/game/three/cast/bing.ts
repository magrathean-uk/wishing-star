// Bing's reference is a wide, pear-shaped head between two swept ears.
// All measurements share the 100-unit rig grid. The head is local to the neck.
import { CatmullRomCurve3, Vector3 } from 'three';
import type { BipedParts } from './biped.ts';
import { MeshBuilder as Brush, hash32, type V3 } from './kit.ts';
import { panel, piece, profile } from './pattern.ts';
import { heightFor } from './roster.ts';

const fur = 0x101015;
const muzzle = 0xe69a59;
const jeans = 0xe03227;
const shirt = 0x38a543;
const tau = Math.PI * 2;
const neck = 46;
const hip = 15.7;
const waist = 22;
const ankle = 4.32;
const knee = 9.63;
const eyeY = 14.9;
const jaw = 7.34;
const face = 17.2;
const fine = { seg: 16, ao: 0.098, mot: 0.026 };
const white = 0xfffdf8;

// Evaluate the same tapered surface for the fur, eyelids and irises. This
// keeps all three together as the camera moves round the sides of the head.
const latitude = (y: number) => (y - 14.72) / 15.7;
function radius(y: number) {
  const h = latitude(y);
  return Math.sqrt(Math.max(0, 1 - h * h)) * (1 - 0.156 * h);
}
function front(x: number, y: number) {
  const r = radius(y);
  return face * Math.sqrt(Math.max(0.001, r * r - (x / 21.57) ** 2));
}

function ear(b: Brush, side: number) {
  const length = 42;
  const sine = 0.691,
    cosine = Math.sqrt(1 - sine * sine);
  const shape = (t: number) => Math.max(0.0001, Math.sin(t * Math.PI)) ** 0.578 * (1.28 - 0.65 * t);
  const place = (t: number, lateral: number, depth: number): V3 => [
    side * (10.02 + length * t * sine) + lateral * cosine,
    22.87 + length * t * cosine - side * sine * lateral,
    -3.6 - 4 * t * t + depth,
  ];
  const thickness = (t: number, c: number) => 4.78 * shape(t) * c * (1 - 0.55 * Math.max(0, c) ** 4);
  panel(b, 24, 18, fur, (u, v) => place(v, Math.sin(u * tau) * shape(v) * 9.43, thickness(v, Math.cos(u * tau))), true);
  // A flat cinnamon curl, drawn along the concave inside of the ear.
  const stitch = (t: number, x: number): V3 => {
    const c = Math.sqrt(Math.max(0.01, 1 - (x / (9.43 * shape(t))) ** 2));
    return place(t, side * x, thickness(t, c) + 0.164);
  };
  const arc = (t: number) => -3.15 + 19.1 * (t - 0.484) ** 2;
  const thread = 0xbb7846;
  panel(b, 3, 20, thread, (u, v) => {
    const t = 0.151 + 0.678 * v;
    return stitch(t, arc(t) + side * (u - 0.5) * (0.28 + 0.61 * Math.sin(v * Math.PI) ** 0.39));
  });
  // An open spiral, narrowing to a fine point as it turns back on itself.
  // x and y are across and along the ear. The third component is thread width.
  const curl = new CatmullRomCurve3(
    [
      [-2.61, 27.3, 0.19],
      [-0.62, 25.2, 1.24],
      [0.98, 22.8, 2.3],
      [1.63, 18.95, 2.69],
      [1.1, 15.4, 2.11],
      [0.28, 15.44, 1.41],
      [-0.53, 18.78, 1.36],
      [-0.61, 20.54, 0.88],
      [-0.09, 21.28, 0.06],
    ].map(([x, y, w]) => new Vector3(x, y, w)),
  );
  panel(b, 3, 29, thread, (u, v) => {
    const p = curl.getPoint(v),
      d = curl.getTangent(v);
    const width = ((u - 0.5) * side * p.z) / Math.hypot(d.x, d.y);
    return stitch((p.y - width * d.x) / length, p.x + width * d.y);
  });
}

function eye(b: Brush, lids: Brush, side: number) {
  const cx = side * 10.47;
  const z = (x: number, y: number) =>
    front(x, eyeY + y) + 0.47 + 1.48 * Math.max(0, 1 - ((x - cx) / 5.94) ** 2 - (y / 5.27) ** 2);
  const oval = (x: number, y: number, rx: number, ry: number, dz: number, colour: number) => {
    panel(
      b,
      24,
      5,
      colour,
      (u, v) => {
        const a = u * tau;
        const px = x + rx * Math.sin(a) * v,
          py = y + ry * Math.cos(a) * v;
        // Lower lid lifts towards the centre of the smile.
        const lid = -3.98 - 0.125 * side * (px - cx);
        const height = py < lid ? lid + 0.085 * (py - lid) : py;
        return [px, height, z(px, height) + dz];
      },
      true,
    );
  };
  oval(cx, 0, 5.9, 5.17, 0, white);
  oval(cx - side * 0.64, -0.17, 4.46, 4.48, 0.162, 0x409443);
  oval(cx - side * 0.65, -0.19, 3.83, 3.93, 0.32, 0x101012);
  const crease: V3[] = [];
  for (let i = -3; i <= 3; i++) {
    const x = cx + i * 1.54,
      y = i * i * 0.18 - 1.29;
    crease.push([x, y, front(x, eyeY + y) + 0.32]);
  }
  lids.sweep(crease, [0.09, 0.27, 0.38, 0.47, 0.38, 0.27, 0.09], 0x523d36, 7);
}

function faceParts(head: Brush, eyes: Brush, lids: Brush, mouth: Brush, voice: Brush) {
  panel(
    head,
    36,
    24,
    fur,
    (u, v) => {
      const y = 14.72 - 15.7 * Math.cos(Math.PI * v),
        r = radius(y);
      return [21.57 * Math.sin(u * tau) * r, y, face * Math.cos(u * tau) * r];
    },
    true,
  );
  for (const d of [-1, 1]) {
    ear(head, d);
    eye(eyes, lids, d);
  }
  for (const d of [-1, 0, 1]) {
    const x = d * 3.16;
    const h = d === 0 ? 40.22 : d < 0 ? 36.21 : 37.91;
    head.sweep(
      [
        [x, 26.4, -1.2],
        [x, 30.29, -0.67],
        [x + 0.22, h - 3.29, -0.39],
        [x + (d === -1 ? -1.99 : 1.47), h, -0.1],
      ],
      [4.2, 2.67, 1.13, 0.04],
      fur,
      12,
    );
  }
  // The two lobes meet above the smile. A single curved tube rounds out the chin.
  const lip = (x: number, y: number, relief: number): V3 => [x, jaw + y, front(x, jaw + y) + relief];
  head.sweep(
    [
      lip(-0.16, 0.39, 1.52),
      lip(-1.63, 0.78, 1.46),
      lip(-4.07, 2.16, 1.18),
      lip(-5.68, 1.62, 1.59),
      lip(-5.75, -0.18, 1.92),
      lip(-3.68, -2.31, 2.56),
      lip(0, -3.47, 2.81),
      lip(3.68, -2.31, 2.56),
      lip(5.75, -0.18, 1.92),
      lip(5.68, 1.62, 1.59),
      lip(4.07, 2.16, 1.18),
      lip(1.63, 0.78, 1.46),
      lip(0.16, 0.39, 1.52),
    ],
    [0.24, 1.41, 1.6, 1.73, 1.82, 1.86, 1.84, 1.86, 1.82, 1.73, 1.6, 1.41, 0.24],
    muzzle,
    14,
  );
  const lipZ = front(0, jaw) + 1.57;
  mouth.sweep(
    [
      [-4.35, 1.93, -0.16],
      [-2.2, -1.65, -0.06],
      [0, -2.75, 0],
      [2.2, -1.65, -0.06],
      [4.35, 1.93, -0.16],
    ],
    [0.3, 0.69, 0.87, 0.69, 0.3],
    0x0c090b,
    9,
  );
  voice.ell([0, -0.95, 0.77], [2.35, 0.76, 0.35], 0xe57a62, fine);
  return lipZ;
}

// The checks are vertex colours in the fabric, including round the knees.
// Each repeat samples both sides of the thread so there are no separate strips
// to flicker at the usual game-camera distance.
function check(b: Brush, n: number, m: number, point: (u: number, v: number) => V3) {
  const first = b.col.length;
  const strip = [0, 0.047, 0.061, 0.5, 0.939, 0.953, 1];
  const skew = (u: number, repeat: number) => {
    const count = u * repeat,
      k = Math.floor(count),
      s = 6 * (count - k),
      i = Math.min(5, Math.floor(s));
    return (k + strip[i]! + (strip[i + 1]! - strip[i]!) * (s - i)) / repeat;
  };
  panel(b, n * 6, m * 6, jeans, (u, v) => point(skew(u, n), skew(v, m)), true);
  for (let y = 0; y <= m * 6; y++)
    for (let x = 0; x < n * 6; x++) {
      const line = (i: number) => i % 6 < 2 || i % 6 === 5;
      if (!line(x) && !line(y)) continue;
      const offset = first + 3 * (x + n * 6 * y);
      b.col[offset] = b.col[offset]! * 0.51;
      b.col[offset + 1] = b.col[offset + 1]! * 0.49;
      b.col[offset + 2] = b.col[offset + 2]! * 0.55;
    }
}
function suit(b: Brush) {
  b.ell([0, 37.9, 0], [13.73, 10.91, 11.06], shirt, fine);
  // Taper towards the bib and dip the cloth under the sleeves.
  const surface = (a: number, v: number): V3 => {
    const back = Math.cos(a);
    const w = Math.sin(a);
    const dip = (Math.max(0, Math.abs(w) - 0.51) / 0.49) ** 2;
    const y = 9.61 + v * 38.25 - 14 * dip * v ** 2.5;
    const r = (y - 9.61) / 38.25;
    const hipRound = Math.max(0, 1 - r * 4.02);
    const width = 17.69 - 6.75 * r * r - 5.37 * hipRound ** 3;
    const depth = 14.42 - 4.17 * r * r - 4.43 * hipRound ** 3;
    return [width * w, y, depth * back + 0.45];
  };
  check(b, 14, 5, (u, v) => surface((u + 0.5 / 14) * tau, v));
  for (const d of [-1, 1]) {
    panel(b, 2, 18, 0xd83024, (u, v) => {
      const a = d * Math.PI * 0.5 + (v - 0.5) * 1.89;
      const [x, y, z] = surface(a, 1);
      return [x * 1.017, y + u * 0.6, z * 1.016];
    });
  }
  const button = 38.48;
  b.ell([0, button, 12.61], [3.87, 3.9, 1.03], 0xba391c, fine);
  b.ell([0, button, 13.13], [3.42, 3.48, 1.05], 0xffaf2d, fine);
  for (const d of [-1, 1])
    b.limb([-1.56, button - 1.56 * d, 14.07], [1.56, button + 1.56 * d, 14.07], 0.38, 0.38, 0x251819, { seg: 8 });
}

function arm(side: number) {
  const sleeve = new Brush(),
    fore = new Brush();
  sleeve.limb([-side * 2.73, 0.6, 0], [0, -10.86, 0], 4.39, 3.84, fur, fine);
  sleeve.limb([-side * 2.73, 0.66, 0], [0, -4.72, 0], 5.49, 5.33, shirt, fine);
  sleeve.cyl([0, -5.25, 0], 5.31, 5.53, 4.28, shirt, fine);
  sleeve.cyl([0, -7.39, 0], 5.57, 5.62, 0.55, 0x328c3d, fine);
  fore.limb([0, 0.14, 0], [0, -10.82, 0], 3.94, 2.46, fur, fine);
  fore.ell([0, -11.39, 0.46], [2.62, 3.63, 3.16], fur, fine);
  for (let j = -1; j <= 1; j++)
    fore.limb(
      [0, -12.49, j * 1.77 + 0.31],
      [-side * 0.53, -15.78 + Math.abs(j) * 0.54, j * 1.88 + 0.39],
      1.26,
      0.92,
      fur,
      { seg: 7 },
    );
  fore.limb([-side * 1.11, -10.79, 2.44], [-side * 2.01, -12.8, 3.26], 1.4, 1.01, fur, { seg: 9 });
  return [sleeve, fore] as const;
}
function leg() {
  const thigh = new Brush(),
    shin = new Brush(),
    foot = new Brush();
  // Both short legs are fully closed through a stride and tuck into rolled cuffs.
  check(thigh, 7, 1, (u, v) => {
    const a = (u + 0.5 / 7) * tau;
    return [Math.sin(a) * (7.53 + 0.8 * v), knee - hip - 0.95 + 8.87 * v, Math.cos(a) * (8.48 + 0.81 * v)];
  });
  thigh.ell([0, knee - hip + 0.51, 0], [7.61, 3.46, 8.41], jeans, fine);
  check(shin, 7, 1, (u, v) => {
    const a = (u + 0.5 / 7) * tau;
    return [Math.sin(a) * (7.48 + 0.1 * v), ankle - knee + 7.51 * v, Math.cos(a) * 8.46];
  });
  const c = ankle - knee;
  profile(
    shin,
    [
      [c - 1, 7.46, 8.47],
      [c - 0.64, 8.18, 9.02],
      [c + 1.69, 8.15, 9.04],
      [c + 2.12, 7.58, 8.57],
    ],
    0xe63324,
    0.9,
    18,
  );
  // White toe caps and a honey-coloured sole under the black canvas.
  profile(
    foot,
    [
      [-ankle, 0.01, 0.01, 0, 2],
      [-ankle + 0.04, 7.01, 10.27, 0, 2],
      [-ankle + 0.33, 7.52, 10.88, 0, 2],
      [-ankle + 1.51, 7.52, 10.8, 0, 2],
      [-ankle + 1.7, 7.26, 10.24, 0, 2],
      [-ankle + 1.72, 0.01, 0.01, 0, 2],
    ],
    0xffb755,
    0.87,
    22,
  );
  const shoe = profile(
    foot,
    [
      [-2.72, 7.21, 10.39, 0, 2],
      [-1.12, 7.21, 10.25, 0, 2],
      [0.44, 6.66, 9.24, 0, 1.75],
      [1.65, 5.12, 7.39, 0, 1.51],
      [2.74, 0.01, 0.01],
    ],
    fur,
    0.846,
    22,
  );
  panel(foot, 16, 6, white, (u, v) => shoe(-2.76 + v * 5.27, (u - 0.5) * 2.11, 0.23));
  return [thigh, shin, foot] as const;
}

export function bingParts(): BipedParts {
  const h = heightFor('bing', 'biped'),
    s = h / 100;
  const part = (name: string, b: Brush, at: V3 = [0, 0, 0]) => piece(b, 'bing.' + name, s, at);
  const head = new Brush(),
    eyes = new Brush(),
    lids = new Brush(),
    mouth = new Brush(),
    voice = new Brush();
  const lipZ = faceParts(head, eyes, lids, mouth, voice);
  const hips = new Brush(),
    torso = new Brush();
  hips.ell([0, -1.7, 0.3], [14.11, 5.38, 11.98], jeans, fine);
  suit(torso);
  const [ua, fa] = arm(1),
    [ub, fb] = arm(-1);
  const [th, sh, shoe] = leg();
  const thigh = part('thigh', th),
    shin = part('shin', sh),
    foot = part('foot', shoe);
  return {
    dims: {
      height: h,
      hipY: hip * s,
      waistY: (waist - hip) * s,
      neckY: (neck - waist) * s,
      shX: 14.1 * s,
      shY: (40.7 - waist) * s,
      arm1: 10.86 * s,
      arm2: 11.62 * s,
      L1: (hip - knee) * s,
      L2: (knee - ankle) * s,
      ankle: ankle * s,
      legX: 8.12 * s,
      eyeY: eyeY * s,
      mouthY: jaw * s,
      faceZ: face * s,
      topY: (100 - neck) * s,
    },
    hips: part('hips', hips),
    torso: part('torso', torso, [0, waist, 0]),
    head: part('head', head),
    eyes: part('eyes', eyes),
    lids: part('lids', lids),
    mouth: part('mouth', mouth),
    voice: part('voice', voice),
    brows: null,
    uArmL: part('sleeve', ua),
    fArmL: part('hand', fa),
    uArmR: part('sleeve', ub),
    fArmR: part('hand', fb),
    thighL: thigh,
    thighR: thigh,
    shinL: shin,
    shinR: shin,
    footL: foot,
    footR: foot,
    eyeAt: [0, eyeY * s, 0],
    mouthAt: [0, jaw * s, lipZ * s],
    browAt: [0, (eyeY + 5.31) * s, 0],
    gait: 2.14,
    stride: 0.86,
    energy: 1.03,
    headScale: 1,
    wideWave: true,
    armOut: 0.31,
    armFwd: 0.08,
    hunch: 0,
    seed: (hash32('bing') % 1000) / 1000,
    hq: true,
    tools: true,
    chains: [],
  };
}
