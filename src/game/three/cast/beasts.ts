// Four-legged animals, birds, blobs and spiders: builders (species looks) and their rigs/pose engines.
import * as THREE from 'three';
import { regalia } from './regalia.ts';
import { mountedRider } from './jockey.ts';
import type { Clip } from '../../../core/types.ts';
import { dizzyGeo, type ActorImpl } from './biped.ts';
import {
  Blender,
  blinkAt,
  clamp,
  joint,
  MeshBuilder,
  mix,
  mkMesh,
  pulse,
  rng,
  sat,
  shade,
  smooth,
  TAU,
  type Mats,
  type V3,
} from './kit.ts';

const INK = 0x1c110c;

// ======================================================================= shared bits
interface Pt {
  matte?: THREE.BufferGeometry | null;
  glow?: THREE.BufferGeometry | null;
}
function fin(b: MeshBuilder, name: string): THREE.BufferGeometry {
  return b.build(name);
}
function countTris(root: THREE.Object3D, seen: Set<THREE.BufferGeometry>): number {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !seen.has(m.geometry)) {
      seen.add(m.geometry);
      n += (m.geometry.getIndex()?.count ?? 0) / 3;
    }
  });
  return n;
}
function countDraws(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) n++;
  });
  return n;
}
function addPt(
  p: Pt | null | undefined,
  par: THREE.Object3D,
  mats: Mats,
  name: string,
  geos: THREE.BufferGeometry[],
): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  if (!p) return out;
  if (p.matte) {
    out.push(mkMesh(p.matte, mats.matte, name, par));
    geos.push(p.matte);
  }
  if (p.glow) {
    out.push(mkMesh(p.glow, mats.glow, name + 'G', par));
    geos.push(p.glow);
  }
  return out;
}
function eyePair(
  e: MeshBuilder,
  lid: MeshBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  col: number,
  skin: number,
  tilt = 0,
): void {
  for (const sd of [-1, 1]) {
    e.ell([sd * x, y, z], [r * 1.1, r * 1.2, r * 0.7], 0xf3ecdf, { seg: 8, ao: 0.05, mot: 0, rot: [0, sd * tilt, 0] });
    e.ell([sd * x, y - r * 0.05, z + r * 0.25], [r * 0.85, r * 1.0, r * 0.6], col, {
      seg: 8,
      ao: 0,
      mot: 0,
      rot: [0, sd * tilt, 0],
    });
    e.ell([sd * x, y - r * 0.05, z + r * 0.5], [r * 0.45, r * 0.6, r * 0.4], 0x0b0605, {
      seg: 6,
      ao: 0,
      mot: 0,
      rot: [0, sd * tilt, 0],
    });
    e.ell([sd * x - r * 0.3, y + r * 0.35, z + r * 0.75], [r * 0.25, r * 0.28, r * 0.2], 0xffffff, {
      seg: 5,
      ao: 0,
      mot: 0,
    });
    lid.ell([sd * x, y, z], [r * 1.15, r * 1.2, r * 0.75], skin, { seg: 8, ao: 0, mot: 0.03, rot: [0, sd * tilt, 0] });
    lid.tube(
      [
        [sd * x - r, y - r * 0.1, z + r * 0.7],
        [sd * x, y - r * 0.4, z + r * 0.9],
        [sd * x + r, y - r * 0.1, z + r * 0.7],
      ],
      [r * 0.14, r * 0.16, r * 0.14],
      INK,
      { seg: 4, ao: 0, mot: 0 },
    );
  }
}
/** Fur: scatter soft tufts over the upper surface of an ellipsoid-ish body. */
function furTufts(
  b: MeshBuilder,
  c: V3,
  r: V3,
  n: number,
  col: number,
  R: () => number,
  len: number,
  dirBias: V3 = [0, 0, -1],
): void {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU;
    const e = (R() - 0.2) * 1.5;
    const d: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
    const root: V3 = [c[0] + d[0] * r[0] * 0.9, c[1] + d[1] * r[1] * 0.9, c[2] + d[2] * r[2] * 0.9];
    const tip: V3 = [
      root[0] + d[0] * len * 0.5 + dirBias[0] * len,
      root[1] + d[1] * len * 0.5 + dirBias[1] * len,
      root[2] + d[2] * len * 0.5 + dirBias[2] * len,
    ];
    b.blade(root, tip, len * 0.28, len * 0.2, shade(col, 0.85 + R() * 0.3), { seg: 5, mot: 0.1 });
  }
}

// ======================================================================= quadrupeds
export type QuadSpecies =
  'pig' | 'cow' | 'sheep' | 'wolf' | 'cat' | 'llama' | 'horse' | 'dog' | 'fox' | 'goat' | 'coinpig' | 'springdog';
export interface QuadLook {
  species: QuadSpecies;
  /** body length, radius, leg height */
  len: number;
  r: number;
  legH: number;
  neck: number;
  coat: number;
  coat2: number;
  patch?: number;
  eye?: number;
  seed: number;
  sx?: number;
}
export function quadPreset(sp: QuadSpecies, seed: number): QuadLook {
  const R = rng(seed * 7777 + 3);
  const j = (c: number, a = 0.08): number => shade(c, 1 - a + R() * a * 2);
  switch (sp) {
    case 'pig':
      return {
        species: sp,
        len: 0.62,
        r: 0.26,
        legH: 0.22,
        neck: 0.1,
        coat: j(0xd9a193),
        coat2: 0xe8c0b2,
        eye: 0x2a1a12,
        seed,
      };
    case 'coinpig':
      return {
        species: sp,
        len: 0.56,
        r: 0.28,
        legH: 0.2,
        neck: 0.08,
        coat: 0xe9b28a,
        coat2: 0xf0cfa6,
        patch: 0x3f7a76,
        eye: 0x1c110c,
        seed,
      };
    case 'cow':
      return {
        species: sp,
        len: 1.0,
        r: 0.36,
        legH: 0.55,
        neck: 0.22,
        coat: 0xf0e8da,
        coat2: 0xe7c9b8,
        patch: j(0x3b2a22, 0.2),
        eye: 0x2a1a12,
        seed,
      };
    case 'sheep':
      return {
        species: sp,
        len: 0.7,
        r: 0.3,
        legH: 0.4,
        neck: 0.16,
        coat: 0xeae1cc,
        coat2: 0x3a2f2a,
        eye: 0xb88b3a,
        seed,
      };
    case 'wolf':
      return {
        species: sp,
        len: 0.78,
        r: 0.22,
        legH: 0.42,
        neck: 0.18,
        coat: j(0x8a8680),
        coat2: 0xd8d2c4,
        eye: 0xd6a334,
        seed,
      };
    case 'dog':
      return {
        species: sp,
        len: 0.64,
        r: 0.2,
        legH: 0.34,
        neck: 0.14,
        coat: j(0xb78a52),
        coat2: 0xf0dfc0,
        patch: 0x5a3a24,
        eye: 0x3a2417,
        seed,
      };
    case 'springdog':
      return {
        species: sp,
        len: 0.9,
        r: 0.17,
        legH: 0.3,
        neck: 0.12,
        coat: 0xc99556,
        coat2: 0xf0dfc0,
        patch: 0x7a8b9a,
        eye: 0x2a1a12,
        seed,
      };
    case 'fox':
      return {
        species: sp,
        len: 0.6,
        r: 0.17,
        legH: 0.32,
        neck: 0.12,
        coat: 0xc2662d,
        coat2: 0xf3e6d0,
        patch: 0x2c1f19,
        eye: 0x3a2417,
        seed,
      };
    case 'cat':
      return {
        species: sp,
        len: 0.5,
        r: 0.15,
        legH: 0.24,
        neck: 0.1,
        coat: j(0xa8772e, 0.1),
        coat2: 0xf1e4cf,
        patch: 0x5a3a1c,
        eye: 0x7ab648,
        seed,
      };
    case 'llama':
      return {
        species: sp,
        len: 0.8,
        r: 0.28,
        legH: 0.7,
        neck: 0.62,
        coat: j(0xe4d7c0),
        coat2: 0xb89a7c,
        eye: 0x3a2417,
        seed,
      };
    case 'horse':
      return {
        species: sp,
        len: 1.05,
        r: 0.32,
        legH: 0.75,
        neck: 0.5,
        coat: j(0x8c5a34),
        coat2: 0x2e2018,
        patch: 0xefe6d2,
        eye: 0x2a1a12,
        seed,
      };
    default:
      return {
        species: sp,
        len: 0.6,
        r: 0.22,
        legH: 0.38,
        neck: 0.15,
        coat: j(0xc8c0ae),
        coat2: 0xf0e6d4,
        patch: 0x6b6258,
        eye: 0x6a4a22,
        seed,
      };
  }
}

export interface QuadParts {
  body: Pt;
  neck: Pt;
  head: Pt;
  eyes: Pt;
  lids: Pt;
  earL: Pt;
  earR: Pt;
  tail: Pt[];
  tailLen: number;
  /** Resting pitch in radians for a pre-shaped tail. */
  tailPitch?: number;
  earAngle?: number;
  upF: Pt;
  loF: Pt;
  upB: Pt;
  loB: Pt;
  /** geometry per side so that left and right can mirror */
  upFR: Pt;
  loFR: Pt;
  upBR: Pt;
  loBR: Pt;
  bodyY: number;
  shX: number;
  shZ: number;
  hipZ: number;
  u: number;
  l: number;
  neckAt: V3;
  neckVec: V3;
  eyeAt: V3;
  earAt: V3;
  tailAt: V3;
  gait: number;
  height: number;
  energy: number;
  seed: number;
}

