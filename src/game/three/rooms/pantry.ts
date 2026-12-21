import { flowerBox, star } from '../decoration.ts';
import { Sculpture, vary } from '../sculpt.ts';
import type { Finish } from './finishes.ts';

const cream = 0xffe6bb,
  cherry = 0xb52e31,
  brass = 0xd89038,
  oak = 0x763820,
  chocolate = 0x431f1d;
const colours = [0x348c81, cherry, 0xf4aa3e, 0x76934a, 0xcf5652];

export function marketWindow(p: Sculpture, f: Finish): void {
  p.arch(f.dark, 0, 0.766, 0.059, 1.683, 1.766, 0.112);
  p.arch(f.edge, 0, 0.83, 0.119, 1.538, 1.614, 0.076);
  p.arch(0xb1d1d2, 0, 0.926, 0.156, 1.345, 1.458, 0.038, true);
  for (const j of [-1, 0, 1]) p.box(f.walnut, 0.644 * j, 1.579, 0.197, 0.049, 1.235, 0.061);
  for (let k = 0; k < 3; k++) p.box(f.pine, 0, 0.968 + 0.432 * k, 0.199, 1.341, 0.035, 0.062);
  p.box(f.dark, 0, 0.915, 0.162, 1.795, 0.12, 0.409);
  p.box(f.edge, 0, 0.98, 0.174, 1.825, 0.048, 0.432);
  flowerBox(p, 0, 1.074, 0.271, 1.35, 8);
  // Striped canvas stretches from the curved head to a scalloped pelmet.
  for (let k = -4; k <= 4; k++) {
    const c = k % 2 ? cream : f.cloth;
    const x = 0.218 * k;
    p.box(c, x, 2.356, 0.312, 0.218, 0.052, 0.642).rotation.x = 0.458;
    p.box(c, x, 2.158, 0.596, 0.217, 0.169, 0.053);
    p.orb(c, x, 2.081, 0.597, 0.108, 0.099, 0.028);
  }
  p.box(f.dark, 0, 2.508, 0.083, 2.013, 0.066, 0.111);
  for (const s of [-1, 1]) {
    p.between(brass, [s * 0.922, 1.868, 0.067], [s * 0.922, 2.162, 0.552], 0.024);
    p.orb(brass, s * 0.895, 2.506, 0.113, 0.062);
  }
}

function menu(p: Sculpture, x: number): void {
  const m = new Sculpture();
  m.box(chocolate, 0, 0, 0, 1.576, 1.251, 0.122);
  m.box(brass, 0, 0, 0.064, 1.511, 1.194, 0.038);
  m.box(0x123c39, 0, 0, 0.101, 1.435, 1.123, 0.051);
  for (const s of [-1, 1]) {
    m.box(cream, s * 0.397, 0.292, 0.135, 0.499, 0.018, 0.012);
    m.orb(cherry, s * 0.059, 0.26, 0.159, 0.121, 0.149, 0.042);
  }
  m.orb(0x98bd67, 0.079, 0.449, 0.167, 0.122, 0.054, 0.017).rotation.z = 0.446;
  m.box(cream, 0, 0.403, 0.161, 0.022, 0.132, 0.017).rotation.z = 0.217;
  for (let i = 0; i < 3; i++) {
    const y = 0.028 - i * 0.181;
    const chalk = star(i === 1 ? 0xffc461 : cream, 0.068, 5);
    chalk.position.set(-0.564, y, 0.148);
    m.add(chalk);
    const l = [0.496, 0.757, 0.579][i]!;
    m.box(i === 1 ? 0xffc461 : cream, -0.423 + l / 2, y, 0.135, l, 0.026, 0.009);
    for (let n = 0; n < 4; n++) m.box(cream, 0.094 + n * 0.095, y, 0.135, 0.024, 0.018, 0.012);
    m.orb(0xffce58, 0.54, y, 0.13, 0.052, 0.054, 0.009);
  }
  m.position.set(x, 1.762, 1.137);
  p.add(m);
}

