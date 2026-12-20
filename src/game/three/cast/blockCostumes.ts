import type { MeshBuilder, V3 } from './kit.ts';
import type { BipedParts } from './biped.ts';

// Drawing coordinates relative to one joint, in fractions of standing height.
function painter(b: MeshBuilder, H: number) {
  const at = (x: number, y: number, z: number): V3 => [x * H, y * H, z * H];
  return (x: number, y: number, z: number, w: number, h: number, d: number, colour: number) =>
    b.box(at(x, y, z), at(w, h, d), 0, colour, { mot: 0, ao: 0 });
}
const iron = 0xd6ccc3,
  bright = 0xece4d8,
  tarnish = 0xb39e92,
  leaf = 0x719b36,
  vine = 0x486827;
const curl = [-0.25, -0.04, 0.21, 0.21, 0.07, -0.15, -0.15] as const;
export function ironVine(b: MeshBuilder, w: number, length: number) {
  for (const [i, a] of curl.entries()) {
    const y = (-length * (i + 0.5)) / curl.length;
    const x = a * w;
    b.box([x, y, w * 0.517], [w * 0.204, length * 0.19, w * 0.063], 0, i % 2 ? leaf : vine, { mot: 0, ao: 0 });
    if (i % 3 === 0)
      b.box([x + w * 0.14, y, w * 0.526], [w * 0.248, length * 0.096, w * 0.069], 0, 0xb4ba43, { mot: 0, ao: 0 });
  }
}
export function ironArm(b: MeshBuilder, p: BipedParts, upper: boolean, flower: boolean) {
  const H = p.dims.height,
    put = painter(b, H);
  const length = (upper ? p.dims.arm1 : p.dims.arm2) / H,
    width = 0.139;
  put(0, -length * 0.5, 0, width, length + 0.011, width, iron);
  put(0, -0.023, 0, width + 0.004, 0.034, width + 0.006, upper ? bright : tarnish);
  for (const sign of [-1, 1]) {
    put(sign * 0.069, -0.091, 0, 0.006, 0.039, 0.06, bright);
    put(sign * 0.044, -0.138, 0.07, 0.036, 0.022, 0.009, tarnish);
  }
  if (!flower || upper) ironVine(b, width * H, length * H);
  if (upper) return;
  for (const i of [-1, 0, 1]) put(i * 0.042, -length, 0.023, 0.038, 0.048, 0.093, tarnish);
  if (!flower) return;
  // The stem is fixed inside the fist. Counter-rotate the bloom so it
  // stands upright when the elbow bends to offer it to the player.
  const bend = 1.06,
    c = Math.cos(bend),
    s = Math.sin(bend);
  const petal = (x: number, y: number, z: number, w: number, h: number, d: number, colour: number) =>
    b.box([x * H, (0.02 - length + y * c - z * s) * H, (y * s + z * c) * H], [w * H, h * H, d * H], 0, colour, {
      rot: [bend, 0, 0],
      ao: 0,
      mot: 0,
    });
  petal(0, 0.085, 0, 0.018, 0.232, 0.019, vine);
  for (const sign of [-1, 1]) {
    petal(sign * 0.021, 0.118 + sign * 0.021, 0, 0.037, 0.019, 0.021, leaf);
    petal(sign * 0.038, 0.127 + sign * 0.021, 0, 0.022, 0.021, 0.021, leaf);
  }
  petal(0, 0.209, 0, 0.085, 0.071, 0.047, 0xb31521);
  petal(0.009, 0.209, 0.021, 0.11, 0.037, 0.046, 0xde2326);
  petal(-0.011, 0.237, 0.009, 0.044, 0.038, 0.042, 0xe92d26);
  petal(0.022, 0.226, 0.027, 0.025, 0.023, 0.042, 0xff6446);
}
export function grassBlock(b: MeshBuilder, H: number) {
  const put = painter(b, H);
  put(0, -0.074, 0.116, 0.122, 0.108, 0.112, 0x905d3d);
  put(0, -0.018, 0.116, 0.128, 0.028, 0.119, 0x5ba937);
  for (const sign of [-1, 1]) {
    put(sign * 0.027, -0.071, 0.174, 0.024, 0.012, 0.009, 0x6e4933);
    put(sign * 0.019, -0.102, 0.175, 0.017, 0.014, 0.009, 0xb5784c);
    put(sign * 0.023, -0.038, 0.173, 0.02, 0.026, 0.009, 0x597e25);
    put(sign * 0.039, -0.029, 0.175, 0.021, 0.021, 0.009, 0x93be40);
    put(sign * 0.047, -0.004, 0.101, 0.021, 0.007, 0.04, 0x93be40);
    put(sign * 0.061, -0.033, 0.13, 0.009, 0.035, 0.019, 0x597e25);
  }
}
export function sparks(b: MeshBuilder, H: number) {
  const put = painter(b, H);
  for (const [x, y, z, a] of [
    [-0.143, 0.216, 0, 0.014],
    [0.152, 0.008, 0.093, 0.011],
    [-0.132, -0.182, 0.043, 0.01],
    [0.138, 0.35, -0.031, 0.012],
  ] as const) {
    put(x, y, z, 3 * a, a, a, 0x8b2fbb);
    put(x, y, z, a, a * 3, a, 0x9328bb);
    put(x, y, z, a * 1.18, a * 1.18, 1.3 * a, 0xe678ff);
  }
}