export function buildQuad(L: QuadLook): QuadParts {
  const R = rng(L.seed * 99991 + 5);
  const { len, r, legH, species: sp } = L;
  const longNeck = sp === 'llama' || sp === 'horse';
  const bodyY = legH + r * 0.82;
  const u = legH * (longNeck ? 0.5 : 0.52);
  const l = legH - u;
  const shX = r * 0.62;
  const shZ = len * 0.32;
  const hipZ = -len * 0.32;
  const b = new MeshBuilder();
  const wool = sp === 'sheep';
  const hairy =
    wool ||
    sp === 'wolf' ||
    sp === 'fox' ||
    sp === 'cat' ||
    sp === 'dog' ||
    sp === 'springdog' ||
    sp === 'goat' ||
    sp === 'llama';
  // barrel
  b.ell([0, 0, 0], [r * 0.96, r, len * 0.52], L.coat, { seg: 14, mot: 0.1 });
  b.ell([0, r * 0.05, len * 0.27], [r * 1.0, r * 1.05, len * 0.26], L.coat, { seg: 12, mot: 0.1 });
  b.ell([0, 0, -len * 0.27], [r * 0.98, r * 1.0, len * 0.26], L.coat, { seg: 12, mot: 0.1 });
  b.ell([0, -r * 0.42, 0], [r * 0.78, r * 0.62, len * 0.42], L.coat2, { seg: 12, mot: 0.1, ao: 0.1 });
  if (sp === 'cow') {
    for (let i = 0; i < 5; i++)
      b.ell(
        [(R() - 0.5) * r * 1.6, (R() - 0.2) * r * 0.8, (R() - 0.5) * len * 0.8],
        [0.12 + R() * 0.1, 0.1 + R() * 0.1, 0.12 + R() * 0.1],
        L.patch!,
        { seg: 8, mot: 0.1, scl: [1, 1, 1] },
      );
    b.ell([0, -r * 0.75, -len * 0.22], [0.09, 0.07, 0.1], 0xe8a6a0, { seg: 8 });
  }
  if (sp === 'dog' || sp === 'fox' || sp === 'cat') {
    for (let i = 0; i < 4; i++)
      b.ell(
        [(R() - 0.5) * r * 1.3, r * (0.5 + R() * 0.4), (R() - 0.5) * len * 0.7],
        [0.06 + R() * 0.05, 0.03, 0.07 + R() * 0.05],
        L.patch!,
        { seg: 7, mot: 0.1 },
      );
  }
  if (sp === 'springdog') {
    // a coil-spring middle: rings of steel-blue wire around the body
    for (let i = 0; i < 9; i++)
      b.ring([0, 0, -len * 0.3 + i * len * 0.075], r * 1.0, 0.016, L.patch!, { rot: [0, 0, 0], seg: 12 });
  }
  if (sp === 'coinpig') {
    // glazed coin bank: slot on the back, painted teal band, little cork
    b.box([0, r * 0.98, -0.02], [0.2, 0.025, 0.035], 0.008, 0x2a1a14, { ao: 0 });
    b.cyl([0, 0.0, 0], 1, 1, 0.1, L.patch!, { seg: 18, scl: [r * 0.98, 1, r * 1.0], rot: [0, 0, 0] });
    b.ell([0, 0, -len * 0.5], [0.025, 0.025, 0.02], 0x8a6a3c, { seg: 6 });
  }
  if (wool) {
    for (let i = 0; i < 64; i++) {
      const a = R() * TAU;
      const e = R() * 2.4 - 0.7;
      b.ell(
        [Math.cos(a) * Math.cos(e) * r * 0.95, Math.sin(e) * r * 0.95, (R() - 0.5) * len * 0.95],
        [0.1, 0.1, 0.1],
        shade(L.coat, 0.88 + R() * 0.22),
        { seg: 6, mot: 0.1 },
      );
    }
  } else if (hairy) {
    furTufts(b, [0, 0, 0], [r, r, len * 0.5], sp === 'wolf' ? 46 : 30, L.coat, R, 0.1, [0, 0, -0.6]);
  }
  if (sp === 'horse' || sp === 'llama') {
    // saddle blanket
    if (sp === 'horse') b.box([0, r * 0.92, 0], [r * 1.5, 0.04, 0.34], 0.02, 0x7a2f33, { mot: 0.1 });
    if (sp === 'llama') b.box([0, r * 0.9, 0.02], [r * 1.5, 0.05, 0.34], 0.02, 0xb04a3a, { mot: 0.1 });
    if (sp === 'llama') b.box([0, r * 0.93, 0.02], [r * 1.52, 0.01, 0.06], 0.005, 0xe6c773, { mot: 0.1 });
  }
  const body = { matte: fin(b, `quad.body.${sp}`) };

  // neck
  const nk = new MeshBuilder();
  const nv: V3 = longNeck ? [0, L.neck * 0.8, L.neck * 0.55] : [0, L.neck * 0.45, L.neck * 0.8];
  nk.limb([0, 0, 0], nv, r * 0.55, r * (longNeck ? 0.34 : 0.5), L.coat, { seg: 10, mot: 0.1 });
  if (sp === 'horse')
    nk.tube(
      [
        [0, r * 0.4, -0.04],
        [0, nv[1] * 0.6 + r * 0.3, nv[2] * 0.5 - 0.04],
        [0, nv[1] + r * 0.28, nv[2] - 0.06],
      ],
      [0.04, 0.05, 0.04],
      L.coat2,
      { seg: 6, mot: 0.1 },
    );
  if (hairy)
    furTufts(nk, [0, nv[1] * 0.5, nv[2] * 0.5], [r * 0.5, nv[1] * 0.5, r * 0.5], 10, L.coat, R, 0.08, [0, 0, -0.5]);
  if (sp === 'coinpig') nk.ring([0, 0.02, 0.06], 0.17, 0.02, 0xc43f4a, { seg: 12, rot: [Math.PI / 2 - 0.3, 0, 0] });
  const neck = { matte: fin(nk, `quad.neck.${sp}`) };

  // head (origin at the neck tip)
  const h = new MeshBuilder();
  const e = new MeshBuilder();
  const lid = new MeshBuilder();
  const hs = sp === 'cow' ? 1.25 : sp === 'llama' ? 0.75 : sp === 'horse' ? 1.0 : sp === 'cat' ? 0.85 : 1;
  const hr = r * 0.62 * hs;
  h.ell([0, 0.02, 0.04], [hr, hr * 0.95, hr * 1.05], L.coat, { seg: 12, mot: 0.1 });
  let snoutLen = hr * 1.0;
  let snoutR = hr * 0.55;
  if (sp === 'wolf' || sp === 'dog' || sp === 'fox' || sp === 'springdog') {
    snoutLen = hr * (sp === 'fox' ? 1.35 : 1.1);
    snoutR = hr * (sp === 'fox' ? 0.36 : 0.45);
  }
  if (sp === 'horse') {
    snoutLen = hr * 1.7;
    snoutR = hr * 0.5;
  }
  if (sp === 'llama') {
    snoutLen = hr * 0.8;
    snoutR = hr * 0.5;
  }
  if (sp === 'cat') {
    snoutLen = hr * 0.35;
    snoutR = hr * 0.42;
  }
  if (sp === 'pig' || sp === 'coinpig') {
    snoutLen = hr * 0.6;
    snoutR = hr * 0.5;
  }
  if (sp === 'cow') {
    snoutLen = hr * 0.8;
    snoutR = hr * 0.62;
  }
  const sCol =
    sp === 'cow' || sp === 'pig' || sp === 'coinpig' ? 0xe8aaa4 : sp === 'horse' ? shade(L.coat, 0.8) : L.coat2;
  h.ell([0, -hr * 0.2, hr * 0.7 + snoutLen * 0.5], [snoutR, snoutR * (sp === 'horse' ? 0.9 : 0.8), snoutLen], sCol, {
    seg: 10,
    mot: 0.1,
  });
  const tipZ = hr * 0.7 + snoutLen * 1.35;
  h.ell(
    [0, -hr * 0.12, tipZ],
    [
      snoutR * (sp === 'pig' || sp === 'coinpig' ? 0.95 : 0.4),
      snoutR * (sp === 'pig' || sp === 'coinpig' ? 0.85 : 0.35),
      snoutR * 0.38,
    ],
    sp === 'pig' || sp === 'coinpig' ? 0xd88a8a : 0x24150f,
    { seg: 8, ao: 0, mot: 0.05 },
  );
  if (sp === 'pig' || sp === 'coinpig')
    for (const sd of [-1, 1])
      h.ell([sd * snoutR * 0.3, -hr * 0.12, tipZ + snoutR * 0.3], [0.012, 0.02, 0.01], 0x3a1a1a, { seg: 5, ao: 0 });
  if (sp === 'cow')
    for (const sd of [-1, 1])
      h.cone([sd * hr * 0.85, hr * 0.8, -0.0], 0.025, 0.14, 0xe9e0c8, { seg: 6, rot: [0, 0, -sd * 0.9] });
  if (sp === 'goat')
    for (const sd of [-1, 1])
      h.cone([sd * hr * 0.5, hr * 1.0, -0.02], 0.02, 0.16, 0xd8cfb4, { seg: 6, rot: [-0.4, 0, -sd * 0.3] });
  if (sp === 'llama')
    h.ell([0, hr * 0.95, 0.0], [hr * 0.7, hr * 0.5, hr * 0.7], shade(L.coat, 1.05), { seg: 9, mot: 0.12 });
  if (sp === 'horse')
    h.limb([0, hr * 0.85, -0.02], [0, hr * 0.45, hr * 1.5], 0.022, 0.016, 0xefe6d2, { seg: 5, mot: 0 });
  if (sp === 'wolf' || sp === 'dog' || sp === 'fox' || sp === 'cat') {
    // whisker spots and brow marks
    for (const sd of [-1, 1])
      h.ell([sd * hr * 0.4, hr * 0.5, hr * 0.85], [0.03, 0.012, 0.02], shade(L.coat2, 1.0), { seg: 6, ao: 0 });
  }
  if (sp === 'sheep') {
    h.ell([0, hr * 0.8, 0.0], [hr * 0.9, hr * 0.5, hr * 0.8], L.coat, { seg: 9, mot: 0.1 });
    h.ell([0, 0.02, 0.04], [hr * 0.85, hr * 0.9, hr * 1.0], L.coat2, { seg: 10, mot: 0.1 });
    h.ell([0, -hr * 0.2, hr * 1.0], [hr * 0.5, hr * 0.5, hr * 0.7], L.coat2, { seg: 9, mot: 0.1 });
  }
  if (hairy && sp !== 'sheep' && sp !== 'llama')
    furTufts(h, [0, 0.0, 0.0], [hr, hr, hr], 8, L.coat, R, 0.06, [0, 0, -0.5]);
  // Follow the surface of the skull, including the head centre offset.
  // Small animals otherwise lose both eyes beneath their coat.
  const ex = hr * (longNeck ? 0.63 : 0.524);
  const ey = hr * 0.249;
  const ez = 0.04 + hr * 1.05 * Math.sqrt(1 - (ex / hr) ** 2 - (ey / (hr * 0.95)) ** 2) - 0.014 * hr;
  const er = hr * 0.22;
  eyePair(e, lid, ex, 0.02 + ey, ez, er, L.eye ?? INK, L.coat, longNeck || sp === 'cow' ? 0.62 : 0.46);
  const head = { matte: fin(h, `quad.head.${sp}`) };
  const eyes = { matte: fin(e, `quad.eyes.${sp}`) };
  const lids = { matte: fin(lid, `quad.lids.${sp}`) };

  // ears
  const mkEar = (sd: number): Pt => {
    const eb = new MeshBuilder();
    const ec =
      sp === 'cat' || sp === 'wolf' || sp === 'fox'
        ? L.coat
        : sp === 'cow'
          ? (L.patch ?? L.coat)
          : sp === 'sheep'
            ? L.coat2
            : sp === 'pig' || sp === 'coinpig'
              ? L.coat
              : L.coat;
    const inner = sp === 'cat' || sp === 'fox' || sp === 'wolf' ? 0xe0a09a : shade(ec, 1.15);
    switch (sp) {
      case 'cat':
      case 'wolf':
      case 'fox':
        eb.cone([0, hr * 0.5, 0], hr * 0.34, hr * (sp === 'cat' ? 0.8 : 0.9), ec, { seg: 6, scl: [1, 1, 0.5] });
        eb.cone([0, hr * 0.46, 0.012], hr * 0.2, hr * 0.62, inner, { seg: 6, scl: [1, 1, 0.5], ao: 0 });
        break;
      case 'dog':
      case 'springdog':
      case 'goat':
        eb.blade([0, 0, 0], [sd * hr * 0.55, -hr * 0.7, 0.01], hr * 0.28, hr * 0.12, shade(L.patch ?? ec, 0.9), {
          seg: 7,
          mot: 0.1,
        });
        break;
      case 'llama':
      case 'horse':
        eb.cone([0, hr * 0.45, 0], hr * 0.22, hr * 0.8, ec, { seg: 6, scl: [1, 1, 0.55] });
        break;
      case 'cow':
        eb.blade([0, 0, 0], [sd * hr * 0.8, hr * 0.05, 0.0], hr * 0.2, hr * 0.08, ec, { seg: 7 });
        break;
      case 'sheep':
        eb.blade([0, 0, 0], [sd * hr * 0.8, -hr * 0.1, 0.0], hr * 0.2, hr * 0.08, ec, { seg: 7 });
        break;
      default:
        eb.cone([0, hr * 0.3, 0], hr * 0.3, hr * 0.65, ec, { seg: 6, scl: [1, 1, 0.5], rot: [0.2, 0, -sd * 0.5] });
        eb.cone([0, hr * 0.28, 0.01], hr * 0.18, hr * 0.45, inner, {
          seg: 6,
          scl: [1, 1, 0.5],
          rot: [0.2, 0, -sd * 0.5],
          ao: 0,
        });
    }
    return { matte: fin(eb, `quad.ear.${sp}.${sd}`) };
  };

  // tail
  const tl: Pt[] = [];
  let tailLen = 0.15;
  const tb = new MeshBuilder();
  const tb2 = new MeshBuilder();
  switch (sp) {
    case 'pig':
    case 'coinpig':
      tb.tube(
        [
          [0, 0, 0],
          [0.02, -0.05, -0.03],
          [-0.03, -0.1, -0.02],
          [0.0, -0.12, 0.02],
        ],
        [0.012, 0.011, 0.01, 0.006],
        L.coat,
        { seg: 5 },
      );
      tailLen = 0.1;
      break;
    case 'cow':
      tb.limb([0, 0, 0], [0, -0.3, 0], 0.025, 0.018, L.coat, { seg: 6 });
      tb2.limb([0, 0, 0], [0, -0.12, 0], 0.018, 0.012, L.coat, { seg: 6 });
      tb2.ell([0, -0.17, 0], [0.045, 0.085, 0.045], L.patch ?? 0x2a1c16, { seg: 7, mot: 0.1 });
      tailLen = 0.3;
      break;
    case 'sheep':
      tb.ell([0, -0.06, 0], [0.07, 0.1, 0.07], L.coat, { seg: 7, mot: 0.12 });
      tailLen = 0.12;
      break;
    case 'wolf':
    case 'fox':
      tb.ell([0, -0.1, 0], [0.065, 0.16, 0.065], L.coat, { seg: 8, mot: 0.12 });
      tb2.ell([0, -0.1, 0], [0.07, 0.15, 0.07], sp === 'fox' ? L.coat2 : shade(L.coat, 0.8), { seg: 8, mot: 0.12 });
      tailLen = 0.22;
      break;
    case 'cat':
      tb.limb([0, 0, 0], [0, -0.2, 0], 0.03, 0.026, L.coat, { seg: 7, mot: 0.1 });
      tb2.limb([0, 0, 0], [0, -0.2, 0], 0.026, 0.02, L.patch ?? L.coat, { seg: 7, mot: 0.1 });
      tb2.ell([0, -0.2, 0], [0.022, 0.022, 0.022], L.patch ?? L.coat, { seg: 6 });
      tailLen = 0.2;
      break;
    case 'dog':
    case 'springdog':
      tb.limb([0, 0, 0], [0, -0.16, 0], 0.035, 0.028, L.coat, { seg: 7, mot: 0.1 });
      tb2.limb([0, 0, 0], [0, -0.14, 0], 0.028, 0.012, L.coat2, { seg: 7, mot: 0.1 });
      tailLen = 0.16;
      break;
    default:
      tb.limb([0, 0, 0], [0, -0.3, 0], 0.04, 0.03, L.coat2, { seg: 7, mot: 0.12 });
      tb2.limb([0, 0, 0], [0, -0.3, 0], 0.03, 0.012, L.coat2, { seg: 7, mot: 0.12 });
      tailLen = 0.3;
  }
  tl.push({ matte: fin(tb, `quad.tail0.${sp}`) });
  if (tb2.pos.length) tl.push({ matte: fin(tb2, `quad.tail1.${sp}`) });

  // legs
  const leg = (front: boolean, sd: number): { up: Pt; lo: Pt } => {
    const ub = new MeshBuilder();
    const lb = new MeshBuilder();
    const lr =
      r *
      (sp === 'cow'
        ? 0.3
        : sp === 'horse'
          ? 0.2
          : sp === 'llama'
            ? 0.16
            : sp === 'pig' || sp === 'coinpig'
              ? 0.3
              : 0.26);
    const col = sp === 'horse' && !front ? L.coat : sp === 'horse' ? L.coat : L.coat;
    const low =
      sp === 'horse'
        ? L.coat2
        : sp === 'wolf' || sp === 'dog' || sp === 'cat' || sp === 'fox'
          ? L.coat2
          : sp === 'sheep'
            ? L.coat2
            : sp === 'cow'
              ? L.coat
              : col;
    ub.limb([0, 0, 0], [0, -u, 0], lr * 1.3, lr * 0.9, col, { seg: 8, mot: 0.1 });
    if (!front) ub.ell([0, -u * 0.15, 0], [lr * 1.5, u * 0.4, lr * 1.5], col, { seg: 8, mot: 0.1 });
    lb.limb([0, 0, 0], [0, -l + lr * 0.5, 0], lr * 0.9, lr * 0.75, low, { seg: 8, mot: 0.1 });
    if (
      sp === 'cow' ||
      sp === 'horse' ||
      sp === 'llama' ||
      sp === 'sheep' ||
      sp === 'pig' ||
      sp === 'coinpig' ||
      sp === 'goat'
    ) {
      lb.ell([0, -l + lr * 0.55, lr * 0.2], [lr * 0.85, lr * 0.55, lr * 1.1], sp === 'sheep' ? L.coat2 : 0x2c211b, {
        seg: 8,
        mot: 0.05,
      });
    } else {
      lb.ell([0, -l + lr * 0.35, lr * 0.55], [lr * 0.95, lr * 0.5, lr * 1.45], low, { seg: 8, mot: 0.1 });
      for (let i = -1; i <= 1; i++)
        lb.ell([i * lr * 0.45, -l + lr * 0.25, lr * 1.8], [lr * 0.22, lr * 0.22, lr * 0.3], shade(low, 0.65), {
          seg: 5,
          ao: 0,
        });
    }
    if (sp === 'sheep') ub.ell([0, -u * 0.1, 0], [lr * 1.7, u * 0.35, lr * 1.7], L.coat, { seg: 7, mot: 0.12 });
    void sd;
    return {
      up: { matte: fin(ub, `quad.up.${sp}${front ? 'F' : 'B'}`) },
      lo: { matte: fin(lb, `quad.lo.${sp}${front ? 'F' : 'B'}`) },
    };
  };
  const F = leg(true, 1);
  const B = leg(false, 1);
  const eyeAt: V3 = [0, 0, 0];
  return {
    body,
    neck,
    head,
    eyes,
    lids,
    earL: mkEar(1),
    earR: mkEar(-1),
    tail: tl,
    tailLen,
    upF: F.up,
    loF: F.lo,
    upB: B.up,
    loB: B.lo,
    upFR: F.up,
    loFR: F.lo,
    upBR: B.up,
    loBR: B.lo,
    bodyY,
    shX,
    shZ,
    hipZ,
    u,
    l,
    neckAt: [0, r * 0.45, len * 0.4],
    neckVec: nv,
    eyeAt,
    earAt: [hr * 0.55, hr * 0.62, -hr * 0.1],
    tailAt: [0, r * 0.45, -len * 0.5],
    gait: sp === 'cat' || sp === 'fox' ? 2.4 : sp === 'horse' || sp === 'llama' || sp === 'cow' ? 1.5 : 2.0,
    height: bodyY + r + L.neck * 0.8 + hr,
    energy: sp === 'sheep' || sp === 'cow' ? 0.8 : 1.1,
    seed: L.seed,
  };
}

