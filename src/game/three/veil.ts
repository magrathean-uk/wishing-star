// Whatever stands between the camera and the hero turns into a ghost as a
// whole: a post with its cap and its ropes, a tree with every branch. Cutting
// a hole at a depth or round the hero leaves slices and loose ends hanging in
// the air. Shadows, walls and rules stay exactly as they are.
import * as T from 'three';

/** As many things can be ghosts at once. The shader has the same number. */
export const VEILS = 12;
/** How much of a thing is left in front of the hero. Enough to see what it is, and that it is still there. */
export const GHOST = 0.36;
/** In a thicket the ghosts share that, or five crowns in a row would hide her as well as one solid tree. */
const FAINT = 0.08;
const FADE = 0.2;
/** Stay a ghost this long after the view is clear, so that a walk past a fence never flickers. */
const HOLD = 0.3;
/** A struck tree or rock shakes by a tenth of a tile, and is still the same thing. */
export const SAME = 0.15;
/** Things lower than this cover no more than her shoes. */
export const LOW = 0.6;
/** Nothing further out than this can come between the follow camera and the hero. */
export const REACH = 12;

const smallest = 0.05,
  largest = 0.4;

/** A coarse solid copy of a model, to ask whether a line passes through it. */
export class Bulk {
  private readonly cells: Uint8Array;
  private readonly low = new T.Vector3();
  private readonly size: number;
  private readonly nx: number;
  private readonly ny: number;
  private readonly nz: number;
  constructor(geometry: T.BufferGeometry) {
    const position = geometry.getAttribute('position'),
      uv = geometry.getAttribute('uv'),
      index = geometry.index;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const span = box.getSize(new T.Vector3());
    this.size = Math.min(largest, Math.max(smallest, Math.max(span.x, span.y, span.z) / 32));
    this.low.copy(box.min);
    this.nx = Math.floor(span.x / this.size) + 1;
    this.ny = Math.floor(span.y / this.size) + 1;
    this.nz = Math.floor(span.z / this.size) + 1;
    const area = new Float32Array(this.nx * this.ny * this.nz);
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      p = new T.Vector3();
    const count = index?.count ?? position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const j = index ? index.getX(i) : i,
        k = index ? index.getX(i + 1) : i + 1,
        l = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(position, j);
      b.fromBufferAttribute(position, k).sub(a);
      c.fromBufferAttribute(position, l).sub(a);
      // Half of a leaf card is holes.
      const share = p.crossVectors(b, c).length() * (uv && uv.getX(j) > 0 ? 0.25 : 0.5);
      const n = Math.max(1, Math.ceil(Math.max(b.length(), c.length(), p.subVectors(b, c).length()) / this.size / 0.7));
      const each = share / ((n * (n + 1)) / 2);
      for (let u = 0; u < n; u++)
        for (let v = 0; v < n - u; v++) {
          p.copy(a)
            .addScaledVector(b, (u + 1 / 3) / n)
            .addScaledVector(c, (v + 1 / 3) / n);
          const cell = this.at(p);
          if (cell >= 0) area[cell]! += each;
        }
    }
    // A bare twig crosses a cell without hiding what is behind it.
    const full = this.size * this.size * 0.5;
    this.cells = Uint8Array.from(area, (covered) => (covered >= full ? 1 : 0));
  }
  private at(p: T.Vector3): number {
    const x = Math.floor((p.x - this.low.x) / this.size),
      y = Math.floor((p.y - this.low.y) / this.size),
      z = Math.floor((p.z - this.low.z) / this.size);
    if (x < 0 || y < 0 || z < 0 || x >= this.nx || y >= this.ny || z >= this.nz) return -1;
    return (y * this.nz + z) * this.nx + x;
  }
  private readonly p = new T.Vector3();
  /** Does the line between two points, in the space of the model, pass through it? */
  blocks(a: T.Vector3, b: T.Vector3): boolean {
    let from = 0,
      to = 1;
    for (const [axis, n] of [
      ['x', this.nx],
      ['y', this.ny],
      ['z', this.nz],
    ] as const) {
      const d = b[axis] - a[axis],
        low = this.low[axis] - a[axis],
        high = low + n * this.size;
      if (Math.abs(d) < 1e-9) {
        if (low > 0 || high < 0) return false;
        continue;
      }
      from = Math.max(from, Math.min(low / d, high / d));
      to = Math.min(to, Math.max(low / d, high / d));
      if (from > to) return false;
    }
    const step = (this.size * 0.5) / Math.max(1e-6, a.distanceTo(b));
    for (let t = from; t <= to; t += step) {
      const cell = this.at(this.p.lerpVectors(a, b, t));
      if (cell >= 0 && this.cells[cell]) return true;
    }
    return false;
  }
}

