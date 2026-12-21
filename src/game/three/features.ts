import type * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { star } from './decoration.ts';
import { makePlant } from './flora.ts';
import { Sculpture, vary } from './sculpt.ts';

type Point = [number, number, number];
const oak = 0x73462d,
  light = 0xb2885d,
  dark = 0x442b21,
  iron = 0x49423b,
  cream = 0xf6e2bc,
  brass = 0xe7ad47;
const joinable = new Set(['fence', 'plot_fence', 'fence_post', 'stone_wall', 'gate', 'rail', 'rail_curve']);
export function joins(type: string): boolean {
  return joinable.has(type);
}
export const sides = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

function joined(type: string, mask: number, winter: boolean, distant: boolean): T.Group {
  const m = new Sculpture();
  m.constrained = distant;
  const wall = type === 'stone_wall';
  const painted = type === 'plot_fence';
  const track = type === 'rail' || type === 'rail_curve';
  const gate = type === 'gate';
  const col = painted ? 0xbda582 : light;
  if (track) {
    if (mask === 0) mask = type === 'rail_curve' ? 3 : 10;
  } else if (!wall) {
    if (!mask && type !== 'fence_post') mask = 10;
    const h = painted ? 0.77 : 1.012;
    if (!gate) {
      m.box(painted ? 0xb08e73 : oak, 0, h / 2, 0, 0.137, h, 0.139);
      m.box(dark, 0, h - 0.09, 0, 0.151, 0.036, 0.151);
      m.box(col, 0, h, 0, 0.185, 0.064, 0.185);
      m.point(col, 0, h + 0.066, 0, 0.103, 0.088);
      if (winter) m.orb(0xe4edf3, 0, h + 0.081, 0, 0.111, 0.046, 0.103);
    }
  }
  if (wall && !mask) mask = 10;
  for (let i = 0; i < 4; i++) {
    if (!(mask & (1 << i))) continue;
    const arm = new Sculpture();
    arm.constrained = distant;
    arm.rotation.y = (-Math.PI / 2) * i;
    m.add(arm);
    if (wall) {
      for (let j = 0; j < 4; j++) {
        const col = vary(j === 3 ? 0xa29789 : 0x786d66, i, j, 0.18);
        arm.box(col, 0, 0.114 + j * 0.219, -0.251, 0.45, 0.202, 0.484);
        if (!distant) arm.box(col, 0.039, 0.162 + j * 0.216, -0.241, 0.38, 0.086, 0.431).rotation.z = 0.049;
      }
      if (winter) arm.orb(0xe6eaf2, 0, 0.898, -0.23, 0.238, 0.08, 0.296);
    } else if (track) {
      for (let j = 0; j < 2; j++) {
        const z = -0.125 - 0.25 * j;
        arm.box(vary(0x5b3924, j, i, 0.31), 0, 0.041, z, 0.898, 0.071, 0.139);
        for (const s of [-1, 1]) arm.post(iron, s * 0.317, 0.079, z, 0.034, 0.036);
      }
      for (const s of [-1, 1]) {
        arm.box(0x674d39, s * 0.269, 0.103, -0.25, 0.062, 0.141, 0.502);
        arm.box(0x969194, s * 0.269, 0.176, -0.25, 0.076, 0.019, 0.508);
      }
    } else if (gate) {
      arm.box(oak, 0, 0.45, -0.435, 0.112, 0.913, 0.133);
      // The gate is passable, so its two leaves latch in the open position.
      arm.box(light, 0.217, 0.601, -0.39, 0.438, 0.094, 0.061);
      arm.box(light, 0.217, 0.21, -0.39, 0.438, 0.094, 0.061);
      arm.box(iron, 0, 0.59, -0.41, 0.145, 0.056, 0.193);
    } else {
      const top = painted ? 0.52 : 0.744;
      for (const y of [0.225, top]) {
        arm.box(col, -0.043, y, -0.26, 0.052, 0.108, 0.49);
        if (!distant) arm.orb(iron, -0.081, y, -0.059, 0.014);
      }
      if (painted) {
        if (winter)
          for (let j = 0; j < 6; j++) {
            const z = -(j + 0.5) / 12;
            const height = 0.668 + z * 0.38 * (1 + z);
            arm.orb(j % 2 ? 0x194638 : 0x30593c, 0.093, height, z, 0.066, 0.063, 0.105).rotation.x = 0.47;
            if (j % 3 === 0)
              arm.orb(j === 3 ? 0xc92f28 : 0xffc06b, 0.147, height - 0.027, z, 0.039, 0.044, 0.039, j === 0);
            if (j === 2) arm.orb(0xd4e4ee, 0.083, height + 0.05, z, 0.063, 0.025, 0.145);
          }
        for (let j = 0; j < 2; j++) {
          const z = -0.207 - 0.203 * j;
          const colour = vary(0xe3cf9d, i, j, 0.115);
          arm.box(colour, 0.021, 0.356, z, 0.067, 0.597, 0.133);
          arm.box(colour, 0.021, 0.663, z, 0.066, 0.093, 0.093).rotation.x = Math.PI / 4;
          if (!distant) arm.orb(0x704836, 0.061, 0.514, z, 0.013);
          if (winter) arm.orb(0xf2f5fc, 0.022, 0.709, z, 0.056, 0.039, 0.091);
        }
      } else if (winter) arm.box(0xe9f0f8, -0.042, top + 0.07, -0.266, 0.074, 0.043, 0.451);
    }
  }
  return m;
}
export const WEB_KNOT = 1.72;
function web(m: Sculpture, height: number, high = false): void {
  // Bow targets hang above the sword webs, with a luminous knot in the
  // middle. Even seen from the side, the strands sag between the stakes.
  const node = (i: number, r: number): Point => {
    const a = (i * Math.PI) / 4;
    const u = Math.sin(a),
      v = Math.cos(a);
    return [r * u * 0.906, height + r * v * (high ? 1.2 : 1), -0.119 + 0.217 * r + Math.sin(i * 2.356) * r * 0.182];
  };
  const silk = high ? 0xc6d7ff : 0xe4dfcd;
  for (let i = 0; i < 8; i++) {
    m.between(silk, node(i, 0), node(i, i % 2 ? 0.69 : 0.577), 0.014);
    for (let k = 1; k < 5; k++) {
      const r = k * 0.116;
      const a = node(i, r),
        b = node(i + 1, r);
      const c: Point = [(a[0] + b[0]) * 0.483, (a[1] + b[1]) * 0.5 - 0.031, (a[2] + b[2]) * 0.5 - 0.031];
      m.between(silk, a, c, 0.0092);
      m.between(silk, c, b, 0.0092);
      if ((k + 3 * i) % 5 === 0) m.orb(0xa1dce9, c[0], c[1] - 0.02, c[2], 0.025, 0.033, 0.023, true);
    }
  }
  if (high) {
    m.orb(0xd5791d, 0, height, -0.119, 0.131, 0.13, 0.107);
    m.orb(0xffd357, 0, height, -0.119, 0.077, 0.077, 0.126, true);
    for (let k = 0; k < 3; k++) m.ring(0xf7c06e, 0, height, -0.119, 0.176).rotation.y = (k * Math.PI) / 3;
  }
}
function conch(m: Sculpture, pink: boolean): void {
  if (pink) {
    for (let i = 0; i < 11; i++) {
      const rib = new Sculpture();
      rib.rotation.y = (i - 5) * 0.181;
      rib.position.z = 0.152;
      rib.orb(i % 2 ? 0xffcbb1 : 0xea8e79, 0, 0.066, -0.147, 0.047, 0.062, 0.19 - Math.abs(i - 5) * 0.011);
      rib.orb(cream, 0, 0.073, -0.282 + Math.abs(i - 5) * 0.011, 0.041, 0.053, 0.054);
      m.add(rib);
    }
    m.orb(0xffb99f, 0, 0.051, 0.128, 0.12, 0.051, 0.092);
  } else {
    m.orb(cream, 0, 0.104, 0, 0.224, 0.137, 0.19);
    let last: Point = [0, 0.265, 0];
    for (let i = 1; i <= 42; i++) {
      const a = i * 0.34;
      const t = i / 42;
      const p: Point = [Math.cos(a) * t * 0.212, 0.266 - 0.14 * t * t, Math.sin(a) * t * 0.192];
      m.between(i % 4 ? 0xcf8760 : 0x966345, last, p, 0.016 + 0.01 * t);
      last = p;
    }
  }
}
function weeds(m: Sculpture, n: number, seed = 5): void {
  for (let j = 0; j < n; j++) {
    const a = j * 2.4;
    const x = 0.42 * Math.sin(a),
      z = 0.35 * Math.cos(a);
    m.orb(vary(0x61743e, seed, j), x, 0.094, z, 0.071, 0.187, 0.042).rotation.set(-x, 0, z * 1.6);
  }
}
export function cropModel(seed: string, age: number): T.Group {
  const m = new Sculpture();
  if (age === 0) {
    for (let j = 0; j < 4; j++) {
      const x = ((j % 2) - 0.5) * 0.41,
        z = (Math.floor(j / 2) - 0.5) * 0.41;
      for (const s of [-1, 1])
        m.orb(s === 1 ? 0x99bc32 : 0x619134, x + s * 0.046, 0.095, z, 0.052, 0.104, 0.047).rotation.z = -s * 0.67;
    }
  } else if (seed === 'sunflower_seed' || seed === 'pumpkin_seed' || seed === 'wheat_seed') {
    const t = seed === 'sunflower_seed' ? 'sunflower_wild' : seed === 'pumpkin_seed' ? 'pumpkin_wild' : 'wheat_wild';
    const plant = makePlant(t, 1, 1, age, false)!;
    plant.scale.setScalar(age === 1 && seed === 'pumpkin_seed' ? 0.62 : 1);
    m.add(plant);
  } else if (seed === 'carrot_seed') {
    for (let j = 0; j < 6; j++) {
      const x = ((j % 3) - 1) * 0.252,
        z = (Math.floor(j / 3) - 0.5) * 0.405;
      m.orb(0xe96e22, x, 0.06, z, 0.108, 0.116, 0.103);
      for (let i = 0; i < 4; i++)
        m.orb(vary(0x69953a, i, j), x + (i - 1.5) * 0.035, 0.252, z, 0.052, 0.129, 0.061).rotation.z = 0.56 - i * 0.387;
    }
  } else {
    for (let j = 0; j < 7; j++) {
      const x = Math.cos(j * 2.4) * 0.314,
        z = Math.sin(j * 2.4) * 0.263;
      const n = age === 1 ? 3 : 6;
      for (let i = 0; i < n; i++) m.post(vary(0x89a146, i, j), x, 0.112 + i * 0.185, z, 0.049, 0.176);
      for (const s of [-1, 1]) m.orb(0x63874b, x + s * 0.062, n * 0.196, z, 0.032, 0.187, 0.069).rotation.z = s * 0.75;
    }
  }
  return m;
}

