// Small construction kit for the railway's hand-built models. Parts are assembled as ordinary meshes with throw-away
// materials, then baked into one geometry (source colours + window glow) and everything temporary is disposed.
import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { bake } from '../sculpt.ts';

const UNIT_BOX = new T.BoxGeometry(1, 1, 1);

export type Axis = 'x' | 'y' | 'z';
export interface Opt {
  rx?: number;
  ry?: number;
  rz?: number;
  /** emissive strength, 0 for plain paint */
  glow?: number;
  /** colour variation (0.05 by default) */
  jit?: number;
}

export class Parts {
  readonly group = new T.Group();
  private readonly mats = new Map<number, T.MeshStandardMaterial>();
  private readonly geos: T.BufferGeometry[] = [];
  private readonly seed: number;
  private n = 0;
  constructor(seed = 1) {
    this.seed = seed;
  }

  private mat(hex: number, glow: number, jit: number): T.MeshStandardMaterial {
    let c = hex;
    if (jit > 0) {
      const k = 1 - jit + 2 * jit * hash2(this.n++, this.seed, 33);
      const r = Math.min(255, Math.round(((hex >> 16) & 255) * k));
      const g = Math.min(255, Math.round(((hex >> 8) & 255) * k));
      const b = Math.min(255, Math.round((hex & 255) * k));
      c = (r << 16) | (g << 8) | b;
    }
    const key = c * 64 + Math.round(glow * 20);
    let m = this.mats.get(key);
    if (!m) {
      m = new T.MeshStandardMaterial({ color: c, emissive: glow > 0 ? c : 0, emissiveIntensity: glow });
      this.mats.set(key, m);
    }
    return m;
  }

  private put(geo: T.BufferGeometry, c: number, x: number, y: number, z: number, o: Opt | undefined): T.Mesh {
    const m = new T.Mesh(geo, this.mat(c, o?.glow ?? 0, o?.jit ?? 0.05));
    m.position.set(x, y, z);
    m.rotation.set(o?.rx ?? 0, o?.ry ?? 0, o?.rz ?? 0, 'YXZ');
    this.group.add(m);
    return m;
  }

  private own(geo: T.BufferGeometry, axis: Axis): T.BufferGeometry {
    if (axis === 'z') geo.rotateX(Math.PI / 2);
    else if (axis === 'x') geo.rotateZ(Math.PI / 2);
    this.geos.push(geo);
    return geo;
  }

  box(c: number, w: number, h: number, d: number, x: number, y: number, z: number, o?: Opt): T.Mesh {
    const m = this.put(UNIT_BOX, c, x, y, z, o);
    m.scale.set(w, h, d);
    return m;
  }

  cyl(
    c: number,
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    axis: Axis = 'y',
    o?: Opt,
    seg = 12,
  ) {
    return this.put(this.own(new T.CylinderGeometry(rt, rb, h, seg), axis), c, x, y, z, o);
  }

  /** half or part of a cylinder (arched roofs, mudguards) */
  arc(
    c: number,
    r: number,
    len: number,
    a0: number,
    a1: number,
    x: number,
    y: number,
    z: number,
    axis: Axis = 'z',
    o?: Opt,
    seg = 14,
  ) {
    return this.put(this.own(new T.CylinderGeometry(r, r, len, seg, 1, false, a0, a1), axis), c, x, y, z, o);
  }

  ball(c: number, rx: number, ry: number, rz: number, x: number, y: number, z: number, o?: Opt, seg = 10) {
    const m = this.put(this.own(new T.SphereGeometry(1, seg, Math.max(4, Math.round(seg * 0.7))), 'y'), c, x, y, z, o);
    m.scale.set(rx, ry, rz);
    return m;
  }

  /** a turned part: profile of [radius, height] pairs around the axis */
  lathe(c: number, prof: [number, number][], x: number, y: number, z: number, axis: Axis = 'y', o?: Opt, seg = 14) {
    const pts = prof.map((p) => new T.Vector2(p[0], p[1]));
    return this.put(this.own(new T.LatheGeometry(pts, seg), axis), c, x, y, z, o);
  }

  torus(c: number, R: number, r: number, x: number, y: number, z: number, axis: Axis = 'z', o?: Opt, seg = 12) {
    const g = new T.TorusGeometry(R, r, 5, seg);
    // a torus lies facing +z by default
    if (axis === 'y') g.rotateX(Math.PI / 2);
    else if (axis === 'x') g.rotateY(Math.PI / 2);
    this.geos.push(g);
    return this.put(g, c, x, y, z, o);
  }

  /** a round bar between two points */
  rod(c: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, o?: Opt, seg = 6) {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const m = this.put(
      this.own(new T.CylinderGeometry(r, r, len, seg), 'y'),
      c,
      (ax + bx) / 2,
      (ay + by) / 2,
      (az + bz) / 2,
      o,
    );
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / len, dy / len, dz / len));
    return m;
  }

  /** Bake everything into one geometry and release every temporary. */
  bake(): T.BufferGeometry {
    const g = bake(this.group);
    for (const geo of this.geos) geo.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.geos.length = 0;
    this.mats.clear();
    this.group.clear();
    return g;
  }
}

/** Growing vertex store for the track chunks: hard-edged, analytic normals, vertex colours and window glow. */
export class Buf {
  private p: number[] = [];
  private nrm: number[] = [];
  private col: number[] = [];
  private glo: number[] = [];
  private ix: number[] = [];
  get count(): number {
    return this.p.length / 3;
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number): number {
    const i = this.p.length / 3;
    this.p.push(x, y, z);
    this.nrm.push(nx, ny, nz);
    this.col.push(r, g, b);
    this.glo.push(0, 0, 0);
    return i;
  }
  tri(a: number, b: number, c: number): void {
    this.ix.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.ix.push(a, b, c, a, c, d);
  }
  /** copy a baked model in, turned by yaw (radians about Y) and moved */
  add(geo: T.BufferGeometry, tx: number, ty: number, tz: number, yaw: number): void {
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const c = geo.getAttribute('color');
    const g = geo.getAttribute('glow');
    const idx = geo.index!;
    const s = Math.sin(yaw);
    const co = Math.cos(yaw);
    const base = this.p.length / 3;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      this.p.push(x * co + z * s + tx, p.getY(i) + ty, -x * s + z * co + tz);
      const nx = n.getX(i);
      const nz = n.getZ(i);
      this.nrm.push(nx * co + nz * s, n.getY(i), -nx * s + nz * co);
      this.col.push(c.getX(i), c.getY(i), c.getZ(i));
      this.glo.push(g.getX(i), g.getY(i), g.getZ(i));
    }
    for (let i = 0; i < idx.count; i++) this.ix.push(base + idx.getX(i));
  }
  build(): T.BufferGeometry | null {
    if (!this.ix.length) return null;
    const n = this.p.length / 3;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3));
    const nr = new Int8Array(this.nrm.length);
    for (let i = 0; i < nr.length; i++) nr[i] = Math.round(Math.max(-1, Math.min(1, this.nrm[i]!)) * 127);
    geo.setAttribute('normal', new T.BufferAttribute(nr, 3, true));
    geo.setAttribute('color', new T.BufferAttribute(new Float32Array(this.col), 3));
    const gl = new Uint8Array(this.glo.length);
    for (let i = 0; i < gl.length; i++) gl[i] = Math.round(Math.max(0, Math.min(1, this.glo[i]!)) * 255);
    geo.setAttribute('glow', new T.BufferAttribute(gl, 3, true));
    geo.setIndex(new T.BufferAttribute(n < 65536 ? new Uint16Array(this.ix) : new Uint32Array(this.ix), 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}
