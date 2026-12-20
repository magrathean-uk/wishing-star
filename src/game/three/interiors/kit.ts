// Joinery, upholstery and turnery for the furnished rooms. Every part is sculpted once into a Sculpture and later
// flattened by bake(); nothing here is touched per frame, and the colour cache only ever holds palette entries.
import * as T from 'three';
import { Sculpture } from '../sculpt.ts';

export type V3 = [number, number, number];
export type Maker = (m: Kit, w: number, h: number, variant: number, winter: boolean) => void;

/** One shared palette so every house stays in the same golden, slightly weathered key. */
export const P = {
  oak: 0xa5744a,
  oakDark: 0x7a4f33,
  walnut: 0x65402c,
  pine: 0xc79c63,
  blond: 0xdcc08c,
  ebony: 0x2e2420,
  iron: 0x343033,
  slate: 0x3b474b,
  brass: 0xc29346,
  brassHi: 0xe0b765,
  copper: 0xa8603a,
  cream: 0xf0e2bf,
  linen: 0xe3d3ae,
  paper: 0xeadcb8,
  kraft: 0xb98f5d,
  berry: 0xa0303f,
  wine: 0x6c2434,
  rose: 0xc4817b,
  plum: 0x7b3b5a,
  moss: 0x4e6c46,
  leaf: 0x3f6a44,
  leafDeep: 0x2d5240,
  pineGreen: 0x2f5446,
  sage: 0x8ba17c,
  teal: 0x2f6c6a,
  denim: 0x4b6b8d,
  sky: 0x8ab0bd,
  mustard: 0xca963d,
  rust: 0xb45a30,
  terracotta: 0xb4663f,
  clay: 0x8e5236,
  stone: 0x8d8778,
  snow: 0xeef0f2,
  mud: 0x5a4330,
  gold: 0xf0c25a,
  glow: 0xffc874,
  chalk: 0xf0ece0,
  board: 0x2d4540,
  apple: 0xb83a34,
  appleGreen: 0x9bb04f,
};

const paints = new Map<number, T.MeshStandardMaterial>();
function paint(hex: number, glow: boolean): T.MeshStandardMaterial {
  const key = hex * 2 + (glow ? 1 : 0);
  let m = paints.get(key);
  if (!m) {
    m = new T.MeshStandardMaterial({ color: hex, emissive: glow ? hex : 0 });
    paints.set(key, m);
  }
  return m;
}
const shade = new T.Color();
/** Quantised shade of a base colour. Five steps keep the colour cache bounded while stopping boards from looking cloned. */
export function tone(hex: number, i: number, k = 0.16): number {
  const step = ((i % 5) + 5) % 5;
  shade.setHex(hex).multiplyScalar(1 - k + (step / 4) * k * 2);
  return shade.getHex();
}
/** Mix two colours (not cached: only used for palette-level combinations). */
export function mix(a: number, b: number, t: number): number {
  shade.setHex(a).lerp(new T.Color(b), t);
  return shade.getHex();
}
const unit = (i: number): number => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const rnd = unit;

const BOX = new T.BoxGeometry();
/** Radial/segment budget by size: small parts get few facets, large ones keep a round silhouette. */
const facets = (r: number, seg: number): number => Math.max(5, Math.min(seg, Math.round(4 + r * 26)));
function chamferGeo(w: number, h: number, d: number, b: number): T.BufferGeometry {
  const hw = Math.max(0.0005, w / 2 - b),
    hh = Math.max(0.0005, h / 2 - b);
  const shape = new T.Shape([
    new T.Vector2(-hw, -hh),
    new T.Vector2(hw, -hh),
    new T.Vector2(hw, hh),
    new T.Vector2(-hw, hh),
  ]);
  const depth = Math.max(0.0005, d - 2 * b);
  const g = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: b,
    bevelThickness: b,
    curveSegments: 1,
    steps: 1,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}
