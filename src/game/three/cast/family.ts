// School, family, Post Office and band. The drawing is measured from the
// soles, in a common unit grid. Cut the garments at the original rig pivots.
import type { BipedParts, ChainDef } from './biped.ts';
import { eyeY, face, faceZ, hairdo, smileY } from './hair.ts';
import { MeshBuilder as Brush, mix, shade, hash32, type V3 } from './kit.ts';
import { piece, profile, patch, panel } from './pattern.ts';
import { heightFor } from './roster.ts';
const cream = 0xffefd5,
  blue = 0x21325b,
  coffee = 0x5a372a,
  black = 0x32222a;
const white = 0xfffbf2,
  scarlet = 0xdf3021,
  brass = 0xf6b838,
  denim = 0x426994;
const child = 0xffc59b,
  peach = 0xf8b682,
  graham = 0xd88954;
const paint = {
  ellie: [child, 0xd43320, 0xeb2937, 0x3c689d, white],
  mum: [child, 0x443431, 0xffdfb9, denim, white],
  dad: [child, 0x513933, 0xffdfad, 0x81513b, coffee],
  grandad: [child, 0xfff4e4, 0xf9ce98, denim, coffee],
  grandad_xmas: [child, 0xfff4e4, 0xf9ce98, denim, coffee],
  granny: [child, 0xe8cfb9, 0xffe1bc, 0x805237, coffee],
  nanny: [child, 0x794936, 0xb27eaa, 0x805140, coffee],
  aunty: [child, 0x472c27, cream, 0x283f7c, 0x614232],
  teacher: [child, 0x91492e, 0xb174a7, 0x3e405e, white],
  sam: [peach, 0x302725, blue, 0x594d4b, 0x422c24],
  robin: [child, 0x43302a, blue, 0x685056, 0x523329],
  alex: [0xf2ab76, 0x824329, 0x1f2f64, 0x212f60, 0x4c3029],
  charlie: [graham, 0x3e2b27, blue, 0x624e4e, 0x573629],
  rumi: [child, 0x972f80, black, 0x2d1e26, black],
  mira: [child, 0x97141e, black, 0x2d2022, black],
  zoey: [child, 0x4d3126, black, 0x362523, white],
} satisfies Record<string, number[]>;
const fine = { seg: 12, mot: 0.014, ao: 0.13 };
const stitch = { seg: 7, mot: 0.036, ao: 0.18 };
function button(b: Brush, at: V3, r: number, col: number) {
  b.ell(at, [r, r, 0.6 * r], col, { seg: 8, ao: 0.16, mot: 0.01 });
}
function bow(b: Brush, x: number, y: number, z: number, tone: number, size = 1) {
  for (const d of [-1, 1]) {
    b.ell([x + 3.68 * size * d, y, z], [4.05 * size, 2.75 * size, 1.47 * size], tone, {
      ...fine,
      rot: [0, 0, d * 0.37],
    });
    b.blade([x, y, z], [x + d * 3.65 * size, y - 7.42 * size, z + 1], 1.41 * size, 1.19 * size, tone, { seg: 8 });
  }
  button(b, [x, y, z + 1], 2.1 * size, shade(tone, 0.84));
}
export function familyParts(id: string): BipedParts | null {
  if (!Object.hasOwn(paint, id)) return null;
  const [skin, hair, shirt, trousers, shoe] = paint[id as keyof typeof paint];
  const grand = id.startsWith('grandad'),
    granny = id === 'granny',
    dad = id === 'dad',
    mum = id === 'mum',
    teacher = id === 'teacher',
    nanny = id === 'nanny',
    aunty = id === 'aunty';
  const alex = id === 'alex',
    ellie = id === 'ellie',
    sam = id === 'sam',
    school = sam || alex || id === 'robin' || id === 'charlie';
  const rumi = id === 'rumi',
    mira = id === 'mira',
    zoey = id === 'zoey',
    band = rumi || mira || zoey;
  const adult = grand || granny || dad || mum || teacher || nanny || aunty;
  const vest = dad || grand || granny || aunty;
  const ankle = 8,
    hip = aunty ? 44 : adult ? 54 : band ? 59 : 53,
    waist = hip + 3.7,
    neck = aunty ? 85 : adult ? 103 : band ? 99 : 88.5;
  const headH = id === 'grandad_xmas' ? 67.57 : mira ? 63.79 : zoey ? 57.52 : 56.46;
  const h = neck + headH,
    scale = heightFor(id === 'grandad_xmas' ? 'grandad' : id, 'biped') / h;
  const sh = neck - (adult ? 11.12 : 9.47);
  const forearm = (sh - hip + 9.83) * 0.506,
    upper = sh - hip + 9.83 - forearm;
  const thighL = (hip - ankle) * 0.498,
    lowerL = hip - ankle - thighL;
  const thick = dad || grand || aunty;
  const waistW = aunty ? 24.8 : thick ? 20.17 : granny || nanny || teacher ? 18.06 : band ? 13.61 : 15.32;
  const depth = waistW * 0.718,
    shoulderW = waistW + 3.39,
    legX = thick ? 10.31 : adult ? 8.89 : 7.88;
  const width = thick ? 6.43 : adult ? 5.61 : 4.72;
  const head = new Brush(),
    eyes = new Brush(),
    lids = new Brush(),
    brows = new Brush(),
    mouth = new Brush(),
    voice = new Brush(),
    torso = new Brush(),
    hips = new Brush();
  const chains: ChainDef[] = [];
  const part = (name: string, b: Brush, origin: V3 = [0, 0, 0]) => piece(b, id + '.' + name, scale, origin);
  const lip = face(id, head, eyes, brows, lids, mouth, voice, skin, hair, scale);
  hairdo(id, head, hair, chains, scale);
  torso.cyl([0, neck - 1, 0], 6.44, 6.28, 15.87, shade(skin, 0.86), fine);
  const shirtBase = waist - (ellie ? 2.97 : band ? 1.28 : 6.07);
  const cloth = profile(
    torso,
    [
      [shirtBase, 0.01, 0.01],
      [shirtBase + 0.16, waistW * 0.921, depth * 0.932],
      [shirtBase + 0.99, waistW * 1.069, depth * 1.036],
      [shirtBase + 4.32, waistW * 1.046, depth * 1.027],
      [waist + 9, waistW * 0.98, depth],
      [sh - 7, waistW * 0.959, depth],
      [sh, waistW + 0.69, depth * 0.94],
      [sh + 3.28, waistW - 0.51, depth * 0.852],
      [neck - 3.71, 10.86, 7.41],
      [neck - 3.21, 6.43, 6.1],
      [neck - 3, 0.01, 0.01],
    ],
    shirt,
    0.819,
  );
  const shadeShirt = shade(shirt, 0.84);
  const seam = (y: number, col: number, h = 0.38, extra = 0.28) => {
    panel(torso, 24, 2, col, (u, v) => cloth(y + v * h, u * Math.PI * 2, extra), true);
  };
  seam(shirtBase + 1.45, shadeShirt, 0.62);
  if (!mum)
    torso.cyl(
      [0, neck - 3.44, 0],
      8.29,
      10.6,
      3.11,
      ellie ? shade(shirt, 0.816) : school || vest ? white : shirt,
      fine,
    );
  if (ellie) {
    // Ribbed crew neck, sewn tee hem, little pocket tacks and jeans fly.
    torso.cyl([0, neck - 2.6, 0], 8.74, 10.9, 2.52, shirt, fine);
    seam(shirtBase + 2.43, 0xff6966, 0.31, 0.32);
    hips.limb([0, -5.66, 10.26], [0, 1.21, 10.47], 0.427, 0.396, 0x233e5e, stitch);
    button(hips, [0, 0.21, 10.78], 1.35, 0xeaae64);
    for (const d of [-1, 1]) {
      hips.sweep(
        [
          [d * 7.69, 1.94, 10.21],
          [d * 9.28, -2.53, 9.95],
          [d * 14.06, -4.13, 8.14],
        ],
        [0.38, 0.44, 0.36],
        0x244575,
        6,
      );
      hips.box([d * 7.18, -2.86, -10.09], [9.81, 7.43, 1.69], 1.37, 0x436a99, { ...fine, rot: [0, -d * 0.252, 0] });
      hips.sweep(
        [
          [d * 3.64, -2.85, -11.96],
          [d * 7.13, -4.57, -11.26],
          [d * 11.14, -2.86, -10.38],
        ],
        [0.31, 0.39, 0.26],
        0xe0aa74,
        6,
      );
    }
  }
  if (mum) {
    const knit = 0xf7c98d;
    torso.cyl([0, neck - 3.43, 0], 9.37, 11.21, 6.52, knit, fine);
    for (let i = 0; i < 22; i++) {
      const t = (Math.PI * i) / 11,
        a = Math.sin(t),
        z = Math.cos(t);
      torso.limb([10.92 * a, neck - 5.87, z * 10.92], [9.71 * a, neck - 0.42, 9.71 * z], 0.95, 0.87, shirt, stitch);
      torso.limb(cloth(shirtBase + 1.53, t, 0.43), cloth(shirtBase + 5.1, t, 0.47), 0.694, 0.735, knit, stitch);
    }
    seam(shirtBase + 5.5, shadeShirt, 1.14);
  }
  if (school) {
    if (alex) seam(shirtBase + 3.11, brass, 1.95);
    for (const d of [-1, 1]) {
      torso.ell([d * 4.36, sh + 1.16, depth * 0.91], [4.96, 4.68, 1.31], white, {
        ...fine,
        rot: [0, d * 0.23, -d * 0.45],
      });
      if (sam || alex) {
        torso.sweep(
          [cloth(sh - 5.03, 0, 0.65), cloth(sh - 0.12, d * 0.31, 0.69), cloth(sh + 3.57, d * 0.644, 0.81)],
          [0.91, 1.25, 0.78],
          alex ? brass : shade(blue, 1.356),
          7,
        );
      }
    }
    if (sam || alex) {
      torso.box([0, sh + 0.5, depth + 1], [3.56, 6.69, 1.96], 1.31, sam ? 0x9f3519 : 0xd68a31);
      torso.limb([-1.79, sh + 1, depth + 2.18], [1.68, sh + 2.09, depth + 2.14], 0.58, 0.52, brass, stitch);
    } else bow(torso, 0, sh - 0.53, depth + 1.58, scarlet, 0.862);
  }
  // The upper half of the trousers tucks underneath the shirt.
  hips.box([0, -0.87, 0], [Math.min(legX * 2 + 14.52, waistW * 1.875), 11.25, depth * 1.837], 5.41, trousers, {
    ...fine,
    seg: 4,
  });
  if (vest || teacher || nanny || band)
    costume(id, torso, hips, cloth, neck, waist, sh, depth, waistW, shirt, trousers);
  const skirt = (school && !sam) || granny || grand || nanny || aunty;
  const skirtLen = aunty ? 32 : grand || granny ? 28 : nanny ? 26 : 19.46;
  if (skirt) {
    const cloth = granny ? 0x597630 : grand ? 0x995333 : trousers;
    const pleat = school ? 1.41 : 0.28;
    const hem = skirtLen;
    for (let i = 0; i < (school ? 14 : 1); i++) {
      panel(
        hips,
        school ? 4 : 24,
        5,
        shade(cloth, school && i % 2 ? 0.881 : 1),
        (u, v) => {
          const t = 2 * Math.PI * (school ? (i + u) / 14 : u);
          const wide = waistW * (1.304 - 0.277 * v) + Math.sin(u * Math.PI) * pleat;
          return [wide * Math.sin(t), -hem + v * (hem + 1.5), wide * 0.806 * Math.cos(t)];
        },
        !school,
      );
    }
    hips.cyl([0, -hem, 0], waistW * 1.311, waistW * 1.283, 1.22, shade(cloth, 0.802), { scl: [1, 1, 0.82], seg: 22 });
    if (granny || grand) apron(hips, waistW, skirtLen, cloth, granny);
  }
  function arm(d: number) {
    const a = new Brush(),
      f = new Brush(),
      sleeve = ellie || vest ? upper * 0.66 : upper;
    const hand = granny ? 0x607738 : skin;
    const edge = alex || band ? brass : mum ? 0xf0c28a : vest ? 0xf3bf7c : shadeShirt;
    if (!mira) {
      a.ell([0, -0.64, 0], [width + 1.53, width + 1.59, width + 1.36], shirt, fine);
      a.cyl([0, -sleeve * 0.497, 0], width + 1.45, width + 1.17, sleeve * 1.008, shirt, fine);
      a.cyl([0, -sleeve + 0.857, 0], width + 1.49, width + 1.83, ellie ? 1.81 : 3.45, edge, fine);
    }
    const bare = ellie || vest || mira;
    a.limb([0, 0, 0], [0, -upper, 0], bare && mira ? width : width - 0.37, width - 0.342, bare ? skin : shirt, fine);
    f.limb([0, 0, 0], [0, -forearm, 0], width - 0.27, width - 0.862, skin, fine);
    if (!bare) {
      f.limb([0, 0, 0], [0, -forearm + 5.81, 0], width + 0.92, width + 0.952, shirt, fine);
      f.cyl([0, -forearm + 5.32, 0], width + 1.13, width + 0.96, 3.68, edge, fine);
    }
    if (band) {
      for (let i = 0; i < 2; i++)
        f.cyl([0, -forearm + 3.29 + i * 3.73, 0], width + 1.26, width + 1.24, 1.83, brass, fine);
    }
    f.ell([0, -forearm, 0], [width, width + 1.34, width + 0.62], hand, fine);
    f.ell([-d * (width * 0.61), -forearm + 0.57, width * 0.67], [width * 0.54, width * 0.83, width * 0.431], hand, {
      ...fine,
      rot: [-0.47, 0.27 * d, -0.27 * d],
    });
    for (const k of [-1, 0, 1])
      f.ell(
        [0, -forearm - 3.91 + Math.abs(k) * 0.41, k * width * 0.594],
        [width * 0.78, 3.03, width * 0.42],
        hand,
        stitch,
      );
    if (d < 0 && rumi) microphone(f, forearm);
    return [part('sleeve', a), part('hand', f)];
  }
  const [uArmL, fArmL] = arm(1),
    [uArmR, fArmR] = arm(-1);
  function leg(d: number) {
    const thigh = new Brush(),
      shin = new Brush(),
      foot = new Brush();
    const socks = school && !sam;
    const w = thick ? 9.29 : adult ? 7.91 : 6.76;
    const rad = socks ? 4.36 : w;
    const shorts = socks || nanny;
    const shoeWhite = shoe === white;
    const sole = shoeWhite ? 0xe1c9b1 : 0x35211d;
    thigh.limb([0, 0.16, 0], [0, -thighL, 0], rad + 0.71, rad - 0.463, shorts ? skin : trousers, fine);
    shin.limb([0, 0, 0], [0, -lowerL, 0], rad - 0.47, rad - 0.66, shorts ? skin : trousers, fine);
    if (socks) shin.cyl([0, -lowerL * 0.687, 0], rad + 0.07, rad + 0.023, lowerL * 0.768, white, fine);
    if (!shorts)
      shin.cyl(
        [0, -lowerL + 4.38, 0],
        rad + 0.11,
        rad + 0.37,
        4.09,
        band ? trousers : mix(trousers, white, 0.13),
        fine,
      );
    if (band && id !== 'zoey') {
      shin.cyl([0, -lowerL + 5.89, 0], w + 0.51, w + 0.42, 10.5, black, fine);
      for (let k = 0; k < 3; k++) shin.cyl([0, -lowerL + 4.91 + k * 3.11, 0], w + 0.64, w + 0.66, 1.15, brass, fine);
    }
    if (ellie || mum || teacher || sam)
      shin.limb(
        [d * (rad - 0.212), 0.43, 0],
        [d * (rad - 0.694), -lowerL + 4.19, 0],
        0.32,
        0.31,
        shade(trousers, 0.64),
        stitch,
      );
    const sw = thick ? 9.22 : 7.63;
    foot.box([0, -ankle + 1.75, 2.52], [sw * 2, 3.5, 21.8], 1.51, sole, { ...fine, seg: 5 });
    foot.box([0, -2.52, 2.52], [sw * 1.976, 5.23, 21.29], 2.49, shoe, { ...fine, seg: 5 });
    foot.ell([0, 0.018, 2.51], [sw * 0.981, 5.47, 10.29], shoe, fine);
    foot.ell([0, -1.74, 7.91], [sw * 0.96, 3.97, 6.12], shoe, fine);
    if (!shorts) {
      const lace = shoeWhite ? 0xbb9580 : shoe === black ? brass : 0xf3c582;
      for (const t of [4.74, 7.17, 9.3])
        foot.sweep(
          [
            [-4.46, 2.56 - t * 0.077, t],
            [0, 5.88 - 0.283 * t, t + 0.47],
            [4.46, 2.56 - t * 0.077, t],
          ],
          [0.51, 0.588, 0.51],
          lace,
          6,
        );
    }
    return [part('thigh', thigh), part('leg', shin), part('shoe', foot)];
  }
  const [thighLeft, shinL, footL] = leg(1),
    [thighRight, shinR, footR] = leg(-1);
  const D = {
    height: h * scale,
    hipY: hip * scale,
    L1: thighL * scale,
    L2: lowerL * scale,
    legX: legX * scale,
    shX: shoulderW * scale,
    waistY: (waist - hip) * scale,
    shY: (sh - waist) * scale,
    neckY: (neck - waist) * scale,
    arm1: upper * scale,
    arm2: forearm * scale,
    eyeY: eyeY * scale,
    mouthY: smileY * scale,
    faceZ: faceZ * scale,
    topY: headH * scale,
    ankle: ankle * scale,
  };
  // Solve the two-link arm in chest space once, in the drawing's units.
  // Targets at the prop surface keep the fingers wrapped around the object.
  function hold(d: number, x: number, y: number, z: number): V3 {
    const dx = x - d * shoulderW;
    const bend = Math.acos((dx * dx + y * y + z * z - upper * upper - forearm * forearm) / (2 * upper * forearm));
    const forward = forearm * Math.sin(bend);
    const yaw = Math.asin(dx / forward);
    const pitch = Math.atan2(z, -y) - Math.atan2(forward * Math.cos(yaw), upper + forearm * Math.cos(bend));
    return [pitch, yaw, bend];
  }
  const seed = (hash32(id) % 1000) / 1000;
  return {
    dims: D,
    station: aunty ? part('post office', counter()) : undefined,
    holdR: dad
      ? hold(-1, -19, -17, 22.8)
      : teacher || nanny
        ? hold(-1, -10.13, -17.19, 20.93)
        : rumi
          ? hold(-1, -16.02, -13.24, 18.99)
          : aunty
            ? hold(-1, -17.34, -17.66, 29.11)
            : undefined,
    holdL:
      teacher || nanny
        ? hold(1, 10.13, -16.26, 20.96)
        : mira || rumi
          ? hold(1, 16.67, -28.15, 6.83)
          : aunty
            ? hold(1, 17.34, -17.66, 29.11)
            : undefined,
    voice: zoey ? undefined : lip.part(voice, id + '.speech'),
    hips: part('hips', hips),
    torso: part('coat', torso, [0, waist, 0]),
    head: part('head', head),
    eyes: part('eyes', eyes),
    mouth: lip.part(mouth, id + '.smile'),
    speech: { tilt: lip.tilt, rest: 0.91, open: 1.25, stretch: 0.31 },
    brows: part('brows', brows),
    lids: part('blink', lids),
    thighL: thighLeft,
    thighR: thighRight,
    shinL,
    shinR,
    footL,
    footR,
    uArmL,
    uArmR,
    fArmL,
    fArmR,
    eyeAt: [0, eyeY * scale, faceZ * scale],
    mouthAt: lip.at,
    browAt: [0, 28.02 * scale, 19.69 * scale],
    gait: school || ellie ? 2.026 : 1.749,
    stride: adult ? 0.987 : 1.02,
    energy: band ? 1.16 : adult ? 0.94 : 1.06,
    headScale: 1,
    armFwd: 0,
    hunch: 0,
    armOut: 0.069,
    seed,
    hq: true,
    tools: true,
    chains,
  };
}

