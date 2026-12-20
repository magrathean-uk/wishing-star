// The classroom wall and desk. One unit spans 120 pixels at the board,
// while the three answer stands sit closer to the camera.
import { hash2 } from '../../../core/cond.ts';
import { star } from '../decoration.ts';
import { Sculpture, vary } from '../sculpt.ts';

const gold = 0xeaae53,
  trim = 0xc88748,
  wood = 0x884327,
  walnut = 0x492d28,
  chalk = 0xf1edcd,
  teal = 0x215757;
const books = [0x52699e, 0x963d4b, 0x37816b, 0xb07034, 0x476884, 0x7f3648];
export const deskHeight = 2.07;
export const clock = { x: 6.68, y: 4.56, z: -0.48 };

function book(m: Sculpture, x: number, y: number, z: number, w: number, d: number, c: number) {
  for (const h of [0, 0.166]) m.soft(c, x, y + h + 0.021, z, w, 0.042, d);
  m.box(0xe2c18a, x, y + 0.109, z - 0.024, w - 0.038, 0.154, d - 0.081);
  m.soft(c, x, y + 0.1, z + d / 2 - 0.032, w, 0.19, 0.086);
  for (const s of [-1, 1]) {
    m.box(gold, x + s * (w / 2 - 0.135), y + 0.101, z + d / 2 + 0.01, 0.043, 0.179, 0.025);
    m.box(0xd09f62, x + s * (w / 2 - 0.21), y + 0.101, z + d / 2 + 0.012, 0.015, 0.179, 0.021);
  }
}
function window(m: Sculpture, x: number) {
  m.arch(0x875533, x, 2.78, -1.12, 2.37, 4.65, 0.32);
  m.arch(0xffe4ad, x, 2.85, -0.96, 2.12, 4.43, 0.1);
  m.arch(0xaddaf3, x, 2.94, -0.879, 1.89, 4.22, 0.082, true);
  for (let i = 0; i < 30; i++) {
    const u = hash2(6, i, 317);
    m.orb(vary(0x90b665, i, 27, 0.36), x - 0.71 + 1.42 * hash2(i, 5, 37), 3.1 + 1.78 * u, -0.741, 0.23, 0.29, 0.114);
  }
  for (const dx of [-0.93, 0, 0.93])
    m.box(0xf5d499, x + dx, dx === 0 ? 5.065 : 4.61, -0.588, 0.081, dx === 0 ? 4.2 : 3.42, 0.166);
  for (const h of [3.08, 4.62, 6.08]) m.box(0xf7d9a3, x, h, -0.568, 1.958, 0.09, 0.151);
  m.soft(0xca8546, x, 2.973, -0.51, 2.621, 0.189, 0.809);
}
function pendulum(m: Sculpture) {
  const { x, y, z } = clock;
  m.soft(walnut, x, y - 0.815, z - 0.256, 1.27, 2.256, 0.475);
  m.soft(wood, x, y - 0.797, z, 0.989, 1.932, 0.221);
  m.arch(0x39262a, x, y - 1.72, z + 0.093, 0.753, 1.502, 0.114);
  for (const s of [-1, 1]) m.post(trim, x + s * 0.541, y - 1.195, z + 0.099, 0.074, 1.294);
  m.soft(walnut, x, y - 1.934, z + 0.014, 1.527, 0.151, 0.52);
  m.soft(trim, x, y - 1.827, z + 0.037, 1.417, 0.097, 0.488);
  m.orb(wood, x, y, z + 0.05, 1, 1, 0.38);
  m.ring(trim, x, y, z + 0.268, 0.916);
  m.orb(0xf6da92, x, y, z + 0.245, 0.841, 0.841, 0.26);
  m.ring(gold, x, y, z + 0.421, 0.732);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    m.box(
      i % 3 ? wood : walnut,
      x + 0.614 * Math.sin(a),
      y + 0.614 * Math.cos(a),
      z + 0.451,
      i % 3 ? 0.028 : 0.064,
      i % 3 ? 0.09 : 0.148,
      0.073,
    ).rotation.z = -a;
  }
  m.between(walnut, [x, y, z + 0.51], [x - 0.334, y + 0.183, z + 0.51], 0.041);
  m.between(walnut, [x, y, z + 0.524], [x + 0.473, y + 0.294, z + 0.524], 0.03);
  m.orb(gold, x, y, z + 0.573, 0.091);
}
export function wall() {
  const m = new Sculpture();
  m.box(0xd3a978, 0, 3.11, -1.437, 20, 14, 0.383);
  for (let i = 0; i < 36; i++) {
    const x = (i - 17.5) * 0.531;
    m.box(vary(teal, i, 1, 0.086), x, 1.14, -1.175, 0.522, 3.09, 0.16);
    m.box(0xcf9364, x, 5.32, -1.236, 0.023, 5.29, 0.037);
  }
  m.box(walnut, 0, 2.664, -1.086, 20, 0.207, 0.226);
  m.box(trim, 0, 2.79, -1.02, 20, 0.076, 0.42);
  window(m, -6.748);
  pendulum(m);
  for (const s of [-1, 1]) {
    m.box(walnut, s * 5.488, 3.98, -0.772, 0.212, 8.19, 0.821);
    m.box(trim, s * 5.488, 4.02, -0.32, 0.076, 8.296, 0.042);
  }
  // A curved string of hand-cut pennants.
  const height = (x: number) => 6.87 + 0.018 * x * x;
  for (let i = -10; i < 10; i++) {
    const a = i * 0.72,
      b = a + 0.72,
      x = a + 0.36,
      y = height(x);
    m.between(walnut, [a, height(a), -0.59], [b, height(b), -0.59], 0.023);
    m.orb(gold, a, height(a), -0.548, 0.062);
    const flag = new Sculpture();
    flag.point(books[(i + 10) % books.length]!, 0, -0.257, 0, 0.323, 0.552).rotation.z = Math.PI;
    flag.scale.z = 0.105;
    flag.position.set(x, y, -0.56);
    flag.rotation.z = 0.036 * x;
    m.add(flag);
  }
  return m;
}

