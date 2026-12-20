import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { clamp, noise } from './land.ts';
import { Sculpture, vary } from './sculpt.ts';

// Split, rounded granite with an iron-coloured seam and moss on exposed tops.
// The same rock family forms the islands' coast, mine mouths and ore nodes.
const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
solid.name = 'quarried-granite';
const base = [new T.IcosahedronGeometry(1, 0), new T.IcosahedronGeometry(1, 1), new T.IcosahedronGeometry(1, 2)];
const ores: Record<string, number> = {
  coal_rock: 0x272735,
  iron_rock: 0xc17145,
  gold_rock: 0xffc34d,
  diamond_rock: 0x53e2e7,
};
const names = new Set([
  'pebble',
  'rock',
  'rock_fall',
  'boulder',
  'boulder_wall',
  'cliff_face',
  'rim_rock',
  'den_stone',
  'cracked_rock',
  'crystal',
  'pillar',
  'stalagmite',
  'river_rock',
  'river_islet',
  'snow_pile',
  'shingle',
]);

export function granite(
  m: Sculpture,
  seed: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  hex: number,
  winter: boolean,
  moss: number,
  detail = 1,
) {
  const geo = base[detail]!.clone();
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const raw = new T.Color(hex);
  const slate = new T.Color(0x3c4851),
    ochre = new T.Color(0xab8874),
    green = new T.Color(0x627244);
  const snow = new T.Color(0xe1e8e7);
  const rgb = new T.Color();
  const roll = 0.22 * (hash2(seed, 413) - 0.5);
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i),
      b = pos.getY(i),
      c = pos.getZ(i);
    const n = noise(a * 3 + b * 0.67 + 2, c * 2.3 - b * 0.55 + 1, seed + 83);
    const f = 0.81 + n * 0.24;
    const v = (n - 0.5) * 0.15 + a * roll;
    const top = Math.min(0.78 + v, b);
    const corner = (q: number) => Math.sign(q) * Math.abs(q) ** 0.78;
    pos.setXYZ(i, corner(a) * f + 0.08 * b, corner(top) * (0.9 + n * 0.21) + v, corner(c) * f);
    const vein = Math.sin((b + a * 0.32 + c * 0.32) * 10 + n * 3);
    rgb.copy(raw).lerp(slate, clamp(0.6 - n));
    rgb.lerp(ochre, 0.24 * clamp((vein - 0.8) * 5));
    rgb.lerp(green, moss * clamp((b + n * 0.57 - 0.38) * 2.1));
    rgb.multiplyScalar(Math.min(1.13, 0.57 + 0.52 * n + 0.23 * b));
    if (winter) rgb.lerp(snow, clamp((b - 0.55 + 0.3 * (n - 0.5)) * 4));
    rgb.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const obj = new T.Mesh(geo, solid);
  obj.scale.set(w, h, d);
  obj.position.set(x, y, z);
  obj.rotation.y = hash2(42, seed) * Math.PI;
  m.add(obj);
  return obj;
}
export function makeStone(
  type: string,
  w: number,
  h: number,
  variant: number,
  winter: boolean,
  compact = false,
): T.Group | null {
  const ore = ores[type];
  if (!ore && !names.has(type)) return null;
  const m = new Sculpture();
  const seed = variant * 571 + type.length * 119;
  let step = 0;
  const rand = () => hash2(step++, seed, 128);
  const grey = variant % 2 ? 0x74716a : 0x6d6e72;
  if (type === 'snow_pile') {
    for (let i = 0; i < 7; i++)
      m.orb(
        vary(0xd9e3ed, i, seed, 0.07),
        (rand() - 0.5) * 0.56,
        0.06,
        (rand() - 0.5) * 0.48,
        0.27,
        0.12 + rand() * 0.2,
        0.22,
      );
  } else if (type === 'river_rock' || type === 'river_islet' || type === 'shingle' || type === 'pebble') {
    const large = type === 'river_islet';
    const gravel = type === 'shingle' || type === 'pebble';
    const n = large ? 9 : gravel ? 6 : 5;
    const size = large ? 1.05 : gravel ? 0.15 : 0.49;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + rand() * 0.25;
      const r = size * (i === 0 ? 0 : 0.86 + rand() * 0.68);
      const s = size * (i === 0 ? 1 : rand() * 0.39 + 0.21);
      const hex = gravel ? vary(0x8d8175, i, seed, 0.48) : vary(grey, i, seed, 0.37);
      // Hundreds of small stones line the water. Keep the outline and snow
      // of each main boulder, and use fewer faces for the pebbles beside it.
      // Pick once per model so the bank never changes as the camera moves.
      const detail = gravel || (compact && s < 0.33) ? 0 : i === 0 && (!compact || large) ? 2 : 1;
      granite(
        m,
        seed + i,
        Math.cos(a) * r,
        -0.02 + 0.083 * s,
        Math.sin(a) * r,
        s,
        s * (0.53 + rand() * 0.42),
        s * (0.61 + rand() * 0.46),
        hex,
        winter,
        0.9,
        detail,
      );
    }
  } else if (type === 'stalagmite' || type === 'crystal') {
    const crystal = type === 'crystal';
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const r = i === 0 ? 0 : rand() * 0.24 + 0.08;
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      const height = (i === 0 ? 1.42 : 0.28 + rand() * 0.71) * (crystal ? 0.87 : 1);
      const width = i === 0 ? 0.19 : 0.066 + rand() * 0.075;
      const col = crystal ? vary(i % 2 ? 0x5184b4 : 0x996ece, seed, i) : vary(grey, seed, i);
      const tip = crystal ? 0x96edff : col;
      const part = new Sculpture();
      part.post(col, 0, height * 0.35, 0, width, height * 0.7, !crystal);
      part.point(tip, 0, height * 0.85, 0, width * 1.05, height * 0.3);
      part.position.set(x, 0, z);
      part.rotation.set(z * 1.62, 0, -x * 1.62);
      if (crystal) part.orb(0x63c8f3, -width * 0.42, height * 0.49, width * 0.81, 0.018, height * 0.19, 0.015, true);
      m.add(part);
    }
  } else if (type === 'pillar') {
    for (let i = 0; i < 7; i++) {
      const end = i === 0 || i === 6;
      const hue = vary(0x807670, i, seed, 0.16);
      m.post(hue, 0, 0.173 + i * 0.35, 0, end ? 0.55 : 0.4, 0.34);
      if (end) m.box(0x625f5d, 0, i ? 2.48 : 0.045, 0, 0.96, 0.1, 0.96);
    }
    for (let i = 0; i < 9; i++)
      m.post(0x847e78, Math.cos(i * 0.698) * 0.389, 1.21, Math.sin(i * 0.698) * 0.389, 0.055, 1.72);
  } else if (type === 'cliff_face' || type === 'boulder_wall') {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const y = type === 'cliff_face' ? 1.64 : 0.78;
        granite(
          m,
          seed + i * 9 + j,
          i + 0.5 - w / 2,
          y * 0.38,
          j + 0.5 - h / 2,
          0.79,
          y * (0.62 + rand() * 0.43),
          0.76,
          grey,
          winter,
          0.32,
          2,
        );
      }
  } else {
    const tall = type === 'boulder' || type === 'rim_rock' || type === 'den_stone';
    const size = tall ? 0.68 : 0.48;
    granite(m, seed, 0, size * 0.38, 0, size, size * 0.95, size, grey, winter && !ore, tall ? 0.48 : 0.07, 2);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.399;
      const scale = size * (rand() * 0.35 + 0.14);
      granite(
        m,
        seed + 1 + i,
        Math.sin(a) * size * 0.79,
        scale * 0.23,
        Math.cos(a) * size * 0.79,
        scale,
        scale * 0.71,
        scale,
        grey,
        winter,
        0.12,
        0,
      );
    }
    if (type === 'cracked_rock') {
      const cracks: [number, number, number][] = [
        [0.041, 0.09, 0.447],
        [-0.071, 0.245, 0.461],
        [0.073, 0.383, 0.384],
        [-0.09, 0.491, 0.289],
        [0.057, 0.558, 0.102],
        [-0.09, 0.544, -0.147],
      ];
      for (let i = 1; i < cracks.length; i++) {
        const a = cracks[i - 1]!,
          b = cracks[i]!;
        m.between(0x151921, a, b, 0.046);
        m.between(0xfcac45, [a[0], a[1] + 0.021, a[2] + 0.035], [b[0], b[1] + 0.021, b[2] + 0.035], 0.013);
      }
      m.between(0x212022, cracks[2]!, [0.241, 0.456, 0.269], 0.028);
    }
    if (ore)
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const r = i * 0.036;
        const stone = m.box(
          vary(ore, i, seed, 0.23),
          Math.sin(a) * r,
          0.56 - r * r * 1.41,
          Math.cos(a) * r,
          0.113,
          0.152 + rand() * 0.091,
          0.103,
          type === 'diamond_rock',
        );
        stone.rotation.set(rand() * 0.6, a, rand() - 0.5);
      }
  }
  return m;
}