/** A superellipsoid: k=1 is an ellipsoid, smaller k squares it up into a plump cushion or loaf. */
function blobGeo(w: number, h: number, d: number, k: number, seg: number, pinch: number): T.BufferGeometry {
  const g = new T.SphereGeometry(0.5, seg, Math.max(4, Math.round(seg * 0.65)));
  const p = g.getAttribute('position');
  const e = k;
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) * 2,
      ny = p.getY(i) * 2,
      nz = p.getZ(i) * 2;
    const f = (v: number) => Math.sign(v) * Math.abs(v) ** e;
    const x = f(nx),
      y = f(ny),
      z = f(nz);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    const s = 1 - pinch * edge ** 4;
    p.setXYZ(i, (x * w) / 2, (y * h * s) / 2, (z * d) / 2);
  }
  g.computeVertexNormals();
  return g;
}
function leafGeo(len: number, wid: number): T.BufferGeometry {
  const s = new T.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(wid * 0.62, len * 0.32, wid * 0.08, len);
  s.quadraticCurveTo(-wid * 0.62, len * 0.32, 0, 0);
  const g = new T.ExtrudeGeometry(s, {
    depth: wid * 0.04,
    bevelEnabled: false,
    curveSegments: 3,
  });
  g.translate(0, 0, -wid * 0.02);
  return g;
}