// quad channels
const QBY = 0;
const QBRX = 1;
const QBRY = 2;
const QBRZ = 3;
const QBPZ = 4;
const QNX = 5;
const QHX = 6;
const QHY = 7;
const QHZ = 8;
const QFL = 9; // FL hip x, knee x, hip z  (9,10)
const QFR = 11;
const QBL = 13;
const QBR = 15;
const QEAR = 17;
const QBLINK = 18;
const QMV = 19;
const QSIT = 20;
const QLIE = 21;
const QJUMP = 22;
const QDIZ = 23;
const QTAIL = 24;
const QNY = 25;
const QN = 26;

export function assembleQuad(P: QuadParts, mats: Mats, geos: THREE.BufferGeometry[]): ActorImpl {
  const root = new THREE.Group();
  root.name = 'actor';
  const body = joint(root, 'body', 0, P.bodyY, 0);
  addPt(P.body, body, mats, 'body', geos);
  const neck = joint(body, 'neck', P.neckAt[0], P.neckAt[1], P.neckAt[2]);
  addPt(P.neck, neck, mats, 'neck', geos);
  const head = joint(neck, 'head', P.neckVec[0], P.neckVec[1], P.neckVec[2]);
  addPt(P.head, head, mats, 'head', geos);
  const eg = joint(head, 'eyes', 0, 0, 0);
  const lg = joint(head, 'lids', 0, 0, 0);
  const eyes = addPt(P.eyes, eg, mats, 'eyes', geos);
  const lids = addPt(P.lids, lg, mats, 'lids', geos);
  for (const m of lids) m.visible = false;
  const earL = joint(head, 'earL', P.earAt[0], P.earAt[1], P.earAt[2]);
  const earR = joint(head, 'earR', -P.earAt[0], P.earAt[1], P.earAt[2]);
  addPt(P.earL, earL, mats, 'earL', geos);
  addPt(P.earR, earR, mats, 'earR', geos);
  const tails: THREE.Group[] = [];
  {
    let par: THREE.Object3D = body;
    let at: V3 = P.tailAt;
    P.tail.forEach((t, i) => {
      const g = joint(par, `tail${i}`, at[0], at[1], at[2]);
      addPt(t, g, mats, `tail${i}`, geos);
      tails.push(g);
      par = g;
      at = [0, -P.tailLen, 0];
    });
  }
  const mkLeg = (x: number, z: number, up: Pt, lo: Pt, nm: string): [THREE.Group, THREE.Group] => {
    const h = joint(body, `${nm}H`, x, -P.bodyY * 0 - 0.0, z);
    h.position.y = -P.u * 0 - (P.bodyY - P.u - P.l) * 0 - 0.0;
    h.position.y = -(P.bodyY - (P.u + P.l)) + 0.0;
    addPt(up, h, mats, `${nm}U`, geos);
    const k = joint(h, `${nm}K`, 0, -P.u, 0);
    addPt(lo, k, mats, `${nm}L`, geos);
    return [h, k];
  };
  const [fLh, fLk] = mkLeg(P.shX, P.shZ, P.upF, P.loF, 'fL');
  const [fRh, fRk] = mkLeg(-P.shX, P.shZ, P.upF, P.loF, 'fR');
  const [bLh, bLk] = mkLeg(P.shX, P.hipZ, P.upB, P.loB, 'bL');
  const [bRh, bRk] = mkLeg(-P.shX, P.hipZ, P.upB, P.loB, 'bR');
  const diz = new THREE.Group();
  diz.visible = false;
  diz.position.set(0, 0.3, 0);
  head.add(diz);
  mkMesh(dizzyGeo(), mats.glow, 'dizzy', diz).frustumCulled = false;

  const bl = new Blender(QN);
  const c = bl.cur;
  const t = bl.tgt;
  const u = P.u;
  const l = P.l;
  const gait = P.gait;
  const seed = P.seed;
  const energy = P.energy;
  const bodyY = P.bodyY;
  const legH = u + l;

  function pose(clip: Clip, time: number, phase: number, _tool: string | null, reduced: boolean): void {
    if (!Number.isFinite(time)) time = 0;
    const ph = !Number.isFinite(phase) ? 0 : clamp(phase, 0, 1);
    const ra = reduced ? 0.35 : 1;
    bl.begin(clip, time, reduced);
    const e = energy * ra;
    const breath = Math.sin(time * 2.1 + seed * 5);
    const idle = (): void => {
      t[QBY] += 0.008 * breath * e;
      t[QNX] += 0.04 * Math.sin(time * 0.7 + seed * 3) * e;
      t[QHY] += 0.35 * Math.sin(time * 0.43 + seed * 8) * e;
      t[QHX] += 0.06 * Math.sin(time * 0.9 + 1) * e;
      t[QEAR] += Math.max(0, Math.sin(time * 1.3 + seed * 11) ** 9) * 0.6;
      t[QTAIL] += 0.25;
      t[QFL] += 0.02;
      t[QFR] += 0.02;
      t[QBL] += -0.02;
      t[QBR] += -0.02;
    };
    const gaitCycle = (amp: number, spd: number): void => {
      const f = time * gait * spd * TAU;
      const s1 = Math.sin(f);
      const s2 = -s1;
      const A = 0.55 * amp;
      // diagonal pairs: FL+BR together, FR+BL together
      t[QFL] += A * s1;
      t[QBR] += A * s1;
      t[QFR] += A * s2;
      t[QBL] += A * s2;
      const K = 0.9 * amp;
      t[QFL + 1] += -K * 0.6 * Math.max(0, Math.cos(f));
      t[QBR + 1] += K * Math.max(0, Math.cos(f));
      t[QFR + 1] += -K * 0.6 * Math.max(0, -Math.cos(f));
      t[QBL + 1] += K * Math.max(0, -Math.cos(f));
      t[QBRZ] += 0.03 * amp * Math.cos(f);
      t[QBRY] += 0.05 * amp * s1;
      t[QBRX] += 0.02 * amp * Math.sin(f * 2);
      t[QNY] += 0.04 * amp * s1;
      t[QHX] += 0.05 * amp * Math.sin(f * 2);
      t[QTAIL] += 0.5 * amp;
      t[QMV] = 1;
    };
    switch (clip) {
      case 'idle':
        idle();
        break;
      case 'walk':
        idle();
        t[QHY] *= 0.3;
        gaitCycle(ra < 1 ? 0.85 : 1, 1);
        break;
      case 'talk': {
        idle();
        const sy = Math.abs(Math.sin(time * 8.7)) * Math.abs(Math.sin(time * 4.3 + 1));
        t[QHX] += -0.1 * sy;
        t[QNX] += -0.05 * sy;
        t[QBY] += 0.012 * sy * ra;
        t[QTAIL] += 0.6;
        t[QEAR] += 0.4;
        t[QHY] *= 0.3;
        break;
      }
      case 'wave': {
        idle();
        const w = Math.sin(time * 9);
        t[QBRX] += -0.14 * ra;
        t[QBPZ] += -0.03;
        t[QFR] += 1.0 + 0.3 * w * ra;
        t[QFR + 1] += -1.3 + 0.35 * w * ra;
        t[QNX] += -0.1;
        t[QHX] += -0.15;
        t[QBL] += 0.1;
        t[QBR] += 0.1;
        t[QTAIL] += 1.0;
        break;
      }
      case 'swing':
      case 'attack': {
        idle();
        const wind = smooth(ph / 0.3);
        const strike = sat((ph - 0.3) / 0.15);
        const rec = smooth((ph - 0.55) / 0.45);
        const w = wind * (1 - strike);
        const f = strike * (1 - rec);
        t[QBRX] += -0.2 * w + 0.12 * f;
        t[QBPZ] += (-0.1 * w + 0.22 * f) * ra;
        t[QNX] += -0.3 * w + 0.35 * f;
        t[QHX] += -0.25 * w + 0.4 * f;
        t[QFL] += 0.5 * f - 0.3 * w;
        t[QFR] += 0.5 * f - 0.3 * w;
        t[QBL] += -0.3 * f;
        t[QBR] += -0.3 * f;
        t[QBY] += -0.06 * w;
        break;
      }
      case 'fish':
        idle();
        t[QNX] += 0.45;
        t[QHX] += 0.5;
        t[QHY] *= 0.2;
        t[QBRX] += 0.08;
        t[QTAIL] += 0.3 * Math.sin(time * 3);
        break;
      case 'cheer': {
        idle();
        const f = time * 5.5;
        const up = Math.abs(Math.sin(f));
        t[QJUMP] = 0.2 * up * ra;
        t[QBRX] += -0.2 * (1 - up) * ra;
        t[QFL] += 0.6 * up;
        t[QFR] += 0.6 * up;
        t[QFL + 1] += -0.5 * up;
        t[QFR + 1] += -0.5 * up;
        t[QBL] += -0.3 * up;
        t[QBR] += -0.3 * up;
        t[QNX] += -0.3;
        t[QHX] += -0.3;
        t[QTAIL] += 1.4;
        t[QEAR] += 0.7;
        break;
      }
      case 'hurt': {
        const env = ph < 0.14 ? ph / 0.14 : 1 - smooth((ph - 0.14) / 0.86);
        t[QBRX] += -0.3 * env;
        t[QBPZ] += -0.1 * env * ra;
        t[QNX] += -0.3 * env;
        t[QHX] += -0.35 * env;
        t[QFL] += 0.5 * env;
        t[QFR] += 0.5 * env;
        t[QBL] += -0.35 * env;
        t[QBR] += -0.35 * env;
        t[QBLINK] += env;
        t[QEAR] += -1.0 * env;
        t[QBRZ] += 0.1 * Math.sin(ph * 25) * (1 - ph) * ra;
        t[QTAIL] += -0.5 * env;
        break;
      }
      case 'sleep': {
        t[QLIE] = 1;
        t[QBY] += 0.008 * breath;
        t[QBLINK] = 1;
        t[QNX] += 0.5;
        t[QHX] += 0.45;
        t[QHY] = 0.7;
        t[QHZ] += 0.2;
        t[QEAR] += -0.4;
        t[QTAIL] += 0.15;
        break;
      }
      case 'hop': {
        idle();
        const s = Math.sin(time * 7);
        const up = Math.max(0, s);
        t[QJUMP] = 0.3 * up * ra;
        const sq = 1 - up;
        t[QFL] += 0.6 * up - 0.2 * sq;
        t[QFR] += 0.6 * up - 0.2 * sq;
        t[QBL] += -0.6 * up + 0.2 * sq;
        t[QBR] += -0.6 * up + 0.2 * sq;
        t[QBRX] += -0.2 * up;
        t[QBY] += -0.05 * sq * ra;
        t[QTAIL] += 1.0;
        break;
      }
      case 'dizzy': {
        idle();
        const f = time * 2.6;
        t[QDIZ] = 1;
        t[QBRZ] += 0.12 * Math.cos(f) * ra;
        t[QBRX] += 0.08 * Math.sin(f) * ra;
        t[QBRY] += 0.2 * Math.sin(f * 0.7) * ra;
        t[QHZ] += 0.3 * Math.cos(f + 0.5) * ra;
        t[QHX] += 0.2 * Math.sin(f + 1) * ra;
        t[QHY] = 0.4 * Math.sin(f * 0.5) * ra;
        t[QEAR] += -0.6;
        t[QBLINK] += 0.5 + 0.4 * Math.sin(f * 3.1);
        t[QFL] += 0.1 * Math.sin(f);
        t[QFR] += -0.1 * Math.sin(f);
        break;
      }
      case 'calm':
        idle();
        t[QBY] += -0.01;
        t[QNX] += 0.15;
        t[QHX] += 0.1;
        t[QHY] *= 0.4;
        t[QBLINK] += 0.4;
        t[QTAIL] += 0.1;
        t[QEAR] += -0.2;
        break;
      default: {
        // 'look': sit up on the haunches, head raised
        idle();
        t[QSIT] = 1;
        t[QHX] += -0.5 - 0.05 * Math.sin(time * 1.2);
        t[QNX] += -0.2;
        t[QHY] *= 0.3;
        t[QEAR] += 0.5;
        t[QTAIL] += 0.6;
        break;
      }
    }
    t[QBLINK] = Math.min(1, t[QBLINK]! + blinkAt(time, seed));
    bl.finish();
    apply(time, ra);
  }

  function legSet(h: THREE.Group, k: THREE.Group, a: number, kn: number, front: boolean, side: number): number {
    h.rotation.set(-a, 0, side * 0.03);
    k.rotation.x = kn;
    void front;
    return u * Math.cos(a) + l * Math.cos(a - kn);
  }

  function apply(time: number, ra: number): void {
    const lie = c[QLIE]!;
    const sit = c[QSIT]!;
    // legs: sitting folds the back legs under (hips forward, knees bent); lying folds all four
    const fl = c[QFL]!;
    const fr = c[QFR]!;
    const bl2 = c[QBL]!;
    const br = c[QBR]!;
    const rFL = legSet(fLh, fLk, fl * (1 - lie) + lie * -1.0, c[QFL + 1]! * (1 - lie) + lie * -1.4, true, 1);
    const rFR = legSet(fRh, fRk, fr * (1 - lie) + lie * -1.0, c[QFR + 1]! * (1 - lie) + lie * -1.4, true, -1);
    const bA = 1.4 * sit + 1.1 * lie;
    const bK = -2.5 * sit - 2.2 * lie;
    const rBL = legSet(bLh, bLk, bl2 * (1 - lie - sit) + bA, c[QBL + 1]! * (1 - lie - sit) + bK, false, 1);
    const rBR = legSet(bRh, bRk, br * (1 - lie - sit) + bA, c[QBR + 1]! * (1 - lie - sit) + bK, false, -1);
    const reach = Math.max(rFL, rFR, rBL, rBR);
    // lying: belly on the ground; sitting: haunches down
    const lieY = bodyY - legH + 0.0 + P.shX * 0.9;
    const standY = bodyY - Math.max(0, legH - reach);
    const gy = standY + c[QBY]! + c[QJUMP]!;
    let y = gy;
    if (sit > 0) y = gy - 0.0 - sit * legH * 0.22;
    y = y * (1 - lie) + lieY * lie;
    body.position.y = y;
    body.position.z = c[QBPZ]! * (1 - lie);
    body.rotation.set(c[QBRX]! - 0.55 * sit, c[QBRY]!, c[QBRZ]!);
    neck.rotation.set(c[QNX]! + 0.0, c[QNY]!, 0);
    head.rotation.set(c[QHX]!, c[QHY]!, c[QHZ]!);
    const er = c[QEAR]!;
    const earAngle = P.earAngle ?? 0.25;
    earL.rotation.set(0, 0, -earAngle - er * 0.5 + 0.1 * Math.sin(time * 5.3 + seed) * ra * Math.max(0, er));
    earR.rotation.set(0, 0, earAngle + er * 0.5 - 0.1 * Math.sin(time * 5.9 + seed) * ra * Math.max(0, er));
    const bk = c[QBLINK]!;
    const closed = bk > 0.55;
    for (const m of eyes) m.visible = !closed;
    for (const m of lids) m.visible = closed;
    const tw = c[QTAIL]!;
    const mv = c[QMV]!;
    for (let i = 0; i < tails.length; i++) {
      const sw = Math.sin(time * (4 + tw * 3) - i * 0.9 + seed) * (0.18 + 0.3 * Math.max(0, tw)) * ra;
      tails[i]!.rotation.set(
        i === 0 ? (P.tailPitch ?? 0.9) * (1 - 0.6 * mv) * (1 - lie) - 0.5 * Math.max(0, tw - 1) : 0.0,
        0,
        sw,
      );
    }
    const dz = c[QDIZ]!;
    diz.visible = dz > 0.5;
    if (diz.visible) diz.rotation.y = time * 3.2;
  }
  pose('idle', 0, 0, null, false);
  const seen = new Set<THREE.BufferGeometry>();
  return {
    root,
    pose,
    tris: countTris(root, seen),
    draws: countDraws(root),
    dispose(): void {
      root.removeFromParent();
    },
  };
}

