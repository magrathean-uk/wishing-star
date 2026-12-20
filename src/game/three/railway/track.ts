// One tile of permanent way: gravel bed, sleepers, rails; open track is bright steel, closed track is rusty and
// weedy. Everything follows land.height sample by sample (deck heights included). Hard-edged, analytic normals.
import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import type { Land } from '../land.ts';
import type { Buf } from './kit.ts';

/** 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x) */
export type Side = 0 | 1 | 2 | 3;
const MID: [number, number][] = [
  [0, -0.5],
  [0.5, 0],
  [0, 0.5],
  [-0.5, 0],
];

type Rgb = [number, number, number];
const cache = new Map<number, Rgb>();
export function lin(hex: number): Rgb {
  let c = cache.get(hex);
  if (!c) {
    const k = new T.Color(hex);
    c = [k.r, k.g, k.b];
    cache.set(hex, c);
  }
  return c;
}
function mixc(a: Rgb, b: Rgb, t: number, k = 1): Rgb {
  return [(a[0] + (b[0] - a[0]) * t) * k, (a[1] + (b[1] - a[1]) * t) * k, (a[2] + (b[2] - a[2]) * t) * k];
}

const GRAVEL = 0x7b7164;
const GRAVEL_DARK = 0x655d52;
const SLEEPER = 0x4f3b2b;
const SLEEPER_OLD = 0x4a443c;
const STEEL = 0x8c9399;
const STEEL_TOP = 0xb4b9bd;
const RUST = 0x7e4d32;
const RUST_TOP = 0x9a6340;
const MOSS = 0x6b7046;
const FROST = 0xdfe6ea;
const SNOW = 0xeef2f5;
const GRASS = 0x7f8a46;
const STRAW = 0xb59a58;

export interface Spec {
  x: number;
  z: number;
  a: Side;
  b: Side;
}

export interface Flags {
  open: boolean;
  winter: boolean;
  deck: boolean;
}

const SEG_STRAIGHT = 4;
const SEG_BEND = 7;
const N_SLEEPERS = 4;
const HALF_PI = Math.PI / 2;

/** centreline of a tile at t in [0,1], written to out as x, z, tx, tz */
function line(s: Spec, t: number, out: number[]): void {
  const ma = MID[s.a]!;
  const mb = MID[s.b]!;
  if (s.a % 2 === s.b % 2) {
    out[0] = s.x + 0.5 + ma[0] + (mb[0] - ma[0]) * t;
    out[1] = s.z + 0.5 + ma[1] + (mb[1] - ma[1]) * t;
    const l = Math.hypot(mb[0] - ma[0], mb[1] - ma[1]);
    out[2] = (mb[0] - ma[0]) / l;
    out[3] = (mb[1] - ma[1]) / l;
    return;
  }
  const cx = ma[0] + mb[0];
  const cz = ma[1] + mb[1];
  const ph = t * HALF_PI;
  const c = Math.cos(ph);
  const sn = Math.sin(ph);
  const ax = ma[0] - cx;
  const az = ma[1] - cz;
  const bx = mb[0] - cx;
  const bz = mb[1] - cz;
  out[0] = s.x + 0.5 + cx + ax * c + bx * sn;
  out[1] = s.z + 0.5 + cz + az * c + bz * sn;
  const tx = -ax * sn + bx * c;
  const tz = -az * sn + bz * c;
  const l = Math.hypot(tx, tz);
  out[2] = tx / l;
  out[3] = tz / l;
}

const P: number[] = [0, 0, 0, 0];

