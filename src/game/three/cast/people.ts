// Generic two-legged cast: a parameterised "Look" (species head, build, outfit, hat, extras) becomes a BipedParts.
// Built in adult units (Ellie's proportions), then scaled to the requested height. All matte vertex colour, no metal.
import * as THREE from 'three';
import { ridingCap, ridingCloak } from './jockey.ts';
import { clothes, features, fitAdult } from './tailor.ts';
import { outfit, smallFrame, traveller } from './plush.ts';
import { MeshBuilder, mix, rng, shade, type V3 } from './kit.ts';
import type { BipedParts, ChainDef, Dims, Part } from './biped.ts';

export type HeadKind =
  | 'human'
  | 'pup'
  | 'cat'
  | 'bear'
  | 'pig'
  | 'koala'
  | 'rabbit'
  | 'sprite'
  | 'doll'
  | 'skull'
  | 'shade'
  | 'golem'
  | 'tapir'
  | 'dino'
  | 'robot'
  | 'spud';
export type HairStyle = 'none' | 'short' | 'bob' | 'long' | 'bun' | 'curly' | 'pony' | 'wild' | 'bald';
export type Outfit = 'coat' | 'robe' | 'apron' | 'overalls' | 'dress' | 'armor' | 'rags' | 'tunic' | 'sweater' | 'bare';
export type Hat =
  | 'none'
  | 'beanie'
  | 'brim'
  | 'crown'
  | 'hood'
  | 'helm'
  | 'bow'
  | 'cap'
  | 'horns'
  | 'bonnet'
  | 'rider'
  | 'bandana';

export interface Look {
  kind: HeadKind;
  H: number;
  /** body width multiplier */
  w?: number;
  head?: number;
  skin: number;
  /** second fur / face colour (muzzle, belly, patches) */
  skin2?: number;
  hair?: HairStyle;
  hairCol?: number;
  top: number;
  top2?: number;
  bottom: number;
  shoe?: number;
  outfit?: Outfit;
  hat?: Hat;
  hatCol?: number;
  eye?: number;
  glow?: number;
  /** extras */
  scarf?: number;
  glasses?: boolean;
  beard?: number;
  pack?: number;
  cape?: number;
  tail?: boolean;
  belt?: number;
  star?: boolean;
  stitched?: boolean;
  nose?: number;
  armFwd?: number;
  hunch?: number;
  gait?: number;
  energy?: number;
  hq?: boolean;
  long?: number;
  seed?: number;
}

const BRASS = 0xb99443;
const INK = 0x20120d;

