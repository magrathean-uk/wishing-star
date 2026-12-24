import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { dune } from './dunes.ts';
import { Part } from './flora/kit.ts';
import { clamp, cover, type Land, noise, submerged, WATER } from './land.ts';
import type { ScenicPaint } from './sculpt.ts';

type Place = (type: string, x: number, z: number, w: number, h: number, yaw: number, scale: number, y?: number) => void;

const steps = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
const TILE = 8;
/** Each bank treatment is anchored to the water side of a solid edge. It
 * never takes away a tile on which the player can walk, fish or build. */
export function banks(land: Land, cx: number, cz: number, rx: number, rz: number, put: Place): void {
  if (!land.wet || land.rock) return;
  const a = land.area;
  const hiX = Math.min(a.w, Math.ceil(cx + rx)),
    hiZ = Math.min(a.h, Math.ceil(cz + rz));
  for (let iz = Math.max(0, Math.floor(cz - rz)); iz < hiZ; iz++)
    for (let ix = Math.max(0, Math.floor(cx - rx)); ix < hiX; ix++) {
      const cell = a.terrain[iz]![ix]!;
      if (cell === 'c' || cell === 'r') {
        if (a.id === 'island' && iz >= 5 && iz <= 8 && ((ix >= 98 && ix <= 100) || (ix >= 106 && ix <= 108))) continue;
        const x = ix + 0.5,
          z = iz + 0.5;
        if (hash2(ix, iz, 394) < 0.53)
          put('river_rock', x, z, 1, 1, ix * 4.12 + iz * 2.6, 1.16 + hash2(ix, iz, 46), land.ground(x, z) - 0.12);
        continue;
      }
      if (cell === 'a' && hash2(ix, iz, 293) < 0.127 + 0.23 * noise(0.417 * ix, 0.324 * iz, 471)) {
        const x = ix + hash2(ix, iz, 442),
          z = iz + hash2(ix, iz, 473);
        if (!land.onTrack(x, z)) put('scree', x, z, 1, 1, ix * 4.12 + iz * 2.6, 0.631 + hash2(ix, iz, 726) * 0.717);
      }
      if (!submerged(cell) || cell === 'b') continue;
      for (let side = 0; side < 4; side++) {
        const [dx, dz] = steps[side]!;
        const shore = land.tile(ix + dx, iz + dz);
        if (submerged(shore) || shore === 'v') continue;
        const seed = ix + iz * a.w;
        const rand = (n: number) => hash2(seed, side, 1394 + n);
        const beach = shore === 's';
        const rough = noise(ix * 0.27, iz * 0.27, 1391);
        const along = rand(1) - 0.5;
        const x = ix + 0.5 + dx * 0.46 + along * dz;
        const z = iz + 0.5 + dz * 0.46 - along * dx;
        const nearBridge = land.bridges.some(
          (b) => ix >= b.x - 1 && ix <= b.x + b.w && iz >= b.y - 1 && iz <= b.y + b.h,
        );
        const width = (0.45 + rand(2) * 0.64 + rough * 0.57) * (nearBridge ? 0.51 : 1);
        if ((!beach || rough > 0.61) && rand(8) > 0.18) {
          put('river_rock', x, z, 1, 1, rand(3) * 6.28, width, WATER + 0.015);
          if (rand(16) < 0.4)
            put(
              'river_rock',
              x - dx * 0.56 - dz * 0.3,
              z - dz * 0.56 + dx * 0.3,
              1,
              1,
              rand(13) * 6.28,
              width * 0.6,
              WATER - 0.014,
            );
        }
        if (land.onTrack(ix + dx, iz + dz) || beach || land.rock || nearBridge || 'pkt'.includes(shore)) continue;
        const u = ix + 0.5 + dx * 0.62 - dz * along,
          v = iz + 0.5 + dz * 0.62 + dx * along;
        if (rand(5) < 0.61) put('reeds', u, v, 1, 1, rand(6) * 6.28, 0.31 + rand(7) * 0.66, WATER + 0.07);
        if (rand(9) < 0.52)
          put('fern', x + dx * 0.33, z + dz * 0.33, 1, 1, rand(8) * 6.28, 0.65 + rand(10) * 0.41, -0.09);
        // A few little skerries where no vessel passes. Plant trunks stay
        // below the land edge, out of the region in which props can be placed.
        if (
          cell !== 'w' ||
          !cover(shore) ||
          rand(4) > 0.132 ||
          rough < 0.36 ||
          (Math.abs(x - 79) < 8.5 && Math.abs(z - 45.5) < 5)
        )
          continue;
        const tx = x - dx * 0.21,
          tz = z - dz * 0.21;
        put('river_islet', tx, tz, 1, 1, rand(21) * 6.28, 0.76, WATER - 0.11);
        put(rand(11) < 0.55 ? 'pine' : 'dark_oak', tx, tz, 1, 1, rand(22) * 6.28, 0.72 + rand(14) * 0.53, 0.02);
      }
    }
  if (a.id !== 'island') return;
  // Frame the northern crossing. The opposite bank reaches its path two
  // tiles back, leaving the approach and the railway clear in the middle.
  const frame = (x: number, z: number, tree: string, scale: number) => {
    if (Math.abs(cx - x) > rx || Math.abs(cz - z) > rz) return;
    put('river_islet', x, z, 1, 1, x, 0.87, WATER - 0.12);
    put(tree, x, z, 1, 1, x, scale, 0.038);
    put('bush', x + 0.46, z + 0.14, 1, 1, x, 0.83, 0.035);
  };
  frame(73.45, 43.15, 'pine', 1.34);
  frame(74.62, 43.09, 'pine', 0.78);
  frame(83.95, 41.98, 'oak', 1.18);
  frame(74.42, 47.88, 'dark_oak', 0.88);
  frame(85.12, 45.92, 'pine', 1.16);
}

