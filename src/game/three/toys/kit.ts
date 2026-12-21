// Shared sculpting kit for the toy models. Every part is a soft, vertex-coloured form so bake() can merge it into
// one draw: no textures, no transparency, no shaders. Built once per model, never per frame.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Sculpture } from '../sculpt.ts';

export type V3 = [number, number, number];

export interface Shade {
  /** second colour, blended in along `axis` */
  c2?: number;
  axis?: 'y' | '-y' | 'z' | '-z' | 'x' | '-x';
  /** darkening towards the bottom of the part */
  ao?: number;
  /** lift towards the top (light from above) */
  hi?: number;
  /** speckle of the finish */
  grain?: number;
  seed?: number;
  rot?: V3;
  seg?: number;
}

export const C = {
  berry: 0xb8323f,
  berryDeep: 0x8a2431,
  coral: 0xe4685a,
  mustard: 0xe8ac36,
  amber: 0xf0c25a,
  teal: 0x2f9096,
  tealDeep: 0x23666e,
  sky: 0x5a9fd2,
  navy: 0x2b3f66,
  pine: 0x2f6048,
  pineLight: 0x4f9262,
  lime: 0x8cc85c,
  cream: 0xf3e5c0,
  linen: 0xe6d3a8,
  oak: 0xb47a44,
  oakDark: 0x73492b,
  walnut: 0x4b2e22,
  brass: 0xdaa44c,
  brassDark: 0x9a6f30,
  steel: 0x929aa0,
  steelDark: 0x4e565c,
  coal: 0x26211f,
  sand: 0xe2c68c,
  plum: 0x7c4c92,
  lilac: 0xb99ad6,
  blush: 0xeaa79d,
  snow: 0xf2f5f8,
  stone: 0xa4a398,
  stoneDark: 0x6d6e68,
  moss: 0x6b8f52,
};

const VC = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });

function h3(x: number, y: number, z: number, s: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453;
  return n - Math.floor(n);
}
function sstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const ca = new T.Color();
const cb = new T.Color();

/** Write a painterly colour attribute: gentle ambient shade, top lift, speckle, optional second colour. */
export function tint(geo: T.BufferGeometry, hex: number, o: Shade = {}): void {
  const pos = geo.getAttribute('position') as T.BufferAttribute;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const sx = bb.max.x - bb.min.x || 1;
  const sy = bb.max.y - bb.min.y || 1;
  const sz = bb.max.z - bb.min.z || 1;
  const ao = o.ao ?? 0.2;
  const hi = o.hi ?? 0.06;
  const gr = o.grain ?? 0.05;
  const seed = o.seed ?? 0;
  ca.setHex(hex);
  cb.setHex(o.c2 ?? hex);
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = (y - bb.min.y) / sy;
    const f =
      (1 - ao * (1 - u) * (1 - u) + hi * u * u) *
      (1 + (h3(Math.round(x * 36), Math.round(y * 36), Math.round(z * 36), seed) - 0.5) * 2 * gr);
    let m = 0;
    if (o.c2 !== undefined) {
      const ux = (x - bb.min.x) / sx;
      const uz = (z - bb.min.z) / sz;
      switch (o.axis ?? '-y') {
        case 'y':
          m = sstep(0.5, 0.85, u);
          break;
        case '-y':
          m = sstep(0.55, 0.2, u);
          break;
        case 'z':
          m = sstep(0.5, 0.85, uz);
          break;
        case '-z':
          m = sstep(0.5, 0.15, uz);
          break;
        case 'x':
          m = sstep(0.5, 0.85, ux);
          break;
        case '-x':
          m = sstep(0.5, 0.15, ux);
          break;
      }
    }
    col[i * 3] = (ca.r + (cb.r - ca.r) * m) * f;
    col[i * 3 + 1] = (ca.g + (cb.g - ca.g) * m) * f;
    col[i * 3 + 2] = (ca.b + (cb.b - ca.b) * m) * f;
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
}

