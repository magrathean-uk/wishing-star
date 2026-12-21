import * as T from 'three';
import { star } from '../decoration.ts';
import { Sculpture, vary } from '../sculpt.ts';

const gold = 0xf8c64f,
  manila = 0xf7da95,
  timber = 0x7e4125,
  brown = 0x532b1a;
function gem(m: Sculpture, c: number): void {
  const crystal = new T.Mesh(
    new T.OctahedronGeometry(0.342),
    new T.MeshStandardMaterial({ color: c, flatShading: true }),
  );
  crystal.scale.y = 1.33;
  crystal.rotation.y = 0.38;
  m.add(crystal);
  const shine = star(0xf8ffe1, 0.073, 4);
  shine.position.set(-0.097, 0.154, 0.137);
  m.add(shine);
}
export function materialItem(id: string): Sculpture | null {
  const m = new Sculpture();
  switch (id) {
    case 'coal':
    case 'iron_ore':
      for (let i = 0; i < 5; i++) {
        const a = i * 1.57;
        m.orb(
          vary(id === 'coal' ? 0x242938 : 0x857263, i, 5),
          Math.sin(a) * 0.128,
          (i % 2) * 0.097,
          i === 4 ? 0.19 : Math.cos(a) * 0.143,
          0.17,
          0.174,
          0.154,
        ).rotation.y = i;
        if (id === 'iron_ore') {
          m.soft(0xda996d, 0.27 * Math.sin(a), 0.167, 0.179 * Math.cos(a), 0.108, 0.131, 0.091).rotation.set(
            0.283,
            i,
            0.55,
          );
          m.soft(0xb77f49, 0.139 * Math.sin(a), -0.056, 0.213 * Math.cos(a), 0.12, 0.096, 0.139).rotation.set(
            0.522,
            i,
            0.596,
          );
        }
      }
      break;
    case 'iron_ingot':
    case 'gold_ingot': {
      const col = id === 'gold_ingot' ? gold : 0x9cb4ca,
        rim = id === 'gold_ingot' ? 0xffe893 : 0xdce6eb;
      for (let j = 0; j < 3; j++) {
        const y = j === 2 ? 0.287 : 0.094,
          z = j === 2 ? 0 : j === 1 ? 0.179 : -0.179;
        m.soft(col, 0, y, z, 0.67, 0.187, 0.342);
        m.soft(rim, 0, y + 0.075, z, 0.609, 0.054, 0.304);
      }
      const stamp = star(col, 0.078, 4);
      stamp.rotation.x = -Math.PI / 2;
      m.add(stamp.translateZ(0.39));
      break;
    }
    case 'diamond':
    case 'treasure_gem':
      gem(m, id === 'diamond' ? 0x52cfec : 0xb42640);
      break;
    case 'treasure_pearl':
    case 'ender_pearl':
    case 'snowball': {
      const c = id === 'snowball' ? 0xd5ecf8 : id === 'ender_pearl' ? 0x15616e : 0xffdfd4;
      m.orb(c, 0, 0, 0, 0.239);
      for (let j = 0; j < 7; j++) {
        const a = j * 0.234 + 0.22;
        m.orb(0xffffff, -0.143 * Math.sin(a), 0.137 * Math.cos(a), 0.198, 0.024, 0.024, 0.011, true);
      }
      if (id === 'ender_pearl') m.ring(0x4edfd2, 0, 0, 0.182, 0.159);
      break;
    }
    case 'rotten_flesh':
      m.orb(0x823820, 0, 0, 0, 0.263, 0.108, 0.147);
      for (let i = 0; i < 7; i++)
        m.soft(0x75883d, 0.176 * Math.cos(i), 0.061, 0.083 * Math.sin(i), 0.069, 0.089, 0.086).rotation.y = i;
      break;
    case 'leather':
    case 'leather_scrap':
      for (let i = 0; i < (id === 'leather' ? 3 : 1); i++) {
        const z = 0.067 * i;
        m.soft(vary(timber, 1, i, 0.33), 0, z, 0, 0.63, 0.079, 0.428).rotation.y = i * 0.18;
      }
      if (id === 'leather') {
        m.soft(0xc29a58, 0.077, 0.073, 0, 0.068, 0.229, 0.487).rotation.y = 0.23;
        m.soft(0xeaca83, 0.217, 0.077, 0.011, 0.069, 0.226, 0.475).rotation.y = 0.23;
      }
      break;
    case 'bone':
      m.post(0xfdeac1, 0, 0, 0, 0.068, 0.556);
      for (const s of [-1, 1]) for (const dx of [-1, 1]) m.orb(manila, 0.069 * dx, 0.275 * s, 0, 0.091, 0.086, 0.075);
      m.rotation.z = -0.765;
      break;
    case 'stick':
    case 'light_stick':
      m.post(timber, 0, 0, 0, 0.067, 0.846);
      m.post(0xb37a3c, 0, 0.428, 0, 0.054, 0.019);
      if (id === 'light_stick') {
        m.post(gold, 0, 0.227, 0, 0.098, 0.095);
        m.orb(0xffce62, 0, 0.43, 0, 0.129, 0.193, 0.129, true);
        m.orb(0xfff3bc, 0, 0.44, 0.127, 0.056, 0.094, 0.017, true);
      } else {
        m.between(timber, [0, 0.058, 0], [0.136, 0.219, 0], 0.039);
        m.between(0xb87334, [0.004, -0.326, 0.062], [0.008, 0.405, 0.062], 0.011);
      }
      m.rotation.z = -0.564;
      break;
    case 'log':
    case 'driftwood': {
      const c = id === 'log' ? 0x73401f : 0xb89172;
      m.post(c, 0, 0, 0, 0.207, 0.627);
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * i) / 6;
        m.post(vary(c, i, 1, 0.33), 0.187 * Math.cos(a), 0, 0.187 * Math.sin(a), 0.034, 0.606);
      }
      for (const sign of [-1, 1]) {
        for (let j = 0; j < 5; j++)
          m.post(j % 2 ? 0x9e5e34 : 0xe6bc7f, 0, sign * (0.316 + j * 0.004), 0, 0.194 - j * 0.035, 0.009);
      }
      m.rotation.set(0.516, 0.013, -0.741);
      break;
    }
    case 'arrow':
      m.post(timber, 0, 0, 0, 0.023, 0.787);
      m.point(0x7c9cb7, 0, 0.451, 0, 0.083, 0.201);
      for (const sign of [-1, 1])
        for (let i = 0; i < 4; i++)
          m.soft(0xe8e8c4, sign * 0.043, -0.391 + i * 0.039, 0, 0.077, 0.072, 0.031).rotation.z = 0.471 * sign;
      for (const y of [-0.24, 0.33]) m.post(gold, 0, y, 0, 0.032, 0.057);
      m.rotation.z = -0.585;
      break;
    case 'tnt':
      for (let i = 0; i < 9; i++) {
        const x = ((i % 3) - 1) * 0.172,
          z = (Math.floor(i / 3) - 1) * 0.172;
        m.post(i % 2 ? 0xbb292a : 0xdf493a, x, 0.26, z, 0.087, 0.52);
        m.post(0x87231b, x, 0.52, z, 0.063, 0.016);
      }
      for (const y of [0.131, 0.382]) m.soft(brown, 0, y, 0, 0.538, 0.072, 0.538);
      m.between(brown, [0, 0.516, 0], [0.055, 0.661, 0], 0.022);
      m.between(brown, [0.055, 0.661, 0], [0.146, 0.681, 0], 0.022);
      break;
    case 'boat':
      for (let i = -4; i <= 4; i++) {
        const z = 0.125 * i,
          w = 0.473 - 0.018 * i * i;
        m.soft(i % 2 ? 0xb96d36 : 0x9c572b, 0, 0.03, z, w, 0.082, 0.135);
        for (const s of [-1, 1]) {
          m.box(timber, w * 0.5 * s, 0.108, z, 0.054, 0.15, 0.129).rotation.y = -0.147 * i * s;
          m.soft(manila, w * 0.509 * s, 0.194, z, 0.047, 0.044, 0.166).rotation.y = -0.147 * i * s;
        }
      }
      for (const z of [-0.184, 0.184]) m.box(0xe39d5b, 0, 0.158, z, 0.437, 0.044, 0.131);
      for (const s of [-1, 1]) m.between(timber, [s * 0.091, 0.211, -0.076], [s * 0.441, 0.054, 0.296], 0.023);
      m.rotation.y = 0.748;
      break;
    default:
      return null;
  }
  return m;
}