/** After the king becomes a friend, his little bed spreads out over the ash.
 * Keep the workbench, the sign, the play post and both approaches clear. */
export function royalGarden(land: Land, cx: number, cz: number, rx: number, rz: number, put: Place): void {
  const at = land.area.places.king_garden;
  if (!at || Math.abs(cx - at.x) > rx + 7 || Math.abs(cz - at.y) > rz + 5) return;
  const plant = (type: string, u: number, v: number, scale: number, yaw = 0) => {
    const x = at.x + 0.5 + u,
      z = at.y + 0.5 + v;
    put(type, x, z, 1, 1, yaw, scale, land.height(x, z) - 0.009);
  };
  for (let i = 0; i < 59; i++) {
    const a = i * 2.39996;
    const radius = 0.74 + 0.217 * hash2(i, 0, 637);
    const u = 4.87 * radius * Math.cos(a);
    const v = 3.545 * radius * Math.sin(a);
    if (Math.abs(v) < 0.72 || Math.abs(u) < 0.79 || (v > 0 && u > 0 && u < 2.89) || (u < -2.76 && v > -2.22)) continue;
    plant('fern', u, v, 0.73 + hash2(i, 0, 1) * 0.47, a);
    // The wild flowers on the map hop into her bag. Only plant kinds here that nobody can pick.
    if (i % 2) plant('bush', u + 0.217, v + 0.143, 0.34 + hash2(i, 4, 2) * 0.16, a);
    else plant('flower_bed', u + 0.217, v + 0.143, 0.58 + hash2(i, 4, 2) * 0.12, a);
  }
  for (const [x, z] of [
    [-2.729, -2.142],
    [2.27, -2.109],
    [-2.461, 2.093],
    [3.32, 1.408],
  ]) {
    plant('garden_light', x, z, 1);
    plant('flower_bed', x - 0.125, z + 0.238, 0.6);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    plant('doorstone', Math.sin(a) * 1.724, Math.cos(a) * 1.367, 0.78, a);
  }
}

/** Foundation beds and the garden verge sit on the existing boundary.
 * Keep the front door, both tracks and the entire building plot open. */
