import type * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { sconce, star } from '../decoration.ts';
import { Sculpture, vary } from '../sculpt.ts';
import type { Bay } from '../window.ts';

export type Mount = (model: Sculpture, name: string, x: number, y: number, z: number) => T.Mesh;
export type Animate = ((seconds: number) => void)[];
const bronze = 0xbf7433,
  gold = 0xecad52,
  iron = 0x242830,
  oak = 0x87502b,
  deep = 0x502518;
const tau = 2 * Math.PI;

export function masonry(p: Sculpture, h: number, i: number, j: number, stone: boolean): void {
  if (h <= 0.97) return;
  const height = h - 0.815;
  const n = Math.max(1, Math.round(height / (stone ? 0.345 : 0.221)));
  const dy = height / n;
  const count = stone ? 2 : 3;
  p.box(stone ? 0x515154 : 0x674334, 0, 0.813 + height / 2, 0.039, 0.999, height, 0.028);
  for (let k = 0; k < n; k++) {
    const mid = 0.813 + (k + 0.5) * dy;
    const offset = (k + j) % 2;
    for (let q = 0; q < count + offset; q++) {
      const a = Math.max(0, (q - offset * 0.5) / count);
      const b = Math.min(1, (q + 1 - offset * 0.5) / count);
      const col = vary(stone ? 0x9d9c9a : 0xa75336, i * 3 + q, k + j * 247, 0.342);
      p.box(col, (a + b - 1) * 0.5, mid, 0.067 + hash2(k, q, i) * 0.005, b - a - 0.012, dy - 0.016, 0.052);
    }
  }
  p.box(stone ? iron : deep, 0, h - 0.123, 0.106, 1.029, 0.137, 0.162);
  for (const side of [-1, 1]) p.orb(bronze, side * 0.394, h - 0.125, 0.194, 0.024);
}

function cog(teeth: number, r: number, wood: boolean): Sculpture {
  const p = new Sculpture();
  const rim = wood ? deep : iron;
  const face = wood ? oak : bronze;
  const tip = wood ? 0xbf7944 : gold;
  const bore = r * 0.82;
  const step = (tau * r) / teeth;
  p.ring(rim, 0, 0, -0.022, bore);
  p.ring(face, 0, 0, 0.041, bore);
  for (let n = 0; n < teeth; n++) {
    const a = (tau * n) / teeth;
    p.box(face, r * 0.94 * Math.cos(a), r * 0.94 * Math.sin(a), 0, step * 0.362, step * 0.478, 0.122).rotation.z = a;
    p.orb(tip, bore * Math.cos(a), bore * Math.sin(a), 0.083, 0.021, 0.021, 0.014);
  }
  const spokes = teeth >= 16 ? 6 : 4;
  for (let j = 0; j < spokes; j++) {
    const a = (j * tau) / spokes;
    p.box(face, 0.413 * r * Math.cos(a), 0.413 * r * Math.sin(a), 0, r * 0.807, r * 0.153, 0.121).rotation.z = a;
  }
  for (const [c, z, radius, thickness] of [
    [rim, 0, 0.271, 0.17],
    [tip, 0.086, 0.216, 0.056],
    [rim, 0.134, 0.123, 0.067],
  ])
    p.post(c, 0, 0, z, radius * r, thickness).rotation.x = Math.PI / 2;
  return p;
}

export function drive(p: Sculpture, mount: Mount, motion: Animate, mill: boolean): void {
  const pitch = mill ? 0.04 : 0.029;
  const x = mill ? 5.5 : 5.906;
  const y = mill ? 1.79 : 1.914;
  const z = 1.362;
  const large = 18;
  const speed = mill ? 0.478 : 0.743;
  // The gears share a pitch circle. Position, phase and speed all follow
  // the tooth counts, so they keep meshing over a long play session.
  const gear = (x0: number, teeth: number, ratio: number, phase: number) => {
    const r = pitch * teeth;
    p.post(iron, x0, y, z - 0.133, r * 0.181, 0.32).rotation.x = Math.PI / 2;
    const model = mount(cog(teeth, r, mill), 'Cog ' + teeth, x0, y, z);
    motion.push((t) => {
      model.rotation.z = t * speed * ratio + phase;
    });
  };
  gear(x, large, 1, 0);
  for (const side of [-1, 1]) {
    const teeth = side === 1 ? 10 : 12;
    const centre = x + side * pitch * (large + teeth);
    gear(centre, teeth, -large / teeth, Math.PI / teeth);
    if (mill) {
      p.box(oak, centre, 1.57, 1.141, 0.123, 1.78, 0.163);
      p.between(deep, [centre, 0.795, 1.22], [centre - side * 0.559, 1.345, 1.22], 0.107, true);
    }
  }
  p.box(mill ? deep : iron, x, y, 1.184, mill ? 3.188 : 2.672, 0.197, 0.114);
}