// ======================================================================= birds
export interface BirdLook {
  kind: 'chicken' | 'duck' | 'goose' | 'owl' | 'finch';
  body: number;
  body2: number;
  wing: number;
  beak: number;
  feet: number;
  crest?: number;
  size: number;
  seed: number;
  eye?: number;
}
export function birdPreset(kind: BirdLook['kind'], seed: number): BirdLook {
  switch (kind) {
    case 'chicken':
      return {
        kind,
        body: 0xe9dfca,
        body2: 0xf4ecd8,
        wing: 0xcdb58c,
        beak: 0xe0a53a,
        feet: 0xd9a246,
        crest: 0xb8342e,
        size: 1,
        seed,
        eye: 0x2a170e,
      };
    case 'duck':
      return {
        kind,
        body: 0xcab27a,
        body2: 0xe6d6ae,
        wing: 0x8f7a52,
        beak: 0xe9a33a,
        feet: 0xe58a3a,
        size: 1,
        seed,
        eye: 0x120a07,
      };
    case 'goose':
      return {
        kind,
        body: 0xe4ddd0,
        body2: 0xf1ece2,
        wing: 0xb9b2a4,
        beak: 0xe08a3a,
        feet: 0xe08a3a,
        size: 1.3,
        seed,
        eye: 0x1c1410,
      };
    case 'owl':
      return {
        kind,
        body: 0x8a6a48,
        body2: 0xd9c5a0,
        wing: 0x6a4e34,
        beak: 0xd9a83a,
        feet: 0xc79a54,
        size: 1.1,
        seed,
        eye: 0xd6a233,
      };
    default:
      return {
        kind,
        body: 0x6d7f5a,
        body2: 0xe4cf8a,
        wing: 0x4a5a3a,
        beak: 0xc98a4a,
        feet: 0xb98a5a,
        size: 0.8,
        seed,
        eye: 0x120a07,
      };
  }
}
interface BirdParts {
  body: Pt;
  neck: Pt;
  head: Pt;
  eyes: Pt;
  lids: Pt;
  beakLow: Pt;
  wingL: Pt;
  wingR: Pt;
  tail: Pt;
  legL: Pt;
  legR: Pt;
  legY: number;
  bodyY: number;
  neckAt: V3;
  headAt: V3;
  beakAt: V3;
  wingAt: V3;
  tailAt: V3;
  hipX: number;
  seed: number;
  height: number;
  legLen: number;
}
export function buildBird(L: BirdLook): BirdParts {
  const R = rng(L.seed * 3331 + 1);
  const s = L.size;
  const duck = L.kind === 'duck' || L.kind === 'goose';
  const owl = L.kind === 'owl';
  const legLen = (duck ? 0.1 : owl ? 0.12 : 0.16) * s;
  const br = 0.2 * s;
  const bodyY = legLen + br * 0.85;
  const b = new MeshBuilder();
  b.ell([0, 0, 0], [br * 0.85, br * 0.82, br * (duck ? 1.2 : 1.0)], L.body, { seg: 12, mot: 0.1 });
  b.ell([0, -br * 0.15, br * 0.35], [br * 0.8, br * 0.75, br * 0.7], L.body2, { seg: 10, mot: 0.1 });
  const rows = owl ? 5 : 4;
  for (let i = 0; i < rows; i++) {
    for (let j = -1; j <= 1; j++) {
      b.blade(
        [j * br * 0.32, br * 0.3 - i * br * 0.26, br * 0.78 - i * 0.012],
        [j * br * 0.32, br * 0.05 - i * br * 0.26, br * 0.8],
        br * 0.2,
        br * 0.08,
        shade(L.body2, 0.9 + R() * 0.15),
        { seg: 6, mot: 0.1 },
      );
    }
  }
  const body = { matte: fin(b, `bird.body.${L.kind}`) };
  const nk = new MeshBuilder();
  const nl = (duck ? 0.2 : 0.1) * s * (L.kind === 'goose' ? 1.6 : 1);
  nk.limb([0, 0, 0], [0, nl, nl * 0.2], br * 0.45, br * 0.34, duck ? L.body : L.body2, { seg: 8, mot: 0.1 });
  const neck = { matte: fin(nk, `bird.neck.${L.kind}`) };
  const h = new MeshBuilder();
  const e = new MeshBuilder();
  const lid = new MeshBuilder();
  const hr = br * (owl ? 0.9 : 0.5);
  h.ell([0, hr * 0.2, 0], [hr, hr * 0.95, hr * 0.95], duck ? (L.kind === 'duck' ? 0x486a54 : L.body) : L.body, {
    seg: 10,
    mot: 0.1,
  });
  if (owl) {
    for (const sd of [-1, 1])
      h.ell([sd * hr * 0.5, hr * 0.25, hr * 0.7], [hr * 0.5, hr * 0.5, hr * 0.15], L.body2, { seg: 9, mot: 0.1 });
    for (const sd of [-1, 1]) h.cone([sd * hr * 0.6, hr * 1.1, 0], hr * 0.22, hr * 0.5, L.wing, { seg: 5 });
  }
  const bk = new MeshBuilder();
  const bkLen = hr * (L.kind === 'duck' || L.kind === 'goose' ? 1.1 : 0.7);
  bk.cone([0, 0, hr * 0.95 + bkLen * 0.5], hr * (duck ? 0.5 : 0.28), bkLen, L.beak, {
    seg: 6,
    rot: [Math.PI / 2, 0, 0],
    scl: [duck ? 1.2 : 1, 1, duck ? 0.6 : 1],
  });
  h.cone([0, hr * 0.05, hr * 0.95 + bkLen * 0.5], hr * (duck ? 0.5 : 0.3), bkLen, L.beak, {
    seg: 6,
    rot: [Math.PI / 2, 0, 0],
    scl: [duck ? 1.2 : 1, 1, duck ? 0.5 : 1],
  });
  if (L.crest !== undefined) {
    for (let i = 0; i < 4; i++)
      h.ell(
        [0, hr * (1.0 + (i === 1 || i === 2 ? 0.3 : 0.1)), hr * 0.2 - i * hr * 0.28],
        [hr * 0.14, hr * (0.35 + (i % 2) * 0.12), hr * 0.2],
        L.crest,
        { seg: 6, ao: 0.1 },
      );
    h.ell([0, -hr * 0.25, hr * 0.9], [hr * 0.17, hr * 0.45, hr * 0.12], L.crest, { seg: 6, ao: 0.1 });
  }
  const ez = owl ? hr * 0.72 : hr * 0.58;
  eyePair(e, lid, hr * (owl ? 0.5 : 0.62), hr * 0.35, ez, hr * (owl ? 0.3 : 0.2), L.eye ?? INK, L.body, owl ? 0 : 0.7);
  const head = { matte: fin(h, `bird.head.${L.kind}`) };
  const wingFn = (sd: number): Pt => {
    const w = new MeshBuilder();
    w.blade([0, 0, 0], [sd * br * 0.12, -br * 0.9, -br * 0.5], br * 0.42, br * 0.1, L.wing, { seg: 8, mot: 0.1 });
    for (let i = 0; i < 4; i++)
      w.blade(
        [sd * 0.0, -br * (0.2 + i * 0.12), -br * (0.15 + i * 0.1)],
        [sd * br * 0.18, -br * (0.85 + i * 0.05), -br * (0.55 + i * 0.25)],
        br * 0.13,
        br * 0.05,
        shade(L.wing, 0.8 + i * 0.1),
        { seg: 6, mot: 0.1 },
      );
    return { matte: fin(w, `bird.wing.${L.kind}${sd}`) };
  };
  const tb = new MeshBuilder();
  for (let i = -2; i <= 2; i++)
    tb.blade(
      [0, 0, 0],
      [i * br * 0.17, br * (0.4 - Math.abs(i) * 0.05), -br * 0.8],
      br * 0.14,
      br * 0.05,
      shade(L.wing, 0.85 + (i + 2) * 0.05),
      { seg: 6, mot: 0.1 },
    );
  const legB = new MeshBuilder();
  legB.limb([0, 0, 0], [0, -legLen + 0.02, 0.0], 0.014 * s, 0.011 * s, L.feet, { seg: 5, mot: 0.05 });
  for (const a of [-0.5, 0, 0.5])
    legB.limb(
      [0, -legLen + 0.02, 0.0],
      [Math.sin(a) * 0.05 * s, -legLen + 0.005, 0.06 * s],
      0.01 * s,
      0.006 * s,
      L.feet,
      { seg: 4, mot: 0.05 },
    );
  if (duck) legB.ell([0, -legLen + 0.008, 0.035 * s], [0.045 * s, 0.006, 0.045 * s], L.feet, { seg: 6, ao: 0 });
  const leg = { matte: fin(legB, `bird.leg.${L.kind}`) };
  return {
    body,
    neck,
    head,
    eyes: { matte: fin(e, `bird.eyes.${L.kind}`) },
    lids: { matte: fin(lid, `bird.lids.${L.kind}`) },
    beakLow: { matte: fin(bk, `bird.beak.${L.kind}`) },
    wingL: wingFn(1),
    wingR: wingFn(-1),
    tail: { matte: fin(tb, `bird.tail.${L.kind}`) },
    legL: leg,
    legR: leg,
    legY: legLen,
    bodyY,
    neckAt: [0, br * 0.55, br * (duck ? 0.9 : 0.65)],
    headAt: [0, nl, nl * 0.2],
    beakAt: [0, hr * 0.05, 0],
    wingAt: [br * 0.8, br * 0.3, br * 0.1],
    tailAt: [0, br * 0.2, -br * (duck ? 1.0 : 0.85)],
    hipX: br * 0.35,
    seed: L.seed,
    height: bodyY + br + nl + hr,
    legLen,
  };
}