// Distinctive kit on the workshop apron and garden pinafore.
function apron(b: Brush, w: number, len: number, c: number, green: boolean) {
  const z = w * 0.9;
  b.box([0, -len * 0.51, z], [w * 1.37, 11.81, 3.2], 1.8, shade(c, 0.729));
  b.box([0, -len * 0.48, z + 1.61], [w * 1.27, 9.95, 1.56], 1.34, shade(c, 1.12));
  for (const d of [-1, 1])
    b.limb(
      [d * w * 0.258, -len * 0.29, z + 2.61],
      [d * w * 0.258, -len * 0.629, z + 2.61],
      0.38,
      0.33,
      shade(c, 0.62),
      stitch,
    );
  b.limb([-6.21, -len * 0.37, z + 1.81], [-8.68, -0.174 * len, z + 2.08], 1.34, 1.16, 0x655154, stitch);
  if (green) {
    b.blade([-8.72, -6.6, z + 1.63], [-10.43, 0.81, z + 1.43], 3.21, 1.55, 0xa1b9ab, fine);
    for (let j = 0; j < 3; j++)
      b.limb(
        [3.24 + j * 1.41, -len * 0.32, z + 1.11],
        [3.66 + j * 2.33, -3.36, z + 1.61],
        0.71,
        0.61,
        0xa6a693,
        stitch,
      );
    for (let j = 0; j < 3; j++) b.ell([8.21 + 0.98 * j, -6 + j * 2.34, z + 2], [1.33, 2.76, 1.71], 0xe86837, fine);
  } else {
    for (const d of [-1, 1])
      b.limb([-8.92, -5, z + 2.63], [-9.23 + 2.25 * d, -1.94, z + 2.23], 1.86, 1.13, 0x93a5a7, fine);
    b.limb([0, -len * 0.41, z + 1.23], [0, -4, z + 1.45], 1.65, 1.72, 0xc43522, stitch);
    b.limb([0, -5, z + 1.37], [0, 0.94, z + 1.71], 0.67, 0.62, 0xa2a3a2, stitch);
    b.limb([7.43, -len * 0.46, z + 1.25], [9.38, -0.12 * len, z + 1.9], 1.51, 1.33, 0xf3b22d, stitch);
  }
  bow(b, w * 0.746, -1.16, z * 0.936, shade(c, 0.858), 0.72);
}
function costume(
  id: string,
  b: Brush,
  hips: Brush,
  surface: ReturnType<typeof profile>,
  neck: number,
  waist: number,
  sh: number,
  depth: number,
  w: number,
  shirt: number,
  trousers: number,
) {
  const grand = id.startsWith('grandad'),
    dad = id === 'dad',
    granny = id === 'granny',
    aunty = id === 'aunty',
    nanny = id === 'nanny',
    teacher = id === 'teacher';
  const rumi = id === 'rumi',
    mira = id === 'mira',
    zoey = id === 'zoey',
    band = rumi || mira || zoey;
  const apron = granny || grand,
    vest = dad ? 0x626633 : granny ? 0x657c36 : grand ? 0x9c542d : aunty ? trousers : band ? black : shirt;
  const cut = waist + 2.41;
  const belt = band ? (mira ? scarlet : coffee) : shade(vest, 0.762);
  if (apron || aunty) {
    panel(
      b,
      25,
      7,
      vest,
      (u, v) => surface(waist - 4.19 + (sh - waist + 1.43) * v, (u - 0.5) * Math.PI * 2, 0.947),
      true,
    );
    for (const d of [-1, 1]) {
      b.sweep(
        [
          [d * 10.04, sh - 3.57, depth],
          [12.96 * d, sh + 1.7, depth * 0.651],
          [12.19 * d, sh + 4.58, 0],
          [11.02 * d, sh + 2.13, -depth * 0.84],
          [d * (granny ? -11 : 10.52), sh - 5.34, -depth],
        ],
        [2.04, 2.42, 2.3, 2.24, 2.32],
        vest,
        10,
      );
      button(b, [d * 9.62, sh - 3.69, depth + 1.32], 1.73, brass);
    }
    bow(b, 0, cut, -depth - 2.095, shade(vest, 0.861), 1.076);
    if (aunty) {
      b.ell([0, sh + 2.87, depth * 0.91], [11.19, 3.19, 3.42], scarlet, fine);
      bow(b, 10, sh + 0.81, depth + 2.72, scarlet, 1.09);
      button(b, [0, sh - 14.42, depth + 1.38], 3.36, brass);
    }
  }
  if (teacher || nanny) {
    for (const d of [-1, 1]) {
      b.box([w * 0.749 * d, waist + 3.9, depth * 0.891], [7.94, 9.75, 2.53], 1.14, shade(shirt, 0.664), {
        ...fine,
        rot: [0, d * 0.437, 0],
      });
      b.box([w * 0.762 * d, waist + 5.57, depth * 0.957], [6.87, 5.82, 2.02], 1.07, shade(shirt, 0.925), {
        ...fine,
        rot: [0, d * 0.437, 0],
      });
    }
    b.ell([0, sh + 4.9, 6.92], [8.52, 3.51, 3.06], white, fine);
    patch(b, surface, nanny ? 0xffeadb : cream, 0, 0.463, sh - 8, 11.7, 0.74, 0.59);
    if (teacher) {
      const c = depth + 5.16;
      b.box([0, sh - 13, c], [21.56, 23.14, 2.46], 0.81, 0xf5ac59);
      b.box([0, sh - 13, c + 0.91], [19.52, 21.03, 1.26], 0.43, 0xffeaad);
      b.box([-7.87, sh - 13, c + 1.48], [1.72, 21.03, 1.43], 0.4, 0xe5596b);
      button(b, [0, sh - 15, c + 2], 5.72, 0xf8a544);
      button(b, [0, sh - 15, c + 2.45], 4.25, 0xffd651);
      for (const d of [-1, 1]) {
        button(b, [d * 1.8, sh - 14, c + 5.28], 0.575, coffee);
        b.ell([d * 3.71, sh - 6.55, c + 2.88], [1.3, 2.07, 0.92], 0xf95d7c, { ...fine, rot: [0, 0, d * 0.73] });
        b.ell([d * 1.68, sh - 6.55, c + 2.86], [1.3, 2.07, 0.92], 0xf95d7c, { ...fine, rot: [0, 0, -d * 0.73] });
      }
      b.sweep(
        [
          [-1.96, sh - 16, c + 5.04],
          [0, sh - 16.84, c + 5.24],
          [1.99, sh - 16, c + 5.04],
        ],
        [0.27, 0.29, 0.18],
        coffee,
        5,
      );
    } else {
      b.ell([8.47, sh - 9.1, depth + 3.6], [7.42, 7.17, 6.58], 0xd0474f, fine);
      for (let i = 0; i < 5; i++) {
        const y = sh - 13.01 + i * 2.61,
          z = depth + 8.9;
        b.sweep(
          [
            [2.64, y, z - 2.69],
            [8.47, y + 0.3, z + 1.76],
            [13.49, y + 2.94, z - 1.78],
          ],
          [0.39, 0.5, 0.38],
          0xff8591,
          6,
        );
      }
      b.box([-0.16, sh - 21.73, depth + 7.46], [14.86, 18.52, 1.97], 1.59, 0xe85b57);
      for (let k = 0; k < 9; k++) {
        const y = sh - 29.49 + k * 1.94;
        b.sweep(
          Array.from({ length: 9 }, (_, i): V3 => [i * 1.78 - 7.11, y + (i % 2) * 1.21, depth + 8.73]),
          Array(9).fill(0.54),
          k % 3 === 0 ? 0xffd68b : 0xff844e,
          5,
        );
      }
      for (const d of [-1, 1])
        b.limb(
          [d * 9.81, sh - 7.61, depth + 10.74],
          [-d * 10.32, sh - 18.46, depth + 6.32],
          0.79,
          0.42,
          0xe2b976,
          stitch,
        );
    }
  }
  if (dad || band) {
    if (!mira) {
      const accent = zoey ? 0x219a9e : rumi ? 0xa72c80 : shirt;
      panel(b, 20, 6, accent, (u, v) => surface(waist + 1.98 + (sh - waist + 1.24) * v, (u - 0.5) * 1.31, 0.47));
      for (const d of [-1, 1]) {
        panel(b, 20, 8, vest, (u, v) =>
          surface(waist - 0.65 + (sh - waist + 4.89) * v, d * (0.489 + (Math.PI - 0.489) * (d > 0 ? u : 1 - u)), 1.15),
        );
        b.sweep(
          [
            surface(cut, d * 0.5, 1.51),
            surface(sh - 10, 0.52 * d, 1.42),
            surface(sh - 0.29, 0.51 * d, 1.42),
            surface(sh + 3.31, 0.66 * d, 1.28),
          ],
          [0.69, 0.72, 0.79, 0.64],
          band ? brass : shade(vest, 0.46),
          7,
        );
        if (dad) {
          b.box([d * 13.32, waist + 9, depth * 0.971], [11.92, 11.69, 3.46], 1.29, 0x72723b, {
            ...fine,
            rot: [0, d * 0.6, 0.027 * d],
          });
          b.box([d * 13.62, waist + 12.52, depth * 1.092], [11.82, 4.54, 3.41], 1.28, 0x515a29, {
            ...fine,
            rot: [0, d * 0.6, 0.027 * d],
          });
          button(b, [d * 13.45, waist + 12.49, depth + 4.64], 1.12, brass);
          b.sweep(
            [
              [d * 14.91, sh - 6.54, depth * 0.955],
              [d * 14.14, sh + 3.99, 5.15],
              [d * 13.88, sh + 4.98, -6.67],
              [d * 12.3, sh - 15, -depth],
            ],
            [2.61, 2.96, 2.97, 3.21],
            coffee,
            8,
          );
        } else {
          for (let i = 0; i < 3; i++) button(b, [d * 9.21, waist + 7.78 + i * 5.27, depth + 0.64], 1.26, brass);
          b.limb([2.86 * d, sh + 3.19, depth], [8.39 * d, sh - 3.45, depth + 0.85], 1.02, 1.13, brass, stitch);
        }
      }
      if (dad) {
        for (let i = 0; i < 4; i++) button(b, [0, waist + 6.55 + i * 7.11, depth + 1.33], 1.14, coffee);
        b.box([0, sh - 10.37, -depth - 5.61], [30.84, 30.71, 14.35], 5.2, 0x774531);
        b.box([0, sh - 4.6, -depth - 11.62], [30.47, 17.62, 7.59], 3.22, 0x915836);
        b.box([0, sh - 13.38, -depth - 15.17], [4.58, 9.13, 1.68], 0.75, coffee);
        button(b, [0, sh - 12.41, -depth - 16.51], 1.46, brass);
        b.limb([-17.47, sh - 20.11, depth + 6.46], [-25.83, sh + 7.47, depth + 5.77], 4.75, 4.91, 0xffdaa0, fine);
        b.limb([-20.57, sh - 10.48, depth + 6.46], [-21.27, sh - 8.35, depth + 6.31], 5, 5, coffee, fine);
        bow(b, -20.81, sh - 8.32, depth + 10.47, coffee, 0.566);
      }
    } else {
      for (const d of [-1, 1]) {
        b.sweep(
          [
            surface(waist + 4, 0.81 * d, 1),
            surface(sh - 1.7, 0.62 * d, 1.12),
            surface(sh - 2.56, 0.36 * d, 1.13),
            surface(sh - 8, 0, 1.07),
          ],
          [1.15, 1.36, 1.18, 1.2],
          brass,
          8,
        );
      }
      b.cyl([0, neck - 2.79, 0], 7.88, 8.22, 3.62, black, fine);
      button(b, [0, neck - 3.31, 9.27], 2.66, brass);
      hips.sweep(
        [
          [7.67, 4.61, 10.08],
          [9.55, -6.38, 12.71],
          [13.31, -17.26, 10.47],
          [14.44, -28.24, 8.11],
        ],
        [3.44, 2.94, 2.15, 0.73],
        scarlet,
        8,
      );
    }
  }
  if (!teacher && !nanny) {
    panel(b, 26, 5, belt, (u, v) => surface(waist - 1.89 + 4.95 * v, u * Math.PI * 2, 1.661), true);
    b.box([0, waist + 0.56, depth + 2.45], [7.37, 5.83, 2.14], 1.01, brass);
    b.box([0, waist + 0.56, depth + 3.66], [4.42, 3.28, 1.02], 0.65, coffee);
  }
}
function microphone(b: Brush, arm: number) {
  const end = -arm;
  // Perpendicular to the forearm, with the grille towards the mouth.
  b.limb([-2.51, end, -8.43], [3.75, end, 16.7], 1.67, 2.86, 0x412532, fine);
  b.limb([2.29, end, 10.71], [2.85, end, 12.98], 2.86, 3.16, brass, fine);
  b.ell([4.21, end, 18.5], [5.33, 5.51, 6.64], brass, fine);
  b.limb([3.74, end, 16.88], [4.03, end, 18.19], 5.49, 5.52, 0x9d4d1d, fine);
}

