import { type Elevation, noise } from './land.ts';

// Keep this module independent of the renderer. The same calculation
// runs in the background and at a landing after an instant jump.
const tints: Record<string, readonly [number, number, number]> = {
  d: [0.81, 0.851, 0.899],
  G: [1.05, 1.06, 0.98],
  a: [0.9, 0.59, 0.62],
  m: [1.25, 1.15, 1.26],
  t: [0.71, 0.81, 0.95],
};
const white = [1, 1, 1] as const;
export const CHUNK = 12;
export function patchData(land: Elevation, key: number, sub: number) {
  const x0 = (key % 1000) * CHUNK,
    z0 = Math.floor(key / 1000) * CHUNK;
  const x1 = Math.min(land.area.w, x0 + CHUNK),
    z1 = Math.min(land.area.h, z0 + CHUNK);
  const nx = (x1 - x0) * sub + 1,
    nz = (z1 - z0) * sub + 1;
  const pos = new Float32Array(nx * nz * 3);
  const normals = new Float32Array(pos.length);
  const colors = new Float32Array(pos.length);
  const lawn = land.area.id === 'island' ? new Uint8Array(pos.length) : undefined;
  // A piece is at most 49 by 49 vertices. Avoid growing and copying a
  // general JS array as the camera crosses a chunk boundary.
  const indices = new Uint16Array((nx - 1) * (nz - 1) * 6);
  let count = 0;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i / sub,
        z = z0 + j / sub;
      const h = land.ground(x, z);
      const k = j * nx + i;
      const t = land.tile(x, z);
      pos[3 * k] = x;
      pos[3 * k + 1] = h;
      pos[3 * k + 2] = z;
      const dx = land.ground(x - 0.12, z) - land.ground(x + 0.12, z);
      const dz = land.ground(x, z - 0.12) - land.ground(x, z + 0.12);
      const unit = 1 / Math.sqrt(dx * dx + 0.24 * 0.24 + dz * dz);
      normals[3 * k] = dx * unit;
      normals[3 * k + 1] = 0.24 * unit;
      normals[3 * k + 2] = dz * unit;
      const c = 0.86 + noise(x * 0.26, z * 0.26, 67) * 0.23;
      if (lawn) {
        // Keep tile and region separate. A golden gum-tree meadow uses the ordinary
        // 'g' tile, whereas block grass and the dark forest use their own drawings.
        const region = land.area.region[Math.floor(z)]?.[Math.floor(x)];
        lawn[3 * k] = t === 'G' ? 255 : 0;
        lawn[3 * k + 1] = t === 'd' ? 255 : 0;
        lawn[3 * k + 2] =
          t !== 'g' ? 0 : region === 'G' ? 255 : region === 'U' || region === 'B' || region === 'H' ? 155 : 97;
      }
      const tint = tints[t] ?? white;
      colors[3 * k] = tint[0] * c;
      colors[3 * k + 1] = tint[1] * c;
      colors[3 * k + 2] = tint[2] * c;
      if (i === nx - 1 || j === nz - 1 || t === 'v') continue;
      indices[count++] = k;
      indices[count++] = k + nx;
      indices[count++] = k + 1;
      indices[count++] = k + nx;
      indices[count++] = k + nx + 1;
      indices[count++] = k + 1;
    }

  return { pos, normals, colors, lawn, indices: indices.subarray(0, count) };
}
export type PatchData = ReturnType<typeof patchData>;
export type RequestPatch = { map: ReturnType<Elevation['snapshot']> } | { key: number; sub: number };
export type PreparedPatch = { key: number; data: PatchData };