function fin(b: MeshBuilder, s: number, name: string): Part {
  const g = b.build(name);
  if (s !== 1) {
    g.scale(s, s, s);
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
  return { matte: g };
}
function finG(b: MeshBuilder, s: number, name: string): Part {
  const g = b.build(name);
  g.scale(s, s, s);
  g.computeBoundingSphere();
  return { glow: g };
}

/** Adult-unit dimensions (Ellie's), scaled. */
function dimsFor(s: number, long: number): Dims {
  const L1 = 0.355 * long;
  const L2 = 0.365 * long;
  const ankle = 0.07;
  return {
    hipY: (L1 + L2 + ankle) * s,
    L1: L1 * s,
    L2: L2 * s,
    legX: 0.088 * s,
    shX: 0.19 * s,
    waistY: 0.14 * s,
    shY: 0.29 * s,
    neckY: 0.385 * s,
    arm1: 0.28 * s,
    arm2: 0.25 * s,
    eyeY: 0.15 * s,
    mouthY: 0.06 * s,
    faceZ: 0.145 * s,
    topY: 0.33 * s,
    height: 1.65 * s,
    ankle: ankle * s,
  };
}

interface Ctx {
  L: Look;
  R: () => number;
  fur: boolean;
  skin2: number;
}

function muzzle(h: MeshBuilder, c: Ctx, len: number, r: number, y: number): void {
  h.ell([0, y, 0.12 + len * 0.5], [r, r * 0.8, len], c.skin2, { seg: 10 });
  h.ell([0, y + r * 0.35, 0.12 + len * 1.4], [r * 0.4, r * 0.3, r * 0.3], c.L.nose ?? INK, { seg: 8, ao: 0 });
}

function earPair(
  h: MeshBuilder,
  c: Ctx,
  kind: 'round' | 'point' | 'long' | 'floppy' | 'big',
  x: number,
  y: number,
  z: number,
  size: number,
  col: number,
  inner: number,
): void {
  for (const s of [-1, 1]) {
    const ex = s * x;
    switch (kind) {
      case 'round':
        h.ell([ex, y, z], [size, size, size * 0.45], col, { seg: 10 });
        h.ell([ex, y, z + size * 0.25], [size * 0.6, size * 0.6, size * 0.3], inner, { seg: 8, ao: 0 });
        break;
      case 'big':
        h.ell([ex, y, z], [size * 1.3, size * 1.2, size * 0.5], col, { seg: 10 });
        h.ell([ex, y, z + size * 0.3], [size * 0.9, size * 0.85, size * 0.3], inner, { seg: 10, ao: 0, mot: 0.18 });
        break;
      case 'point':
        h.cone([ex, y + size * 0.6, z], size * 0.9, size * 2.0, col, {
          seg: 6,
          rot: [0, 0, -s * 0.25],
          scl: [1, 1, 0.55],
        });
        h.cone([ex, y + size * 0.55, z + size * 0.2], size * 0.55, size * 1.5, inner, {
          seg: 6,
          rot: [0, 0, -s * 0.25],
          scl: [1, 1, 0.5],
          ao: 0,
        });
        break;
      case 'long':
        h.blade([ex, y, z], [ex + s * 0.02, y + size * 3.4, z - 0.01], size * 0.75, size * 0.4, col, { seg: 7 });
        h.blade(
          [ex, y + size * 0.2, z + size * 0.15],
          [ex + s * 0.02, y + size * 3.0, z],
          size * 0.42,
          size * 0.3,
          inner,
          { seg: 6, ao: 0 },
        );
        break;
      default:
        h.blade([ex, y, z], [ex + s * size * 1.3, y - size * 2.2, z + 0.01], size * 0.85, size * 0.4, col, { seg: 7 });
    }
  }
  void c;
}

interface HeadOut {
  head: Part;
  eyes: Part;
  lids: Part;
  mouth: Part;
  brows: Part | null;
  eyeAt: V3;
  mouthAt: V3;
  browAt: V3;
}

function buildHead(c: Ctx, s: number): HeadOut {
  const L = c.L;
  const h = new MeshBuilder();
  const e = new MeshBuilder();
  const lid = new MeshBuilder();
  const m = new MeshBuilder();
  const gl = new MeshBuilder();
  const sk = L.skin;
  const k2 = c.skin2;
  const kind = L.kind;
  const EY = 0.15;
  let ex = 0.056;
  let esz = 1;
  let eyeZ = 0.14;
  let faceless = false;
  // skull
  const skullR: V3 =
    kind === 'golem' ? [0.14, 0.12, 0.13] : kind === 'shade' ? [0.1, 0.17, 0.11] : [0.138, 0.15, 0.148];
  const skullC: V3 = kind === 'golem' ? [0, 0.12, 0.01] : [0, 0.145, 0.01];
  if (kind === 'robot') {
    h.ell([0, 0.15, 0.0], [0.15, 0.15, 0.15], mix(L.skin, 0xffffff, 0.2), { seg: 14, mot: 0.1 });
    h.ell([0, 0.15, 0.05], [0.12, 0.1, 0.12], 0x1f2a33, { seg: 12, ao: 0 });
    h.limb([0.07, 0.28, -0.02], [0.1, 0.4, -0.03], 0.008, 0.008, BRASS, { seg: 5 });
    h.ell([0.1, 0.41, -0.03], [0.02, 0.02, 0.02], L.glow ?? 0xffc85a, { seg: 6, ao: 0 });
    ex = 0.05;
    eyeZ = 0.15;
  } else if (kind === 'spud') {
    h.ell([0, 0.16, 0.0], [0.17, 0.19, 0.16], sk, { seg: 14, mot: 0.2 });
    h.ell([0.07, 0.2, 0.04], [0.09, 0.1, 0.09], shade(sk, 1.06), { seg: 9, mot: 0.2 });
    h.ell([-0.08, 0.1, 0.03], [0.08, 0.08, 0.08], shade(sk, 0.92), { seg: 9, mot: 0.2 });
    for (let i = 0; i < 6; i++)
      h.ell([(c.R() - 0.5) * 0.24, 0.05 + c.R() * 0.25, 0.12 + c.R() * 0.03], [0.008, 0.006, 0.004], shade(sk, 0.6), {
        seg: 5,
        ao: 0,
        mot: 0,
      });
    eyeZ = 0.16;
    ex = 0.06;
  } else {
    h.ell(skullC, skullR, sk, { seg: 16, ao: 0.1, mot: 0.04 });
    if (kind !== 'shade' && kind !== 'golem') {
      h.ell([0, 0.078, 0.06], [0.095, 0.075, 0.088], sk, { seg: 12, mot: 0.04 });
    }
  }
  h.cyl([0, -0.01, 0], 0.052, 0.058, 0.1, kind === 'human' ? mix(sk, 0x000000, 0.1) : sk, { seg: 8 });
  switch (kind) {
    case 'human':
    case 'doll': {
      h.ell([0, 0.044, 0.09], [0.05, 0.04, 0.05], sk, { seg: 8 });
      h.ell([0, 0.112, 0.162], [0.016, 0.014, 0.016], mix(sk, 0xd9806f, 0.2), { seg: 8 });
      for (const sd of [-1, 1]) {
        h.ell([sd * 0.139, 0.135, -0.005], [0.016, 0.03, 0.022], mix(sk, 0x000000, 0.1), { seg: 6 });
        if (kind === 'doll')
          h.ell([sd * 0.09, 0.09, 0.136], [0.034, 0.022, 0.012], mix(sk, 0xd9806f, 0.5), { seg: 8, ao: 0, mot: 0.05 });
      }
      if (kind === 'doll') {
        // stitched seam and button cheeks
        for (let i = 0; i < 6; i++)
          h.limb(
            [-0.14 + 0.002, 0.22 - i * 0.02, 0.02 + i * 0.001],
            [-0.12, 0.215 - i * 0.02, 0.07],
            0.003,
            0.003,
            INK,
            { seg: 4, caps: false },
          );
        eyeZ = 0.146;
      }
      break;
    }
    case 'pup':
      muzzle(h, c, 0.06, 0.055, 0.085);
      earPair(h, c, 'floppy', 0.115, 0.255, 0.0, 0.05, shade(sk, 0.78), k2);
      h.ell([0, 0.2, 0.12], [0.07, 0.04, 0.05], k2, { seg: 8 });
      break;
    case 'cat':
      muzzle(h, c, 0.025, 0.045, 0.09);
      earPair(h, c, 'point', 0.09, 0.26, -0.01, 0.045, sk, k2);
      for (const sd of [-1, 1])
        for (let i = 0; i < 3; i++)
          h.limb([sd * 0.04, 0.085 - i * 0.008, 0.165], [sd * 0.14, 0.095 - i * 0.02, 0.13], 0.0016, 0.0008, 0xf2efe6, {
            seg: 3,
            caps: false,
            ao: 0,
            mot: 0,
          });
      break;
    case 'bear':
      muzzle(h, c, 0.04, 0.062, 0.085);
      earPair(h, c, 'round', 0.1, 0.27, 0.0, 0.045, sk, k2);
      break;
    case 'pig':
      h.ell([0, 0.09, 0.17], [0.065, 0.05, 0.036], k2, { seg: 10 });
      for (const sd of [-1, 1]) h.ell([sd * 0.02, 0.09, 0.2], [0.009, 0.013, 0.006], INK, { seg: 5, ao: 0 });
      earPair(h, c, 'point', 0.095, 0.255, 0.0, 0.05, sk, k2);
      break;
    case 'koala':
      earPair(h, c, 'big', 0.13, 0.215, -0.01, 0.06, sk, k2);
      h.ell([0, 0.098, 0.16], [0.033, 0.045, 0.036], INK, { seg: 9, mot: 0.05 });
      h.ell([0, 0.07, 0.11], [0.08, 0.06, 0.06], k2, { seg: 9 });
      break;
    case 'rabbit':
      muzzle(h, c, 0.015, 0.045, 0.09);
      earPair(h, c, L.hair === 'bald' ? 'floppy' : 'long', 0.06, 0.28, -0.01, 0.03, sk, k2);
      h.box([0, 0.06, 0.15], [0.02, 0.022, 0.01], 0.003, 0xf7f1e4, { ao: 0 });
      break;
    case 'tapir':
      h.ell([0, 0.095, 0.17], [0.06, 0.055, 0.09], sk, { seg: 10 });
      h.ell([0, 0.075, 0.24], [0.04, 0.04, 0.07], k2, { seg: 8 });
      earPair(h, c, 'round', 0.11, 0.26, -0.01, 0.034, sk, k2);
      break;
    case 'dino':
      h.ell([0, 0.1, 0.14], [0.085, 0.07, 0.1], sk, { seg: 10 });
      for (let i = 0; i < 4; i++)
        h.cone([0, 0.3 - i * 0.025, -0.02 - i * 0.045], 0.028 - i * 0.003, 0.07, k2, {
          seg: 5,
          rot: [-0.4 - i * 0.2, 0, 0],
        });
      for (const sd of [-1, 1]) h.ell([sd * 0.03, 0.115, 0.235], [0.01, 0.008, 0.008], INK, { seg: 4, ao: 0 });
      break;
    case 'sprite':
      h.limb([0.04, 0.28, 0.0], [0.09, 0.42, -0.02], 0.007, 0.007, k2, { seg: 5 });
      h.limb([-0.04, 0.28, 0.0], [-0.09, 0.42, -0.02], 0.007, 0.007, k2, { seg: 5 });
      h.ell([0.09, 0.425, -0.02], [0.02, 0.02, 0.02], L.glow ?? 0xffe08a, { seg: 6, ao: 0 });
      h.ell([-0.09, 0.425, -0.02], [0.02, 0.02, 0.02], L.glow ?? 0xffe08a, { seg: 6, ao: 0 });
      esz = 1.5;
      break;
    case 'skull':
      h.ell([0, 0.04, 0.08], [0.07, 0.05, 0.06], sk, { seg: 10 });
      for (const sd of [-1, 1]) h.ell([sd * 0.05, 0.15, 0.13], [0.04, 0.042, 0.03], 0x1a1410, { seg: 8, ao: 0 });
      h.ell([0, 0.1, 0.15], [0.014, 0.022, 0.01], 0x1a1410, { seg: 5, ao: 0 });
      for (let i = 0; i < 6; i++)
        h.box([-0.035 + i * 0.014, 0.046, 0.138], [0.011, 0.024, 0.01], 0.003, 0xefe6cf, { ao: 0.1 });
      faceless = true;
      break;
    case 'shade':
      // a long, narrow, smoky head with two slit eyes; wisps drift off it
      for (let i = 0; i < 5; i++)
        h.lock(
          [(c.R() - 0.5) * 0.1, 0.28, -0.02],
          [(c.R() - 0.5) * 0.2, 0.42 + c.R() * 0.08, -0.06],
          0.02,
          [0, 0.01, 0],
          shade(sk, 1.4),
          { seg: 5 },
        );
      faceless = true;
      break;
    case 'golem':
      h.box([0, 0.12, 0.02], [0.26, 0.22, 0.24], 0.04, sk, { mot: 0.2 });
      h.ell([0, 0.1, 0.17], [0.03, 0.06, 0.04], shade(sk, 0.85), { seg: 7 });
      h.ell([-0.08, 0.22, -0.02], [0.09, 0.03, 0.08], 0x5f8043, { seg: 7, mot: 0.2 });
      h.ell([0.09, 0.15, -0.06], [0.05, 0.05, 0.05], 0x4a6d38, { seg: 7, mot: 0.2 });
      faceless = true;
      break;
    default:
      break;
  }
  if (traveller(L)) {
    esz = 1.14;
    eyeZ = 0.142;
    for (const sd of [-1, 1]) {
      h.ell([sd * 0.086, 0.104, 0.112], [0.022, 0.01, 0.008], mix(sk, 0xe1856e, 0.51), {
        seg: 10,
        mot: 0.066,
        rot: [0, sd * 0.604, 0],
      });
      h.ell([sd * 0.059, 0.212, 0.126], [0.021, 0.006, 0.007], shade(sk, 0.48), { seg: 7, rot: [0, 0, sd * 0.091] });
    }
  }
  // eyes
  const eyeCol = L.eye ?? INK;
  const eyeY = EY;
  const glowEye =
    L.glow !== undefined && (kind === 'shade' || kind === 'golem' || kind === 'skull' || kind === 'robot');
  for (const sd of [-1, 1]) {
    const x = sd * ex;
    if (glowEye) {
      const w = kind === 'shade' ? 0.045 : 0.03;
      gl.ell([x, 0, eyeZ], [w, kind === 'shade' ? 0.012 : 0.03, 0.01], L.glow!, {
        seg: 6,
        ao: 0,
        mot: 0,
        rot: [0, 0, kind === 'shade' ? sd * 0.25 : 0],
      });
      lid.ell([x, 0, eyeZ - 0.002], [w, 0.004, 0.006], shade(sk, 0.5), { seg: 5, ao: 0, mot: 0 });
    } else if (kind === 'skull') {
      lid.ell([x, 0, eyeZ - 0.002], [0.04, 0.012, 0.006], 0x1a1410, { seg: 6, ao: 0, mot: 0 });
    } else if (!faceless) {
      const big = 0.027 * esz;
      e.ell([x, 0, eyeZ - 0.004], [big * 1.15, big * 1.35, 0.012], 0xf5eee2, { seg: 9, ao: 0.05, mot: 0 });
      e.ell([x - sd * 0.002, -0.002, eyeZ + 0.001], [big * 0.85, big * 1.1, 0.011], eyeCol, { seg: 9, ao: 0, mot: 0 });
      e.ell([x - sd * 0.002, -0.001, eyeZ + 0.005], [big * 0.5, big * 0.65, 0.008], 0x0b0605, {
        seg: 7,
        ao: 0,
        mot: 0,
      });
      e.ell([x - 0.007, 0.01, eyeZ + 0.01], [0.005, 0.006, 0.004], 0xffffff, { seg: 5, ao: 0, mot: 0 });
      lid.ell([x, 0, eyeZ - 0.002], [big * 1.2, big * 1.1, 0.01], mix(sk, 0x000000, 0.04), { seg: 8, ao: 0, mot: 0 });
      lid.tube(
        [
          [x - big * 1.2, 0.0, eyeZ + 0.007],
          [x, -0.01, eyeZ + 0.01],
          [x + big * 1.2, 0.0, eyeZ + 0.007],
        ],
        [0.003, 0.004, 0.003],
        INK,
        { seg: 4, ao: 0, mot: 0 },
      );
    }
  }
  // mouth
  if (!faceless) {
    const mz = kind === 'pig' ? 0.168 : kind === 'koala' ? 0.15 : 0.15;
    m.ell([0, -0.002, mz - 0.01], [0.024, 0.012, 0.006], 0x3a1414, { seg: 8, ao: 0, mot: 0 });
    m.tube(
      [
        [-0.034, 0.006, mz - 0.024],
        [-0.018, -0.004, mz - 0.01],
        [0.0, -0.001, mz - 0.007],
        [0.018, -0.004, mz - 0.01],
        [0.034, 0.006, mz - 0.024],
      ],
      [0.003, 0.0045, 0.0045, 0.0045, 0.003],
      kind === 'human' || kind === 'doll' ? 0xb5544e : shade(sk, 0.55),
      { seg: 4, ao: 0, mot: 0 },
    );
  }
  // hair / hat on the skull
  hairAndHat(h, c);
  const mouth = faceless ? { matte: new THREE.BufferGeometry() } : fin(m, s, 'mouth');
  if (faceless) mouth.matte!.setIndex([]);
  return {
    head: { matte: fin(h, s, 'head').matte, glow: null },
    eyes: glowEye ? finG(gl, s, 'eyes') : fin(e, s, 'eyes'),
    lids: fin(lid, s, 'lids'),
    mouth,
    brows: null,
    eyeAt: [0, eyeY * s, 0],
    mouthAt: [0, 0.06 * s, 0],
    browAt: [0, 0.2 * s, 0],
  };
}

function hairAndHat(h: MeshBuilder, c: Ctx): void {
  const L = c.L;
  const R = c.R;
  const hc = L.hairCol ?? 0x4a3020;
  const style = L.hair ?? 'none';
  const kind = L.kind;
  const hairOK = kind === 'human' || kind === 'doll';
  if (hairOK && style !== 'none' && style !== 'bald') {
    const cols = [hc, shade(hc, 1.18), shade(hc, 0.82)];
    const pc = (): number => cols[Math.floor(R() * 3)]!;
    h.ell([0, 0.2, -0.025], [0.15, 0.14, 0.15], hc, { seg: 12, ao: 0.2, mot: 0.08 });
    if (style !== 'curly')
      h.ell([0, 0.22, 0.0], [0.145, 0.105, 0.15], shade(hc, 0.9), { seg: 12, ao: 0.15, mot: 0.08 });
    // fringe
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const x0 = 0.1 - t * 0.2;
      h.lock([x0, 0.29, 0.08], [x0 + 0.05, 0.225, 0.155], 0.025, [0, 0, 0.01], pc(), { seg: 5 });
    }
    switch (style) {
      case 'long':
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * (0.55 + (i / 8) * 0.9);
          h.lock(
            [Math.cos(a) * 0.1, 0.27, Math.sin(a) * 0.08 - 0.03],
            [Math.cos(a) * 0.16, -0.05, -0.1 + Math.sin(a) * 0.04],
            0.04,
            [0, 0, -0.01],
            pc(),
            { seg: 6 },
          );
        }
        break;
      case 'bob':
        h.ell([0, 0.1, -0.05], [0.16, 0.13, 0.12], hc, { seg: 12, mot: 0.08 });
        for (const sd of [-1, 1])
          h.ell([sd * 0.14, 0.08, 0.01], [0.03, 0.09, 0.08], shade(hc, 1.1), { seg: 8, mot: 0.08 });
        break;
      case 'bun':
        h.ell([0, 0.34, -0.06], [0.06, 0.055, 0.06], shade(hc, 1.1), { seg: 9, mot: 0.1 });
        break;
      case 'pony':
        h.ell([0, 0.2, -0.17], [0.04, 0.05, 0.05], shade(hc, 1.1), { seg: 8 });
        h.lock([0, 0.2, -0.17], [0, 0.0, -0.24], 0.05, [0, 0, -0.02], hc, { seg: 6 });
        break;
      case 'curly':
        for (let i = 0; i < 22; i++) {
          const a = R() * Math.PI * 2;
          const e = R() * 1.1;
          h.ell(
            [Math.cos(a) * Math.cos(e) * 0.15, 0.17 + Math.sin(e) * 0.15, Math.sin(a) * Math.cos(e) * 0.15 - 0.01],
            [0.045, 0.045, 0.045],
            pc(),
            { seg: 6, mot: 0.1 },
          );
        }
        break;
      case 'wild':
        for (let i = 0; i < 10; i++) {
          const a = R() * Math.PI * 2;
          h.lock([0, 0.3, 0], [Math.cos(a) * 0.2, 0.36 + R() * 0.08, Math.sin(a) * 0.2], 0.026, [0, 0.02, 0], pc(), {
            seg: 5,
          });
        }
        break;
      default:
        break;
    }
  }
  const hat = L.hat ?? 'none';
  const hcol = L.hatCol ?? L.top;
  switch (hat) {
    case 'rider':
      ridingCap(h);
      break;
    case 'beanie':
      h.ell([0, 0.225, -0.01], [0.155, 0.12, 0.16], hcol, { seg: 12, mot: 0.1 });
      h.cyl([0, 0.17, -0.005], 0.16, 0.162, 0.05, shade(hcol, 1.3), { seg: 14, mot: 0.1, scl: [1, 1, 1.02] });
      h.ell([0, 0.34, -0.02], [0.04, 0.04, 0.04], shade(hcol, 1.5), { seg: 8, mot: 0.1 });
      break;
    case 'brim':
      h.cyl([0, 0.255, -0.01], 0.1, 0.12, 0.12, hcol, { seg: 14, mot: 0.1 });
      h.cyl([0, 0.2, -0.005], 0.22, 0.22, 0.014, shade(hcol, 0.9), { seg: 18, mot: 0.1 });
      h.cyl([0, 0.222, -0.01], 0.123, 0.123, 0.03, shade(hcol, 0.6), { seg: 14 });
      break;
    case 'crown':
      h.cyl([0, 0.3, 0], 0.13, 0.12, 0.07, BRASS, { seg: 12 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        h.cone([Math.cos(a) * 0.125, 0.37, Math.sin(a) * 0.125], 0.022, 0.075, BRASS, { seg: 5 });
        h.ell([Math.cos(a) * 0.125, 0.41, Math.sin(a) * 0.125], [0.012, 0.012, 0.012], i % 2 ? 0xb43a3a : 0x3f78a8, {
          seg: 5,
          ao: 0,
        });
      }
      break;
    case 'hood':
      h.ell([0, 0.19, -0.04], [0.17, 0.17, 0.17], hcol, { seg: 14, mot: 0.1 });
      h.ring([0, 0.18, 0.1], 0.1, 0.016, shade(hcol, 1.3), { seg: 14, scl: [1.0, 1.2, 1], mot: 0.1 });
      break;
    case 'helm':
      h.ell([0, 0.2, -0.01], [0.16, 0.15, 0.16], 0x8a929a, { seg: 12, mot: 0.1 });
      h.box([0, 0.14, 0.14], [0.03, 0.14, 0.02], 0.005, 0x6d747b);
      h.box([0, 0.3, -0.02], [0.02, 0.05, 0.2], 0.01, 0xb43a3a);
      break;
    case 'bow':
      h.ell([0.04, 0.3, 0.06], [0.04, 0.035, 0.02], hcol, { seg: 8 });
      h.ell([0.1, 0.3, 0.06], [0.04, 0.035, 0.02], hcol, { seg: 8, rot: [0, 0, 0.3] });
      h.ell([0.07, 0.3, 0.065], [0.014, 0.014, 0.014], shade(hcol, 1.3), { seg: 6 });
      break;
    case 'cap':
      h.ell([0, 0.225, -0.01], [0.15, 0.1, 0.155], hcol, { seg: 12, mot: 0.1 });
      h.box([0, 0.2, 0.15], [0.14, 0.01, 0.12], 0.006, shade(hcol, 0.8));
      break;
    case 'horns':
      for (const sd of [-1, 1]) h.cone([sd * 0.09, 0.32, 0], 0.03, 0.12, 0xe3d9bd, { seg: 6, rot: [0, 0, -sd * 0.35] });
      break;
    case 'bonnet':
      h.ell([0, 0.22, -0.02], [0.16, 0.13, 0.16], hcol, { seg: 12, mot: 0.1 });
      h.ring([0, 0.2, 0.1], 0.09, 0.014, shade(hcol, 1.25), { seg: 14, scl: [1, 1.2, 1] });
      break;
    case 'bandana':
      h.cyl([0, 0.225, -0.005], 0.152, 0.158, 0.05, hcol, { seg: 14, mot: 0.1 });
      h.ell([0.0, 0.215, -0.16], [0.04, 0.05, 0.02], hcol, { seg: 8 });
      break;
    default:
      break;
  }
  if (L.glasses) {
    for (const sd of [-1, 1]) h.ring([sd * 0.056, 0.15, 0.158], 0.036, 0.004, BRASS, { seg: 12 });
    h.limb([-0.02, 0.152, 0.16], [0.02, 0.152, 0.16], 0.003, 0.003, BRASS, { seg: 4 });
  }
  if (L.beard !== undefined) {
    h.ell([0, 0.04, 0.095], [0.08, 0.07, 0.06], L.beard, { seg: 10, mot: 0.1 });
    h.ell([0, 0.1, 0.13], [0.06, 0.02, 0.03], L.beard, { seg: 8, mot: 0.1 });
  }
}

