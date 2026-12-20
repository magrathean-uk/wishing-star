// Ellie: the lead. An original young adventurer in a berry-red wool hooded cape-coat with oat trim and cream stitching,
// pine trousers, worn tan boots, a brass-starred satchel, wind-tossed dark chestnut hair in a high ponytail and two
// temple braids. Everything static is merged per joint; hair, cape and satchel are small articulated chains.
import { MeshBuilder, mix, rng, shade, type V3 } from './kit.ts';
import type { BipedParts, ChainDef, Dims, Part } from './biped.ts';

const SKIN = 0xe0a984;
const SKIN_DK = 0xc98a66;
const BLUSH = 0xd9806f;
const LIP = 0xb5544e;
const HAIR_A = 0x3d2217;
const HAIR_B = 0x57301e;
const HAIR_C = 0x734124;
const HAIR_D = 0x8d5630;
const RED = 0x9b2b36;
const RED_DK = 0x76202e;
const RED_LT = 0xb23f48;
const OAT = 0xe0cfa8;
const OAT_DK = 0xbba983;
const THREAD = 0xf1e4c2;
const THREAD_DK = 0x6a4a30;
const PINE = 0x27453c;
const LEATHER = 0x8a5d38;
const LEATHER_DK = 0x5a3a24;
const SOLE = 0x2d2019;
const TAN = 0xa4703f;
const BRASS = 0xc09a46;
const BRASS_DK = 0x8a6a2c;
const SWEATER = 0xd2bb8e;

export const ELLIE_DIMS: Dims = {
  hipY: 0.76,
  L1: 0.345,
  L2: 0.345,
  legX: 0.088,
  shX: 0.19,
  waistY: 0.14,
  shY: 0.29,
  neckY: 0.36,
  arm1: 0.28,
  arm2: 0.25,
  eyeY: 0.15,
  mouthY: 0.06,
  faceZ: 0.145,
  topY: 0.33,
  height: 1.65,
  ankle: 0.07,
};

// One continuous cheek and jaw line. The surface function also seats
// freckles, brows and eyes on the curved face, even during a head turn.
const profile: [number, number][] = [
  [0, 0.003],
  [0.031, 0.008],
  [0.062, 0.019],
  [0.087, 0.038],
  [0.108, 0.061],
  [0.124, 0.083],
  [0.134, 0.105],
  [0.139, 0.126],
  [0.141, 0.148],
  [0.141, 0.172],
  [0.137, 0.195],
  [0.128, 0.222],
  [0.11, 0.246],
  [0.084, 0.269],
  [0.047, 0.287],
  [0, 0.296],
];
const cheek = (y: number) => 0.016 + 0.048 * Math.max(0, 1 - y / 0.139) ** 2;
function hz(x: number, y: number): number {
  let r = 0;
  for (let i = 1; i < profile.length; i++) {
    const [r0, a] = profile[i - 1]!,
      [r1, b] = profile[i]!;
    if (y <= b) {
      r = r0 + ((r1 - r0) * (y - a)) / (b - a);
      break;
    }
  }
  return cheek(y) + Math.sqrt(Math.max(0, r * r - x * x));
}

/** Stitch dashes from a to b: n short thread marks. */
function dashes(b: MeshBuilder, a: V3, z: V3, n: number, len: number, color: number, w = 0.0032): void {
  const dx = z[0] - a[0];
  const dy = z[1] - a[1];
  const dz = z[2] - a[2];
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.2) / n;
    const t1 = t0 + (len / Math.hypot(dx, dy, dz)) * 0.9;
    b.limb(
      [a[0] + dx * t0, a[1] + dy * t0, a[2] + dz * t0],
      [a[0] + dx * Math.min(1, t1), a[1] + dy * Math.min(1, t1), a[2] + dz * Math.min(1, t1)],
      w,
      w,
      color,
      { seg: 3, ao: 0, mot: 0, caps: false },
    );
  }
}

/** A closed loop of dashes around an ellipse (cx,cy,cz) in the XZ plane. */
function dashLoop(
  b: MeshBuilder,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  rz: number,
  n: number,
  color: number,
): void {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2 * 0.55) / n;
    b.limb(
      [cx + Math.cos(a0) * rx, cy, cz + Math.sin(a0) * rz],
      [cx + Math.cos(a1) * rx, cy, cz + Math.sin(a1) * rz],
      0.003,
      0.003,
      color,
      { seg: 3, ao: 0, mot: 0, caps: false },
    );
  }
}

/** Elliptical band (belts, cuffs, trims) around an upright axis. */
function band(b: MeshBuilder, c: V3, rx: number, rz: number, h: number, thick: number, color: number, seg = 18): void {
  b.cyl(c, 1, 1, h, color, { seg, scl: [rx, 1, rz], ao: 0.1 });
  void thick;
}

