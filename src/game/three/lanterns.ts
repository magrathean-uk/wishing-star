import type * as T from 'three';
import { Sculpture } from './sculpt.ts';

const iron = 0x324143,
  bronze = 0xaa7740,
  wood = 0x65412b,
  warm = 0xffbb50,
  metal = 0x384247;
function lantern(m: Sculpture, x: number, y: number, z: number, r: number, hood = true): void {
  m.post(bronze, x, y - 1.23 * r, z, r * 1.18, r * 0.26);
  m.post(iron, x, y - 1.08 * r, z, r * 1.08, r * 0.18);
  m.orb(warm, x, y, z, r * 1.05, r * 1.32, r * 1.05, true);
  m.orb(0xffeeac, x, y, z, r * 0.95, r * 1.01, r * 0.95, true);
  for (let i = 0; i < 6; i++) {
    const theta = (i * Math.PI) / 3;
    m.post(iron, x + r * Math.sin(theta), y, z + r * Math.cos(theta), r * 0.067, r * 2.27);
  }
  m.post(iron, x, y + 1.1 * r, z, r * 1.3, r * 0.22);
  if (hood) {
    m.point(iron, x, y + 1.75 * r, z, r * 1.36, r * 1.13);
    m.orb(bronze, x, y + r * 2.35, z, r * 0.21);
  }
}
export function makeLantern(type: string, w: number, winter: boolean, constrained = false): T.Group | null {
  const m = new Sculpture();
  m.constrained = constrained;
  switch (type) {
    case 'doorstone':
      m.orb(0x827364, 0, -0.016, 0, 0.412, 0.042, 0.178);
      m.orb(0xaf9c86, 0, -0.009, 0, 0.39, 0.046, 0.167);
      return m;
    case 'garden_light': {
      m.post(0x665257, 0, 0.093, 0, 0.224, 0.248, true);
      m.post(bronze, 0, 0.257, 0, 0.196, 0.075);
      m.post(iron, 0, 0.405, 0, 0.132, 0.31, true);
      lantern(m, 0, 0.766, 0, 0.172);
      if (winter) m.point(0xfff6df, 0, 1.104, 0, 0.194, 0.16);
      for (let j = 0; j < 6; j++) {
        const x = Math.cos((j * Math.PI) / 3),
          z = Math.sin((j * Math.PI) / 3);
        m.point(bronze, x * 0.184, 1.066, z * 0.184, 0.057, 0.209);
        m.orb(0xffd77e, x * 0.184, 1.172, z * 0.184, 0.036, 0.042, 0.036, true);
      }
      return m;
    }
    case 'gate_light':
      m.post(0x614437, 0, 0.888, 0, 0.088, 0.23);
      m.post(bronze, 0, 0.98, 0, 0.132, 0.07);
      lantern(m, 0, 1.15, 0, 0.126);
      if (winter) m.point(0xe8f4ff, 0, 1.409, 0, 0.167, 0.125);
      return m;
    case 'lamp_post': {
      m.post(0x696258, 0, 0.11, 0, 0.231, 0.26, true);
      m.post(iron, 0, 0.35, 0, 0.15, 0.31, true);
      m.post(iron, 0, 1.16, 0, 0.081, 1.72, true);
      for (const y of [0.28, 0.48, 1.54, 1.72, 1.88]) m.post(bronze, 0, y, 0, y < 0.5 ? 0.165 : 0.103, 0.038);
      m.post(iron, 0, 1.91, 0, 0.16, 0.11);
      lantern(m, 0, 2.22, 0, 0.21);
      m.between(bronze, [-0.61, 1.64, 0], [0, 1.64, 0], 0.023);
      m.orb(bronze, -0.61, 1.64, 0, 0.045);
      m.box(0x21575d, -0.36, 1.29, 0, 0.39, 0.67, 0.035);
      for (const d of [-1, 1]) {
        m.box(0xd8ae5b, -0.36 + d * 0.176, 1.29, 0.02, 0.018, 0.66, 0.014);
        m.box(0xb88b51, -0.36 + d * 0.085, 0.965, 0.02, 0.23, 0.032, 0.021).rotation.z = d * 0.5;
      }
      m.box(0xffce72, -0.36, 1.3, 0.025, 0.14, 0.14, 0.027).rotation.z = Math.PI * 0.25;
      if (winter) {
        m.point(0xe8f4ff, 0, 2.622, 0, 0.26, 0.195);
        m.ring(0x28573c, 0, 1.56, 0.072, 0.187);
        m.orb(0xcf342e, 0, 1.39, 0.13, 0.097, 0.048);
      }
      break;
    }
    case 'lantern_string':
    case 'fairy_lights': {
      const left = -w * 0.5 + 0.09;
      const right = -left;
      const high = type === 'lantern_string' ? 2.71 : 2.11;
      for (const x of [left, right]) {
        m.post(wood, x, high / 2, 0, 0.072, high + 0.11, true);
        for (const y of [0.21, 0.36, high - 0.12, high]) m.post(bronze, x, y, 0, 0.088, 0.058);
        m.orb(bronze, x, high + 0.09, 0, 0.095);
      }
      const line = (t: number): [number, number, number] => [
        left + (right - left) * t,
        high - 0.38 * Math.sin(Math.PI * t),
        0,
      ];
      for (let i = 0; i < 20; i++) m.between(metal, line(i / 20), line((i + 1) / 20), 0.018);
      for (let i = 1; i < 12; i++) {
        const [x, y, z] = line(i / 12);
        if (i % 2) {
          m.between(metal, [x, y, z], [x, y - 0.18, z], 0.014);
          lantern(m, x, y - 0.29, 0, 0.109, false);
        } else {
          m.box(i % 4 ? 0x9b3935 : 0x247775, x, y - 0.112, 0, 0.197, 0.239, 0.03).rotation.y = 0.25;
          m.box(0xe2af5e, x, y - 0.13, 0.028, 0.085, 0.085, 0.024).rotation.z = Math.PI / 4;
        }
      }
      break;
    }
    case 'lantern':
    case 'pond_lantern': {
      if (type === 'pond_lantern') m.post(wood, 0, 0.06, 0, 0.35, 0.12);
      lantern(m, 0, 0.37, 0, 0.235);
      break;
    }
    case 'torch': {
      m.post(wood, 0, 0.464, 0, 0.057, 0.969);
      m.post(iron, 0, 0.162, 0, 0.132, 0.322, true);
      m.post(bronze, 0, 0.932, 0, 0.11, 0.152);
      m.post(iron, 0, 1.017, 0, 0.125, 0.068);
      m.orb(0xff9b42, 0, 1.175, 0, 0.13, 0.208, 0.13, true);
      m.orb(0xffce52, -0.048, 1.289, 0.019, 0.076, 0.192, 0.073, true).rotation.z = 0.35;
      break;
    }
    case 'campfire':
    case 'torch_stand': {
      const tall = type === 'torch_stand';
      if (tall) {
        m.post(wood, 0, 0.65, 0, 0.08, 1.35);
        m.post(metal, 0, 1.18, 0, 0.15, 0.23);
      } else {
        for (let i = 0; i < 11; i++)
          m.orb(0x726e63, Math.sin(i * 0.571) * 0.48, 0.1, Math.cos(i * 0.571) * 0.48, 0.153, 0.127);
        for (let i = 0; i < 4; i++) m.box(wood, 0, 0.16 + i * 0.05, 0, 0.82, 0.13, 0.14).rotation.y = i * 0.94;
      }
      const y = tall ? 1.44 : 0.43;
      m.orb(warm, 0, y, 0, 0.18, 0.24, 0.18, true);
      for (let i = 0; i < 6; i++)
        m.orb(
          i % 2 ? 0xffda70 : 0xff7633,
          Math.sin(i) * 0.114,
          y + 0.073,
          Math.cos(i) * 0.11,
          0.125,
          0.21 + Math.sin(i) * 0.118,
          0.11,
          true,
        ).rotation.z = Math.sin(i) * 0.275;
      break;
    }
    default:
      return null;
  }
  return m;
}
