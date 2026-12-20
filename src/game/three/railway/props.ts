// The fixed furniture of the line: timber buffer stops with their padlocks, station platforms, the station sign and
// the lamps that show whether a station is open. Built in a local frame, baked, and placed by the caller.
import { hash2 } from '../../../core/cond.ts';
import type { Land } from '../land.ts';
import { Parts } from './kit.ts';

const TIMBER = 0x4a3224;
const TIMBER_L = 0x7a5a3c;
const BERRY = 0x8c2433;
const CREAM = 0xdcc99a;
const IRON = 0x34373a;
const BRASS = 0xb58a3a;
const VERD = 0x4f8c78;
const STONE = 0x7b756c;
const SNOW = 0xe9eff2;
const GLASS = 0xffc562;
const DARK_GLASS = 0x2c3434;

/** Timber buffer stop, rails run in along -Z towards it (its face looks to +Z). Padlock and chain hang on the beam. */
export function buildBuffer(winter: boolean): ReturnType<Parts['bake']> {
  const p = new Parts(51);
  p.box(TIMBER, 0.86, 0.05, 0.2, 0, 0.025, -0.06);
  for (const s of [-1, 1]) {
    p.box(TIMBER, 0.09, 0.5, 0.09, s * 0.3, 0.25, 0);
    p.box(IRON, 0.1, 0.022, 0.1, s * 0.3, 0.14, 0);
    p.box(IRON, 0.1, 0.022, 0.1, s * 0.3, 0.42, 0);
    p.rod(TIMBER, s * 0.3, 0.46, -0.04, s * 0.3, 0.03, -0.32, 0.03, { jit: 0.08 });
    p.cyl(0x2a211b, 0.055, 0.055, 0.045, s * 0.15, 0.34, 0.13, 'z');
  }
  p.box(0x3d2a1e, 0.76, 0.15, 0.1, 0, 0.34, 0.07);
  for (let i = 0; i < 6; i++)
    p.box(i % 2 ? CREAM : BERRY, 0.116, 0.13, 0.006, -0.29 + i * 0.116, 0.34, 0.123, { jit: 0.04 });
  p.box(IRON, 0.78, 0.016, 0.104, 0, 0.415, 0.07);
  p.box(IRON, 0.78, 0.016, 0.104, 0, 0.265, 0.07);
  // chain, padlock with a verdigris shackle
  for (let i = 0; i < 4; i++) p.torus(IRON, 0.016, 0.005, 0, 0.255 - i * 0.026, 0.135, i % 2 ? 'x' : 'z', undefined, 6);
  p.box(BRASS, 0.055, 0.06, 0.028, 0, 0.125, 0.138);
  p.box(0x8a6628, 0.04, 0.014, 0.03, 0, 0.12, 0.139, { jit: 0 });
  p.torus(VERD, 0.018, 0.006, 0, 0.165, 0.138, 'z', undefined, 8);
  // a red lamp on a short post
  p.cyl(IRON, 0.012, 0.012, 0.5, 0.42, 0.25, -0.02, 'y', undefined, 6);
  p.box(IRON, 0.07, 0.08, 0.07, 0.42, 0.53, -0.02);
  p.box(0xe04040, 0.05, 0.05, 0.012, 0.42, 0.53, 0.02, { glow: 0.8, jit: 0 });
  if (winter) {
    p.box(SNOW, 0.8, 0.026, 0.13, 0, 0.425, 0.07, { jit: 0.02 });
    for (const s of [-1, 1]) p.box(SNOW, 0.1, 0.02, 0.1, s * 0.3, 0.505, 0, { jit: 0.02 });
  }
  return p.bake();
}

export interface Frame {
  cx: number;
  cz: number;
  /** rotation about Y of the local frame: local +x points towards the track, local z runs along the platform */
  yaw: number;
}

function toWorld(f: Frame, lx: number, lz: number): [number, number] {
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  return [f.cx + lx * c + lz * s, f.cz - lx * s + lz * c];
}

