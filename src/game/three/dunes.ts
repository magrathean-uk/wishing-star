import { hash2 } from '../../core/cond.ts';
import type { Part, RGB } from './flora/kit.ts';
import { type Land, noise, submerged } from './land.ts';

// A sheaf of marram. Each blade has a shaded base, a hollow fold and a
// flexible point. Negative space between clumps matters to the shell hunt.
function sheaf(part: Part, x: number, y: number, z: number, h: number, seed: number, cold: boolean): void {
  const blades = 15 + Math.floor(hash2(seed, 1, 48) * 14);
  for (let n = 0; n < blades; n++) {
    const f = (k: number) => hash2(n, seed, k + 750);
    const a = n * 2.4 + f(0);
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const reed = n < 4;
    const len = (reed ? 1.32 : 0.48 + f(1) * 0.62) * h;
    const sprawl = (reed ? 0.274 : 0.346 + f(2) * 0.613) * h;
    const rad = 0.05 + 0.14 * f(3);
    const width = reed ? 0.008 : 0.009 + f(4) * 0.016;
    const colour = 0.52 + f(5) * 0.46;
    const tip: RGB = cold
      ? [0.82, 0.853, 0.749]
      : reed
        ? [0.83, 0.54, 0.183]
        : [0.32 + f(7) * 0.23, 0.36 + f(6) * 0.153, 0.089];
    const start = part.verts;
    for (let i = 0; i <= 3; i++) {
      const t = i / 3;
      const reach = rad + t * t * sprawl;
      const u = x + dx * reach + t * t * 0.095;
      const v = z + dz * reach;
      const rise = y - 0.033 + len * (t * (1.37 - 0.37 * t));
      const light = colour * (0.212 + t * 0.94);
      const w = width * (1 - 0.76 * t);
      for (const s of [-1, 1]) {
        part.v(u - dz * w * s, rise, v + dx * w * s, dx * 0.34, 0.877, dz * 0.34, [
          tip[0] * light,
          tip[1] * light,
          tip[2] * light,
        ]);
        part.uv.push(0, 1 + t);
      }
      const k = start + i * 2;
      if (i) part.quad(k - 2, k - 1, k + 1, k);
    }
    if (!reed) continue;
    const u = x + dx * (rad + sprawl) + 0.095,
      v = z + dz * (rad + sprawl);
    const base = y - 0.04 + len;
    const at = part.verts;
    for (let k = 0; k < 2; k++) {
      const w = k === 0 ? 0.022 : 0.016;
      for (const q of [
        [0, 0],
        [w, 0.046],
        [-w, 0.046],
        [0.033, 0.127],
      ]) {
        part.v(u + dx * q[0] + k * q[0], base + q[1], v + dz * q[0] + (1 - k) * q[0], dx * 0.38, 0.83, dz * 0.38, [
          0.814 * colour,
          0.581 * colour,
          0.283 * colour,
        ]);
        part.uv.push(0, 2);
      }
      const t = at + k * 4;
      part.quad(t, t + 1, t + 3, t + 2);
    }
  }
}

export function dune(part: Part, land: Land, i: number, j: number, cold: boolean): void {
  const seed = i + j * land.area.w;
  let edge = false;
  for (const [x, z] of [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ]) {
    const tile = land.tile(i + x, j + z);
    if (submerged(tile)) return;
    if (tile !== 's') edge = true;
  }
  const drift = noise(i * 0.449, j * 0.414, 730);
  // Wind leaves the open foreshore bare. Spear grass grips the upper
  // slopes and gathers against the stone boundary of the dunes.
  if (drift < (edge ? 0.411 : 0.688) || hash2(i, j, 74) > 0.827) return;
  const n = edge ? 3 : 2;
  for (let k = 0; k < n; k++) {
    const x = i + hash2(seed, k, 91),
      z = j + hash2(seed, k, 92);
    if (
      land.onTrack(x - 0.38, z) ||
      land.onTrack(x + 0.38, z) ||
      land.onTrack(x, z - 0.38) ||
      land.onTrack(x, z + 0.38)
    )
      continue;
    const y = land.ground(x, z);
    if (y < -0.102 || y > 0.157) continue;
    const h = (0.207 + 0.33 * hash2(seed, k, 93)) * (cold ? 0.732 : 1);
    sheaf(part, x, y, z, h, seed + k * 983, cold);
  }
}