function buildTorso(c: Ctx, s: number): { torso: Part; hips: Part } {
  const L = c.L;
  const w = L.w ?? 1;
  const b = new MeshBuilder();
  const p = new MeshBuilder();
  const kind = L.kind;
  const top = L.top;
  const top2 = L.top2 ?? mix(L.top, 0xffffff, 0.35);
  const out = L.outfit ?? 'coat';
  const fur = kind !== 'human' && kind !== 'doll' && kind !== 'golem' && kind !== 'robot' && kind !== 'skull';
  const bodyCol =
    out === 'bare' || kind === 'skull' || kind === 'shade' || kind === 'golem' || kind === 'dino' ? L.skin : top;
  if (kind === 'skull') {
    if (L.hat === 'rider') ridingCloak(b);
    // spine, rib arcs and pelvis
    b.limb([0, -0.02, -0.02], [0, 0.34, -0.03], 0.018, 0.018, L.skin, { seg: 6 });
    for (let i = 0; i < 5; i++)
      b.ring([0, 0.12 + i * 0.045, 0.0], 0.12 - i * 0.008, 0.011, L.skin, {
        rot: [Math.PI / 2, 0, 0],
        seg: 10,
        scl: [1, 0.7, 1],
      });
    for (const sd of [-1, 1]) b.ell([sd * 0.19, 0.29, 0], [0.04, 0.04, 0.04], L.skin, { seg: 7 });
    b.limb([-0.18, 0.29, 0], [0.18, 0.29, 0], 0.016, 0.016, L.skin, { seg: 5 });
    p.ell([0, 0.0, 0], [0.12, 0.07, 0.08], L.skin, { seg: 9 });
    return { torso: fin(b, s, 'torso'), hips: fin(p, s, 'hips') };
  }
  if (kind === 'golem') {
    b.box([0, 0.2, 0], [0.5 * w, 0.42, 0.34], 0.07, L.skin, { mot: 0.2 });
    b.box([0, 0.34, 0.0], [0.62 * w, 0.18, 0.36], 0.06, shade(L.skin, 1.08), { mot: 0.22 });
    for (let i = 0; i < 7; i++)
      b.ell([(c.R() - 0.5) * 0.5, 0.08 + c.R() * 0.34, 0.17], [0.05, 0.035, 0.02], 0x587a3c, { seg: 6, mot: 0.2 });
    for (let i = 0; i < 5; i++)
      b.ell([(c.R() - 0.5) * 0.55, 0.3 + c.R() * 0.15, -0.17], [0.06, 0.04, 0.03], 0x4a6d38, { seg: 6, mot: 0.2 });
    p.box([0, 0.0, 0], [0.4 * w, 0.2, 0.28], 0.05, shade(L.skin, 0.88), { mot: 0.2 });
    return { torso: fin(b, s, 'torso'), hips: fin(p, s, 'hips') };
  }
  // Keep the hip and waist surfaces overlapped when the player turns.
  const tw = 0.172 * w;
  p.cyl([0, 0.067, 0], 0.168 * w, 0.164 * w, 0.208, out === 'bare' ? L.skin : top, {
    seg: 14,
    scl: [1, 1, 0.727],
    mot: 0.065,
  });
  b.ell([0, 0.14, 0], [tw, 0.19, 0.122 * Math.min(w, 1.2)], bodyCol, { seg: 12, mot: fur ? 0.12 : 0.08 });
  b.ell([0, 0.235, 0.004], [tw + 0.004, 0.1, 0.12], bodyCol, { seg: 12, mot: fur ? 0.12 : 0.08 });
  b.cyl([0, 0.34, 0], 0.052, 0.06, 0.08, L.skin, { seg: 8 });
  p.ell([0, 0.02, 0], [0.165 * w, 0.105, 0.118], L.bottom, { seg: 10, mot: 0.08 });
  if (kind === 'shade') {
    for (let i = 0; i < 8; i++)
      b.ell([(c.R() - 0.5) * 0.3, 0.05 + c.R() * 0.3, (c.R() - 0.5) * 0.2], [0.012, 0.012, 0.012], 0xb678ff, {
        seg: 4,
        ao: 0,
        mot: 0,
      });
  }
  if (kind === 'dino' || fur) {
    const belly = c.skin2;
    if (
      kind === 'dino' ||
      kind === 'koala' ||
      kind === 'bear' ||
      kind === 'pup' ||
      kind === 'cat' ||
      kind === 'rabbit' ||
      kind === 'pig' ||
      kind === 'tapir'
    )
      if (out === 'bare' || out === 'overalls' || out === 'apron' || out === 'dress')
        b.ell([0, 0.13, 0.04], [tw * 0.7, 0.16, 0.095], belly, { seg: 10, mot: 0.1 });
  }
  const c2 = shade(top, 0.8);
  switch (out) {
    case 'coat':
    case 'sweater':
      b.ell([0, 0.27, -0.005], [tw + 0.04, 0.04, 0.14], top2, { seg: 12, mot: 0.1 });
      b.box([0, 0.14, 0.118], [0.028, 0.3, 0.014], 0.005, top2, { mot: 0.1 });
      for (const y of [0.08, 0.16, 0.24]) b.ell([0, y, 0.127], [0.012, 0.012, 0.008], BRASS, { seg: 5, ao: 0 });
      b.cyl([0, 0.0, 0], 1, 1, 0.045, shade(top, 0.55), { seg: 16, scl: [tw + 0.004, 1, 0.126] });
      p.ell([0, -0.06, -0.01], [0.15 * w, 0.1, 0.11], top, { seg: 10, mot: 0.1 });
      break;
    case 'robe':
      b.cyl([0, 0.0, 0], 0.17 * w, 0.2 * w, 0.2, top, { seg: 14, mot: 0.1, scl: [1, 1, 0.8] });
      b.cyl([0, -0.05, 0], 0.17, 0.21, 0.04, c2, { seg: 14, scl: [1, 1, 0.8] });
      p.cyl([0, -0.28, 0], 0.17 * w, 0.27 * w, 0.46, top, { seg: 14, mot: 0.1, scl: [1, 1, 0.9] });
      p.cyl([0, -0.5, 0], 0.27 * w, 0.28 * w, 0.03, top2, { seg: 14, scl: [1, 1, 0.9] });
      b.cyl([0, 0.0, 0], 1, 1, 0.05, top2, { seg: 14, scl: [tw + 0.005, 1, 0.126] });
      break;
    case 'apron':
      b.ell([0, 0.1, 0.06], [tw * 0.8, 0.22, 0.075], 0xe6dccb, { seg: 10, mot: 0.1 });
      b.ell([0, 0.2, 0.09], [tw * 0.6, 0.06, 0.05], 0xe6dccb, { seg: 8, mot: 0.1 });
      b.limb([-0.1, 0.28, 0.05], [-0.04, 0.3, 0.1], 0.008, 0.008, 0xe6dccb, { seg: 4 });
      b.limb([0.1, 0.28, 0.05], [0.04, 0.3, 0.1], 0.008, 0.008, 0xe6dccb, { seg: 4 });
      p.ell([0, -0.1, 0.06], [0.11 * w, 0.17, 0.06], 0xe6dccb, { seg: 10, mot: 0.1 });
      break;
    case 'overalls':
      b.ell([0, 0.09, 0.02], [tw + 0.006, 0.12, 0.126], c2, { seg: 10, mot: 0.1 });
      b.box([0, 0.2, 0.115], [0.13 * w, 0.09, 0.02], 0.01, c2, { mot: 0.1 });
      for (const sd of [-1, 1]) {
        b.limb([sd * 0.06, 0.24, 0.1], [sd * 0.1, 0.34, 0.0], 0.014, 0.014, c2, { seg: 5 });
        b.ell([sd * 0.06, 0.225, 0.123], [0.012, 0.012, 0.008], BRASS, { seg: 5, ao: 0 });
      }
      p.ell([0, 0.0, 0], [0.168 * w, 0.11, 0.122], c2, { seg: 10, mot: 0.1 });
      break;
    case 'dress':
      b.ell([0, 0.2, 0.0], [tw, 0.15, 0.12], top, { seg: 10, mot: 0.08 });
      b.cyl([0, 0.04, 0], 1, 1, 0.04, top2, { seg: 14, scl: [tw + 0.003, 1, 0.123] });
      p.cyl([0, -0.14, 0], 0.15 * w, 0.27 * w, 0.32, top, { seg: 14, mot: 0.08, scl: [1, 1, 0.95] });
      p.cyl([0, -0.3, 0], 0.27 * w, 0.275 * w, 0.025, top2, { seg: 14, scl: [1, 1, 0.95] });
      break;
    case 'armor':
      b.ell([0, 0.15, 0.015], [tw + 0.015, 0.19, 0.13], 0x8f969c, { seg: 12, mot: 0.1 });
      for (const y of [0.05, 0.13, 0.21])
        b.cyl([0, y, 0], 1, 1, 0.012, 0x6e757b, { seg: 16, scl: [tw + 0.02, 1, 0.136] });
      for (const sd of [-1, 1]) b.ell([sd * 0.2, 0.3, 0], [0.08, 0.05, 0.075], 0x8f969c, { seg: 9, mot: 0.1 });
      b.star([0, 0.2, 0.145], 0.03, 0.006, BRASS, {});
      p.ell([0, -0.02, 0], [0.17 * w, 0.09, 0.12], top, { seg: 10 });
      break;
    case 'rags':
      for (let i = 0; i < 6; i++)
        b.lock(
          [(i - 2.5) * 0.06, 0.02, 0.1],
          [(i - 2.5) * 0.07, -0.1 - c.R() * 0.06, 0.1],
          0.03,
          [0, 0, 0.01],
          i % 2 ? c2 : top,
          { seg: 5 },
        );
      b.ell([0.05, 0.2, 0.1], [0.07, 0.05, 0.03], shade(top, 0.6), { seg: 6, mot: 0.2 });
      break;
    case 'tunic':
      b.ell([0, 0.12, 0.0], [tw + 0.012, 0.16, 0.126], top, { seg: 10, mot: 0.1 });
      b.cyl([0, 0.0, 0], 1, 1, 0.04, c2, { seg: 16, scl: [tw + 0.015, 1, 0.13] });
      p.ell([0, -0.06, 0], [0.17 * w, 0.1, 0.122], top, { seg: 10, mot: 0.1 });
      break;
    default:
      break;
  }
  if (L.scarf !== undefined) {
    b.ring([0, 0.32, 0.01], 0.075, 0.03, L.scarf, { rot: [Math.PI / 2, 0, 0], seg: 12, mot: 0.1 });
    b.blade([0.05, 0.3, 0.1], [0.08, 0.07, 0.125], 0.03, 0.012, L.scarf, { seg: 7, mot: 0.1 });
    b.blade([0.05, 0.3, 0.1], [0.08, 0.07, 0.125], 0.0, 0.0, L.scarf);
  }
  if (L.belt !== undefined) {
    b.cyl([0, 0.0, 0], 1, 1, 0.04, L.belt, { seg: 16, scl: [tw + 0.008, 1, 0.128] });
    b.box([0, 0.0, 0.132], [0.04, 0.036, 0.012], 0.004, BRASS);
  }
  if (L.pack !== undefined) {
    b.box([0, 0.15, -0.16], [0.2 * w, 0.26, 0.11], 0.04, L.pack, { mot: 0.14 });
    b.box([0, 0.27, -0.17], [0.2 * w, 0.06, 0.12], 0.03, shade(L.pack, 0.8), { mot: 0.14 });
    for (const sd of [-1, 1])
      b.limb([sd * 0.1, 0.29, 0.02], [sd * 0.1, 0.08, -0.12], 0.014, 0.014, shade(L.pack, 0.7), { seg: 5 });
  }
  if (L.star) b.star([0.07, 0.21, 0.127], 0.026, 0.006, 0xf0cf6a, { rot: [0, 0.3, 0] });
  if (L.stitched) {
    for (let i = 0; i < 8; i++)
      b.limb([-0.012, 0.0 + i * 0.04, 0.125], [0.012, 0.012 + i * 0.04, 0.125], 0.003, 0.003, 0x2a1a12, {
        seg: 4,
        caps: false,
      });
  }
  // shoulders
  for (const sd of [-1, 1])
    b.ell([sd * 0.19 * w, 0.29, 0], [0.062, 0.06, 0.062], out === 'bare' || out === 'dress' ? L.skin : top, {
      seg: 9,
      mot: 0.1,
    });
  return { torso: fin(b, s, 'torso'), hips: fin(p, s, 'hips') };
}