const BN = 22;
export function assembleBird(P: BirdParts, mats: Mats, geos: THREE.BufferGeometry[]): ActorImpl {
  const root = new THREE.Group();
  root.name = 'actor';
  const body = joint(root, 'body', 0, P.bodyY, 0);
  addPt(P.body, body, mats, 'body', geos);
  const neck = joint(body, 'neck', P.neckAt[0], P.neckAt[1], P.neckAt[2]);
  addPt(P.neck, neck, mats, 'neck', geos);
  const head = joint(neck, 'head', P.headAt[0], P.headAt[1], P.headAt[2]);
  addPt(P.head, head, mats, 'head', geos);
  const eyes = addPt(P.eyes, joint(head, 'eyes', 0, 0, 0), mats, 'eyes', geos);
  const lids = addPt(P.lids, joint(head, 'lids', 0, 0, 0), mats, 'lids', geos);
  for (const m of lids) m.visible = false;
  const beak = joint(head, 'beak', P.beakAt[0], P.beakAt[1], P.beakAt[2]);
  // the lower beak: a thin wedge that opens
  addPt(P.beakLow, beak, mats, 'beakLow', geos);
  beak.scale.set(1, 0.5, 0.8);
  beak.position.y -= 0.012;
  const wL = joint(body, 'wingL', P.wingAt[0], P.wingAt[1], P.wingAt[2]);
  const wR = joint(body, 'wingR', -P.wingAt[0], P.wingAt[1], P.wingAt[2]);
  addPt(P.wingL, wL, mats, 'wingL', geos);
  addPt(P.wingR, wR, mats, 'wingR', geos);
  const tail = joint(body, 'tail', P.tailAt[0], P.tailAt[1], P.tailAt[2]);
  addPt(P.tail, tail, mats, 'tail', geos);
  const lL = joint(body, 'legL', P.hipX, -(P.bodyY - P.legY), 0);
  const lR = joint(body, 'legR', -P.hipX, -(P.bodyY - P.legY), 0);
  addPt(P.legL, lL, mats, 'legL', geos);
  addPt(P.legR, lR, mats, 'legR', geos);
  const diz = new THREE.Group();
  diz.visible = false;
  diz.position.set(0, 0.15, 0);
  head.add(diz);
  mkMesh(dizzyGeo(), mats.glow, 'dizzy', diz).frustumCulled = false;
  const bl = new Blender(BN);
  const c = bl.cur;
  const t = bl.tgt;
  // 0 by,1 brx,2 bry,3 brz,4 neckx,5 headx,6 heady,7 headz,8 lax,9 raz (wing flap),10 legL,11 legR,12 beak,13 blink,14 mv,15 lie,16 jump,17 diz,18 tail,19 peck
  const seed = P.seed;
  function pose(clip: Clip, time: number, phase: number, _tool: string | null, reduced: boolean): void {
    if (!Number.isFinite(time)) time = 0;
    const ph = !Number.isFinite(phase) ? 0 : clamp(phase, 0, 1);
    const ra = reduced ? 0.35 : 1;
    bl.begin(clip, time, reduced);
    const br = Math.sin(time * 2.6 + seed * 4);
    const idle = (): void => {
      t[0] += 0.004 * br * ra;
      t[8] += 0.0;
      t[6] +=
        0.5 * Math.sin(time * 0.9 + seed * 6) * ra +
        0.3 * Math.sin(time * 2.3) * ra * Math.max(0, Math.sin(time * 0.31));
      t[4] += 0.05 * Math.sin(time * 1.1);
      // peck now and then
      const pk = Math.max(0, Math.sin(time * 0.7 + seed * 9)) ** 14;
      t[19] += pk;
      t[4] += 0.7 * pk * ra;
      t[5] += 0.4 * pk * ra;
      t[18] += 0.1 * Math.sin(time * 2 + 1);
    };
    switch (clip) {
      case 'idle':
        idle();
        break;
      case 'walk': {
        idle();
        const f = time * 5.2 * TAU * 0.5;
        t[10] += 0.7 * Math.sin(f);
        t[11] += -0.7 * Math.sin(f);
        t[0] += 0.012 * Math.abs(Math.sin(f)) * ra;
        t[4] += 0.1 * Math.sin(f * 2);
        t[3] += 0.08 * Math.sin(f);
        t[14] = 1;
        t[2] += 0.05 * Math.sin(f);
        break;
      }
      case 'talk':
        idle();
        t[12] += Math.abs(Math.sin(time * 11)) * Math.abs(Math.sin(time * 5 + 1));
        t[5] += -0.1 * Math.abs(Math.sin(time * 11)) * ra;
        t[4] += 0.05 * Math.sin(time * 5);
        break;
      case 'wave':
        idle();
        t[9] += 0.9 + 0.5 * Math.sin(time * 14) * ra;
        t[8] += 0.2;
        t[3] += -0.1;
        t[12] += 0.2;
        break;
      case 'swing':
      case 'attack': {
        idle();
        const wind = smooth(ph / 0.3);
        const strike = sat((ph - 0.3) / 0.15);
        const rec = smooth((ph - 0.55) / 0.45);
        const w = wind * (1 - strike);
        const f = strike * (1 - rec);
        t[1] += -0.2 * w + 0.35 * f;
        t[4] += -0.4 * w + 0.5 * f;
        t[5] += -0.3 * w + 0.5 * f;
        t[12] += 0.8 * f;
        t[9] += 0.6 * w;
        t[8] += 0.4 * w;
        t[10] += 0.5 * f;
        t[11] += -0.3 * f;
        break;
      }
      case 'fish':
        idle();
        t[4] += 0.5;
        t[5] += 0.5;
        t[6] *= 0.2;
        break;
      case 'cheer': {
        idle();
        const f = time * 8;
        t[16] = 0.14 * Math.abs(Math.sin(f)) * ra;
        t[9] += 1.2 + 0.7 * Math.sin(f * 2) * ra;
        t[8] += 0.4;
        t[4] += -0.3;
        t[5] += -0.2;
        t[12] += 0.6;
        t[18] += 0.5;
        break;
      }
      case 'hurt': {
        const env = ph < 0.14 ? ph / 0.14 : 1 - smooth((ph - 0.14) / 0.86);
        t[1] += -0.3 * env;
        t[0] += 0.02 * env;
        t[4] += -0.3 * env;
        t[5] += -0.3 * env;
        t[9] += 1.2 * env;
        t[8] += 0.3 * env;
        t[12] += 0.8 * env;
        t[13] += env;
        t[3] += 0.12 * Math.sin(ph * 28) * (1 - ph) * ra;
        break;
      }
      case 'sleep':
        t[15] = 1;
        t[13] = 1;
        t[6] = 2.6;
        t[4] += 0.2;
        t[5] += 0.3;
        t[0] += 0.004 * br;
        break;
      case 'hop': {
        idle();
        const s = Math.sin(time * 8);
        t[16] = 0.16 * Math.max(0, s) * ra;
        t[9] += 0.8 * Math.max(0, s);
        t[10] += 0.5 * Math.max(0, s);
        t[11] += 0.5 * Math.max(0, s);
        t[1] += -0.15 * Math.max(0, s);
        break;
      }
      case 'dizzy': {
        idle();
        const f = time * 2.6;
        t[17] = 1;
        t[3] += 0.2 * Math.cos(f) * ra;
        t[7] += 0.4 * Math.cos(f + 0.5) * ra;
        t[6] = 0.5 * Math.sin(f * 0.5) * ra;
        t[13] += 0.5 + 0.4 * Math.sin(f * 3.1);
        t[9] += 0.3;
        break;
      }
      case 'calm':
        idle();
        t[0] += -0.012;
        t[13] += 0.4;
        t[4] += 0.1;
        break;
      default:
        idle();
        t[1] += -0.25;
        t[4] += -0.3;
        t[5] += -0.5;
        t[6] *= 0.3;
        t[12] += 0.15;
        break;
    }
    t[13] = Math.min(1, t[13]! + blinkAt(time, seed));
    bl.finish();
    const lie = c[15]!;
    const jy = c[16]!;
    body.position.y = P.bodyY - lie * (P.legY * 0.9) + c[0]! + jy;
    body.rotation.set(c[1]!, c[2]!, c[3]!);
    neck.rotation.set(c[4]! + 0.2 * lie, 0, 0);
    head.rotation.set(c[5]!, c[6]!, c[7]!);
    wL.rotation.set(0, 0, 0.08 + c[9]!);
    wR.rotation.set(0, 0, -0.08 - c[9]!);
    wL.rotation.x = c[8]!;
    wR.rotation.x = c[8]!;
    tail.rotation.set(0.3 + c[18]!, 0, 0.2 * Math.sin(time * 1.3 + seed));
    const ll = c[10]!;
    const rr = c[11]!;
    lL.rotation.x = -ll * (1 - lie);
    lR.rotation.x = -rr * (1 - lie);
    beak.rotation.x = 0.7 * clamp(c[12]!, 0, 1);
    const closed = c[13]! > 0.55;
    for (const m of eyes) m.visible = !closed;
    for (const m of lids) m.visible = closed;
    diz.visible = c[17]! > 0.5;
    if (diz.visible) diz.rotation.y = time * 3.2;
    void ra;
  }
  pose('idle', 0, 0, null, false);
  const seen = new Set<THREE.BufferGeometry>();
  return { root, pose, tris: countTris(root, seen), draws: countDraws(root), dispose: () => root.removeFromParent() };
}

