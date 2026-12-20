// The toy fair's copper and lacquer cabinet is built at the scale of the
// claw game. The display shelf sits on y=0. The retriever falls into a well
// below it, with a lip to hide the last part of the drop.
import { hash2 } from '../../../core/cond.ts';
import { Sculpture, vary } from '../sculpt.ts';
import { star } from '../decoration.ts';

export const brass = 0xd89648,
  gold = 0xffcd72,
  board = 0x7b4126,
  red = 0xb93337,
  teal = 0x195b63,
  ink = 0x231829,
  tin = 0x859da4,
  ivory = 0xffe8ba;
function jewel(m: Sculpture, x: number, y: number, z: number, r: number, c: number, lit = false) {
  m.orb(brass, x, y, z - 0.028, r * 1.324, r * 1.324, r * 0.593);
  m.orb(c, x, y, z, r, r, r * 0.696, lit);
  m.orb(0xfff2d4, x - r * 0.314, y + r * 0.355, z + r * 0.592, r * 0.251, r * 0.238, r * 0.141, lit);
}
function sparkle(m: Sculpture, x: number, y: number, z: number, r: number, c: number, lit = false, points = 5) {
  const gem = star(c, r, points, lit);
  gem.position.set(x, y, z);
  m.add(gem);
}
export function cabinet() {
  const frame = new Sculpture();
  const plum = 0x631c31;
  frame.soft(plum, 5, -1.137, -0.41, 11.23, 2.145, 3.55);
  frame.soft(red, 5, -0.887, 0.028, 11.035, 1.691, 2.937);
  frame.soft(brass, 5, -1.712, 0.16, 11.071, 0.138, 2.981);
  frame.soft(ink, 5, -1.558, 0.261, 10.971, 0.084, 2.686);
  // Deep back, double stepped moulding, canopy, curled brass edge.
  frame.box(ink, 5, 3.212, -1.933, 11, 6.7, 0.437);
  frame.soft(0x14395a, 5, 3.119, -1.637, 10.72, 6.622, 0.247);
  for (const s of [-1, 1]) {
    const x = 5 + 5.283 * s;
    frame.soft(plum, x, 3.067, -0.218, 0.635, 6.531, 3.326);
    frame.soft(red, x, 3.123, 1.369, 0.566, 6.791, 0.271);
    for (const d of [-1, 1]) frame.post(brass, x + 0.227 * d, 3.016, 1.498, 0.041, 6.487);
    frame.soft(plum, x, 3.201, 1.509, 0.314, 5.958, 0.047);
    for (let j = 0; j < 12; j++)
      jewel(frame, x, 0.294 + j * 0.529, 1.539, 0.083, j % 3 === 1 ? 0xfee89c : 0xff9d3d, true);
    for (const y of [0.115, 6.257]) frame.soft(gold, x, y, 1.379, 0.688, 0.194, 0.511);
    frame.soft(brass, x - 0.319 * s, 3.119, -0.171, 0.065, 6.364, 3.122);
    frame.soft(0x89e8ff, x - 0.347 * s, 3.128, -1.057, 0.026, 6.234, 0.081, true);
  }
  frame.soft(plum, 5, 6.731, -0.044, 11.668, 0.923, 3.836);
  frame.soft(red, 5, 6.818, 1.677, 11.451, 0.878, 0.472);
  frame.soft(gold, 5, 6.381, 1.682, 11.713, 0.128, 0.592);
  frame.soft(brass, 5, 7.205, 1.678, 11.624, 0.173, 0.521);
  frame.soft(brass, 5, 6.824, 1.893, 9.941, 0.619, 0.158);
  frame.soft(0x155463, 5, 6.824, 1.943, 9.802, 0.511, 0.143);
  for (let i = 0; i < 17; i++) {
    if (Math.abs(i - 8) < 3) continue;
    jewel(frame, 0.424 + i * 0.572, 6.824, 2.012, 0.102, i % 2 ? 0xfcaa32 : 0xffeda9, true);
  }
  for (let i = -2; i < 3; i++) {
    frame.orb(plum, 5 + i * 0.722, 6.96, 1.986, 0.495, 0.729 - 0.155 * Math.abs(i), 0.098);
    frame.orb(brass, 5 + i * 0.722, 6.97, 2.021, 0.466, 0.696 - 0.159 * Math.abs(i), 0.084);
    frame.orb(teal, 5 + i * 0.722, 6.973, 2.064, 0.412, 0.626 - 0.159 * Math.abs(i), 0.091);
    sparkle(frame, 5 + i * 0.722, 6.958, 2.176, 0.41 - Math.abs(i) * 0.089, 0xffd86e, true);
  }
  // Prize shelf and padded front rail. The left side is the return chute.
  frame.box(board, 5.904, -0.136, 0, 8.208, 0.253, 2.904);
  frame.box(0x98546a, 5.91, -0.021, 0.026, 8.219, 0.05, 2.852);
  frame.soft(gold, 5.924, -0.05, 1.424, 8.323, 0.217, 0.247);
  for (let j = 0; j < 35; j++) frame.orb(plum, 1.985 + j * 0.23, -0.046, 1.549, 0.043, 0.043, 0.027);
  frame.soft(0x2d1c36, 0.891, -0.77, 0.351, 1.826, 1.741, 2.852);
  frame.soft(brass, 0.891, -0.722, 1.826, 1.731, 1.401, 0.111);
  frame.soft(ink, 0.891, -0.704, 1.885, 1.561, 1.228, 0.112);
  frame.soft(0x5d363c, 0.891, -1.128, 1.962, 1.459, 0.229, 0.126);
  for (const dx of [-1, 1]) frame.soft(gold, 0.896 + dx * 0.871, 0.116, 0.221, 0.123, 0.398, 2.982);
  frame.soft(0x882e36, 0.896, 0.043, 1.611, 1.901, 0.416, 0.205);
  frame.soft(brass, 0.896, 0.216, 1.653, 1.922, 0.085, 0.196);
  for (let i = -1; i <= 1; i++)
    frame.point(0xffd271, 0.895 + i * 0.381, 0.051, 1.744, 0.091, 0.148).rotation.x = Math.PI;
  frame.soft(plum, 5.903, -0.844, 1.509, 7.921, 1.127, 0.111);
  frame.soft(brass, 5.903, -0.844, 1.574, 7.737, 0.947, 0.082);
  frame.soft(teal, 5.903, -0.844, 1.614, 7.611, 0.833, 0.059);
  for (let i = 0; i < 3; i++) {
    const x = 7.91 + i * 0.721;
    frame.orb(brass, x, -0.826, 1.702, 0.302, 0.302, 0.081);
    frame.orb(ink, x, -0.826, 1.794, 0.237, 0.237, 0.082);
  }
  for (let i = 0; i < 5; i++) {
    const x = 2.874 + i * 0.938;
    sparkle(frame, x, -0.815, 1.673, 0.21, i % 2 ? brass : gold);
    for (const s of [-1, 1]) jewel(frame, x + 0.307 * s, -0.822, 1.647, 0.036, ivory);
  }
  // carriage rail and cogs
  for (const y of [5.936, 6.114]) frame.post(tin, 5, y, 0, 0.05, 10.46).rotation.z = Math.PI / 2;
  for (let i = 0; i < 48; i++) frame.box(ink, 0.045 + i * 0.211, 6.148, -0.036, 0.09, 0.074, 0.128);
  return frame;
}
export function skyPanel() {
  const m = new Sculpture();
  for (let i = 0; i < 55; i++) {
    const x = 0.208 + 9.581 * hash2(i, 53, 12),
      y = 1.736 + hash2(i, 2, 3) * 3.919;
    const r = 0.025 + 0.064 * hash2(i, 5, 41);
    if (i % 3) m.orb(0xffefcc, x, y, -1.51, r * 0.688, r * 0.688, 0.035, true);
    else sparkle(m, x, y, -1.463, r, gold, i % 2 === 0, 4);
  }
  for (let i = 0; i < 3; i++) {
    const x = 0.91 + 3.899 * i,
      y = i === 1 ? 2.212 : 4.159;
    for (let j = 0; j < 5; j++)
      m.orb(0x6f869b, x + 0.353 * (j - 2), y, -1.371, 0.457, 0.153 + 0.285 * (1 - Math.abs(j - 2) * 0.43), 0.05);
  }
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 4; j++) {
      m.orb(
        vary(i ? 0x348079 : 0x1b5d6b, i, j),
        1.31 + j * 2.263 + i * 0.148,
        -0.467,
        -1.28 + i * 0.217,
        1.867,
        2.572 - i * 0.91 + Math.cos(j * 4) * 0.334,
        0.106,
      );
    }
  m.orb(0xe5b36b, 7.41, 4.295, -1.339, 0.814, 0.814, 0.139);
  m.orb(0x14395a, 7.727, 4.514, -1.244, 0.772, 0.782, 0.087);
  sparkle(m, 7.534, 4.345, -1.141, 0.24, 0xffedac, true);
  return m;
}
export function lights() {
  const m = new Sculpture();
  jewel(m, 0, 0, 0, 0.193, 0x54ef9c, true);
  return m;
}
export function trolley() {
  const m = new Sculpture();
  m.soft(ink, 0, 0, 0, 1.149, 0.337, 0.782);
  m.soft(0x38535f, 0, 0, 0.387, 1.077, 0.314, 0.088);
  for (const x of [-0.38, 0.38]) {
    m.orb(brass, x, 0, 0.416, 0.132, 0.132, 0.067);
    m.orb(ink, x, 0, 0.496, 0.062, 0.062, 0.04);
    m.orb(0xfcc477, x, 0, 0.523, 0.034, 0.034, 0.034);
  }
  m.soft(red, 0, -0.061, 0.451, 0.408, 0.321, 0.091);
  sparkle(m, 0, -0.0501, 0.522, 0.108, gold, true);
  m.post(brass, 0, -0.179, 0, 0.1, 0.212);
  return m;
}
export function winch() {
  const m = new Sculpture();
  m.curve(
    0x526474,
    0,
    0,
    0,
    [0, -0.133, 0.365, -0.133, 0.433, -0.066, 0.347, 0.144, 0.216, 0.24, 0.081, 0.259, 0, 0.259],
    18,
  );
  m.post(brass, 0, -0.117, 0, 0.418, 0.062);
  m.post(tin, 0, 0.171, 0, 0.291, 0.055);
  m.post(0x272635, 0, 0.276, 0, 0.141, 0.142);
  for (let j = 0; j < 8; j++)
    jewel(m, 0.353 * Math.sin(j * 0.786), 0.023, 0.36 * Math.cos(j * 0.786), 0.042, gold, true);
  return m;
}
export function hook() {
  const m = new Sculpture();
  const hinge: [number, number, number] = [0.293, -0.327, 0],
    tip: [number, number, number] = [0.203, -0.694, 0];
  m.between(tin, [0, 0, 0], hinge, 0.121, true);
  m.between(ink, [0.026, 0.006, 0], [0.321, -0.327, 0], 0.076, true);
  m.between(tin, hinge, tip, 0.132, true);
  m.between(0x405769, tip, [0.064, -0.726, 0], 0.112, true);
  for (const p of [hinge, tip, [0, 0, 0] as [number, number, number]]) {
    m.orb(0x556372, ...p, 0.126, 0.126, 0.071);
    m.orb(brass, p[0], p[1], 0.069, 0.077, 0.077, 0.037);
    m.orb(0x536472, p[0], p[1], 0.1, 0.031, 0.031, 0.028);
  }
  return m;
}
export function joystick() {
  const m = new Sculpture();
  m.soft(ink, 0, -0.546, 0, 0.909, 3.236, 0.984);
  m.soft(board, 0, -0.533, 0.05, 0.844, 3.112, 0.962);
  m.soft(teal, 0, -0.361, 0.568, 0.68, 1.972, 0.059);
  sparkle(m, 0, -0.287, 0.631, 0.218, gold);
  m.soft(brass, 0, 1.063, 0, 1.243, 0.253, 1.15);
  m.soft(teal, 0, 1.142, 0, 1.108, 0.121, 1.016);
  m.post(ink, 0, 1.219, 0, 0.284, 0.084);
  m.post(tin, 0, 1.513, 0, 0.053, 0.611);
  m.orb(red, 0, 1.826, 0, 0.213, 0.213, 0.213);
  m.orb(0xffcaac, -0.083, 1.952, 0.127, 0.048, 0.041, 0.047, true);
  return m;
}
