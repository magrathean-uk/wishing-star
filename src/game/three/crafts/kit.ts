// Shared workshop for the hand-made crafts: a Sculpture with a few more tools
// (lathe-turned vessels, softened boards, bent wire, leaves) and a worn palette.
// Every mesh uses flat paint, optional emission and optional vertex shading,
// which is all that bake() keeps. Shared source geometry is built once.
import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { paintedTemplate, Sculpture } from '../sculpt.ts';

export type V3 = [number, number, number];

/** Worn, warm palette: timber, slate, aged brass, berry reds and deep cool pines. */
export const P = {
  oak: 0x8a5d38,
  oakDark: 0x5c3d29,
  oakLight: 0xb58a58,
  pine: 0xc09a63,
  walnut: 0x4b3226,
  slate: 0x4b5660,
  slateDark: 0x333c45,
  iron: 0x34343a,
  ironWarm: 0x4a423e,
  brass: 0xb98a3c,
  brassBright: 0xe0aa57,
  copper: 0xa65c3a,
  berry: 0x9b2f3b,
  berryDark: 0x6d2230,
  pineGreen: 0x2e5646,
  deepPine: 0x23413a,
  moss: 0x5f7b46,
  leaf: 0x4b7a47,
  sage: 0x7f9a74,
  linen: 0xe2d4b2,
  cream: 0xefe0bd,
  flour: 0xe9dfc8,
  wool: 0xb9503f,
  woolBlue: 0x3d5f78,
  mustard: 0xc9993c,
  stone: 0x8d8678,
  stoneDark: 0x645f57,
  stoneLight: 0xb2a894,
  clay: 0xa8613f,
  clayDark: 0x7d4630,
  brick: 0x8d4c3a,
  soot: 0x2a2625,
  ember: 0xff9a3c,
  glass: 0xa9c8c9,
  hay: 0xd2ac5e,
  rope: 0xb99a66,
  bread: 0xc98a47,
  crust: 0x9a5a2a,
  snow: 0xeff1f6,
};

const keep = new Map<string, T.MeshStandardMaterial>();
/** One material per distinct paint; bounded because palettes are quantised and small. */
function paint(hex: number, glow: boolean, shaded: boolean): T.MeshStandardMaterial {
  const key = (glow ? 'g' : shaded ? 's' : 'p') + hex;
  let m = keep.get(key);
  if (!m) {
    if (keep.size > 400) keep.clear();
    m = new T.MeshStandardMaterial({
      color: hex,
      emissive: glow ? hex : 0,
      vertexColors: shaded,
    });
    keep.set(key, m);
  }
  return m;
}

const tint = new T.Color();
/** Deterministic hand-mixed variation of a paint colour (quantised to stay cache friendly). */
export function tone(hex: number, k: number, seed: number, salt = 1): number {
  const f = 1 - k + hash2(seed, salt, 77) * k * 2;
  tint.setHex(hex).multiplyScalar(f);
  const q = (v: number) => Math.round(Math.min(1, v) * 40) / 40;
  tint.setRGB(q(tint.r), q(tint.g), q(tint.b));
  return tint.getHex();
}

/** Blend two paints. */
export function mix(a: number, b: number, t: number): number {
  return new T.Color(a).lerp(new T.Color(b), t).getHex();
}

// ---- shared source forms -------------------------------------------------
function softUnit(bevel: number, segs: number): T.BufferGeometry {
  const s = 0.5 - bevel;
  const shape = new T.Shape();
  shape.moveTo(-s, -s);
  shape.lineTo(s, -s);
  shape.lineTo(s, s);
  shape.lineTo(-s, s);
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: 1 - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: segs,
    steps: 1,
    curveSegments: 1,
  });
  g.translate(0, 0, -(0.5 - bevel));
  return paintedTemplate(g);
}
const chamfer = softUnit(0.07, 1);
const plain = new T.BoxGeometry(1, 1, 1);
const pillow = softUnit(0.2, 3);