// ======================================================================= blobs
export interface BlobLook {
  kind: 'moss' | 'gloop' | 'shroom' | 'king';
  H: number;
  body: number;
  body2: number;
  glow: number;
  seed: number;
}
interface BlobParts {
  body: Pt;
  feet: Pt;
  top: Pt;
  topLen: number;
  eyes: Pt;
  lids: Pt;
  arms: Pt | null;
  footAt: V3[];
  footY: number;
  H: number;
  seed: number;
  squashY: number;
  kind: BlobLook['kind'];
  topAt: V3;
  eyeAt: V3;
  armAt: V3;
}
export function buildBlob(L: BlobLook): BlobParts {
  const R = rng(L.seed * 6151 + 2);
  const H = L.H;
  const b = new MeshBuilder();
  const e = new MeshBuilder();
  const lid = new MeshBuilder();
  const f = new MeshBuilder();
  const tp = new MeshBuilder();
  const w = H * 0.32;
  const footAt: V3[] = [];
  let topLen = H * 0.12;
  let squashY = 1;
  const kind = L.kind;
  const fh = kind === 'gloop' ? 0 : H * 0.12;
  if (kind === 'moss' || kind === 'king') {
    // a bark-and-moss bulb: tapered trunk, split cracks glowing ember-orange, leafy mossy cap, four stubby root feet
    b.ell([0, fh + H * 0.36, 0], [w * 0.95, H * 0.38, w * 0.9], L.body, { seg: 14, mot: 0.2 });
    b.ell([0, fh + H * 0.12, 0], [w * 1.0, H * 0.2, w * 0.95], shade(L.body, 0.88), { seg: 12, mot: 0.2 });
    b.ell([0, fh + H * 0.64, 0], [w * 0.8, H * 0.2, w * 0.76], shade(L.body, 1.08), { seg: 12, mot: 0.2 });
    for (let i = 0; i < 26; i++) {
      const a = R() * TAU;
      const y = fh + H * (0.05 + R() * 0.65);
      const rr = w * (0.9 - Math.abs(y / H - 0.36) * 0.4);
      b.blade(
        [Math.cos(a) * rr, y, Math.sin(a) * rr],
        [Math.cos(a) * rr * 1.1, y + H * 0.11, Math.sin(a) * rr * 1.1],
        H * 0.025,
        H * 0.015,
        shade(L.body2, 0.7 + R() * 0.5),
        { seg: 5, mot: 0.2 },
      );
    }
    // moss tufts on the shoulders
    for (let i = 0; i < 14; i++) {
      const a = R() * TAU;
      b.ell(
        [Math.cos(a) * w * 0.6, fh + H * (0.72 + R() * 0.12), Math.sin(a) * w * 0.6],
        [H * 0.07, H * 0.05, H * 0.07],
        shade(L.body2, 0.75 + R() * 0.5),
        { seg: 6, mot: 0.2 },
      );
    }
    // glowing seams (on the glow mesh via separate builder below)
    // face on the +Z side
    const fy = fh + H * 0.5;
    eyePair(e, lid, w * 0.32, fy, w * 0.85, H * 0.055, 0x1b100b, L.body, 0.0);
    e.ell([0, fy - H * 0.12, w * 0.86], [H * 0.09, H * 0.03, H * 0.02], 0x120a07, { seg: 8, ao: 0, mot: 0 });
    for (let i = 0; i < 4; i++) {
      const x = fh;
      void x;
      footAt.push([(i % 2 ? 1 : -1) * w * 0.55, fh, (i < 2 ? 1 : -1) * w * 0.5]);
      f.ell([0, -fh * 0.35, 0], [w * 0.34, fh * 0.65, w * 0.38], shade(L.body, 0.7), { seg: 8, mot: 0.2 });
    }
    // top: a charred fuse with an ember (moss) / crown (king)
    if (kind === 'moss') {
      tp.limb([0, 0, 0], [0.0, H * 0.1, 0.0], H * 0.022, H * 0.016, 0x2b211a, { seg: 5, mot: 0.1 });
      tp.limb([0, H * 0.1, 0], [H * 0.04, H * 0.19, 0], H * 0.016, H * 0.012, 0x2b211a, { seg: 5, mot: 0.1 });
      topLen = H * 0.13;
    } else {
      regalia(b, tp, H);
      topLen = H * 0.25;
    }
  } else if (kind === 'gloop') {
    // a jelly: translucent-looking rounded mass with a bright core and a few suspended bubbles
    b.ell([0, H * 0.4, 0], [w * 1.15, H * 0.42, w * 1.1], L.body, { seg: 14, mot: 0.05, ao: 0.1 });
    b.ell([0, H * 0.18, 0], [w * 1.2, H * 0.2, w * 1.15], shade(L.body, 0.85), { seg: 12, mot: 0.05 });
    b.ell([0, H * 0.42, -w * 0.1], [w * 0.7, H * 0.28, w * 0.65], L.body2, { seg: 12, mot: 0.05, ao: 0 });
    for (let i = 0; i < 6; i++)
      b.ell(
        [(R() - 0.5) * w * 1.2, H * (0.25 + R() * 0.4), (R() - 0.5) * w * 0.8],
        [H * 0.035, H * 0.035, H * 0.035],
        mix(L.body2, 0xffffff, 0.4),
        { seg: 6, ao: 0, mot: 0 },
      );
    b.ell([-w * 0.45, H * 0.7, w * 0.4], [w * 0.2, H * 0.08, w * 0.12], 0xffffff, {
      seg: 7,
      ao: 0,
      mot: 0,
      rot: [0, 0, 0.5],
    });
    eyePair(e, lid, w * 0.38, H * 0.45, w * 1.02, H * 0.06, 0x1b100b, L.body, 0.0);
    e.ell([0, H * 0.33, w * 1.06], [H * 0.06, H * 0.025, H * 0.02], 0x2a1018, { seg: 8, ao: 0, mot: 0 });
    footAt.push([0, 0, 0]);
    f.ell([0, 0, 0], [0.001, 0.001, 0.001], L.body, { seg: 4 });
    tp.ell([0, 0, 0], [0.001, 0.001, 0.001], L.body, { seg: 4 });
    topLen = 0.01;
    squashY = 1.4;
  } else {
    // shroom: a mushroom with a speckled cap and stubby legs
    b.cyl([0, H * 0.25, 0], w * 0.5, w * 0.62, H * 0.45, 0xe8dcc0, { seg: 12, mot: 0.15 });
    b.ell([0, H * 0.58, 0], [w * 1.35, H * 0.3, w * 1.35], L.body, { seg: 16, mot: 0.1 });
    b.ell([0, H * 0.46, 0], [w * 1.1, H * 0.06, w * 1.1], 0xf0e4c8, { seg: 14, mot: 0.1 });
    for (let i = 0; i < 9; i++) {
      const a = R() * TAU;
      const rr = w * (0.2 + R() * 0.8);
      b.ell(
        [Math.cos(a) * rr, H * (0.7 + (1 - rr / w) * 0.08), Math.sin(a) * rr],
        [H * 0.05, H * 0.02, H * 0.05],
        0xf5ecd8,
        { seg: 6, ao: 0, mot: 0.05 },
      );
    }
    eyePair(e, lid, w * 0.25, H * 0.3, w * 0.58, H * 0.04, 0x1b100b, 0xe8dcc0, 0.0);
    footAt.push([-w * 0.3, 0, 0.0], [w * 0.3, 0, 0.0]);
    for (let i = 0; i < 2; i++) f.ell([0, 0.01, 0.02], [w * 0.28, H * 0.05, w * 0.33], 0xd9cdb0, { seg: 7 });
    topLen = H * 0.05;
    tp.ell([0, 0, 0], [H * 0.04, H * 0.04, H * 0.04], 0xf5ecd8, { seg: 6 });
  }
  // glowing seams (creepers etc): ember cracks traced along the front
  const gl = new MeshBuilder();
  if (kind === 'moss' || kind === 'king') {
    const cr = (pts: V3[]): void => {
      gl.tube(
        pts,
        pts.map((_, i) => H * (0.012 - i * 0.0012)),
        L.glow,
        { seg: 4, ao: 0, mot: 0 },
      );
    };
    cr([
      [w * 0.2, fh + H * 0.36, w * 0.9],
      [w * 0.28, fh + H * 0.28, w * 0.88],
      [w * 0.18, fh + H * 0.2, w * 0.9],
      [w * 0.3, fh + H * 0.12, w * 0.86],
    ]);
    cr([
      [-w * 0.3, fh + H * 0.62, w * 0.78],
      [-w * 0.22, fh + H * 0.56, w * 0.82],
      [-w * 0.3, fh + H * 0.5, w * 0.8],
    ]);
    cr([
      [w * 0.8, fh + H * 0.44, w * 0.3],
      [w * 0.9, fh + H * 0.34, w * 0.2],
      [w * 0.84, fh + H * 0.24, w * 0.34],
    ]);
  }
  const bodyGeo = { matte: fin(b, `blob.body.${kind}`), glow: gl.pos.length ? fin(gl, `blob.glow.${kind}`) : null };
  return {
    body: bodyGeo,
    feet: { matte: fin(f, `blob.feet.${kind}`) },
    top: { matte: fin(tp, `blob.top.${kind}`) },
    topLen,
    eyes: { matte: fin(e, `blob.eyes.${kind}`) },
    lids: { matte: fin(lid, `blob.lids.${kind}`) },
    arms: null,
    footAt,
    footY: fh,
    H,
    seed: L.seed,
    squashY,
    kind,
    topAt: [0, fh + H * (kind === 'king' ? 0.859 : kind === 'moss' ? 0.8 : kind === 'shroom' ? 0.86 : 0.9), 0],
    eyeAt: [0, 0, 0],
    armAt: [0, 0, 0],
  };
}

