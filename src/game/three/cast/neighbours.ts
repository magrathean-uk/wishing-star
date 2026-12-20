// Cloth, coats, floppy ears and aprons from the island portrait sheets.
// The common 100-unit grid runs upwards from the soles. Every limb is
// cut at its pivot, so a swing or a hug keeps the sleeve around the elbow.
import { bingParts } from './bing.ts';
import type { BipedParts } from './biped.ts';
import { MeshBuilder as Brush, hash32, shade, type V3 } from './kit.ts';
import { profile, piece, panel } from './pattern.ts';
import { heightFor } from './roster.ts';

const ink = 0x282126,
  cream = 0xfffaf3,
  white = 0xfffbf6,
  gold = 0xffcd25,
  pink = 0xee679f;
const plum = 0x9950ae,
  lace = 0xda7aac;
const coats = {
  flop: 0xde752b,
  pando: 0xfffdfa,
  coco: 0xf5e4d0,
  sula: 0xb9654b,
  koala: 0x93929d,
  mama_koala: 0x9a8b98,
  joey: 0x9f93a1,
};
const fine = { seg: 14, ao: 0.085, mot: 0.016 },
  tiny = { seg: 9, ao: 0.05, mot: 0 };
function tuft(b: Brush, x: number, y: number, z: number, c: number, scale = 1) {
  for (const d of [-1, 0, 1]) {
    const q = d * scale;
    b.sweep(
      [
        [x + q * 2, y - 4 * scale, z],
        [x + q * 2.8, y - 0.5 * scale, z + scale],
        [x + q * 3.4 + 2 * scale, y + 3 * scale, z + scale],
        [x + q * 3.8 + 5 * scale, y + 2.77 * scale, z],
      ],
      [3.51 * scale, 2.77 * scale, 1.42 * scale, 0.12 * scale],
      c,
      9,
    );
  }
}
// One soft scalloped edge per ear. The fur is all part of the head mesh,
// including the cream inner folds. Nothing floats above the ear in profile.
function koalaEar(b: Brush, x: number, y: number, r: number, coat: number) {
  for (const inner of [false, true]) {
    const radius = inner ? r * 0.79 : r;
    const lobes = inner ? 8 : 10;
    panel(
      b,
      lobes * 5,
      inner ? 6 : 10,
      inner ? 0xfff1db : coat,
      (u, v) => {
        const a = u * Math.PI * 2,
          theta = (0.001 + 0.998 * v) * Math.PI;
        const ring = Math.sin(theta);
        const curl = (inner ? 0.056 : 0.044) * Math.cos(lobes * a + 0.4) + 0.011 * Math.sin(2 * lobes * a);
        const scale = radius * ring * (1 + ring * ring * curl);
        return [
          x + Math.sin(a) * scale,
          y + Math.cos(a) * scale * 0.96,
          (inner ? -0.35 : -5.5) + Math.cos(theta) * (inner ? 3.77 : 6.15),
        ];
      },
      true,
    );
  }
}

function bow(b: Brush, x: number, y: number, z: number, c: number) {
  for (const d of [-1, 1]) {
    b.ell([x + 4.02 * d, y - 1.32 * d, z], [3.94, 4.86, 2.52], c, { ...fine, rot: [0, 0, d < 0 ? 0.23 : -0.76] });
    b.ell([x + 3.54 * d, y - 1.16 * d, z + 1.08], [2.84, 2.19, 1.84], shade(c, 0.83), tiny);
  }
  b.ell([x, y, z + 2.09], [2.45, 2.88, 2.5], gold, fine);
}

