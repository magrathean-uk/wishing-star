import type * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { Sculpture, vary } from './sculpt.ts';

const wool: Record<string, number> = {
  wool: 0xefe1c1,
  wool_red: 0xad3839,
  wool_green: 0x679751,
  wool_blue: 0x4876a6,
  wool_yellow: 0xe1ad41,
  wool_pink: 0xdb7792,
  wool_purple: 0x835389,
};
const oak = 0x915637,
  cream = 0xdab079,
  iron = 0x433733;
function boards(m: Sculpture, raised: boolean) {
  m.box(0x543021, 0, raised ? 0.395 : 0.007, 0, 0.99, raised ? 0.81 : 0.044, 0.99);
  const y = raised ? 0.823 : 0.037;
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 0.2;
    const colour = vary(0xa9683e, i, 1);
    m.box(colour, 0, y, z, 0.988, 0.039, 0.189);
    m.box(vary(colour, i, 0, 0.29), 0, y + 0.02, z + 0.064, 0.984, 0.003, 0.014);
    for (const s of [-1, 1]) m.post(iron, s * 0.417, y + 0.019, z, 0.014, 0.01);
  }
  if (!raised) return;
  for (let row = 0; row < 4; row++)
    for (const s of [-1, 1]) {
      const c = vary(oak, row, s, 0.29);
      m.box(c, 0, 0.1 + row * 0.2, 0.485 * s, 0.982, 0.187, 0.031);
      m.box(c, 0.485 * s, 0.1 + row * 0.2, 0, 0.031, 0.187, 0.97);
    }
  for (const s of [-1, 1])
    for (const d of [-1, 1]) {
      m.box(cream, 0.442 * s, 0.407, 0.49 * d, 0.093, 0.815, 0.051);
      m.box(cream, 0.49 * s, 0.407, 0.442 * d, 0.051, 0.815, 0.093);
      for (const y of [0.091, 0.733]) m.orb(iron, 0.442 * s, y, 0.512 * d, 0.021);
    }
}

/** Running bond. Half bricks meet across adjacent tiles. */
function masonry(m: Sculpture, c: number, floor = false, cobble = false) {
  const n = cobble ? 4 : 3;
  const height = floor ? 0.053 : cobble ? 0.799 : 1.017;
  const rows = floor ? 1 : cobble ? 3 : 4;
  const depths = floor || cobble ? n : 2;
  m.box(0x74645b, 0, height * 0.46, 0, 0.953, height * 0.95, 0.953);
  for (let row = 0; row < rows; row++)
    for (let d = 0; d < depths; d++) {
      const h = height / rows;
      const y = (row + 0.5) * h;
      const off = (d + row) % 2;
      const z = (d + 0.5) / depths - 0.5;
      for (let i = 0; i < 2 + off; i++) {
        const half = off && (i === 0 || i === 2);
        const w = half ? 0.25 : 0.5;
        const x = (i - off * 0.5) * 0.5 - 0.25 + (half ? 0.125 * (1 - i) : 0);
        const col = vary(c, d * 7 + i, row, 0.36);
        if (floor) m.box(col, x, y, z, w - 0.013, h, 1 / depths - 0.013);
        else m.soft(col, x, y, z, w - 0.008, h - 0.006, 1 / depths - 0.009);
      }
    }
}
function pane(m: Sculpture) {
  const s = 0.448;
  const frame = 0x628f9b;
  for (const a of [-s, s])
    for (const b of [-s, s]) {
      m.box(frame, a, s + b, 0, 0.047, 0.048, 0.922);
      m.box(frame, 0, s + a, b, 0.925, 0.048, 0.047);
      m.box(frame, a, s, b, 0.053, 0.942, 0.053);
      for (const y of [0.05, s * 2 - 0.05]) m.box(0xcce2de, a, y, b, 0.089, 0.089, 0.085);
      const sign = b < 0 ? -1 : 1;
      for (let i = 0; i < 2; i++) {
        const off = i * 0.098 - 0.049;
        m.between(
          i === 0 ? 0xc4eeeb : 0x89c6d1,
          [a * 0.56, 0.31 + off, b],
          [a * 0.56 + sign * 0.19, 0.56 + off, b],
          i ? 0.016 : 0.031,
          true,
        );
      }
    }
  for (const s of [-1, 1]) m.box(0xe0fbf2, 0, 0.036, s * 0.468, 0.84, 0.032, 0.009);
}
function yarn(m: Sculpture, c: number) {
  m.soft(c, 0, 0.436, 0, 0.98, 0.891, 0.982);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 0.066;
    for (const s of [-1, 1]) m.box(vary(c, i, 7, 0.19), x, 0.437, s * 0.489, 0.041, 0.71, 0.016);
    m.box(vary(c, i, 6, 0.16), x, 0.883, 0, 0.041, 0.017, 0.804);
  }
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      m.box(0xe1c482, d * 0.275, 0.451, s * 0.491, 0.049, 0.79, 0.022);
      m.box(0xc79a5d, s * 0.485, 0.438, d * 0.275, 0.024, 0.79, 0.049);
    }
    m.box(0xe5ca97, s * 0.275, 0.892, 0, 0.051, 0.022, 0.888);
    m.box(0xdcbe82, 0, 0.897, s * 0.275, 0.895, 0.022, 0.051);
  }
}