export function assembleBlob(P: BlobParts, mats: Mats, geos: THREE.BufferGeometry[]): ActorImpl {
  const root = new THREE.Group();
  root.name = 'actor';
  const pivot = joint(root, 'pivot', 0, 0, 0);
  const body = joint(pivot, 'body', 0, 0, 0);
  addPt(P.body, body, mats, 'body', geos);
  const eg = joint(body, 'eyes', 0, 0, 0);
  const lg = joint(body, 'lids', 0, 0, 0);
  const eyes = addPt(P.eyes, eg, mats, 'eyes', geos);
  const lids = addPt(P.lids, lg, mats, 'lids', geos);
  for (const m of lids) m.visible = false;
  const top = joint(body, 'top', P.topAt[0], P.topAt[1], P.topAt[2]);
  addPt(P.top, top, mats, 'top', geos);
  const feet: THREE.Group[] = [];
  P.footAt.forEach((p, i) => {
    const g = joint(pivot, `foot${i}`, p[0], p[1], p[2]);
    if (P.footAt.length > 1 || P.kind !== 'gloop') {
      // each foot is its own small mesh: share the one geometry as a single merged blob, scaled per foot
      const m = mkMesh(P.feet.matte!, mats.matte, `foot${i}`, g);
      m.scale.set(1, 1, 1);
    }
    feet.push(g);
  });
  geos.push(P.feet.matte!);
  const diz = new THREE.Group();
  diz.visible = false;
  diz.position.set(0, P.H * (P.kind === 'king' ? 1.4 : 1.02), 0);
  root.add(diz);
  mkMesh(dizzyGeo(), mats.glow, 'dizzy', diz).frustumCulled = false;
  const bl = new Blender(14);
  const c = bl.cur;
  const t = bl.tgt;
  const seed = P.seed;
  // 0 squash (+ = taller), 1 lean x, 2 lean z, 3 yaw, 4 jump, 5 blink, 6 mv, 7 lie(deflate), 8 swell, 9 diz, 10 top wag
  function pose(clip: Clip, time: number, phase: number, _tool: string | null, reduced: boolean): void {
    if (!Number.isFinite(time)) time = 0;
    const ph = !Number.isFinite(phase) ? 0 : clamp(phase, 0, 1);
    const ra = reduced ? 0.35 : 1;
    bl.begin(clip, time, reduced);
    const br = Math.sin(time * 1.8 + seed * 5);
    const idle = (): void => {
      t[0] += 0.035 * br * ra;
      t[1] += 0.03 * Math.sin(time * 0.8 + seed) * ra;
      t[3] += 0.25 * Math.sin(time * 0.37 + seed * 4) * ra;
      t[10] += 0.3 * Math.sin(time * 2.4);
    };
    switch (clip) {
      case 'idle':
        idle();
        break;
      case 'walk': {
        idle();
        const f = time * 5.0;
        t[6] = 1;
        t[0] += 0.05 * Math.abs(Math.sin(f)) * ra;
        t[2] += 0.1 * Math.sin(f) * ra;
        t[3] += 0.12 * Math.sin(f);
        t[4] += 0.02 * Math.abs(Math.sin(f)) * ra;
        t[10] += 0.8 * Math.sin(f * 1.3);
        break;
      }
      case 'talk':
        idle();
        t[0] += 0.07 * Math.abs(Math.sin(time * 8.5)) * ra;
        t[1] += -0.05;
        t[10] += 0.6;
        break;
      case 'wave':
        idle();
        t[2] += 0.3 * Math.sin(time * 6) * ra;
        t[0] += 0.12;
        t[10] += 1.2 * Math.sin(time * 9);
        break;
      case 'swing':
      case 'attack': {
        idle();
        // swell up (wind-up) then lunge and snap back
        const wind = smooth(ph / 0.35);
        const strike = sat((ph - 0.35) / 0.12);
        const rec = smooth((ph - 0.6) / 0.4);
        const w = wind * (1 - strike);
        const f = strike * (1 - rec);
        t[8] = 0.28 * w;
        t[0] += -0.18 * w + 0.15 * f;
        t[1] += -0.25 * w + 0.45 * f;
        t[4] += 0.08 * f * ra;
        t[10] += 1.5 * w;
        break;
      }
      case 'fish':
        idle();
        t[1] += 0.2;
        t[0] += -0.04;
        break;
      case 'cheer': {
        idle();
        const f = time * 6;
        const up = Math.abs(Math.sin(f));
        t[4] = 0.3 * up * ra;
        t[0] += 0.2 * up - 0.1 * (1 - up);
        t[10] += 1.5;
        break;
      }
      case 'hurt': {
        const env = ph < 0.14 ? ph / 0.14 : 1 - smooth((ph - 0.14) / 0.86);
        t[0] += -0.3 * env;
        t[1] += -0.35 * env;
        t[5] += env;
        t[2] += 0.12 * Math.sin(ph * 26) * (1 - ph) * ra;
        t[10] += -1.0 * env;
        break;
      }
      case 'sleep':
        t[7] = 1;
        t[5] = 1;
        t[0] += 0.02 * br;
        break;
      case 'hop': {
        idle();
        const s = Math.sin(time * 6.5);
        const up = Math.max(0, s);
        t[4] = 0.32 * up * ra;
        t[0] += 0.3 * up - 0.15 * (1 - up) * ra;
        t[6] = 0.5;
        t[10] += 1.0;
        break;
      }
      case 'dizzy': {
        idle();
        const f = time * 2.8;
        t[9] = 1;
        t[1] += 0.18 * Math.sin(f) * ra;
        t[2] += 0.18 * Math.cos(f) * ra;
        t[3] += 0.4 * Math.sin(f * 0.6) * ra;
        t[5] += 0.5 + 0.4 * Math.sin(f * 3);
        t[10] += -0.5;
        break;
      }
      case 'calm':
        idle();
        t[0] += -0.02;
        t[5] += 0.45;
        t[10] += -0.2;
        break;
      default:
        idle();
        t[0] += 0.25;
        t[1] += -0.15;
        t[10] += 0.8;
        break;
    }
    t[5] = Math.min(1, t[5]! + blinkAt(time, seed));
    bl.finish();
    const sq = c[0]!;
    const lie = c[7]!;
    const sw = c[8]!;
    const sy = (1 + sq) * (1 - 0.5 * lie) * (1 + sw);
    const sxz = (1 - sq * 0.55) * (1 + 0.4 * lie) * (1 + sw * 0.6);
    pivot.position.y = c[4]!;
    body.scale.set(sxz, sy, sxz);
    pivot.rotation.set(c[1]!, c[3]!, c[2]!);
    const mv = c[6]!;
    for (let i = 0; i < feet.length; i++) {
      const g = feet[i]!;
      const sgn = i % 2 ? 1 : -1;
      const ph2 = Math.sin(time * 5.0 * 1 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI * 0.5 : 0));
      g.position.y = P.footY + Math.max(0, ph2) * 0.09 * P.H * mv * ra;
      g.position.z = P.footAt[i]![2] + ph2 * 0.06 * P.H * mv * sgn * 0;
      g.visible = lie < 0.6;
    }
    // body base rests on the feet
    body.position.y = 0;
    top.rotation.set(0.0, 0.0, 0.0 + 0.3 * Math.sin(time * 3 + seed) * c[10]! * 0.4);
    top.rotation.x = 0.15 * Math.cos(time * 2.3 + seed) * ra + c[10]! * 0.1;
    const closed = c[5]! > 0.55;
    for (const m of eyes) m.visible = !closed;
    for (const m of lids) m.visible = closed;
    diz.visible = c[9]! > 0.5;
    if (diz.visible) diz.rotation.y = time * 3.2;
  }
  pose('idle', 0, 0, null, false);
  const seen = new Set<THREE.BufferGeometry>();
  return { root, pose, tris: countTris(root, seen), draws: countDraws(root), dispose: () => root.removeFromParent() };
}

