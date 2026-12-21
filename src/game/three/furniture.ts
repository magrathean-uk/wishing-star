import type * as T from 'three';
import { books, painting, runner, star } from './decoration.ts';
import { Sculpture, vary } from './sculpt.ts';

const dark = 0x3b231f,
  wood = 0x865238,
  edge = 0xb37b46,
  iron = 0x322b2a,
  cream = 0xe8cca1;
const gold = 0xe2a646,
  brass = 0xbb7132,
  berry = 0xa32b33,
  wine = 0x621932,
  spruce = 0x23514b;
const sides = [-1, 1];

function bed(m: Sculpture): void {
  for (const s of sides) {
    m.box(dark, s * 0.427, 0.275, 0, 0.083, 0.153, 1.79);
    for (const t of sides) {
      const x = s * 0.422,
        z = t * 0.865,
        h = t === 1 ? 0.54 : 0.82;
      m.post(wood, x, h / 2, z, 0.063, h);
      m.post(brass, x, h - 0.038, z, 0.073, 0.044);
      m.orb(edge, x, h + 0.039, z, 0.069);
      m.orb(gold, x, h + 0.091, z, 0.036);
    }
  }
  m.box(wood, 0, 0.267, 0.877, 0.843, 0.223, 0.079);
  m.box(edge, 0, 0.379, 0.883, 0.822, 0.041, 0.107);
  m.arch(wood, 0, 0.178, -0.869, 0.85, 0.758, 0.087);
  m.arch(edge, 0, 0.322, -0.813, 0.653, 0.532, 0.034);
  m.arch(berry, 0, 0.362, -0.791, 0.563, 0.447, 0.021);
  const crest = star(gold, 0.103);
  crest.position.set(0, 0.653, -0.765);
  m.add(crest);
  m.soft(cream, 0, 0.367, 0, 0.883, 0.197, 1.708);
  m.soft(0xf6edd8, 0, 0.523, -0.583, 0.665, 0.197, 0.397).rotation.x = 0.18;
  for (const s of sides) m.soft(0xdcc9ac, s * 0.291, 0.529, -0.581, 0.039, 0.193, 0.371).rotation.x = 0.18;
  m.soft(wine, 0, 0.447, 0.225, 0.933, 0.127, 1.215);
  m.soft(berry, 0, 0.506, 0.2, 0.906, 0.088, 1.187);
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 6; j++) {
      const x = (i - 2) * 0.168,
        z = j * 0.168 - 0.202;
      const c = [berry, 0xbf4842, 0x912438, 0xb73039][(i + j * 3) % 4]!;
      m.soft(c, x, 0.541, z, 0.167, 0.034, 0.167);
      if ((i + j) % 3 === 2) m.box(0xf6b05f, x, 0.56, z, 0.051, 0.009, 0.051).rotation.y = 0.785;
    }
  }
  for (const s of sides) {
    m.box(gold, s * 0.421, 0.545, 0.204, 0.024, 0.013, 1.06);
    m.box(cream, 0, 0.549, 0.208 + s * 0.518, 0.862, 0.018, 0.024);
  }
  m.soft(0xe6a472, 0, 0.562, -0.276, 0.915, 0.082, 0.164);
  for (let i = -6; i <= 6; i++) m.box(wine, i * 0.066, 0.599, -0.258, 0.018, 0.009, 0.074).rotation.y = 0.41;
}

export function plankTable(m: Sculpture, w: number, d: number, y = 0.754): void {
  for (const s of sides) {
    for (const t of sides) {
      const x = s * (w / 2 - 0.118),
        z = t * (d / 2 - 0.12);
      m.post(wood, x, y / 2, z, 0.057, y);
      m.post(dark, x, 0.11, z, 0.068, 0.183, true);
      m.post(brass, x, 0.219, z, 0.069, 0.023);
      m.post(edge, x, y - 0.161, z, 0.077, 0.135);
    }
    m.box(wood, 0, y - 0.117, s * (d / 2 - 0.132), w - 0.21, 0.135, 0.051);
    m.box(edge, 0, y - 0.14, s * (d / 2 - 0.098), w - 0.18, 0.021, 0.024);
    m.box(wood, s * (w / 2 - 0.119), y - 0.117, 0, 0.051, 0.135, d - 0.207);
  }
  m.box(dark, 0, y - 0.057, 0, w, 0.052, d);
  const n = Math.ceil(d / 0.213);
  for (let i = 0; i < n; i++) {
    const z = d * ((i + 0.5) / n - 0.5);
    m.box(vary(0x9c5e35, i, 65), 0, y - 0.014, z, w + 0.027, 0.056, d / n - 0.009);
    for (const s of sides) m.post(dark, s * (w / 2 - 0.082), y + 0.016, z, 0.015, 0.005);
  }
}