export class Kit extends Sculpture {
  put(geo: T.BufferGeometry, c: number, x: number, y: number, z: number, glow = false): T.Mesh {
    const mesh = new T.Mesh(geo, paint(c, glow));
    mesh.position.set(x, y, z);
    this.add(mesh);
    return mesh;
  }
  /** Timber (or anything hard-edged) with a small bevel that catches the light. Centre-origin. */
  chamfer(c: number, x: number, y: number, z: number, w: number, h: number, d: number, b = 0.014): T.Mesh {
    if (Math.min(w, h, d) < 0.04) {
      const part = this.put(BOX, c, x, y, z);
      part.scale.set(w, h, d);
      return part;
    }
    return this.put(chamferGeo(w, h, d, Math.min(b, w / 2.2, h / 2.2, d / 2.2)), c, x, y, z);
  }
  /** Bottom-centred variant of chamfer; most furniture is easier to think of standing on the floor. */
  slab(c: number, x: number, y0: number, z: number, w: number, h: number, d: number, b = 0.014): T.Mesh {
    return this.chamfer(c, x, y0 + h / 2, z, w, h, d, b);
  }
  /** Plain box standing on y0 (for hidden or tiny members). */
  cube(c: number, x: number, y0: number, z: number, w: number, h: number, d: number, glow = false): T.Mesh {
    const part = this.put(BOX, c, x, y0 + h / 2, z, glow);
    part.scale.set(w, h, d);
    return part;
  }
  blob(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    k = 0.75,
    seg = 10,
    glow = false,
  ): T.Mesh {
    return this.put(blobGeo(w, h, d, k, facets(Math.max(w, h, d) / 2, seg), 0), c, x, y, z, glow);
  }
  /** Stuffed cushion: squarish, with edges pinched into a seam. */
  pillow(c: number, x: number, y: number, z: number, w: number, h: number, d: number, seg = 10): T.Mesh {
    return this.put(blobGeo(w, h, d, 0.62, Math.min(seg, 10), 0.72), c, x, y, z);
  }
  /** Turned or thrown vessel from [radius, height] pairs, closed at both ends. */
  turn(
    c: number,
    x: number,
    y: number,
    z: number,
    profile: [number, number][],
    seg = 14,
    sx = 1,
    sz = sx,
    glow = false,
  ): T.Mesh {
    const pts = profile.map(([r, h]) => new T.Vector2(Math.max(0.0001, r), h));
    if (profile[0]![0] > 0.0003) pts.unshift(new T.Vector2(0.0001, profile[0]![1]));
    const last = profile[profile.length - 1]!;
    if (last[0] > 0.0003) pts.push(new T.Vector2(0.0001, last[1]));
    const rMax = profile.reduce((a, p) => Math.max(a, p[0]), 0);
    const mesh = this.put(new T.LatheGeometry(pts, facets(rMax, seg)), c, x, y, z, glow);
    mesh.scale.set(sx, 1, sz);
    return mesh;
  }
  cyl(
    c: number,
    x: number,
    y0: number,
    z: number,
    rBottom: number,
    rTop: number,
    h: number,
    seg = 12,
    glow = false,
  ): T.Mesh {
    return this.put(
      new T.CylinderGeometry(rTop, rBottom, h, facets(Math.max(rTop, rBottom), seg)),
      c,
      x,
      y0 + h / 2,
      z,
      glow,
    );
  }
  /** A ring (torus) with a facet budget that follows its size. Lies in the XY plane; rotate to taste. */
  torus(c: number, x: number, y: number, z: number, R: number, r: number, arc = Math.PI * 2): T.Mesh {
    const radial = r < 0.012 ? 3 : r < 0.03 ? 4 : 6;
    const around = Math.max(8, Math.min(26, Math.round(R * 70)));
    return this.put(new T.TorusGeometry(R, r, radial, around, arc), c, x, y, z);
  }
  /** A cylinder lying along Z (default) or X: bolsters, rolled arms, logs, rolling pins. */
  lay(c: number, x: number, y: number, z: number, r: number, len: number, axis: 'x' | 'z' = 'z', seg = 12, rEnd = r) {
    const mesh = this.put(new T.CylinderGeometry(rEnd, r, len, facets(Math.max(r, rEnd), seg)), c, x, y, z);
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    else mesh.rotation.z = -Math.PI / 2;
    return mesh;
  }
  /** Round rod between two points. */
  rod(c: number, a: V3, b: V3, r: number, seg = 7): T.Mesh {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const mesh = this.put(
      new T.CylinderGeometry(r, r, v.length(), r < 0.012 ? 4 : facets(r * 2, seg)),
      c,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
    );
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    return mesh;
  }
  /** Square bar between two points (boards, braces) with a given thickness and width across Z-ish. */
  bar(c: number, a: V3, b: V3, t: number, wid = t): T.Mesh {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const mesh = this.put(BOX, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    mesh.scale.set(t, v.length(), wid);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    return mesh;
  }
  /** A smooth pipe along a curve: rope, handle, stem, tail, scarf, wire. */
  tube(c: number, pts: V3[], r: number, segs = 14, radial = 6, closed = false): T.Mesh {
    const curve = new T.CatmullRomCurve3(
      pts.map((p) => new T.Vector3(p[0], p[1], p[2])),
      closed,
    );
    const rad = r < 0.008 ? 3 : r < 0.016 ? 4 : Math.min(radial, 6);
    return this.put(new T.TubeGeometry(curve, Math.min(segs, r < 0.012 ? 10 : 16), r, rad, closed), c, 0, 0, 0);
  }
  /** A pointed leaf rooted at the origin of its own frame. yaw turns about Y, pitch is its elevation above the horizontal. */
  leaf(c: number, x: number, y: number, z: number, len: number, wid: number, yaw: number, pitch: number, roll = 0) {
    const mesh = this.put(leafGeo(len, wid), c, x, y, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(Math.PI / 2 - pitch, yaw, roll);
    return mesh;
  }
  /** Extruded silhouette in the XY plane (thickness along Z, centred), given as polygon points. */
  flat(c: number, pts: [number, number][], depth: number, x: number, y: number, z: number, glow = false): T.Mesh {
    const shape = new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1])));
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, -depth / 2);
    return this.put(g, c, x, y, z, glow);
  }
  /** A flat disc/ring face-on (axis +Z) for roundels, clock faces, plates seen from the side. */
  disc(c: number, x: number, y: number, z: number, r: number, t: number, seg = 18, glow = false): T.Mesh {
    const mesh = this.put(new T.CylinderGeometry(r, r, t, facets(r, seg)), c, x, y, z, glow);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }
  /** Tint-and-place helper: group builder with local transform, so a sub-assembly can be reused and rotated. */
  sub(x: number, y: number, z: number, yaw = 0): Kit {
    const g = new Kit();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    this.add(g);
    return g;
  }
}