function buildLimbs(
  c: Ctx,
  s: number,
  D: Dims,
): {
  uL: Part;
  uR: Part;
  fL: Part;
  fR: Part;
  tL: Part;
  tR: Part;
  sL: Part;
  sR: Part;
  ftL: Part;
  ftR: Part;
} {
  const L = c.L;
  const w = L.w ?? 1;
  const out = L.outfit ?? 'coat';
  const kind = L.kind;
  const sleeve =
    out === 'bare' || out === 'dress' || out === 'overalls' || out === 'apron' || out === 'armor' || out === 'rags'
      ? L.skin
      : L.top;
  const slim = kind === 'skull' ? 0.45 : kind === 'shade' ? 0.5 : 1;
  const big = kind === 'golem' ? 1.7 : 1;
  const trousers = L.bottom;
  const shoe = L.shoe ?? 0x5a3b26;
  const hand = kind === 'human' || kind === 'doll' ? L.skin : (L.skin2 ?? L.skin);
  const mk = (side: number): { u: Part; f: Part; t: Part; sh: Part; ft: Part } => {
    const u = new MeshBuilder();
    const f = new MeshBuilder();
    const t = new MeshBuilder();
    const sh = new MeshBuilder();
    const ft = new MeshBuilder();
    const A1 = D.arm1 / s;
    const A2 = D.arm2 / s;
    const T1 = D.L1 / s;
    const T2 = D.L2 / s;
    const fur = kind !== 'human' && kind !== 'doll';
    if (kind === 'golem') {
      u.box([0, -0.14, 0], [0.13 * big, 0.3, 0.13 * big], 0.03, L.skin, { mot: 0.2 });
      f.box([0, -0.12, 0], [0.15 * big, 0.26, 0.15 * big], 0.04, shade(L.skin, 0.92), { mot: 0.2 });
      f.box([0, -0.27, 0], [0.17 * big, 0.14, 0.17 * big], 0.05, shade(L.skin, 1.05), { mot: 0.2 });
      t.box([0, -0.18, 0], [0.15, 0.4, 0.15], 0.03, L.skin, { mot: 0.2 });
      sh.box([0, -0.2, 0], [0.14, 0.38, 0.14], 0.03, shade(L.skin, 0.9), { mot: 0.2 });
      ft.box([0, -0.04, 0.03], [0.15, 0.09, 0.22], 0.03, shade(L.skin, 0.8), { mot: 0.2 });
    } else {
      const ra = 0.05 * slim * Math.min(1.2, w);
      u.limb([0, 0, 0], [0, -A1, 0], ra * 1.12, ra * 0.95, sleeve, {
        seg: 8,
        mot: fur && sleeve === L.skin ? 0.12 : 0.08,
      });
      f.limb(
        [0, 0, 0],
        [0, -A2 * 0.8, 0],
        ra * 0.95,
        ra * 0.82,
        kind === 'skull'
          ? L.skin
          : out === 'tunic' || out === 'coat' || out === 'sweater' || out === 'robe'
            ? sleeve
            : L.skin,
        { seg: 8, mot: 0.1 },
      );
      if (out === 'coat' || out === 'sweater' || out === 'robe' || out === 'tunic')
        f.cyl([0, -A2 * 0.72, 0], ra * 1.0, ra * 1.04, 0.05, shade(sleeve, 1.25), { seg: 8, mot: 0.1 });
      // hand: mitt/fist; paws for animals
      f.box([0, -A2 - 0.015, 0], [0.066 * slim + 0.01, 0.062, 0.078], 0.02, hand, { mot: 0.08 });
      f.ell([side * 0.026, -A2 + 0.01, 0], [0.014, 0.014, 0.032], hand, { seg: 6 });
      if (kind === 'dino' || kind === 'shade' || kind === 'skull')
        for (let i = 0; i < 3; i++)
          f.cone([0, -A2 - 0.075, -0.025 + i * 0.025], 0.008, 0.04, kind === 'dino' ? 0xe9e1c8 : hand, {
            seg: 4,
            rot: [Math.PI, 0, 0],
          });
      const rl = 0.075 * slim * Math.min(1.15, w);
      const longRobe = out === 'robe' || out === 'dress';
      t.limb([0, 0.02, 0], [0, -T1, 0], rl * 1.05, rl * 0.78, trousers, { seg: 8, mot: 0.08 });
      if (out === 'coat') t.ell([0, -0.07, 0], [0.09, 0.12, 0.085], L.top, { seg: 9, mot: 0.08 });
      sh.limb([0, 0, 0], [0, -T2 * 0.9, 0], rl * 0.78, rl * 0.62, longRobe ? L.skin : trousers, { seg: 8, mot: 0.08 });
      sh.ell([0, 0, 0], [rl * 0.8, rl * 0.8, rl * 0.8], trousers, { seg: 7 });
      if (
        kind === 'dino' ||
        kind === 'pup' ||
        kind === 'cat' ||
        kind === 'bear' ||
        kind === 'koala' ||
        kind === 'rabbit' ||
        kind === 'pig' ||
        kind === 'tapir'
      ) {
        sh.limb([0, 0, 0], [0, -T2 * 0.9, 0], rl * 0.78, rl * 0.62, L.skin, { seg: 8, mot: 0.12 });
        t.limb([0, 0.02, 0], [0, -T1, 0], rl * 1.05, rl * 0.78, L.skin, { seg: 8, mot: 0.12 });
      }
      // boot / foot
      if (kind === 'human' || kind === 'doll' || kind === 'robot' || kind === 'spud') {
        sh.cyl([0, -T2 + 0.09, 0], rl * 0.9, rl * 0.74, 0.18, shoe, { seg: 9, mot: 0.1 });
      } else {
        sh.ell([0, -T2 + 0.04, 0], [rl * 0.7, 0.05, rl * 0.7], L.skin, { seg: 7 });
      }
      const fc =
        kind === 'human' ||
        kind === 'doll' ||
        kind === 'robot' ||
        kind === 'spud' ||
        kind === 'skull' ||
        kind === 'shade'
          ? shoe
          : L.skin;
      ft.ell([0, -0.035, 0.05], [0.052 * slim + 0.012, 0.034, 0.088], fc, { seg: 10, mot: 0.1 });
      ft.cyl([0, -0.012, 0], 0.054 * slim, 0.058 * slim, 0.05, fc, { seg: 8, mot: 0.1 });
      if (fc === shoe) ft.box([0, -0.063, 0.04], [0.1, 0.02, 0.18], 0.007, shade(shoe, 0.45), { ao: 0.1 });
      if (kind === 'dino')
        for (let i = 0; i < 3; i++)
          ft.cone([-0.03 + i * 0.03, -0.04, 0.135], 0.012, 0.035, 0xe9e1c8, { seg: 4, rot: [Math.PI / 2, 0, 0] });
    }
    return { u: fin(u, s, 'u'), f: fin(f, s, 'f'), t: fin(t, s, 't'), sh: fin(sh, s, 'sh'), ft: fin(ft, s, 'ft') };
  };
  const l = mk(1);
  const r = mk(-1);
  return { uL: l.u, uR: r.u, fL: l.f, fR: r.f, tL: l.t, tR: r.t, sL: l.sh, sR: r.sh, ftL: l.ft, ftR: r.ft };
}

