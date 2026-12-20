import { MeshBuilder, type V3, hash32 } from './kit.ts';
import type { SpiderParts } from './beasts.ts';
import { heightFor } from './roster.ts';

// The mount has the same leg pivots as the little spiders. Its rider is
// built into the saddle and dismounts when the game changes to the archer.
type Brick = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: number,
  roll?: number,
  pitch?: number,
) => void;
const sides = [-1, 1];
function jockey(box: Brick) {
  const bone = 0xd3cfcb,
    ash = 0xa19995,
    light = 0xebe6e1,
    ink = 0x2d2427,
    saddle = 0x7a3e22;
  box(0, 0.174, 0.046, 0.495, 0.109, 0.38, saddle);
  box(0, 0.196, -0.132, 0.418, 0.146, 0.105, 0x552c20);
  box(0, 0.241, 0.151, 0.267, 0.081, 0.113, 0xa05e33);
  // Spine, open ribs and shoulder bar
  box(0, 0.386, 0.042, 0.064, 0.386, 0.066, ash);
  box(0, 0.336, 0.125, 0.186, 0.082, 0.142, bone);
  for (let i = 0; i < 3; i++) {
    const y = 0.426 + i * 0.065;
    box(0, y, 0.188, 0.243, 0.039, 0.044, bone);
    box(0, y, 0.037, 0.235, 0.04, 0.04, ash);
    for (const s of sides) box(s * 0.104, y, 0.115, 0.038, 0.039, 0.16, bone);
  }
  box(0, 0.5, 0.206, 0.042, 0.157, 0.022, light);
  box(0, 0.568, 0.107, 0.33, 0.067, 0.152, bone);
  box(0, 0.62, 0.112, 0.122, 0.092, 0.105, ash);
  // A bent knee either side of the saddle, with the feet resting against it.
  for (const s of sides) {
    box(s * 0.185, 0.267, 0.159, 0.294, 0.09, 0.115, bone, -s * 0.36);
    box(s * 0.304, 0.118, 0.162, 0.093, 0.228, 0.107, bone, -s * 0.22);
    box(s * 0.338, 0.028, 0.19, 0.107, 0.082, 0.174, ash);
  }
  box(0, 0.788, 0.116, 0.348, 0.308, 0.322, bone);
  box(-0.029, 0.941, 0.096, 0.234, 0.019, 0.186, light);
  box(0.098, 0.946, 0.188, 0.101, 0.017, 0.09, ash);
  for (const s of sides) {
    box(s * 0.083, 0.782, 0.281, 0.086, 0.065, 0.018, ink);
    box(s * 0.174, 0.838, 0.018, 0.014, 0.058, 0.087, ash);
    box(s * 0.128, 0.907, 0.277, 0.086, 0.057, 0.017, light);
    box(s * 0.143, 0.702, -0.009, 0.072, 0.074, 0.093, ash);
  }
  box(0, 0.704, 0.282, 0.161, 0.034, 0.019, ink);
  box(0, 0.74, 0.282, 0.035, 0.048, 0.021, 0x6d6060);
  // One hand on the reins. The far hand holds a stepped wooden bow.
  box(-0.169, 0.456, 0.114, 0.086, 0.26, 0.085, bone, -0.26);
  box(-0.11, 0.335, 0.184, 0.185, 0.079, 0.09, ash, -0.25);
  box(-0.031, 0.319, 0.205, 0.092, 0.089, 0.083, light);
  box(0.269, 0.558, 0.118, 0.226, 0.077, 0.09, bone, 0.035);
  box(0.39, 0.562, 0.171, 0.094, 0.092, 0.168, ash);
  const wood = 0x9b5727;
  for (const s of sides) {
    box(0.442, 0.561 + s * 0.069, 0.237, 0.059, 0.117, 0.059, wood);
    box(0.409, 0.561 + s * 0.133, 0.237, 0.065, 0.092, 0.057, 0xca7737, s * 0.52);
    box(0.355, 0.561 + s * 0.196, 0.237, 0.06, 0.098, 0.06, wood, s * 0.66);
    box(0.302, 0.561 + s * 0.239, 0.237, 0.065, 0.045, 0.061, 0x57291b);
  }
  box(0.299, 0.561, 0.239, 0.013, 0.473, 0.015, 0xe2bf89);
  box(0.433, 0.561, 0.243, 0.115, 0.104, 0.111, light);
}
export function blockSpider(id: string): SpiderParts | null {
  if (id !== 'spider' && id !== 'spider_jockey') return null;
  const H = heightFor('spider', 'spider'),
    s = H / 0.7,
    rider = id === 'spider_jockey';
  const ink = 0x271d21,
    dark = 0x3e2e33,
    fur = 0x523d42,
    soft = 0x694f50;
  function mesh(label: string, paint: (box: Brick) => void) {
    const b = new MeshBuilder();
    const p = (x: number, y: number, z: number): V3 => [x * s, y * s, z * s];
    paint((x, y, z, w, h, d, c, roll = 0, pitch = 0) =>
      b.box(p(x, y, z), p(w, h, d), 0, c, { mot: 0, ao: 0, rot: [pitch, 0, roll] }),
    );
    return b.build('block.' + id + '.' + label);
  }
  const thorax = {
    matte: mesh('thorax', (put) => {
      put(0, 0, 0.04, 0.449, 0.329, 0.497, dark);
      put(-0.057, 0.16, 0.076, 0.167, 0.02, 0.187, fur);
      put(0.126, 0.165, 0.132, 0.105, 0.018, 0.075, soft);
      for (const sign of sides) {
        put(sign * 0.108, 0.011, 0.291, 0.119, 0.124, 0.021, ink);
        put(sign * 0.152, 0.111, 0.291, 0.059, 0.068, 0.02, ink);
        put(sign * 0.222, 0.068, 0.011, 0.024, 0.088, 0.19, fur);
        put(sign * 0.221, -0.07, 0.131, 0.02, 0.086, 0.076, fur);
      }
    }),
    glow: mesh('eyes', (put) => {
      for (const sign of sides) {
        put(sign * 0.108, 0.006, 0.31, 0.088, 0.092, 0.021, 0xff243c);
        put(sign * 0.125, 0.026, 0.322, 0.031, 0.029, 0.011, 0xff8076);
        put(sign * 0.152, 0.111, 0.312, 0.046, 0.044, 0.022, 0xff4354);
      }
    }),
  };
  const abdomen = {
    matte: mesh('abdomen', (put) => {
      put(0, 0, 0, 0.48, 0.384, 0.55, dark);
      put(-0.083, 0.191, -0.115, 0.191, 0.018, 0.121, fur);
      put(0.081, 0.192, -0.069, 0.109, 0.019, 0.174, soft);
      for (const sign of sides) {
        put(sign * 0.239, 0.093, 0.075, 0.018, 0.098, 0.14, fur);
        put(sign * 0.242, 0.007, -0.097, 0.02, 0.081, 0.134, soft);
        put(sign * 0.134, 0.019, -0.273, 0.076, 0.079, 0.019, fur);
      }
      if (rider) jockey(put);
    }),
  };
  const fangs = {
    matte: mesh('fangs', (put) => {
      for (const sign of sides) {
        put(sign * 0.075, -0.089, 0.061, 0.077, 0.113, 0.091, ink);
        put(sign * 0.075, -0.124, 0.067, 0.064, 0.079, 0.079, soft);
      }
    }),
  };
  const legs = [],
    legAt = [];
  for (let i = 0; i < 4; i++) {
    const reach = [0.449, 0.478, 0.56, 0.516][i]!;
    const yaw = [-1.17, -0.651, 0.161, 0.88][i]!;
    legs.push({
      matte: mesh('leg' + i, (put) => {
        put(0.119, 0.051, 0, 0.281, 0.129, 0.122, fur, 0.27);
        put(0.245, 0.078, 0, 0.127, 0.131, 0.132, soft);
        const tilt = Math.atan2(reach - 0.251, 0.323);
        put((reach + 0.251) / 2, -0.099, 0, 0.12, Math.hypot(reach - 0.251, 0.336), 0.13, dark, tilt);
        put((reach + 0.251) / 2, -0.083, 0, 0.128, 0.119, 0.138, fur, tilt);
        put(reach - 0.026, -0.258, 0, 0.118, 0.08, 0.128, ink, 0.23);
      }),
    });
    // +Y rotates +X toward -Z. Front claws need negative yaw to fan out.
    legAt.push({ x: 0.168 * s, z: (1.5 - i) * 0.12 * s, yaw, side: 1 });
  }
  return {
    thorax,
    abdomen,
    fangs,
    legs,
    legAt,
    bodyY: 0.332 * s,
    H,
    seed: (hash32(id) % 1000) / 1000,
    starHeight: (rider ? 1.506 : 0.715) * s,
  };
}
