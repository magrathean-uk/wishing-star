// One elevation field for the terrain mesh, actors, props and the ends of
// bridges. The logical map is never modified, even when a crossing opens.
import { hash2 } from '../../core/cond.ts';
import type { AreaDef, Game, Railway, Rect } from '../../core/types.ts';

export const WATER = -0.26;
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (t: number) => t * t * (3 - 2 * t);

export function noise(x: number, z: number, seed: number): number {
  const a = Math.floor(x),
    b = Math.floor(z);
  const u = ease(x - a),
    v = ease(z - b);
  return mix(
    mix(hash2(a, b, seed), hash2(a + 1, b, seed), u),
    mix(hash2(a, b + 1, seed), hash2(a + 1, b + 1, seed), u),
    v,
  );
}

export function cover(tile: string): boolean {
  return 'gGd'.includes(tile);
}
export function submerged(tile: string): boolean {
  return 'wWqub'.includes(tile);
}

export type Crossing = Rect & { flag?: string; alongZ: boolean };
/** Recover connected bridge footprints from the same map that tests walkability. */
export function crossings(a: AreaDef): Crossing[] {
  const spans: Crossing[] = [];
  const used = new Set<number>();
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++) {
      if (a.terrain[y]![x] !== 'b' || used.has(y * a.w + x)) continue;
      let w = 1,
        h = 1;
      while (a.terrain[y]![x + w] === 'b' && !used.has(y * a.w + x + w)) w++;
      while (y + h < a.h && a.terrain[y + h]!.slice(x, x + w) === 'b'.repeat(w)) h++;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) used.add(j * a.w + i);
      const barrier = a.barriers.find((b) => b.rect.x === x && b.rect.y === y);
      const ends = (dx: number, dz: number) => {
        const t = a.terrain[y + dz]?.[x + dx] ?? 'W';
        return submerged(t) || 'rcvh'.includes(t) ? 0 : 1;
      };
      const alongZ = h > w || (h === w && ends(0, -1) + ends(0, h) >= ends(-1, 0) + ends(w, 0));
      spans.push({ x, y, w, h, alongZ, flag: barrier?.flag });
    }
  return spans;
}

export function deckHeight(t: number): number {
  return 0.048 + Math.sin(Math.PI * clamp(t)) * 0.125;
}

/** The two extensions of the cottage open in separate stages. Keep the
 * floor, dollhouse walls and camera in step with the same collision flags. */
export function accessibleWidth(g: Game, area: AreaDef): number {
  let right = area.w;
  if (area.indoor)
    for (const b of area.barriers) if (b.art === 'wall' && !g.s.flags[b.flag]) right = Math.min(right, b.rect.x + 1);
  return right;
}

/** Reuse sample buffers when making closely spaced mesh vertices. */
type GroundMap = Pick<AreaDef, 'id' | 'w' | 'h' | 'indoor' | 'terrain' | 'region'>;
export class Elevation {
  readonly area: GroundMap;
  readonly room: boolean;
  readonly width: number;
  protected readonly cells: Float32Array<ArrayBuffer>;
  constructor(area: GroundMap, width = area.w, cells = new Float32Array(area.w * area.h)) {
    this.area = area;
    this.width = width;
    this.room = !!area.indoor && area.terrain[0]?.[0] === 'v';
    this.cells = cells;
  }
  // Structured cloning copies just the immutable surface. Neither the
  // player's save nor the live simulation belongs in a terrain worker.
  snapshot() {
    const { id, w, h, indoor, terrain, region } = this.area;
    return { area: { id, w, h, indoor, terrain, region }, width: this.width, cells: this.cells };
  }
  tile(x: number, z: number): string {
    if (this.room && x >= this.width - 1) return 'v';
    return this.area.terrain[Math.floor(z)]?.[Math.floor(x)] ?? (this.area.indoor ? 'v' : 'W');
  }
  private cell(x: number, z: number): number {
    if (x < 0 || z < 0 || x >= this.area.w || z >= this.area.h) return this.area.indoor ? 0 : -1.5;
    return this.cells[z * this.area.w + x]!;
  }
  ground(x: number, z: number): number {
    if (this.room) return 0;
    const ix = Math.floor(x - 0.5),
      iz = Math.floor(z - 0.5);
    const a = this.cell(ix, iz),
      b = this.cell(ix + 1, iz),
      c = this.cell(ix, iz + 1),
      d = this.cell(ix + 1, iz + 1);
    // Round off the banks between cell centres. The playable surface remains
    // flat near door thresholds and under the centres of furniture.
    let u = x - ix - 0.5,
      v = z - iz - 0.5;
    if (a + b + c + d < 0 || Math.max(a, b, c, d) > 0.5) {
      u = clamp(u + 0.19 * (noise(x * 2.5, z * 2.5, 41) - 0.5));
      v = clamp(v + 0.19 * (noise(x * 2.5, z * 2.5, 42) - 0.5));
    }
    const t = mix(mix(a, b, ease(u)), mix(c, d, ease(u)), ease(v));
    if (t > 0.32) return t + (noise(x * 2.6, z * 2.6, 71) - 0.5) * 0.29;
    return t;
  }
}