export function makeFeature(
  type: string,
  w: number,
  h: number,
  variant: number,
  winter: boolean,
  distant = false,
): T.Group | null {
  if (joins(type))
    return joined(
      type,
      variant,
      winter,
      distant && (type === 'fence' || type === 'plot_fence' || type === 'stone_wall'),
    );
  if (type.endsWith('_seed')) return cropModel(type, variant);
  const m = new Sculpture();
  const seed = type.length + variant * 19;
  const rand = (i: number) => hash2(i, seed, 953);
  switch (type) {
    case 'stick_pile':
    case 'driftwood': {
      m.constrained = distant;
      for (let i = 0; i < 6; i++) {
        const dx = rand(i + 5) * 0.45 - 0.225;
        const y = 0.054 + 0.029 * i;
        const t = type === 'stick_pile' ? 0.032 : 0.069;
        const hue = vary(type === 'stick_pile' ? oak : light, i, variant, 0.55);
        m.between(hue, [-0.346, y, dx], [0.387, y + 0.046, rand(i) * 0.476 - 0.239], t);
        if (!distant) m.between(hue, [0.112, y, dx * 0.5], [0.26, y + 0.057, 0.256], t * 0.5);
      }
      if (!distant) weeds(m, 4);
      break;
    }
    case 'web':
      web(m, 0.63);
      m.rotation.x = -0.323;
      break;
    case 'web_high':
    case 'web_wall': {
      const high = type === 'web_high';
      const y = high ? WEB_KNOT : 0.858;
      for (const side of [-1, 1]) {
        const foot: Point = [side * 0.404, -0.107, -0.051];
        const fork: Point = [side * 0.48, y - 0.149, 0.042];
        const tip: Point = [side * 0.518, y + 0.637, -0.062];
        m.between(dark, foot, fork, 0.057);
        m.between(oak, fork, tip, 0.048);
        m.between(oak, fork, [side * 0.59, y + 0.113, 0.174], 0.034);
        m.between(0xc0cabe, [side * 0.441, y + 0.466, 0.097], tip, 0.014);
        m.between(0xc0cabe, foot, [side * 0.443, y - 0.43, -0.067], 0.013);
        if (high) {
          for (let i = 0; i < 3; i++)
            m.post(i === 1 ? brass : dark, side * 0.463, y - 0.233 - i * 0.07, 0.023, 0.076, 0.062);
          m.between(0xb4bccc, foot, [0, y, -0.119], 0.014);
        }
      }
      web(m, y, high);
      break;
    }
    case 'shell_pink':
    case 'shell_spiral':
      conch(m, type === 'shell_pink');
      break;
    case 'starfish': {
      const s = star(0xe88747, 0.31);
      s.rotation.x = -Math.PI / 2;
      s.position.y = 0.066;
      m.add(s);
      for (let i = 0; i < 5; i++)
        for (let n = 1; n <= 3; n++)
          m.orb(0xfbc98d, Math.sin(i * 1.257) * n * 0.057, 0.105, Math.cos(i * 1.257) * n * 0.057, 0.018);
      break;
    }
    case 'sea_glass':
      for (let i = 0; i < 5; i++)
        m.box(
          [0x1d8078, 0x6acbba, 0x98bac6][i % 3]!,
          Math.cos(i * 2.4) * 0.126,
          0.047,
          Math.sin(i * 2.4) * 0.114,
          0.116,
          0.067,
          0.12,
          i % 2 === 0,
        ).rotation.y = i;
      break;
    case 'feather': {
      m.between(cream, [0, 0.063, -0.396], [0, 0.092, 0.344], 0.014);
      for (let i = 0; i < 15; i++)
        for (const s of [-1, 1]) {
          const z = i * 0.037 - 0.214;
          m.between(
            i % 3 === 0 ? 0xc1beb8 : 0xfff2e5,
            [0, 0.084, z],
            [s * 0.116 * Math.sin((i / 14) * Math.PI), 0.086, z - 0.147],
            0.024,
          );
        }
      m.rotation.y = -0.74;
      break;
    }
    case 'pine_cone':
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 6; i++) {
          const r = 0.107 - j * 0.016;
          m.orb(
            vary(0x8d5434, j, i, 0.41),
            r * Math.sin(i * 1.047 + j * 0.51),
            0.062 + j * 0.066,
            r * Math.cos(i * 1.047 + j * 0.51),
            0.054,
            0.084,
            0.047,
          );
        }
      break;
    case 'scorch':
      for (let i = 0; i < 14; i++)
        m.orb(
          vary(0x48302b, i, seed, 0.41),
          rand(i) * 0.56 - 0.28,
          0.023,
          rand(i + 54) * 0.56 - 0.28,
          0.154,
          0.032,
          0.136,
        );
      break;
    case 'dig_spot':
    case 'dug_spot': {
      // Raise the cross clear of uneven ground. Once dug, the rim and a
      // small green pennant stay behind, even on an old treasure trail.
      const dug = type === 'dug_spot';
      m.orb(dug ? 0x42251b : 0x793e25, 0, 0.028, 0, 0.494, dug ? 0.04 : 0.101, 0.44);
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2;
        m.orb(
          vary(0xad7141, i, seed, 0.56),
          Math.cos(a) * 0.435,
          0.045,
          Math.sin(a) * 0.394,
          0.115 + rand(i) * 0.05,
          (dug ? 0.103 : 0.049) + rand(i + 54) * 0.052,
          0.142,
        );
      }
      if (!dug) {
        for (const s of [-1, 1]) {
          m.soft(0xffde83, 0, 0.154, 0, 0.915, 0.052, 0.212, true).rotation.y = s * 0.76;
          m.soft(0xe72f23, 0, 0.186 + s * 0.002, 0, 0.835, 0.036, 0.137, true).rotation.y = s * 0.76;
        }
        break;
      }
      const flag = new Sculpture();
      flag.position.set(-0.29, 0, -0.23);
      flag.rotation.z = 0.118;
      m.add(flag);
      flag.post(oak, 0, 0.436, 0, 0.029, 0.872);
      flag.orb(brass, 0, 0.899, 0, 0.054, 0.054, 0.054, true);
      flag.soft(0x158e70, 0.221, 0.66, 0, 0.436, 0.325, 0.047, true);
      flag.soft(cream, 0.155, 0.621, 0, 0.139, 0.054, 0.062, true).rotation.z = -0.785;
      flag.soft(cream, 0.27, 0.665, 0, 0.23, 0.054, 0.062, true).rotation.z = 0.893;
      break;
    }
    case 'x_mark':
      for (const s of [-1, 1]) m.box(0xda3a3c, 0, 0.051, 0, w * 0.649, 0.032, 0.094).rotation.y = s * 0.786;
      break;
    case 'footprints':
      for (let i = 0; i < 4; i++)
        m.orb(dark, ((i % 2) - 0.5) * 0.164, 0.023, (i - 1.5) * 0.229, 0.066, 0.028, 0.119).rotation.y = 0.21;
      break;
    case 'chalk_hopscotch':
      for (let i = 0; i < 6; i++)
        for (const s of [-1, 1]) {
          const size = h / 6;
          const y = (i - 2.5) * size;
          const cx = i % 2 ? 0 : (s * size) / 2;
          m.box(cream, cx + (s * size) / 2, 0.036, y, 0.027, 0.019, size);
          m.box(cream, cx, 0.039, y + (s * size) / 2, size, 0.019, 0.027);
        }
      break;
    case 'puddle':
    case 'big_puddle': {
      const r = type === 'puddle' ? 0.442 : 0.46;
      const hue = winter ? 0x86c2cb : 0x556b70;
      m.orb(0x695541, 0, 0.015, 0, w * r, 0.05, h * r);
      m.orb(hue, 0, 0.036, 0, w * r * 0.89, 0.041, h * r * 0.88);
      for (let i = 0; i < 4; i++) {
        const t = i * 2.41;
        m.orb(
          i % 2 ? 0xaecccf : 0xb5d4d8,
          Math.sin(t) * w * 0.15,
          0.079,
          Math.cos(t) * h * 0.156,
          w * 0.069,
          0.009,
          0.021,
        );
      }
      break;
    }
    case 'fairy_ring':
      for (let i = 0; i < 10; i++) {
        const x = Math.sin(i * 0.6283) * w * 0.385,
          z = Math.cos(i * 0.6283) * h * 0.385;
        m.post(cream, x, 0.119, z, 0.04, 0.221);
        m.orb(0xc8392f, x, 0.233, z, 0.15, 0.099, 0.15);
        for (let j = 0; j < 3; j++)
          m.orb(cream, x + Math.sin(2.1 * j) * 0.088, 0.305, z + Math.cos(2.1 * j) * 0.088, 0.024);
      }
      break;
    case 'pickup': {
      const gleam = star(0xffc257, 0.33, 5, true);
      gleam.position.y = 0.49;
      m.add(gleam);
      m.ring(brass, 0, 0.49, 0, 0.381);
      break;
    }
    case 'bottle':
      m.orb(0x388180, 0, 0.157, 0, 0.151, 0.249, 0.15);
      m.post(0x71beac, 0, 0.393, 0, 0.076, 0.195);
      m.post(oak, 0, 0.512, 0, 0.068, 0.059);
      m.box(cream, 0, 0.191, 0.144, 0.151, 0.156, 0.022);
      m.orb(0xbf3d37, 0, 0.183, 0.164, 0.045, 0.046, 0.025);
      m.rotation.z = -0.39;
      break;
    default:
      return null;
  }
  return m;
}
