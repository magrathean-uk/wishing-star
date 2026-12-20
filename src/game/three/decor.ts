import type * as T from 'three';
import { star } from './decoration.ts';
import { plankTable, teacup } from './furniture.ts';
import { makePlant } from './flora.ts';
import { Sculpture, vary } from './sculpt.ts';

const dark = 0x2d2730,
  brass = 0xce8530,
  cream = 0xffe2a8,
  light = 0xffcd61,
  oak = 0x663925,
  ruby = 0xa22e33;
const snow = 0xeaf3f9;
const gems = [0xd2292f, 0x379f83, 0xffb62d, 0x8c6ec9, 0x459fd4, 0xff8192];
const sides = [-1, 1];

function topper(m: Sculpture, x: number, y: number, z: number, size: number, lit = true) {
  const badge = star(lit ? light : 0xefad39, size, 5, lit);
  badge.position.set(x, y, z);
  m.add(badge);
  m.orb(lit ? 0xffffb8 : 0xffdd8b, x, y, z + 0.012, size * 0.26, size * 0.258, 0.034, lit);
}
function pumpkin(m: Sculpture, carved: boolean) {
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    m.orb(
      vary(carved ? 0xd95d1a : 0xcf721f, i, 3, 0.28),
      Math.sin(a) * 0.229,
      0.346,
      Math.cos(a) * 0.229,
      0.203,
      0.338,
      0.208,
    );
  }
  m.between(0x555332, [0, 0.619, 0], [-0.048, 0.793, 0.017], 0.059);
  m.orb(0x6e8c35, 0.06, 0.73, 0, 0.139, 0.043, 0.086).rotation.z = 0.257;
  if (!carved) return;
  for (const s of sides) {
    m.point(0xffcb33, s * 0.147, 0.427, 0.403, 0.086, 0.16).rotation.z = s * 0.286;
    m.orb(light, s * 0.147, 0.411, 0.433, 0.056, 0.071, 0.022, true);
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.061,
      y = 0.226 + x * x * 2.2;
    m.box(light, x, y, 0.417 - x * x * 1.31, 0.064, i % 2 ? 0.074 : 0.046, 0.04, true).rotation.z = x * 2;
  }
}
function snowFriend(m: Sculpture, golem: boolean) {
  m.orb(snow, 0, 0.35, 0, 0.481, 0.42, 0.483);
  m.orb(snow, 0, 0.857, 0, 0.358, 0.385, 0.352);
  m.post(golem ? 0x236870 : ruby, 0, 1.057, 0, 0.334, 0.114);
  m.soft(golem ? 0x236870 : ruby, 0.146, 0.928, 0.294, 0.128, 0.341, 0.064).rotation.z = 0.174;
  for (let i = 0; i < 3; i++) m.orb(dark, 0, 0.95 - i * 0.154, i === 1 ? 0.332 : 0.319, 0.035);
  for (const s of sides) {
    m.between(oak, [s * 0.242, 0.867, 0], [s * 0.581, 1.062, 0.087], 0.033);
    m.between(oak, [s * 0.451, 0.987, 0.046], [s * 0.449, 1.131, 0.053], 0.017);
  }
  if (golem) {
    const head = new Sculpture();
    pumpkin(head, true);
    head.scale.setScalar(0.814);
    head.position.y = 1.099;
    m.add(head);
  } else {
    m.orb(snow, 0, 1.326, 0, 0.316, 0.311, 0.318);
    for (const s of sides) m.orb(dark, s * 0.116, 1.362, 0.287, 0.032);
    m.point(0xe37c22, 0, 1.315, 0.384, 0.062, 0.248).rotation.x = 1.691;
    for (let i = -2; i <= 2; i++) m.orb(dark, i * 0.047, 1.222 + i * i * 0.011, 0.286, 0.014);
    m.post(dark, 0, 1.539, 0, 0.353, 0.061);
    m.post(dark, 0, 1.694, 0, 0.224, 0.261);
    m.post(ruby, 0, 1.603, 0, 0.237, 0.072);
    m.orb(snow, 0.031, 1.827, 0, 0.237, 0.078, 0.22);
  }
}
function arch(m: Sculpture) {
  for (const d of sides) {
    const x = 1.227 * d;
    m.soft(0x68584d, x, 0.136, 0, 0.459, 0.291, 0.468);
    m.post(0xe6deb7, x, 1.216, 0, 0.133, 2.074);
    for (let i = 0; i < 7; i++) m.post(ruby, x, 0.387 + i * 0.274, 0, 0.14, 0.132).rotation.z = d * 0.374;
    m.post(brass, x, 2.076, 0, 0.214, 0.191, true);
    m.orb(light, x, 2.56, 0, 0.136, 0.133, 0.136, true);
  }
  m.box(oak, 0, 2.247, 0, 2.639, 0.202, 0.169);
  for (let i = -10; i <= 10; i++) {
    const x = i * 0.129,
      y = 2.331 - x * x * 0.042;
    m.orb(i % 2 ? 0x26513a : 0x39684a, x, y, 0, 0.197, 0.195, 0.216);
    m.orb(i % 2 ? 0xfcb448 : ruby, x, y - 0.087 * Math.cos(i * 0.76), 0.19, 0.056, 0.063, 0.055, i % 4 === 0);
    m.orb(snow, x, y + 0.129, -0.058, 0.191, 0.092, 0.184);
  }
  for (const s of sides) {
    m.orb(ruby, s * 0.21, 2.486, 0.229, 0.24, 0.154, 0.117).rotation.z = s * 0.275;
    m.box(ruby, s * 0.186, 2.22, 0.228, 0.129, 0.54, 0.064).rotation.z = s * 0.589;
  }
  topper(m, 0, 2.498, 0.382, 0.213);
}
function tree(m: Sculpture) {
  const pine = makePlant('pine', 1, 1, 3, false)!;
  pine.scale.set(0.45, 0.459, 0.45);
  m.add(pine);
  m.post(oak, 0, 0.169, 0, 0.309, 0.344);
  for (const y of [0.05, 0.298]) m.post(brass, 0, y, 0, 0.321, 0.038);
  for (let i = 0; i < 36; i++) {
    const a = i * 0.649,
      r = 0.583 - i * 0.0125;
    m.orb(
      gems[i % gems.length]!,
      Math.sin(a) * r,
      0.591 + i * 0.037,
      Math.cos(a) * r,
      0.052,
      0.058,
      0.052,
      i % 3 === 0,
    );
  }
  topper(m, 0, 2.033, 0, 0.199);
}
function bunting(m: Sculpture, bats: boolean) {
  for (const s of sides) {
    m.post(oak, s * 0.438, 0.811, 0, 0.036, 1.634);
    m.post(brass, s * 0.438, 0.082, 0, 0.088, 0.136, true);
    m.orb(brass, s * 0.438, 1.642, 0, 0.061);
  }
  const knot = (i: number): [number, number, number] => [i * 0.1095, 1.389 + i * i * 0.014, 0];
  for (let i = -4; i < 4; i++) m.between(dark, knot(i), knot(i + 1), 0.016);
  if (!bats)
    for (let i = -3; i <= 3; i++) {
      const [x, y] = knot(i);
      m.post(0x4c3a38, x, y - 0.041, 0, 0.019, 0.092);
      m.orb(gems[(i + 3) % 6]!, x, y - 0.108, 0, 0.046, 0.065, 0.046, true);
    }
  else
    for (const i of [-2, 0, 2]) {
      const [x, y] = knot(i);
      m.orb(dark, x, y - 0.104, 0, 0.043, 0.063, 0.04);
      for (const s of sides) {
        m.box(0x3e2b54, x + s * 0.071, y - 0.096, 0, 0.095, 0.069, 0.021).rotation.z = s * 0.49;
        m.point(dark, x + s * 0.024, y - 0.043, 0, 0.016, 0.048);
        m.orb(light, x + s * 0.016, y - 0.089, 0.034, 0.009, 0.009, 0.01, true);
      }
    }
}
function lamps(m: Sculpture, id: string) {
  m.post(0x573a30, 0, 0.064, 0, 0.265, 0.122, true);
  m.post(brass, 0, 0.129, 0, 0.201, 0.053);
  m.post(oak, 0, 0.52, 0, 0.054, 0.832);
  m.post(brass, 0, 0.731, 0, 0.074, 0.183);
  if (id === 'star_lamp') {
    m.post(0x346377, 0, 0.854, 0, 0.163, 0.15, true);
    topper(m, 0, 1.259, 0, 0.448);
    for (const x of [-0.32, 0.32]) topper(m, x, 0.982, 0, 0.09);
  } else if (id === 'spooky_lantern') {
    m.post(dark, 0, 0.395, 0, 0.296, 0.149);
    m.post(0xf5833c, 0, 0.648, 0, 0.216, 0.406);
    for (let i = 0; i < 6; i++) {
      const x = Math.sin(i * 1.047),
        z = Math.cos(i * 1.047);
      m.post(dark, x * 0.243, 0.636, z * 0.243, 0.024, 0.463);
      m.orb(0xff913d, x * 0.204, 0.643, z * 0.204, 0.089, 0.163, 0.089, true);
    }
    m.post(0x3d3056, 0, 0.859, 0, 0.353, 0.079);
    m.point(0x30243f, 0, 1.127, 0, 0.295, 0.589).rotation.z = 0.145;
    m.post(ruby, 0, 0.958, 0, 0.263, 0.107, true);
    m.box(brass, 0, 0.957, 0.262, 0.118, 0.104, 0.014);
  } else {
    m.orb(0xd69a50, 0, 0.422, 0, 0.116, 0.293, 0.113);
    m.orb(light, 0, 1.054, 0, 0.176, 0.188, 0.176, true);
    m.curve(cream, 0, 0.844, 0, [0.338, 0, 0.344, 0.024, 0.205, 0.423, 0.198, 0.432], 16, true);
    m.post(brass, 0, 1.269, 0, 0.208, 0.024);
    m.post(brass, 0, 0.859, 0, 0.349, 0.027);
    m.orb(brass, 0, 1.31, 0, 0.052);
  }
}
function jukebox(m: Sculpture) {
  m.arch(oak, 0, 0.023, 0, 0.879, 1.287, 0.653);
  m.arch(0x9d3737, 0, 0.055, 0.339, 0.822, 1.198, 0.083);
  m.arch(brass, 0, 0.091, 0.396, 0.691, 1.133, 0.044);
  m.arch(0x23545e, 0, 0.118, 0.424, 0.599, 1.044, 0.024);
  for (const s of sides) {
    m.post(0xffb253, s * 0.373, 0.493, 0.39, 0.03, 0.839);
    for (const y of [0.171, 0.712, 0.869]) m.post(brass, s * 0.373, y, 0.39, 0.049, 0.056);
  }
  for (let i = -3; i <= 3; i++) m.box(0xd4b378, 0, 0.415, 0.443, 0.029, 0.564, 0.031).rotation.z = i * 0.416;
  for (const [r, z, c] of [
    [0.212, 0.454, dark],
    [0.139, 0.473, 0x333035],
    [0.065, 0.491, ruby],
    [0.015, 0.501, light],
  ] as const)
    m.post(c, 0, 0.911, z, r, 0.022).rotation.x = Math.PI / 2;
  m.box(oak, 0, 0.673, 0.459, 0.579, 0.104, 0.071);
  for (let i = -4; i <= 4; i++) m.box(i % 3 ? cream : ruby, i * 0.057, 0.683, 0.499, 0.046, 0.057, 0.022);
}
function cupcakes(m: Sculpture) {
  plankTable(m, 0.892, 0.836, 0.676);
  m.post(cream, -0.058, 0.742, -0.029, 0.262, 0.046);
  m.post(brass, -0.058, 0.874, -0.029, 0.021, 0.259);
  m.post(cream, -0.058, 0.956, -0.029, 0.177, 0.037);
  teacup(m, 0.302, 0.718, 0.251, 0x8fc8c2);
  for (let i = 0; i < 8; i++) {
    const high = i >= 5;
    const y = high ? 1.007 : 0.801;
    const a = high ? (i - 5) * 2.094 : i * 1.257;
    const r = high ? 0.096 : 0.169;
    const x = -0.058 + r * Math.sin(a),
      z = -0.029 + r * Math.cos(a);
    m.post(0x733b26, x, y, z, 0.062, 0.092, true);
    m.orb(i % 2 ? cream : 0xea908e, x, y + 0.047, z, 0.07, 0.049, 0.067);
    m.orb(ruby, x, y + 0.095, z, 0.027);
  }
}
export function makeDecor(id: string): T.Group | null {
  const m = new Sculpture();
  switch (id) {
    case 'snowman':
    case 'snowman_item':
    case 'snow_golem':
      snowFriend(m, id === 'snow_golem');
      break;
    case 'jack_lantern':
      pumpkin(m, true);
      break;
    case 'xmas_arch':
      arch(m);
      break;
    case 'xmas_tree':
      tree(m);
      break;
    case 'fairy_string':
    case 'bat_bunting':
      bunting(m, id === 'bat_bunting');
      break;
    case 'lamp':
    case 'star_lamp':
    case 'spooky_lantern':
      lamps(m, id);
      break;
    case 'jukebox':
      jukebox(m);
      break;
    case 'cupcake_table':
      cupcakes(m);
      break;
    case 'trophy_star':
      m.post(oak, 0, 0.057, 0, 0.258, 0.117);
      m.post(brass, 0, 0.132, 0, 0.224, 0.044);
      m.post(0xe5a53e, 0, 0.259, 0, 0.101, 0.237, true);
      topper(m, 0, 0.559, 0, 0.294, false);
      m.box(cream, 0, 0.071, 0.255, 0.188, 0.077, 0.025);
      break;
    case 'cat_bed':
      m.orb(0x843d43, 0, 0.07, 0, 0.452, 0.097, 0.376);
      m.orb(0xebbb87, 0, 0.165, 0, 0.326, 0.082, 0.248);
      for (let i = 0; i < 17; i++) {
        const a = (i * Math.PI) / 8.5;
        m.orb(
          i % 2 ? 0xb0555a : 0xa5484e,
          0.356 * Math.sin(a),
          0.183,
          0.285 * Math.cos(a),
          0.139,
          Math.cos(a) > 0.56 ? 0.078 : 0.144,
          0.104,
        );
      }
      m.orb(0xebab51, -0.116, 0.263, 0, 0.07);
      break;
    case 'rainbow_rug':
      m.box(0x773642, 0, 0.016, 0, 1.922, 0.023, 1.848);
      for (let i = 0; i < 7; i++) {
        const c = [0xb13b41, 0xe18433, 0xedc442, 0x599458, 0x46a9a8, 0x4c6589, 0x8d6197][i]!;
        const z = (i - 3) * 0.252;
        m.box(c, 0, 0.036, z, 1.863, 0.023, 0.247);
        for (const d of sides)
          for (let j = 0; j < 4; j++) m.box(cream, 0.952 * d, 0.019, z - 0.09 + j * 0.059, 0.116, 0.019, 0.032);
      }
      for (const d of sides) m.box(cream, d * 0.841, 0.051, 0, 0.031, 0.009, 1.767);
      break;
    default:
      return null;
  }
  return m;
}