export function garden(land: Land, cx: number, cz: number, rx: number, rz: number, put: Place): void {
  if (land.area.id !== 'island' || Math.abs(cx - 77) > rx + 10 || Math.abs(cz - 77) > rz + 10) return;
  const plant = (type: string, x: number, z: number, s: number, yaw = x * 7.18 + z * 3.31) => {
    if (Math.abs(cx - x) > rx + 1 || Math.abs(cz - z) > rz + 1 || land.onTrack(x, z)) return;
    put(type, x, z, 1, 1, yaw, s, land.height(x, z) - 0.025);
  };
  // Every tree on the map can be chopped or shaken, so only bushes stand against the walls here.
  plant('bush', 72.18, 72.34, 1.4);
  plant('bush', 76.86, 72.18, 1.5);
  plant('bush', 76.95, 73.2, 0.8);
  plant('bush', 72.09, 74.22, 0.6);
  plant('bush', 77.57, 75.12, 0.5);
  for (const [x, z, s] of [
    [72.16, 75.48, 1.35],
    [72.68, 75.89, 0.72],
    [76.84, 75.29, 1.26],
    [77.18, 75.82, 0.56],
    [77.12, 74, 0.95],
    [72.21, 73.27, 1.31],
    [70.52, 78.41, 1.12],
    [71.28, 78.46, 0.68],
    [72.46, 78.49, 0.5],
    [76.91, 78.4, 0.57],
    [77.57, 78.39, 0.7],
    [80.54, 78.45, 0.74],
    [81.33, 78.39, 1.16],
    [82.05, 78.45, 0.81],
  ] as const) {
    plant('bush', x, z, s);
    // The path to the front door starts at z 76.
    plant('fern', x - 0.266, z < 76 ? Math.min(z + 0.23, 75.95) : z + 0.23, s * 0.68);
  }
  // The wild flowers on the map hop into her bag, so the colour here comes from beds that nobody can pick.
  // Each stone rim stays off the path, between the bushes and around the feet of the gate lights.
  for (const [x, z, s] of [
    [73.35, 75.72, 0.55],
    [75.7, 75.72, 0.55],
    [71.5, 74.6, 0.7],
    [77.45, 74.55, 0.6],
    [71.92, 78.36, 0.7],
    [72.95, 78.36, 0.5],
    [73.5, 78.37, 0.6],
    [76.5, 78.37, 0.6],
    [78.05, 78.36, 0.6],
    [80.02, 78.36, 0.56],
    [82.85, 78.36, 0.7],
    [83.6, 78.36, 0.7],
  ] as const)
    plant('flower_bed', x, z, s);
  for (let i = 0; i < 14; i++) {
    if (i === 4 || i === 5 || i === 8 || i === 9) continue;
    plant('grass_tuft', 70.25 + i, 78.17, 0.83);
    if (i > 10) plant('fern', 70.22 + i, 78.52, 0.7);
  }
  for (const x of [73.5, 76.5]) put('gate_light', x, 78.5, 1, 1, 0, 1);
  for (let i = 0; i < 7; i++) {
    const x = 74.5 + 0.094 * i + Math.sin(i * 4.32) * 0.16,
      z = 76.45 + i * 0.32;
    put('doorstone', x, z, 1, 1, hash2(i, 0, 15) * 0.72 - 0.36, 1, land.height(x, z) + 0.014);
  }
}

