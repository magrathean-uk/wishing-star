// The four dog turns share a blunt, straight-sided profile, with a different
// mask, muzzle, eyebrow line, coat and tail on each member of the family.
import type { BipedParts } from './biped.ts';
import { MeshBuilder as Brush, hash32, type V3 } from './kit.ts';
import { panel, patch, piece, profile } from './pattern.ts';
import { heightFor } from './roster.ts';

const coats = {
  bluey: {
    extra: 0,
    fur: 0x80abe0,
    mask: 0x3a3858,
    mitt: 0xd2e9fa,
    chest: 0xd9ebed,
    chin: 0xffda99,
    iris: 0x211c2d,
    nose: 0x28243d,
    tip: 0x353452,
    stripe: 0x80abe0,
  },
  bandit: {
    extra: 29,
    fur: 0x82a7db,
    mask: 0x35334f,
    mitt: 0xd3e8f4,
    chest: 0xe7eff2,
    chin: 0xffd991,
    iris: 0x191627,
    nose: 0x2b273b,
    tip: 0x383851,
    stripe: 0x35334f,
  },
  bingo: {
    extra: -5,
    fur: 0xff9b57,
    mask: 0xbd552a,
    mitt: 0xffe7c5,
    chest: 0xffe9c2,
    chin: 0xffe8b9,
    iris: 0x2a1d1c,
    nose: 0x562e25,
    tip: 0xffe9c1,
    stripe: 0xffe7bc,
  },
  chilli: {
    extra: 27,
    fur: 0xf49a5b,
    mask: 0x9b4b29,
    mitt: 0xffe5c3,
    chest: 0xffebca,
    chin: 0xffeac6,
    iris: 0x2e211f,
    nose: 0x592e22,
    tip: 0xffe7bc,
    stripe: 0xffebc9,
  },
};
const fine = { mot: 0, seg: 12, ao: 0.1 };
const silk = { mot: 0, seg: 16, ao: 0.09 };
export function heelerParts(id: string): BipedParts | null {
  if (!Object.hasOwn(coats, id)) return null;
  const c = coats[id as keyof typeof coats],
    dad = id === 'bandit',
    mum = id === 'chilli',
    blue = id === 'bluey';
  const adult = dad || mum;
  const ink = dad || blue ? 0x1d1b2f : 0x381f1a;
  const extra = c.extra,
    headBase = 68 + extra,
    base = 34 + extra * 0.27,
    shoulder = 56 + extra * 0.79;
  const height = 140 + extra,
    hip = base,
    waist = base + 4,
    arm1 = (shoulder - (base + 1)) * 0.54,
    arm2 = shoulder - base - arm1 + 1;
  const ankle = 7,
    L1 = (hip - ankle) * 0.5,
    L2 = hip - ankle - L1;
  const s = heightFor(id, 'biped') / height;
  const normal = (name: string, b: Brush, offset: V3 = [0, 0, 0]) => piece(b, id + '.' + name, s, offset);
  const head = new Brush(),
    eyes = new Brush(),
    mouth = new Brush(),
    brows = new Brush(),
    lids = new Brush(),
    torso = new Brush();
  const headW = dad ? 30.8 : mum ? 28.9 : 28.4,
    bodyW = dad ? 29.4 : mum ? 27.1 : 25.6,
    bodyZ = dad ? 23 : 20.5;
  const spine = profile(
    torso,
    [
      [base - 6, 0.01, 0.01],
      [base - 5.6, bodyW * 0.67, bodyZ * 0.65],
      [base - 4.65, bodyW * 0.89, bodyZ * 0.85],
      [base - 2, bodyW * 0.982, bodyZ * 0.96],
      [base + 2.1, bodyW, bodyZ],
      [shoulder - 8, bodyW - 0.36, bodyZ - 0.34],
      [shoulder + 1, bodyW - 1.22, bodyZ - 0.48],
      [headBase - 2, headW - 1.31, 21.79],
      [headBase + 5, headW - 0.82, 21.87],
      [headBase + 10, headW - 3.2, 19.55],
      [headBase + 12, 0.001, 0.001],
    ],
    c.fur,
    0.72,
    28,
  );
  const bellyTop = headBase - 8 + (adult ? 2 : 0),
    bellyBottom = base - 5.45;
  patch(torso, spine, c.chest, 0, 0.715, (bellyBottom + bellyTop) * 0.5, (bellyTop - bellyBottom) * 0.5, 0.64, 0.68);
  if (blue) patch(torso, spine, c.mask, Math.PI, 0.39, 50, 11.2, 1, 0.58);
  for (const dir of [-1, 1]) {
    if (!blue) patch(torso, spine, c.mask, dir * 1.665, 0.46, shoulder - 2, adult ? 13.4 : 8.9, 0.94, 0.61);
    if (dad || mum) {
      patch(torso, spine, mum ? c.mitt : c.fur, dir * 1.9, 0.104, shoulder - 2, 3.5, 1, 0.94);
      if (dad) patch(torso, spine, c.fur, dir * 1.62, 0.078, shoulder + 4.3, 2.8, 0.96, 0.94);
    }
  }
  // A broad forehead curves into the dark eye patches and carries the stripe
  // over the crown. Keep the lower jaw inside the ruff during a deep head turn.
  const skull = profile(
    head,
    [
      [-6, 0.01, 0.01],
      [-5, headW * 0.69, 16.7],
      [-3.5, headW * 0.867, 20.52],
      [0, headW * 0.955, 21.64],
      [6, headW - 0.32, 22.26],
      [13, headW, 22.8],
      [29, headW, 22.8],
      [36, headW - 0.49, 22.3],
      [41, headW - 2.07, 21.1],
      [44.5, headW - 5.1, 18.6],
      [47, headW - 10.2, 15.5],
      [48, headW - 15.4, 10.8],
      [48.7, 0.01, 0.01],
    ],
    c.fur,
    0.71,
    32,
  );
  {
    // Fit all four adjoining panels to the same upper skin. Its offset moves
    // from radial on the face to vertical at the crown so it cannot sink in.
    function surface(t: number, v: number): V3 {
      const f = Math.abs(Math.cos(t));
      const side = Math.abs(Math.sin(t));
      const bottom = dad ? 1.91 + 1.9 * side : 4.16 + 5.84 * f - 1.8 * side + 3.65 * Math.max(0, Math.cos(t));
      const y = bottom + (48.7 - bottom) * (1 - (1 - v) ** 1.7);
      const lift = Math.max(0, Math.min(1, (y - 35) / 11));
      const [x, a, z] = skull(y, t, 0.52 * (1 - lift));
      return [x, a + 0.6 * lift, z];
    }
    const gap = (v: number) => 0.163 + 0.051 * Math.max(0, (0.076 - v) / 0.076) + 0.19 * v ** 2;
    for (const d of [-1, 1]) {
      panel(head, 21, 16, c.mask, (u, v) => {
        const a = d < 0 ? 1 - u : u;
        return surface(d * (gap(v) + a * (Math.PI - 2 * gap(v))), v);
      });
    }
    for (const t of [0, Math.PI]) {
      panel(head, 10, 16, c.stripe, (u, v) => surface(t + (2 * u - 1) * gap(v), v));
    }
  }
  // Padded triangular ears with inset pale panels.
  const inside = dad || blue ? 0xffde97 : 0xffddae;
  for (const d of [-1, 1]) {
    const ear = profile(
      head,
      [
        [32, 0.01, 0.01, 13.5 * d, -4],
        [35, 13.98, 7.85, 13.85 * d, -3.66],
        [40.2, 13.15, 7.9, 14.2 * d, -3.4],
        [47.65, 11.32, 7.55, 14.8 * d, -3.87],
        [55.5, 8.5, 6.62, 15.2 * d, -4.91],
        [63.5, 5.4, 5.32, 15.4 * d, -5.5],
        [69.7, 2.9, 3.43, 15.69 * d, -5.97],
        [71.54, 1.8, 2.06, 15.7 * d, -6.02],
        [72, 0.01, 0.01, 15.7 * d, -6.17],
      ],
      c.mask,
      0.91,
      16,
    );
    panel(head, 10, 9, inside, (u, v) =>
      ear(43.1 + 20.54 * v, (2 * u - 1) * (0.886 - 0.242 * v - 0.53 * v ** 6), 0.41),
    );
  }
  // The ovals bulge just beyond the mask so they read in profile too.
  const eye = dad ? 23.65 : 24.6,
    eyeZ = 22.36,
    sep = dad ? 11.08 : 10.93,
    ry = dad ? 12.86 : 13.33;
  const browY = dad ? 42.6 : 43.26;
  for (const d of [-1, 1]) {
    const x = sep * d,
      tw = d * 0.169;
    eyes.ell([x, 0, -0.62], [10.36, ry + 0.58, 5.62], ink, { ...silk, seg: 24, rot: [0, tw, 0] });
    eyes.ell([x, 0, 0.69], [9.85, ry, 5.79], 0xfffefd, { ...silk, seg: 24, rot: [0, tw, 0] });
    const pupil = x - d * 2.63;
    eyes.ell([pupil, -0.54, 6.12], [3.12, 5.67, 1.56], c.iris, fine);
    eyes.ell([pupil - 0.86, 2.1, 7.54], [0.73, 1.14, 0.37], 0xfffcfa, { ...fine, seg: 7 });
    if (dad) {
      // Father's half-lidded gaze.
      panel(eyes, 14, 8, c.fur, (u, v) => {
        const lat = 0.345 + (Math.PI / 2 - 0.345) * v,
          t = (u - 0.5) * Math.PI;
        const r = Math.cos(lat),
          dx = 10.25 * Math.sin(t) * r;
        return [x + dx, (ry + 0.6) * Math.sin(lat), 0.7 + 6.05 * r * Math.cos(t) - 0.14 * dx * d];
      });
    }
    if (mum)
      for (const k of [0, 1]) {
        eyes.sweep(
          [
            [x + d * 8.5, 3.8 + k * 3, 1.85],
            [x + d * (11.7 - 0.8 * k), 5.15 + k * 3.54, 1.56],
            [x + d * (13.55 - 0.81 * k), 7.9 + 3.6 * k, 1.01],
          ],
          [0.71, 0.66, 0.13],
          ink,
          6,
        );
      }
    lids.sweep(
      [
        [x - 8, 1.94, -0.7 + 1.87 * d],
        [x - 4, -0.45, 0.89 + 0.66 * d],
        [x, -1.59, 1.2],
        [x + 4, -1.2, 0.89 - 0.66 * d],
        [x + 8, 1.12, -0.7 - 1.87 * d],
      ],
      [0.37, 0.91, 1, 0.96, 0.37],
      ink,
      6,
    );
    const arc: V3 = [-0.14, 0.16 * d, -0.365 * d];
    brows.ell([d * 13.1, 0, 0], [8.77, 4.79, 3.17], ink, { ...fine, rot: arc });
    brows.ell([d * 13.1, 0.08, 1.11], [8.5, 4.48, 3.51], c.chin, { ...fine, rot: arc });
  }
  // Raised cheek flowing into a forward-projecting muzzle. Position the smile
  // *on* the cheek, leaving the open lower lip free for conversation.
  const snout = profile(
    head,
    [
      [-3.75, 0.01, 0.01, 0, 29],
      [-3.2, 7.5, 7.9, 0, 29],
      [-1, 12.54, 11.3, 0, 29],
      [2.4, 15.82, 14, 0, 28.3],
      [6.8, 16.33, 14.7, 0, 28.44],
      [10.4, 14.96, 14.98, 0, 28.68],
      [13, 11.06, 13.11, 0, 30.02],
      [14.53, 5.58, 6.02, 0, 36.24],
      [14.69, 0.01, 0.01, 0, 37.3],
    ],
    c.chin,
    0.88,
    22,
  );
  profile(
    head,
    [
      [9.65, 0.04, 0.04, 0, 43],
      [10.33, 2.44, 2.33, 0, 43.4],
      [12.24, 4.17, 3.22, 0, 43.6],
      [15.94, 6.96, 4.41, 0, 43.3],
      [18.74, 7.78, 4.14, 0, 42.61],
      [20.01, 6.85, 3.81, 0, 42.41],
      [20.83, 4.45, 2.87, 0, 42.31],
      [20.96, 0.03, 0.03, 0, 42.07],
    ],
    c.nose,
    0.78,
    15,
  );
  head.ell([-1.84, 18.83, 46.35], [3.85, 1.78, 0.573], dad || blue ? 0x77758a : 0xab8876, {
    ...fine,
    rot: [-0.207, -0.17, 0.02],
  });
  const smile: V3[] = [];
  for (let i = -5; i <= 5; i++) {
    const f = i / 5;
    smile.push(snout(2.12 + 5.22 * f * f, 1.07 * f, 0.293));
  }
  head.sweep(smile, [0.41, 0.63, 0.69, 0.74, 0.78, 0.79, 0.77, 0.74, 0.69, 0.63, 0.41], ink, 6);
  for (const d of [-1, 1]) {
    head.sweep(
      [snout(5.83, d * 1.195, 0.32), snout(7.18, d * 1.076, 0.32), snout(7.32, d * 0.971, 0.32)],
      [0.32, 0.66, 0.24],
      ink,
      6,
    );
  }
  const mouthZ = 42.6;
  mouth.ell([0, 0, 0.04], [6.05, 3.67, 0.62], 0x461e27, { ...fine, rot: [-0.18, 0, 0] });
  mouth.ell([0, -1.5, 0.45], [3.89, 1.73, 0.52], 0xff9089, { ...fine, rot: [-0.18, 0, 0] });
  if (dad) {
    for (let i = -6; i <= 6; i++) {
      const centre = Math.abs(i) < 3,
        y = centre ? (i % 2 === 0 ? 7.4 : 6.04) : i % 2 === 0 ? 0.22 : -0.4,
        angle = (centre ? 0.246 : 0.172) * i;
      head.limb(snout(y - 0.58, angle - 0.018, 0.38), snout(y + 0.75, angle + 0.018, 0.38), 0.31, 0.4, ink, { seg: 5 });
    }
  }
  const tail = new Brush();
  const root: V3 = [-5, 2.06, -bodyZ + 3.31];
  const joint: V3 = [-14, -10, -14.6];
  tail.sweep(
    [[0, 0, 0], [-4, -5.91, -6.2], [-9, -9.3, -11.8], joint, [-17, -10.4, -16.6]],
    [5.91, 8.97, 9.21, 9.25, 7.93],
    c.fur,
    11,
  );
  tail.sweep(
    [joint, [-19.31, -10.55, -17.4], [-27.5, -11.39, -19.42], [-33.26, -11.32, -20.7]],
    [9.38, 9.35, 8.7, 5.17],
    c.tip,
    11,
  );
  for (const [a, y, r] of [
    [-36.9, -14.78, 4.86],
    [-35.37, -8.45, 4.03],
    [-32.3, -17.5, 3.51],
  ]) {
    tail.ell([a * 0.919, y, -20.25], [r * 1.45, r, r], c.tip, fine);
  }
  const arm = new Brush(),
    forearm = new Brush(),
    thigh = new Brush(),
    shin = new Brush(),
    foot = new Brush();
  const f = adult ? 5.5 : 5.36;
  // Overlap the rounded arm segments at both ends. The paw wraps around the
  // tool grip at the end of the forearm in every animation.
  arm.limb([0, -0.46, 0], [0, -arm1, 0], f + 0.39, f, c.fur, { seg: 12 });
  arm.ell([0, -0.74, 0], [f + 1.5, 7.3, f + 1.5], c.mask, { ...fine, seg: 16 });
  if (mum || dad) arm.ell([0, -0.08, 6.27], [2.59, 3.35, 0.879], mum ? c.mitt : c.fur, fine);
  forearm.limb([0, 0, 0], [0, -arm2 * 0.75, 0], f, f + 0.26, c.fur, { seg: 12 });
  forearm.cyl([0, -arm2 * 0.754, 0], f + 0.31, f + 0.49, arm2 * 0.57, c.mitt, fine);
  forearm.ell([0, -arm2 + 0.4, 0], [f + 0.61, 5.61, 6.32], c.mitt, fine);
  for (const d of [-1, 0, 1]) {
    forearm.ell([3.57 * d, -arm2 - 2.72 + 0.65 * Math.abs(d), 1.35], [2.58, 3.82, 4.61], c.mitt, { seg: 9 });
  }
  const r = adult ? 7.37 : 7.09;
  thigh.limb([0, 0, 0], [0, -L1, 0], r + 0.52, r, c.fur, { seg: 12 });
  shin.limb([0, 0, 0], [0, -L2 * 0.83, 0], r, r - 0.2, c.fur, { seg: 12 });
  shin.cyl([0, -L2 * 0.83, 0], r + 0.16, r + 0.22, L2 * 0.58, c.mitt, fine);
  foot.ell([0, -1.23, 1.45], [r + 0.89, 5.81, 9.38], c.mitt, fine);
  for (const d of [-1, 0, 1]) {
    foot.ell([4.78 * d, -2.69, 7.09 - 0.68 * Math.abs(d)], [3.79, 4.31, 4.52], c.mitt, fine);
  }
  const h = normal('upper', arm),
    j = normal('forearm', forearm),
    k = normal('thigh', thigh),
    l = normal('shin', shin),
    p = normal('paw', foot);
  const seed = (hash32(id) % 1000) / 1000;
  return {
    dims: {
      height: s * height,
      hipY: hip * s,
      ankle: ankle * s,
      L1: L1 * s,
      L2: L2 * s,
      legX: (dad ? 10.85 : 10.13) * s,
      shX: (bodyW + 2.38) * s,
      waistY: (waist - hip) * s,
      shY: (shoulder - waist) * s,
      neckY: (headBase - waist) * s,
      arm1: arm1 * s,
      arm2: arm2 * s,
      eyeY: eye * s,
      mouthY: 2.13 * s,
      faceZ: eyeZ * s,
      topY: 72 * s,
    },
    torso: normal('chest', torso, [0, waist, 0]),
    hips: {},
    head: normal('face', head),
    eyes: normal('eyes', eyes),
    mouth: normal('lip', mouth),
    lids: normal('lids', lids),
    brows: normal('brows', brows),
    eyeAt: [0, eye * s, eyeZ * s],
    mouthAt: [0, 2.13 * s, mouthZ * s],
    browAt: [0, browY * s, 19.28 * s],
    uArmL: h,
    uArmR: h,
    fArmL: j,
    fArmR: j,
    thighL: k,
    thighR: k,
    shinL: l,
    shinR: l,
    footL: p,
    footR: p,
    chains: [
      {
        name: 'wag',
        parent: 'hips',
        at: [root[0] * s, root[1] * s, root[2] * s],
        segs: [{ part: normal('tail', tail), len: 27 * s }],
        base: [0, 0],
        sway: 0.139,
        stream: 0.24,
        wind: 0.026,
        freq: adult ? 3.1 : 5.13,
        phase: seed,
        side: -1,
        axis: 2,
      },
    ],
    gait: adult ? 1.81 : 2.15,
    stride: 1.02,
    energy: adult ? 0.92 : 1.12,
    headScale: 1,
    armFwd: 0,
    armOut: 0.063,
    hunch: 0,
    seed,
    hq: true,
    tools: true,
  };
}