function buildHead(): { head: Part; eyes: Part; lids: Part; mouth: Part; brows: Part } {
  const R = rng(0xe11e);
  const h = new MeshBuilder();
  h.lathe([0, 0, 0], profile, SKIN, { seg: 44, ao: 0.095, mot: 0.022 });
  for (let i = 0; i < h.pos.length; i += 3) {
    const x = h.pos[i]!,
      y = h.pos[i + 1]!,
      z = h.pos[i + 2]!;
    h.pos[i + 2] = z + cheek(y);
    if (z <= 0) continue;
    const blush = Math.exp(-(((Math.abs(x) - 0.085) / 0.041) ** 2 + ((y - 0.099) / 0.025) ** 2));
    h.col[i + 1] = h.col[i + 1]! * (1 - 0.264 * blush);
    h.col[i + 2] = h.col[i + 2]! * (1 - 0.11 * blush);
  }
  for (const s of [-1, 1]) {
    // ears and a tiny star stud
    h.ell([s * 0.139, 0.135, -0.005], [0.016, 0.03, 0.022], SKIN_DK, { seg: 8, ao: 0.1 });
    h.ell([s * 0.141, 0.133, 0.002], [0.008, 0.02, 0.012], mix(SKIN, BLUSH, 0.4), { seg: 6, ao: 0 });
    // freckles
    for (let i = 0; i < 5; i++) {
      const fx = s * (0.07 + R() * 0.045);
      const fy = 0.084 + R() * 0.027;
      h.ell([fx, fy, hz(fx, fy) - 0.002], [0.003, 0.003, 0.003], SKIN_DK, { seg: 5, ao: 0, mot: 0 });
    }
  }
  // nose: a small button with tiny nostrils
  h.ell([0, 0.108, hz(0, 0.108) - 0.002], [0.018, 0.013, 0.018], mix(SKIN, BLUSH, 0.15), { seg: 10, ao: 0.1 });
  h.ell([0, 0.123, hz(0, 0.123) - 0.006], [0.011, 0.02, 0.009], SKIN, { seg: 8, ao: 0.05 });
  for (const s of [-1, 1])
    h.ell([s * 0.008, 0.104, hz(0, 0.104) + 0.0], [0.004, 0.003, 0.004], SKIN_DK, { seg: 5, ao: 0, mot: 0 });
  // neck
  h.cyl([0, -0.01, 0], 0.052, 0.058, 0.1, SKIN_DK, { seg: 10 });

  // ---------------- hair: dense layered locks, swept back and to the left, windblown tips
  const hairCols = [HAIR_A, HAIR_B, HAIR_C, HAIR_D, HAIR_B];
  const hc = (): number => hairCols[Math.floor(R() * hairCols.length)]!;
  h.ell([0, 0.19, -0.028], [0.151, 0.14, 0.152], HAIR_B, { seg: 18, ao: 0.2, mot: 0.08 });
  h.ell([0, 0.22, 0.0], [0.145, 0.105, 0.15], HAIR_A, { seg: 16, ao: 0.15, mot: 0.08 });
  // back and nape mass, with ragged ends
  h.ell([0, 0.12, -0.09], [0.118, 0.1, 0.08], HAIR_A, { seg: 12, ao: 0.25, mot: 0.08 });
  // crown strands lie along the skull: roots scattered over the dome, each sweeping down and back with a gentle twirl
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + R() * 0.25;
    const front = Math.sin(a) > 0.2;
    const elev = front ? 0.7 + R() * 0.25 : -0.2 + R() * 0.8;
    const dir: V3 = [Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev)];
    const tip: V3 = [dir[0] * 0.17, 0.175 + dir[1] * 0.172, -0.02 + dir[2] * 0.172];
    const rr = 0.04 + R() * 0.07;
    const root: V3 = [Math.cos(a + 0.4) * rr, 0.3 - rr * 0.5, -0.02 + Math.sin(a + 0.4) * rr];
    h.lock(root, tip, 0.026 + R() * 0.008, [-dir[2] * 0.02, 0.012, dir[0] * 0.02], hc(), { ao: 0.2, mot: 0.1, seg: 5 });
  }
  // fringe: side-swept across the brow in a soft curve with a few escaping wisps
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const x0 = 0.1 - t * 0.2;
    const root: V3 = [x0, 0.285 - Math.abs(t - 0.5) * 0.02, 0.085 - Math.abs(t - 0.5) * 0.06];
    const tipX = x0 + 0.06 + t * 0.05;
    const tip: V3 = [tipX, 0.222 - t * 0.012 + (i % 2) * 0.01, hz(tipX, 0.222) + 0.012 + R() * 0.004];
    h.lock(root, tip, 0.018, [0.0, 0.0, 0.012], i % 3 === 0 ? HAIR_C : hc(), { ao: 0.2, mot: 0.1, seg: 5 });
  }
  // side locks over the ears, tucked back, with flicks blown out to the left (+X)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const root: V3 = [s * (0.118 - i * 0.002), 0.235 - i * 0.012, 0.03 - i * 0.004];
      const tip: V3 = [s * (0.146 + i * 0.006 + (s > 0 ? 0.02 : 0)), 0.12 - i * 0.012, -0.03 - i * 0.018];
      h.lock(root, tip, 0.016, [s * 0.012, 0.0, -0.008], hc(), { ao: 0.2, mot: 0.1 });
    }
  }
  // wind-tossed flicks at the crown and nape, short and chunky, all blown toward +X
  const flicks: [V3, V3][] = [
    [
      [0.05, 0.3, -0.02],
      [0.15, 0.325, -0.07],
    ],
    [
      [-0.02, 0.305, -0.05],
      [0.07, 0.335, -0.11],
    ],
    [
      [0.1, 0.29, 0.03],
      [0.185, 0.31, 0.0],
    ],
    [
      [0.1, 0.19, -0.1],
      [0.2, 0.175, -0.15],
    ],
    [
      [0.06, 0.1, -0.125],
      [0.14, 0.06, -0.17],
    ],
  ];
  for (const [a, b] of flicks) h.lock(a, b, 0.02, [0.0, 0.018, 0.0], hc(), { ao: 0.15, mot: 0.1, seg: 5 });
  // hair tie anchor at the back of the head, red ribbon and brass ring
  h.ell([0, 0.235, -0.135], [0.036, 0.03, 0.03], HAIR_A, { seg: 10 });
  h.ring([0, 0.225, -0.14], 0.036, 0.008, RED, { rot: [1.3, 0, 0], seg: 10 });
  h.ring([0, 0.225, -0.14], 0.042, 0.005, BRASS, { rot: [1.3, 0, 0], seg: 10 });
  h.star([0, 0.232, -0.172], 0.014, 0.006, BRASS, { rot: [0, Math.PI, 0] });
  // earring star stud on the near ear
  h.star([0.152, 0.118, 0.002], 0.011, 0.005, BRASS, { rot: [0, Math.PI / 2, 0] });

  // ---------------- eyes (own mesh: blinks), set about the eye line y=0.15
  const e = new MeshBuilder();
  const lids = new MeshBuilder();
  const EY = 0.15;
  for (const s of [-1, 1]) {
    const ex = s * 0.057;
    const ez = hz(ex, EY);
    e.ell([ex, 0, ez - 0.008], [0.036, 0.039, 0.016], 0xfff2dc, { seg: 16, ao: 0.076, mot: 0, rot: [0, s * 0.35, 0] });
    // iris: warm hazel with a darker rim, pupil, two highlights
    const ix = ex + s * -0.002;
    e.ell([ix, -0.002, ez - 0.001], [0.026, 0.033, 0.014], 0x2d1a10, {
      seg: 13,
      ao: 0,
      mot: 0,
      rot: [0, s * 0.339, 0],
    });
    e.ell([ix, -0.003, ez + 0.006], [0.022, 0.028, 0.009], 0x7a4a26, {
      seg: 8,
      ao: 0,
      mot: 0.02,
      rot: [0, s * 0.311, 0],
    });
    e.ell([ix, -0.013, ez + 0.01], [0.019, 0.013, 0.007], 0xb7803f, { seg: 11, ao: 0, mot: 0, rot: [0, s * 0.332, 0] });
    e.ell([ix, 0.0, ez + 0.013], [0.015, 0.02, 0.008], 0x120a07, { seg: 14, ao: 0, mot: 0 });
    e.ell([ix - 0.009, 0.013, ez + 0.021], [0.007, 0.008, 0.004], 0xffffff, { seg: 6, ao: 0, mot: 0 });
    e.ell([ix + 0.008, -0.013, ez + 0.02], [0.003, 0.003, 0.003], 0xfff1d8, { seg: 5, ao: 0, mot: 0 });
    // upper lid line and lashes
    e.tube(
      [
        [ex - 0.036 * s, 0.006, ez - 0.002],
        [ex - 0.02 * s, 0.03, ez + 0.0035],
        [ex + 0.005 * s, 0.039, ez + 0.0055],
        [ex + 0.03 * s, 0.028, ez + 0.0015],
        [ex + 0.04 * s, 0.01, ez - 0.004],
      ],
      [0.0035, 0.0048, 0.0052, 0.0045, 0.003],
      0x24130d,
      { seg: 5, ao: 0, mot: 0 },
    );
    e.limb([ex + 0.036 * s, 0.026, ez + 0.0], [ex + 0.052 * s, 0.038, ez - 0.006], 0.0028, 0.001, 0x24130d, {
      seg: 4,
      ao: 0,
      mot: 0,
      caps: false,
    });
    e.limb([ex + 0.04 * s, 0.015, ez - 0.002], [ex + 0.057 * s, 0.02, ez - 0.01], 0.0025, 0.001, 0x24130d, {
      seg: 4,
      ao: 0,
      mot: 0,
      caps: false,
    });
    // closed lid: skin almond with a lash curve
    lids.ell([ex, 0.0, ez - 0.004], [0.039, 0.03, 0.012], mix(SKIN, BLUSH, 0.1), {
      seg: 12,
      ao: 0,
      mot: 0.02,
      rot: [0, s * -0.25, 0],
    });
    lids.tube(
      [
        [ex - 0.036 * s, 0.004, ez + 0.004],
        [ex - 0.015 * s, -0.008, ez + 0.009],
        [ex + 0.012 * s, -0.01, ez + 0.01],
        [ex + 0.038 * s, 0.002, ez + 0.004],
      ],
      [0.0035, 0.0045, 0.0045, 0.003],
      0x24130d,
      { seg: 5, ao: 0, mot: 0 },
    );
    lids.limb([ex + 0.036 * s, 0.0, ez + 0.004], [ex + 0.05 * s, -0.012, ez - 0.002], 0.0026, 0.001, 0x24130d, {
      seg: 4,
      ao: 0,
      mot: 0,
      caps: false,
    });
  }

  // ---------------- brows
  const br = new MeshBuilder();
  for (const s of [-1, 1]) {
    const pts: V3[] = [
      [s * 0.024, -0.004, hz(0.024, 0.2) + 0.002],
      [s * 0.05, 0.006, hz(0.05, 0.208) + 0.001],
      [s * 0.078, 0.004, hz(0.078, 0.206) - 0.002],
      [s * 0.092, -0.008, hz(0.092, 0.196) - 0.005],
    ];
    br.tube(pts, [0.0045, 0.0072, 0.0068, 0.0035], HAIR_A, { seg: 5, ao: 0, mot: 0.05 });
  }

  // ---------------- mouth (relative to y = 0.06)
  const m = new MeshBuilder();
  const mz = hz(0, 0.06);
  m.ell([0, -0.002, mz + 0.001], [0.027, 0.014, 0.006], 0x3d1616, { seg: 12, ao: 0, mot: 0 });
  m.ell([0, 0.002, mz + 0.005], [0.019, 0.004, 0.004], 0xf1e8dc, { seg: 8, ao: 0, mot: 0 });
  m.ell([0, -0.009, mz + 0.005], [0.014, 0.005, 0.004], 0xc4605a, { seg: 8, ao: 0, mot: 0 });
  m.tube(
    [
      [-0.036, 0.011, mz - 0.002],
      [-0.02, -0.004, mz - 0.001],
      [0, -0.009, mz + 0.006],
      [0.02, -0.004, mz - 0.001],
      [0.036, 0.011, mz - 0.002],
    ],
    [0.0032, 0.0048, 0.005, 0.0048, 0.0032],
    LIP,
    { seg: 5, ao: 0, mot: 0 },
  );
  for (const s of [-1, 1])
    m.ell([s * 0.039, 0.007, mz - 0.014], [0.003, 0.004, 0.003], SKIN_DK, { seg: 5, ao: 0, mot: 0 });

  return {
    head: { matte: h.build('ellie.head') },
    eyes: { matte: e.build('ellie.eyes') },
    lids: { matte: lids.build('ellie.lids') },
    mouth: { matte: m.build('ellie.mouth') },
    brows: { matte: br.build('ellie.brows') },
  };
}