export function slate() {
  const m = new Sculpture();
  m.soft(walnut, 0, 4.29, -0.4, 11.444, 4.142, 0.743);
  m.box(0x204c44, 0, 4.29, -0.093, 11.02, 3.634, 0.192);
  // A turned rail with brass studs, a ledge, chalk and a felt rubber.
  for (const s of [-1, 1]) {
    m.soft(wood, 0, 4.29 + 1.903 * s, 0.039, 11.164, 0.233, 0.218);
    m.soft(trim, 0, 4.29 + 1.986 * s, 0.154, 11.21, 0.034, 0.064);
    m.box(0xdb914d, 0, 4.29 + 1.772 * s, 0.059, 10.896, 0.03, 0.102);
    m.soft(wood, s * 5.523, 4.29, 0.039, 0.22, 3.779, 0.218);
    m.box(trim, s * 5.627, 4.29, 0.156, 0.037, 3.952, 0.048);
    m.box(0xdb914d, s * 5.386, 4.29, 0.059, 0.03, 3.633, 0.102);
    for (const sy of [-1, 1]) {
      m.soft(0xbb793d, s * 5.536, 4.29 + sy * 1.891, 0.124, 0.282, 0.296, 0.104).rotation.z = Math.PI / 4;
      m.orb(gold, s * 5.536, 4.29 + sy * 1.891, 0.189, 0.088, 0.088, 0.041);
    }
  }
  m.box(wood, 0, 2.366, 0.311, 10.982, 0.191, 0.714);
  m.box(trim, 0, 2.422, 0.665, 11.021, 0.088, 0.103);
  for (const [i, c] of [chalk, 0xffd068, 0xd88581, 0xabddb0].entries()) {
    m.post(c, -3.94 + 0.496 * i, 2.505, 0.477, 0.046, 0.419 - i * 0.042).rotation.z = Math.PI / 2;
  }
  m.soft(0x402f37, 3.973, 2.506, 0.41, 1.043, 0.123, 0.41);
  m.soft(trim, 3.973, 2.637, 0.41, 1.044, 0.158, 0.419);
  m.soft(wood, 3.973, 2.741, 0.41, 0.792, 0.089, 0.172);
  // Chalk doodles leave the centre of the board free for the question.
  const dots = [
    [-5, 5.47],
    [-4.51, 5.356],
    [-4.36, 5.63],
    [-4, 5.67],
    [-3.75, 5.41],
    [-3.39, 5.52],
  ] as const;
  for (const [i, [x, y]] of dots.entries()) {
    const p = dots[i - 1];
    if (p) m.between(0x639683, [p[0], p[1], 0.021], [x, y, 0.021], 0.012);
    const point = star(0xe4d795, i === 2 ? 0.116 : 0.064, 4);
    point.position.set(x, y, 0.034);
    m.add(point);
  }
  for (const [i, x] of [3.66, 4.39, 4.95].entries()) {
    const y = 3.022 + 0.259 * hash2(i, 7, 47);
    m.between(0x80ab7f, [x - 0.069, 2.689, 0.019], [x, y, 0.023], 0.015);
    m.orb(0x80ab7f, x - 0.108, y - 0.193, 0.025, 0.098, 0.046, 0.013).rotation.z = -0.51;
    for (let a = 0; a < 6.28; a += Math.PI / 3)
      m.orb(
        i % 2 ? 0xe79178 : chalk,
        x + 0.12 * Math.cos(a),
        y + 0.12 * Math.sin(a),
        0.025,
        0.076,
        0.037,
        0.02,
      ).rotation.z = a;
    m.orb(0xffca68, x, y, 0.033, 0.071, 0.071, 0.02);
  }
  return m;
}