export function makeBlock(id: string): T.Group | null {
  const m = new Sculpture();
  if (Object.hasOwn(wool, id)) {
    yarn(m, wool[id]!);
    return m;
  }
  switch (id) {
    case 'plank':
    case 'floor_wood':
      boards(m, id === 'plank');
      break;
    case 'floor_brick':
      masonry(m, 0xab5b3d, true);
      break;
    case 'floor_stone':
      masonry(m, 0xa29785, true, true);
      break;
    case 'wall_brick':
      masonry(m, 0x8e8274);
      break;
    case 'wall_sandstone':
      masonry(m, 0xd79e65);
      break;
    case 'cobblestone':
      masonry(m, 0x787679, false, true);
      break;
    case 'glass':
      pane(m);
      break;
    case 'wall_log': {
      for (let i = 0; i < 4; i++) {
        const x = 0.25 * i - 0.375;
        const y = 1.04 + Math.sin(i * 19) * 0.042;
        m.post(vary(0x824628, i, 5, 0.35), x, y / 2, 0, 0.162, y);
        m.post(cream, x, y, 0, 0.151, 0.039);
        m.post(0xa47245, x, y + 0.022, 0, 0.111, 0.009);
        m.post(cream, x, y + 0.029, 0, 0.087, 0.009);
        m.post(0x8b5034, x, y + 0.035, 0, 0.026, 0.008);
      }
      for (const z of [-0.156, 0.156])
        for (const y of [0.19, 0.733]) {
          m.box(0x583826, 0, y, z, 1, 0.126, 0.062);
          for (const x of [-0.347, 0.347]) m.orb(iron, x, y, z * 1.19, 0.032);
        }
      break;
    }
    case 'hedge_block':
      m.soft(0x345436, 0, 0.406, 0, 0.951, 0.804, 0.964);
      for (let i = 0; i < 38; i++) {
        const x = hash2(i, 1, 171) - 0.5,
          z = hash2(i, 3, 171) - 0.5;
        const y = i < 17 ? 0.795 : 0.12 + hash2(i, 5, 119) * 0.638;
        m.orb(
          vary(i % 2 ? 0x587734 : 0x39602d, i, 11, 0.52),
          x * 0.88,
          y,
          i < 17 ? z * 0.84 : i % 2 ? 0.431 : -0.439,
          0.153,
          0.125,
          0.128,
        );
        if (i % 9 === 0) m.orb(0xc74026, x, y + 0.082, 0.509, 0.041);
      }
      break;
    case 'snow_block':
      m.soft(0xbcd4e4, 0, 0.403, 0, 0.996, 0.815, 0.996);
      m.soft(0xe9f1fa, 0, 0.747, 0, 1, 0.294, 1);
      for (let i = 0; i < 9; i++)
        m.orb(0xe9effa, hash2(i, 29, 4) * 0.78 - 0.39, 0.871, hash2(i, 15, 8) * 0.73 - 0.365, 0.114, 0.044, 0.127);
      break;
    case 'farmland':
      m.box(0x503224, 0, 0.012, 0, 1, 0.039, 1);
      for (let i = 0; i < 5; i++) m.orb(vary(0x74482d, i, 11, 0.22), i * 0.197 - 0.394, 0.029, 0, 0.105, 0.058, 0.531);
      break;
    case 'sand':
    case 'path_gravel':
    case 'path_stone': {
      const sand = id === 'sand',
        stone = id === 'path_stone';
      const base = sand ? 0xdeb976 : stone ? 0x68584a : 0x77695e;
      m.box(base, 0, 0.009, 0, 1, 0.046, 1);
      const n = stone ? 3 : 7;
      for (let i = 0; i < n * n; i++) {
        const x = ((i % n) + 0.35 + hash2(i, 6, 34) * 0.3) / n - 0.5;
        const z = (Math.floor(i / n) + 0.35 + hash2(i, 2, 49) * 0.3) / n - 0.5;
        const r = stone ? 0.196 : sand ? 0.016 : 0.031 + hash2(i, 3, 29) * 0.054;
        m.orb(
          vary(stone ? 0x9c8d7b : base, i, 23, 0.38),
          x,
          0.027,
          z,
          r,
          stone ? 0.036 : sand ? 0.009 : 0.026,
          r * (stone ? 0.943 : 0.737),
        );
      }
      break;
    }
    default:
      return null;
  }
  return m;
}