function buildTorso(): Part {
  const b = new MeshBuilder();
  const k = b;
  // coat body, a soft pear: narrow waist, broader chest
  b.ell([0, 0.14, 0], [0.172, 0.19, 0.122], RED, { seg: 20, ao: 0.2, mot: 0.08 });
  b.ell([0, 0.235, 0.004], [0.176, 0.1, 0.12], RED, { seg: 18, ao: 0.15, mot: 0.08 });
  b.ell([0, 0.0, 0], [0.165, 0.06, 0.118], RED_DK, { seg: 14, ao: 0.25 });
  // sweater cowl, neck
  b.cyl([0, 0.34, 0], 0.052, 0.06, 0.1, SKIN_DK, { seg: 10 });
  b.ring([0, 0.3, 0.004], 0.066, 0.022, SWEATER, { rot: [Math.PI / 2, 0, 0], seg: 16, scl: [1.0, 0.9, 1] });
  // shoulder capelet with oat trim and scalloped edge
  b.ell([0, 0.272, -0.008], [0.205, 0.05, 0.14], RED_LT, { seg: 18, ao: 0.2, mot: 0.09 });
  b.ell([0, 0.25, -0.008], [0.212, 0.04, 0.145], RED_LT, { seg: 18, ao: 0.25, mot: 0.09 });
  b.cyl([0, 0.231, -0.008], 1, 1, 0.022, OAT, { seg: 26, scl: [0.214, 1, 0.146], ao: 0.2, mot: 0.1 });
  dashLoop(b, 0, 0.231, -0.008, 0.2155, 0.1475, 40, THREAD_DK);
  // front placket in oat with brass toggles and cord
  b.box([0, 0.15, 0.116], [0.032, 0.35, 0.016], 0.006, OAT, { ao: 0.1, mot: 0.1 });
  dashes(b, [-0.012, 0.0, 0.126], [-0.012, 0.29, 0.126], 12, 0.012, THREAD_DK);
  dashes(b, [0.012, 0.0, 0.126], [0.012, 0.29, 0.126], 12, 0.012, THREAD_DK);
  for (const y of [0.06, 0.135, 0.21]) {
    k.cyl([0.0, y, 0.134], 0.011, 0.011, 0.026, BRASS, { rot: [0, 0, Math.PI / 2], seg: 8, ao: 0.1 });
    k.ell([0.0, y, 0.134], [0.016, 0.011, 0.011], BRASS_DK, { seg: 6 });
    b.limb([-0.03, y, 0.12], [0.03, y, 0.12], 0.004, 0.004, THREAD, { seg: 4, ao: 0, mot: 0, caps: false });
  }
  // seam stitching down the sides of the coat
  for (const s of [-1, 1]) dashes(b, [s * 0.165, 0.2, 0.05], [s * 0.15, 0.0, 0.08], 8, 0.014, THREAD, 0.003);
  // belt with a brass starred buckle
  band(b, [0, 0.0, 0], 0.172, 0.123, 0.05, 0, LEATHER_DK, 24);
  band(b, [0, 0.0, 0], 0.175, 0.126, 0.012, 0, shade(LEATHER, 0.8), 24);
  k.box([0, 0.0, 0.132], [0.05, 0.044, 0.012], 0.008, BRASS, { ao: 0.1, mot: 0.05 });
  k.box([0, 0.0, 0.137], [0.03, 0.026, 0.008], 0.006, BRASS_DK, { ao: 0.1, mot: 0 });
  k.star([0, 0.0, 0.143], 0.014, 0.005, 0xf0cf6a, {});
  // hood bunched behind the neck: soft folds, oat rim, pointed tip with a star
  b.ell([0, 0.3, -0.128], [0.14, 0.085, 0.07], RED_DK, { seg: 16, ao: 0.25, mot: 0.1 });
  b.ell([0, 0.275, -0.16], [0.12, 0.075, 0.055], RED, { seg: 14, ao: 0.25, mot: 0.1 });
  b.ell([-0.06, 0.31, -0.15], [0.05, 0.06, 0.045], RED, { seg: 10, ao: 0.2, mot: 0.1, rot: [0, 0, -0.3] });
  b.ell([0.06, 0.31, -0.15], [0.05, 0.06, 0.045], RED, { seg: 10, ao: 0.2, mot: 0.1, rot: [0, 0, 0.3] });
  b.ring([0, 0.33, -0.1], 0.082, 0.016, OAT, { rot: [1.9, 0, 0], seg: 16, scl: [1.2, 1, 1], mot: 0.1 });

  b.cone([0.0, 0.2, -0.205], 0.045, 0.13, RED, { rot: [-2.7, 0, 0], seg: 8, mot: 0.1 });
  b.ell([0, 0.135, -0.235], [0.016, 0.016, 0.016], OAT, { seg: 6, mot: 0.1 });
  // satchel strap, crossing from the right shoulder to the left hip, front and back
  const front: V3[] = [
    [-0.13, 0.32, 0.055],
    [-0.07, 0.24, 0.112],
    [0.0, 0.15, 0.128],
    [0.07, 0.07, 0.124],
    [0.15, 0.0, 0.092],
    [0.19, -0.02, 0.04],
  ];
  const rear: V3[] = [
    [-0.13, 0.32, -0.035],
    [-0.08, 0.24, -0.108],
    [0.0, 0.14, -0.122],
    [0.08, 0.05, -0.116],
    [0.16, -0.01, -0.07],
    [0.19, -0.02, -0.02],
  ];
  b.tube(front, [0.017, 0.017, 0.017, 0.017, 0.017, 0.017], TAN, { seg: 6, ao: 0.1, mot: 0.1 });
  b.tube(rear, [0.017, 0.017, 0.017, 0.017, 0.017, 0.017], TAN, { seg: 6, ao: 0.1, mot: 0.1 });
  k.box([-0.12, 0.3, 0.06], [0.026, 0.022, 0.012], 0.004, BRASS, { rot: [0.5, 0, 0.4] });
  dashes(b, [-0.12, 0.31, 0.065], [0.0, 0.151, 0.14], 10, 0.012, THREAD, 0.0025);
  // shoulder balls where the sleeves start
  for (const s of [-1, 1]) {
    b.ell([s * 0.19, 0.29, 0], [0.062, 0.06, 0.062], RED, { seg: 12, ao: 0.15, mot: 0.08 });
  }
  // tiny cream stars embroidered on the chest, near the heart (left breast) and on the hood
  k.star([0.095, 0.225, 0.108], 0.019, 0.005, 0xf0cf6a, { rot: [0, 0.35, 0] });
  b.star([0.06, 0.18, 0.118], 0.01, 0.003, THREAD, { rot: [0, 0.2, 0], ao: 0 });
  return { matte: b.build('ellie.torso') };
}