// The Post Office clerk only has a front drawing. Build the chair, counter,
// letter plaque, ink stamp and pigeonholes all the way round for the camera.
function counter() {
  const b = new Brush();
  const enamel = 0xc13732,
    piped = 0xf05b46,
    dark = 0x812322,
    wood = 0xac5626,
    honey = 0xe08e3c;
  b.box([0, 66, -39.66], [81, 108, 22], 11, dark, { ...fine, seg: 5 });
  b.box([0, 71, -35.77], [77.42, 106, 19], 9.32, enamel);
  b.ell([0, 114, -36.31], [37.6, 20.45, 10.82], enamel, fine);
  b.box([0, 23, -7], [81.2, 20.3, 77], 8.57, dark);
  b.box([0, 28.6, -7], [80, 17.47, 77.82], 6.74, enamel);
  for (const d of [-1, 1]) {
    b.ell([34 * d, 94, -32.25], [14.95, 25.98, 10.07], piped, { ...fine, rot: [0, 0, -d * 0.36] });
    b.box([38 * d, 55.43, -6.1], [15.93, 70.05, 58.71], 6.76, enamel);
    b.box([39.45 * d, 65.18, -5.96], [17.88, 20, 63.6], 8.63, piped);
    b.ell([d * 39.46, 65.8, 23.6], [10.91, 11.23, 5.27], enamel, fine);
    button(b, [d * 39.46, 65.8, 28.18], 4.61, dark);
    button(b, [d * 39.46, 65.8, 28.9], 2.61, brass);
    b.box([d * 33.7, 8.21, -19], [7.24, 16.46, 8.29], 2, wood);
    b.box([d * 46.25, 21.16, 35.75], [8, 42.22, 10.21], 1.4, wood);
    b.box([d * 46.25, 3.25, 35.75], [11.44, 6.5, 13.14], 1.73, honey);
  }
  b.box([0, 32.32, 35.09], [90.34, 24.6, 5.13], 2.35, wood);
  b.box([0, 32.88, 38.64], [82.46, 21.17, 3.35], 1.66, 0xb9622c);
  b.box([0, 24.22, 39.79], [86.56, 2.45, 3.86], 0.83, honey);
  b.box([0, 46.28, 35.84], [106.8, 9.72, 20.33], 2.44, wood);
  b.box([0, 49.08, 35.84], [109.24, 5.13, 21.14], 2.03, honey);
  b.box([0, 34.52, 41.68], [24.5, 14.55, 2.96], 1.41, 0xffe0a4);
  for (const d of [-1, 1]) {
    b.limb([0, 33.55, 43.16], [d * 11.42, 40.79, 43.03], 0.74, 0.58, coffee, stitch);
    b.limb([d * 3.64, 35.35, 43.16], [d * 11.42, 28.44, 43.03], 0.56, 0.47, coffee, stitch);
  }
  b.box([39.61, 57.37, 36.13], [18.73, 11.63, 11.64], 1.83, wood);
  for (const d of [-1, 0, 1]) {
    const x = 39.45 + d * 5.25;
    b.box([x, 65.25, 36.22], [4.53, 11.35 - Math.abs(d) * 2, 6.41], 1.02, cream);
    b.box([x, 70.33 - Math.abs(d), 36.22], [4.53, 2.13, 6.41], 1.02, enamel);
  }
  b.box([-39.21, 55.41, 35.7], [20, 7, 13], 1.9, dark);
  b.box([-39.79, 62.51, 36.09], [17.32, 15.49, 9.75], 2.62, coffee, { ...fine, rot: [-0.32, 0.08, 0.133] });
  b.box([-39.73, 64.44, 40.72], [12.75, 10.75, 1.68], 0.63, 0x98d2de, { ...fine, rot: [-0.32, 0.08, 0.133] });
  b.cyl([-39.58, 73.34, 34.64], 3.15, 1.98, 7.84, wood, fine);
  b.ell([-39.58, 76.95, 34.64], [4.21, 3.24, 4.21], scarlet, fine);
  return b;
}