function archedBay(p: Sculpture): void {
  const x = 0,
    z = 0;
  p.arch(iron, x, 0.837, z + 0.136, 1.138, 1.63, 0.098);
  p.arch(0xaedbeb, x, 0.943, z + 0.192, 0.936, 1.431, 0.035, true);
  for (let i = -1; i < 2; i++) p.box(iron, x + i * 0.289, 1.595, z + 0.263, 0.028, 1.222, 0.047);
  for (let i = 0; i < 3; i++) p.box(iron, x, 1.025 + i * 0.38, z + 0.259, 1.042, 0.038, 0.061);
  for (let i = 0; i <= 8; i++) {
    const a = (i * Math.PI) / 8;
    p.box(
      i === 4 ? gold : bronze,
      x + Math.cos(a) * 0.569,
      1.909 + 0.569 * Math.sin(a),
      z + 0.211,
      0.13,
      0.213,
      0.108,
    ).rotation.z = a;
  }
  p.box(oak, x, 0.93, z + 0.19, 1.183, 0.086, 0.352);
}

function wheat(p: Sculpture, x: number, y: number, z: number): void {
  p.between(deep, [x, y + 0.177, z - 0.093], [x, y - 0.157, z], 0.023);
  for (let i = -3; i < 4; i++) {
    const height = y - 0.371 - 0.075 * Math.cos(i * 7.62);
    const u = x + i * 0.074;
    const side = i * 0.193;
    p.between(0xd68c35, [x + i * 0.014, y + 0.093, z], [u, height, z + 0.03], 0.019);
    p.orb(i % 2 ? 0xffc25d : 0xe8a232, u, height, z + 0.065, 0.051, 0.155, 0.054).rotation.z = side;
    p.between(0xeeb854, [u, height, z + 0.065], [u + i * 0.037, height - 0.183, z + 0.073], 0.011);
  }
  p.box(0x9c3c2e, x, y - 0.122, z + 0.012, 0.214, 0.094, 0.084);
}

function mallets(p: Sculpture): void {
  p.ring(bronze, 0, 1.745, 0.18, 0.528);
  p.post(0x295366, 0, 1.745, 0.128, 0.531, 0.1).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    const tool = new Sculpture();
    tool.post(0xaa6636, 0, 0, 0, 0.04, 1);
    tool.post(bronze, 0, -0.427, 0, 0.049, 0.093);
    tool.box(0x87888c, 0, 0.319, 0, 0.464, 0.159, 0.141);
    for (const u of [-1, 1]) tool.box(0xbbbdc8, u * 0.204, 0.319, 0, 0.066, 0.212, 0.157);
    tool.position.set(0, 1.752, 0.289 + side * 0.052);
    tool.rotation.z = side * 0.81;
    p.add(tool);
  }
  const mark = star(gold, 0.106);
  mark.position.set(0, 1.746, 0.412);
  p.add(mark);
}

export function tradeWall(
  p: Sculpture,
  bays: Bay[],
  id: string,
  x: number,
  z: number,
  i: number,
  j: number,
  light: (x: number, y: number, z: number, power: number, radius: number) => void,
): void {
  const workshop = id === 'workshop_in',
    mill = id === 'mill_in',
    barn = id === 'vh3_in',
    mason = id === 'vh4_in';

  if (mill && j === 1) {
    if (i === 3 || i === 7) wheat(p, 0, 2.345, 0.288);
    return;
  }
  if (
    (workshop && i === 2) ||
    (mill && j === 2) ||
    (barn && (i === 3 || i === 8)) ||
    (mason && (i === 3 || i === 10))
  ) {
    archedBay(p);
    bays.push({ x, z, width: 0.886, face: 0.223 });
  } else if (mason && i === 6) mallets(p);
  else if (barn && (i === 2 || i === 6 || i === 9)) wheat(p, 0, 2.342, 0.273);
  else if (
    (mill && j === 3) ||
    (mason && (i === 2 || i === 8)) ||
    (workshop && i === 8) ||
    (barn && (i === 5 || i === 10))
  ) {
    sconce(p, 0, 1.888, 0.211);
    light(x, 1.95, z + 0.55, 4.7, 1.57);
  }
}