export function teacup(m: Sculpture, x: number, y: number, z: number, col: number): void {
  m.post(cream, x, y + 0.01, z, 0.137, 0.025);
  m.curve(col, x, y + 0.017, z, [0.051, 0, 0.078, 0.043, 0.085, 0.117, 0.071, 0.117, 0.069, 0.086], 10);
  m.post(0x542617, x, y + 0.117, z, 0.075, 0.01);
  m.ring(col, x + 0.096, y + 0.09, z, 0.04);
}
function tea(m: Sculpture, w: number, h: number): void {
  plankTable(m, w * 0.84, h * 0.8);
  const d = h * 0.85;
  m.box(spruce, 0, 0.776, 0, 0.462, 0.018, d);
  for (const s of sides) {
    m.box(gold, s * 0.172, 0.791, 0, 0.017, 0.012, d);
    m.box(spruce, 0, 0.663, s * d * 0.501, 0.462, 0.244, 0.032);
    m.box(gold, 0, 0.551, s * d * 0.51, 0.462, 0.031, 0.041);
    teacup(m, s * 0.436, 0.784, s * 0.274, 0xfaddb5);
  }
  m.orb(0xf0d1ae, 0, 0.951, -0.316, 0.196, 0.149, 0.196);
  m.post(spruce, 0, 1.082, -0.316, 0.097, 0.035);
  m.orb(brass, 0, 1.124, -0.316, 0.038);
  m.ring(spruce, 0.188, 0.996, -0.321, 0.124);
  m.between(cream, [-0.13, 0.928, -0.31], [-0.293, 1.103, -0.31], 0.058);
  m.post(cream, 0, 0.813, 0.212, 0.231, 0.042);
  for (let i = 0; i < 4; i++) {
    const x = 0.093 * Math.sin(i * 1.57),
      z = 0.212 + 0.093 * Math.cos(i * 1.57);
    m.orb(0xc98243, x, 0.876, z, 0.094, 0.068, 0.094);
    m.orb(0xf3d4ae, x, 0.926, z, 0.061, 0.027, 0.061);
    m.orb(berry, x, 0.959, z, 0.022);
  }
}

