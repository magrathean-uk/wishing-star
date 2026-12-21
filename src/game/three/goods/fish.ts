// A single set of species shapes, shared by catch, bag and dropped fish.
import { Sculpture } from '../sculpt.ts';

export const shoals: Record<string, readonly [number, number, number, number]> = {
  sardine: [0x438aa6, 0xddf2e8, 0x6bacc7, 0.079],
  mackerel: [0x206378, 0xc7dfdf, 0x66a6a6, 0.1],
  minnow: [0xa4b873, 0xf9efbd, 0xe9a666, 0.087],
  trout: [0x358591, 0xfee1c4, 0xff9066, 0.13],
  salmon: [0x54697e, 0xf98a83, 0xac5470, 0.112],
  goldfish: [0xff732a, 0xffcd70, 0xf96420, 0.17],
  pond_carp: [0xb07831, 0xffdb99, 0xb55d29, 0.154],
  glow_fish: [0x2274e2, 0x87fdf4, 0x22ffe9, 0.136],
  puffer_fish: [0xcf831d, 0xffe295, 0xf8ab4c, 0.222],
};

export function fishModel(id: string): Sculpture | null {
  const m = new Sculpture();
  if (id === 'moon_jelly') {
    m.curve(
      0x78c7da,
      0,
      0,
      0,
      [0, 0.05, 0.18, 0.045, 0.227, 0.035, 0.227, 0.097, 0.191, 0.164, 0.131, 0.205, 0.1, 0.224, 0, 0.242],
      22,
    );
    m.orb(0x9ae9ed, 0, 0.147, 0, 0.207, 0.116, 0.207, true);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      m.orb(0xb3caff, 0.182 * Math.cos(a), 0.061, 0.182 * Math.sin(a), 0.056, 0.042, 0.056);
      let p: [number, number, number] = [Math.cos(a) * 0.153, 0.063, Math.sin(a) * 0.153];
      const step = 0.033 + 0.018 * Math.cos(3.2 * i);
      for (let j = 0; j < 7; j++) {
        const q: [number, number, number] = [0.151 * Math.cos(a) + 0.042 * Math.sin(i + j), p[1] - step, p[2]];
        m.between(i % 2 ? 0x69ccd7 : 0xbd8bdc, p, q, 0.011);
        p = q;
      }
    }
    return m;
  }
  if (!shoals[id]) return null;
  const [back, belly, fin, h] = shoals[id]!;
  const big = id === 'puffer_fish',
    gleam = id === 'glow_fish';
  const len = big ? 0.238 : 0.307,
    depth = h * 0.59 + 0.019;
  m.orb(back, 0, 0, 0, len, h, depth);
  m.orb(belly, 0, -h * 0.337, 0, len * 0.896, h * 0.734, depth * 0.969);
  m.orb(fin, -len * 0.215, h * 0.874, 0, len * 0.311, 0.044, 0.015, gleam).rotation.z = 0.34;
  if (big) {
    for (let i = 0; i < 11; i++) {
      const a = (i - 5) * 0.392;
      m.point(0xf2c266, Math.sin(a) * 0.235, Math.cos(a) * 0.236, 0, 0.022, 0.055).rotation.z = -a;
    }
  }
  for (const side of [-1, 1]) {
    const x = len * 0.633;
    const sz = h * 0.086 + 0.015;
    const fancy = id === 'goldfish' || gleam;
    m.orb(fin, -len * 1.073, side * 0.072, 0, fancy ? 0.149 : 0.114, fancy ? 0.076 : 0.049, 0.021, gleam).rotation.z =
      -side * 0.59;
    m.orb(0xfef0be, x, h * 0.221, depth * 0.72 * side, sz * 1.25);
    m.orb(0x142434, x + 0.003, h * 0.215, depth * 0.81 * side, sz);
    m.orb(0xffffff, x + 0.011, h * 0.245 + 0.007, (depth * 0.8 + sz) * side, sz * 0.29);
    m.orb(fin, 0.022, -h * 0.342, depth * 0.95 * side, 0.087, 0.04, 0.023, gleam).rotation.z = 0.53;
    if (id === 'mackerel') {
      for (let j = 0; j < 7; j++)
        m.orb(0x15374e, 0.116 - 0.047 * j, h * 0.451, depth * 0.806 * side, 0.012, h * 0.453, 0.011).rotation.z = 0.286;
    } else
      for (let i = 0; i < 6; i++) {
        const y = h * (0.243 + 0.089 * Math.sin(i * 2));
        const q = 0.115 - 0.054 * i;
        m.orb(fin, q, y, depth * side * Math.sqrt(1 - (q / len) ** 2 - (y / h) ** 2), 0.014, 0.016, 0.011, gleam);
      }
  }
  return m;
}