/** Stiff stroke letters on a 3x5 grid for chalk, ink and paint. */
const GLYPHS: Record<string, [number, number][][]> = {
  A: [
    [
      [0, 0],
      [0, 3],
      [1.5, 5],
      [3, 3],
      [3, 0],
    ],
    [
      [0, 2],
      [3, 2],
    ],
  ],
  B: [
    [
      [0, 0],
      [0, 5],
      [2.4, 5],
      [3, 4.2],
      [2.4, 2.6],
      [0, 2.6],
    ],
    [
      [2.4, 2.6],
      [3, 1.6],
      [2.4, 0],
      [0, 0],
    ],
  ],
  C: [
    [
      [3, 4.4],
      [2, 5],
      [0.6, 4.4],
      [0, 3],
      [0, 2],
      [0.6, 0.6],
      [2, 0],
      [3, 0.6],
    ],
  ],
  D: [
    [
      [0, 0],
      [0, 5],
      [1.8, 5],
      [3, 3.8],
      [3, 1.2],
      [1.8, 0],
      [0, 0],
    ],
  ],
  E: [
    [
      [3, 5],
      [0, 5],
      [0, 0],
      [3, 0],
    ],
    [
      [0, 2.5],
      [2.2, 2.5],
    ],
  ],
  F: [
    [
      [3, 5],
      [0, 5],
      [0, 0],
    ],
    [
      [0, 2.5],
      [2.2, 2.5],
    ],
  ],
  G: [
    [
      [3, 4.4],
      [2, 5],
      [0.6, 4.4],
      [0, 3],
      [0, 2],
      [0.6, 0.6],
      [2, 0],
      [3, 0.8],
      [3, 2.2],
      [1.7, 2.2],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 5],
    ],
    [
      [3, 0],
      [3, 5],
    ],
    [
      [0, 2.5],
      [3, 2.5],
    ],
  ],
  I: [
    [
      [1.5, 0],
      [1.5, 5],
    ],
    [
      [0.5, 5],
      [2.5, 5],
    ],
    [
      [0.5, 0],
      [2.5, 0],
    ],
  ],
  K: [
    [
      [0, 0],
      [0, 5],
    ],
    [
      [3, 5],
      [0, 2.2],
      [3, 0],
    ],
  ],
  L: [
    [
      [0, 5],
      [0, 0],
      [3, 0],
    ],
  ],
  M: [
    [
      [0, 0],
      [0, 5],
      [1.5, 2.8],
      [3, 5],
      [3, 0],
    ],
  ],
  N: [
    [
      [0, 0],
      [0, 5],
      [3, 0],
      [3, 5],
    ],
  ],
  O: [
    [
      [1.5, 0],
      [0.4, 0.8],
      [0, 2.5],
      [0.4, 4.2],
      [1.5, 5],
      [2.6, 4.2],
      [3, 2.5],
      [2.6, 0.8],
      [1.5, 0],
    ],
  ],
  P: [
    [
      [0, 0],
      [0, 5],
      [2.4, 5],
      [3, 4],
      [2.4, 2.6],
      [0, 2.6],
    ],
  ],
  R: [
    [
      [0, 0],
      [0, 5],
      [2.4, 5],
      [3, 4],
      [2.4, 2.6],
      [0, 2.6],
    ],
    [
      [1.4, 2.6],
      [3, 0],
    ],
  ],
  S: [
    [
      [3, 4.3],
      [2, 5],
      [0.6, 4.6],
      [0, 3.8],
      [0.6, 2.8],
      [2.4, 2.2],
      [3, 1.2],
      [2.2, 0.2],
      [1, 0],
      [0, 0.7],
    ],
  ],
  T: [
    [
      [0, 5],
      [3, 5],
    ],
    [
      [1.5, 5],
      [1.5, 0],
    ],
  ],
  U: [
    [
      [0, 5],
      [0, 1],
      [0.8, 0],
      [2.2, 0],
      [3, 1],
      [3, 5],
    ],
  ],
  W: [
    [
      [0, 5],
      [0.8, 0],
      [1.5, 3],
      [2.2, 0],
      [3, 5],
    ],
  ],
  Y: [
    [
      [0, 5],
      [1.5, 2.6],
      [3, 5],
    ],
    [
      [1.5, 2.6],
      [1.5, 0],
    ],
  ],
  '0': [
    [
      [1.5, 0],
      [0.4, 0.8],
      [0, 2.5],
      [0.4, 4.2],
      [1.5, 5],
      [2.6, 4.2],
      [3, 2.5],
      [2.6, 0.8],
      [1.5, 0],
    ],
  ],
  '1': [
    [
      [0.5, 4],
      [1.7, 5],
      [1.7, 0],
    ],
    [
      [0.6, 0],
      [2.8, 0],
    ],
  ],
  '2': [
    [
      [0.2, 4],
      [1, 5],
      [2.2, 5],
      [3, 4],
      [2.8, 3],
      [0, 0],
      [3, 0],
    ],
  ],
  '3': [
    [
      [0.2, 4.4],
      [1.2, 5],
      [2.4, 4.8],
      [3, 3.8],
      [2.2, 2.7],
      [1.2, 2.6],
    ],
    [
      [2.2, 2.7],
      [3, 1.6],
      [2.4, 0.3],
      [1.2, 0],
      [0.1, 0.6],
    ],
  ],
  '4': [
    [
      [2.4, 0],
      [2.4, 5],
      [0, 1.6],
      [3, 1.6],
    ],
  ],
  '5': [
    [
      [2.8, 5],
      [0.4, 5],
      [0.2, 2.8],
      [1.6, 3.2],
      [2.8, 2.4],
      [3, 1.2],
      [2.2, 0.1],
      [1, 0],
      [0, 0.8],
    ],
  ],
  '+': [
    [
      [0.5, 2.5],
      [2.5, 2.5],
    ],
    [
      [1.5, 1.5],
      [1.5, 3.5],
    ],
  ],
  '-': [
    [
      [0.5, 2.5],
      [2.5, 2.5],
    ],
  ],
  '=': [
    [
      [0.3, 1.7],
      [2.7, 1.7],
    ],
    [
      [0.3, 3.3],
      [2.7, 3.3],
    ],
  ],
  '!': [
    [
      [1.5, 5],
      [1.5, 1.6],
    ],
    [
      [1.5, 0.2],
      [1.5, 0],
    ],
  ],
  '.': [
    [
      [1.5, 0.2],
      [1.5, 0],
    ],
  ],
};
/**
 * Lettering made of fine bars on a plane facing +Z (yawed by `yaw`). `size` is the letter height; `x` is the middle of
 * the line, `y` the baseline. Returns the width used.
 */