function grass(land: Land, x0: number, z0: number, winter: boolean, constrained: boolean): T.BufferGeometry | null {
  const parts = new Part();
  // Keep a blade at each root and the flowers at the front of the index
  // buffer. Only the cross pieces need a closer look. Dune geometry
  // stays in the first range as it can be seen against the sea.
  const core = parts.idx;
  const middle: number[] = [],
    close: number[] = [];
  const x1 = Math.min(x0 + TILE, land.area.w),
    z1 = Math.min(z0 + TILE, land.area.h);
  for (let j = z0; j < z1; j++)
    for (let i = x0; i < x1; i++) {
      const tile = land.area.terrain[j]![i]!;
      if (land.onTrack(i, j)) continue;
      const seed = j * land.area.w + i;
      const natural = cover(tile);
      if (tile === 's') {
        dune(parts, land, i, j, winter && land.area.region[j]?.[i] !== 'T');
        continue;
      }
      if (!natural && tile !== 'm') continue;
      const field = noise(i * 0.25, j * 0.25, 192);
      const shore = steps.some(([dx, dz]) => submerged(land.tile(i + dx, j + dz)));
      const path = steps.some(([dx, dz]) => 'pk'.includes(land.tile(i + dx, j + dz)));
      const density = land.webLane(i, j)
        ? 0.192
        : shore
          ? 1.2
          : tile === 'd'
            ? 0.95
            : tile === 'G'
              ? 0.172 + field * 0.145
              : 0.49 + field * 0.64;
      const warm = land.area.region[j]?.[i] === 'T';
      const cold = winter && !warm;
      const amount = Math.ceil(density * (cold ? (shore ? 7 : 4.7) : 10) * (constrained ? 0.4 : 1));
      const gum = !cold && land.area.region[j]?.[i] === 'G';
      const tint = tile === 'd' ? 0.686 : tile === 'm' ? 0.75 : tile === 'G' ? 1.32 : 1;
      for (let n = 0; n < amount; n++) {
        const pos = seed * 17 + n;
        const roll = (s: number) => hash2(pos, 71, s);
        const x = i + roll(1),
          z = j + roll(2);
        if (
          land.onTrack(x - 0.24, z) ||
          land.onTrack(x + 0.24, z) ||
          land.onTrack(x, z - 0.24) ||
          land.onTrack(x, z + 0.24)
        )
          continue;
        const y = land.ground(x, z);
        if (y < -0.12 || y > 0.23) continue;
        const patch = noise(x * 1.2, z * 1.2, 1747);
        const high = clamp((patch - 0.25) * 1.8) * (shore ? 1.9 : path ? 1.17 : 0.74);
        const flower =
          natural &&
          (cold
            ? roll(21) > 0.935
            : (shore || path || field > 0.59) && patch > 0.46 && roll(3) < (shore ? 0.36 : 0.12));
        if (!shore && cold && field < 0.39 && !flower) continue;
        const h = (flower ? 0.26 : 0.08) + roll(4) * 0.12 + high * (0.19 + roll(8) * 0.18);
        const width = flower ? h * 1.28 : Math.max(h * 1.43, 0.26 + roll(5) * 0.16);
        const a = roll(6) * Math.PI * 2;
        const du = flower ? 0.508 : 0.008;
        const v0 = flower ? 0.975 : 0.913;
        const brightness = tint * (0.44 + roll(12) * 0.46);
        const red = flower ? 1.25 : cold ? 1.08 : (gum ? 0.732 : 0.33) + field * 0.32;
        const green = flower ? 1.06 : cold ? 0.97 : (gum ? 0.641 : 0.56) + field * 0.32;
        const blue = flower ? 1.08 : cold ? 1.22 : (gum ? 0.317 : 0.47) + field * 0.29;
        for (let k = 0; k < (flower || h > 0.31 ? 3 : 2); k++) {
          const angle = a + k * 1.197;
          const dx = Math.sin(angle),
            dz = Math.cos(angle);
          const ground = y - 0.056;
          const size = h * (k === 0 ? 1 : 0.84);
          const start = parts.verts;
          for (let r = 0; r < 2; r++) {
            const dy = r * size;
            const light = brightness * (r ? 1.22 : 0.53);
            const bend = r * h * 0.45;
            for (let edge = 0; edge < 2; edge++) {
              const s = (edge - 0.5) * width;
              parts.v(x + dx * s + dz * bend, ground + dy, z + dz * s - dx * bend, dz * 0.39, 0.92, -dx * 0.39, [
                red * light,
                green * light,
                blue * light,
              ]);
              parts.uv.push(du + edge * 0.481, r ? 0.488 : v0);
            }
          }
          parts.idx = k === 0 || (flower && k === 1) ? core : k === 2 || roll(20) < 0.3 ? close : middle;
          parts.quad(start, start + 1, start + 3, start + 2);
          parts.idx = core;
        }
      }
    }
  if (!parts.verts) return null;
  const distant = core.length,
    normal = core.length + middle.length;
  parts.idx = core.concat(middle, close);
  const geo = parts.build();
  geo.userData.distant = distant;
  geo.userData.normal = normal;
  geo.setAttribute('glow', new T.BufferAttribute(new Uint8Array(parts.verts * 3), 3, true));
  return geo;
}

/** Meadows are batched by patch. The GPU supplies wind. Even a long train
 * ride keeps only a few nearby patches alive. On a walk at most one patch is
 * built in a frame: the next row waits, hidden, before it comes into view. */