function chainsFor(c: Ctx, s: number): ChainDef[] {
  const L = c.L;
  const out: ChainDef[] = [];
  const sd = (L.seed ?? 0.5) * 5;
  if (L.tail) {
    const tb = new MeshBuilder();
    const tb2 = new MeshBuilder();
    const kind = L.kind;
    const col = L.skin;
    if (kind === 'dino') {
      tb.limb([0, 0, 0], [0, -0.0, -0.22], 0.09, 0.06, col, { seg: 8, mot: 0.12 });
      tb2.limb([0, 0, 0], [0, 0, -0.22], 0.06, 0.012, col, { seg: 8, mot: 0.12 });
      for (let i = 0; i < 3; i++) tb.cone([0, 0.07, -0.05 - i * 0.06], 0.025, 0.05, c.skin2, { seg: 5 });
    } else if (kind === 'cat' || kind === 'pup' || kind === 'rabbit' || kind === 'pig') {
      tb.limb([0, 0, 0], [0, 0.0, -0.1], 0.03, 0.026, col, { seg: 6, mot: 0.12 });
      tb2.ell(
        [0, 0, -0.05],
        [kind === 'rabbit' || kind === 'pig' ? 0.045 : 0.03, kind === 'cat' || kind === 'pup' ? 0.05 : 0.045, 0.1],
        kind === 'cat' ? c.skin2 : col,
        { seg: 8, mot: 0.12 },
      );
    } else {
      tb.ell([0, 0, -0.04], [0.05, 0.05, 0.05], col, { seg: 8, mot: 0.12 });
    }
    // tails are built pointing along -Z then hung from a pitched pivot
    const hang = (b: MeshBuilder, n: string): Part => {
      const g = b.build(n);
      g.rotateX(Math.PI / 2);
      g.scale(s, s, s);
      return { matte: g };
    };
    const segs = [{ part: hang(tb, 'tail0'), len: 0.2 * s }];
    if (tb2.pos.length) segs.push({ part: hang(tb2, 'tail1'), len: 0.18 * s });
    out.push({
      name: 'tail',
      parent: 'hips',
      at: [0, 0.0, -0.1 * s],
      segs,
      base: [kind === 'dino' ? 1.2 : 0.9, 0],
      stream: 0.2,
      sway: 0.18,
      wind: 0,
      freq: 3.2,
      phase: sd,
      axis: 1,
      side: 1,
    });
  }
  if (L.cape !== undefined) {
    const cb = new MeshBuilder();
    cb.ell([0, -0.17, -0.01], [0.17, 0.2, 0.025], L.cape, { seg: 10, mot: 0.1 });
    cb.ell([0, -0.37, -0.01], [0.18, 0.06, 0.026], shade(L.cape, 0.75), { seg: 10, mot: 0.1 });
    out.push({
      name: 'cape',
      parent: 'spine',
      at: [0, 0.31 * s, -0.12 * s],
      segs: [{ part: fin(cb, s, 'cape'), len: 0.4 * s }],
      base: [0.1, 0],
      stream: 0.55,
      sway: 0.07,
      wind: 0.1,
      freq: 1.8,
      phase: sd,
      axis: 2,
      side: 1,
    });
  }
  // hairstyle chains that move: pony / bun-less long hair
  if ((L.hair === 'pony' || L.hair === 'long') && (L.kind === 'human' || L.kind === 'doll')) {
    const hb = new MeshBuilder();
    const hc = L.hairCol ?? 0x4a3020;
    hb.lock([0, 0, 0], [0, -0.2, -0.01], 0.05, [0, 0, -0.01], hc, { seg: 6 });
    out.push({
      name: 'hair',
      parent: 'head',
      at: [0, 0.2 * s, -0.17 * s],
      segs: [{ part: fin(hb, s, 'hair'), len: 0.2 * s }],
      base: [0.3, 0],
      stream: 0.4,
      sway: 0.1,
      wind: 0.1,
      freq: 2.2,
      phase: sd,
      axis: 2,
      side: 1,
    });
  }
  return out;
}