export function stroke(
  m: Kit,
  text: string,
  c: number,
  x: number,
  y: number,
  z: number,
  size: number,
  weight = size * 0.075,
): number {
  const s = size / 5;
  const adv = 4.4 * s;
  const total = text.length * adv - 1.4 * s;
  let left = x - total / 2;
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (g) {
      for (const line of g) {
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1]!,
            b = line[i]!;
          m.bar(c, [left + a[0] * s, y + a[1] * s, z], [left + b[0] * s, y + b[1] * s, z], weight, weight * 0.8);
        }
      }
    }
    left += adv;
  }
  return total;
}

/** A leaning row of books. Spines face +Z. `h` is the typical height, the row is w wide. Returns the count. */
export function bookRow(m: Kit, x: number, y0: number, z: number, w: number, h: number, depth: number, seed: number) {
  const cols = [0x8a3f43, 0x37635c, 0x3d6f78, 0xa4622e, 0x683a4c, 0x3a3a4c, 0x7a6a35, 0x4f5f3c];
  let at = -w / 2;
  let i = 0;
  while (at < w / 2 - 0.05) {
    const bw = 0.045 + unit(seed * 13 + i) * 0.05;
    if (at + bw > w / 2) break;
    const bh = h * (0.74 + unit(seed * 7 + i * 3) * 0.26);
    const col = tone(cols[(i * 3 + seed) % cols.length]!, i + seed);
    const lean = i % 9 === 8 ? 0.2 : 0;
    const bd = depth * (0.86 + unit(i + seed * 5) * 0.14);
    const book = m.cube(col, x + at + bw / 2, y0, z, bw * 0.94, bh, bd);
    if (lean) {
      book.rotation.z = -lean;
      book.position.x += 0.02;
    }
    if (!lean) {
      m.cube(P.cream, x + at + bw / 2, y0 + 0.004, z - 0.012, bw * 0.86, bh * 0.97, bd * 0.94);
      m.cube(P.brass, x + at + bw / 2, y0 + bh * 0.82, z + bd / 2 + 0.003, bw * 0.96, 0.012, 0.006);
      m.cube(P.brass, x + at + bw / 2, y0 + bh * 0.2, z + bd / 2 + 0.003, bw * 0.96, 0.012, 0.006);
      if (i % 3 === 0) m.cube(P.cream, x + at + bw / 2, y0 + bh * 0.46, z + bd / 2 + 0.003, bw * 0.6, 0.05, 0.006);
    }
    at += bw + 0.004;
    i++;
  }
  return i;
}