// ======================================================================= spiders
export interface SpiderLook {
  H: number;
  body: number;
  body2: number;
  eye: number;
  seed: number;
  rider: boolean;
  legSpread: number;
}
export interface SpiderParts {
  starHeight?: number;
  thorax: Pt;
  abdomen: Pt;
  fangs: Pt;
  legs: Pt[];
  legAt: { x: number; z: number; yaw: number; side: number }[];
  bodyY: number;
  seed: number;
  H: number;
}
export function buildSpider(L: SpiderLook): SpiderParts {
  const R = rng(L.seed * 4177 + 9);
  const H = L.H;
  const s = H / 0.7;
  const legY = 0.34 * s;
  const th = new MeshBuilder();
  const ab = new MeshBuilder();
  const fg = new MeshBuilder();
  // cephalothorax: low oval with a raised brow; furry
  th.ell([0, 0, 0.0], [0.2 * s, 0.14 * s, 0.24 * s], L.body, { seg: 12, mot: 0.15 });
  th.ell([0, 0.04 * s, 0.14 * s], [0.15 * s, 0.11 * s, 0.14 * s], shade(L.body, 1.1), { seg: 10, mot: 0.15 });
  for (let i = 0; i < 24; i++) {
    const a = R() * TAU;
    const e = R() * 1.3;
    th.blade(
      [Math.cos(a) * Math.cos(e) * 0.2 * s, Math.sin(e) * 0.13 * s, Math.sin(a) * Math.cos(e) * 0.22 * s],
      [Math.cos(a) * Math.cos(e) * 0.26 * s, Math.sin(e) * 0.16 * s + 0.02 * s, Math.sin(a) * Math.cos(e) * 0.28 * s],
      0.025 * s,
      0.015 * s,
      shade(L.body, 0.75 + R() * 0.5),
      { seg: 5, mot: 0.1 },
    );
  }
  // eyes: a cluster of glowing beads on the brow
  const gl = new MeshBuilder();
  for (const [x, y, r] of [
    [0.06, 0.07, 0.03],
    [-0.06, 0.07, 0.03],
    [0.115, 0.06, 0.022],
    [-0.115, 0.06, 0.022],
    [0.035, 0.1, 0.018],
    [-0.035, 0.1, 0.018],
  ] as const)
    gl.ell([x * s, y * s, 0.3 * s - Math.abs(x) * 0.15 * s], [r * s, r * s, r * 0.7 * s], L.eye, {
      seg: 6,
      ao: 0,
      mot: 0,
    });
  // abdomen: a plump marked oval with a banded pattern
  ab.ell([0, 0, 0], [0.22 * s, 0.2 * s, 0.3 * s], L.body, { seg: 12, mot: 0.15 });
  ab.ell([0, 0.03 * s, -0.04 * s], [0.14 * s, 0.17 * s, 0.22 * s], L.body2, { seg: 10, mot: 0.12 });
  for (let i = 0; i < 4; i++)
    ab.ring([0, 0.1 * s, (0.1 - i * 0.07) * s], 0.12 * s - i * 0.01 * s, 0.012 * s, shade(L.body, 0.6), {
      rot: [0, 0, 0],
      seg: 10,
    });
  if (L.rider) {
    mountedRider(ab, s);
    // A striped velvet abdomen, enamel head plate and brass harness.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const z = -0.014 - i * 0.068,
          w = 0.204 - i * 0.008;
        ab.sweep(
          [
            [d * w * s, 0.022 * s, z * s],
            [d * (w - 0.018) * s, 0.096 * s, (z - 0.038) * s],
            [d * (w - 0.077) * s, 0.155 * s, (z - 0.068) * s],
          ],
          [0.016 * s, 0.017 * s, 0.011 * s],
          i === 1 ? 0xe78757 : 0xe44c47,
          6,
        );
      }
      th.ell([d * 0.14 * s, 0.101 * s, 0.092 * s], [0.058 * s, 0.04 * s, 0.135 * s], 0x665c96, {
        seg: 9,
        rot: [-0.165, d * 0.128, -d * 0.56],
      });
      th.sweep(
        [
          [d * 0.18 * s, 0.065 * s, 0.108 * s],
          [d * 0.115 * s, 0.141 * s, 0.15 * s],
          [d * 0.02 * s, 0.153 * s, 0.21 * s],
        ],
        [0.011 * s, 0.014 * s, 0.01 * s],
        0xf5ad4c,
        6,
      );
    }
    th.ell([0, 0.138 * s, 0.125 * s], [0.103 * s, 0.037 * s, 0.131 * s], 0x5f5598, { seg: 11 });
    th.ell([0, 0.173 * s, 0.116 * s], [0.039 * s, 0.016 * s, 0.064 * s], 0xe19453, { seg: 7 });
    gl.ell([0, 0.183 * s, 0.119 * s], [0.028 * s, 0.015 * s, 0.046 * s], 0x77f8ee, { seg: 7, ao: 0 });
  }
  // fangs
  for (const sd of [-1, 1]) {
    fg.limb([sd * 0.045 * s, 0, 0], [sd * 0.05 * s, -0.09 * s, 0.05 * s], 0.03 * s, 0.014 * s, shade(L.body, 0.8), {
      seg: 6,
    });
    fg.cone([sd * 0.05 * s, -0.12 * s, 0.065 * s], 0.014 * s, 0.07 * s, 0xe3d6b4, { seg: 5, rot: [0.5, 0, 0] });
  }
  // legs: femur rises out and up, tibia drops to the ground; built along +X, mirrored by scale
  const legs: Pt[] = [];
  const legAt: SpiderParts['legAt'] = [];
  const reach = 0.5 * s * L.legSpread;
  for (let i = 0; i < 4; i++) {
    const lb = new MeshBuilder();
    const sp = (i - 1.5) * 0.14 * s;
    const out = reach * (1 + (i === 0 || i === 3 ? 0.15 : 0));
    const hi = 0.22 * s;
    const r1 = (L.rider ? 0.041 : 0.034) * s;
    lb.limb([0, 0, 0], [0.32 * s, hi, 0], r1 * 1.1, r1 * 0.8, L.body, { seg: 6, mot: 0.1 });
    lb.limb([0.32 * s, hi, 0], [out, -legY + 0.015 * s, 0], r1 * 0.8, r1 * 0.35, shade(L.body, 0.9), {
      seg: 6,
      mot: 0.1,
    });
    lb.ell([0.32 * s, hi, 0], [r1 * 1.2, r1 * 1.2, r1 * 1.2], L.body2, { seg: 6, mot: 0.1 });
    for (let k = 0; k < 4; k++)
      lb.blade(
        [0.08 * s + k * 0.07 * s, 0.05 * s + hi * (k / 4), 0.0],
        [0.1 * s + k * 0.07 * s, 0.09 * s + hi * (k / 4), 0.0],
        0.012 * s,
        0.01 * s,
        shade(L.body, 1.2),
        { seg: 4, mot: 0.1 },
      );
    if (L.rider) {
      const knee: V3 = [0.32 * s, hi, 0];
      lb.ell(knee, [0.057 * s, 0.052 * s, 0.052 * s], 0xe59144, { seg: 8 });
      lb.ell([0.325 * s, hi + 0.029 * s, 0], [0.044 * s, 0.034 * s, 0.044 * s], 0xe4474e, { seg: 8 });
      const here = (t: number): V3 => [0.32 * s * (1 - t) + out * t, hi * (1 - t) + (-legY + 0.015 * s) * t, 0];
      lb.limb(here(0.09), here(0.48), 0.036 * s, 0.026 * s, 0x715f95, { seg: 8 });
      lb.limb(here(0.415), here(0.465), 0.03 * s, 0.031 * s, 0xffb35e, { seg: 7 });
      lb.limb(here(0.9), here(1.02), 0.023 * s, 0.004 * s, 0xe6cb9d, { seg: 6 });
    }
    legs.push({ matte: fin(lb, `spider.leg${i}`) });
    legAt.push({ x: 0.12 * s, z: -sp, yaw: (i - 1.5) * 0.45, side: 1 });
  }
  return {
    thorax: { matte: fin(th, 'spider.thorax'), glow: fin(gl, 'spider.eyes') },
    abdomen: { matte: fin(ab, 'spider.abdomen') },
    fangs: { matte: fin(fg, 'spider.fangs') },
    legs,
    legAt,
    bodyY: legY + 0.06 * s,
    seed: L.seed,
    H,
  };
}

export function assembleSpider(P: SpiderParts, mats: Mats, geos: THREE.BufferGeometry[]): ActorImpl {
  const root = new THREE.Group();
  root.name = 'actor';
  const body = joint(root, 'body', 0, P.bodyY, 0);
  addPt(P.thorax, body, mats, 'thorax', geos);
  const s = P.H / 0.7;
  const abd = joint(body, 'abdomen', 0, 0.02 * s, -0.22 * s);
  addPt(P.abdomen, abd, mats, 'abdomen', geos);
  abd.position.set(0, 0.04 * s, -0.4 * s);
  const fang = joint(body, 'fangs', 0, -0.03 * s, 0.25 * s);
  addPt(P.fangs, fang, mats, 'fangs', geos);
  const lg: { g: THREE.Group; yaw: number; side: number; idx: number }[] = [];
  for (let i = 0; i < 4; i++) {
    for (const sd of [1, -1]) {
      const a = P.legAt[i]!;
      const g = joint(body, `leg${i}${sd}`, sd * a.x, -0.02 * s, a.z);
      g.scale.x = sd;
      addPt(P.legs[i]!, g, mats, `leg${i}${sd}`, geos);
      lg.push({ g, yaw: a.yaw, side: sd, idx: i });
    }
  }
  const diz = new THREE.Group();
  diz.visible = false;
  diz.position.set(0, P.starHeight ?? P.H * 0.9, 0.1);
  root.add(diz);
  mkMesh(dizzyGeo(), mats.glow, 'dizzy', diz).frustumCulled = false;
  const bl = new Blender(12);
  const c = bl.cur;
  const t = bl.tgt;
  const seed = P.seed;
  // 0 by,1 brx,2 bry,3 brz,4 fang open,5 mv,6 lie (legs curl),7 diz,8 jump,9 abd wag,10 amp lift (rear up)
  function pose(clip: Clip, time: number, phase: number, _tool: string | null, reduced: boolean): void {
    if (!Number.isFinite(time)) time = 0;
    const ph = !Number.isFinite(phase) ? 0 : clamp(phase, 0, 1);
    const ra = reduced ? 0.35 : 1;
    bl.begin(clip, time, reduced);
    const br = Math.sin(time * 2 + seed * 5);
    const idle = (): void => {
      t[0] += 0.01 * br * ra;
      t[2] += 0.2 * Math.sin(time * 0.4 + seed * 3) * ra;
      t[9] += 0.15 * Math.sin(time * 1.3);
      t[4] += 0.15 * Math.max(0, Math.sin(time * 0.8 + seed * 5)) ** 6;
    };
    switch (clip) {
      case 'idle':
        idle();
        break;
      case 'walk':
        idle();
        t[5] = 1;
        t[0] += 0.015 * Math.sin(time * 14) * ra;
        t[3] += 0.03 * Math.sin(time * 7) * ra;
        break;
      case 'talk':
        idle();
        t[4] += 0.7 * Math.abs(Math.sin(time * 8));
        t[1] += -0.08;
        break;
      case 'wave':
        idle();
        t[1] += -0.35;
        t[10] = 1;
        t[4] += 0.3;
        break;
      case 'swing':
      case 'attack': {
        idle();
        const wind = smooth(ph / 0.3);
        const strike = sat((ph - 0.3) / 0.12);
        const rec = smooth((ph - 0.5) / 0.5);
        const w = wind * (1 - strike);
        const f = strike * (1 - rec);
        t[1] += -0.35 * w + 0.15 * f;
        t[0] += 0.05 * w - 0.04 * f;
        t[8] = 0.12 * f * ra;
        t[4] += 1.0 * w + 0.4 * f;
        t[10] = w;
        break;
      }
      case 'fish':
        idle();
        t[1] += 0.12;
        t[4] += 0.2;
        break;
      case 'cheer':
        idle();
        t[8] = 0.14 * Math.abs(Math.sin(time * 7)) * ra;
        t[10] = 1;
        t[4] += 0.5;
        break;
      case 'hurt': {
        const env = ph < 0.14 ? ph / 0.14 : 1 - smooth((ph - 0.14) / 0.86);
        t[1] += -0.3 * env;
        t[0] += -0.05 * env;
        t[4] += env;
        t[3] += 0.12 * Math.sin(ph * 28) * (1 - ph) * ra;
        t[6] = 0.5 * env;
        break;
      }
      case 'sleep':
        t[6] = 1;
        t[0] += 0.004 * br;
        break;
      case 'hop':
        idle();
        t[8] = 0.2 * Math.max(0, Math.sin(time * 7)) * ra;
        t[5] = 0.6;
        break;
      case 'dizzy': {
        idle();
        const f = time * 2.8;
        t[7] = 1;
        t[3] += 0.15 * Math.cos(f) * ra;
        t[1] += 0.12 * Math.sin(f) * ra;
        t[2] += 0.4 * Math.sin(f * 0.6) * ra;
        t[4] += 0.3 + 0.3 * Math.sin(f * 2);
        break;
      }
      case 'calm':
        idle();
        t[0] += -0.02;
        t[6] += 0.15;
        break;
      default:
        idle();
        t[1] += 0.3;
        t[10] = 0.6;
        break;
    }
    bl.finish();
    const lie = c[6]!;
    body.position.y = P.bodyY - lie * P.bodyY * 0.55 + c[0]! + c[8]!;
    body.rotation.set(c[1]!, c[2]!, c[3]!);
    abd.rotation.set(0.25 * c[10]! + 0.0, 0, c[9]!);
    fang.rotation.x = 0.6 * clamp(c[4]!, 0, 1.2);
    const mv = c[5]!;
    for (const l of lg) {
      const k = l.idx;
      // alternating tetrapod: legs 0&2 of one side with 1&3 of the other
      const grp = (k + (l.side > 0 ? 0 : 1)) % 2;
      const f = time * 7 + grp * Math.PI;
      const swing = Math.sin(f);
      const lift = Math.max(0, Math.cos(f));
      const yawBase = l.yaw;
      // legs are built along +X; yaw swings them fore-aft, roll (z) lifts the foot
      l.g.rotation.set(0, yawBase * l.side + mv * 0.28 * swing * ra, l.side * (mv * lift * 0.32 * ra + lie * 0.6));
      // raised front legs when 'wave' or rearing
      if (k === 0) l.g.rotation.z += l.side * c[10]! * 0.9;
      // small idle twitch
      l.g.rotation.z += l.side * 0.03 * Math.sin(time * 1.7 + k * 1.3 + l.side) * ra;
    }
    diz.visible = c[7]! > 0.5;
    if (diz.visible) diz.rotation.y = time * 3.2;
  }
  pose('idle', 0, 0, null, false);
  const seen = new Set<THREE.BufferGeometry>();
  return { root, pose, tris: countTris(root, seen), draws: countDraws(root), dispose: () => root.removeFromParent() };
}
void pulse;
