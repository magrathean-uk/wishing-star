import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { makeCrafts } from './crafts.ts';
import { star } from './decoration.ts';
import { Sculpture, vary } from './sculpt.ts';

const iron = 0x31343a,
  rust = 0x773719,
  steel = 0x61727b,
  bronze = 0xc77d37,
  brass = 0xe3b866,
  oak = 0x80502a;
const sides = [-1, 1];
function forge(m: Sculpture, big: boolean) {
  m.soft(0x585052, 0, 0.064, 0, 0.997, 0.153, 0.952);
  m.box(0x553832, 0, 0.579, -0.031, 0.861, 0.977, 0.814);
  for (let i = 0; i < 5; i++) {
    const y = i * 0.181 + 0.224;
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 0.302;
      const c = vary(0xa35237, i, j, 0.32);
      for (const s of sides) m.soft(c, x, y, s * 0.321, 0.297, 0.174, 0.231);
      if (j !== 1) for (const z of [-0.1, 0.105]) m.soft(c, x, y, z, 0.293, 0.175, 0.211);
    }
  }
  m.arch(iron, 0, 0.166, 0.444, 0.77, 0.695, 0.081);
  m.arch(0x221217, 0, 0.22, 0.493, 0.65, 0.589, 0.04);
  m.arch(0xc83312, 0, 0.257, 0.519, 0.521, 0.451, 0.028, true);
  for (let i = -2; i <= 2; i++) {
    m.orb(i % 2 ? 0xffae38 : 0xff7921, i * 0.083, 0.418, 0.534, 0.073, 0.158 + Math.cos(3 * i) * 0.067, 0.03, true);
    m.post(iron, i * 0.121, 0.307, 0.57, 0.015, 0.19);
    m.orb(0xffda52, i * 0.085, 0.336, 0.546, 0.065, 0.078, 0.028, true);
  }
  for (const s of sides) {
    m.post(steel, s * 0.424, 0.627, 0.399, 0.049, 0.986);
    for (let j = 0; j < 3; j++) m.post(bronze, s * 0.424, 0.187 + j * 0.441, 0.399, 0.059, 0.056);
  }
  m.box(iron, 0, 1.082, 0, 0.969, 0.104, 0.957);
  m.post(steel, 0, 1.136, 0.131, 0.261, 0.038);
  m.post(iron, 0, 1.155, 0.131, 0.213, 0.025);
  m.post(rust, 0, 1.17, 0.131, 0.183, 0.012);
  m.post(iron, 0, 1.32, -0.258, 0.16, 0.376);
  for (let i = 0; i < 2; i++) m.post(steel, 0, 1.198 + i * 0.272, -0.258, 0.184, 0.075);
  m.post(0x171519, 0, 1.511, -0.258, 0.115, 0.015);
  if (big) {
    m.scale.set(1.83, 1.56, 1.73);
    m.userData.chimneys = [new T.Vector3(0, 2.413, -0.447)];
  }
}
function cart(m: Sculpture) {
  m.box(iron, 0, 0.354, 0, 1.499, 0.175, 0.708);
  m.soft(0x26232b, 0, 0.431, 0, 1.455, 0.224, 0.694);
  for (const s of sides) {
    m.box(steel, 0, 0.738, s * 0.36, 1.584, 0.513, 0.059).rotation.x = 0.115 * s;
    m.box(steel, s * 0.779, 0.748, 0, 0.057, 0.528, 0.75).rotation.z = -0.157 * s;
    m.box(iron, 0, 1, s * 0.384, 1.685, 0.058, 0.077);
    m.box(bronze, s * 0.822, 1, 0, 0.061, 0.057, 0.794);
    for (const x of [-0.687, 0, 0.687]) {
      m.box(iron, x, 0.738, s * 0.401, 0.073, 0.517, 0.042).rotation.x = 0.115 * s;
      for (const y of [0.532, 0.932]) m.orb(brass, x, y, s * (0.39 + 0.062 * (y - 0.5)), 0.033);
    }
    for (const d of sides) {
      const x = d * 0.536;
      m.post(iron, x, 0.214, s * 0.343, 0.217, 0.132).rotation.x = Math.PI / 2;
      m.post(steel, x, 0.214, s * 0.412, 0.154, 0.042).rotation.x = Math.PI / 2;
      m.post(brass, x, 0.214, s * 0.436, 0.066, 0.059).rotation.x = Math.PI / 2;
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = hash2(i, 9, 23) * 1.21 - 0.605;
    m.orb(
      vary(0x32333f, i, 4, 0.51),
      x,
      0.832 + hash2(i, 3, 376) * 0.199,
      hash2(i, 3, 7) * 0.384 - 0.192,
      0.168,
      0.159,
      0.142,
    );
  }
  for (const s of sides) {
    m.between(brass, [s * 0.143, 0.652, 0.437], [-s * 0.151, 0.897, 0.468], 0.019);
    m.between(0xa5b4b4, [-s * 0.08, 0.962, 0.453], [-s * 0.222, 0.825, 0.453], 0.032);
  }
}
function suit(m: Sculpture) {
  m.soft(0x603821, 0, 0.065, 0, 0.841, 0.148, 0.665);
  m.box(oak, 0, 0.713, 0, 0.109, 1.204, 0.117);
  m.box(oak, 0, 1.026, 0, 0.869, 0.114, 0.141);
  m.post(steel, 0, 0.876, 0, 0.267, 0.394, true).rotation.z = Math.PI;
  m.post(0x934821, 0, 0.73, 0, 0.246, 0.084);
  for (let i = 0; i < 3; i++) m.post(i % 2 ? iron : steel, 0, 0.692 - 0.063 * i, 0, 0.259 + i * 0.021, 0.062);
  m.box(brass, 0, 0.736, 0.244, 0.106, 0.073, 0.037);
  const mark = star(brass, 0.092);
  mark.position.set(0, 0.932, 0.26);
  m.add(mark);
  for (const s of sides) {
    m.orb(steel, s * 0.294, 1.049, 0, 0.164, 0.106, 0.198);
    m.orb(brass, s * 0.301, 1.007, 0, 0.158, 0.041, 0.197);
    m.post(iron, s * 0.338, 0.853, 0, 0.077, 0.267);
    m.post(steel, s * 0.338, 0.741, 0, 0.097, 0.136, true);
  }
  m.orb(steel, 0, 1.306, 0, 0.224, 0.229, 0.226);
  m.post(iron, 0, 1.293, 0, 0.217, 0.087);
  m.post(brass, 0, 1.36, 0, 0.226, 0.031);
  m.box(brass, 0, 1.287, 0.22, 0.048, 0.143, 0.039);
  m.orb(0x9a2f38, 0, 1.548, -0.057, 0.038, 0.066, 0.147);
}
export function cauldron(m: Sculpture, black: boolean) {
  const colour = black ? 0x262331 : 0x915332;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    m.post(iron, Math.sin(a) * 0.221, 0.121, Math.cos(a) * 0.221, 0.051, 0.221);
  }
  m.curve(
    colour,
    0,
    0,
    0,
    [
      0, 0.109, 0.266, 0.144, 0.359, 0.226, 0.394, 0.408, 0.338, 0.544, 0.367, 0.581, 0.36, 0.624, 0.31, 0.623, 0.299,
      0.514, 0, 0.476,
    ],
    20,
  );
  m.post(black ? 0x69c250 : 0xac3e25, 0, 0.558, 0, 0.313, 0.013);
  for (const s of sides) m.ring(black ? steel : bronze, s * 0.391, 0.469, 0, 0.108);
  for (let i = 0; i < 9; i++) {
    const a = i * 1.941;
    const r = 0.069 + hash2(i, 3, 144) * 0.176;
    const food = black ? (i % 2 ? 0x88c94a : 0xc5fa70) : [0x598340, 0xe48432, 0xead088][i % 3]!;
    m.orb(food, r * Math.sin(a), 0.57, r * Math.cos(a), 0.044, black ? 0.05 : 0.031, 0.046, black);
  }
  if (!black) {
    m.between(0xb8753e, [0.025, 0.563, -0.072], [0.377, 0.947, -0.213], 0.031);
    m.orb(oak, 0.377, 0.949, -0.213, 0.049, 0.073, 0.042).rotation.z = -0.65;
  }
}
function beacon(m: Sculpture) {
  m.post(iron, 0, 0.109, 0, 0.729, 0.217, true);
  m.post(bronze, 0, 0.206, 0, 0.664, 0.091);
  m.post(0x276567, 0, 0.458, 0, 0.53, 0.45, true);
  m.post(iron, 0, 0.731, 0, 0.448, 0.221);
  m.post(brass, 0, 0.889, 0, 0.208, 0.41);
  const bowl = new Sculpture();
  m.add(bowl);
  bowl.position.y = 1.066;
  bowl.rotation.z = -0.43;
  bowl.rotation.x = 0.249;
  bowl.curve(
    0x94aeb4,
    0,
    0,
    0,
    [0, -0.16, 0.397, -0.081, 0.71, 0.06, 0.873, 0.211, 0.863, 0.27, 0.702, 0.13, 0.39, 0, 0, -0.089],
    24,
  );
  bowl.ring(brass, 0, 0.235, 0, 0.853).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    bowl.between(steel, [0, -0.049, 0], [0.845 * Math.sin(a), 0.254, 0.845 * Math.cos(a)], 0.022);
  }
  for (const s of sides) bowl.between(brass, [s * 0.621, 0.144, 0], [0, 0.694, 0], 0.032);
  bowl.post(iron, 0, 0.741, 0, 0.114, 0.207);
  bowl.orb(0x55efff, 0, 0.861, 0, 0.136, 0.131, 0.136, true);
  const badge = star(0xffdd6f, 0.151, 5, true);
  m.add(badge);
  badge.position.set(0, 0.484, 0.511);
}
function altar(m: Sculpture, count: number) {
  m.soft(0x47444f, 0, 0.085, 0, 1.961, 0.182, 0.938);
  m.soft(0x837476, 0, 0.399, 0, 1.823, 0.486, 0.73);
  m.box(bronze, 0, 0.583, 0, 1.896, 0.051, 0.771);
  m.soft(0x585161, 0, 0.665, 0, 1.969, 0.131, 0.821);
  const gems = [0xff4249, 0xff9036, 0xffd34e, 0x6bde78, 0x53c6fa, 0xb882fb];
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.287;
    m.post(brass, x, 0.737, 0, 0.135, 0.043);
    m.post(iron, x, 0.762, 0, 0.109, 0.022);
    const set = i < count;
    if (set) {
      m.point(gems[i]!, x, 0.883, 0, 0.103, 0.211);
      m.point(gems[i]!, x, 0.784, 0, 0.104, 0.079).rotation.x = Math.PI;
    }
    const mark = star(set ? gems[i]! : 0x41343e, 0.098, 5, set);
    mark.position.set(x, 0.402, 0.371);
    m.add(mark);
  }
}

