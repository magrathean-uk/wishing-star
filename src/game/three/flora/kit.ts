// Shared tooling for the flora builders: vertex-colour part buffers, baked shading, and organic primitives
// (lumpy blobs, tapered tubes, leaf cards, fronds). Everything here runs once per plant build, never per frame.
import * as THREE from 'three';

export type RGB = readonly [number, number, number];
export type Vec = [number, number, number];
/** Final baked colour for a vertex: world position, unit normal. */
export type Paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => RGB;

// ---------------------------------------------------------------- colour and maths
const scratch = new THREE.Color();
/** sRGB hex to the linear triple vertex colours expect. */
export function hex(h: number): RGB {
  scratch.setHex(h);
  return [scratch.r, scratch.g, scratch.b];
}
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : Math.min(x, b));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export function mix(a: RGB, b: RGB, t: number): RGB {
  const u = clamp(t);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}
export const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scl = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: Vec): number => Math.hypot(a[0], a[1], a[2]);
export function norm(a: Vec): Vec {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
export const lerpV = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** Smooth cheap noise in about -1..1. */
export function fbm(x: number, y: number, z: number): number {
  return (
    0.5 * Math.sin(x * 1.7 + Math.sin(y * 2.1 + z * 1.3) * 1.6) +
    0.3 * Math.sin(y * 3.3 + z * 2.7 + x * 0.9) +
    0.2 * Math.sin(z * 5.1 + x * 4.3 + y * 1.1)
  );
}
/** Any vector perpendicular to a unit vector. */
export function perp(d: Vec): Vec {
  const a: Vec = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return norm(cross(d, a));
}

export type Rng = () => number;
/** Deterministic generator (xmur3 seed into mulberry32). */
export function rngFor(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  let a = (h ^ (h >>> 16)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- baked light (from the upper left)
const LIGHT: Vec = norm([-0.52, 0.78, 0.36]);
export const SNOW: RGB = hex(0xeaf0f6);
const WARM: RGB = [1.07, 1.0, 0.86];
const COOL: RGB = [0.84, 0.93, 1.1];
/** Bake directional light, cool shade and ambient occlusion into a base colour. */
export function bake(base: RGB, nx: number, ny: number, nz: number, ao = 1): RGB {
  const d = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
  const k = ao * (0.56 + 0.5 * d + 0.1 * ny);
  const t = clamp(d * 1.2);
  return [
    base[0] * k * (COOL[0] + (WARM[0] - COOL[0]) * t),
    base[1] * k * (COOL[1] + (WARM[1] - COOL[1]) * t),
    base[2] * k * (COOL[2] + (WARM[2] - COOL[2]) * t),
  ];
}
/** Blend towards snow on upward-facing surfaces (noisy edge so it reads as drifts, not a paint line). */
export function snowed(base: RGB, x: number, y: number, z: number, ny: number, amount: number): RGB {
  if (amount <= 0) return base;
  const e = ny + fbm(x * 5, y * 5, z * 5) * 0.18 - (1 - amount) * 0.55;
  return mix(base, SNOW, smooth(0.42, 0.8, e));
}

// ---------------------------------------------------------------- part buffers
export class Part {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  texture = -1;
  compact = false;
  readonly uv: number[] = [];
  get tris(): number {
    return this.idx.length / 3;
  }
  get verts(): number {
    return this.pos.length / 3;
  }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGB): number {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(c[0], c[1], c[2]);
    return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d);
  }
  /** Uniform scale about the origin (keeps normals valid). */
  scaleAll(sx: number, sy: number, sz: number): void {
    for (let i = 0; i < this.pos.length; i += 3) {
      this.pos[i] *= sx;
      this.pos[i + 1] *= sy;
      this.pos[i + 2] *= sz;
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv.length) {
      const tex = new Float32Array(this.verts * 2);
      for (let j = 0; j < this.uv.length; j++) tex[j] = this.uv[j] ?? 0;
      g.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
    }
    const big = this.pos.length / 3 > 65535;
    g.setIndex(new THREE.BufferAttribute(big ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// One shared instance of each material (no maps, no transparency), so the lead can pool by material.
export const MAT = {
  solid: new THREE.MeshStandardMaterial({
    name: 'flora-solid',
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
  }),
  gloss: new THREE.MeshStandardMaterial({ name: 'flora-gloss', vertexColors: true, roughness: 0.36, metalness: 0.14 }),
  lit: new THREE.MeshStandardMaterial({
    name: 'flora-lit',
    vertexColors: true,
    roughness: 0.4,
    metalness: 0.1,
    emissive: new THREE.Color(0x6a4412),
    emissiveIntensity: 0.6,
  }),
  glow: new THREE.MeshBasicMaterial({ name: 'flora-glow', vertexColors: true }),
};

/** All parts of one plant. */
export class Kit {
  constrained = false;
  solid = new Part();
  gloss = new Part();
  lit = new Part();
  glow = new Part();
  rng: Rng;
  winter: boolean;
  /** Highest point the design would reach with leaves on (so winter and summer scale identically). */
  env = 0;
  constructor(seed: string, winter: boolean) {
    this.rng = rngFor(seed);
    this.winter = winter;
  }
  get tris(): number {
    return this.solid.tris + this.gloss.tris + this.lit.tris + this.glow.tris;
  }
  /** Rescale the whole plant so its top sits at `top` (horizontal scaled by `horiz` x that ratio). */
  fitHeight(top: number, horiz = 1): void {
    let maxY = 0.0001;
    for (const p of [this.solid, this.gloss, this.lit, this.glow]) {
      for (let i = 1; i < p.pos.length; i += 3) if (p.pos[i] > maxY) maxY = p.pos[i];
    }
    const s = top / maxY;
    const h = lerp(1, s, horiz);
    for (const p of [this.solid, this.gloss, this.lit, this.glow]) p.scaleAll(h, s, h);
  }
  /** Rescale so the envelope top (or the measured top if none) lands on `top`. */
  fitTo(top: number, env: number, horiz = 1): void {
    const s = top / Math.max(0.0001, env);
    const h = lerp(1, s, horiz);
    for (const p of [this.solid, this.gloss, this.lit, this.glow]) p.scaleAll(h, s, h);
  }
  group(name: string): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    const add2 = (p: Part, m: THREE.Material, n: string): void => {
      if (p.tris === 0) return;
      const mesh = new THREE.Mesh(p.build(), m);
      mesh.name = `${name}:${n}`;
      g.add(mesh);
    };
    add2(this.solid, MAT.solid, 'solid');
    add2(this.gloss, MAT.gloss, 'gloss');
    add2(this.lit, MAT.lit, 'lit');
    add2(this.glow, MAT.glow, 'glow');
    g.userData = { flora: name, tris: this.tris };
    return g;
  }
}

// ---------------------------------------------------------------- primitives
// A painted point is shared by all the triangles that meet there.
// Index the template once, before sampling colour, displacement and wind.
type Sphere = { points: Float32Array; corners: Uint16Array };
const iceCache = new Map<number, Sphere>();
function icoTemplate(detail: number): Sphere {
  let t = iceCache.get(detail);
  if (!t) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const raw = g.getAttribute('position').array;
    const points: number[] = [];
    const lookup = new Map<string, number>();
    const corners = new Uint16Array(raw.length / 3);
    for (let i = 0; i < raw.length; i += 3) {
      const x = raw[i]!,
        y = raw[i + 1]!,
        z = raw[i + 2]!;
      const key = x + '/' + y + '/' + z;
      let index = lookup.get(key);
      if (index === undefined) {
        index = points.length / 3;
        points.push(x, y, z);
        lookup.set(key, index);
      }
      corners[i / 3] = index;
    }
    g.dispose();
    t = { points: new Float32Array(points), corners };
    iceCache.set(detail, t);
  }
  return t;
}

export interface BlobOpts {
  /** The dense bed of leaves under the outer, wind-blown sprays. */
  canopy?: boolean;
  detail?: number;
  bump?: number;
  freq?: number;
  seed?: number;
  /** Squash the lower half (0..1) for a settled, heavy underside. */
  sag?: number;
  /** Drop faces whose normal points below this y (0 keeps all of a hemisphere top). */
  cutY?: number;
}
/** A lumpy ellipsoid with per-vertex paint. */
export function blob(
  p: Part,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  paint: Paint,
  o: BlobOpts = {},
): void {
  // The volume behind each spray only fills the gaps between leaves.
  // Keep every branch and spray in place on tablets, with a lighter core.
  const { points: tpl, corners } = icoTemplate(p.compact && o.canopy ? 0 : (o.detail ?? 1));
  const bump = o.bump ?? 0.16;
  const freq = o.freq ?? 2.2;
  const seed = o.seed ?? 0;
  const base = p.verts;
  const n = tpl.length / 3;
  for (let i = 0; i < n; i++) {
    const dx = tpl[i * 3];
    const dy = tpl[i * 3 + 1];
    const dz = tpl[i * 3 + 2];
    const f = 1 + bump * fbm(dx * freq + seed, dy * freq + seed * 0.7, dz * freq - seed);
    const sag = dy < 0 ? 1 - (o.sag ?? 0) * -dy * 0.5 : 1;
    const x = cx + dx * rx * f;
    const y = cy + dy * ry * f * sag;
    const z = cz + dz * rz * f;
    let nx = dx / rx;
    let ny = dy / ry;
    let nz = dz / rz;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const i0 = p.v(x, y, z, nx, ny, nz, paint(x, y, z, nx, ny, nz));
    if (o.canopy) p.uv[2 * i0] = -3;
  }
  for (let f = 0; f < corners.length; f += 3) {
    const a = corners[f],
      b = corners[f + 1],
      c = corners[f + 2];
    if (o.cutY !== undefined) {
      const ay = (tpl[a * 3 + 1] + tpl[b * 3 + 1] + tpl[c * 3 + 1]) / 3;
      if (ay < o.cutY) continue;
    }
    p.tri(base + a, base + b, base + c);
  }
}

export interface TubeOpts {
  sides?: number;
  /** Bark ridges: radial modulation amount. */
  ridge?: number;
  seed?: number;
  /** Close the far end to a point. */
  tip?: boolean;
  /** Close the first ring (for fat stumps seen from above). */
  cap?: boolean;
}
/** A tapered tube along a polyline. radii has one entry per point. */
export function tube(p: Part, pts: Vec[], radii: number[], paint: Paint, o: TubeOpts = {}): void {
  const sides = p.compact ? Math.max(3, Math.floor((o.sides ?? 7) * 0.77)) : (o.sides ?? 7);
  const ridge = o.ridge ?? 0;
  const seed = o.seed ?? 0;
  const rings: number[] = [];
  let prevN: Vec = perp(norm(sub(pts[1], pts[0])));
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const t = norm(sub(b, a));
    // parallel transport: keep the previous side vector, remove the tangent part
    let nrm = sub(prevN, scl(t, dot(prevN, t)));
    if (len(nrm) < 1e-4) nrm = perp(t);
    nrm = norm(nrm);
    prevN = nrm;
    const bn = cross(t, nrm);
    const first = p.verts;
    for (let s = 0; s <= sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rr =
        radii[i] * (1 + ridge * (fbm(ang * 2.1 + seed, i * 0.9, seed * 0.3) * 0.7 + (s % 2 === 0 ? 0.25 : -0.1)));
      const dx = nrm[0] * ca + bn[0] * sa;
      const dy = nrm[1] * ca + bn[1] * sa;
      const dz = nrm[2] * ca + bn[2] * sa;
      const x = pts[i][0] + dx * rr;
      const y = pts[i][1] + dy * rr;
      const z = pts[i][2] + dz * rr;
      p.v(x, y, z, dx, dy, dz, paint(x, y, z, dx, dy, dz));
    }
    rings.push(first);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a = rings[i] + s;
      const b = rings[i + 1] + s;
      p.tri(a, a + 1, b + 1);
      p.tri(a, b + 1, b);
    }
  }
  if (o.tip) {
    const end = pts[pts.length - 1];
    const dir = norm(sub(end, pts[pts.length - 2]));
    const c = p.v(
      end[0],
      end[1],
      end[2],
      dir[0],
      dir[1],
      dir[2],
      paint(end[0], end[1], end[2], dir[0], dir[1], dir[2]),
    );
    const last = rings[rings.length - 1];
    for (let s = 0; s < sides; s++) p.tri(last + s, last + s + 1, c);
  }
  if (o.cap) {
    const start = pts[0];
    const dir = norm(sub(start, pts[1]));
    const c = p.v(
      start[0],
      start[1],
      start[2],
      dir[0],
      dir[1],
      dir[2],
      paint(start[0], start[1], start[2], dir[0], dir[1], dir[2]),
    );
    const f = rings[0];
    for (let s = 0; s < sides; s++) p.tri(f + s + 1, f + s, c);
  }
}

/** A catmull-ish smooth path through control points (build-time only). */
export function curve(ctrl: Vec[], steps: number): Vec[] {
  const out: Vec[] = [];
  const n = ctrl.length;
  for (let s = 0; s <= steps; s++) {
    const f = (s / steps) * (n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    const t = f - i;
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(n - 1, i + 2)];
    const q: Vec = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      q[k] =
        0.5 *
        (2 * p1[k] +
          (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t);
    }
    out.push(q);
  }
  return out;
}

export interface LeafOpts {
  /** Soft shading normal hint (outward from the crown); leaves take most of their light from this. */
  hint?: Vec;
  /** Tip droop in world units. */
  droop?: number;
  /** Fold depth along the midrib. */
  fold?: number;
}
/**
 * A leaf card with its base at o, long axis u and width axis s. The material draws both sides.
 * cBase/cTip are final albedo colours; they get the baked light from the soft normal.
 */
export function leaf(
  p: Part,
  o: Vec,
  u: Vec,
  s: Vec,
  length: number,
  width: number,
  cBase: RGB,
  cTip: RGB,
  opt: LeafOpts = {},
  ao = 1,
  snow = 0,
): void {
  const droop = opt.droop ?? 0;
  const mid: Vec = [o[0] + u[0] * length * 0.46, o[1] + u[1] * length * 0.46, o[2] + u[2] * length * 0.46];
  const fold = opt.fold ?? 0;
  const L: Vec = [mid[0] + s[0] * width * 0.5, mid[1] + s[1] * width * 0.5 - fold * width, mid[2] + s[2] * width * 0.5];
  const R: Vec = [mid[0] - s[0] * width * 0.5, mid[1] - s[1] * width * 0.5 - fold * width, mid[2] - s[2] * width * 0.5];
  const T: Vec = [o[0] + u[0] * length, o[1] + u[1] * length - droop, o[2] + u[2] * length];
  let n = opt.hint;
  if (!n) {
    n = norm(cross(sub(L, o), sub(T, o)));
    if (n[1] < 0) n = scl(n, -1);
  }
  // blend the card's own facing in a little so each leaf still catches its own light
  const fn = norm(cross(sub(L, o), sub(T, o)));
  const sg = dot(fn, n) < 0 ? -1 : 1;
  const nn = norm([n[0] * 0.7 + fn[0] * sg * 0.3, n[1] * 0.7 + fn[1] * sg * 0.3, n[2] * 0.7 + fn[2] * sg * 0.3]);
  const cb = bake(snow > 0 ? snowed(cBase, o[0], o[1], o[2], nn[1], snow) : cBase, nn[0], nn[1], nn[2], ao);
  const ct = bake(
    snow > 0 ? snowed(cTip, T[0], T[1], T[2], nn[1], snow) : cTip,
    nn[0],
    nn[1],
    nn[2],
    Math.min(1.1, ao * 1.08),
  );
  if (p.texture >= 0 && length >= 0.17 && width >= 0.09 && o[1] > 0.12) {
    // A cluster sits on its parent bough, curving along the midrib and
    // bending down at the end. It keeps its own lighting at every angle.
    const pine = p.texture === 1;
    const span = Math.max(length * 0.61, width * 0.93);
    const du = pine ? 0.512 : 0.008;
    const start = p.verts;
    const sections = p.compact ? 1 : 2;
    for (let j = 0; j <= sections; j++) {
      const f = j / sections;
      const extent = length * (f * (pine ? 1.31 : 1.44) - 0.14);
      const paint = mix(cb, ct, f);
      for (let side = 0; side <= 1; side++) {
        const shift = (side ? 1 : -1) * span * (p.compact ? 0.98 : j === 1 ? 1 : 0.94);
        const uv = p.v(
          o[0] + u[0] * extent + s[0] * shift,
          o[1] +
            u[1] * extent +
            s[1] * shift -
            droop * f * f +
            (p.compact ? length * 0.056 : j === 1 ? length * 0.13 : 0),
          o[2] + u[2] * extent + s[2] * shift,
          nn[0],
          nn[1],
          nn[2],
          paint,
        );
        p.uv[uv * 2] = du + side * 0.476;
        p.uv[uv * 2 + 1] = 0.467 - 0.457 * f;
      }
    }
    for (let j = 0; j < sections; j++) {
      const i = start + 2 * j;
      if (sg > 0) p.quad(i, i + 1, i + 3, i + 2);
      else p.quad(i, i + 2, i + 3, i + 1);
    }
    return;
  }
  const a = p.v(o[0], o[1], o[2], nn[0], nn[1], nn[2], cb);
  const b = p.v(L[0], L[1], L[2], nn[0], nn[1], nn[2], mix(cb, ct, 0.55));
  const c = p.v(T[0], T[1], T[2], nn[0], nn[1], nn[2], ct);
  const d = p.v(R[0], R[1], R[2], nn[0], nn[1], nn[2], mix(cb, ct, 0.55));
  if (sg > 0) p.quad(a, b, c, d);
  else p.quad(a, d, c, b);
}

/** Small faceted gem / bead: low-detail icosphere with painted highlight. */
export function bead(p: Part, c: Vec, r: number, base: RGB, detail = 0, shine = 0.5): void {
  blob(
    p,
    c[0],
    c[1],
    c[2],
    r,
    r,
    r,
    (_x, _y, _z, nx, ny, nz) => {
      const d = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const hi = d ** 9 * shine;
      const b = bake(base, nx, ny, nz, 0.92);
      return [b[0] + hi, b[1] + hi * 0.92, b[2] + hi * 0.75];
    },
    { detail, bump: 0 },
  );
}

/** A flat-shaded triangle; winding is fixed so the face looks along `outward`. */
export function facet(p: Part, a: Vec, b: Vec, c: Vec, outward: Vec, col: RGB): void {
  let n = norm(cross(sub(b, a), sub(c, a)));
  let bb = b;
  let cc = c;
  if (dot(n, outward) < 0) {
    n = scl(n, -1);
    bb = c;
    cc = b;
  }
  const i = p.v(a[0], a[1], a[2], n[0], n[1], n[2], col);
  const j = p.v(bb[0], bb[1], bb[2], n[0], n[1], n[2], col);
  const l = p.v(cc[0], cc[1], cc[2], n[0], n[1], n[2], col);
  p.tri(i, j, l);
}

/** A double-sided curved ribbon (grass blade, reed, banana leaf): width profile along the path. */
export function ribbon(
  p: Part,
  pts: Vec[],
  widths: number[],
  side: Vec,
  cBase: RGB,
  cTip: RGB,
  hint: Vec,
  ao = 1,
  snow = 0,
  mid?: RGB,
): void {
  const n = pts.length;
  const ids: number[] = [];
  // Both faces use the same sheet. Reversed copies used to overlap and
  // shade differently during the camera turn, especially on grass blades.
  const flip = dot(cross(sub(pts[1], pts[0]), side), hint) > 0;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const q = pts[i];
    const tan = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let s = sub(side, scl(tan, dot(side, tan)));
    s = norm(s);
    const w = widths[i];
    let c0 = mix(cBase, cTip, t);
    if (snow > 0) c0 = snowed(c0, q[0], q[1], q[2], hint[1], snow);
    const cc = bake(c0, hint[0], hint[1], hint[2], ao);
    const edge = mid ? bake(mix(c0, mid, 0.0), hint[0], hint[1], hint[2], ao * 0.96) : cc;
    const rib = mid ? bake(mix(mid, c0, 0.35), hint[0], hint[1], hint[2], ao) : cc;
    ids.push(
      p.v(q[0] + s[0] * w, q[1] + s[1] * w, q[2] + s[2] * w, hint[0], hint[1], hint[2], edge),
      p.v(q[0], q[1], q[2], hint[0], hint[1], hint[2], rib),
      p.v(q[0] - s[0] * w, q[1] - s[1] * w, q[2] - s[2] * w, hint[0], hint[1], hint[2], edge),
    );
  }
  for (let i = 0; i < n - 1; i++) {
    const a = ids[i * 3];
    const b = ids[i * 3 + 1];
    const c = ids[i * 3 + 2];
    const d = ids[i * 3 + 3];
    const e = ids[i * 3 + 4];
    const f = ids[i * 3 + 5];
    if (p.compact && !mid) {
      if (flip) p.quad(a, c, f, d);
      else p.quad(a, d, f, c);
    } else if (flip) {
      p.quad(a, b, e, d);
      p.quad(b, c, f, e);
    } else {
      p.quad(a, d, e, b);
      p.quad(b, e, f, c);
    }
  }
}

