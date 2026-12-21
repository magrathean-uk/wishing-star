// Face and hair from the front, profile and back turns. Hair has an open
// hairline following the forehead, and a separate weighted fall at the back.
import type { ChainDef } from './biped.ts';
import { lipJoint, marking, profileSurface, roundEye } from './features.ts';
import { MeshBuilder as Brush, shade, type V3 } from './kit.ts';
import { panel, piece, profile, type Ring } from './pattern.ts';
const fine = { seg: 12, ao: 0.13, mot: 0.01 };
const ink = 0x351c1a;
const gold = 0xffca45;
export const eyeY = 20.62;
export const faceZ = 20.79;
export const smileY = 10.8;

export function face(
  id: string,
  head: Brush,
  eyes: Brush,
  brows: Brush,
  lids: Brush,
  mouth: Brush,
  voice: Brush,
  skin: number,
  hair: number,
  scale: number,
) {
  const grand = id.startsWith('grandad'),
    boy = id === 'sam' || id === 'dad';
  const flesh = shade(skin, 0.815);
  // Rounded jaw tapering to the chin. The eyes sit in the front curve rather
  // than being drawn on a single plane, so both eyes track as the head turns.
  const shape: Ring[] = [
    [0.51, 0.01, 0.01, 0, 2],
    [0.99, 6.64, 5.61, 0, 2.4],
    [2.85, 12.7, 11.25, 0, 2.25],
    [5.96, 18.51, 16.81, 0, 1.18],
    [10.9, 23.03, 20.03, 0, 0.65],
    [16.12, 24.73, 21.4, 0, 0.21],
    [21, 25.1, 21.71],
    [29, 25.13, 21.31],
    [35.15, 24.26, 20.77],
    [40.26, 22.59, 19.4],
    [44.98, 19.85, 16.91],
    [49.14, 14.6, 13.84],
    [51.44, 7.62, 7],
    [52, 0.01, 0.01],
  ];
  profile(head, shape, skin, 0.926, 32);
  const surface = profileSurface(shape, 0.926);
  const eyeSurface = (x: number, y: number) => surface(x, eyeY + y) - faceZ;
  const eyesColour = id === 'rumi' ? 0x4f2635 : 0x341c19;
  for (const d of [-1, 1]) {
    const x = d * (boy ? 10.68 : 10.81);
    head.ell([24.46 * d, 17.54, 1.1], [5.05, 6.09, 5.28], skin, { ...fine, rot: [-0.14, 0, -0.254 * d] });
    head.ell([25.54 * d, 17.54, 5.73], [2.57, 3.63, 0.98], flesh, { ...fine, rot: [-0.14, 0.28 * d, -0.319 * d] });
    if (id === 'aunty' || id === 'granny' || id === 'nanny' || id === 'mira' || id === 'zoey') {
      head.ell([d * 25.41, 12.7, 4.25], [1.88, 1.98, 1.86], id === 'nanny' ? 0xfff3e9 : gold, fine);
      if (id === 'mira') head.ell([d * 25.47, 8.92, 4.67], [1.33, 2.99, 1.25], gold, fine);
    }
    const iris = id === 'rumi';
    const size = grand ? 3.43 : 3.09;
    // Keep Rumi's amber irises readable both under coloured stage lights
    // and in daylight. The pupil shares an edge with the iris at every angle.
    roundEye(
      eyes,
      lids,
      eyeSurface,
      x,
      0,
      iris ? 3.36 : size,
      4.55,
      iris
        ? { iris: 0xffbb2f, pupil: 0.485, rim: eyesColour, ink: 0x311527, bulge: 0.32 }
        : { dot: true, ink: eyesColour, bulge: 0.33 },
    );
    if (id === 'mira' || iris) {
      const lash: V3[] = [];
      for (const [off, y] of [
        [-1.7, 3.2],
        [0.81, 4.06],
        [3.21, 3.71],
        [5, 5.29],
      ] as const) {
        const px = x + off * d;
        lash.push([px, y, eyeSurface(px, y) + 0.37]);
      }
      eyes.sweep(lash, [0.54, 1.09, 0.75, 0.14], ink, 6);
    }
    const w = grand ? 1.91 : boy ? 0.985 : 0.815;
    const arch: V3[] = [];
    for (const [px, y] of [
      [6.45, -0.49],
      [8.47, 1.59],
      [11.02, 2.36],
      [13.21, 1.89],
      [15.15, -0.31],
    ] as const)
      arch.push([d * px, y, surface(px, 28.02 + y) - 19.69 + 0.24]);
    brows.sweep(arch, [w * 0.53, w, w, w * 0.851, w * 0.34], grand ? 0xfff4e2 : shade(hair, 0.54), 7);
  }
  // The jaw sweeps back noticeably below the cheeks. Both the smile and
  // the inside of the mouth follow the same curve as the face.
  if (id === 'zoey') {
    marking(mouth, surface, ink, 0, smileY, 6.61, 3.5, 0.31, 24);
    marking(mouth, surface, 0xfff9e6, 0, smileY + 1.13, 5.77, 1.58, 0.49, 24);
    marking(mouth, surface, 0xf78178, 0, smileY - 1.82, 3.69, 1.12, 0.57, 20);
  } else {
    const w = grand ? 5.28 : id === 'aunty' ? 8.09 : 6.68;
    const curve: V3[] = [],
      thickness: number[] = [];
    for (let j = -6; j <= 6; j++) {
      const t = j / 6,
        x = t * w,
        y = smileY - 1.32 + 3.05 * t * t;
      curve.push([x, y, surface(x, y) + 0.23]);
      thickness.push(0.795 - 0.46 * t ** 4);
    }
    mouth.sweep(curve, thickness, ink, 7);
    marking(voice, surface, ink, 0, smileY + 0.3, 4.51, 1.87, 0.48, 20);
    marking(voice, surface, 0xf0796f, 0, smileY - 0.24, 2.61, 0.79, 0.7, 16);
  }
  if (id === 'granny' || id === 'nanny')
    for (const d of [-1, 1])
      head.sweep(
        [
          [d * 13.75, 11.73, 17.76],
          [d * 14.48, 12.75, 17.59],
          [d * 16.1, 13.4, 16.68],
        ],
        [0.18, 0.455, 0.13],
        shade(skin, 0.58),
        5,
      );
  return lipJoint(surface, smileY, 1.59, scale);
}