function buildHips(): Part {
  const b = new MeshBuilder();
  const k = b;
  // One flared coat over the waist. The moving legs carry the rear lining
  // below this hem so a long stride can still open the front of the coat.
  b.lathe(
    [0, 0, 0],
    [
      [0, -0.141],
      [0.215, -0.141],
      [0.228, -0.129],
      [0.221, -0.062],
      [0.196, 0.067],
      [0.171, 0.13],
      [0, 0.166],
    ],
    RED,
    { seg: 26, scl: [1, 1, 0.775], mot: 0.096, ao: 0.189 },
  );
  b.cyl([0, -0.105, 0], 0.226, 0.23, 0.043, OAT, { seg: 26, scl: [1, 1, 0.774] });
  dashLoop(b, 0, -0.102, 0, 0.229, 0.179, 36, THREAD_DK);
  b.cyl([0, 0.103, 0], 0.185, 0.193, 0.036, LEATHER_DK, { seg: 26, scl: [1, 1, 0.774] });
  b.box([0, 0.094, 0.147], [0.064, 0.054, 0.013], 0.006, BRASS);
  b.box([0, 0.091, 0.155], [0.041, 0.031, 0.011], 0.003, LEATHER);
  b.tube(
    [
      [0, 0.096, 0.139],
      [0, 0.007, 0.165],
      [0, -0.136, 0.175],
    ],
    [0.008, 0.01, 0.009],
    RED_DK,
    { seg: 6 },
  );
  for (const s of [-1, 1]) {
    const a = s * 0.657;
    b.box([s * 0.139, 0.005, 0.121], [0.092, 0.112, 0.033], 0.017, RED_DK, { rot: [-0.12, a, s * 0.187] });
    b.box([s * 0.14, 0.026, 0.129], [0.1, 0.044, 0.037], 0.01, RED_LT, { rot: [-0.12, a, s * 0.183] });
    k.ell([s * 0.154, 0.019, 0.143], [0.011, 0.011, 0.011], BRASS, { seg: 6 });
    k.star([s * 0.063, -0.041, 0.165], 0.017, 0.004, BRASS, { rot: [0, s * 0.216, 0] });
  }
  return { matte: b.build('ellie.hips') };
}