/** Plank platform, draped on the ground it stands on, with its bench, trunk, churns and lamp posts. */
export function buildPlatform(
  land: Land,
  f: Frame,
  length: number,
  winter: boolean,
  seed: number,
): ReturnType<Parts['bake']> {
  const p = new Parts(seed);
  const h = (lx: number, lz: number): number => {
    const [x, z] = toWorld(f, lx, lz);
    return land.height(x, z);
  };
  const rows = 8;
  const rw = 1 / rows;
  for (let r = 0; r < rows; r++) {
    const lx = -0.5 + rw * (r + 0.5);
    const kerb = r === rows - 1;
    const off = r % 2 ? 0.25 : 0;
    for (let z0 = -length / 2 - off; z0 < length / 2; z0 += 0.5) {
      const a = Math.max(z0, -length / 2);
      const b = Math.min(z0 + 0.5, length / 2);
      if (b - a < 0.02) continue;
      const lz = (a + b) / 2;
      const top = Math.max(h(lx, a + 0.02), h(lx, b - 0.02), h(lx, lz)) + 0.03;
      const base = kerb ? 0xb99a4e : TIMBER_L;
      const k = hash2(r, Math.floor(z0 * 4), seed);
      p.box(base, rw - 0.007, 0.13, b - a - 0.008, lx, top - 0.065, lz, { jit: 0.11 + k * 0.03, ry: (k - 0.5) * 0.01 });
    }
  }
  // fascia board on the track side and posts at the corners
  for (const z of [-length / 2 + 0.05, length / 2 - 0.05]) {
    p.box(TIMBER, 0.08, 0.2, 0.08, 0.47, h(0.47, z) + 0.02, z);
  }
  // lamp posts at the back corners: iron, brass collar, verdigris cap (the lit glass is added per state)
  for (const z of [-length / 2 + 0.12, length / 2 - 0.12]) {
    const y = h(-0.42, z);
    p.cyl(IRON, 0.02, 0.028, 1.28, -0.42, y + 0.64, z, 'y', undefined, 8);
    p.cyl(IRON, 0.05, 0.06, 0.1, -0.42, y + 0.05, z, 'y', undefined, 8);
    p.cyl(BRASS, 0.034, 0.034, 0.03, -0.42, y + 1.0, z, 'y', undefined, 8);
    p.box(IRON, 0.12, 0.02, 0.12, -0.42, y + 1.3, z);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        p.rod(IRON, -0.42 + sx * 0.05, y + 1.32, z + sz * 0.05, -0.42 + sx * 0.05, y + 1.5, z + sz * 0.05, 0.006);
    p.cyl(VERD, 0.01, 0.09, 0.1, -0.42, y + 1.57, z, 'y', undefined, 8);
    if (winter) p.ball(SNOW, 0.07, 0.025, 0.07, -0.42, y + 1.63, z, { jit: 0.02 });
  }
  // bench against the back edge
  {
    const lz = -length / 2 + 0.95;
    const y = h(-0.34, lz);
    p.box(TIMBER, 0.18, 0.03, 0.62, -0.34, y + 0.34, lz);
    p.box(TIMBER, 0.03, 0.2, 0.62, -0.43, y + 0.5, lz, { rx: 0 });
    for (const z of [-0.26, 0.26]) {
      p.box(IRON, 0.14, 0.3, 0.03, -0.34, y + 0.18, lz + z);
    }
    if (winter) p.box(SNOW, 0.19, 0.016, 0.62, -0.34, y + 0.364, lz, { jit: 0.02 });
  }
  // trunk with brass corners and a pair of milk churns by the far end
  {
    const lz = length / 2 - 0.85;
    const y = h(-0.3, lz);
    p.box(0x6a4630, 0.3, 0.2, 0.42, -0.3, y + 0.14, lz, { ry: 0.12 });
    p.box(BRASS, 0.31, 0.02, 0.05, -0.3, y + 0.17, lz - 0.1, { ry: 0.12 });
    p.box(BRASS, 0.31, 0.02, 0.05, -0.3, y + 0.17, lz + 0.1, { ry: 0.12 });
    p.box(0x4a3020, 0.32, 0.02, 0.44, -0.3, y + 0.25, lz, { ry: 0.12 });
    for (let i = 0; i < 2; i++) {
      const cz = lz + 0.38 + i * 0.2;
      const cy = h(-0.3, cz);
      p.lathe(
        0x9aa6aa,
        [
          [0.001, 0],
          [0.07, 0],
          [0.075, 0.03],
          [0.06, 0.2],
          [0.04, 0.27],
          [0.055, 0.3],
          [0.04, 0.33],
          [0.001, 0.33],
        ],
        -0.3,
        cy,
        cz,
        'y',
        undefined,
        10,
      );
      p.cyl(0x6e3a30, 0.077, 0.077, 0.04, -0.3, cy + 0.12, cz, 'y', undefined, 10);
    }
    if (winter) p.ball(SNOW, 0.12, 0.014, 0.17, -0.3, y + 0.262, lz, { jit: 0.02, ry: 0.12 });
  }
  return p.bake();
}

