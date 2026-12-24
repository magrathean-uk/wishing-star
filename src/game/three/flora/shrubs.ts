// Bush and hedge.
import {
  add,
  bake,
  bead,
  blob,
  clamp,
  fbm,
  flat,
  hex,
  type Kit,
  leaf,
  mix,
  norm,
  perp,
  scl,
  smooth,
  snowed,
  tube,
  type Vec,
} from './kit.ts';
import { GREENS } from './shared.ts';

// ---------------------------------------------------------------- bush
export function makeBush(k: Kit, v: number): void {
  const rng = k.rng;
  const g = GREENS[v % 5];
  // Distinct habits: rounded, upright, low spreading, flowering mound, open berry bush.
  const habits = [
    { n: 6, spread: 0.86, height: 1, leafLen: 0.22, leafWid: 0.17 },
    { n: 5, spread: 0.65, height: 1.32, leafLen: 0.26, leafWid: 0.09 },
    { n: 7, spread: 1.12, height: 0.72, leafLen: 0.18, leafWid: 0.12 },
    { n: 6, spread: 0.9, height: 0.88, leafLen: 0.2, leafWid: 0.16 },
    { n: 5, spread: 1.02, height: 1.1, leafLen: 0.25, leafWid: 0.11 },
  ];
  const habit = habits[v % 5];
  const n = habit.n;
  const R = 0.34;
  const berries = v === 2 || v === 4 || k.winter;
  const spots: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rng() * 0.6;
    const rr = i === 0 ? 0 : 0.2 + rng() * 0.2;
    spots.push([
      Math.cos(a) * rr * habit.spread,
      (0.28 + rng() * 0.2 + (i === 0 ? 0.12 : 0)) * habit.height,
      Math.sin(a) * rr * habit.spread,
    ]);
  }
  const cr = { x: 0, y: 0.4, R: 0.55 };
  for (const c of spots) {
    const r = R * (0.85 + rng() * 0.3);
    blob(
      k.solid,
      c[0],
      c[1],
      c[2],
      r * 0.876 * habit.spread,
      r * 0.712 * habit.height,
      r * 0.876 * habit.spread,
      (x, y, z, nx, ny, nz) => {
        const d = Math.hypot(x - cr.x, (y - cr.y) * 1.2, z) / cr.R;
        const ao = 0.55 + 0.45 * smooth(0.1, 1, d);
        let base = mix(g[0], g[1], 0.4 + 0.3 * fbm(x * 4, y * 4, z * 4));
        if (k.winter) base = snowed(base, x, y, z, ny, 0.42);
        return bake(base, nx, ny, nz, ao * (0.7 + 0.3 * smooth(0, 0.5, y)));
      },
      { canopy: true, detail: 1, bump: 0.41, seed: rng() * 20 },
    );
    for (let j = 0; j < 27; j++) {
      const y = 1 - (j + rng()) / 16.25;
      const a = j * 2.39996 + 0.61 * rng();
      const l = Math.sqrt(1 - y * y);
      const d: Vec = [Math.sin(a) * l, y, Math.cos(a) * l];
      const q: Vec = [
        c[0] + d[0] * r * habit.spread,
        c[1] + d[1] * r * 0.88 * habit.height,
        c[2] + d[2] * r * habit.spread,
      ];
      const t0 = norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
      const u = norm(add(add(scl(t0, 0.8), scl(d, 0.6)), [0, 0.1, 0]));
      const tone = rng();
      const acc = rng() < 0.12;
      leaf(
        k.solid,
        q,
        u,
        perp(u),
        habit.leafLen,
        habit.leafWid,
        mix(g[0], g[1], tone),
        acc ? hex(0xc79a2c) : mix(g[1], g[2], tone),
        { hint: norm([d[0], d[1] + 0.4, d[2]]), droop: 0.02, fold: 0.1 },
        0.7 + 0.3 * clamp(d[1] + 0.5),
        k.winter ? 0.3 : 0,
      );
    }
  }
  if (berries) {
    const col = k.winter ? hex(0xb0222c) : v === 2 ? hex(0x8a2c48) : hex(0xb0222c);
    for (let i = 0; i < (k.winter ? 11 : 8); i++) {
      const c = spots[Math.floor(rng() * spots.length)];
      const d = norm([rng() - 0.5, rng() * 0.6, rng() - 0.5]);
      bead(
        k.gloss,
        [c[0] + d[0] * 0.3 * habit.spread, c[1] + d[1] * 0.25 * habit.height, c[2] + d[2] * 0.3 * habit.spread],
        0.036,
        col,
        1,
        0.6,
      );
    }
  }
  if (v === 3 && !k.winter) {
    for (let i = 0; i < 6; i++) {
      const c = spots[Math.floor(rng() * spots.length)];
      const d = norm([rng() - 0.5, 0.6, rng() - 0.5]);
      const q: Vec = [
        c[0] + d[0] * 0.3 * habit.spread,
        c[1] + d[1] * 0.26 * habit.height,
        c[2] + d[2] * 0.3 * habit.spread,
      ];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * 6.28;
        const u = norm([Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9]);
        leaf(k.solid, q, u, perp(u), 0.07, 0.05, hex(0xe8c8d0), hex(0xf6e6e6), { hint: [0, 1, 0] });
      }
    }
  }
  // twiggy stems at the foot
  for (let i = 0; i < 3; i++) {
    const a = rng() * 6.28;
    tube(
      k.solid,
      [
        [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1],
        [Math.cos(a) * 0.14, 0.18, Math.sin(a) * 0.14],
      ],
      [0.02, 0.014],
      flat(hex(0x4a382a)),
      { sides: 4 },
    );
  }
  k.env = 0.9;
}