function buildArm(s: number): { up: Part; fore: Part } {
  const u = new MeshBuilder();
  const f = new MeshBuilder();
  const k = f;
  const D = ELLIE_DIMS;
  // upper sleeve: red wool with a soft elbow patch
  u.limb([0, 0.0, 0], [0, -D.arm1, 0], 0.066, 0.055, RED, { seg: 12, ao: 0.2, mot: 0.08 });
  u.ell([s * 0.002, -D.arm1 + 0.03, -0.034], [0.034, 0.045, 0.014], LEATHER, { seg: 8, ao: 0.15, mot: 0.1 });

  // forearm sleeve, oat cuff turned back over fingerless wool wrist warmers
  f.limb([0, 0.0, 0], [0, -0.17, 0], 0.056, 0.048, RED, { seg: 12, ao: 0.2, mot: 0.08 });
  f.cyl([0, -0.19, 0], 0.059, 0.052, 0.06, OAT, { seg: 12, ao: 0.15, mot: 0.1 });
  f.ring([0, -0.162, 0], 0.05, 0.01, OAT, { rot: [Math.PI / 2, 0, 0], seg: 12, mot: 0.1 });
  dashLoop(f, 0, -0.178, 0, 0.0525, 0.0525, 14, THREAD_DK);
  dashLoop(f, 0, -0.21, 0, 0.05, 0.05, 14, THREAD_DK);
  k.ell([s * 0.05, -0.19, 0.0], [0.009, 0.009, 0.009], BRASS, { seg: 6 });
  // hand: a closed fist ready to take a grip (palm, four finger ridges, thumb)
  f.cyl([0, -0.235, 0], 0.036, 0.04, 0.05, mix(OAT, 0xb89a6a, 0.4), { seg: 10, mot: 0.1 });
  f.box([0, -0.26, 0], [0.066, 0.062, 0.078], 0.02, SKIN, { ao: 0.12, mot: 0.04 });
  for (let i = 0; i < 4; i++) {
    f.ell([s * -0.004, -0.282, -0.03 + i * 0.02], [0.034, 0.014, 0.012], mix(SKIN, SKIN_DK, 0.2), {
      seg: 7,
      ao: 0.1,
      mot: 0.04,
    });
  }
  f.ell([s * 0.026, -0.245, 0.0], [0.014, 0.014, 0.032], SKIN, { seg: 7, rot: [0, 0, 0] });
  return { up: { matte: u.build(`ellie.uarm${s}`) }, fore: { matte: f.build(`ellie.farm${s}`) } };
}