// A leaf with a folded midrib, drooping tip and a pinch at the stalk. Length along +Z.
function leafGeo(): T.BufferGeometry {
  const B: V3 = [0, 0, 0];
  const L: V3 = [-0.5, 0.05, 0.42];
  const R: V3 = [0.5, 0.05, 0.42];
  const U: V3 = [0, 0.09, 0.42];
  const D: V3 = [0, -0.02, 0.42];
  const Lt: V3 = [-0.22, 0.04, 0.8];
  const Rt: V3 = [0.22, 0.04, 0.8];
  const Tp: V3 = [0, -0.14, 1];
  const tris = [
    [B, L, U],
    [B, U, R],
    [L, Lt, U],
    [R, U, Rt],
    [U, Lt, Tp],
    [U, Tp, Rt],
    [B, D, L],
    [B, R, D],
    [L, D, Lt],
    [R, Rt, D],
    [D, Tp, Lt],
    [D, Rt, Tp],
  ];
  const a: number[] = [];
  for (const t of tris) for (const p of t) a.push(...p);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(a, 3));
  g.computeVertexNormals();
  return g;
}
const leafShape = leafGeo();
const ballLow = new T.IcosahedronGeometry(1, 0);
const ballMid = paintedTemplate(new T.IcosahedronGeometry(1, 1));
const ballHigh = paintedTemplate(new T.IcosahedronGeometry(1, 2));

function shadeY(g: T.BufferGeometry, lo: number, hi: number, y0: number, y1: number): void {
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) - y0) / (y1 - y0 || 1)));
    const f = lo + (hi - lo) * t;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = f;
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
}

export interface LatheOpts {
  seg?: number;
  glow?: boolean;
  /** brightness at the foot and at the lip, for dirt and wear */
  shade?: [number, number];
  rot?: V3;
}

export class Craft extends Sculpture {
  private place(geo: T.BufferGeometry, mat: T.MeshStandardMaterial, x: number, y: number, z: number): T.Mesh {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    this.add(m);
    return m;
  }

  /** Chamfered board / block, centred. */
  slab(c: number, x: number, y: number, z: number, w: number, h: number, d: number, rot?: V3, glow = false): T.Mesh {
    // slim parts get a plain block: a chamfer would cost more than it shows
    const m = this.place(Math.min(w, h, d) < 0.045 ? plain : chamfer, paint(c, glow, false), x, y, z);
    m.scale.set(w, h, d);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    return m;
  }

  /** Soft cushion-like block, centred. */
  puff(c: number, x: number, y: number, z: number, w: number, h: number, d: number, rot?: V3): T.Mesh {
    const m = this.place(pillow, paint(c, false, false), x, y, z);
    m.scale.set(w, h, d);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    return m;
  }

  /** Smooth ellipsoid with a finer mesh than Sculpture.orb. */
  blob(
    c: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry = rx,
    rz = rx,
    rot?: V3,
    glow = false,
    detail?: 0 | 1 | 2,
  ): T.Mesh {
    const big = Math.max(rx, ry, rz);
    const lod = detail ?? (big < 0.05 ? 0 : big < 0.16 ? 1 : 2);
    const m = this.place(lod === 0 ? ballLow : lod === 1 ? ballMid : ballHigh, paint(c, glow, false), x, y, z);
    m.scale.set(rx, ry, rz);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    return m;
  }

  /** Turned vessel from a profile of [radius, height] pairs, base at y. */
  lathe(c: number, pts: [number, number][], x: number, y: number, z: number, o: LatheOpts = {}): T.Mesh {
    const g = new T.LatheGeometry(
      pts.map((p) => new T.Vector2(p[0], p[1])),
      o.seg ?? 16,
    );
    const shaded = !!o.shade;
    if (o.shade) {
      const ys = pts.map((p) => p[1]);
      shadeY(g, o.shade[0], o.shade[1], Math.min(...ys), Math.max(...ys));
    }
    const m = this.place(g, paint(c, !!o.glow, shaded), x, y, z);
    if (o.rot) m.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
    return m;
  }

  /** Tapered cylinder with base at y. */
  col(c: number, x: number, y: number, z: number, rb: number, rt: number, h: number, seg = 12, glow = false): T.Mesh {
    const g = new T.CylinderGeometry(rt, rb, h, seg, 1);
    g.translate(0, h / 2, 0);
    return this.place(g, paint(c, glow, false), x, y, z);
  }