/** The sign: stone footing, timber post and arm, a board hung on chains with a small engine on it. Faces +Z. */
export function buildSign(winter: boolean): ReturnType<Parts['bake']> {
  const p = new Parts(63);
  p.box(STONE, 0.26, 0.14, 0.26, 0, 0.07, 0, { jit: 0.08 });
  p.box(TIMBER, 0.095, 1.58, 0.095, 0, 0.8, 0);
  p.box(TIMBER, 0.98, 0.055, 0.07, 0, 1.52, 0.02);
  for (const s of [-1, 1]) {
    p.rod(TIMBER, s * 0.06, 1.3, 0.05, s * 0.32, 1.5, 0.045, 0.018);
    p.box(BRASS, 0.07, 0.07, 0.02, s * 0.45, 1.52, 0.058, { jit: 0.02 });
    p.rod(IRON, s * 0.4, 1.49, 0.05, s * 0.4, 1.4, 0.05, 0.007);
  }
  // board: gilt frame, deep green face, cream lettering strokes, a burgundy engine with a brass dome
  p.box(BRASS, 0.9, 0.4, 0.05, 0, 1.2, 0.04, { jit: 0.02 });
  p.box(0x244a42, 0.82, 0.32, 0.052, 0, 1.2, 0.045);
  const rowY = [1.26, 1.15];
  const widths = [0.075, 0.05, 0.09, 0.06, 0.04, 0.08, 0.055];
  for (let r = 0; r < 2; r++) {
    let x = r ? -0.12 : -0.08;
    for (let i = 0; i < widths.length - r; i++) {
      const w = widths[(i + r * 3) % widths.length]!;
      p.box(CREAM, w, 0.035, 0.012, x + w / 2 + 0.02, rowY[r]!, 0.073, { jit: 0.03 });
      x += w + 0.035;
    }
  }
  p.box(BERRY, 0.15, 0.065, 0.013, -0.3, 1.2, 0.073);
  p.box(BERRY, 0.07, 0.07, 0.013, -0.26, 1.24, 0.073);
  p.box(IRON, 0.03, 0.06, 0.013, -0.35, 1.26, 0.075);
  for (const x of [-0.35, -0.3, -0.25]) p.cyl(IRON, 0.02, 0.02, 0.016, x, 1.155, 0.073, 'z', undefined, 8);
  // lantern housing on the post top (its glass is added per state)
  p.box(IRON, 0.13, 0.025, 0.13, 0, 1.6, 0.0);
  p.box(IRON, 0.12, 0.02, 0.12, 0, 1.78, 0.0);
  p.cyl(VERD, 0.01, 0.1, 0.1, 0, 1.84, 0, 'y', undefined, 8);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) p.rod(IRON, sx * 0.055, 1.6, sz * 0.055, sx * 0.055, 1.78, sz * 0.055, 0.006);
  if (winter) {
    p.box(SNOW, 1.0, 0.03, 0.09, 0, 1.56, 0.02, { jit: 0.02 });
    p.ball(SNOW, 0.09, 0.03, 0.09, 0, 1.9, 0, { jit: 0.02 });
    p.box(SNOW, 0.92, 0.02, 0.06, 0, 1.405, 0.04, { jit: 0.02 });
  }
  return p.bake();
}

/** What changes with the state of the line: lit lantern glass when open; dark glass and a barred board when shut. */
export function signExtras(open: boolean): ReturnType<Parts['bake']> {
  const p = new Parts(64);
  if (open) {
    p.box(GLASS, 0.1, 0.15, 0.1, 0, 1.69, 0, { glow: 1.2, jit: 0 });
  } else {
    p.box(DARK_GLASS, 0.1, 0.15, 0.1, 0, 1.69, 0, { jit: 0 });
    // a berry-red bar across the board and a padlock
    p.box(BERRY, 0.98, 0.07, 0.014, 0, 1.2, 0.082, { rz: 0.0, jit: 0.03 });
    p.box(CREAM, 0.98, 0.012, 0.016, 0, 1.2, 0.083, { jit: 0.02 });
    p.box(BRASS, 0.08, 0.09, 0.03, 0, 1.12, 0.1);
    p.torus(VERD, 0.026, 0.008, 0, 1.175, 0.1, 'z', undefined, 8);
  }
  return p.bake();
}

/** Local positions of the platform's lamp posts: [z, ground height]. */
export function lampSpots(land: Land, f: Frame, length: number): [number, number][] {
  return [-length / 2 + 0.12, length / 2 - 0.12].map((z) => {
    const [x, wz] = toWorld(f, -0.42, z);
    return [z, land.height(x, wz)];
  });
}

export function lampExtras(open: boolean, spots: [number, number][]): ReturnType<Parts['bake']> {
  const p = new Parts(65);
  for (const [z, y] of spots)
    p.box(open ? GLASS : DARK_GLASS, 0.08, 0.12, 0.08, -0.42, y + 1.41, z, { glow: open ? 1.1 : 0, jit: 0 });
  return p.bake();
}
