// The anxious monarch wears the same star as the tapestry on his throne.
// The cloak, collar and clasp squash with his body, the crown rocks separately.
import { type MeshBuilder, type V3, TAU } from './kit.ts';
const gold = 0xffbe47,
  honey = 0xe58324,
  sun = 0xffe59c,
  cream = 0xffebcf;
export function regalia(b: MeshBuilder, tp: MeshBuilder, H: number): void {
  const p = (x: number, y: number, z: number): V3 => [x * H, y * H, z * H];
  const ring = (a: number, y: number, r: number): V3 => p(Math.sin(a) * r, y, Math.cos(a) * r);
  // Ruby velvet cap, double circlet with an eight-pointed openwork crown.
  tp.ell(p(0, 0.074, 0), p(0.207, 0.108, 0.207), 0x9d1d45, { seg: 16 });
  tp.cyl([0, 0, 0], H * 0.24, H * 0.218, H * 0.105, honey, { seg: 24 });
  for (const dy of [-0.037, 0.039])
    tp.ring(p(0, dy, 0), (0.231 + dy * 0.25) * H, 0.014 * H, gold, { seg: 24, rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    const tip = ring(a, i % 2 ? 0.15 : 0.21, 0.254);
    tp.limb(ring(a, 0.048, 0.212), tip, 0.079 * H, 0.015 * H, gold, { seg: 5 });
    tp.ell(tip, p(0.026, 0.026, 0.026), sun, { seg: 8 });
    tp.ell(ring(a, 0.004, 0.236), p(0.032, 0.035, 0.032), i % 2 ? 0xe9463d : 0x61f4da, { seg: 7 });
    const l = ring(a + TAU / 16, 0.071, 0.228);
    tp.ell(l, p(0.017, 0.017, 0.017), sun, { seg: 7 });
    tp.sweep([tip, l, ring(a + TAU / 8, i % 2 ? 0.21 : 0.15, 0.254)], [0.019 * H, 0.011 * H, 0.019 * H], gold, 6);
  }
  tp.star(p(0, 0.211, 0), 0.092 * H, 0.043 * H, sun, { rot: [-0.4, 0.08, 0] });
  // Pleats and scalloped ermine edging. Leave his mouth and eyes uncovered.
  for (let i = -12; i <= 12; i++) {
    const a = Math.PI + i * 0.196,
      off = i % 2 ? 0.017 : 0;
    const lower = ring(a, 0.114 + 0.036 * Math.cos(a), 0.36 + off);
    b.sweep(
      [ring(a, 0.45, 0.25), ring(a, 0.342, 0.291 + off), ring(a, 0.23, 0.333 + off), lower],
      [0.056 * H, 0.058 * H, 0.051 * H, 0.049 * H],
      i % 2 ? 0xa32940 : 0x7b1b3f,
    );
    b.ell(lower, p(0.055, 0.024, 0.051), gold, { seg: 7 });
    const collar = ring(a, 0.443 + 0.05 * -Math.cos(a), 0.294);
    b.ell(collar, p(0.064, 0.066, 0.063), i % 2 ? cream : 0xf4cdac, { seg: 9 });
    if (i % 2) b.ell(ring(a, 0.445 + 0.05 * -Math.cos(a), 0.346), p(0.011, 0.016, 0.011), 0x452a39, { seg: 6 });
  }
  for (const d of [-1, 1]) {
    b.sweep(
      [p(0.226 * d, 0.425, 0.2), p(0.17 * d, 0.377, 0.27), p(0, 0.351, 0.307)],
      [0.018 * H, 0.014 * H, 0.012 * H],
      gold,
      6,
    );
    b.ell(p(0.225 * d, 0.423, 0.222), p(0.039, 0.045, 0.039), honey, { seg: 9 });
    // Heavy, worried brows, lifting towards his nose.
    b.sweep(
      [p(0.156 * d, 0.696, 0.21), p(0.091 * d, 0.729, 0.234), p(0.055 * d, 0.74, 0.238)],
      [0.008 * H, 0.024 * H, 0.018 * H],
      0x493125,
      6,
    );
  }
  b.ell(p(0, 0.351, 0.307), p(0.065, 0.065, 0.024), honey, { seg: 12 });
  b.star(p(0, 0.355, 0.331), 0.069 * H, 0.021 * H, sun);
  b.ell(p(0, 0.352, 0.346), p(0.02, 0.02, 0.014), 0x65dcc5, { seg: 8 });
}