  /** Tapered limb / strut from a to b (radius r0 at a, r1 at b). */
  limb(c: number, a: V3, b: V3, r0: number, r1: number = r0, seg = 8, glow = false): T.Mesh {
    const dir = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    const g = new T.CylinderGeometry(r1, r0, len, seg, 1);
    g.translate(0, len / 2, 0);
    const m = this.place(g, paint(c, glow, false), a[0], a[1], a[2]);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    return m;
  }

  /** Round bar through a bent path (handles, hoops, hose, wire, rope). */
  tube(c: number, pts: V3[], r: number, o: { seg?: number; radial?: number; closed?: boolean; glow?: boolean } = {}) {
    const curve = new T.CatmullRomCurve3(
      pts.map((p) => new T.Vector3(p[0], p[1], p[2])),
      !!o.closed,
      'catmullrom',
      0.5,
    );
    const g = new T.TubeGeometry(curve, o.seg ?? 16, r, o.radial ?? 5, !!o.closed);
    return this.place(g, paint(c, !!o.glow, false), 0, 0, 0);
  }

  /** A hoop / torus of major radius R and tube r, lying flat (axis Y) unless rotated. */
  hoop(
    c: number,
    x: number,
    y: number,
    z: number,
    R: number,
    r: number,
    rot?: V3,
    seg = 20,
    glow = false,
    radial = 4,
  ): T.Mesh {
    const m = this.place(
      new T.TorusGeometry(R, r, radial, r < 0.012 ? Math.min(seg, 12) : seg),
      paint(c, glow, false),
      x,
      y,
      z,
    );
    m.rotation.set(Math.PI / 2, 0, 0);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    return m;
  }

  /** A single leaf, base at the given point, pointing along its +Z after rotation. */
  leaf(c: number, x: number, y: number, z: number, len: number, wide: number, rot: V3): T.Mesh {
    const m = this.place(leafShape, paint(c, false, false), x, y, z);
    m.scale.set(wide, len * 0.5, len);
    m.rotation.set(rot[0], rot[1], rot[2], 'YXZ');
    return m;
  }

  /** Leaves radiating around a point: a rosette or a tuft. */
  tuft(
    c: number,
    x: number,
    y: number,
    z: number,
    n: number,
    len: number,
    lift: number,
    seed: number,
    alt = c,
    wide = len * 0.55,
  ): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash2(i, seed, 3) * 0.7;
      const l = len * (0.75 + hash2(i, seed, 4) * 0.5);
      const up = lift + (hash2(i, seed, 5) - 0.5) * 0.5;
      this.leaf(i % 2 ? alt : c, x, y, z, l, wide * (l / len), [-up, a, 0]);
    }
  }

  /** A row of planks side by side along X (grain along X), tops flush at y+h/2. */
  boards(
    base: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    n: number,
    seed: number,
    gap = 0.006,
  ): void {
    const bw = d / n;
    for (let i = 0; i < n; i++) {
      const trim = hash2(i, seed, 9) * 0.04;
      this.slab(
        tone(base, 0.13, seed, i),
        x + (hash2(i, seed, 8) - 0.5) * 0.015,
        y,
        z - d / 2 + bw * (i + 0.5),
        w - trim,
        h,
        bw - gap,
      );
    }
  }

  /** Nail / rivet heads on a line. */
  studs(c: number, a: V3, b: V3, n: number, r = 0.011): void {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      this.blob(c, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r, r, r * 0.8);
    }
  }
}

/** Soft contact shadow stain on the floor: a thin dark slab that reads as grounding. */
export function groundShade(m: Craft, w: number, d: number, c = 0x3a2c22): void {
  m.puff(c, 0, 0.004, 0, w, 0.008, d);
}

export function finish(m: Craft): T.Group {
  const g = new T.Group();
  g.add(m);
  return g;
}

export interface Ctx {
  w: number;
  h: number;
  variant: number;
  winter: boolean;
}
export type Maker = (m: Craft, c: Ctx) => void;