const bulks = new WeakMap<T.BufferGeometry, Bulk>();

/** One thing that can become a ghost. X and Z are the place by which the shader knows it. */
export interface Occluder {
  x: number;
  z: number;
  geometry: T.BufferGeometry;
  matrix: T.Matrix4;
  /** It never goes by itself, only with one of the things it hangs on. */
  hangsOn?: readonly Occluder[];
  inverse?: T.Matrix4;
  centre?: T.Vector3;
  radius?: number;
  key?: string;
}

/** Somebody or something that has to stay in view: its middle and the half size of the part that matters. */
export interface Subject {
  x: number;
  y: number;
  z: number;
  wide: number;
  high: number;
  /** the thing itself, if it is one: a rock never hides itself */
  self?: { x: number; z: number };
}

interface State {
  x: number;
  z: number;
  opacity: number;
  hold: number;
  goal: number;
}
const keyOf = (o: Occluder): string => (o.key ??= o.x.toFixed(2) + '/' + o.z.toFixed(2));

const columns = [-1, 0, 1],
  rows = [-1, -0.35, 0.35, 1];
const across = [-0.8, -0.4, 0, 0.4, 0.8],
  down = [-0.66, 0, 0.66];
/** A thing this close to the lens that covers a third of the picture hides the way, whoever stands behind it. */
const LENS = 2.35;

const LOOK_EVERY = 3;

export class Veils {
  private readonly states = new Map<string, State>();
  private readonly right = new T.Vector3();
  private readonly up = new T.Vector3();
  private readonly back = new T.Vector3();
  private readonly eye = new T.Vector3();
  private readonly end = new T.Vector3();
  private readonly a = new T.Vector3();
  private readonly b = new T.Vector3();
  private readonly line = new T.Line3();
  private readonly near = new T.Vector3();
  /** triangles that may still be looked at in this frame */
  private room = 0;
  private turn = 0;
  private readonly thrifty: boolean;
  /** On integrated graphics look at every third frame only, and let a thicket go instead of blending every crown. */
  constructor(thrifty = false) {
    this.thrifty = thrifty;
  }

  clear(): void {
    this.states.clear();
  }

