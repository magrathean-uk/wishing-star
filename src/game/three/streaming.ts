import type { Framing } from './camera.ts';
import type { Door, Game } from '../../core/types.ts';
import { test } from '../../core/cond.ts';

// A step may reserve a fresh frame for expensive GPU work. The value
// sent back to yield is true if the player has arrived and cannot wait.
export type RoomJob = Generator<undefined | 'frame', void, boolean>;

/** Prepare an unmounted room in small pieces while the player walks
 * towards it. Synchronous visits drain exactly the same steps. */
export class RoomWork {
  private readonly jobs: RoomJob[] = [];
  get ready() {
    return this.jobs.length === 0;
  }
  add(job: RoomJob) {
    this.jobs.push(job);
  }
  advance(budgetMs = Infinity) {
    const end = budgetMs === Infinity ? Infinity : performance.now() + budgetMs;
    while (this.jobs.length) {
      const step = this.jobs[0]!.next(end === Infinity);
      if (step.done) this.jobs.shift();
      if (end !== Infinity && (step.value === 'frame' || performance.now() >= end)) break;
    }
  }
  clear() {
    for (const job of this.jobs) job.return();
    this.jobs.length = 0;
  }
}

/** Choose one reachable interior without advancing a quest or revealing it. */
export function approaching(g: Game, current?: string): Door | undefined {
  const { s, c } = g;
  let best = 5.5 ** 2,
    result: Door | undefined;
  for (const door of c.areas[s.area]!.doors) {
    const d = (door.x + 0.5 - s.x) ** 2 + (door.y + 0.5 - s.y) ** 2;
    // Keep a prepared destination through small steps near the boundary.
    const distance = door.to === current ? d * 0.62 : d;
    if (distance >= best || !c.areas[door.to]?.indoor || !test(g, door.if)) continue;
    result = door;
    best = distance;
  }
  return result;
}

// Padding in projected tiles. Rebuild on cell crossings and small changes of
// view angle. Allow for the remaining fraction of a tile, wind, zoom, shadow
// casters and camera shake before anything can reach the edge of the screen.
const TREES =
  /^(?:oak|birch|pine|palm|dark_oak|gum_tree|mallee|block_oak|poinciana|burnt_tree|treehouse|apple_tree|orange_tree|banana_tree)$/;
const LOW =
  /^(?:pebble|grass_tuft|reeds|fern|lily|flower_.*|bush|thorn_bush|mushroom|scorch|log|scree|cinder|fence|river_rock|river_islet|shingle)$/;
const TOWERS = /^(?:great_tree.*|lighthouse|lookout|xmas_tree|windmill|treehouse|beacon)$/;
/** How wide and how tall a kind of thing can look, asked thousands of times in a turn of the camera. */
const shapes = new Map<string, { extra: number; height?: number }>();
function shape(type: string): { extra: number; height?: number } {
  let known = shapes.get(type);
  if (!known) {
    const tree = TREES.test(type);
    const tower = TOWERS.test(type);
    const low = LOW.test(type);
    known = {
      extra: tree ? 1.38 : tower ? 1.05 : low ? 0.08 : 0.35,
      height: tower ? 9 : tree ? 5.7 : low ? 1.38 : undefined,
    };
    shapes.set(type, known);
  }
  return known;
}
export const WARM_DISTANCE = 5;
const DEG = Math.PI / 180;

/** Only use spare CPU time. Leave most of the frame for input, the HUD and GPU. */
export function hasWarmBudget(dt: number, elapsedMs: number): boolean {
  return dt > 0 && elapsedMs < Math.min(13, Math.max(6, dt * 1000 * 0.38));
}

export class ViewBounds {
  readonly radius: number;
  private readonly distanceFromHero: number | undefined;
  private readonly rightX: number;
  private readonly rightZ: number;
  private readonly pitchSin: number;
  private readonly pitchCos: number;
  private readonly halfWidth: number;
  private readonly halfHeight: number;
  private readonly x: number;
  private readonly y: number;
  private readonly z: number;
  constructor(frame: Framing) {
    this.distanceFromHero = frame.distance;
    this.x = frame.x;
    this.y = frame.y;
    this.z = frame.z;
    this.rightX = Math.cos(frame.yaw * DEG);
    this.rightZ = -Math.sin(frame.yaw * DEG);
    this.pitchSin = Math.sin(frame.pitch * DEG);
    this.pitchCos = Math.cos(frame.pitch * DEG);
    const pad = 2.45 + frame.width * 0.045;
    this.halfWidth = frame.width / 2 + pad;
    this.halfHeight = (frame.width * 9) / 32 + pad;
    this.radius =
      this.distanceFromHero !== undefined
        ? 26
        : Math.hypot(
            this.halfWidth,
            (this.halfHeight + Math.abs(frame.y) * this.pitchCos) / Math.max(0.36, this.pitchSin),
          ) + 2;
  }
  /** Does this footprint reach past the cast towards the camera? This
   * also catches roofs and tree crowns beyond the edge of the square. */
  inFront(x: number, z: number, w: number, h: number): boolean {
    const depth = (z - this.z) * this.rightX - (x - this.x) * this.rightZ;
    return depth + (Math.abs(this.rightZ) * w + Math.abs(this.rightX) * h) / 2 > 0;
  }
  // A tree can be several tiles closer to the camera than its highest leaf
  // looks on screen. Test the projected volume from base to crown. A circle
  // around the player misses the near corners, especially when orbiting.
  distance(type: string, x: number, z: number, base: number, w: number, h: number): number {
    const { extra, height = w >= 3 || h >= 3 ? 6.4 : 3.35 } = shape(type);
    const dx = x - this.x,
      dz = z - this.z;
    if (this.distanceFromHero !== undefined) {
      // Conservative horizontal perspective wedge, padded for turns and tall crowns.
      const depth = this.distanceFromHero - (dz * this.rightX - dx * this.rightZ);
      const reach = Math.hypot(w, h) * 0.5 + extra + 2;
      const side = Math.abs(dx * this.rightX + dz * this.rightZ);
      return Math.max(-depth - reach, depth - 26.5 - reach, side - Math.max(0, depth) * 0.95 - reach);
    }
    const halfX = w * 0.5 + extra,
      halfZ = h * 0.5 + extra;
    const ax = Math.abs(this.rightX),
      az = Math.abs(this.rightZ);
    const side = Math.abs(dx * this.rightX + dz * this.rightZ) - halfX * ax - halfZ * az - this.halfWidth;
    const foot = (dz * this.rightX - dx * this.rightZ) * this.pitchSin + (this.y - base) * this.pitchCos;
    const vertical =
      Math.max(-foot, foot - height * this.pitchCos) - (halfX * az + halfZ * ax) * this.pitchSin - this.halfHeight;
    return Math.max(side, vertical);
  }
}