/** Plain painter: one albedo, baked light, optional AO by height and snow on tops. */
export function flat(base: RGB, ao = 1, snow = 0, aoLow = 0): Paint {
  return (x, y, z, nx, ny, nz) => {
    const c = snow > 0 ? snowed(base, x, y, z, ny, snow) : base;
    return bake(c, nx, ny, nz, ao * (1 - aoLow * (1 - smooth(0, 0.5, y))));
  };
}

/** Flat-shaded box with a coloured grid mosaic on each visible face. */
export function mosaicBox(
  p: Part,
  c: Vec,
  size: Vec,
  grid: number,
  colour: (face: number, i: number, j: number, wx: number, wy: number, wz: number) => RGB,
  skip: boolean[] = [],
): void {
  // faces: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z
  const hx = size[0] / 2;
  const hy = size[1] / 2;
  const hz = size[2] / 2;
  const dirs: Vec[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  for (let f = 0; f < 6; f++) {
    if (skip[f]) continue;
    const n = dirs[f];
    // two in-plane axes
    const ua: Vec = f < 2 ? [0, 0, 1] : f < 4 ? [1, 0, 0] : [1, 0, 0];
    const va: Vec = f < 2 ? [0, 1, 0] : f < 4 ? [0, 0, 1] : [0, 1, 0];
    const eu = Math.abs(ua[0]) * hx + Math.abs(ua[1]) * hy + Math.abs(ua[2]) * hz;
    const ev = Math.abs(va[0]) * hx + Math.abs(va[1]) * hy + Math.abs(va[2]) * hz;
    const ctr: Vec = [c[0] + n[0] * hx, c[1] + n[1] * hy, c[2] + n[2] * hz];
    for (let i = 0; i < grid; i++) {
      for (let j = 0; j < grid; j++) {
        const u0 = ((i / grid) * 2 - 1) * eu;
        const u1 = (((i + 1) / grid) * 2 - 1) * eu;
        const v0 = ((j / grid) * 2 - 1) * ev;
        const v1 = (((j + 1) / grid) * 2 - 1) * ev;
        const P = (u: number, v: number): Vec => [
          ctr[0] + ua[0] * u + va[0] * v,
          ctr[1] + ua[1] * u + va[1] * v,
          ctr[2] + ua[2] * u + va[2] * v,
        ];
        const a = P(u0, v0);
        const b = P(u1, v0);
        const d = P(u1, v1);
        const e = P(u0, v1);
        const col = colour(f, i, j, (a[0] + d[0]) / 2, (a[1] + d[1]) / 2, (a[2] + d[2]) / 2);
        facet(p, a, b, d, n, col);
        facet(p, a, d, e, n, col);
      }
    }
  }
}

export function hash2(a: number, b: number, c = 0): number {
  let h = Math.imul(a * 374761393 + b * 668265263 + c * 2147483647, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
