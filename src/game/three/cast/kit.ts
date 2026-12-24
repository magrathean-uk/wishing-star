// Shared building kit for the cast: a vertex-colour mesh builder (so a whole joint is ONE draw call), the shared
// materials, seeded randomness and the animation blender. Build-time code may allocate; pose-time code may not.
import * as THREE from 'three';

export type V3 = readonly [number, number, number];

// ---------------------------------------------------------------- seeded randomness
export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- colours
const tc = new THREE.Color();
const tc2 = new THREE.Color();
/** Mix two sRGB hex colours (t = 0 gives a). */
export function mix(a: number, b: number, t: number): number {
  tc.setHex(a, THREE.SRGBColorSpace);
  tc2.setHex(b, THREE.SRGBColorSpace);
  tc.lerp(tc2, t);
  return tc.getHex(THREE.SRGBColorSpace);
}
/** Scale an sRGB hex colour's brightness. */
export function shade(a: number, k: number): number {
  tc.setHex(a, THREE.SRGBColorSpace);
  tc.multiplyScalar(k);
  tc.r = Math.min(1, tc.r);
  tc.g = Math.min(1, tc.g);
  tc.b = Math.min(1, tc.b);
  return tc.getHex(THREE.SRGBColorSpace);
}

// ---------------------------------------------------------------- shared materials (reference counted)
export interface Mats {
  /** cloth, fur, skin, leather: soft and matte */
  matte: THREE.MeshStandardMaterial;
  /** brass, steel, blades: a little specular that works without an environment map */
  metal: THREE.MeshPhongMaterial;
  /** unlit glints: ember eyes, lantern glass, star glow */
  glow: THREE.MeshBasicMaterial;
  glass: THREE.MeshPhongMaterial;
}
let mats: Mats | null = null;
let live = 0;
const freers: (() => void)[] = [];
/** Register a function that frees a cache when the last actor goes. */
export function onLastRelease(fn: () => void): void {
  freers.push(fn);
}
export function acquireShared(): Mats {
  live++;
  if (!mats) {
    mats = {
      matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }),
      metal: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 48, specular: 0x4a4030 }),
      glass: new THREE.MeshPhongMaterial({
        vertexColors: true,
        specular: 0xe3f6ff,
        shininess: 72,
        transparent: true,
        opacity: 0.139,
        depthWrite: false,
      }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    };
    mats.matte.name = 'cast.matte';
    mats.metal.name = 'cast.metal';
    mats.glow.name = 'cast.glow';
    mats.glass.name = 'cast.glass';
    // The astronaut's face must stay readable head-on. At grazing angles
    // the clear dome reflects the sky, following the actual view direction.
    mats.glass.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 eye=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
        float rim=1.-clamp(dot(eye,normal),0.,1.);
        float edge=smoothstep(.36,.97,rim);
        outgoingLight=mix(outgoingLight,vec3(.29,.61,.81),edge);
        outgoingLight=mix(outgoingLight,vec3(.079,.186,.25),smoothstep(.65,.93,rim));
        diffuseColor.a=mix(diffuseColor.a,.955,edge);
        #include <opaque_fragment>
      `,
      );
    };
  }
  return mats;
}
export function releaseShared(): void {
  live = Math.max(0, live - 1);
  if (live > 0) return;
  if (mats) {
    mats.matte.dispose();
    mats.metal.dispose();
    mats.glow.dispose();
    mats.glass.dispose();
    mats = null;
  }
  for (const f of freers) f();
  for (const g of unitCache.values()) g.dispose();
  unitCache.clear();
}
export function liveActors(): number {
  return live;
}

// ---------------------------------------------------------------- unit geometry cache (build time only)
const unitCache = new Map<string, THREE.BufferGeometry>();
function unitSphere(w: number, h: number): THREE.BufferGeometry {
  const k = `s${w}x${h}`;
  let g = unitCache.get(k);
  if (!g) {
    g = new THREE.SphereGeometry(1, w, h);
    unitCache.set(k, g);
  }
  return g;
}

// ---------------------------------------------------------------- the builder
export interface PartOpts {
  /** rotation (euler XYZ, radians) */
  rot?: V3;
  /** under-side darkening 0..1 (default 0.2): a baked soft occlusion that makes forms read */
  ao?: number;
  /** colour mottling 0..1 (default 0.06): gently worn, hand-painted surfaces */
  mot?: number;
  /** segments for round parts */
  seg?: number;
  /** non-uniform scale applied before rotation (belts, flattened discs) */
  scl?: V3;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _n = new THREE.Matrix3();
const _v = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function noise3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export class MeshBuilder {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private scl: V3 | undefined;

  get tris(): number {
    return this.idx.length / 3;
  }

  private emit(
    g: THREE.BufferGeometry,
    m: THREE.Matrix4,
    color: number,
    o: PartOpts | undefined,
    flat?: boolean,
  ): void {
    const pa = g.getAttribute('position');
    const na = g.getAttribute('normal');
    const ia = g.getIndex();
    _n.getNormalMatrix(m);
    _c.setHex(color, THREE.SRGBColorSpace);
    const ao = o?.ao ?? 0.2;
    const mot = o?.mot ?? 0.06;
    const base = this.pos.length / 3;
    for (let i = 0; i < pa.count; i++) {
      _p.fromBufferAttribute(pa, i).applyMatrix4(m);
      _v.fromBufferAttribute(na, i).applyMatrix3(_n).normalize();
      this.pos.push(_p.x, _p.y, _p.z);
      this.nor.push(_v.x, _v.y, _v.z);
      let k = 1 - ao * (0.5 - 0.5 * _v.y);
      if (mot > 0) k *= 1 + (noise3(_p.x * 9, _p.y * 9, _p.z * 9) - 0.5) * mot * 2;
      if (flat) k *= 1;
      this.col.push(_c.r * k, _c.g * k, _c.b * k);
    }
    if (ia) for (let i = 0; i < ia.count; i++) this.idx.push(base + ia.getX(i));
    else for (let i = 0; i < pa.count; i++) this.idx.push(base + i);
  }

  private compose(pos: V3, rot: V3 | undefined, sx: number, sy: number, sz: number): THREE.Matrix4 {
    _e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0, 'YXZ');
    if (this.scl) {
      sx *= this.scl[0];
      sy *= this.scl[1];
      sz *= this.scl[2];
    }
    _q.setFromEuler(_e);
    _p.set(pos[0], pos[1], pos[2]);
    _s.set(sx, sy, sz);
    return _m.compose(_p, _q, _s);
  }

  /** Ellipsoid centred at (cx,cy,cz) with radii. */
  ell(c: V3, r: V3, color: number, o?: PartOpts): this {
    this.scl = o?.scl;
    const sg = o?.seg ?? 9;
    this.emit(unitSphere(sg, Math.max(4, Math.round(sg * 0.7))), this.compose(c, o?.rot, r[0], r[1], r[2]), color, o);
    return this;
  }

  /** Rounded box. size = full extents, r = corner radius. */
  box(c: V3, size: V3, r: number, color: number, o?: PartOpts): this {
    this.scl = o?.scl;
    const g = new THREE.BoxGeometry(size[0], size[1], size[2], 2, 2, 2);
    const pa = g.getAttribute('position');
    const na = g.getAttribute('normal');
    const hx = size[0] / 2;
    const hy = size[1] / 2;
    const hz = size[2] / 2;
    const rr = Math.min(r, hx, hy, hz);
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i);
      const y = pa.getY(i);
      const z = pa.getZ(i);
      const ix = Math.max(-(hx - rr), Math.min(hx - rr, x));
      const iy = Math.max(-(hy - rr), Math.min(hy - rr, y));
      const iz = Math.max(-(hz - rr), Math.min(hz - rr, z));
      const dx = x - ix;
      const dy = y - iy;
      const dz = z - iz;
      const l = Math.hypot(dx, dy, dz);
      if (l > 1e-6) {
        pa.setXYZ(i, ix + (dx / l) * rr, iy + (dy / l) * rr, iz + (dz / l) * rr);
        na.setXYZ(i, dx / l, dy / l, dz / l);
      }
    }
    this.emit(g, this.compose(c, o?.rot, 1, 1, 1), color, o);
    g.dispose();
    return this;
  }

  /** Tapered cylinder along Y, centred; rt = top radius, rb = bottom radius. */
  cyl(c: V3, rt: number, rb: number, h: number, color: number, o?: PartOpts): this {
    this.scl = o?.scl;
    const g = new THREE.CylinderGeometry(rt, rb, h, o?.seg ?? 10, 1, false);
    this.emit(g, this.compose(c, o?.rot, 1, 1, 1), color, o);
    g.dispose();
    return this;
  }

  /** Cone along Y, base at y-h/2. */
  cone(c: V3, r: number, h: number, color: number, o?: PartOpts): this {
    return this.cyl(c, 0.001, r, h, color, o);
  }

  /** Torus ring in the XY plane (rotate with o.rot). */
  ring(c: V3, r: number, tube: number, color: number, o?: PartOpts): this {
    this.scl = o?.scl;
    const g = new THREE.TorusGeometry(r, tube, 6, o?.seg ?? 14);
    this.emit(g, this.compose(c, o?.rot, 1, 1, 1), color, o);
    g.dispose();
    return this;
  }

  /** Lathe: profile = [radius, y] pairs, bottom to top. */
  lathe(c: V3, profile: [number, number][], color: number, o?: PartOpts): this {
    this.scl = o?.scl;
    const pts: THREE.Vector2[] = profile.map((p) => new THREE.Vector2(p[0], p[1]));
    const g = new THREE.LatheGeometry(pts, o?.seg ?? 14);
    this.emit(g, this.compose(c, o?.rot, 1, 1, 1), color, { ...o, ao: o?.ao ?? 0.12 });
    g.dispose();
    return this;
  }

  /** A limb: tapered capsule from a to b. */
  limb(a: V3, b: V3, ra: number, rb: number, color: number, o?: PartOpts & { caps?: boolean }): this {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _v.length();
    if (len < 1e-6) return this;
    const dir = _v.clone().divideScalar(len);
    const g = new THREE.CylinderGeometry(rb, ra, len, o?.seg ?? 8, 1, true);
    _q.setFromUnitVectors(UP, dir);
    _p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    _s.set(1, 1, 1);
    this.emit(g, _m.compose(_p, _q, _s), color, o);
    g.dispose();
    if (o?.caps !== false) {
      this.ell(a, [ra, ra, ra], color, { ...o, seg: Math.max(6, (o?.seg ?? 9) - 1), rot: undefined });
      this.ell(b, [rb, rb, rb], color, { ...o, seg: Math.max(6, (o?.seg ?? 9) - 1), rot: undefined });
    }
    return this;
  }

  /** A soft chain of overlapping limbs along points with radii (braids, tails, ropes, locks). */
  tube(pts: V3[], radii: number[], color: number, o?: PartOpts): this {
    for (let i = 0; i < pts.length - 1; i++) {
      this.limb(pts[i]!, pts[i + 1]!, radii[i]!, radii[i + 1]!, color, { ...o, caps: i === 0 || i === pts.length - 2 });
    }
    return this;
  }

  /** Tapered ribbon of hair along a smooth parting. Rotate the cross-section
   * with the tangent so neighbouring loops meet without a visible seam. */
  sweep(points: V3[], radii: number[], color: number, detail = 8): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const steps = (points.length - 1) * 3;
    const base = this.pos.length / 3;
    const normal = new THREE.Vector3(0, 0, 1);
    const side = new THREE.Vector3();
    const tint = new THREE.Color(color);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const centre = curve.getPoint(f);
      const tangent = curve.getTangent(f);
      if (Math.abs(tangent.dot(normal)) > 0.99) normal.set(1, 0, 0);
      side.crossVectors(tangent, normal).normalize();
      normal.crossVectors(side, tangent).normalize();
      const pos = f * (radii.length - 1),
        k = Math.min(Math.floor(pos), radii.length - 2);
      const r = THREE.MathUtils.lerp(radii[k]!, radii[k + 1]!, pos - k);
      for (let j = 0; j < detail; j++) {
        const a = (TAU * j) / detail;
        const d = normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
        this.pos.push(centre.x + r * d.x, centre.y + r * d.y, centre.z + r * d.z);
        this.nor.push(d.x, d.y, d.z);
        const light = (0.948 + 0.078 * d.y + 0.069 * Math.cos(a * 4)) * (1 - 0.21 * f);
        this.col.push(tint.r * light, tint.g * light, tint.b * light);
        if (i < steps) {
          const here = base + i * detail;
          const x = here + j,
            y = here + ((j + 1) % detail);
          this.idx.push(x, y, x + detail, y, y + detail, x + detail);
        }
      }
    }
    for (let j = 1; j < detail - 1; j++) {
      const end = base + detail * steps;
      this.idx.push(base, base + j + 1, base + j, end, end + j, end + j + 1);
    }
    return this;
  }

  /** A leaf-shaped clump (hair, fur, feathers): an ellipsoid stretched along a -> b, w wide, d deep. */
  blade(a: V3, b: V3, w: number, d: number, color: number, o?: PartOpts): this {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _v.length();
    if (len < 1e-6) return this;
    _v.divideScalar(len);
    _q.setFromUnitVectors(UP, _v);
    _p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    _s.set(w, len * 0.56, d);
    const sg = o?.seg ?? 5;
    this.emit(unitSphere(sg, Math.max(4, Math.round(sg * 0.7))), _m.compose(_p, _q, _s), color, o);
    return this;
  }

  /** A hair/fur lock: two overlapping blades from root to tip that bend by `bend` at the middle. */
  lock(root: V3, tip: V3, width: number, bend: V3, color: number, o?: PartOpts): this {
    const mid: V3 = [
      (root[0] + tip[0]) / 2 + bend[0],
      (root[1] + tip[1]) / 2 + bend[1],
      (root[2] + tip[2]) / 2 + bend[2],
    ];
    this.blade(root, mid, width, width * 0.8, color, { ...o, seg: o?.seg ?? 5 });
    this.blade(mid, tip, width * 0.8, width * 0.6, color, { ...o, seg: o?.seg ?? 5 });
    return this;
  }

  /** Small extruded five-point star (tiny emblems). Faces +Z by default; rot rotates it. */
  star(c: V3, outer: number, depth: number, color: number, o?: PartOpts & { points?: number }): this {
    this.scl = o?.scl;
    const n = o?.points ?? 5;
    const inner = outer * 0.45;
    const sh = new THREE.Shape();
    for (let i = 0; i < n * 2; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / n;
      const r = i % 2 === 0 ? outer : inner;
      if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.25,
      bevelSize: outer * 0.05,
      bevelSegments: 1,
    });
    g.translate(0, 0, -depth / 2);
    this.emit(g, this.compose(c, o?.rot, 1, 1, 1), color, { ao: 0.05, mot: 0.02, ...o });
    g.dispose();
    return this;
  }

  /** Remember where the next primitive starts, for mirrorX(). */
  mark(): [number, number] {
    return [this.pos.length / 3, this.idx.length];
  }

  /** Copy everything added since `from` across the X = 0 plane (left/right pairs in one mesh). */
  mirrorX(from: [number, number]): this {
    const [v0, i0] = from;
    const base = this.pos.length / 3;
    for (let i = v0; i < base; i++) {
      this.pos.push(-this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!);
      this.nor.push(-this.nor[i * 3]!, this.nor[i * 3 + 1]!, this.nor[i * 3 + 2]!);
      this.col.push(this.col[i * 3]!, this.col[i * 3 + 1]!, this.col[i * 3 + 2]!);
    }
    const end = this.idx.length;
    for (let i = i0; i < end; i += 3) {
      this.idx.push(this.idx[i]! - v0 + base, this.idx[i + 2]! - v0 + base, this.idx[i + 1]! - v0 + base);
    }
    return this;
  }

  build(name?: string): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const big = this.pos.length / 3 > 65000;
    g.setIndex(big ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    if (name) g.name = name;
    return g;
  }
}

// ---------------------------------------------------------------- the animation blender
/** Channel values are offsets from the rest pose. Clip changes cross-fade over BLEND seconds.
 * With less motion there is no cross-fade: a figure may be drawn only once, or with its clock standing still, and
 * would never get past the first moment of it. */
const BLEND = 0.16;
export class Blender {
  readonly n: number;
  cur: Float32Array;
  prev: Float32Array;
  tgt: Float32Array;
  clip = '';
  bt = 1;
  last = Number.NaN;
  dt = 1 / 60;
  constructor(n: number) {
    this.n = n;
    this.cur = new Float32Array(n);
    this.prev = new Float32Array(n);
    this.tgt = new Float32Array(n);
  }
  begin(clip: string, time: number, reduced = false): void {
    let dt = time - this.last;
    if (!(dt >= 0) || dt > 0.25) dt = 1 / 60;
    this.last = Number.isFinite(time) ? time : 0;
    this.dt = dt;
    if (clip !== this.clip) {
      this.prev.set(this.cur);
      this.clip = clip;
      this.bt = this.last === 0 && dt === 1 / 60 && this.cur[0] === 0 ? 1 : 0;
    } else if (this.bt < 1) this.bt = Math.min(1, this.bt + dt / BLEND);
    if (reduced) this.bt = 1;
    this.tgt.fill(0);
  }
  finish(): void {
    const t = this.bt;
    const k = t * t * (3 - 2 * t);
    const { cur, prev, tgt } = this;
    for (let i = 0; i < this.n; i++) {
      const v = prev[i]! + (tgt[i]! - prev[i]!) * k;
      cur[i] = Number.isFinite(v) ? v : 0;
    }
  }
}

// ---------------------------------------------------------------- small scalar helpers (no allocation)
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const sat = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (t: number): number => {
  const u = sat(t);
  return u * u * (3 - 2 * u);
};
/** ease out with a little overshoot, 0..1 */
export const back = (t: number): number => {
  const u = sat(t) - 1;
  return 1 + 2.2 * u * u * u + 1.2 * u * u;
};
/** 0..1..0 pulse over [a,b] */
export const pulse = (t: number, a: number, b: number): number => {
  if (t <= a || t >= b) return 0;
  return Math.sin(((t - a) / (b - a)) * Math.PI);
};
export const TAU = Math.PI * 2;
/** Periodic blink: 0 open .. 1 closed. */
export function blinkAt(time: number, seed: number): number {
  const p = (time * 0.31 + seed) % 1;
  if (p < 0.035) return Math.sin((p / 0.035) * Math.PI);
  const q = (time * 0.17 + seed * 3.1) % 1;
  if (q > 0.97) return Math.sin(((q - 0.97) / 0.03) * Math.PI);
  return 0;
}
export function mkMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  name: string,
  parent: THREE.Object3D,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = false;
  m.receiveShadow = false;
  m.matrixAutoUpdate = true;
  parent.add(m);
  return m;
}
export function joint(parent: THREE.Object3D, name: string, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