export function buildLookParts(L: Look): BipedParts {
  const s = L.H / 1.65;
  const R = rng((L.seed ?? 0.5) * 100000 + 17);
  const skin2 = L.skin2 ?? mix(L.skin, 0xffffff, 0.45);
  const c: Ctx = { L, R, fur: L.kind !== 'human', skin2 };
  const base = dimsFor(s, L.long ?? 1);
  const small = traveller(L);
  const D = small ? smallFrame(L, s, base) : base;
  const town = L.kind === 'human' && L.outfit !== 'rags' && L.outfit !== 'armor';
  if (town) fitAdult(L, D, s);
  const hd = town
    ? features(L, s, (h) => hairAndHat(h, { ...c, L: { ...L, hair: 'none', glasses: false, beard: undefined } }))
    : buildHead(c, s);
  const coat = small ? outfit(L, s, D) : town ? clothes(L, s, D) : null;
  const tt = coat ?? buildTorso(c, s);
  const li = coat ?? buildLimbs(c, s, D);
  const hq = !!L.hq;
  return {
    dims: D,
    hips: tt.hips,
    torso: tt.torso,
    head: hd.head,
    eyes: hd.eyes,
    lids: hd.lids,
    mouth: hd.mouth,
    brows: hd.brows,
    uArmL: li.uL,
    fArmL: li.fL,
    uArmR: li.uR,
    fArmR: li.fR,
    thighL: li.tL,
    shinL: li.sL,
    footL: li.ftL,
    thighR: li.tR,
    shinR: li.sR,
    footR: li.ftR,
    chains: chainsFor(c, s),
    eyeAt: hd.eyeAt,
    mouthAt: hd.mouthAt,
    browAt: hd.browAt,
    gait: L.gait ?? 1.9 / Math.sqrt(Math.max(0.5, s)),
    stride: Math.min(1.1, 0.9 + 0.1 / Math.max(0.6, s)),
    energy: L.energy ?? 1,
    headScale: small ? (L.head ?? 1.17) * 1.52 : town ? Math.min(1.498, (L.head ?? 1.016) * 1.31) : (L.head ?? 1.1),
    armFwd: L.armFwd ?? 0,
    hunch: L.hunch ?? 0,
    seed: L.seed ?? 0.5,
    hq,
    armOut: small ? 0.17 : town ? 0.126 : 0.09,
    tools: true,
  };
}
