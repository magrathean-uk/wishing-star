// Pieces which the small plants share.
import { hex, type Kit, lerp, leaf, norm, perp, type RGB, type Vec } from './kit.ts';

export const GREENS: [RGB, RGB, RGB][] = [
  [hex(0x2c4a22), hex(0x4e7a2a), hex(0x8aa83e)],
  [hex(0x1f3d28), hex(0x356a38), hex(0x6a9a4a)],
  [hex(0x35522a), hex(0x5a8636), hex(0xa0b84c)],
  [hex(0x264a30), hex(0x3f7440), hex(0x7aa854)],
  [hex(0x3a4a22), hex(0x667a2e), hex(0xa8a43e)],
];

// ---------------------------------------------------------------- stems, flowers
export const lerpV3 = (a: Vec, b: Vec, t: number): Vec => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

export function basal(k: Kit, c: Vec, n: number, len: number, wid: number, col: [RGB, RGB]): void {
  const rng = k.rng;
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28;
    const u = norm([Math.cos(a), 0.45 + rng() * 0.35, Math.sin(a)]);
    leaf(
      k.solid,
      c,
      u,
      perp(u),
      len * (0.8 + rng() * 0.4),
      wid,
      col[0],
      col[1],
      { hint: [0, 1, 0.1], droop: 0.04, fold: 0.15 },
      0.8,
      k.winter ? 0.5 : 0,
    );
  }
}
