import { hash2 } from '../../../core/cond.ts';
import { Sculpture, vary } from '../sculpt.ts';
import type { Glazing } from './glass.ts';

const green = 0x195745,
  mint = 0x69ad88,
  gold = 0xf0bc58;
const petal = [0xe94c57, 0xffbc34, 0xffe9d5, 0xca5085, 0x7888c6];

/** A basket hangs from a single pivot high up in a roof rib. */
export function basket(seed: number): Sculpture {
  const p = new Sculpture(),
    y = -0.68;
  p.ring(gold, 0, 0, 0, 0.059);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    p.between(0xb18955, [0, -0.04, 0], [Math.sin(a) * 0.259, y, Math.cos(a) * 0.259], 0.012);
  }
  p.curve(0xa84e31, 0, y, 0, [0, -0.21, 0.115, -0.21, 0.192, -0.167, 0.256, -0.072, 0.271, 0, 0.235, 0.008, 0, 0.008]);
  p.post(0xca7148, 0, y - 0.011, 0, 0.282, 0.069);
  p.post(0x573529, 0, y + 0.022, 0, 0.241, 0.018);
  p.post(gold, 0, y - 0.104, 0, 0.244, 0.023);
  for (let n = 0; n < 8; n++) {
    const a = n * 0.7854 + seed * 1.31;
    const out = Math.sin(a),
      depth = Math.cos(a);
    const x = 0.254 * out,
      z = 0.254 * depth;
    const high = hash2(seed, n, 3) * 0.149;
    const leaf = p.orb(n % 2 ? 0x4e8338 : 0x245f35, x * 0.77, y + 0.029, z * 0.77, 0.097, 0.205, 0.077);
    leaf.rotation.set(0.87, a, 0, 'YXZ');
    const flower = petal[(seed + Math.floor(n / 3)) % petal.length]!;
    p.orb(flower, x, y + 0.04 + high, z, 0.091, 0.065, 0.076);
    p.orb(0xffc44c, x * 1.08, y + 0.098 + high, z * 1.08, 0.038);
    if (n % 3) continue;
    const h = 0.2 + hash2(seed, n, 4) * 0.236;
    p.between(0x3b6d38, [x, y + 0.047, z], [x * 1.3, y - h, z * 1.3], 0.021);
    for (let j = 0; j < 4; j++) {
      const v = 1.21 + j * 0.065;
      const sprig = p.orb(j % 2 ? 0x78a141 : 0x538838, x * v, y - (j * h) / 3, z * v, 0.072, 0.111, 0.041);
      sprig.rotation.set(0.34, a, (j % 2 ? 1 : -1) * 0.57, 'YXZ');
    }
  }
  return p;
}

export function creeper(p: Sculpture, seed: number, x: number, y: number, z: number, length: number): void {
  const start = hash2(seed, 80, 197) * 6.28;
  const count = Math.floor(length / 0.101);
  let last: [number, number, number] = [x, y, z];
  for (let i = 0; i < count; i++) {
    const swing = Math.sin(start + i * 0.733);
    const end: [number, number, number] = [x + 0.092 * swing, y - i * 0.101, z + 0.052 * Math.cos(start + i * 0.85)];
    p.between(0x2e6037, last, end, 0.016);
    const s = i % 2 ? 1 : -1;
    p.orb(
      vary(i % 3 ? 0x568733 : 0x286139, i, seed, 0.38),
      end[0] + s * 0.067,
      end[1] - 0.012,
      end[2] + 0.063,
      0.069,
      0.143,
      0.037,
    ).rotation.set(0.175, s * 0.327, s * (0.86 + 0.33 * swing));
    if (i % 5 === 3) p.orb(petal[seed % 5]!, end[0], end[1] - 0.048, end[2] + 0.128, 0.051, 0.094, 0.055);
    last = end;
  }
}

export function conservatory(p: Sculpture, glass: Glazing, north: boolean, h: number, i: number, j: number): void {
  const top = north ? 2.51 : Math.min(2.46, h);
  const sill = Math.min(0.539, top);
  // Terracotta dwarf wall, staggered bonds and enamel sill.
  p.box(0xa47255, 0, sill / 2, -0.077, 1.01, sill, 0.211);
  for (let y = 0; y < 3; y++) {
    const offset = y % 2 ? 0.166 : 0;
    for (let b = 0; b < 3; b++)
      p.box(
        vary(0xbf744b, b + i * 3, j + y, 0.25),
        b / 3 - 0.333 + offset,
        ((y + 0.5) * sill) / 3,
        0.034,
        0.319,
        sill * 0.29,
        0.052,
      );
  }
  p.box(green, 0, sill, -0.037, 1.04, 0.098, 0.315);
  p.box(mint, 0, sill + 0.053, -0.037, 1.041, 0.029, 0.322);
  if (top <= sill + 0.157) return;
  glass.span(p, sill, -0.029, top, -0.029);
  for (const pos of [-0.5, 0, 0.5])
    p.box(pos ? green : mint, pos, (top + sill) / 2, -0.025, pos ? 0.068 : 0.033, top - sill, 0.078);
  for (const t of [0.38, 0.75, 1])
    p.box(green, 0, sill + (top - sill) * t, -0.018, 1.021, t === 1 ? 0.108 : 0.041, 0.074);
  p.box(mint, 0, top + 0.04, -0.016, 1.029, 0.036, 0.144);
  if (!north) return;
  for (const s of [-1, 1]) {
    p.between(mint, [s * 0.467, 2.01, 0.025], [s * 0.014, 2.457, 0.025], 0.019);
    p.orb(gold, s * 0.49, 2.012, 0.032, 0.051);
  }
  // Only the rear slope remains on the cutaway. The hanging planters and
  // eaves share the same iron rafters.
  const height = 2.953,
    depth = 0.776;
  glass.span(p, top, -0.029, height, depth);
  for (const side of [-1, 1]) {
    const x = side * 0.49;
    p.between(green, [x, top, -0.029], [x, height, depth], 0.079, true);
    p.between(green, [x, 2.12, 0.002], [x, 2.78, 0.495], 0.046, true);
  }
  p.box(green, 0, height, depth, 1.011, 0.116, 0.122);
  p.box(mint, 0, height + 0.068, depth, 1.011, 0.028, 0.132);
  if (i % 2) {
    p.orb(gold, 0.463, height + 0.113, depth, 0.059, 0.118, 0.059);
    creeper(p, i, 0.43, height, depth + 0.014, 0.673 + hash2(i, 5, 67) * 0.663);
  }
  if (i % 4 === 1) {
    p.box(gold, -0.448, 2.471, 0, 0.112, 0.137, 0.15);
    p.orb(gold, -0.449, 2.68, 0, 0.074, 0.158, 0.078);
  }
}