// The whites sit just above the face. Keep the irises on the same curve so
// they stay inside the lower lid even when a child turns to speak in profile.
function roundEye(
  head: Brush,
  eyes: Brush,
  lids: Brush,
  d: number,
  ex: number,
  eyeY: number,
  surface: (x: number, y: number) => number,
  id: string,
) {
  const panda = id === 'pando',
    mum = id === 'mama_koala',
    joey = id === 'joey';
  const cx = d * ex;
  const w = panda ? 6.04 : joey ? 6.55 : mum ? 5.39 : id === 'coco' ? 4.94 : 6.26;
  const h = w * (mum || joey ? 1.15 : 1.035);
  const z = (x: number, y: number) => surface(x, eyeY + y);
  function disc(b: Brush, x: number, y: number, rx: number, ry: number, off: number, colour: number) {
    panel(
      b,
      22,
      5,
      colour,
      (u, v) => {
        const a = u * Math.PI * 2;
        const px = x + rx * Math.sin(a) * v,
          py = y + ry * Math.cos(a) * v;
        const base = b === head,
          edge = -h * 0.79 - 0.091 * d * (px - cx);
        const lid = h * 0.41 - 0.033 * (px - cx) ** 2;
        const cut =
          mum && !base ? Math.min(lid + py * 0.016, py) : !base && !joey && py < edge ? edge + 0.09 * (py - edge) : py;
        const dome = base ? 0 : 1.32 * Math.max(0, 1 - ((px - cx) / w) ** 2 - (cut / h) ** 2);
        return [px, base ? cut + eyeY : cut, z(px, cut) + off + dome];
      },
      true,
    );
  }
  if (panda) disc(head, cx, -0.13, 8.79, 9.14, 0.39, ink);
  const base = panda ? 0.64 : 0.41;
  disc(eyes, cx, 0.04, w + 0.5, h + 0.48, base, ink);
  disc(eyes, cx, -0.11, w, h, base + 0.149, white);
  const offset = d * 0.53;
  if (!mum && !joey) disc(eyes, cx - offset, -0.51, w * 0.837, h * 0.851, base + 0.34, panda ? 0x6691a8 : 0x8d4933);
  disc(eyes, cx - offset, -0.56, w * 0.733, h * 0.771, base + 0.49, 0x100f15);
  if (mum || joey) {
    disc(eyes, cx - offset - 1.14, mum ? 0.88 : 2.21, 1.34, 1.49, base + 0.72, white);
    if (joey) {
      disc(eyes, cx - offset + 1.35, -2.33, 0.59, 0.58, base + 0.72, white);
      disc(head, d * (ex + 5.35), -6.79, 4.31, 2.63, 0.32, 0xfa9c91);
    }
    const brow: V3[] = [];
    const rim: V3[] = [];
    for (let i = -4; i <= 4; i++) {
      const x = cx + (d * w * i) / 4;
      const y = h + (mum ? 3.11 : 4.4) - i * i * 0.121 - i * 0.17;
      brow.push([x, eyeY + y, z(x, y) + 0.29]);
      const v = h * 0.41 - 0.033 * (x - cx) ** 2;
      rim.push([x, v, z(x, v) + base + 1.01 + 1.32 * Math.max(0, 1 - (i / 4) ** 2 - (v / h) ** 2)]);
    }
    head.sweep(brow, [0.12, 0.46, 0.57, 0.66, 0.7, 0.66, 0.57, 0.4, 0.09], ink, 7);
    if (mum) {
      eyes.sweep(rim, [0.23, 0.55, 0.57, 0.59, 0.62, 0.68, 0.72, 0.75, 0.69], ink, 8);
      for (let j = 0; j < 3; j++) {
        const start = rim[8 - j]!;
        const end: V3 = [start[0] + d * (3.55 - 0.54 * j), start[1] + 1.76 + 0.81 * j, start[2] - 1.1];
        eyes.sweep(
          [start, [start[0] + d * 1.74, start[1] + 0.47 + 0.55 * j, start[2] - 0.15], end],
          [0.53, 0.43, 0.07],
          ink,
          6,
        );
      }
    }
  } else if (!panda) {
    const lash: V3[] = [];
    for (let j = 0; j <= 5; j++) {
      const x = cx + d * (w - 1 + j * 0.68),
        y = -h * 0.39 + 0.14 * (j - 1) ** 2;
      lash.push([x, y, z(x, y) + base + 0.31]);
    }
    eyes.sweep(lash, [0.3, 0.69, 0.74, 0.56, 0.29, 0.085], ink, 7);
  }
  const crease: V3[] = [];
  for (let j = -3; j <= 3; j++) {
    const x = cx + j * w * 0.248,
      y = h * (0.036 * j * j - 0.23);
    crease.push([x, y, z(x, y) + base + 0.192]);
  }
  lids.sweep(crease, [0.16, 0.34, 0.44, 0.46, 0.44, 0.34, 0.16], panda ? 0x9e8788 : ink, 7);
}