export class Land extends Elevation {
  declare readonly area: AreaDef;
  readonly bridges: Crossing[];
  readonly rock: boolean;
  readonly wet: boolean;
  private readonly span = new Map<number, Crossing>();
  private readonly track = new Set<number>();
  private readonly gums = new Set<number>();
  constructor(area: AreaDef, width = area.w, railway?: Railway) {
    super(area, width);
    this.bridges = crossings(area);
    if (area.id === 'island')
      for (const o of area.objects) if (o.type === 'gum_tree') this.gums.add(o.y * area.w + o.x);
    if (railway && area.id === 'island') {
      for (const { path } of railway.sections)
        for (let i = 0; i < path.length; i += 2) {
          this.track.add(path[i]! + area.w * path[i + 1]!);
        }
      for (const st of railway.stations) {
        for (let i = -2; i <= 2; i++) {
          this.track.add(st.x + (st.axis === 'h' ? i : 0) + area.w * (st.y + (st.axis === 'v' ? i : 0)));
        }
        const p = st.plat;
        for (let i = p.x; i < p.x + p.w; i++) for (let j = p.y; j < p.y + p.h; j++) this.track.add(i + j * area.w);
      }
    }
    this.rock = !!area.indoor && !this.room;
    this.wet = !area.indoor || area.terrain.some((s) => /[wWqub]/.test(s));
    for (const b of this.bridges)
      for (let z = b.y; z < b.y + b.h; z++) for (let x = b.x; x < b.x + b.w; x++) this.span.set(z * area.w + x, b);
    for (let y = 0; y < area.h; y++)
      for (let x = 0; x < area.w; x++) {
        const tile = area.terrain[y]![x]!;
        let h = 0;
        if (submerged(tile)) h = tile === 'W' ? -1.5 : -0.86;
        // Underground, the cliff mesh alone forms the rim. A second height
        // field here would poke through the sightline when that mesh fades.
        else if (tile === 'r' && this.rock) h = 0.09 + noise(x * 0.7, y * 0.7, 6) * 0.08;
        else if (tile === 'r' || tile === 'c') h = 0.62 + noise(x * 0.7, y * 0.7, 6) * 1.18;
        else if (cover(tile)) h = 0.025 + noise(x * 0.46, y * 0.46, 3) * 0.065;
        else if (tile === 's') h = -0.071 + hash2(x, y, 7) * 0.026 + noise(0.451 * x, 0.39 * y, 164) ** 2 * 0.123;
        else if (tile === 'm') h = -0.03;
        else if (tile === 'a') h = -0.064 + noise(0.35 * x, 0.32 * y, 219) * 0.179 + hash2(x, y, 5) * 0.052;
        // The narrow recess beside the falls has a cracked rock in front
        // of a chest. The cliff must fall away at the walkable cell edge.
        if (area.id === 'island' && tile === 'c' && x >= 98 && x <= 100 && y >= 5 && y <= 7) h *= 0.54;
        this.cells[y * area.w + x] = h;
      }
  }
  /** Chapter four in tools/map/island.ts. The walls are planted in rows.
   * Follow the gaps between trees, including the bends at each end. */
  webTrail(x: number, z: number): boolean {
    return this.area.id === 'island' && x >= 9 && x < 49 && z >= 27 && z < 40;
  }
  webLane(i: number, j: number): boolean {
    return this.webTrail(i, j) && !this.gums.has(j * this.area.w + i);
  }
  onTrack(x: number, z: number): boolean {
    return this.track.has(Math.floor(x) + Math.floor(z) * this.area.w);
  }
  height(x: number, z: number): number {
    const b = this.span.get(Math.floor(z) * this.area.w + Math.floor(x));
    if (b) return deckHeight(b.alongZ ? (z - b.y) / b.h : (x - b.x) / b.w);
    // Near a river the hero's centre stays at least 0.28 tiles from a
    // blocked cell. At the edge of the bridge the approach meets the deck.
    return Math.max(-0.095, Math.min(this.ground(x, z), 0.18));
  }
  nearWater(x: number, z: number, w: number, h: number): boolean {
    if (!this.wet) return false;
    const minX = Math.max(0, Math.floor(x - w)),
      maxX = Math.ceil(x + w);
    for (let j = Math.max(0, Math.floor(z - h)); j <= Math.min(z + h, this.area.h - 1); j++) {
      if (/[wWqub]/.test(this.area.terrain[j]!.slice(minX, maxX))) return true;
    }
    return false;
  }
}