export interface Letter {
  rows: string[];
}
const FONT: Record<string, string> = {
  A: '01110 10001 11111 10001 10001',
  B: '11110 10001 11110 10001 11110',
  C: '01111 10000 10000 10000 01111',
  D: '11110 10001 10001 10001 11110',
  E: '11111 10000 11110 10000 11111',
  F: '11111 10000 11110 10000 10000',
  G: '01111 10000 10111 10001 01111',
  K: '10001 10010 11100 10010 10001',
  L: '10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10001 10001',
  O: '01110 10001 10001 10001 01110',
  S: '01111 10000 01110 00001 11110',
  T: '11111 00100 00100 00100 00100',
  W: '10001 10001 10101 11011 10001',
  X: '10001 01010 00100 01010 10001',
  Y: '10001 01010 00100 00100 00100',
  Z: '11111 00010 00100 01000 11111',
};

const bulbGeo = new T.IcosahedronGeometry(1, 0);
const bulbMats = new Map<number, T.MeshStandardMaterial>();

export class Kit extends Sculpture {
  /** Tiny lit bead (20 triangles) for fairy lights, bulbs and windows. */
  bulb(hex: number, x: number, y: number, z: number, r: number): void {
    let mat = bulbMats.get(hex);
    if (!mat) {
      if (bulbMats.size > 32) bulbMats.clear();
      mat = new T.MeshStandardMaterial({ color: hex, emissive: hex });
      bulbMats.set(hex, mat);
    }
    const p = new T.Mesh(bulbGeo, mat);
    p.position.set(x, y, z);
    p.scale.setScalar(r);
    this.add(p);
  }

  private put(geo: T.BufferGeometry, x: number, y: number, z: number, o: Shade): T.Mesh {
    const m = new T.Mesh(geo, VC);
    m.position.set(x, y, z);
    if (o.rot) m.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
    this.add(m);
    return m;
  }

  /** Soft ellipsoid: the workhorse of plush bodies. */
  blob(hex: number, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, o: Shade = {}): T.Mesh {
    const w = Math.max(6, Math.round((o.seg ?? 12) * 0.8));
    const g = new T.SphereGeometry(1, w, Math.max(5, Math.round(w * 0.66)));
    tint(g, hex, o);
    const m = this.put(g, x, y, z, o);
    m.scale.set(rx, ry, rz);
    return m;
  }

  /** Rounded block, centre-based. */
  rbox(hex: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.03, o: Shade = {}): T.Mesh {
    // seg <= 1 is a plain 12-triangle block; seg 2 and up is softly rounded (seg - 1 bevel steps)
    const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const g: T.BufferGeometry =
      (o.seg ?? 1) <= 1
        ? new T.BoxGeometry(w, h, d)
        : new RoundedBoxGeometry(w, h, d, (o.seg ?? 2) - 1, Math.max(0.002, rr));
    tint(g, hex, o);
    return this.put(g, x, y, z, o);
  }

  /** Upright (or rotated) tapered cylinder, centre-based. */
  cyl(hex: number, x: number, y: number, z: number, rBottom: number, rTop: number, h: number, o: Shade = {}): T.Mesh {
    const g = new T.CylinderGeometry(rTop, rBottom, h, o.seg ?? 12, 1);
    tint(g, hex, o);
    return this.put(g, x, y, z, o);
  }

  cone(hex: number, x: number, y: number, z: number, r: number, h: number, o: Shade = {}): T.Mesh {
    const g = new T.ConeGeometry(r, h, o.seg ?? 12, 1);
    tint(g, hex, o);
    return this.put(g, x, y, z, o);
  }

  /** Surface of revolution; profile is [radius, height] from the base up. Origin at the base. */
  lathe(hex: number, x: number, y: number, z: number, profile: [number, number][], o: Shade = {}): T.Mesh {
    const g = new T.LatheGeometry(
      profile.map((p) => new T.Vector2(p[0], p[1])),
      o.seg ?? 20,
    );
    tint(g, hex, o);
    return this.put(g, x, y, z, o);
  }

