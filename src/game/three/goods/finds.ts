import type * as T from 'three';
import { star } from '../decoration.ts';
import { bake, Sculpture } from '../sculpt.ts';

const gold = 0xf1b13d,
  brass = 0xb67b36,
  twine = 0xd9aa71,
  red = 0xcc3842,
  ink = 0x352b2b;
function parcel(m: Sculpture, id: string): void {
  m.soft(id === 'hat_parcel' ? 0x8360af : 0xb77334, 0, 0, 0, 0.474, 0.327, 0.36);
  for (const x of [-1, 1]) {
    const q = m.box(0xe5c59a, x * 0.062, 0.197, 0, 0.15, 0.038, 0.077);
    q.rotation.z = x * 0.41;
  }
  m.box(red, 0, 0, 0, 0.058, 0.344, 0.378);
  m.box(red, 0, 0, 0, 0.489, 0.342, 0.058);
  m.box(0xffe5b1, 0.123, 0.044, 0.19, 0.127, 0.093, 0.011).rotation.z = 0.32;
}
export function finds(id: string): T.BufferGeometry | null {
  const m = new Sculpture();
  switch (id) {
    case 'treasure_coin':
      m.post(0xf8af30, 0, 0, 0, 0.226, 0.091).rotation.x = Math.PI / 2;
      m.ring(brass, 0, 0, 0.053, 0.196);
      m.add(star(0xffe674, 0.147, 5, true).translateZ(0.064));
      break;
    case 'star_fragment':
    case 'star_lamp':
      m.add(star(0xff9922, 0.273, 5, true));
      m.add(star(0xfff5be, 0.188, 5, true).translateZ(0.039));
      break;
    case 'glasses':
      for (const s of [-1, 1]) {
        const x = s * 0.153;
        m.post(0x78cbd1, x, 0, 0, 0.118, 0.031).rotation.x = 1.57;
        m.ring(gold, x, 0, 0.021, 0.129);
        m.box(0xf1feff, x, 0.016, 0.027, 0.143, 0.027, 0.019).rotation.z = 0.6;
        m.box(0x9a4429, s * 0.243, 0.032, -0.121, 0.022, 0.021, 0.259);
      }
      m.box(gold, 0, 0.043, 0, 0.113, 0.035, 0.029);
      break;
    case 'feather':
      for (let i = 1; i <= 7; i++) {
        const y = i * 0.065 - 0.235;
        for (const s of [-1, 1])
          m.soft(i > 5 ? 0x237a8d : 0xd9ecdc, s * 0.056, y, 0, 0.071, 0.158, 0.023).rotation.z = -s * 0.72;
      }
      m.post(gold, 0, 0, 0.018, 0.013, 0.588);
      break;
    case 'poppy':
      m.post(0x568c51, 0, -0.095, 0, 0.021, 0.387);
      m.orb(0x6ba04f, 0.068, -0.134, 0, 0.054, 0.112, 0.034).rotation.z = -0.66;
      for (let i = 0; i < 5; i++)
        m.orb(red, 0.105 * Math.sin(i * 1.256), 0.094 + 0.105 * Math.cos(i * 1.256), 0, 0.111, 0.114, 0.052);
      m.orb(ink, 0, 0.095, 0.053, 0.063);
      break;
    case 'string':
    case 'wool':
    case 'lasso':
      if (id === 'lasso') {
        for (let i = 0; i < 3; i++) m.ring(twine, 0, i * 0.009, i * 0.03, 0.213 - i * 0.016);
        m.between(twine, [-0.144, -0.144, 0], [0.243, -0.259, 0], 0.024);
      } else {
        m.orb(0xfbe4bd, 0, 0, 0, 0.189);
        for (let i = 0; i < 7; i++) m.ring(i % 2 ? 0xe5bc82 : 0xfff2cd, 0, 0, 0, 0.197).rotation.set(i, i * 0.594, 0);
        m.box(red, 0, 0, 0.191, 0.077, 0.224, 0.033).rotation.z = 0.812;
      }
      break;
    case 'lamp':
      m.post(0xffde6e, 0, 0, 0, 0.153, 0.304);
      m.orb(0xffc029, 0, 0, 0, 0.166, 0.214, 0.166, true);
      for (const s of [-1, 1]) {
        m.post(ink, 0, s * 0.163, 0, 0.197, 0.053);
        m.post(brass, s * 0.146, 0, 0.104, 0.015, 0.304);
      }
      m.ring(brass, 0, 0.227, 0, 0.086);
      break;
    case 'teddy':
    case 'george_dino': {
      const dino = id === 'george_dino';
      const fur = dino ? 0x689c38 : 0xb2612b;
      m.orb(fur, 0, -0.065, 0, 0.135, 0.172, 0.11);
      m.orb(fur, 0, 0.131, 0, 0.158, 0.158, 0.128);
      m.orb(twine, 0, 0.089, 0.11, 0.092, 0.068, dino ? 0.143 : 0.063);
      for (const s of [-1, 1]) {
        m.orb(fur, s * 0.166, -0.041, 0, 0.054, 0.092, 0.068);
        m.orb(fur, s * 0.096, -0.198, 0.08, 0.081, 0.067, 0.088);
        m.orb(ink, s * 0.056, 0.161, 0.114, 0.019);
        if (!dino) m.orb(fur, s * 0.133, 0.241, 0, 0.071);
      }
      if (dino)
        for (let i = 0; i < 4; i++)
          m.point(0xbee848, 0, 0.292 - i * 0.078, 0.041 - i * 0.068, 0.057, 0.123).rotation.x = -i * 0.51;
      break;
    }
    case 'mic':
      m.post(0x353044, 0, -0.087, 0, 0.064, 0.383, true);
      m.post(0xf391cb, 0, 0.06, 0, 0.083, 0.081);
      m.orb(0xbbafc5, 0, 0.176, 0, 0.129);
      m.post(0x873771, 0, 0.187, 0, 0.134, 0.03);
      break;
    case 'space_part':
      m.ring(0x4585b8, 0, 0, 0, 0.202);
      m.orb(0x65c7f4, 0, 0, 0, 0.112, 0.11, 0.108, true);
      for (let i = 0; i < 6; i++)
        m.box(brass, 0.19 * Math.sin(i * 1.047), 0.19 * Math.cos(i * 1.047), 0, 0.071, 0.096, 0.102).rotation.z =
          -i * 1.047;
      break;
    case 'gunpowder':
      // Traded as a sealed, dark pouch tied with two bands.
      m.orb(0x454052, 0, 0, 0, 0.182, 0.206, 0.177);
      m.post(0x353040, 0, 0.2, 0, 0.105, 0.134);
      m.post(twine, 0, 0.178, 0, 0.114, 0.029);
      m.post(brass, 0, 0.208, 0, 0.113, 0.019);
      m.add(star(gold, 0.077, 4).translateZ(0.177));
      break;
    case 'emerald':
    case 'sea_glass': {
      const c = id === 'emerald' ? 0x10b775 : 0x54c6cc;
      m.curve(c, 0, 0, 0, [0, -0.251, 0.168, -0.078, 0.169, 0.108, 0.092, 0.19, 0, 0.191], id === 'emerald' ? 6 : 4);
      m.add(star(0xd4ffea, 0.047, 4).translateY(0.102).translateZ(0.159));
      if (id === 'sea_glass') m.rotation.z = -0.73;
      break;
    }
    case 'pebble':
      m.orb(0x8a858a, 0, 0, 0, 0.233, 0.143, 0.181);
      m.orb(0xbbada8, 0, 0.021, 0.002, 0.227, 0.029, 0.184).rotation.z = 0.127;
      break;
    case 'fossil':
    case 'gold_ore': {
      m.orb(0x898183, 0, 0, 0, 0.211, 0.212, 0.153);
      for (let i = 0; i < 17; i++) {
        const r = id === 'fossil' ? 0.019 + i * 0.009 : i % 2 ? 0.138 : 0.089;
        const x = Math.cos(i * 0.58) * r,
          y = Math.sin(i * 0.58) * r;
        if (id === 'fossil') m.orb(twine, x, y, 0.153 - r * 0.18, 0.021 + i * 0.0012);
        else m.soft(gold, x, y, 0.117, 0.064, 0.051, 0.059).rotation.set(0.54 * i, 0.27 * i, i);
      }
      break;
    }
    case 'parcel':
    case 'hat_parcel':
      parcel(m, id);
      break;
    default:
      return null;
  }
  return bake(m);
}