function rabbitEar(head: Brush, d: number, skin: number) {
  // A thin fold on the underside, two bands and a slide at the root.
  panel(
    head,
    16,
    22,
    skin,
    (u, t) => {
      const arc = u * 2 * Math.PI;
      const r = Math.max(0.001, Math.sin(t * Math.PI)) ** 0.54;
      const y = r * Math.cos(arc) * 5.01,
        slope = (54 - 102 * t) / 30;
      return [
        d * (10 + 30 * t - (y * slope) / Math.hypot(1, slope)),
        26.3 + 54 * t - 51 * t * t + y / Math.hypot(1, slope),
        -4 + d * r * Math.sin(arc) * 5.27 - 5 * t * t,
      ];
    },
    true,
  );
  for (let i = 0; i < 2; i++) {
    const c = d < 0 ? (i ? 0xffb337 : pink) : i ? 0x98c064 : 0xc16db6;
    head.ell([d * (12.18 + i * 1.29), 26.14 + i * 2.57, -3.46], [5.76, 1.91, 6.05], c, {
      ...fine,
      rot: [0, 0, -0.51 * d],
    });
  }
  head.ell([d * 10.07, 30.72, -0.94], [1.14, 4.57, 1.44], 0xdb3879, { ...fine, rot: [0, 0, d * 0.38] });
}
function sulaEar(head: Brush, d: number, skin: number) {
  // The curled upper edge falls away into three little lobes.
  for (const inner of [false, true]) {
    panel(
      head,
      36,
      12,
      inner ? 0xef9d8f : skin,
      (u, v) => {
        const a = 2 * Math.PI * u,
          b = Math.PI * v;
        const r = Math.sin(b) * (inner ? 0.63 : 1),
          fall = Math.max(0, -Math.cos(a));
        const lobe = fall * 0.14 * (1 + Math.cos(7 * a));
        const x = Math.sin(a) * r * 12.73;
        const y = Math.cos(a) * r * (1 + lobe) * 12.59;
        return [
          d * 30.5 + x,
          17.1 + y - 0.38 * d * x,
          (inner ? 1.87 : -2.06) + Math.cos(b) * (inner ? 2.22 : 5.62) + 0.152 * d * x + 0.014 * y * y,
        ];
      },
      true,
    );
  }
}