function box(
  b: Buf,
  cx: number,
  cy: number,
  cz: number,
  tx: number,
  tz: number,
  hl: number,
  hh: number,
  hw: number,
  c: Rgb,
  top: Rgb,
): void {
  // hl half length along (tx,tz), hw half width across, hh half height; five faces (no underside)
  const lx = -tz;
  const lz = tx;
  const corner = (a: number, w: number, h: number): [number, number, number] => [
    cx + tx * hl * a + lx * hw * w,
    cy + hh * h,
    cz + tz * hl * a + lz * hw * w,
  ];
  const face = (pts: [number, number, number][], nx: number, ny: number, nz: number, col: Rgb) => {
    const i = pts.map((p) => b.vert(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2]));
    b.quad(i[0]!, i[1]!, i[2]!, i[3]!);
  };
  face([corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)], 0, 1, 0, top);
  face([corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1)], lx, 0, lz, c);
  face([corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)], -lx, 0, -lz, c);
  face([corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(1, -1, 1)], tx, 0, tz, c);
  face([corner(-1, -1, -1), corner(-1, 1, -1), corner(-1, 1, 1), corner(-1, -1, 1)], -tx, 0, -tz, c);
}

/** a few blades of grass and straw standing between closed sleepers */
function tuft(b: Buf, x: number, y: number, z: number, h: number, k: number): void {
  const col = mixc(lin(GRASS), lin(STRAW), (k * 7) % 1);
  for (let i = 0; i < 3; i++) {
    const a = k * 40 + i * 2.1;
    const dx = Math.cos(a) * 0.035;
    const dz = Math.sin(a) * 0.035;
    const lean = (hash2(i, Math.floor(k * 999), 5) - 0.5) * 0.06;
    const n = b.vert(x + dx, y + h, z + dz + lean, 0, 1, 0, col[0] * 1.15, col[1] * 1.15, col[2] * 1.1);
    const l = b.vert(x - dz * 0.5, y, z + dx * 0.5, dx, 0.3, dz, col[0] * 0.7, col[1] * 0.7, col[2] * 0.7);
    const r = b.vert(x + dz * 0.5, y, z - dx * 0.5, dx, 0.3, dz, col[0] * 0.7, col[1] * 0.7, col[2] * 0.7);
    b.tri(l, r, n);
  }
}