export function hairdo(id: string, head: Brush, hair: number, chains: ChainDef[], scale: number) {
  const grand = id.startsWith('grandad'),
    boy = id === 'dad' || id === 'sam',
    wave = id === 'nanny' || id === 'aunty' || id === 'granny';
  const winter = id === 'grandad_xmas';
  const long = ['ellie', 'alex', 'robin', 'mum', 'teacher', 'granny', 'nanny', 'aunty', 'mira'].includes(id);
  const bob = long && id !== 'ellie' && id !== 'alex' && id !== 'robin' && id !== 'mira';
  const shadeA = shade(hair, 0.755),
    shadeB = shade(hair, 1.134);
  const light = id === 'alex' ? 0xffca73 : shade(hair, 1.262);
  const tuft = (b: Brush, c: V3, r: V3, tone = hair, angle = 0) => b.ell(c, r, tone, { ...fine, rot: [0, 0, angle] });
  const pend = (name: string, b: Brush, pivot: V3, len: number, swish: number, side = 1) => {
    chains.push({
      name,
      parent: 'head',
      at: [pivot[0] * scale, pivot[1] * scale, pivot[2] * scale],
      segs: [{ part: piece(b, id + '.' + name, scale, pivot), len: len * scale }],
      base: [0, 0],
      sway: swish,
      stream: 0.11,
      wind: 0.015,
      freq: 2.182,
      phase: side * 1.647,
      side,
      axis: 2,
    });
  };
  if (grand) {
    const white = 0xfff4e4;
    for (let i = -5; i <= 5; i++) {
      const t = i * 0.34;
      tuft(
        head,
        [Math.sin(t) * 24.38, 21.05 + 3.11 * Math.cos(t), -20.39 * Math.cos(t)],
        [7.74, 12, 8.97],
        shade(white, 0.934 + (i % 2) * 0.047),
      );
      tuft(head, [Math.sin(t) * 21.27, 5.62 - 3.54 * Math.cos(t), 15.76 * Math.cos(t)], [6.85, 7.62, 6.12], white);
      if (Math.abs(i) > 2) tuft(head, [Math.sin(t) * 22.17, 30.15, -18.19 * Math.cos(t)], [8.18, 7.58, 8.24], white);
    }
    for (const d of [-1, 1]) {
      head.sweep(
        [
          [0, 12.81, 20.72],
          [d * 5.28, 12.66, 21.03],
          [d * 10.96, 11.19, 19.31],
          [d * 15.57, 11.32, 17.08],
          [d * 18.36, 13.79, 14.6],
        ],
        [2.45, 3.09, 2.72, 2.3, 0.4],
        white,
        9,
      );
    }
    if (winter) {
      profile(
        head,
        [
          [33, 0.01, 0.01],
          [34, 27.5, 23.8],
          [40, 27.11, 23.97],
          [44.5, 25.8, 23.16],
          [50, 21.9, 19.7],
          [54.91, 14.52, 15.03],
          [57.3, 6.95, 7.83],
          [57.63, 0.01, 0.01],
        ],
        0xc32624,
        0.91,
      );
      const cap = profile(
        head,
        [
          [31.24, 0.01, 0.01],
          [32.48, 26.11, 23.8],
          [34.1, 28.89, 25.25],
          [40.41, 28.93, 25.51],
          [42.42, 28.11, 24.31],
          [42.64, 0.01, 0.01],
        ],
        0xe44132,
        0.924,
      );
      for (let i = 0; i < 22; i++)
        head.sweep(
          [cap(33.4, i * 0.2856, 0.11), cap(37.5, i * 0.2856, 0.16), cap(41.7, i * 0.2856, 0.16)],
          [0.27, 0.62, 0.39],
          0xb42622,
          6,
        );
      for (let i = 0; i < 7; i++)
        tuft(head, [Math.sin(i * 0.898) * 5.75, 60.73 + Math.cos(i * 0.898) * 5.75, 1], [5.32, 5.54, 7.23], white);
    }
    return;
  }
  // A shaped cap. The rear panel sits lower, the parting is to the right.
  panel(
    head,
    36,
    16,
    hair,
    (u, v) => {
      const t = u * Math.PI * 2;
      const front = Math.max(0, Math.cos(t)),
        w = Math.cos(t);
      const edge = -0.134 + 0.87 * front ** 2 + 0.327 * (w - 1) + 0.083 * Math.sin(t * 3.7) * front;
      const a = edge + (Math.PI * 0.5 - edge) * v;
      return [
        Math.sin(t) * Math.cos(a) * 29.02,
        25.72 + Math.sin(a) * 30.74,
        -1.31 + Math.cos(t) * Math.cos(a) * 26.76,
      ];
    },
    true,
  );
  // Under the upper locks, fill the back right down to the nape.
  tuft(head, [0, 21.34, -9.38], [27.08, 26.1, 18.01], shadeA);
  const fringe = (path: V3[], rs: number[], colour: number) => head.sweep(path, rs, colour, 10);
  if (boy) {
    for (let i = -2; i <= 2; i++) {
      const x = 9.62 * i;
      const a = 51.85 - Math.abs(i) * 3.2;
      fringe(
        [
          [x + 4.7, a - 5, 5],
          [x + 1.87, a + 0.84, 7.6],
          [x - 5.86, a + 2.21, 9],
          [x - 10.35, a + 1.65, 8.52],
        ],
        [5.98, 6.21, 3.88, 0.243],
        i % 2 ? hair : shadeB,
      );
    }
    for (const d of [-1, 1])
      for (let i = 0; i < 4; i++)
        fringe(
          [
            [d * (20.7 - i * 1.16), 34 - i * 6.39, -9],
            [d * 25, 30 - i * 6.39, -8],
            [d * (29 - i * 0.5), 25 - i * 6.39, -5.55],
          ],
          [4.84, 4.03, 0.21],
          shadeB,
        );
  }
  // Hair sweeps diagonally over the forehead in the original front view.
  fringe(
    [
      [7.83, 49.3, 9.8],
      [3.31, 45.85, 15.07],
      [-6.71, 40.66, 19.19],
      [-16.95, 34.93, 15.52],
      [-24.03, 29.2, 10.24],
    ],
    [6.21, 8.62, 7.3, 5.6, 1.03],
    id === 'alex' ? light : shadeB,
  );
  fringe(
    [
      [6.69, 47.47, 14.7],
      [3.38, 41.22, 19.1],
      [-0.41, 36.49, 21.77],
      [-7.88, 32.2, 20.71],
    ],
    [4.2, 5.35, 3.48, 0.144],
    hair,
  );
  fringe(
    [
      [8.03, 50.05, 8.4],
      [13.22, 44.75, 15.37],
      [19.35, 36.9, 14.16],
      [24.08, 27.73, 9.25],
      [26.14, 22.71, 5.6],
    ],
    [5.11, 6.43, 5.57, 4.58, 0.45],
    shadeB,
  );
  if (id === 'alex') {
    fringe(
      [
        [-1.36, 49.77, 15.48],
        [-10.71, 43.23, 20.03],
        [-22.14, 34.84, 14.89],
        [-27.49, 23.43, 7.77],
      ],
      [1.06, 3.43, 3.86, 1.69],
      light,
    );
  }
  if (!long) {
    for (const d of [-1, 1]) tuft(head, [23.7 * d, 28.9, 6.91], [3.63, 11.61, 5.52], hair, 0.056 * d);
  }
  if (long && id !== 'mira') {
    const fall = new Brush();
    const bottom = wave ? -5.65 : bob ? -10.67 : -29.75;
    const end = bottom + 5.7;
    // Curved clumps sharing a common volume. The tips lag behind a turn.
    for (let i = -4; i <= 4; i++) {
      const t = i * 0.359,
        dx = Math.sin(t),
        dz = -Math.cos(t),
        side = Math.sign(i) || 1;
      const colour = shade(hair, 0.889 + 0.107 * (0.5 + 0.5 * Math.cos(i * 3.8)));
      const x = (wave ? 29 : 25.72) * dx,
        z = 21.56 * dz;
      const curl = id === 'alex' || wave ? 4.35 : 2.53;
      const y = end + Math.abs(dx) * 2.34 + 1.16 * Math.cos(4.94 * i);
      fall.sweep(
        [
          [x * 0.82, 35.4, z * 0.89],
          [x, 22.53, z],
          [x, 11.41, z - 2.33],
          [x + side * curl, y + (9.85 - y) * 0.4, z - 4.8],
          [x + side * curl * 0.67, y, z - 3.81],
          [x * 0.966, y - 5.98, z - 2.61],
        ],
        [6.04, 6.82, 7.84, 7.9, 6.45, 1.67],
        colour,
        10,
      );
      if (wave) {
        for (let k = 0; k < 3; k++)
          tuft(
            fall,
            [x + side * (k % 2) * 2.57, 24.2 - k * 10.31, z - 3.6],
            [9.57, 9.55, 8.41],
            shade(hair, 0.93 + 0.091 * Math.sin(i * 4 + k)),
          );
      }
    }
    for (const d of [-1, 1]) {
      const c = id === 'alex' ? light : shadeB;
      fall.sweep(
        [
          [d * 24.81, 28.38, 6.65],
          [d * 27.88, 20.77, 1.8],
          [d * 26.91, 9.74, 0.34],
          [d * 30.47, end + (0.15 - end) * 0.51, 1.31],
          [d * 27.65, end + 1.69, 5.4],
          [d * 22.68, end - 1.6, 8.8],
        ],
        [3.01, 4.51, 4.83, 4.72, 3.53, 0.75],
        c,
        9,
      );
    }
    pend('hair', fall, [0, 30, -11], 40, 0.025);
  }
  if (id === 'charlie' || id === 'rumi') {
    const braid = new Brush(),
      purple = id === 'rumi',
      side = purple ? 1 : 0;
    for (let k = 0; k < 7; k++) {
      const a = k / 6,
        x = side * (22 + 4.73 * Math.sin(a * 3.27)) + (k % 2 ? 2.16 : -2.16);
      const z = purple ? -7.83 + 25.63 * Math.min(1, a * 2.51) : -24.56;
      const w = (purple ? 8.21 : 7.07) - 2.07 * a;
      tuft(braid, [x, 15.16 - k * 8.2, z], [w, 9.06, w], k % 2 ? shadeB : hair, k % 2 ? 0.61 : -0.61);
    }
    const b = purple ? 23 : 0,
      z = purple ? 17.06 : -24.1;
    tuft(braid, [b, -38, z], [5.53, 2.25, 5.79], purple ? gold : 0xc91a16);
    tuft(braid, [b, -43.4, z], [4.13, 6.38, 4.46], hair, 0.18);
    if (!purple)
      for (const d of [-1, 1]) tuft(braid, [6.57 * d, -36.6, z - 3], [4.16, 4.67, 3.11], 0xe83a26, -d * 0.373);
    pend('braid', braid, [b, 19, -19], 56, 0.04, side || -1);
  }
  if (id === 'mira') {
    const pony = new Brush();
    tuft(head, [10, 51, -13], [10, 6.21, 11.45], gold, 0.31);
    for (const d of [-1, 1]) {
      const x = d * 2.68;
      pony.sweep(
        [
          [11, 52, -14],
          [17 + x, 54, -22],
          [23 + x, 43, -26],
          [22 + x, 25, -29],
          [31 + x, 7, -25],
          [29 + x, -11, -21],
          [19 + x, -26, -17],
          [15 + x, -32, -14],
        ],
        [7.4, 10.15, 10.9, 11.65, 9.48, 8.91, 6.6, 1.07],
        d === 1 ? shadeB : hair,
        11,
      );
    }
    pend('ponytail', pony, [10, 50, -16], 77, 0.069);
  }
  if (id === 'zoey')
    for (const d of [-1, 1]) {
      tuft(head, [22.5 * d, 45, -8.5], [11.79, 11.95, 12.48], shadeB);
      tuft(head, [22.94 * d, 49.81, -8.54], [10.24, 7.81, 10.46], hair);
      head.sweep(
        [
          [20.61 * d, 33, 12.17],
          [21.94 * d, 20.43, 13.08],
          [21.32 * d, 9.51, 10.76],
          [24.61 * d, -0.68, 10.78],
        ],
        [2.66, 2.94, 1.9, 0.18],
        shadeB,
        8,
      );
    }
}