function workbench(m: Sculpture, w: number): void {
  const width = w * 0.885;
  plankTable(m, width, 0.778, 0.73);
  m.box(wood, 0, 0.275, 0, width - 0.181, 0.086, 0.603);
  for (const s of sides) {
    m.box(dark, 0, 0.471, s * 0.259, width - 0.212, 0.318, 0.065);
    m.box(edge, 0, 0.419, s * 0.308, width - 0.323, 0.142, 0.037);
    m.box(brass, 0, 0.417, s * 0.341, 0.156, 0.044, 0.058);
    m.box(wood, s * (width * 0.5 - 0.111), 0.521, 0, 0.048, 0.396, 0.61);
  }
  m.box(spruce, 0, 0.757, 0.06, width * 0.672, 0.019, 0.497);
  for (let i = -1; i <= 1; i++) {
    m.box(0xa4b58e, -0.009, 0.77, 0.048 + 0.129 * i, width * 0.598, 0.011, 0.009);
    m.box(0xa4b58e, -0.009 + i * width * 0.187, 0.77, 0.038, 0.008, 0.01, 0.373);
  }
  const jig = new Sculpture();
  jig.post(0x9b6139, 0, 0, 0, 0.023, 0.408).rotation.x = 1.57;
  jig.soft(iron, 0, 0.012, -0.138, 0.218, 0.081, 0.086);
  jig.box(0x8e9eaa, -0.105, 0.012, -0.138, 0.031, 0.094, 0.104);
  jig.position.set(-width * 0.115, 0.81, 0.099);
  jig.rotation.y = 0.74;
  m.add(jig);
  m.box(berry, 0.16, 0.834, -0.238, 0.331, 0.149, 0.164);
  for (const side of sides) {
    m.box(dark, 0.16 + side * 0.088, 0.931, -0.238, 0.033, 0.117, 0.033);
    m.box(brass, 0.16 + side * 0.094, 0.834, -0.149, 0.032, 0.089, 0.011);
  }
  m.box(wood, 0.16, 0.98, -0.238, 0.19, 0.035, 0.038);
  const knots = [-0.136, 0.114, 0.027, -0.025];
  for (let i = 0; i < knots.length; i++) {
    const x = -width / 2 + 0.169 + i * 0.048;
    m.post(i % 2 ? brass : iron, x, 0.87, -0.241, 0.019, 0.163 + i * 0.032).rotation.z = knots[i]!;
    m.post(i % 2 ? dark : wood, x, 0.936 + i * 0.022, -0.244, 0.026, 0.069);
  }
  m.box(iron, width / 2 - 0.012, 0.699, 0.123, 0.144, 0.199, 0.171);
  m.box(brass, width / 2 + 0.038, 0.795, 0.123, 0.068, 0.03, 0.174);
}
export function chest(m: Sculpture, top = m): void {
  m.box(wood, 0, 0.274, 0, 0.85, 0.48, 0.663);
  for (let i = 0; i < 4; i++) {
    for (const s of sides) {
      const c = vary(0x995333, i, 133, 0.31);
      m.box(c, 0, 0.105 + i * 0.106, s * 0.333, 0.875, 0.098, 0.029);
      m.box(c, s * 0.429, 0.105 + i * 0.106, 0, 0.033, 0.095, 0.663);
    }
  }
  for (const y of [0.07, 0.484]) m.box(iron, 0, y, 0, 0.91, 0.063, 0.719);
  const lid = top.arch(wood, 0, 0.516, 0, 0.679, 0.264, 0.867);
  lid.rotation.y = Math.PI / 2;
  for (const s of sides) {
    const x = s * 0.294;
    m.box(iron, x, 0.277, 0, 0.068, 0.472, 0.73);
    for (const y of [0.132, 0.413]) m.orb(gold, x, y, 0.371, 0.018);
  }
  for (let i = 0; i < 9; i++) {
    const a = ((i - 4) * Math.PI) / 9;
    const y = 0.516 + Math.cos(a) * 0.26,
      z = Math.sin(a) * 0.337;
    top.box(vary(0xa55d35, i, 102), 0, y, z, 0.887, 0.055, 0.118).rotation.x = a;
    for (const s of sides) {
      const x = s * 0.294;
      top.box(iron, x, y + 0.026 * Math.cos(a), z + 0.027 * Math.sin(a), 0.068, 0.037, 0.132).rotation.x = a;
      if (i % 2 === 0) top.orb(brass, x, y + 0.047 * Math.cos(a), z + 0.049 * Math.sin(a), 0.014);
    }
  }
  top.box(dark, 0, 0.521, 0.37, 0.209, 0.209, 0.049).rotation.z = 0.785;
  top.box(gold, 0, 0.521, 0.409, 0.153, 0.153, 0.046).rotation.z = 0.785;
  top.orb(iron, 0, 0.538, 0.435, 0.026);
  top.box(iron, 0, 0.504, 0.435, 0.029, 0.059, 0.016);
}
function mirror(m: Sculpture): void {
  for (const s of sides) {
    m.soft(dark, s * 0.338, 0.061, 0, 0.126, 0.118, 0.514);
    m.post(wood, s * 0.335, 0.552, 0.02, 0.039, 1.083);
    m.orb(brass, s * 0.335, 1.104, 0.02, 0.053);
    m.post(gold, s * 0.335, 0.126, 0.02, 0.054, 0.085);
  }
  m.box(wood, 0, 0.162, 0.02, 0.671, 0.078, 0.051);
  const face = new Sculpture();
  face.arch(wood, 0, 0, 0, 0.628, 1.42, 0.122);
  face.arch(gold, 0, 0.054, 0.065, 0.562, 1.309, 0.029);
  face.arch(0x513232, 0, 0.073, 0.088, 0.516, 1.261, 0.018);
  face.arch(0x628196, 0, 0.107, 0.105, 0.467, 1.206, 0.015);
  face.arch(0xbad0cf, 0, 0.487, 0.117, 0.442, 0.79, 0.014);
  face.box(0x7aa4b1, 0, 0.461, 0.124, 0.438, 0.29, 0.012);
  for (let i = 0; i < 3; i++)
    face.box(0xe1f3e7, 0, 0.829 + 0.132 * i, 0.132, 0.512, i === 0 ? 0.079 : 0.036, 0.011).rotation.z = 0.6;
  const medallion = star(gold, 0.087);
  medallion.position.set(0, 1.387, 0.091);
  face.add(medallion);
  face.rotation.x = -0.18;
  face.position.set(0, 0.236, 0.12);
  m.add(face);
}