function buildLeg(s: number): { thigh: Part; shin: Part; foot: Part } {
  const D = ELLIE_DIMS;
  const t = new MeshBuilder();
  const sh = new MeshBuilder();
  const sk = sh;
  const ft = new MeshBuilder();
  // Trousers tuck into the boots.
  t.limb([0, 0.016, 0], [0, -D.L1, 0], 0.086, 0.063, PINE, { seg: 13, ao: 0.18, mot: 0.12 });
  t.ell([0, -0.058, -0.042], [0.091, 0.104, 0.079], RED_DK, { seg: 11, ao: 0.2 });
  // knee patch (leather) on the trouser leg
  t.ell([0, -D.L1 + 0.03, 0.045], [0.05, 0.045, 0.026], LEATHER, { seg: 10, ao: 0.1, mot: 0.1 });
  // shin: trouser into a tall worn boot with a turned oat cuff, strap and brass buckle
  sh.limb([0, 0.0, 0], [0, -0.16, 0], 0.06, 0.05, PINE, { seg: 12, ao: 0.2, mot: 0.08 });
  sh.ell([0, 0.0, 0], [0.06, 0.06, 0.06], PINE, { seg: 10, ao: 0.1 });
  sh.cyl([0, -0.24, 0], 0.063, 0.052, 0.2, LEATHER, { seg: 14, ao: 0.2, mot: 0.12 });
  sh.cyl([0, -0.136, 0], 0.07, 0.068, 0.04, OAT, { seg: 14, ao: 0.15, mot: 0.1 });
  dashLoop(sh, 0, -0.124, 0, 0.0705, 0.0705, 16, THREAD_DK);
  sh.ring([0, -0.255, 0], 0.057, 0.008, LEATHER_DK, { rot: [Math.PI / 2, 0, 0], seg: 14 });
  sk.box([s * 0.058, -0.255, 0.004], [0.016, 0.026, 0.024], 0.005, BRASS, { ao: 0.1 });
  // front seam stitching and lace marks
  dashes(sh, [0, -0.17, 0.058], [0, -0.35, 0.046], 8, 0.012, THREAD, 0.003);
  // a worn patch near the heel
  sh.ell([-s * 0.03, -0.34, -0.035], [0.02, 0.03, 0.01], shade(LEATHER, 0.82), { seg: 7, ao: 0.1, mot: 0.1 });
  // star emblem on the outer ankle (brass)
  sk.star([s * 0.0 + (s > 0 ? 0.063 : -0.063), -0.3, 0.005], 0.019, 0.006, 0xe8c25e, {
    rot: [0, s * (Math.PI / 2), 0],
  });
  // foot: rounded toe box, welted sole with a heel block
  ft.ell([0, -0.04, 0.045], [0.052, 0.036, 0.09], LEATHER, { seg: 14, ao: 0.2, mot: 0.12 });
  ft.ell([0, -0.033, 0.1], [0.045, 0.03, 0.045], shade(LEATHER, 0.92), { seg: 10, ao: 0.2, mot: 0.12 });
  ft.box([0, -0.063, 0.04], [0.108, 0.02, 0.19], 0.008, SOLE, { ao: 0.1, mot: 0.05 });
  ft.box([0, -0.062, -0.03], [0.1, 0.022, 0.05], 0.008, shade(SOLE, 0.8), { ao: 0.1, mot: 0.05 });
  ft.cyl([0, -0.016, 0.0], 0.054, 0.058, 0.05, LEATHER, { seg: 12, ao: 0.2, mot: 0.1 });
  dashes(ft, [-0.04, -0.045, 0.1], [0.04, -0.045, 0.1], 6, 0.01, THREAD_DK, 0.0028);
  dashes(ft, [0.0, -0.025, 0.07], [0.0, -0.05, 0.145], 5, 0.012, THREAD, 0.003);
  return {
    thigh: { matte: t.build(`ellie.thigh${s}`) },
    shin: { matte: sh.build(`ellie.shin${s}`) },
    foot: { matte: ft.build(`ellie.foot${s}`) },
  };
}