// ---------------------------------------------------------------- hedge (tiles along X)
export function makeHedge(k: Kit, v: number, w: number, d: number): void {
  const rng = k.rng;
  const g = GREENS[v % 5];
  const W = Math.max(1, w);
  const D = Math.min(0.78, Math.max(0.6, d * 0.7));
  const nb = Math.max(2, Math.round(W * 2));
  const H = [0.78, 0.9, 0.7][v % 3];
  const lowerStem = flat(hex(0x4a382a));
  for (let i = 0; i < nb * 2; i++) {
    const x = -W / 2 + ((i + 0.5) / (nb * 2)) * W;
    tube(
      k.solid,
      [
        [x, 0, (rng() - 0.5) * 0.2],
        [x + (rng() - 0.5) * 0.05, 0.3, (rng() - 0.5) * 0.2],
      ],
      [0.022, 0.016],
      lowerStem,
      { sides: 4 },
    );
  }
  for (let i = 0; i < nb; i++) {
    const cx = -W / 2 + ((i + 0.5) / nb) * W;
    const rx = (W / nb) * 0.62;
    for (let row = 0; row < 2; row++) {
      const cy = ((0.34 + row * 0.22) * H) / 0.78 + (v === 2 ? Math.sin(i * 2.4) * 0.045 : 0);
      const cz = (row === 0 ? -1 : 1) * 0.04;
      blob(
        k.solid,
        cx,
        cy + 0.12,
        cz,
        rx,
        (0.3 * H) / 0.78,
        D * 0.55,
        (x, y, z, nx, ny, nz) => {
          const dd = Math.hypot((x - cx) / rx, (z - cz) / (D * 0.55)) / 1.1;
          let base = mix(g[0], g[1], 0.35 + 0.3 * fbm(x * 5, y * 5, z * 5));
          if (k.winter) base = snowed(base, x, y, z, ny, 0.5);
          return bake(base, nx, ny, nz, (0.6 + 0.4 * smooth(0.1, 1, dd)) * (0.65 + 0.35 * smooth(0.1, 0.8, y)));
        },
        { canopy: true, detail: 1, bump: 0.18, seed: i * 3 + row, sag: 0.1 },
      );
    }
    // leaf cards over the whole trimmed face
    for (let j = 0; j < 14; j++) {
      const a = rng() * 6.28;
      const top = rng() < 0.45;
      const q: Vec = top
        ? [cx + (rng() - 0.5) * rx * 1.6, H - 0.03 - rng() * 0.05, (rng() - 0.5) * D * 0.8]
        : [cx + (rng() - 0.5) * rx * 1.7, 0.25 + rng() * 0.45, Math.sign(Math.cos(a) + 0.2) * D * 0.5];
      const out: Vec = top ? [0, 1, 0] : [0, 0.2, Math.sign(q[2])];
      const u = norm(add(scl(norm([rng() - 0.5, 0.15, rng() - 0.5]), 0.8), scl(out, 0.4)));
      const tone = rng();
      const acc = rng() < 0.08;
      leaf(
        k.solid,
        q,
        u,
        perp(u),
        v === 1 ? 0.25 : 0.21,
        v === 1 ? 0.085 : v === 2 ? 0.17 : 0.14,
        mix(g[0], g[1], tone),
        acc ? hex(0xc79a2c) : mix(g[1], g[2], tone),
        { hint: norm([out[0], out[1] + 0.3, out[2]]), droop: 0.02, fold: 0.1 },
        0.78 + 0.22 * q[1],
        k.winter ? 0.3 : 0,
      );
    }
  }
  if (v === 4 || k.winter) {
    for (let i = 0; i < nb * 3; i++) {
      const x = -W / 2 + rng() * W;
      bead(k.gloss, [x, 0.4 + rng() * 0.4, (rng() < 0.5 ? -1 : 1) * D * 0.48], 0.03, hex(0xa81f2c), 1, 0.6);
    }
  }
  k.env = 0.78;
}