export function neighbourParts(id: string): BipedParts | null {
  if (id === 'bing') return bingParts();
  if (!Object.hasOwn(coats, id)) return null;
  const skin = coats[id as keyof typeof coats];
  const flop = id === 'flop',
    panda = id === 'pando',
    coco = id === 'coco',
    sula = id === 'sula';
  const joey = id === 'joey',
    mum = id === 'mama_koala',
    koala = joey || mum || id === 'koala';
  const scale = heightFor(id, 'biped') / 100;
  const ankle = koala ? 4 : flop ? 3.15 : 6.14,
    hip = joey ? 15 : mum ? 17 : koala ? 15.6 : flop ? 11 : 21.1;
  const waist = hip + 3.83,
    neck = flop ? 56 : coco ? 56.4 : joey ? 41.1 : sula ? 51.87 : mum ? 51.9 : koala ? 49.1 : 50.41;
  const shoulder = neck - (flop ? 5.69 : 7.8),
    belly = waist + (neck - waist) * 0.367;
  const reach = shoulder - hip + (flop ? -10.12 : mum ? -1.12 : koala ? -4.76 : 1.17);
  const upper = reach * 0.494,
    fore = reach - upper;
  const thigh = (hip - ankle) * 0.501,
    shin = hip - ankle - thigh;
  const w = flop ? 16.1 : id === 'koala' ? 18.69 : koala ? 16.07 : sula ? 16.96 : coco ? 13.81 : 16.88;
  const shX = flop ? 6.95 : sula ? 16.19 : koala ? w * 0.774 : w - 0.61;
  const legX = flop ? 6.11 : joey ? 6.21 : coco ? 6.25 : id === 'koala' ? 9 : 8;
  const rad = flop ? 3.04 : id === 'koala' ? 5.54 : koala ? 4.77 : 4.14;
  const part = (label: string, b: Brush, origin?: V3) => piece(b, id + '.' + label, scale, origin);
  const head = new Brush(),
    eyes = new Brush(),
    lids = new Brush(),
    mouth = new Brush(),
    voice = new Brush();
  const torso = new Brush(),
    hips = new Brush();
  const hw = flop ? 12.75 : coco ? 19.34 : joey ? 29.3 : mum ? 24.71 : koala ? 26.5 : sula ? 24.69 : 24.13;
  const hh = flop ? 14.39 : coco ? 15.98 : joey ? 26.03 : mum ? 21.91 : koala ? 22.78 : sula ? 21.7 : 20.81;
  const face = hw * 0.831,
    cy = hh - 1.29;
  const eyeY = cy + (coco ? -0.4 : koala ? 0.9 : flop ? -0.85 : -0.34),
    ex = flop ? 7.6 : koala ? hw * (mum ? 0.472 : 0.447) : hw * 0.465;
  const eyeZ = face * Math.sqrt(1 - (ex / hw) ** 2);
  const taper = flop ? 0.156 : koala ? 0 : 0.108;
  const radius = (y: number) => {
    const h = (y - cy) / hh;
    return (1 - taper * h) * Math.sqrt(Math.max(0, 1 - h * h));
  };
  const surface = (x: number, y: number) => face * Math.sqrt(Math.max(0.001, radius(y) ** 2 - (x / hw) ** 2));
  panel(
    head,
    32,
    21,
    skin,
    (u, v) => {
      const a = u * Math.PI * 2,
        y = cy - hh * Math.cos(v * Math.PI),
        r = radius(y);
      return [hw * r * Math.sin(a), y, face * r * Math.cos(a)];
    },
    true,
  );
  for (const d of [-1, 1]) {
    if (flop) {
      head.sweep(
        [
          [d * 5.4, 24.3, -1],
          [d * 6.11, 31, -1],
          [d * 8.12, 36, -1.7],
          [d * 10.57, 40.62, -1.8],
          [d * 12.62, 42.49, -1.8],
          [d * 13.31, 43, -1.8],
        ],
        [1.09, 1.33, 2.21, 2.62, 1.54, 0.08],
        0x241e22,
        11,
      );
    } else if (coco) rabbitEar(head, d, skin);
    else if (panda) {
      head.ell([d * 17.58, 35.91, -4], [7.98, 7.81, 5.62], ink, fine);
      head.ell([d * 17.91, 36.52, -0.04], [4.45, 4, 1.64], 0x3c3136, fine);
    } else if (koala) {
      koalaEar(head, d * hw, cy + (joey ? 11.8 : 13.08), hw * 0.636, skin);
    } else sulaEar(head, d, skin);
    if (!flop && id !== 'koala') {
      roundEye(head, eyes, lids, d, ex, eyeY, surface, id);
      continue;
    }
    const ew = flop ? 1.13 : 3.34,
      eh = flop ? 1.76 : 3.57;
    const z = eyeZ;
    const opts = { ...fine, seg: 15, rot: [0, 0.35 * d, 0] as V3 };
    eyes.ell([d * ex, -0.02, z + 0.23], [ew, eh, flop ? 1.38 : 1.01], ink, opts);
    if (!flop) eyes.ell([d * ex - 0.78, eh * 0.34, z + 1.23 + d * 0.29], [0.91, 1.09, 0.37], white, tiny);
    lids.sweep(
      [
        [d * (ex - ew * 0.704), 0.15, z + 1.83],
        [d * ex, -eh * 0.221, z + 0.92],
        [d * (ex + ew * 0.697), 0.11, z - 0.38],
      ],
      [0.21, 0.62, 0.237],
      ink,
      8,
    );
  }
  if (flop) {
    // Central seam. Short thread stitches around the seam follow the forehead.
    const thread = 0xc66524;
    for (let i = 0; i < 9; i++) {
      const y = cy + hh * Math.sin(0.086 + i * 0.152),
        n = cy + hh * Math.sin(0.178 + i * 0.152);
      head.limb([0, y, surface(0, y) + 0.07], [0, n, surface(0, n) + 0.07], 0.135, 0.135, thread, {
        seg: 5,
        caps: false,
      });
    }
  }
  if (!flop && !panda && id !== 'koala') tuft(head, 0, cy + hh - 0.5, -0.09, skin, koala ? 0.75 : 0.921);
  if (sula) bow(head, 6.24, 40.27, 5.78, pink);
  const muzz = flop ? 0 : sula ? 1 : koala ? 3.52 : 3.69;
  const jaw = cy - (sula ? 9.63 : flop ? 6.17 : koala ? 9.83 : coco ? 7.13 : 8.66);
  if (sula) {
    head.sweep(
      [
        [0, cy + 1, face - 4],
        [0, cy - 1.71, face + 1.02],
        [0, cy - 3.43, face + 5.55],
        [0, cy - 3.12, face + 9],
        [0, cy - 1.73, face + 11.94],
        [0, cy - 0.39, face + 12.67],
      ],
      [5.24, 4.37, 3.79, 3.45, 3.24, 3.11],
      skin,
      17,
    );
    head.ell([0, cy - 0.42, face + 12.64], [3.23, 1.95, 2.24], skin, { ...fine, rot: [-0.44, 0, 0] });
    for (const d of [-1, 1]) head.ell([d * 1.24, cy + 0.51, face + 14.33], [0.61, 0.81, 0.53], 0x834235, tiny);
  } else if (flop) head.limb([-2.13, cy - 3.27, face + 0.09], [2.13, cy - 3.27, face + 0.09], 0.36, 0.36, ink, tiny);
  else {
    head.ell(
      [0, jaw + 2, face - 1.73],
      [hw * (koala ? 0.38 : 0.33), hh * (koala ? 0.354 : 0.276), muzz + 1.76],
      koala ? 0xf6eee4 : coco ? 0xffedda : 0xfff9ea,
      {
        ...fine,
        seg: 18,
      },
    );
    head.ell(
      [0, jaw + (joey ? 8.36 : koala ? 7.85 : coco ? 3.66 : 5.11), face + muzz - (koala ? 2.68 : 0.75)],
      [
        joey ? 5.14 : mum ? 5.31 : koala ? 5.94 : panda ? 4.07 : 1.87,
        joey ? 5.38 : mum ? 7.32 : koala ? 6.92 : panda ? 2.32 : 1.19,
        joey ? 3.37 : koala ? 3.87 : panda ? 2.34 : 1.54,
      ],
      koala ? 0x322a32 : ink,
      koala ? { ...fine, seg: 18, rot: [-0.264, 0, 0] } : fine,
    );
    if (koala) head.ell([-1.18, jaw + 9.81, face + muzz + 0.65], [1.05, 0.52, 0.472], 0x685761, tiny);
  }
  const lipZ = flop || sula ? surface(0, jaw) + 0.23 : face + muzz - (koala ? 0.77 : 0.47);
  const grin = joey,
    span = flop ? 2.33 : koala ? 4.81 : sula ? 7.56 : coco ? 3.51 : 3.26;
  if (coco) head.limb([0, jaw + 3.1, face + muzz + 0.06], [0, jaw - 0.78, lipZ], 0.343, 0.31, ink, tiny);
  if (grin) {
    mouth.ell([0, -1.34, -0.54], [span, 7.66, 1.61], ink, fine);
    mouth.ell([0, -5.25, 0.49], [span * 0.691, 3.37, 0.83], 0xef7b79, fine);
  } else {
    if (koala) {
      const curve: V3[] = [];
      const radii: number[] = [];
      for (let j = -5; j <= 5; j++) {
        const a = j / 5;
        curve.push([a * span, 4.3 * a * a - 2.14, 0.14 - 0.57 * a * a]);
        radii.push(0.77 - 0.43 * a * a);
      }
      mouth.sweep(curve, radii, ink, 9);
    } else if (sula || flop) {
      const arc: V3[] = [];
      const width: number[] = [];
      for (let i = -5; i <= 5; i++) {
        const s = i / 5,
          y = 5 * s * s - 2.51,
          x = span * s;
        arc.push([x, y, surface(x, jaw + y * 0.4) - lipZ + 0.3]);
        width.push((flop ? 0.68 : 1) - 0.5 * s * s);
      }
      mouth.sweep(arc, width, ink, 9);
    } else
      mouth.sweep(
        [
          [-span, 2.68, -0.99],
          [-span * 0.6, -1.36, -0.26],
          [0, -2.33, 0.13],
          [span * 0.6, -1.36, -0.26],
          [span, 2.68, -0.99],
        ],
        [0.283, 0.71, 0.916, 0.71, 0.283],
        ink,
        8,
      );
    voice.ell([0, -0.56, 0.4], [span * 0.753, 2.24, 0.53], ink, tiny);
    voice.ell([0, -1.49, 0.76], [span * 0.421, 1.36, 0.43], 0xee777e, tiny);
  }
  // Rounded cloth around the waist. The edge of each short sleeve
  // crosses the upper chest far enough to cover the shoulder during a wave.
  const cloth = coco ? plum : sula ? pink : skin;
  if (flop) {
    profile(
      torso,
      [
        [5.6, 0.05, 0.05],
        [6.02, 8.21, 6.01],
        [7.38, 12.59, 8.47],
        [10.95, 14.91, 10.31],
        [15.21, 15.58, 11.29],
        [21.64, 15.26, 11.43],
        [30.5, 12.52, 9.78],
        [41.7, 8.37, 7.51],
        [50.32, 4.42, 4.32],
        [55.71, 3.04, 3.3],
        [56.48, 0.34, 0.52],
      ],
      skin,
      0.973,
      26,
    );
  } else if (koala) {
    const centre = (hip + neck) * 0.5;
    const depth = w * 0.84,
      height = (neck - hip) * 0.594;
    panel(
      torso,
      26,
      18,
      skin,
      (u, v) => {
        const a = u * Math.PI * 2,
          b = (0.999 - v * 0.998) * Math.PI;
        const y = Math.cos(b),
          r = Math.sin(b) * (1 - 0.155 * y);
        return [w * r * Math.sin(a), centre + y * height, depth * r * Math.cos(a)];
      },
      true,
    );
    torso.ell([0, centre + 0.28, depth * 0.65], [w * 0.687, height * 0.815, depth * 0.44], 0xf7eee6, {
      ...fine,
      seg: 20,
    });
    torso.ell([0, hip + 6.41, -12.61], [4.78, 4.43, 4.83], skin, fine);
    if (mum) {
      // Fold the scarf around the neck, with one corner over the tummy.
      const fold = (a: number, t: number, lift = 0): V3 => {
        const front = Math.cos(a);
        const fall = 8 * Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a), front)) * 0.88);
        return [
          (17.22 - 6.14 * t ** 2 + lift) * Math.sin(a),
          neck + 2.96 - (1 - t) * (10.22 + fall),
          (15.16 - 5.06 * t ** 2 + lift) * front + 0.95,
        ];
      };
      panel(torso, 40, 6, 0xaac74d, (u, v) => fold(u * Math.PI * 2, v), true);
      for (const edge of [0, 1]) {
        const line = Array.from({ length: 41 }, (_, i) => fold((i * Math.PI) / 20, edge));
        torso.sweep(
          line,
          line.map(() => 0.42),
          edge ? 0xb6d25a : 0x89a041,
          6,
        );
      }
      for (const d of [-1, 1]) {
        torso.ell([17.59, neck - 4.67 + d * 2.51, 2.99], [7.47, 2.39, 3.29], 0xa8c950, {
          ...fine,
          rot: [0.17, 0, d * 0.43],
        });
        for (const a of [0.23, 0.68]) {
          const t = a < 0.5 ? 0.34 : 0.63;
          panel(
            torso,
            14,
            3,
            0x698939,
            (u, v) => {
              const x = v * Math.sin(2 * Math.PI * u),
                y = v * Math.cos(2 * Math.PI * u);
              return fold(d * a + 0.12 * x, t + 0.127 * y + d * 0.096 * x, 0.19);
            },
            true,
          );
        }
      }
      torso.ell([16.25, neck - 4.22, 3.84], [3.77, 3.85, 3.47], 0x829c34, fine);
    }
  } else {
    const base = sula || coco ? 18.72 : 20.33;
    const fabric = profile(
      torso,
      [
        [base, 0.1, 0.1],
        [base + 0.51, w * 0.796, 11.28],
        [base + 2.57, w * 0.993, 12.88],
        [belly, w, 13.01],
        [shoulder - 1.51, w * 0.893, 12.51],
        [shoulder + 2.13, w * 0.797, 11.11],
        [neck, w * 0.56, 8.68],
        [neck + 1.71, 0.01, 0.01],
      ],
      cloth,
      0.896,
      26,
    );
    if (panda) {
      profile(
        torso,
        [
          [hip - 2.77, 0.01, 0.01],
          [hip - 2.31, 13.04, 10.49],
          [hip - 1.38, 16.6, 12.91],
          [hip + 1.92, 17.75, 13.75],
          [hip + 8.25, 17.33, 13.73],
          [hip + 9.01, 15.91, 12.66],
        ],
        gold,
        0.817,
        24,
      );
      panel(torso, 26, 4, 0xe39d19, (u, v) => fabric(hip + 8.28 + v * 1.42, u * Math.PI * 2, 0.886), true);
      torso.ell([0, neck - 1.13, 0], [12.6, 4.1, 10.28], skin, fine);
    }
    if (sula || coco) {
      const hem = coco ? 19.47 : 20.04,
        top = coco ? 32.45 : 34.61,
        skirt = coco ? 0x823763 : pink;
      const n = 32,
        pw = coco ? 17.04 : 19.72;
      for (const [base, hue] of [
        [hem - 1.69, coco ? 0x642450 : 0xfda35f],
        [hem, skirt],
      ] as const) {
        panel(
          torso,
          n,
          7,
          hue,
          (u, v) => {
            const a = u * Math.PI * 2,
              wave = (coco ? 1 : 0.36) * Math.sin(a * 10),
              len = pw * (1 - v) + w * v + 0.587 * wave * (1 - v);
            return [Math.sin(a) * len, base + (top - base) * v + 0.697 * wave * (1 - v), Math.cos(a) * len * 0.89];
          },
          true,
        );
      }
      torso.cyl([0, top, 0], w * 0.99, w * 1.014, 1.79, coco ? 0x76308d : 0xff9967, {
        ...fine,
        seg: 24,
        scl: [1, 1, 0.978],
      });
      if (coco) {
        // Pale T-shirt with her ladybird, framed by the cardigan.
        panel(torso, 18, 16, 0xf3e9fb, (u, v) => fabric(26.8 + v * 26, (u - 0.5) * (1.38 - 0.66 * v), 1.23));
        for (const d of [-1, 1])
          panel(torso, 14, 15, plum, (u, v) => fabric(24.26 + v * 29.49, d * (0.74 - 0.39 * v) + u - 0.5, 1.64));
        torso.ell([0, 40.8, 14.41], [4.32, 5.4, 1.13], 0x351e31, fine);
        for (const d of [-1, 1]) {
          torso.ell([d * 2.04, 39.91, 14.86], [1.892, 3.77, 1.22], 0xbc3463, fine);
          for (const y of [38.68, 41.35]) torso.ell([d * 2.07, y, 15.97], [0.53, 0.53, 0.2], ink, tiny);
          torso.ell([d * 1.03, 44.67, 15.29], [0.43, 0.43, 0.33], white, tiny);
        }
        for (const y of [36, 40.7, 45.4]) torso.ell(fabric(y, 0.447, 1.41), [1.12, 1.21, 1.14], 0x663061, tiny);
      } else {
        torso.ell([0, neck - 1.08, 7.66], [6.32, 4.36, 4.16], gold, fine);
        for (const d of [-1, 1]) {
          torso.ell([8.21 + d * 1.17, 26.72, 15.29 - d * 0.64], [1.24, 1.72, 0.64], 0xffb865, {
            ...tiny,
            rot: [0, d * 0.21, d * -0.46],
          });
          torso.ell([8.21 + d * 0.97, 24.44, 15.54 - d * 0.52], [0.92, 1.12, 0.62], 0xffbd7a, tiny);
        }
      }
    }
  }
  hips.ell([0, 3.58, 0], [w * 0.767, 6.44, 9.32], panda ? gold : cloth, fine);
  function arm(d: number) {
    const u = new Brush(),
      f = new Brush();
    const sleeve = sula ? gold : panda ? ink : cloth,
      hand = panda || flop ? ink : skin;
    const short = sula || panda;
    const fineArm = flop ? 1.8 : rad;
    const start = (flop ? 4.41 : koala ? 3.65 : 3.42) * -d;
    u.limb([start, 0.42, 0], [0, -upper, 0], fineArm * 0.98, fineArm * 0.926, coco ? plum : hand, fine);
    if (short || coco) {
      u.limb([start, 0.19, 0], [0, -upper * (coco ? 0.66 : 0.48), 0], rad + 1.26, rad + 0.992, sleeve, fine);
      u.cyl([0, -upper * (coco ? 0.844 : 0.69), 0], rad + 1.07, rad + 1.33, 1.88, shade(sleeve, 0.84), fine);
    }
    f.limb([0, 0.28, 0], [0, -fore, 0], fineArm * 0.938, fineArm * (flop ? 1.41 : 1.012), hand, fine);
    if (coco) f.limb([0, 0.46, 0], [0, -fore * 0.67, 0], rad + 0.87, rad + 0.48, plum, fine);
    f.ell([0, -fore, 0], [fineArm * 1.124, fineArm * 1.236, fineArm * 1.092], hand, fine);
    if (!flop && id !== 'koala') {
      f.ell(
        [-d * fineArm * 0.692, -fore + 0.52, fineArm * 0.611],
        [fineArm * 0.626, fineArm * 0.764, fineArm * 0.615],
        hand,
        tiny,
      );
      for (const n of [-1, 0, 1])
        f.ell(
          [0.11, -fore - fineArm * 0.796 + Math.abs(n) * 0.41, n * fineArm * 0.63],
          [fineArm * 0.807, fineArm * 0.54, fineArm * 0.47],
          hand,
          tiny,
        );
    }
    return [part('sleeve', u), part('hand', f)];
  }
  function leg(d: number) {
    const a = new Brush(),
      b = new Brush(),
      f = new Brush();
    const plain = koala || flop,
      colour = flop || panda ? ink : sula ? 0x374466 : skin;
    const r = flop ? 2.41 : id === 'koala' ? 7.32 : koala ? 6.29 : sula ? 5.97 : 4.01;
    a.limb([0, 0.4, 0], [0, -thigh, 0], r * 1.053, r, colour, fine);
    b.limb([0, 0, 0], [0, -shin, 0], r, r * 0.98, colour, { ...fine, caps: false });
    if (panda) {
      a.limb([0, 3.71, 0], [0, -thigh * 0.49, 0], 8.38, 8.11, gold, fine);
      a.cyl([0, -thigh * 0.76, 0], 8.57, 8.57, 4.13, gold, fine);
      a.cyl([0, -thigh * 0.76 + 1.74, 0], 8.66, 8.66, 0.61, 0xdd951c, fine);
    }
    if (coco) {
      for (const i of [0, 1, 2]) b.cyl([0, -shin * (0.096 + i * 0.431), 0], r * 1.089, r * 1.108, 1.83, lace, fine);
    }
    if (flop) f.ell([d * 1.44, -1.61, 1.76], [5.33, 1.56, 3.97], ink, fine);
    else if (plain) {
      f.ell([0, -0.136, 1.64], [r * 1.1, ankle - 0.132, r * 1.33], colour, fine);
      if (mum || joey)
        for (const i of [-1, 0, 1])
          f.ell([i * 3.44, -1.41, 7.09 - Math.abs(i) * 0.631], [2.81, 2.47, 3.45], skin, tiny);
    } else {
      const c = coco ? 0xc5588e : sula ? 0xffde83 : ink;
      f.box([0, -4.26, 1.63], [13.9, 3.77, 18.8], 1.97, panda || coco ? white : 0xf5b855, fine);
      f.ell([0, -1.46, 1.73], [7.14, 4.47, 9.21], c, fine);
      f.cyl([0, 0.55, 0], 6.06, 6.72, 3.14, c, fine);
      if (coco || panda) {
        if (coco) f.ell([0, -1.77, 6.22], [6.31, 3.35, 5.26], white, fine);
        for (let i = 0; i < 3; i++)
          f.limb(
            [-3.38, 2.57 - 0.42 * i, 3.81 + 1.38 * i],
            [3.38, 2.67 - 0.48 * i, 3.81 + 1.38 * i],
            0.39,
            0.39,
            cream,
            tiny,
          );
      }
    }
    return [part('thigh', a), part('shin', b), part('foot', f)];
  }
  const [uArmL, fArmL] = arm(1),
    [uArmR, fArmR] = arm(-1);
  const [thighL, shinL, footL] = leg(1),
    [thighR, shinR, footR] = leg(-1);
  return {
    dims: {
      height: scale * 100,
      hipY: hip * scale,
      waistY: (waist - hip) * scale,
      neckY: (neck - waist) * scale,
      shX: shX * scale,
      shY: (shoulder - waist) * scale,
      arm1: upper * scale,
      arm2: fore * scale,
      L1: thigh * scale,
      L2: shin * scale,
      ankle: ankle * scale,
      legX: legX * scale,
      eyeY: eyeY * scale,
      mouthY: jaw * scale,
      faceZ: face * scale,
      topY: (100 - neck) * scale,
    },
    hips: part('hips', hips),
    torso: part('torso', torso, [0, waist, 0]),
    head: part('head', head),
    eyes: part('eyes', eyes),
    lids: part('lids', lids),
    mouth: part('mouth', mouth),
    voice: grin ? undefined : part('speech', voice),
    brows: null,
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
    eyeAt: [0, eyeY * scale, 0],
    mouthAt: [0, jaw * scale, lipZ * scale],
    browAt: [0, (eyeY + 6.71) * scale, 0],
    gait: joey ? 2.07 : 1.87,
    stride: 0.902,
    energy: mum ? 0.891 : 1.029,
    headScale: 1,
    wideWave: koala || sula,
    armOut: flop ? 0.49 : id === 'koala' ? 0.451 : mum ? 0.226 : koala ? 0.36 : 0.289,
    armFwd: 0,
    hunch: 0,
    seed: (hash32(id) % 1000) / 1000,
    hq: true,
    tools: true,
    chains: [],
  };
}