  /** Ring; lies flat by default. */
  loop(hex: number, x: number, y: number, z: number, R: number, r: number, o: Shade = {}): T.Mesh {
    const g = new T.TorusGeometry(R, r, r < 0.02 ? 4 : 6, Math.max(8, Math.round((o.seg ?? 20) * 0.85)));
    tint(g, hex, { ao: 0.12, ...o });
    return this.put(g, x, y, z, { ...o, rot: o.rot ?? [Math.PI / 2, 0, 0] });
  }

  /** Square-section timber or board running from a to b (w across, d deep). */
  beam(hex: number, a: V3, b: V3, w: number, d = w, o: Shade = {}): T.Mesh {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = v.length();
    const g = new T.BoxGeometry(w, len, d);
    tint(g, hex, o);
    const m = this.put(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, {});
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    return m;
  }

  /** Plain hard-edged slab: cheap, for planks and panels. */
  slab(hex: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Shade = {}): T.Mesh {
    const g = new T.BoxGeometry(w, h, d);
    tint(g, hex, o);
    return this.put(g, x, y, z, o);
  }

  /** Flat outline extruded along z (depth), centred on z; holes cut through. Outline in x,y. */
  prism(
    hex: number,
    outline: [number, number][],
    depth: number,
    x: number,
    y: number,
    z: number,
    o: Shade = {},
    holes: [number, number][][] = [],
  ): T.Mesh {
    const s = new T.Shape(outline.map((p) => new T.Vector2(p[0], p[1])));
    for (const h of holes) s.holes.push(new T.Path(h.map((p) => new T.Vector2(p[0], p[1]))));
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, steps: 1, curveSegments: 8 });
    g.translate(0, 0, -depth / 2);
    tint(g, hex, o);
    return this.put(g, x, y, z, o);
  }

  /** Tapered limb with rounded ends between two points. */
  limb(hex: number, a: V3, b: V3, r0: number, r1 = r0, o: Shade = {}): void {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = v.length();
    const g = new T.CylinderGeometry(r1, r0, len, Math.min(8, o.seg ?? 8), 1, true);
    tint(g, hex, { ao: 0.12, ...o });
    const m = this.put(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, {});
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    const seg = o.seg ?? 10;
    this.blob(hex, a[0], a[1], a[2], r0, r0, r0, { ...o, seg: Math.min(8, seg), rot: undefined, ao: 0.1 });
    this.blob(hex, b[0], b[1], b[2], r1, r1, r1, { ...o, seg: Math.min(8, seg), rot: undefined, ao: 0.1 });
  }

  /** Tapering tube along a smooth curve (tails, necks, ropes, springs). */
  tube(
    hex: number,
    pts: V3[],
    r0: number,
    r1 = r0,
    o: Shade & { rad?: number; steps?: number; caps?: boolean; closed?: boolean } = {},
  ): void {
    const curve = new T.CatmullRomCurve3(
      pts.map((p) => new T.Vector3(p[0], p[1], p[2])),
      o.closed ?? false,
      'centripetal',
    );
    const steps = Math.max(4, Math.round((o.steps ?? pts.length * 4) * 0.6));
    const rad = Math.min(o.rad ?? 6, 7);
    const g = new T.TubeGeometry(curve, steps, 1, rad, o.closed ?? false);
    const pos = g.getAttribute('position') as T.BufferAttribute;
    const c = new T.Vector3();
    for (let i = 0; i <= steps; i++) {
      curve.getPointAt(i / steps, c);
      const r = r0 + (r1 - r0) * (i / steps);
      for (let j = 0; j <= rad; j++) {
        const k = i * (rad + 1) + j;
        pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * r, c.y + (pos.getY(k) - c.y) * r, c.z + (pos.getZ(k) - c.z) * r);
      }
    }
    g.computeVertexNormals();
    tint(g, hex, { ao: 0.14, ...o });
    this.add(new T.Mesh(g, VC));
    if (o.caps !== false && !o.closed) {
      const a = pts[0]!;
      const b = pts[pts.length - 1]!;
      this.blob(hex, a[0], a[1], a[2], r0, r0, r0, { seg: 7, ao: 0.1, grain: o.grain });
      this.blob(hex, b[0], b[1], b[2], r1, r1, r1, { seg: 7, ao: 0.1, grain: o.grain });
    }
  }

  /**
   * A parametric sheet (cloth, water, sand, hulls). fn gives a point for u,v in 0..1; colour per point.
   * thick > 0 adds an inner skin so it can be seen from both sides.
   */
  sheet(
    fn: (u: number, v: number) => V3,
    nu: number,
    nv: number,
    colour: (u: number, v: number) => number,
    thick = 0,
    inner = 0,
    crisp = false,
  ): void {
    const n = (nu + 1) * (nv + 1);
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const idx: number[] = [];
    const k = new T.Color();
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = i / nu;
        const v = j / nv;
        const p = fn(u, v);
        const q = (i * (nv + 1) + j) * 3;
        pos[q] = p[0];
        pos[q + 1] = p[1];
        pos[q + 2] = p[2];
        k.setHex(colour(u, v));
        const f = 1 + (h3(i, j, 3, 7) - 0.5) * 0.06;
        col[q] = k.r * f;
        col[q + 1] = k.g * f;
        col[q + 2] = k.b * f;
      }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j;
        const b = a + 1;
        const c = a + nv + 1;
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    let top = g;
    if (crisp) {
      // unshared cell vertices so every cell keeps its own flat colour (checks, patchwork)
      const sp = g.getAttribute('position') as T.BufferAttribute;
      const sn = g.getAttribute('normal') as T.BufferAttribute;
      const cells = nu * nv;
      const cp = new Float32Array(cells * 12);
      const cn = new Float32Array(cells * 12);
      const cc = new Float32Array(cells * 12);
      const ci: number[] = [];
      let q = 0;
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const base = i * (nv + 1) + j;
          k.setHex(colour((i + 0.5) / nu, (j + 0.5) / nv));
          const f = 1 + (h3(i, j, 5, 3) - 0.5) * 0.05;
          for (const sv of [base, base + 1, base + nv + 1, base + nv + 2]) {
            cp[q * 3] = sp.getX(sv);
            cp[q * 3 + 1] = sp.getY(sv);
            cp[q * 3 + 2] = sp.getZ(sv);
            cn[q * 3] = sn.getX(sv);
            cn[q * 3 + 1] = sn.getY(sv);
            cn[q * 3 + 2] = sn.getZ(sv);
            cc[q * 3] = k.r * f;
            cc[q * 3 + 1] = k.g * f;
            cc[q * 3 + 2] = k.b * f;
            q++;
          }
          ci.push(q - 4, q - 3, q - 2, q - 3, q - 1, q - 2);
        }
      top = new T.BufferGeometry();
      top.setAttribute('position', new T.BufferAttribute(cp, 3));
      top.setAttribute('normal', new T.BufferAttribute(cn, 3));
      top.setAttribute('color', new T.BufferAttribute(cc, 3));
      top.setIndex(ci);
    }
    this.add(new T.Mesh(top, VC));
    if (thick > 0) {
      // inner skin: the same surface pushed back along its normals, wound the other way
      const tp = top.getAttribute('position') as T.BufferAttribute;
      const tn = top.getAttribute('normal') as T.BufferAttribute;
      const tc = top.getAttribute('color') as T.BufferAttribute;
      const count = tp.count;
      const pos2 = new Float32Array(count * 3);
      const col2 = new Float32Array(count * 3);
      const c2 = new T.Color(inner || 0x4a3a30);
      for (let i = 0; i < count; i++) {
        pos2[i * 3] = tp.getX(i) - tn.getX(i) * thick;
        pos2[i * 3 + 1] = tp.getY(i) - tn.getY(i) * thick;
        pos2[i * 3 + 2] = tp.getZ(i) - tn.getZ(i) * thick;
        col2[i * 3] = inner ? c2.r : tc.getX(i) * 0.62;
        col2[i * 3 + 1] = inner ? c2.g : tc.getY(i) * 0.62;
        col2[i * 3 + 2] = inner ? c2.b : tc.getZ(i) * 0.62;
      }
      const g2 = new T.BufferGeometry();
      g2.setAttribute('position', new T.BufferAttribute(pos2, 3));
      g2.setAttribute('color', new T.BufferAttribute(col2, 3));
      const src = top.getIndex()!;
      const rev: number[] = [];
      for (let i = 0; i < src.count; i += 3) rev.push(src.getX(i), src.getX(i + 2), src.getX(i + 1));
      g2.setIndex(rev);
      g2.computeVertexNormals();
      this.add(new T.Mesh(g2, VC));
    }
  }

  /** Round bead eye with a catch-light, facing +z unless `dir` turns it. */
  eye(x: number, y: number, z: number, r: number, hex = 0x1b1513, dir: V3 = [0, 0, 1]): void {
    const n = new T.Vector3(dir[0], dir[1], dir[2]).normalize();
    this.blob(hex, x, y, z, r, r, r, { seg: 9, ao: 0.05, grain: 0 });
    this.blob(
      0xfff3dc,
      x + n.x * r * 0.62 - r * 0.3,
      y + n.y * r * 0.62 + r * 0.38,
      z + n.z * r * 0.62 + r * 0.1,
      r * 0.3,
      r * 0.3,
      r * 0.3,
      { seg: 6, ao: 0, grain: 0 },
    );
  }

  /** Thin thread along points: seams and stitching. */
  thread(hex: number, pts: V3[], r = 0.005): void {
    this.tube(hex, pts, r, r, { rad: 3, caps: false, ao: 0, grain: 0, steps: Math.max(4, pts.length * 3) });
  }

  /** A little drift of snow on a top surface. */
  snow(x: number, y: number, z: number, rx: number, ry: number, rz: number): void {
    this.blob(C.snow, x, y, z, rx, ry, rz, { c2: 0xd6e2ee, axis: '-y', ao: 0.1, hi: 0.04, seg: 10, grain: 0.02 });
  }

  /** Raised painted letter on a face. face 'z' = +z side, 'x' = +x side, 'y' = top. */
  letter(
    ch: string,
    hex: number,
    face: 'x' | 'y' | 'z',
    cx: number,
    cy: number,
    cz: number,
    size: number,
    lift = 0.008,
  ): void {
    const rows = (FONT[ch] ?? FONT.O!).split(' ');
    const cell = size / 5;
    for (let row = 0; row < 5; row++) {
      const line = rows[row]!;
      let col = 0;
      while (col < 5) {
        if (line[col] !== '1') {
          col++;
          continue;
        }
        let end = col;
        while (end + 1 < 5 && line[end + 1] === '1') end++;
        const len = (end - col + 1) * cell;
        const mid = ((col + end) / 2 - 2) * cell;
        const up = (2 - row) * cell;
        if (face === 'z') this.rbox(hex, cx + mid, cy + up, cz + lift / 2, len * 0.94, cell * 0.94, lift, 0.002);
        else if (face === 'x') this.rbox(hex, cx + lift / 2, cy + up, cz - mid, lift, cell * 0.94, len * 0.94, 0.002);
        else this.rbox(hex, cx + mid, cy + lift / 2, cz - up, len * 0.94, lift, cell * 0.94, 0.002);
        col = end + 1;
      }
    }
  }
}

/** Deterministic pseudo-random in 0..1, for hand-made irregularities. */
export function jitter(a: number, b = 0, c = 0): number {
  return h3(a, b, c, 41);
}

/** Convenience: build with the kit and return it. */
export function kit(): Kit {
  return new Kit();
}
