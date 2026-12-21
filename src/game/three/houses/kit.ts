// Geometry kit for the storybook houses: a tiny polygon writer with a transform stack, baked vertex-colour
// shading (light from the upper left) and a few architectural primitives (boxes, lathes, blobs, tiled roofs).
// Surface labels are retained through baking for the stone and timber shader.
import * as THREE from 'three';

export type C = readonly [number, number, number];
export type V3 = readonly [number, number, number];
export type ColFn = (x: number, y: number, z: number) => C;
export type Col = C | ColFn;
export type MatName = 'matte' | 'brass' | 'glow';
type Finish = MatName | 'stone' | 'timber';

const tc = new THREE.Color();
/** sRGB hex to the linear working colour space stored in vertex colours */
export function hex(h: number): C {
  tc.setHex(h);
  return [tc.r, tc.g, tc.b];
}
export const mix = (a: C, b: C, t: number): C => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const mul = (a: C, k: number): C => [a[0] * k, a[1] * k, a[2] * k];
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : Math.min(v, hi));

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash3(x: number, y: number, z: number, s: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(y | 0, 668265263) ^
    Math.imul(z | 0, 1274126177) ^
    Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const sm = (t: number) => t * t * (3 - 2 * t);
export function noise3(x: number, y: number, z: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = sm(x - xi);
  const fy = sm(y - yi);
  const fz = sm(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const g = (i: number, j: number, k: number) => hash3(xi + i, yi + j, zi + k, s);
  return l(
    l(l(g(0, 0, 0), g(1, 0, 0), fx), l(g(0, 1, 0), g(1, 1, 0), fx), fy),
    l(l(g(0, 0, 1), g(1, 0, 1), fx), l(g(0, 1, 1), g(1, 1, 1), fx), fy),
    fz,
  );
}

/** Mottled painterly surface colour: base tone, +-amt noise at the given scale, grimier near the ground */
export function mottle(base: C, seed: number, amt = 0.1, scale = 2.2, grime = 0): ColFn {
  return (x, y, z) => {
    const n = noise3(x * scale, y * scale, z * scale, seed) - 0.5;
    const n2 = noise3(x * scale * 3.1, y * scale * 3.1, z * scale * 3.1, seed + 7) - 0.5;
    let k = 1 + (n * 1.4 + n2 * 0.6) * amt * 2;
    if (grime > 0) k *= 1 - grime * clamp(1 - y / 0.7, 0, 1) * (0.6 + 0.4 * n2 * 2);
    return [base[0] * k, base[1] * k * (1 + n2 * amt * 0.3), base[2] * k * (1 - n * amt * 0.3)];
  };
}

export class Part {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  uv?: number[];
}

const LIGHT = new THREE.Vector3(-0.5, 0.78, 0.5).normalize();
const asFn = (c: Col): ColFn => (typeof c === 'function' ? c : () => c);

export class Kit {
  constrained = false;
  readonly parts: Record<MatName, Part> = { matte: new Part(), brass: new Part(), glow: new Part() };
  private readonly vents: THREE.Vector3[] = [];
  private cur: Finish = 'matte';
  private stack: THREE.Matrix4[] = [];
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private t = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private one = new THREE.Vector3(1, 1, 1);
  readonly seed: number;
  /** a deterministic stream for incidental choices */
  readonly r: () => number;

  constructor(seed: number) {
    this.seed = seed;
    this.r = rng(seed * 7919 + 13);
  }

  mat(name: Finish): this {
    this.cur = name;
    return this;
  }
  /** run fn with another material, then restore */
  with(name: Finish, fn: () => void): void {
    const was = this.cur;
    this.cur = name;
    fn();
    this.cur = was;
  }

  get tris(): number {
    return Object.values(this.parts).reduce((n, p) => n + p.idx.length, 0) / 3;
  }

  tf(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): this {
    this.stack.push(this.m.clone());
    this.e.set(rx, ry, rz, 'YXZ');
    this.q.setFromEuler(this.e);
    this.t.compose(this.v.set(x, y, z), this.q, this.one);
    this.m.multiply(this.t);
    this.nm.getNormalMatrix(this.m);
    return this;
  }
  pop(): this {
    const p = this.stack.pop();
    if (p) this.m.copy(p);
    this.nm.getNormalMatrix(this.m);
    return this;
  }
  /** local transform scope */
  at(x: number, y: number, z: number, ry: number, fn: () => void, rx = 0, rz = 0): void {
    this.tf(x, y, z, ry, rx, rz);
    fn();
    this.pop();
  }

  private vert(
    p: Part,
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    c: C,
    glow: boolean,
  ): number {
    this.v.set(x, y, z).applyMatrix4(this.m);
    this.n.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    let k = 1;
    if (!glow) {
      const ndl = this.n.dot(LIGHT);
      k = 0.8 + 0.3 * Math.max(0, ndl);
      if (this.n.y < -0.3) k *= 0.78;
      k *= 0.7 + 0.3 * clamp(this.v.y / 0.8, 0, 1);
    }
    const i = p.pos.length / 3;
    const surface = this.cur === 'stone' ? -2 : this.cur === 'timber' ? -1 : 0;
    if (surface && !p.uv) p.uv = new Array(2 * i).fill(0);
    p.uv?.push(surface, 0);
    p.pos.push(this.v.x, this.v.y, this.v.z);
    p.nor.push(this.n.x, this.n.y, this.n.z);
    p.col.push(c[0] * k, c[1] * k, c[2] * k);
    return i;
  }

  /** Convex polygon fan. Hint normals (optional) decide the winding; without them the winding decides the normal. */
  poly(pts: readonly V3[], cols: readonly C[], nrm?: readonly V3[]): void {
    const n = pts.length;
    if (n < 3) return;
    let gx = 0;
    let gy = 0;
    let gz = 0;
    // Newell normal
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      gx += (p[1] - q[1]) * (p[2] + q[2]);
      gy += (p[2] - q[2]) * (p[0] + q[0]);
      gz += (p[0] - q[0]) * (p[1] + q[1]);
    }
    const gl = Math.hypot(gx, gy, gz);
    if (gl < 1e-9) return;
    let flip = false;
    if (nrm) {
      const h = nrm[0];
      flip = gx * h[0] + gy * h[1] + gz * h[2] < 0;
    }
    const p = this.parts[this.cur === 'stone' || this.cur === 'timber' ? 'matte' : this.cur];
    const glow = this.cur === 'glow';
    const base = p.pos.length / 3;
    for (let j = 0; j < n; j++) {
      const i = flip ? n - 1 - j : j;
      const nn = nrm ? nrm[i] : ([gx / gl, gy / gl, gz / gl] as const);
      const c = cols.length === 1 ? cols[0] : cols[i];
      this.vert(p, pts[i][0], pts[i][1], pts[i][2], nn[0], nn[1], nn[2], c, glow);
    }
    for (let i = 1; i < n - 1; i++) {
      // A concave or twisted outline can fold one fan triangle over; turn it to face its own normals so DoubleSide
      // lights it from the right side.
      let b = base + i;
      let c = base + i + 1;
      if (nrm) {
        const [s0, s1, s2] = [0, i, i + 1].map((j) => (flip ? n - 1 - j : j));
        const a = pts[s0];
        const ux = pts[s1][0] - a[0],
          uy = pts[s1][1] - a[1],
          uz = pts[s1][2] - a[2];
        const wx = pts[s2][0] - a[0],
          wy = pts[s2][1] - a[1],
          wz = pts[s2][2] - a[2];
        const hx = nrm[s0][0] + nrm[s1][0] + nrm[s2][0];
        const hy = nrm[s0][1] + nrm[s1][1] + nrm[s2][1];
        const hz = nrm[s0][2] + nrm[s1][2] + nrm[s2][2];
        if ((uy * wz - uz * wy) * hx + (uz * wx - ux * wz) * hy + (ux * wy - uy * wx) * hz < 0) [b, c] = [c, b];
      }
      p.idx.push(base, b, c);
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, col: C | readonly C[], nrm?: readonly V3[]): void {
    const cols = Array.isArray(col) && Array.isArray(col[0]) ? (col as readonly C[]) : [col as C];
    this.poly([a, b, c, d], cols, nrm);
  }
  tri(a: V3, b: V3, c: V3, col: C | readonly C[]): void {
    const cols = Array.isArray(col) && Array.isArray(col[0]) ? (col as readonly C[]) : [col as C];
    this.poly([a, b, c], cols);
  }

  /** a grid-subdivided rectangle o + u*du + v*dv, colour per vertex from col (normal = du x dv) */
  face(o: V3, du: V3, dv: V3, col: Col, cell = 0.6): void {
    // These divisions sample plaster colour. The wall's silhouette,
    // doorway, window frames and chimney anchors are independent.
    if (this.constrained) cell = Math.max(cell, 0.95);
    const fn = asFn(col);
    const lu = Math.hypot(du[0], du[1], du[2]);
    const lv = Math.hypot(dv[0], dv[1], dv[2]);
    const flat = typeof col !== 'function';
    const nu = flat ? 1 : Math.max(1, Math.ceil(lu / cell));
    const nv = flat ? 1 : Math.max(1, Math.ceil(lv / cell));
    const nx = du[1] * dv[2] - du[2] * dv[1];
    const ny = du[2] * dv[0] - du[0] * dv[2];
    const nz = du[0] * dv[1] - du[1] * dv[0];
    const nl = Math.hypot(nx, ny, nz) || 1;
    const nn: V3 = [nx / nl, ny / nl, nz / nl];
    const P = (i: number, j: number): V3 => [
      o[0] + (du[0] * i) / nu + (dv[0] * j) / nv,
      o[1] + (du[1] * i) / nu + (dv[1] * j) / nv,
      o[2] + (du[2] * i) / nu + (dv[2] * j) / nv,
    ];
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = P(i, j);
        const b = P(i + 1, j);
        const c = P(i + 1, j + 1);
        const d = P(i, j + 1);
        this.poly(
          [a, b, c, d],
          [fn(a[0], a[1], a[2]), fn(b[0], b[1], b[2]), fn(c[0], c[1], c[2]), fn(d[0], d[1], d[2])],
          [nn, nn, nn, nn],
        );
      }
  }

  /** axis aligned box in the local frame. skip bits: 1 +x, 2 -x, 4 +y, 8 -y (default skipped), 16 +z, 32 -z */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    col: Col,
    top?: Col,
    skip = 8,
    cell = 0.6,
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const tc2 = top ?? col;
    if (!(skip & 16)) this.face([x0, y0, z1], [dx, 0, 0], [0, dy, 0], col, cell);
    if (!(skip & 32)) this.face([x1, y0, z0], [-dx, 0, 0], [0, dy, 0], col, cell);
    if (!(skip & 1)) this.face([x1, y0, z1], [0, 0, -dz], [0, dy, 0], col, cell);
    if (!(skip & 2)) this.face([x0, y0, z0], [0, 0, dz], [0, dy, 0], col, cell);
    if (!(skip & 4)) this.face([x0, y1, z1], [dx, 0, 0], [0, 0, -dz], tc2, cell);
    if (!(skip & 8)) this.face([x0, y0, z0], [dx, 0, 0], [0, 0, dz], col, cell);
  }
  /** centred box helper */
  cbox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, col: Col, top?: Col, skip = 8): void {
    this.box(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, col, top, skip);
  }

  /** Extrude a convex XY profile along z (z0..z1). */
  extrude(profile: readonly (readonly [number, number])[], z0: number, z1: number, col: Col, cell = 0.6): void {
    const n = profile.length;
    const fn = asFn(col);
    const front: V3[] = profile.map((p) => [p[0], p[1], z1]);
    const back: V3[] = profile.map((p) => [p[0], p[1], z0]);
    this.poly(
      front,
      front.map((p) => fn(p[0], p[1], p[2])),
      front.map(() => [0, 0, 1] as const),
    );
    this.poly(
      back,
      back.map((p) => fn(p[0], p[1], p[2])),
      back.map(() => [0, 0, -1] as const),
    );
    for (let i = 0; i < n; i++) {
      const a = profile[i];
      const b = profile[(i + 1) % n];
      this.face([a[0], a[1], z0], [b[0] - a[0], b[1] - a[1], 0], [0, 0, z1 - z0], col, cell);
    }
  }

  /**
   * Surface of revolution about local Y. profile = [radius, y] from bottom to top.
   * col may vary with (angle-based x,z, y). caps closes the ends.
   */
  lathe(
    profile: readonly (readonly [number, number])[],
    seg: number,
    col: Col,
    caps = true,
    smooth = true,
    phase = 0,
  ): void {
    const fn = asFn(col);
    const rings = profile.length;
    if (this.constrained && seg > 8) seg = Math.max(8, Math.ceil(seg * 0.65));
    const ang = (k: number) => phase + (k / seg) * Math.PI * 2;
    for (let i = 0; i < rings - 1; i++) {
      const [r0, y0] = profile[i];
      const [r1, y1] = profile[i + 1];
      const dr = r1 - r0;
      const dy = y1 - y0;
      const nl = Math.hypot(dy, dr) || 1;
      const nr = dy / nl;
      const ny = -dr / nl;
      for (let k = 0; k < seg; k++) {
        const a0 = ang(k);
        const a1 = ang(k + 1);
        const c0 = Math.cos(a0);
        const s0 = Math.sin(a0);
        const c1 = Math.cos(a1);
        const s1 = Math.sin(a1);
        const A: V3 = [r0 * c0, y0, r0 * s0];
        const B: V3 = [r0 * c1, y0, r0 * s1];
        const Cc: V3 = [r1 * c1, y1, r1 * s1];
        const D: V3 = [r1 * c0, y1, r1 * s0];
        let n0: V3;
        let n1: V3;
        if (smooth) {
          n0 = [nr * c0, ny, nr * s0];
          n1 = [nr * c1, ny, nr * s1];
        } else {
          const am = (a0 + a1) / 2;
          n0 = n1 = [nr * Math.cos(am), ny, nr * Math.sin(am)];
        }
        this.poly(
          [A, B, Cc, D],
          [fn(A[0], A[1], A[2]), fn(B[0], B[1], B[2]), fn(Cc[0], Cc[1], Cc[2]), fn(D[0], D[1], D[2])],
          [n0, n1, n1, n0],
        );
      }
    }
    if (caps) {
      const [rb, yb] = profile[0];
      const [rt, yt] = profile[rings - 1];
      if (rb > 0.001) {
        const pts: V3[] = [];
        for (let k = 0; k < seg; k++) pts.push([rb * Math.cos(ang(k)), yb, rb * Math.sin(ang(k))]);
        this.poly(
          pts,
          pts.map((p) => fn(p[0], p[1], p[2])),
          pts.map(() => [0, -1, 0] as const),
        );
      }
      if (rt > 0.001) {
        const pts: V3[] = [];
        for (let k = 0; k < seg; k++) pts.push([rt * Math.cos(ang(k)), yt, rt * Math.sin(ang(k))]);
        this.poly(
          pts,
          pts.map((p) => fn(p[0], p[1], p[2])),
          pts.map(() => [0, 1, 0] as const),
        );
      }
    }
  }
  cyl(cx: number, y0: number, cz: number, r0: number, r1: number, h: number, seg: number, col: Col, caps = true): void {
    this.tf(cx, 0, cz);
    this.lathe(
      [
        [r0, y0],
        [r1, y0 + h],
      ],
      seg,
      col,
      caps,
    );
    this.pop();
  }

  /** rounded lumpy mass (rocks, foliage, snow drifts, flowers) */
  blob(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    col: Col,
    seg = 7,
    rings = 4,
    jitter = 0.15,
    seed = 0,
  ): void {
    if (this.constrained && Math.max(rx, ry, rz) < 0.75) {
      seg = Math.min(seg, 5);
      rings = Math.min(rings, 3);
    }
    const fn = asFn(col);
    const grid: V3[][] = [];
    const nrm: V3[][] = [];
    for (let i = 0; i <= rings; i++) {
      const ph = (i / rings) * Math.PI - Math.PI / 2; // -90..90
      const row: V3[] = [];
      const nr: V3[] = [];
      for (let k = 0; k < seg; k++) {
        const th = (k / seg) * Math.PI * 2;
        const j = i === 0 || i === rings ? 1 : 1 + (hash3(k, i, seed, this.seed) - 0.5) * 2 * jitter;
        const ux = Math.cos(ph) * Math.cos(th);
        const uy = Math.sin(ph);
        const uz = Math.cos(ph) * Math.sin(th);
        row.push([cx + ux * rx * j, cy + uy * ry * j, cz + uz * rz * j]);
        const l = Math.hypot(ux / rx, uy / ry, uz / rz) || 1;
        nr.push([ux / rx / l, uy / ry / l, uz / rz / l]);
      }
      grid.push(row);
      nrm.push(nr);
    }
    for (let i = 0; i < rings; i++)
      for (let k = 0; k < seg; k++) {
        const k2 = (k + 1) % seg;
        const a = grid[i][k];
        const b = grid[i][k2];
        const c = grid[i + 1][k2];
        const d = grid[i + 1][k];
        const na = nrm[i][k];
        const nb = nrm[i][k2];
        const nc = nrm[i + 1][k2];
        const nd = nrm[i + 1][k];
        if (i === 0)
          this.poly([a, c, d], [fn(a[0], a[1], a[2]), fn(c[0], c[1], c[2]), fn(d[0], d[1], d[2])], [na, nc, nd]);
        else if (i === rings - 1)
          this.poly([a, b, c], [fn(a[0], a[1], a[2]), fn(b[0], b[1], b[2]), fn(c[0], c[1], c[2])], [na, nb, nc]);
        else
          this.poly(
            [a, b, c, d],
            [fn(a[0], a[1], a[2]), fn(b[0], b[1], b[2]), fn(c[0], c[1], c[2]), fn(d[0], d[1], d[2])],
            [na, nb, nc, nd],
          );
      }
  }

  /** A diamond leaf. Both faces use the same two triangles. */
  leaf(cx: number, cy: number, cz: number, len: number, yaw: number, tilt: number, c: C, wid = 0.5): void {
    this.tf(cx, cy, cz, yaw, -tilt, 0);
    const w = len * wid * 0.5;
    const tip: V3 = [0, 0, len];
    const L: V3 = [-w, 0, len * 0.4];
    const R: V3 = [w, 0, len * 0.4];
    const root: V3 = [0, 0, 0];
    const dark = mul(c, 0.78);
    this.poly(
      [root, tip, R],
      [dark, c, c],
      [
        [0, 1, 0],
        [0, 1, 0],
        [0, 1, 0],
      ],
    );
    this.poly(
      [root, L, tip],
      [dark, c, c],
      [
        [0, 1, 0],
        [0, 1, 0],
        [0, 1, 0],
      ],
    );
    this.pop();
  }

  /**
   * A tiled roof plane. Origin O, U along the eave, V up the slope (unit vectors), lu x lv in size.
   * Outward normal = U x V. topRatio < 1 narrows towards the top (hips, pyramids).
   */
  tileRoof(o: TileRoof): void {
    const { O, U, V, lu, lv } = o;
    const N: V3 = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const top = o.topRatio ?? 1;
    const halfW = (v: number) => (lu / 2) * (1 - (1 - top) * clamp(v / lv, 0, 1));
    const P = (u: number, v: number, lift: number): V3 => [
      O[0] + U[0] * u + V[0] * v + N[0] * lift,
      O[1] + U[1] * u + V[1] * v + N[1] * lift,
      O[2] + U[2] * u + V[2] * v + N[2] * lift,
    ];
    const kind = o.kind;
    const baseC = o.base;
    const r = rng(o.seed * 31 + 5);
    // dark under-roof plate
    {
      const pts: V3[] = [
        P(lu / 2 - halfW(0), 0, -0.01),
        P(lu / 2 + halfW(0), 0, -0.01),
        P(lu / 2 + halfW(lv), lv, -0.01),
        P(lu / 2 - halfW(lv), lv, -0.01),
      ];
      const dk = mul(baseC, 0.32);
      const bn = [N, N, N, N] as const;
      this.poly(pts, [dk], bn);
    }
    const tw = o.tw * (this.constrained ? 1.35 : 1);
    const th = o.th * (this.constrained ? 1.25 : 1);
    const tl = th * (kind === 'slate' ? 2.2 : 2.4);
    const lift = o.lift ?? 0.034;
    const nr = Math.ceil(lv / th);
    const alt = o.alt ?? baseC;
    for (let row = 0; row < nr; row++) {
      const v0 = row * th;
      const t = Math.min(tl, lv - v0 + 0.0001);
      if (t < 0.02) continue;
      const off = row & 1 ? 0.5 : 0;
      const nc = Math.ceil(lu / tw) + 2;
      for (let c = -1; c < nc; c++) {
        const uc = (c + off) * tw + tw / 2;
        const mv = v0 + th * 0.7;
        const hl = lu / 2 - halfW(mv);
        const hr = lu / 2 + halfW(mv);
        let ul = uc - tw / 2;
        let ur = uc + tw / 2;
        ul = Math.max(ul, hl);
        ur = Math.min(ur, hr);
        if (ur - ul < tw * 0.22) continue;
        const cu = (ul + ur) / 2;
        const hw = (ur - ul) / 2;
        // colour of this tile
        const rr = r();
        const wob = (noise3(cu * 1.3, v0 * 1.3, row * 0.0, o.seed) - 0.5) * 0.18;
        let tcol = mix(baseC, alt, rr < 0.28 ? 0.9 : rr * 0.35);
        tcol = mul(tcol, 0.86 + rr * 0.26 + wob);
        if (o.moss && rr > 0.8) tcol = mix(tcol, o.moss, 0.55);
        const dark = mul(tcol, 0.66);
        const light = mul(tcol, 1.1);
        const pts: V3[] = [];
        const cols: C[] = [];
        const clampV = (u: number, v: number) => {
          const l = lu / 2 - halfW(v);
          const rg = lu / 2 + halfW(v);
          return clamp(u, l, rg);
        };
        const add = (du: number, dv: number, c: C) => {
          const vv = v0 + dv;
          const uu = clampV(cu + du, vv);
          const tt = dv / t;
          pts.push(P(uu, vv, lift * (1 - tt) * (kind === 'slate' ? 1.2 : 1)));
          cols.push(c);
        };
        if (kind === 'scallop') {
          const rb = Math.min(hw * 0.95, t * 0.55);
          // perimeter, CCW seen from outside (u right, v up): bottom arc left->right, then top
          add(-hw, t, dark);
          add(-hw, rb, mix(tcol, dark, 0.35));
          add(-hw * 0.72, rb - rb * 0.7, light);
          add(0, 0, light);
          add(hw * 0.72, rb - rb * 0.7, light);
          add(hw, rb, mix(tcol, dark, 0.35));
          add(hw, t, dark);
        } else if (kind === 'slate') {
          add(-hw, 0, light);
          add(hw, 0, light);
          add(hw, t, dark);
          add(-hw, t, dark);
        } else {
          // shakes: slightly ragged bottom
          const j1 = (r() - 0.5) * th * 0.25;
          const j2 = (r() - 0.5) * th * 0.25;
          add(-hw, Math.max(0, j1), light);
          add(hw * 0.2, Math.max(0, j2) * 0.5, light);
          add(hw, Math.max(0, -j1), light);
          add(hw, t, dark);
          add(-hw, t, dark);
        }
        this.poly(
          pts,
          cols,
          pts.map(() => N),
        );
        // the lip: a thin dark underside strip below the scalloped edge gives each tile its thickness
        if (kind === 'scallop' && lift > 0.002) {
          const lipC = mul(tcol, 0.45);
          const e = [
            P(cu - hw, v0 + Math.min(hw * 0.95, t * 0.55), lift * (1 - Math.min(hw * 0.95, t * 0.55) / t)),
            P(cu, v0, lift),
            P(cu + hw, v0 + Math.min(hw * 0.95, t * 0.55), lift * (1 - Math.min(hw * 0.95, t * 0.55) / t)),
          ];
          const f = [
            P(cu - hw, v0 + Math.min(hw * 0.95, t * 0.55), 0),
            P(cu, v0, 0),
            P(cu + hw, v0 + Math.min(hw * 0.95, t * 0.55), 0),
          ];
          const dn: V3 = [-V[0], -V[1], -V[2]];
          this.poly([f[0], f[1], e[1], e[0]], [lipC], [dn, dn, dn, dn]);
          this.poly([f[1], f[2], e[2], e[1]], [lipC], [dn, dn, dn, dn]);
        }
      }
    }
    if (o.snow && o.snow > 0) this.snowBlanket(o, N, P, halfW);
  }

  private snowBlanket(
    o: TileRoof,
    N: V3,
    P: (u: number, v: number, l: number) => V3,
    halfW: (v: number) => number,
  ): void {
    const { lu, lv } = o;
    const cover = o.snow ?? 0.8;
    const lift = (o.lift ?? 0.034) + 0.045;
    const seg = Math.max(3, Math.ceil(lu / 0.3));
    const edge: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const u = (i / seg) * lu;
      const w = noise3(u * 2.1, 0.5, 0.5, o.seed + 91) * 0.5 + noise3(u * 5.3, 1.5, 0.5, o.seed + 3) * 0.2;
      edge.push(lv * (1 - cover) + lv * 0.12 * w * (cover > 0.95 ? 0.2 : 1) - lv * 0.035 * (i % 2));
    }
    const sw: C = hex(0xf2f0ea);
    const sb: C = hex(0xc4d0e0);
    const sn = (u: number, v: number) => {
      const n = noise3(u * 1.7, v * 1.7, o.seed, 17);
      return mix(sb, sw, clamp(0.35 + n * 0.9 + (v / lv) * 0.2, 0, 1));
    };
    for (let i = 0; i < seg; i++) {
      const ua = (i / seg) * lu;
      const ub = ((i + 1) / seg) * lu;
      const va = edge[i];
      const vb = edge[i + 1];
      const ta = Math.min(lv, lv + 0.06);
      const clampU = (u: number, v: number) => clamp(u, lu / 2 - halfW(v), lu / 2 + halfW(v));
      const a = P(clampU(ua, va), va, lift - 0.03);
      const b = P(clampU(ub, vb), vb, lift - 0.03);
      const c = P(clampU(ub, ta), ta, lift);
      const d = P(clampU(ua, ta), ta, lift);
      const am = P(clampU(ua, (va + ta) / 2), (va + ta) / 2, lift + 0.01);
      const bm = P(clampU(ub, (vb + ta) / 2), (vb + ta) / 2, lift + 0.01);
      this.poly([a, b, bm, am], [sn(ua, va), sn(ub, vb), sn(ub, vb + 0.3), sn(ua, va + 0.3)], [N, N, N, N]);
      this.poly([am, bm, c, d], [sn(ua, va + 0.3), sn(ub, vb + 0.3), sn(ub, ta), sn(ua, ta)], [N, N, N, N]);
      // front lip
      const a0 = P(clampU(ua, va), va, 0.01);
      const b0 = P(clampU(ub, vb), vb, 0.01);
      const lip = mix(sb, hex(0x9fb2cc), 0.4);
      const dn: V3 = [-o.V[0], -o.V[1], -o.V[2]];
      this.poly([a0, b0, b, a], [lip, lip, mix(lip, sw, 0.5), mix(lip, sw, 0.5)], [dn, dn, dn, dn]);
    }
  }

  flue(y: number): void {
    this.vents.push(new THREE.Vector3(0, y, 0).applyMatrix4(this.m));
  }

  build(name: string): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    if (this.vents.length) g.userData.chimneys = this.vents;
    for (const key of ['matte', 'brass', 'glow'] as const) {
      const p = this.parts[key];
      if (p.idx.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
      if (p.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
      geo.setIndex(
        p.pos.length / 3 > 65535
          ? new THREE.Uint32BufferAttribute(p.idx, 1)
          : new THREE.Uint16BufferAttribute(p.idx, 1),
      );
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, materials[key]);
      mesh.name = `${name}_${key}`;
      g.add(mesh);
    }
    return g;
  }
}

export interface TileRoof {
  O: V3;
  U: V3;
  V: V3;
  lu: number;
  lv: number;
  kind: 'scallop' | 'slate' | 'shake';
  base: C;
  alt?: C;
  moss?: C;
  tw: number;
  th: number;
  seed: number;
  snow?: number;
  topRatio?: number;
  lift?: number;
}

/** Shared, module level materials: one per finish for the whole library. */
export const materials: Record<MatName, THREE.Material> = {
  matte: new THREE.MeshStandardMaterial({
    name: 'house_matte',
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0,
  }),
  brass: new THREE.MeshStandardMaterial({ name: 'house_brass', vertexColors: true, roughness: 0.42, metalness: 0.55 }),
  glow: new THREE.MeshBasicMaterial({ name: 'house_glow', vertexColors: true }),
};