/** Lay one tile into the buffer. */
export function addTile(b: Buf, land: Land, s: Spec, f: Flags): void {
  const bend = s.a % 2 !== s.b % 2;
  const nSeg = bend ? SEG_BEND : SEG_STRAIGHT;
  const seed = s.x * 131 + s.z * 17;
  const gravel = mixc(lin(GRAVEL), lin(f.open ? GRAVEL_DARK : MOSS), f.open ? 0.12 : 0.35);
  const steel = lin(f.open ? STEEL : RUST);
  const steelTop = lin(f.open ? STEEL_TOP : RUST_TOP);
  const frost = lin(FROST);
  const lift = f.deck ? -0.02 : 0;
  const GAUGE_HALF = 0.21;
  // samples
  const xs: number[] = [];
  const zs: number[] = [];
  const ys: number[] = [];
  const txs: number[] = [];
  const tzs: number[] = [];
  for (let i = 0; i <= nSeg; i++) {
    line(s, i / nSeg, P);
    xs.push(P[0]!);
    zs.push(P[1]!);
    ys.push(land.height(P[0]!, P[1]!));
    txs.push(P[2]!);
    tzs.push(P[3]!);
  }
  // gravel bed (not on a bridge deck): four verts a sample
  if (!f.deck) {
    const idx: number[] = [];
    for (let i = 0; i <= nSeg; i++) {
      const lx = -tzs[i]!;
      const lz = txs[i]!;
      const n1 = hash2(Math.floor(xs[i]! * 9), Math.floor(zs[i]! * 9), 61);
      const k = 0.88 + n1 * 0.2;
      const base = mixc(gravel, frost, f.winter ? 0.1 + n1 * 0.15 : 0, k);
      const topc = mixc(gravel, frost, f.winter ? 0.2 + n1 * 0.25 : 0, k * 1.06);
      const prof: [number, number, number, number, Rgb][] = [
        [-0.38, -0.03, -0.55, 0.83, base],
        [-0.27, 0.042, -0.25, 0.97, topc],
        [0.27, 0.042, 0.25, 0.97, topc],
        [0.38, -0.03, 0.55, 0.83, base],
      ];
      for (const [l, h, nl, nh, c] of prof) {
        idx.push(b.vert(xs[i]! + lx * l, ys[i]! + h, zs[i]! + lz * l, lx * nl, nh, lz * nl, c[0], c[1], c[2]));
      }
    }
    for (let i = 0; i < nSeg; i++)
      for (let k = 0; k < 3; k++)
        b.quad(idx[i * 4 + k]!, idx[i * 4 + k + 1]!, idx[i * 4 + 4 + k + 1]!, idx[i * 4 + 4 + k]!);
  }
  // sleepers
  for (let k = 0; k < N_SLEEPERS; k++) {
    const t = (k + 0.5) / N_SLEEPERS;
    line(s, t, P);
    const j = hash2(seed, k, 71);
    const y = land.height(P[0]!, P[1]!);
    const yaw = (hash2(seed, k, 72) - 0.5) * 0.06;
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const tx = P[2]! * c - P[3]! * sn;
    const tz = P[2]! * sn + P[3]! * c;
    const base = f.open ? lin(SLEEPER) : lin(SLEEPER_OLD);
    const col = mixc(base, lin(0x2c2118), 0, 0.82 + j * 0.34);
    let top = mixc(col, lin(0x8b7d68), f.open ? 0.12 : 0.04);
    if (f.winter) top = mixc(top, lin(SNOW), 0.1 + hash2(seed, k, 73) * 0.35);
    const lenH = 0.385 + (hash2(seed, k, 74) - 0.5) * 0.04;
    const topY = y + (f.deck ? 0.06 : 0.074) + (j - 0.5) * 0.01;
    box(b, P[0]!, topY - 0.03, P[1]!, tx, tz, 0.05, 0.03, lenH, col, top);
  }
  // rails
  for (const side of [-1, 1]) {
    const idx: number[] = [];
    for (let i = 0; i <= nSeg; i++) {
      const lx = -tzs[i]!;
      const lz = txs[i]!;
      const cx = xs[i]! + lx * GAUGE_HALF * side;
      const cz = zs[i]! + lz * GAUGE_HALF * side;
      const top = ys[i]! + 0.12 + lift;
      const bot = top - 0.045;
      const hw = 0.016;
      const w = 0.9 + hash2(seed + i, side, 75) * 0.2;
      const cl = mixc(steel, steel, 0, w);
      const ct = mixc(steelTop, steelTop, 0, w);
      idx.push(b.vert(cx - lx * hw, top, cz - lz * hw, 0, 1, 0, ct[0], ct[1], ct[2]));
      idx.push(b.vert(cx + lx * hw, top, cz + lz * hw, 0, 1, 0, ct[0], ct[1], ct[2]));
      idx.push(b.vert(cx - lx * hw, top, cz - lz * hw, -lx, 0, -lz, cl[0], cl[1], cl[2]));
      idx.push(b.vert(cx - lx * hw, bot, cz - lz * hw, -lx, 0, -lz, cl[0] * 0.8, cl[1] * 0.8, cl[2] * 0.8));
      idx.push(b.vert(cx + lx * hw, top, cz + lz * hw, lx, 0, lz, cl[0], cl[1], cl[2]));
      idx.push(b.vert(cx + lx * hw, bot, cz + lz * hw, lx, 0, lz, cl[0] * 0.8, cl[1] * 0.8, cl[2] * 0.8));
    }
    for (let i = 0; i < nSeg; i++) {
      const a = i * 6;
      const n = a + 6;
      b.quad(idx[a]!, idx[a + 1]!, idx[n + 1]!, idx[n]!);
      b.quad(idx[a + 2]!, idx[a + 3]!, idx[n + 3]!, idx[n + 2]!);
      b.quad(idx[a + 4]!, idx[a + 5]!, idx[n + 5]!, idx[n + 4]!);
    }
  }
  if (!f.open) {
    for (let k = 0; k < 3; k++) {
      const t = hash2(seed, k, 81);
      line(s, t, P);
      const lat = (hash2(seed, k, 82) - 0.5) * 0.7;
      const x = P[0]! - P[3]! * lat;
      const z = P[1]! + P[2]! * lat;
      tuft(b, x, land.height(x, z) + 0.03, z, 0.07 + hash2(seed, k, 83) * 0.07, hash2(seed, k, 84));
    }
  }
}