function ponySeg(i: number, len: number, w: number, cols: number[]): Part {
  const R = rng(0x9071 + i * 37);
  const b = new MeshBuilder();
  const n = i === 0 ? 4 : 3;
  for (let j = 0; j < n; j++) {
    const ox = (j - (n - 1) / 2) * w * 0.62;
    const oz = (R() - 0.5) * w * 0.5;
    const l = len * (1.08 + (j % 2) * (i === 2 ? 0.35 : 0.1));
    b.lock(
      [ox * 0.6, 0.0, oz * 0.6],
      [ox * (i === 2 ? 1.6 : 1.1) + (i === 2 ? 0.02 : 0), -l, oz],
      w * 0.75,
      [ox * 0.4 + 0.01, 0, 0.0],
      cols[(j + i) % cols.length]!,
      {
        ao: 0.25,
        mot: 0.1,
      },
    );
  }
  if (i === 0) b.ell([0, -len * 0.45, 0], [w * 0.95, len * 0.5, w * 0.8], HAIR_B, { seg: 10, ao: 0.25, mot: 0.08 });
  if (i === 1) b.ell([0, -len * 0.35, 0], [w * 0.8, len * 0.5, w * 0.7], HAIR_C, { seg: 10, ao: 0.25, mot: 0.08 });
  return { matte: b.build(`ellie.pony${i}`) };
}