export function makeWorkshop(id: string, variant: number): T.Group | null {
  const m = new Sculpture();
  switch (id) {
    case 'big_furnace':
    case 'furnace':
      forge(m, id === 'big_furnace');
      break;
    case 'minecart':
      cart(m);
      break;
    case 'radar_dish':
      beacon(m);
      break;
    case 'socket_stone':
      altar(m, variant);
      break;
    case 'armour_stand':
      suit(m);
      break;
    case 'cooking_pot':
    case 'black_pot':
      cauldron(m, id === 'black_pot');
      break;
    case 'anvil':
      return makeCrafts('mason_anvil', 1, 1, variant, false);
    case 'ladder':
    case 'ladder_up': {
      const n = id === 'ladder' ? 6 : 9;
      const h = n * 0.252;
      for (const s of sides) m.box(oak, 0.306 * s, h / 2, 0, 0.085, h + 0.13, 0.108);
      for (let i = 0; i < n; i++) {
        const y = (i + 0.5) * 0.252;
        m.box(0xb17e4a, 0, y, 0, 0.635, 0.065, 0.09);
        for (const s of sides) m.orb(iron, s * 0.301, y, 0.053, 0.021);
      }
      m.rotation.x = -0.25;
      m.position.z = h * 0.103;
      break;
    }
    case 'creeper_statue': {
      // Moss-covered garden guardian with stone wings and a carved mask.
      m.soft(0x4d5053, 0, 0.164, 0, 0.931, 0.331, 1.581);
      m.soft(0x799076, 0, 0.388, 0, 0.839, 0.131, 1.497);
      m.post(0x515d58, 0, 0.892, 0, 0.416, 0.984, true);
      m.orb(0x6e806b, 0, 1.531, 0.073, 0.467, 0.57, 0.451);
      for (const s of sides) {
        m.orb(0x353d40, s * 0.163, 1.561, 0.453, 0.124, 0.154, 0.076);
        m.orb(0x85d88d, s * 0.151, 1.564, 0.502, 0.057, 0.088, 0.046, true);
        m.point(0x66795d, s * 0.273, 1.973, -0.023, 0.128, 0.437).rotation.z = -s * 0.324;
        m.orb(0x657560, s * 0.354, 1.049, 0, 0.126, 0.397, 0.358).rotation.x = 0.37;
        m.orb(0x849178, s * 0.211, 0.508, 0.296, 0.179, 0.131, 0.255);
      }
      m.point(0x9a8447, 0, 1.368, 0.492, 0.119, 0.223).rotation.x = Math.PI;
      break;
    }
    default:
      return null;
  }
  return m;
}