export function table() {
  const m = new Sculpture();
  m.box(walnut, 0, deskHeight - 0.239, 5.42, 22, 0.338, 9.057);
  for (let i = 0; i < 12; i++) {
    const z = 1.27 + i * 0.746;
    m.box(vary(0xa45d36, i, 156, 0.118), 0, deskHeight - 0.126, z, 22, 0.252, 0.739);
    m.box(0xba7743, 0, deskHeight - 0.034, z + 0.359, 22, 0.064, 0.029);
  }
  return m;
}

export function supplies() {
  const m = new Sculpture();
  for (const [i, c] of books.entries()) {
    book(m, 6.51, deskHeight + i * 0.208, 1.824 + 0.076 * Math.sin(i * 1.5), 1.966 - i * 0.071, 1.246, c);
  }
  // A red apple with a stalk and a leaf.
  const apple = new Sculpture();
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5;
    apple.orb(vary(0xc63429, i, 9, 0.063), 0.144 * Math.cos(a), 0.331, 0.144 * Math.sin(a), 0.258, 0.348, 0.25);
  }
  apple.between(0x643822, [0, 0.491, 0], [0.099, 0.921, 0.031], 0.038);
  apple.orb(0x548742, -0.121, 0.78, 0, 0.224, 0.064, 0.14).rotation.z = -0.51;
  apple.orb(0xf27f60, -0.172, 0.503, 0.342, 0.039, 0.064, 0.027);
  apple.position.set(5.444, deskHeight, 3.269);
  m.add(apple);
  // Colour pencils in a glazed jar.
  const x = -5.72,
    z = 3.981;
  m.curve(
    teal,
    x,
    deskHeight,
    z,
    [0.01, 0, 0.301, 0, 0.376, 0.08, 0.376, 0.838, 0.403, 0.859, 0.403, 0.936, 0.349, 0.942, 0.317, 0.91, 0.314, 0.74],
    21,
  );
  for (const h of [0.088, 0.798]) m.post(gold, x, deskHeight + h, z, 0.387, 0.039);
  for (let j = 0; j < 8; j++) {
    const c = [0xe9a235, 0xad3946, 0x399567, 0x5591be, 0xf19667, 0x7d4383, 0x426047, 0xebbd49][j]!;
    const a = j * 0.785,
      b = 0.244 + hash2(j, 1, 72) * 0.345;
    const p = new Sculpture();
    p.post(c, 0, 0.362, 0, 0.062, 0.754);
    p.point(0xffd6a1, 0, 0.862, 0, 0.064, 0.247);
    p.point(c, 0, 0.953, 0, 0.023, 0.093);
    p.rotation.z = -Math.cos(a) * b;
    p.rotation.x = Math.sin(a) * b;
    p.position.set(x + 0.218 * Math.cos(a), deskHeight + 0.835, z + 0.218 * Math.sin(a));
    m.add(p);
  }
  for (const s of [-1, 1]) {
    const stack = new Sculpture();
    for (let i = 0; i < 3; i++)
      book(stack, 0.074 * i, 0.208 * i, 0, 2.051 - 0.07 * i, 1.43, books[i + (s === 1 ? 3 : 0)]!);
    stack.position.set(s * 5.191, deskHeight, 7.321);
    stack.rotation.y = -0.25 * s;
    m.add(stack);
  }
  return m;
}
