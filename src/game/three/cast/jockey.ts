// The same travelling archer rides in the saddle and then fights on foot.
// His red cap, snowy plume and cloak are recognisable even from behind.
import type { MeshBuilder, V3 } from './kit.ts';
const scarlet = 0xd6353b,
  wine = 0x84233e,
  brass = 0xffbe56,
  bone = 0xffebc5,
  soot = 0x312237;
export function ridingCap(m: MeshBuilder, k = 1, y = 0, z = 0): void {
  const p = (a: number, b: number, c: number): V3 => [a * k, b * k + y, c * k + z];
  m.ell(p(0, 0.269, -0.027), pSize(0.191, 0.107, 0.195, k), scarlet, { seg: 14, rot: [-0.25, 0.21, 0.13] });
  m.ell(p(0, 0.236, 0), pSize(0.19, 0.044, 0.208, k), wine, { seg: 14 });
  m.ring(p(0, 0.237, 0), 0.184 * k, 0.011 * k, brass, { seg: 18, rot: [Math.PI / 2, 0, 0], scl: [1, 1.1, 1] });
  m.ell(p(-0.154, 0.268, 0.116), pSize(0.045, 0.045, 0.033, k), brass, { seg: 9 });
  m.ell(p(-0.163, 0.275, 0.129), pSize(0.029, 0.029, 0.025, k), 0x56dcc0, { seg: 8 });
  const start = p(-0.162, 0.27, 0.09);
  m.sweep(
    [start, p(-0.21, 0.421, -0.041), p(-0.202, 0.496, -0.178), p(-0.154, 0.478, -0.341)],
    [0.014 * k, 0.05 * k, 0.048 * k, 0.002 * k],
    bone,
  );
  m.tube(
    [start, p(-0.171, 0.418, -0.039), p(-0.169, 0.496, -0.168), p(-0.154, 0.478, -0.341)],
    [0.008 * k, 0.008 * k, 0.006 * k, 0.001 * k],
    brass,
    { seg: 4 },
  );
}
function pSize(a: number, b: number, c: number, k: number): V3 {
  return [a * k, b * k, c * k];
}
export function ridingCloak(m: MeshBuilder, k = 1, y = 0, z = 0): void {
  const p = (a: number, b: number, c: number): V3 => [a * k, b * k + y, c * k + z];
  m.ell(p(0, 0.293, -0.032), pSize(0.226, 0.085, 0.146, k), scarlet, { seg: 12 });
  m.ell(p(0, 0.305, 0.114), pSize(0.045, 0.046, 0.024, k), brass, { seg: 8 });
  m.ell(p(0, 0.315, 0.125), pSize(0.025, 0.025, 0.021, k), 0x42decc, { seg: 7 });
  for (let i = -3; i <= 3; i++) {
    const side = i / 3,
      len = 1 - side * side * 0.28;
    const tip = p(0.225 * side, 0.281 - 0.441 * len, -0.309 + 0.086 * side * side);
    m.sweep(
      [p(0.144 * side, 0.308, -0.059), p(0.194 * side, 0.198, -0.152), tip],
      [0.074 * k, 0.075 * k, 0.031 * k],
      i % 2 ? scarlet : wine,
    );
    m.ell(tip, pSize(0.052, 0.025, 0.04, k), brass, { seg: 6 });
  }
}
export function mountedRider(m: MeshBuilder, s: number): void {
  const p = (a: number, b: number, c: number): V3 => [a * s, b * s, c * s];
  // Quilted saddle. The seat sits low on the abdomen.
  m.ell(p(0, 0.145, 0.037), p(0.217, 0.078, 0.195), 0x682b37, { seg: 12 });
  m.ell(p(0, 0.19, 0.028), p(0.15, 0.064, 0.175), 0xba7641, { seg: 10 });
  m.ell(p(0, 0.299, 0.06), p(0.117, 0.145, 0.099), 0x2d405a, { seg: 11 });
  for (let i = 0; i < 3; i++) m.ell(p(0, 0.26 + i * 0.046, 0.148), p(0.014, 0.014, 0.014), brass, { seg: 6 });
  ridingCloak(m, 0.64 * s, 0.194 * s, 0.053 * s);
  m.ell(p(0, 0.518, 0.11), p(0.108, 0.103, 0.108), bone, { seg: 14, ao: 0.07 });
  m.ell(p(0, 0.452, 0.164), p(0.069, 0.05, 0.06), bone, { seg: 10 });
  m.ell(p(0, 0.475, 0.22), p(0.009, 0.012, 0.009), soot, { seg: 5 });
  ridingCap(m, 0.688 * s, 0.419 * s, 0.101 * s);
  for (const d of [-1, 1]) {
    m.ell(p(d * 0.046, 0.52, 0.201), p(0.033, 0.036, 0.021), soot, { seg: 9 });
    m.ell(p(d * 0.044, 0.52, 0.219), p(0.012, 0.013, 0.008), 0x91fddd, { seg: 7 });
    m.tube(
      [p(d * 0.06, 0.223, 0.071), p(d * 0.164, 0.18, 0.126), p(d * 0.207, 0.075, 0.1)],
      [0.057 * s, 0.045 * s, 0.033 * s],
      0x3d3b58,
      { seg: 6 },
    );
    m.ell(p(d * 0.21, 0.055, 0.126), p(0.046, 0.054, 0.081), 0x54352f, { seg: 8 });
    m.tube(
      [p(d * 0.118, 0.367, 0.064), p(d * 0.155, 0.307, 0.148), p(d * 0.127, 0.326, 0.24)],
      [0.035 * s, 0.024 * s, 0.022 * s],
      bone,
      { seg: 8 },
    );
    m.ell(p(d * 0.127, 0.326, 0.235), p(0.033, 0.03, 0.032), bone, { seg: 8 });
    m.sweep(
      [p(d * 0.127, 0.326, 0.244), p(d * 0.148, 0.223, 0.419), p(d * 0.15, 0.106, 0.485)],
      [0.008 * s, 0.008 * s, 0.009 * s],
      brass,
      5,
    );
    // Travelling bow and cord across the back.
    m.sweep(
      [p(0, 0.38, -0.115), p(d * 0.165, 0.38 + d * 0.133, -0.124), p(d * 0.27, 0.38 + d * 0.245, -0.206)],
      [0.019 * s, 0.018 * s, 0.009 * s],
      0xe9b264,
      6,
    );
  }
  m.limb(p(-0.27, 0.135, -0.206), p(0.27, 0.625, -0.206), 0.003 * s, 0.003 * s, 0xffdbab, { seg: 4 });
}
