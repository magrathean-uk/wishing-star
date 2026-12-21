import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { Sculpture, vary } from './sculpt.ts';
import { granite } from './stone.ts';

const grey = new T.MeshStandardMaterial({ vertexColors: true });
grey.name = 'quarried-granite';

// Cooling lava contracts into long, usually hexagonal prisms. Each column
// has a broken cap, a slight lean and a dark fracture across the shaft.
function column(p: Sculpture, seed: number, x: number, z: number, r: number, h: number, winter: boolean): void {
  const points: number[] = [],
    colours: number[] = [];
  const rand = (k: number) => hash2(seed, 406, k);
  const n = rand(1) > 0.19 ? 6 : 5;
  const cut = 0.25 + rand(6) * 0.42;
  const tilt = (rand(5) - 0.5) * 0.146;
  const slope = (rand(10) - 0.5) * 0.623;
  const thick = r * (0.159 + rand(8) * 0.11);
  const base = new T.Color(vary(rand(12) > 0.45 ? 0x514a53 : 0x464150, seed, 5, 0.29));
  const chips = new T.Color(0x9897a1);
  const snow = new T.Color(0xe6e9f3);
  const levels = [-0.36, cut * h - 0.019, cut * h, cut * h + 0.028, h - thick, h];
  const width = [1.23, 0.998, 0.901, 0.984, 0.939, 0.755];
  const shade = [0.561, 0.81, 0.331, 0.92, 1.126, 1.19];
  const v = (i: number, k: number) => {
    const a = (i / n) * Math.PI * 2 + rand(2) * 0.556;
    const y = levels[k]!;
    const t = rand(i + 30) * 0.18 + 0.92;
    const radius = width[k]! * r * t;
    const u = radius * Math.cos(a),
      w = radius * Math.sin(a);
    points.push(u + tilt * y, y + u * slope + w * 0.167, w);
    const c = base.clone().multiplyScalar(shade[k]! * (0.88 + rand(i + 42) * 0.24));
    if (k === 5) c.lerp(winter ? snow : chips, winter ? 0.91 : 0.248);
    colours.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < levels.length - 1; k++) {
      v(i, k);
      v(i, k + 1);
      v(j, k + 1);
      v(i, k);
      v(j, k + 1);
      v(j, k);
    }
    v(j, 5);
    v(i, 5);
    points.push(tilt * h, h + 0.013, 0);
    const c = winter ? snow : chips;
    colours.push(c.r, c.g, c.b);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const chunk = new T.Mesh(geo, grey);
  chunk.position.set(x, 0, z);
  p.add(chunk);
}

export function outcrop(variant: number, winter: boolean): Sculpture {
  const p = new Sculpture();
  const seed = 171 + variant * 49;
  const height = [1.261, 1.583, 0.945, 2.06][variant % 4]!;
  column(p, seed, 0, 0, 0.373, height, winter);
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI * k) / 3;
    const x = 0.451 * Math.cos(a),
      z = 0.451 * Math.sin(a);
    const h = 0.274 + 0.743 * hash2(k, seed, 653);
    column(p, seed + k + 1, x, z, 0.194 + hash2(26, k, seed) * 0.092, h * height, winter);
    granite(p, k + seed, 0.624 * Math.cos(a), 0.019, 0.624 * Math.sin(a), 0.218, 0.219, 0.174, 0x453941, winter, 0, 0);
  }
  return p;
}

/** Low chips and oxidised rubble sit just above the floor, never at the
 * height or saturation of an ore node or a collectible. */
export function scree(variant: number, winter: boolean, vent: boolean): Sculpture {
  const p = new Sculpture();
  const seed = 1376 + variant * 97 + (vent ? 53 : 0);
  for (let j = 0; j < 15; j++) {
    const theta = j * 2.4;
    const f = (k: number) => hash2(j, seed, k);
    const reach = 0.057 + 0.41 * f(41) + (vent ? 0.157 : 0);
    const r = 0.034 + f(42) ** 2 * (vent ? 0.165 : 0.088);
    const x = Math.sin(theta) * reach,
      z = Math.cos(theta) * reach;
    const hue = j % 4 ? 0x494451 : 0x8c5a48;
    granite(p, seed + j, x, -0.016, z, r * 1.18, r * 0.773, r * 0.819, hue, winter, 0, 0);
  }
  if (vent) {
    p.userData.chimneys = [new T.Vector3(0, 0.134, 0)];
    for (let n = 0; n < 9; n++) {
      const a = 2.4 * n;
      const r = 0.09 + hash2(173, n, seed) * 0.154;
      p.orb(n % 3 ? 0x9b2814 : 0xe66b13, Math.sin(a) * r, 0.039, Math.cos(a) * r, 0.041, 0.014, 0.026, true);
    }
  }
  return p;
}
