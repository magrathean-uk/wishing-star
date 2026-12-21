import type * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { Sculpture, vary } from './sculpt.ts';
import { star } from './decoration.ts';

const oak = 0x825334,
  walnut = 0x542f1e,
  iron = 0x393433,
  brass = 0xd89b43,
  cream = 0xffdf99,
  snow = 0xe6efff;
const sides = [-1, 1];

function barrel(m: Sculpture, winter: boolean) {
  m.curve(oak, 0, 0, 0, [0, 0, 0.37, 0, 0.433, 0.26, 0.452, 0.52, 0.431, 0.72, 0.37, 0.97, 0, 0.97], 14);
  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * i) / 7,
      x = Math.cos(a),
      z = Math.sin(a);
    m.between(walnut, [x * 0.37, 0, z * 0.37], [x * 0.457, 0.51, z * 0.457], 0.011);
    m.between(walnut, [x * 0.457, 0.51, z * 0.457], [x * 0.37, 0.98, z * 0.37], 0.011);
  }
  for (const y of [0.068, 0.222, 0.741, 0.927]) {
    m.post(iron, 0, y, 0, y < 0.1 || y > 0.8 ? 0.409 : 0.449, 0.062);
    for (const s of sides) m.orb(brass, s * 0.147, y, y < 0.1 || y > 0.8 ? 0.38 : 0.414, 0.016);
  }
  for (let i = -2; i <= 2; i++)
    m.box(vary(0xad7240, i, 2), 0, 0.975, i * 0.137, Math.sqrt(0.358 ** 2 - (i * 0.137) ** 2) * 2, 0.028, 0.126);
  m.post(walnut, 0.206, 0.998, -0.072, 0.052, 0.041);
  if (winter) m.orb(snow, 0, 0.986, 0, 0.421, 0.088, 0.409);
}
function crate(m: Sculpture, winter: boolean) {
  m.box(walnut, 0, 0.415, 0, 0.84, 0.838, 0.84);
  for (let i = 0; i < 5; i++) {
    const x = i * 0.17 - 0.34;
    const c = vary(0xa76537, i, 3, 0.28);
    m.box(c, x, 0.835, 0, 0.159, 0.047, 0.879);
    for (const s of sides) m.box(c, x, 0.416, s * 0.416, 0.158, 0.83, 0.045);
  }
  for (const s of sides) {
    for (const y of [0.063, 0.807]) {
      m.box(0xb7814c, 0, y, s * 0.46, 0.943, 0.113, 0.061);
      m.box(0xac6d46, s * 0.442, y, 0, 0.051, 0.113, 0.883);
      for (const d of sides) m.orb(iron, d * 0.398, y, s * 0.49, 0.025);
    }
    for (const d of sides) m.box(0x9a673c, d * 0.404, 0.425, s * 0.453, 0.103, 0.631, 0.071);
    m.between(0xb17f52, [-0.321, 0.147, s * 0.456], [0.322, 0.714, s * 0.456], 0.085, true);
    m.between(0xa9713d, [s * 0.414, 0.131, -0.33], [s * 0.414, 0.72, 0.331], 0.071, true);
  }
  if (winter) m.soft(snow, 0, 0.888, 0, 0.925, 0.103, 0.952);
}
function log(m: Sculpture, winter: boolean) {
  // A tunnel beneath the bark, open at either end.
  const tunnel = new Sculpture();
  m.add(tunnel);
  tunnel.position.y = 0.438;
  tunnel.rotation.z = -Math.PI / 2;
  tunnel.curve(0x311918, 0, 0, 0, [0.36, -0.94, 0.36, 0.94, 0.44, 0.94, 0.44, -0.94, 0.36, -0.94], 18);
  for (const s of sides) {
    tunnel.curve(
      0xc8925a,
      0,
      s * 0.932,
      0,
      [0.345, -0.027, 0.465, -0.027, 0.465, 0.027, 0.345, 0.027, 0.345, -0.027],
      18,
    );
  }
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9;
    const x = Math.cos(a) * 0.441,
      z = Math.sin(a) * 0.441;
    tunnel.box(vary(0x67381d, i, 13, 0.45), x, 0, z, 0.086, 1.936 + Math.sin(i * 7) * 0.129, 0.157).rotation.y = -a;
  }
  for (let i = 0; i < 13; i++) {
    const x = hash2(3, i, 8) * 1.71 - 0.855;
    const z = hash2(i, 4, 77) * 0.524 - 0.262;
    m.orb(winter ? snow : vary(0x466232, i, 4, 0.5), x, 0.927 - z * z * 1.19, z, 0.194, 0.067, 0.138);
  }
  for (const s of sides)
    for (let i = 0; i < 3; i++) {
      const x = s * (0.36 + i * 0.16);
      m.post(cream, x, 0.368 + i * 0.05, 0.454, 0.025, 0.195);
      m.orb(0xb73522, x, 0.468 + i * 0.05, 0.454, 0.118, 0.058, 0.09);
      m.orb(cream, x - 0.041, 0.502 + i * 0.05, 0.492, 0.025, 0.016, 0.02);
    }
}
function straw(m: Sculpture, winter: boolean) {
  m.soft(0xbc7928, 0, 0.359, 0, 0.942, 0.735, 0.792);
  for (let i = 0; i < 15; i++) {
    const c = vary(0xda9631, i, 2, 0.43);
    m.box(c, 0, 0.728, 0.048 * i - 0.336, 0.914 + hash2(i, 1, 145) * 0.071, 0.048, 0.047);
    for (const s of sides) m.box(c, 0, 0.061 + i * 0.042, 0.385 * s, 0.891 + hash2(i, s, 57) * 0.112, 0.043, 0.033);
  }
  for (const x of [-0.267, 0.267]) {
    m.box(walnut, x, 0.394, 0, 0.051, 0.716, 0.829);
    m.box(cream, x, 0.754, 0, 0.037, 0.027, 0.814);
  }
  if (winter) m.soft(snow, 0, 0.775, 0, 0.965, 0.087, 0.816);
}
function strawMan(m: Sculpture, winter: boolean) {
  m.post(walnut, 0, 0.754, 0, 0.071, 1.534);
  m.box(oak, 0, 1.118, 0, 1.269, 0.091, 0.089);
  m.soft(0x315e60, 0, 0.991, 0, 0.417, 0.522, 0.319);
  m.box(0xb64234, 0, 1.227, 0, 0.43, 0.176, 0.338);
  for (let i = 0; i < 3; i++) m.orb(brass, 0, 0.842 + i * 0.119, 0.161, 0.029);
  for (const s of sides) {
    m.soft(0x416973, s * 0.339, 1.11, 0, 0.303, 0.209, 0.236);
    m.soft(0x943b2e, s * 0.457, 1.108, 0, 0.076, 0.217, 0.247);
    for (let i = -3; i < 4; i++)
      m.between(
        i % 2 ? brass : cream,
        [s * 0.481, 1.114 + i * 0.011, 0],
        [s * (0.631 + Math.cos(i * 6.64) * 0.008), 1.124 + i * 0.039, i * 0.033],
        0.016,
      );
    m.box(0xe5a951, s * 0.135, 0.809, 0.169, 0.103, 0.086, 0.02).rotation.z = -s * 0.22;
  }
  m.orb(0xe7be82, 0, 1.475, 0, 0.264, 0.265, 0.253);
  for (const s of sides) {
    m.orb(iron, s * 0.101, 1.487, 0.229, 0.03);
    m.orb(0xd67858, s * 0.154, 1.412, 0.188, 0.039, 0.028, 0.029);
    m.between(walnut, [s * 0.079, 1.406, 0.236], [0, 1.375, 0.231], 0.011);
  }
  m.post(0xb97d35, 0, 1.636, 0, 0.388, 0.054);
  m.post(0xdca151, 0, 1.749, 0, 0.226, 0.192, true);
  m.post(0x923533, 0, 1.687, 0, 0.231, 0.058);
  if (winter) m.orb(snow, 0, 1.853, 0, 0.241, 0.076, 0.204);
  const badge = star(cream, 0.081);
  badge.position.set(0.168, 1.702, 0.158);
  m.add(badge);
}

export function makeYard(id: string, winter: boolean): T.Group | null {
  const m = new Sculpture();
  switch (id) {
    case 'barrel':
      barrel(m, winter);
      break;
    case 'crate':
      crate(m, winter);
      break;
    case 'log_hollow':
      log(m, winter);
      break;
    case 'hay_bale':
    case 'hay_block':
      straw(m, winter);
      break;
    case 'scarecrow':
    case 'scarecrow_item':
      strawMan(m, winter);
      break;
    default:
      return null;
  }
  return m;
}