function greenery(m: Sculpture, id: string): void {
  const vase = id === 'poppy_vase';
  if (vase) {
    m.curve(
      0x367d84,
      0,
      0,
      0,
      [0.112, 0, 0.134, 0.054, 0.185, 0.195, 0.19, 0.28, 0.1, 0.417, 0.082, 0.558, 0.113, 0.586, 0.083, 0.586],
      14,
    );
    m.post(brass, 0, 0.581, 0, 0.113, 0.021);
    m.post(brass, 0, 0.222, 0, 0.19, 0.018);
  } else {
    m.curve(
      0xad593d,
      0,
      0,
      0,
      [0.141, 0, 0.177, 0.033, 0.254, 0.358, 0.274, 0.36, 0.274, 0.407, 0.22, 0.408, 0.225, 0.327],
      14,
    );
    m.post(dark, 0, 0.368, 0, 0.243, 0.041);
    m.post(cream, 0, 0.327, 0, 0.251, 0.016);
    m.post(cream, 0, 0.374, 0, 0.277, 0.02);
  }
  const cactus = id === 'cactus_pot';
  for (let i = 0; i < (cactus ? 4 : 8); i++) {
    const angle = 2.39 * i,
      r = i === 0 ? 0 : 0.13 + (cactus ? 0.037 : 0.026 * i);
    const x = Math.sin(angle) * r,
      z = Math.cos(angle) * r;
    const y = (vase ? 1.234 : 0.88) + 0.126 * Math.cos(i * 1.11);
    if (cactus) {
      m.orb(
        i === 0 ? 0x33705c : 0x4f8560,
        x,
        0.409 + (y - 0.44) / 2,
        z,
        i === 0 ? 0.131 : 0.083,
        (y - 0.382) / 2,
        0.08,
      ).rotation.z = -x * 3.1;
      for (let j = 0; j < 4; j++) m.orb(0xb9c484, x + (j % 2 ? 0.032 : -0.016), 0.532 + j * 0.052, z + 0.074, 0.011);
    } else {
      m.between(0x416d38, [0, vase ? 0.47 : 0.363, 0], [x, y, z], 0.013);
      m.orb(i % 2 ? 0x497536 : 0x2a5b42, x * 0.647, y - 0.195, z * 0.708, 0.053, 0.152, 0.057).rotation.z =
        Math.sin(angle) * 0.87;
    }
    if (!cactus || i === 0) {
      for (let j = 0; j < 4; j++)
        m.orb(
          vase ? berry : [0xf1be42, 0xe96354, 0xf6eee2][i % 3]!,
          x + 0.048 * Math.sin(j * 1.57),
          y,
          z + 0.048 * Math.cos(j * 1.57),
          0.065,
          0.049,
          0.069,
        );
      m.orb(vase ? dark : gold, x, y + 0.033, z, 0.042);
    }
  }
}

