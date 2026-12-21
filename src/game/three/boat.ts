import * as T from 'three';
import { WATER } from './land.ts';
import type { LightPoint } from './lighting.ts';
import { bake, Sculpture, vary } from './sculpt.ts';

type Vertex = [number, number, number];
const oak = 0x724633,
  deck = 0xac7650,
  paint = 0x365558,
  brass = 0xe6b268,
  iron = 0x303132,
  rope = 0xb59262;

/** Strakes run along the curve of the hull, with the bow raised at -Z. */
export function dinghy(): T.Group {
  const m = new Sculpture();
  const rails = (t: number, side: number, lift: number): Vertex => {
    const z = t * 2.92 - 1.46;
    const w = (1 - (t * 2 - 1) ** 2) ** 0.61 * 0.511;
    const bow = 0.15 * (1 - t) ** 5 + 0.049 * t ** 5;
    return [side * w * (0.67 + 0.33 * lift), bow - 0.155 + 0.51 * lift, z];
  };
  const shell: T.Vector3[] = [];
  const colour: T.Color[] = [];
  const panel = (pts: Vertex[], col: number) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      shell.push(new T.Vector3(...pts[i]!));
      colour.push(new T.Color(col));
    }
  };
  for (let i = 0; i < 12; i++) {
    const t = i / 12,
      u = (i + 1) / 12;
    panel([rails(t, -1, 0), rails(u, -1, 0), rails(u, 1, 0), rails(t, 1, 0)], oak);
    for (const side of [-1, 1]) {
      const p = (x: number, h: number) => rails(x, side, h);
      for (let j = 0; j < 5; j++) {
        const a = j / 5,
          b = (j + 1) / 5;
        panel([p(t, a), p(t, b), p(u, b), p(u, a)], vary(j === 3 ? paint : oak, j, 24, 0.25));
        if (j > 0) m.between(j === 4 ? brass : 0x47281d, p(t, a), p(u, a), 0.012);
      }
      m.between(deck, p(t, 1), p(u, 1), 0.044);
      if (i % 2) m.between(0x57331f, p(t, 0), p(t, 1), 0.041, true);
      for (const h of [0.3, 0.8]) m.orb(iron, ...p(t, h), 0.013);
    }
    const half = rails(t, 1, 0.41)[0];
    if (half > 0.02) m.box(vary(deck, 5, i, 0.31), 0, 0.063, t * 2.92 - 1.46, half * 2, 0.046, 0.215);
  }
  const body = new T.BufferGeometry().setFromPoints(shell);
  body.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      colour.flatMap((c) => [c.r, c.g, c.b]),
      3,
    ),
  );
  body.computeVertexNormals();
  m.add(new T.Mesh(body, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })));
  for (const z of [-0.71, -0.06, 0.64]) {
    const span = rails(z / 2.92 + 0.5, 1, 0.86)[0];
    const saddle = m.box(deck, 0, 0.28, z, span * 2, 0.06, 0.22);
    saddle.rotation.y = 0.028;
    for (const sign of [-1, 1]) m.orb(iron, sign * (span - 0.071), 0.31, z, 0.013);
  }
  for (const s of [-1, 1]) {
    const a: Vertex = [s * 0.2, 0.39, -0.89],
      b: Vertex = [s * 0.35, 0.41, 0.69];
    m.between(0xd3a773, a, b, 0.022);
    m.box(0x9f6242, s * 0.37, 0.41, 0.84, 0.144, 0.047, 0.42).rotation.y = s * 0.11;
    m.between(iron, [s * 0.33, 0.405, 0.51], [s * 0.342, 0.411, 0.65], 0.029);
  }
  for (let j = 0; j < 6; j++) m.ring(rope, 0.061, 0.121 + j * 0.025, 0.25, 0.175 - j * 0.008).rotation.x = Math.PI / 2;
  m.post(oak, 0, 0.308, 1.11, 0.083, 0.49);
  m.post(iron, 0, 0.55, 1.11, 0.094, 0.052);
  m.box(iron, 0, 0.429, 0.81, 0.25, 0.053, 0.25);
  m.box(0xffb84b, 0, 0.563, 0.81, 0.192, 0.26, 0.192, true);
  for (const s of [-1, 1]) for (const d of [-1, 1]) m.post(iron, s * 0.102, 0.561, 0.81 + d * 0.102, 0.013, 0.261);
  m.box(brass, 0, 0.71, 0.81, 0.24, 0.05, 0.24);
  m.point(iron, 0, 0.77, 0.81, 0.164, 0.12);
  m.ring(brass, 0, 0.86, 0.81, 0.064);
  m.box(paint, 0, 0.218, -0.402, 0.35, 0.29, 0.28);
  for (const x of [-0.124, 0.124]) m.box(iron, x, 0.219, -0.4, 0.017, 0.3, 0.294);
  m.box(brass, 0, 0.26, -0.246, 0.07, 0.08, 0.018);
  return m;
}

export class Mooring {
  readonly root = new T.Group();
  private readonly hull: T.Mesh;
  private readonly mooring: T.Mesh;
  private readonly lamp: LightPoint = { x: 0, y: 0, z: 0, power: 4, radius: 1.84 };
  constructor(material: T.Material) {
    const boat = dinghy();
    this.hull = new T.Mesh(bake(boat, -1), material);
    this.hull.position.set(82.05, WATER, 44.07);
    this.hull.rotation.order = 'YXZ';
    this.hull.name = 'Ferryman’s boat';
    const mooring = new Sculpture();
    mooring.post(oak, 0, 0, 0, 0.079, 1.1, true);
    mooring.post(iron, 0, 0.48, 0, 0.073, 0.064);
    for (let j = 0; j < 4; j++) mooring.post(rope, 0, 0.31 + j * 0.036, 0, 0.087, 0.034);
    let prev: Vertex = [0, 0.35, 0];
    for (let j = 1; j <= 12; j++) {
      const f = j / 12;
      const next: Vertex = [0.096 * f, 0.35 + 0.117 * f - 0.18 * Math.sin(f * Math.PI), 0.65 * f];
      mooring.between(rope, prev, next, 0.016);
      prev = next;
    }
    this.mooring = new T.Mesh(bake(mooring, -1), material);
    this.mooring.position.set(82.49, WATER, 42.07);
    for (const m of [this.hull, this.mooring]) m.castShadow = m.receiveShadow = true;
    this.root.add(this.hull, this.mooring);
  }
  update(time: number, reduced: boolean, lights: LightPoint[], changed: boolean): void {
    const t = reduced ? 0 : time;
    const b = this.hull;
    b.rotation.set(0.018 * Math.cos(t * 2.09), -0.412 + 0.019 * Math.sin(t * 0.71), 0.042 * Math.sin(t * 1.78));
    b.position.y = WATER + 0.022 * Math.sin(t * 1.31);
    this.lamp.x = b.position.x + Math.sin(b.rotation.y) * 0.81;
    this.lamp.y = b.position.y + 0.61;
    this.lamp.z = b.position.z + Math.cos(b.rotation.y) * 0.81;
    if (changed) lights.push(this.lamp);
  }
  dispose(): void {
    this.hull.geometry.dispose();
    this.mooring.geometry.dispose();
    this.root.clear();
  }
}