export class Meadows {
  readonly root = new T.Group();
  private readonly patches = new Map<number, T.Mesh | null>();
  private readonly land: Land;
  private readonly paint: ScenicPaint;
  private readonly winter: boolean;
  /** the patches still to build, the most pressing last */
  private readonly queue: number[] = [];
  private last = '';
  private readonly at = new T.Vector2();
  private readonly planned = new T.Vector2();
  constructor(land: Land, paint: ScenicPaint, winter: boolean) {
    this.land = land;
    this.paint = paint;
    this.winter = winter;
  }
  /** `whole`: this very picture has to be complete, as for a photo. The first view and a leap are always built whole. */
  update(cx: number, cz: number, width: number, eye?: T.Vector3, whole = false): void {
    if (this.land.area.indoor) return;
    const r = width * (this.paint.constrained ? 0.5 : 0.74) + 1;
    const x0 = Math.max(0, Math.floor((cx - r) / TILE)),
      z0 = Math.max(0, Math.floor((cz - r) / TILE));
    const x1 = Math.min(Math.floor((this.land.area.w - 1) / TILE), Math.floor((cx + r) / TILE));
    const z1 = Math.min(Math.floor((this.land.area.h - 1) / TILE), Math.floor((cz + r) / TILE));
    const range = this.paint.quality?.detailDistance ?? 0;
    const key =
      x0 +
      ':' +
      z0 +
      ':' +
      x1 +
      ':' +
      z1 +
      (eye ? '/' + Math.round(eye.x) + '/' + Math.round(eye.z) + '/' + range : '');
    const leap = !this.patches.size || Math.hypot(cx - this.at.x, cz - this.at.y) > TILE;
    this.at.set(cx, cz);
    const moved = this.last !== key;
    if (!moved && !this.queue.length) return;
    if (moved) {
      this.last = key;
      this.trim(x0 - 1, z0 - 1, x1 + 1, z1 + 1);
      this.plan(x0, z0, x1, z1, leap);
    }
    const seen = (id: number) => id % 1000 >= x0 && id % 1000 <= x1 && id >= z0 * 1000 && id < (z1 + 1) * 1000;
    do {
      const id = this.queue.pop();
      if (id !== undefined) this.build(id);
    } while ((leap || whole) && this.queue.length && seen(this.queue.at(-1)!));
    for (const [id, m] of this.patches) {
      if (!m) continue;
      // (one that has been in view stays until it is far enough away to go)
      m.visible ||= seen(id);
      const geo = m.geometry;
      const dx = ((id % 1000) + 0.5) * TILE - (eye?.x ?? 0);
      const dz = (Math.floor(id / 1000) + 0.5) * TILE - (eye?.z ?? 0);
      // Allow for the nearest corner of the patch. Restore all the grass
      // for photos and overhead views, reusing the same uploaded buffers.
      const d = eye && range ? Math.hypot(dx, dz) - range : -Infinity;
      geo.setDrawRange(0, d > 6 ? geo.userData.distant : d > 2.5 ? geo.userData.normal : Infinity);
    }
  }
  private trim(x0: number, z0: number, x1: number, z1: number): void {
    for (const [id, m] of this.patches) {
      const x = id % 1000,
        z = Math.floor(id / 1000);
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) continue;
      if (m) {
        this.root.remove(m);
        m.geometry.dispose();
      }
      this.patches.delete(id);
    }
  }
  /** What is missing in the view, from the middle outwards, and then the next row and column the way she is going. */
  private plan(x0: number, z0: number, x1: number, z1: number, leap: boolean): void {
    const { at, planned, queue } = this;
    const dx = leap ? 0 : Math.sign(at.x - planned.x),
      dz = leap ? 0 : Math.sign(at.y - planned.y);
    planned.copy(at);
    queue.length = 0;
    const add = (i: number, j: number) => {
      if (i < 0 || j < 0 || i * TILE >= this.land.area.w || j * TILE >= this.land.area.h) return;
      const id = i + j * 1000;
      if (!this.patches.has(id)) queue.push(id);
    };
    const far = (id: number) => Math.hypot((id % 1000) + 0.5 - at.x / TILE, Math.floor(id / 1000) + 0.5 - at.y / TILE);
    if (dx) for (let j = z0; j <= z1; j++) add(dx > 0 ? x1 + 1 : x0 - 1, j);
    if (dz) for (let i = x0; i <= x1; i++) add(i, dz > 0 ? z1 + 1 : z0 - 1);
    const ahead = queue.splice(0).sort((a, b) => far(b) - far(a));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) add(i, j);
    queue.sort((a, b) => far(b) - far(a));
    queue.unshift(...ahead);
  }
  private build(id: number): void {
    const geometry = grass(
      this.land,
      (id % 1000) * TILE,
      Math.floor(id / 1000) * TILE,
      this.winter,
      this.paint.constrained,
    );
    if (!geometry) {
      this.patches.set(id, null);
      return;
    }
    const m = new T.Mesh(geometry, this.paint.constrained ? this.paint.foliage : this.paint.solid);
    m.name = 'Wildflowers';
    m.receiveShadow = true;
    m.visible = false;
    this.patches.set(id, m);
    this.root.add(m);
  }
  dispose(): void {
    for (const m of this.patches.values()) m?.geometry.dispose();
    this.patches.clear();
    this.queue.length = 0;
    this.root.clear();
  }
}