/** Holly sprig with berries; the one winter flourish most houses share. */
export function holly(m: Kit, x: number, y: number, z: number, s = 1, yaw = 0): void {
  for (let i = 0; i < 5; i++) {
    const a = yaw + (i - 2) * 0.62;
    const l = m.leaf(i % 2 ? P.leaf : P.leafDeep, x, y, z, 0.15 * s, 0.075 * s, a, 1.15);
    l.rotation.z = (i - 2) * 0.1;
  }
  for (let i = 0; i < 3; i++)
    m.blob(
      P.berry,
      x + (i - 1) * 0.026 * s,
      y + 0.018 * s,
      z + 0.025 * s * (i % 2),
      0.04 * s,
      0.04 * s,
      0.04 * s,
      1,
      6,
    );
}

/** A soft round bow of ribbon. Faces +Z. */
export function bow(m: Kit, c: number, x: number, y: number, z: number, s = 1): void {
  for (const side of [-1, 1]) {
    const loop = m.blob(c, x + side * 0.05 * s, y, z, 0.07 * s, 0.045 * s, 0.026 * s, 0.9, 7);
    loop.rotation.z = side * 0.35;
    m.cube(c, x + side * 0.05 * s, y - 0.045 * s, z, 0.022 * s, 0.07 * s, 0.01).rotation.z = side * 0.25;
  }
  m.blob(c, x, y, z + 0.01 * s, 0.032 * s, 0.032 * s, 0.03 * s, 1, 6);
}

/** Warm yellow lamp light that the shader will lift at night. */
export const WARM = 0xffc46d;

export function bounds(root: T.Object3D): T.Box3 {
  root.updateWorldMatrix(true, true);
  return new T.Box3().setFromObject(root);
}

/**
 * Polygon governor: when a model is over its triangle ceiling, drop the smallest parts first (studs, berries, nail
 * heads: things only a pixel or two across at game scale). Structural parts and lit parts are never removed.
 */
export function trim(root: Kit, ceiling: number): void {
  const parts: { mesh: T.Mesh; size: number; tris: number }[] = [];
  const box = new T.Box3(),
    sz = new T.Vector3();
  let total = 0;
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const g = o.geometry as T.BufferGeometry;
    const tris = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    total += tris;
    const mat = o.material as T.MeshStandardMaterial;
    if (mat.emissive.getHex() !== 0) return;
    box.setFromObject(o).getSize(sz);
    const size = Math.max(sz.x, sz.y, sz.z);
    if (size < 0.14) parts.push({ mesh: o, size, tris });
  });
  if (total <= ceiling) return;
  parts.sort((a, b) => a.size - b.size || b.tris - a.tris);
  for (const p of parts) {
    if (total <= ceiling) break;
    p.mesh.parent?.remove(p.mesh);
    p.mesh.geometry.dispose();
    total -= p.tris;
  }
}