function braidSeg(s: number, i: number): Part {
  const b = new MeshBuilder();
  const len = 0.12;
  const k = b;
  for (let j = 0; j < 4; j++) {
    const y = -j * (len / 4) - 0.015;
    const o = j % 2 ? 0.011 : -0.011;
    b.ell([o, y, 0], [0.022, 0.024, 0.02], j % 2 ? HAIR_C : HAIR_B, {
      seg: 8,
      ao: 0.25,
      mot: 0.1,
      rot: [0, 0, o * 12],
    });
  }
  if (i === 1) {
    b.cone([0, -len - 0.03, 0], 0.018, 0.05, HAIR_B, { rot: [Math.PI, 0, 0], seg: 6 });
    k.ell([0, -len + 0.005, 0], [0.016, 0.016, 0.016], BRASS, { seg: 7 });
    b.ring([0, -len - 0.01, 0], 0.015, 0.006, RED, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    void s;
  }
  return { matte: b.build(`ellie.braid${s}.${i}`) };
}

function capeSeg(i: number): Part {
  const b = new MeshBuilder();
  const k = b;
  if (i === 0) {
    b.ell([0, -0.14, -0.01], [0.17, 0.165, 0.026], RED, { seg: 16, ao: 0.25, mot: 0.1 });
    b.ell([0, -0.06, -0.005], [0.19, 0.07, 0.03], RED_LT, { seg: 16, ao: 0.2, mot: 0.1 });
    dashes(b, [-0.15, -0.28, -0.033], [-0.17, -0.03, -0.031], 10, 0.012, THREAD, 0.003);
    dashes(b, [0.15, -0.28, -0.033], [0.17, -0.03, -0.031], 10, 0.012, THREAD, 0.003);
    // the big brass star emblem on the back of the cape, with a cream outline
    b.star([0, -0.14, -0.034], 0.072, 0.008, OAT, { rot: [0, Math.PI, 0], ao: 0, mot: 0.05 });
    k.star([0, -0.14, -0.042], 0.056, 0.008, 0xe3b955, { rot: [0, Math.PI, 0] });
    // clasp
    k.ell([0.0, -0.012, -0.03], [0.014, 0.014, 0.008], BRASS, { seg: 8 });
  } else {
    b.ell([0, -0.13, -0.008], [0.17, 0.15, 0.024], RED, { seg: 16, ao: 0.25, mot: 0.1 });
    b.ell([0, -0.17, -0.009], [0.175, 0.12, 0.024], RED_DK, { seg: 16, ao: 0.25, mot: 0.1, rot: [0, 0, 0] });
    b.cyl([0, -0.245, -0.008], 1, 1, 0.045, OAT, { seg: 24, scl: [0.172, 1, 0.026], ao: 0.15, mot: 0.1 });
    dashes(b, [-0.16, -0.225, -0.034], [0.16, -0.225, -0.034], 14, 0.012, THREAD_DK, 0.003);
    b.star([-0.09, -0.115, -0.033], 0.016, 0.004, THREAD, { rot: [0, Math.PI, 0], ao: 0 });
    b.star([0.1, -0.15, -0.033], 0.013, 0.004, THREAD, { rot: [0, Math.PI, 0], ao: 0 });
    b.star([0.0, -0.07, -0.033], 0.011, 0.004, THREAD, { rot: [0, Math.PI, 0], ao: 0 });
  }
  return { matte: b.build(`ellie.cape${i}`) };
}

function satchel(): Part {
  const b = new MeshBuilder();
  const k = b;
  b.box([0.03, -0.1, 0.0], [0.085, 0.13, 0.19], 0.026, LEATHER, { ao: 0.25, mot: 0.14 });
  b.box([0.036, -0.04, 0.0], [0.09, 0.075, 0.2], 0.026, shade(LEATHER, 0.86), { ao: 0.25, mot: 0.14 });
  // strap end riveted to the flap, oat piping and stitching
  dashes(b, [0.083, -0.07, -0.085], [0.083, -0.07, 0.085], 10, 0.012, THREAD, 0.003);
  dashes(b, [0.077, -0.15, -0.08], [0.077, -0.15, 0.08], 9, 0.012, THREAD, 0.003);
  dashes(b, [0.075, -0.075, -0.09], [0.075, -0.15, -0.09], 4, 0.012, THREAD, 0.003);
  dashes(b, [0.075, -0.075, 0.09], [0.075, -0.15, 0.09], 4, 0.012, THREAD, 0.003);
  k.box([0.085, -0.075, 0.0], [0.014, 0.03, 0.026], 0.005, BRASS, { ao: 0.1 });
  k.star([0.088, -0.115, 0.0], 0.026, 0.006, 0xe8c25e, { rot: [0, Math.PI / 2, 0] });
  // a rolled blanket and a lantern hook peeking out the top
  b.cyl([0.03, -0.02, 0.0], 0.03, 0.03, 0.16, OAT_DK, { rot: [Math.PI / 2, 0, 0], seg: 10, mot: 0.1 });
  b.cyl([0.03, -0.02, 0.0], 0.0312, 0.0312, 0.02, RED_DK, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  return { matte: b.build('ellie.satchel') };
}

export function buildEllieParts(): BipedParts {
  const H = buildHead();
  const hips = buildHips();
  const torso = buildTorso();
  const aL = buildArm(1);
  const aR = buildArm(-1);
  const lL = buildLeg(1);
  const lR = buildLeg(-1);
  const pony: ChainDef = {
    name: 'pony',
    parent: 'head',
    at: [0.07, 0.235, -0.125],
    segs: [
      { part: ponySeg(0, 0.17, 0.042, [HAIR_B, HAIR_A, HAIR_C]), len: 0.17 },
      { part: ponySeg(1, 0.16, 0.04, [HAIR_C, HAIR_B, HAIR_D]), len: 0.16 },
      { part: ponySeg(2, 0.15, 0.034, [HAIR_D, HAIR_C, HAIR_B]), len: 0.15 },
    ],
    base: [0.398, 0.225],
    stream: 0.204,
    sway: 0.058,
    wind: 0.089,
    freq: 2.1,
    phase: 0.3,
    axis: 2,
    side: 1,
  };
  const braid = (s: number): ChainDef => ({
    name: s > 0 ? 'braidL' : 'braidR',
    parent: 'head',
    at: [s * 0.132, 0.1, 0.035],
    segs: [
      { part: braidSeg(s, 0), len: 0.12 },
      { part: braidSeg(s, 1), len: 0.1 },
    ],
    base: [0.1, s * -0.05],
    stream: 0.2,
    sway: 0.05,
    wind: 0.09,
    freq: 2.6,
    phase: s * 1.3,
    axis: 2,
    side: 1,
  });
  const cape: ChainDef = {
    name: 'cape',
    parent: 'spine',
    at: [0, 0.31, -0.118],
    segs: [
      { part: capeSeg(0), len: 0.28 },
      { part: capeSeg(1), len: 0.26 },
    ],
    base: [0.1, 0],
    stream: 0.5,
    sway: 0.05,
    wind: 0.13,
    freq: 1.7,
    phase: 0.9,
    axis: 2,
    side: 1,
  };
  const bag: ChainDef = {
    name: 'satchel',
    parent: 'spine',
    at: [0.21, -0.01, 0.0],
    segs: [{ part: satchel(), len: 0.12 }],
    base: [0, -0.04],
    stream: 0.1,
    sway: 0.06,
    wind: 0,
    freq: 3.1,
    phase: 0.2,
    axis: 0,
    side: 1,
  };
  return {
    dims: ELLIE_DIMS,
    hips,
    torso,
    head: H.head,
    eyes: H.eyes,
    lids: H.lids,
    mouth: H.mouth,
    brows: H.brows,
    uArmL: aL.up,
    fArmL: aL.fore,
    uArmR: aR.up,
    fArmR: aR.fore,
    thighL: lL.thigh,
    shinL: lL.shin,
    footL: lL.foot,
    thighR: lR.thigh,
    shinR: lR.shin,
    footR: lR.foot,
    chains: [pony, braid(1), braid(-1), cape, bag],
    eyeAt: [0, 0.15, 0],
    mouthAt: [0, 0.06, 0],
    browAt: [0, 0.2, 0],
    gait: 1.95,
    stride: 1,
    energy: 1,
    headScale: 1.19,
    armFwd: 0,
    hunch: 0,
    seed: 0.37,
    hq: true,
    armOut: 0.142,
    tools: true,
  };
}