  /** The start of the line of sight to `end`: the lens, or for the overhead view a point straight up the parallel ray. */
  private start(camera: T.Camera): T.Vector3 {
    if (camera instanceof T.PerspectiveCamera) return this.eye.setFromMatrixPosition(camera.matrixWorld);
    return this.eye.copy(this.end).addScaledVector(this.back, 40);
  }
  private crosses(o: Occluder, camera: T.Camera): boolean {
    let bulk = bulks.get(o.geometry);
    if (!bulk) {
      // A large tree takes some milliseconds on a slow machine, so spread them over a few frames.
      if (this.room <= 0) return false;
      this.room -= (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
      bulk = new Bulk(o.geometry);
      bulks.set(o.geometry, bulk);
    }
    const eye = this.start(camera);
    this.a.copy(eye).applyMatrix4(o.inverse!);
    this.b.copy(this.end).applyMatrix4(o.inverse!);
    return bulk.blocks(this.a, this.b);
  }
  private reaches(o: Occluder, camera: T.Camera, x: number, y: number, z: number, size: number): boolean {
    this.end.set(x, y, z);
    this.line.set(this.start(camera), this.end);
    this.line.closestPointToPoint(o.centre!, true, this.near);
    return this.near.distanceTo(o.centre!) < o.radius! + size;
  }
  /** How many points of the subject are out of sight behind this one thing. */
  private hidden(o: Occluder, camera: T.Camera, s: Subject): number {
    if (s.self && Math.hypot(o.x - s.self.x, o.z - s.self.z) < 0.3) return 0;
    if (!this.reaches(o, camera, s.x, s.y, s.z, Math.max(s.wide, s.high))) return 0;
    let count = 0;
    for (const v of rows)
      for (const u of columns) {
        this.end.set(s.x, s.y, s.z);
        this.end.addScaledVector(this.right, u * s.wide);
        this.end.y += v * s.high;
        // What touches her, like the grass at her feet, is not in the way.
        this.end.addScaledVector(this.back, 0.15);
        if (this.crosses(o, camera)) count++;
      }
    return count;
  }
  private fillsLens(o: Occluder, camera: T.PerspectiveCamera): boolean {
    const eye = this.near.setFromMatrixPosition(camera.matrixWorld);
    if (eye.distanceTo(o.centre!) > o.radius! + LENS) return false;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    let count = 0;
    for (const v of down)
      for (const u of across) {
        this.end
          .setFromMatrixPosition(camera.matrixWorld)
          .addScaledVector(this.back, -LENS)
          .addScaledVector(this.right, u * tan * camera.aspect * LENS)
          .addScaledVector(this.up, v * tan * LENS);
        if (this.crosses(o, camera)) count++;
      }
    return count >= 5;
  }

  /**
   * Fill `out` with X, Z and opacity of everything that is not whole, and return their number. The first subject is the
   * hero. Without subjects nothing is in the way of anybody.
   */
  update(
    things: readonly Occluder[],
    camera: T.Camera,
    subjects: readonly Subject[],
    dt: number,
    instant: boolean,
    out: T.Vector4[],
  ): number {
    if (!subjects.length) {
      this.clear();
      return 0;
    }
    if (instant || !this.thrifty || this.turn++ % LOOK_EVERY === 0) this.look(things, camera, subjects, instant);
    return this.fade(dt, instant, out);
  }

  /** Decide what is in the way now. */
  private look(things: readonly Occluder[], camera: T.Camera, subjects: readonly Subject[], instant: boolean): void {
    this.room = instant ? Infinity : 3000;
    camera.matrixWorld.extractBasis(this.right, this.up, this.back);
    for (const s of this.states.values()) s.goal = 1;
    const seen = new Set<string>();
    const goals = new Map<Occluder, number>();
    const state = (o: Occluder): State | undefined => this.states.get(keyOf(o));
    const ask = (o: Occluder, goal: number): void => {
      const key = keyOf(o);
      seen.add(key);
      const s = this.states.get(key);
      if (s) s.goal = Math.min(s.goal, goal);
      else if (goal < 1) this.states.set(key, { x: o.x, z: o.z, opacity: 1, hold: 0, goal });
    };
    for (const o of things) {
      if (o.hangsOn) continue;
      if (!o.inverse) {
        o.inverse = o.matrix.clone().invert();
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const ball = o.geometry.boundingSphere!.clone().applyMatrix4(o.matrix);
        o.centre = ball.center;
        o.radius = ball.radius;
      }
      let goal = 1;
      const was = state(o);
      // A thing that is a ghost already stays one until the last point is clear.
      const enough = was ? 1 : 2;
      for (let i = 0; i < subjects.length && goal === 1; i++)
        if (this.hidden(o, camera, subjects[i]!) >= (i ? enough * 2 : enough)) goal = GHOST;
      if (camera instanceof T.PerspectiveCamera && this.fillsLens(o, camera)) goal = 0;
      goals.set(o, goal);
    }
    let crowd = 0;
    for (const goal of goals.values()) if (goal === GHOST) crowd++;
    for (const [o, goal] of goals) {
      const faint = this.thrifty && crowd > 2 ? 0 : Math.max(FAINT, GHOST / crowd);
      const shared = goal === GHOST ? faint : goal;
      goals.set(o, shared);
      ask(o, shared);
    }
    for (const o of things) if (o.hangsOn) ask(o, Math.min(1, ...o.hangsOn.map((p) => goals.get(p) ?? 1)));
    for (const key of this.states.keys()) if (!seen.has(key)) this.states.delete(key);
  }

  /** Move everything towards what was decided. */
  private fade(dt: number, instant: boolean, out: T.Vector4[]): number {
    const step = instant ? 1 : Math.min(Math.max(dt, 0), 0.1) / FADE;
    const list: State[] = [];
    for (const [key, s] of this.states) {
      if (s.goal < 1) {
        s.hold = instant ? 0 : HOLD;
        s.opacity += T.MathUtils.clamp(s.goal - s.opacity, -step, step);
      } else if (s.hold > 0) s.hold -= dt;
      else s.opacity = Math.min(1, s.opacity + step);
      if (s.opacity >= 1 && s.goal === 1) this.states.delete(key);
      else list.push(s);
    }
    if (list.length > out.length) {
      // More than the shader holds: keep the clearest ghosts, which are the ones in the way.
      list.sort((p, q) => p.opacity - q.opacity);
      list.length = out.length;
    }
    for (let i = 0; i < list.length; i++) out[i]!.set(list[i]!.x, list[i]!.z, list[i]!.opacity, 0);
    return list.length;
  }
}
