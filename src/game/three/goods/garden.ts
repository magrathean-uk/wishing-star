import { Sculpture, vary } from '../sculpt.ts';

const green = 0x4d903f,
  stem = 0x436833,
  leather = 0x875426;
const flowers: Record<string, number> = {
  flower_red: 0xe54338,
  flower_yellow: 0xffc224,
  flower_blue: 0x547de2,
  flower_white: 0xfff3e8,
  flower_pink: 0xef7fb2,
  sunflower: 0xffbf19,
};
const seeds: Record<string, number> = {
  wheat_seed: 0xefa940,
  carrot_seed: 0xe66716,
  sunflower_seed: 0xf2cf42,
  pumpkin_seed: 0xdf741e,
  cane_seed: 0x79b945,
};
function leaf(m: Sculpture, x: number, y: number, z: number, sign: number, r: number): void {
  m.orb(green, x, y, z, r, r * 0.37, r * 0.56).rotation.z = sign * 0.55;
  m.between(
    0x8caf44,
    [x - r * sign * 0.72, y - r * 0.44, z + 0.32 * r],
    [x + r * 0.71 * sign, y + r * 0.43, z + 0.32 * r],
    r * 0.056,
  );
}
export function gardenItem(id: string): Sculpture | null {
  const m = new Sculpture();
  if (flowers[id]) {
    m.between(stem, [-0.05, 0, 0], [0, 0.711, 0], 0.026);
    for (const sign of [-1, 1]) leaf(m, 0.113 * sign - 0.024, 0.27 + sign * 0.085, 0, sign, 0.154);
    const big = id === 'sunflower',
      n = big ? 14 : 7;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2;
      const c = vary(flowers[id]!, j, 6, 0.08);
      m.orb(c, 0.191 * Math.cos(a), 0.722 + 0.191 * Math.sin(a), 0, 0.137, big ? 0.064 : 0.099, 0.056).rotation.z = a;
    }
    m.orb(big ? 0x64361c : 0xf09620, 0, 0.722, 0.057, big ? 0.164 : 0.112, big ? 0.164 : 0.112, 0.074);
    if (big)
      for (let i = 0; i < 21; i++) {
        const r = Math.sqrt(i) * 0.029;
        m.orb(0x93642c, r * Math.sin(i * 2.4), 0.722 + r * Math.cos(i * 2.4), 0.125 - r * r, 0.016);
      }
  } else if (seeds[id]) {
    m.soft(0xbd8849, 0, 0.27, 0, 0.525, 0.57, 0.176);
    m.soft(0xe9be80, 0, 0.296, 0.028, 0.515, 0.536, 0.156);
    m.box(0xffebbd, 0, 0.5, 0.106, 0.468, 0.05, 0.015);
    m.orb(0xffe2a4, 0, 0.26, 0.112, 0.18, 0.17, 0.014);
    m.orb(seeds[id]!, 0, 0.242, 0.132, 0.123, 0.104, 0.018);
    leaf(m, 0.04, 0.353, 0.133, 1, 0.065);
    for (let j = 0; j < 4; j++)
      m.orb(
        j % 2 ? leather : 0xe9b968,
        0.142 * j - 0.18,
        0.036,
        0.223 + 0.052 * Math.sin(j * 2),
        0.078,
        0.039,
        0.047,
      ).rotation.y = j;
    if (id === 'sunflower_seed')
      for (let j = 0; j < 9; j++) {
        const a = (j * Math.PI * 2) / 9;
        m.orb(0xffc622, Math.sin(a) * 0.113, 0.242 + Math.cos(a) * 0.113, 0.126, 0.038, 0.054, 0.014).rotation.z = -a;
      }
  } else
    switch (id) {
      case 'egg':
        m.orb(0xffebca, 0, 0.22, 0, 0.218, 0.259, 0.218);
        m.orb(0xffebca, 0, 0.312, 0, 0.2, 0.255, 0.2);
        for (let i = 0; i < 17; i++) {
          const a = i * 1.58,
            y = 0.175 + 0.007 * i;
          m.orb(0xc68850, 0.215 * Math.sin(a), y, 0.215 * Math.cos(a), 0.009, 0.011, 0.009);
        }
        break;
      case 'banana':
        for (let i = 0; i <= 15; i++) {
          const x = i / 15 - 0.5,
            h = 0.116 + 0.144 * Math.cos(x * 2.81);
          const y = 0.43 - 0.42 * Math.cos(2.64 * x);
          m.orb(i === 15 || i === 0 ? leather : 0xffce2e, x, y, 0, h * 0.52, h * 0.53, h * 0.48);
          if (i > 0 && i < 15) m.orb(0xffe75a, x, y + 0.034, h * 0.4, h * 0.42, h * 0.169, h * 0.128);
        }
        break;
      case 'apple':
      case 'orange': {
        const round = id === 'orange',
          c = round ? 0xf48325 : 0xcc3032;
        if (round) m.orb(c, 0, 0.276, 0, 0.3, 0.297, 0.3);
        else
          for (let i = 0; i < 5; i++) {
            const a = (i * 2 * Math.PI) / 5;
            m.orb(c, Math.sin(a) * 0.09, 0.28, Math.cos(a) * 0.09, 0.211, 0.269, 0.211);
          }
        m.between(leather, [0, 0.468, 0], [-0.052, 0.688, 0.012], 0.026);
        leaf(m, 0.079, 0.626, 0.025, 1, 0.145);
        m.orb(round ? 0xffc766 : 0xff8074, -0.12, 0.376, 0.242, 0.033, 0.063, 0.025).rotation.z = -0.27;
        break;
      }
      case 'carrot':
        m.point(0xe7631d, 0, 0.32, 0, 0.157, 0.647).rotation.z = Math.PI;
        m.orb(0xf5791d, 0, 0.623, 0, 0.159, 0.072, 0.159);
        for (const s of [-1, 1]) leaf(m, 0.083 * s, 0.776, 0, s, 0.157);
        m.orb(0x5a912c, 0, 0.792, 0, 0.044, 0.197, 0.056);
        for (let i = 0; i < 4; i++)
          m.box(
            0xb64117,
            0.018 * (i % 2 ? -1 : 1),
            0.223 + 0.099 * i,
            0.054 + 0.024 * i,
            0.051 + 0.011 * i,
            0.013,
            0.012,
          );
        m.rotation.z = -0.45;
        break;
      case 'mushroom':
        m.post(0xfbe4b6, 0, 0.179, 0, 0.093, 0.338, true);
        m.orb(0xf2d1a2, 0, 0.314, 0, 0.31, 0.074, 0.31);
        m.orb(0xcb3129, 0, 0.384, 0, 0.326, 0.185, 0.326);
        for (let i = 0; i < 7; i++) {
          const a = (Math.PI * 2 * i) / 7;
          m.orb(0xffdfba, 0.244 * Math.cos(a), 0.496, 0.244 * Math.sin(a), 0.055, 0.033, 0.051);
        }
        m.orb(0xffdfba, 0, 0.568, 0, 0.065, 0.019, 0.065);
        break;
      case 'wheat':
      case 'sugar_cane':
        for (let i = -1; i <= 1; i++) {
          const t = new Sculpture(),
            cane = id === 'sugar_cane';
          if (cane) {
            for (let j = 0; j < 4; j++) {
              t.post(i === 0 ? 0x9bbe50 : 0x78a632, 0, 0.123 + 0.246 * j, 0, 0.069, 0.24);
              t.post(stem, 0, 0.246 * j, 0, 0.071, 0.027);
            }
            leaf(t, 0.072, 0.904, 0, 1, 0.131);
          } else {
            t.post(0xb28235, 0, 0.404, 0, 0.022, 0.808);
            for (let j = 0; j < 10; j++) {
              const s = j % 2 ? 1 : -1;
              t.orb(j % 2 ? 0xfac553 : 0xe3a632, 0.048 * s, 0.576 + 0.043 * j, 0, 0.037, 0.073, 0.043).rotation.z =
                -s * 0.64;
            }
          }
          t.rotation.z = -i * 0.196;
          t.position.set(0.054 * i, -0.065 * Math.abs(i), i === 0 ? 0.086 : 0);
          m.add(t);
        }
        m.soft(leather, 0, 0.254, 0, 0.336, 0.085, 0.314);
        m.soft(0xe3ac71, 0, 0.251, 0, 0.34, 0.041, 0.323);
        break;
      case 'pumpkin':
        for (let i = 0; i < 10; i++) {
          const t = (i * Math.PI) / 5;
          m.orb(i % 2 ? 0xf67a13 : 0xe56618, 0.202 * Math.sin(t), 0.298, 0.202 * Math.cos(t), 0.184, 0.302, 0.184);
        }
        m.post(stem, 0, 0.603, 0, 0.064, 0.191, true).rotation.z = 0.41;
        leaf(m, 0.115, 0.606, 0, 1, 0.165);
        break;
      case 'gum_leaf':
        leaf(m, 0, 0, 0, 1, 0.34);
        m.between(stem, [-0.344, -0.234, 0.094], [0.103, 0.054, 0.146], 0.011);
        break;
      case 'pine_cone':
        for (let i = 0; i < 30; i++) {
          const y = i * 0.021,
            r = 0.078 + 0.106 * Math.sin((i + 3) * 0.092);
          m.orb(i % 2 ? 0x87512a : 0x9e6336, r * Math.sin(i * 2.4), y, r * Math.cos(i * 2.4), 0.083, 0.131, 0.087);
        }
        m.post(leather, 0, 0.641, 0, 0.041, 0.172);
        break;
      default:
        return null;
    }
  return m;
}