function rack(p: Sculpture, x: number, pans: boolean): void {
  const y = 2.243,
    z = 1.214;
  p.box(oak, x, y, z, 1.683, 0.1, 0.298);
  p.box(brass, x, y + 0.057, z, 1.717, 0.027, 0.322);
  p.box(0x75432b, x, y - 0.101, z + 0.128, 1.533, 0.037, 0.041);
  for (let i = -2; i <= 2; i++) {
    const q = x + i * 0.291,
      c = colours[i + 2]!;
    p.ring(brass, q, y - 0.151, z + 0.153, 0.059).rotation.y = Math.PI * 0.5;
    if (pans) {
      const size = i % 2 ? 0.121 : 0.158;
      const metal = i % 2 ? 0xcb8648 : 0xac4c29;
      const mid = y - 0.451 - 0.091 * Math.sin(i * 1.58);
      p.box(brass, q, (y + mid) / 2 - 0.093, z + 0.18, 0.042, y - mid - 0.112, 0.034);
      p.post(metal, q, mid, z + 0.18, size, 0.097).rotation.x = Math.PI * 0.5;
      p.post(vary(metal, i, 61, 0.32), q, mid, z + 0.233, size * 0.758, 0.02).rotation.x = Math.PI * 0.5;
      p.ring(0xf9b873, q, mid, z + 0.24, size * 0.96);
    } else {
      const cup = new Sculpture();
      cup.post(c, 0, 0, 0, 0.098, 0.177);
      cup.post(cream, 0, 0.069, 0, 0.103, 0.026);
      cup.ring(c, 0.107, 0.012, 0, 0.068);
      cup.position.set(q - 0.044, y - 0.318, z + 0.103);
      cup.rotation.z = 1.106;
      p.add(cup);
      p.post(i % 2 ? 0xe39837 : cherry, q, y + 0.174, z, 0.095, 0.201);
      p.post(cream, q, y + 0.282, z, 0.105, 0.038);
      p.box(cream, q, y + 0.167, z + 0.088, 0.093, 0.084, 0.021);
    }
  }
  for (const side of [-1, 1]) p.box(brass, x + side * 0.711, y - 0.087, z - 0.061, 0.054, 0.194, 0.098);
}

function pretzel(p: Sculpture, x: number): void {
  const y = 1.896;
  p.arch(0x4b281e, x, 1.299, 1.097, 1.412, 1.185, 0.093);
  p.arch(0x296258, x, 1.368, 1.154, 1.298, 1.059, 0.063);
  for (const s of [-1, 1]) {
    p.ring(0xd48232, x + s * 0.211, y, 1.317, 0.253);
    p.ring(0xf4b350, x + s * 0.211, y, 1.316, 0.21);
    p.between(0xe89838, [x - s * 0.388, y - 0.196, 1.332], [x + s * 0.169, y + 0.127, 1.33], 0.061);
    for (let i = 0; i < 4; i++) {
      const t = i * 1.29;
      p.orb(cream, x + s * (0.217 + 0.219 * Math.cos(t)), y + Math.sin(t) * 0.232, 1.367, 0.027);
    }
  }
  p.box(brass, x, 1.343, 1.26, 1.432, 0.064, 0.079);
}

export function kitchen(p: Sculpture, baker: boolean): void {
  if (baker) {
    pretzel(p, 4.454);
    rack(p, 8.553, true);
    return;
  }
  menu(p, 4.484);
  rack(p, 8.489, false);
  rack(p, 12.5, true);
  // The two round strips are flush with the floor, under the feet of the
  // counter stools. The tiles remain visible at the centre of the aisle.
  for (const [x, z] of [
    [3, 5],
    [9, 3],
    [13, 3],
    [15, 5],
  ]) {
    const rose = new Sculpture();
    rose.post(0x77332f, 0, 0.003, 0, 1.026, 0.005);
    rose.post(0xcf9855, 0, 0.008, 0, 0.989, 0.004);
    rose.post(0x98413a, 0, 0.012, 0, 0.931, 0.004);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      rose.box(cream, 0.852 * Math.sin(a), 0.016, 0.852 * Math.cos(a), 0.048, 0.003, 0.076).rotation.y = a;
    }
    rose.position.set(x, 0.001, z);
    p.add(rose);
  }
}