function seats(m: Sculpture, id: string, w: number, d: number): void {
  if (id === 'throne') {
    m.box(dark, 0, 0.193, 0, w, 0.39, d);
    m.box(brass, 0, 0.334, 0, w + 0.072, 0.086, d + 0.051);
    m.soft(berry, 0, 0.509, 0, w - 0.241, 0.255, d - 0.084);
    const back = -d * 0.349;
    m.arch(wood, 0, 0.338, back - 0.074, w - 0.228, 2.852, 0.31);
    m.arch(brass, 0, 0.387, back + 0.127, w - 0.377, 2.67, 0.132);
    m.arch(berry, 0, 0.473, back + 0.189, w - 0.578, 2.485, 0.111);
    const crest = star(gold, 0.342, 5, true);
    crest.position.set(0, 2.462, back + 0.266);
    m.add(crest);
    for (let j = 0; j < 3; j++)
      for (let i = -2; i <= 2; i++) m.orb(brass, i * 0.367, 1.071 + j * 0.391, back + 0.251, 0.053);
    for (const s of sides) {
      const x = s * (w / 2 - 0.138);
      m.post(gold, x, 1.515, back, 0.159, 2.32);
      m.point(brass, x, 2.889, back, 0.209, 0.55);
      m.soft(wood, x, 0.745, 0, 0.307, 0.532, d);
      m.soft(brass, x, 0.974, 0, 0.335, 0.11, d + 0.029);
      m.orb(gold, x, 1.059, d * 0.413, 0.165);
      m.post(brass, x, 0.582, d * 0.438, 0.101, 0.86);
    }
    return;
  }
  const chair = id === 'chair',
    sofa = id === 'cat_sofa';
  const colour = sofa ? 0x8d4065 : chair ? spruce : berry;
  const height = chair ? 0.49 : 0.377;
  for (const s of sides) {
    for (const t of sides) m.post(wood, s * (w / 2 - 0.136), height * 0.5, t * (d / 2 - 0.136), 0.048, height, true);
    m.post(wood, s * (w / 2 - 0.133), 0.801, -d * 0.38, 0.048, 0.976);
    m.orb(gold, s * (w / 2 - 0.133), 1.298, -d * 0.38, 0.061);
    if (!chair) m.soft(colour, s * (w / 2 - 0.106), 0.643, -0.027, 0.201, 0.369, d - 0.11);
  }
  m.box(wood, 0, height - 0.057, 0, w - 0.108, 0.117, d - 0.08);
  m.soft(colour, 0, height + 0.044, 0, w - 0.186, 0.147, d - 0.124);
  m.soft(wood, 0, 1.181, -d * 0.379, w - 0.163, 0.159, 0.117);
  if (chair) {
    for (const s of [-1, 0, 1]) m.post(edge, s * 0.155, 0.825, -d * 0.377, 0.028, 0.602);
  } else {
    m.soft(colour, 0, 0.872, -d * 0.336, w - 0.234, 0.78, 0.259);
    for (let i = 1; i < 6; i++) m.orb(brass, (i / 6 - 0.5) * (w - 0.289), 0.954, -d * 0.336 + 0.132, 0.033);
    for (const s of sides)
      m.soft(s > 0 ? 0xde8658 : cream, s * w * 0.254, 0.736, -0.081, 0.389, 0.376, 0.188).rotation.z = s * 0.38;
    if (sofa) for (const s of sides) m.point(0xbd6681, s * w * 0.33, 1.294, -d * 0.339, 0.124, 0.232);
  }
}
export function makeFurniture(id: string, w: number, h: number): T.Group | null {
  const m = new Sculpture();
  switch (id) {
    case 'bed':
    case 'bed_fixed':
      bed(m);
      break;
    case 'crafting_table':
    case 'workbench':
      workbench(m, w);
      break;
    case 'chest':
      chest(m);
      break;
    case 'cottage_frame':
      return painting(0, 0, 0, 0.784, 0.591, false);
    case 'mirror':
    case 'mirror_item':
      mirror(m);
      break;
    case 'cafe_table':
      tea(m, w, h);
      break;
    case 'table':
      plankTable(m, 0.893, 0.868);
      break;
    case 'chair':
    case 'cat_sofa':
    case 'throne':
      seats(m, id, w * 0.928, h * 0.866);
      break;
    case 'bookshelf': {
      m.box(dark, 0, 0.784, -0.211, 0.868, 1.51, 0.115);
      for (const s of sides) m.box(wood, s * 0.412, 0.774, 0, 0.087, 1.533, 0.432);
      for (let i = 0; i <= 4; i++) {
        m.box(edge, 0, 0.078 + i * 0.36, 0, 0.936, 0.069, 0.481);
        if (i < 4) books(m, 0, 0.117 + i * 0.36, 0.034, 0.717, 0.309, 3 + i);
      }
      m.box(dark, 0, 1.586, -0.008, 0.971, 0.083, 0.472);
      break;
    }
    case 'painting_star':
    case 'photo_frame':
    case 'painting_sea':
      for (const s of sides) m.between(edge, [s * 0.288, 0, 0.196], [0, 1.287, -0.086], 0.032);
      m.between(wood, [0, 0, -0.267], [0, 1.156, -0.072], 0.031);
      m.box(wood, 0, 0.376, 0.168, 0.857, 0.061, 0.145);
      m.add(painting(0, 0.727, 0.096, 0.772, 0.663, id !== 'painting_sea'));
      break;
    case 'poppy_vase':
    case 'flower_pot':
    case 'cactus_pot':
      greenery(m, id);
      break;
    case 'rug':
    case 'purple_rug':
    case 'carpet_red':
    case 'carpet_blue':
      return runner(w * 0.948, h * 0.883, id === 'carpet_blue' ? 0x1f4c6d : id === 'purple_rug' ? 0x652963 : 0x852339);
    default:
      return null;
  }
  return m;
}
