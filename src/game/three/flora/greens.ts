// Grass, fern, lily pads and pumpkin.
import {
  add,
  bake,
  blob,
  clamp,
  curve,
  fbm,
  flat,
  hash2,
  hex,
  type Kit,
  leaf,
  mix,
  norm,
  perp,
  type RGB,
  scl,
  smooth,
  sub,
  tube,
  type Vec,
} from './kit.ts';
import { GREENS, bladeAt } from './shared.ts';

export function makeGrassTuft(k: Kit, v: number): void {
  const rng = k.rng;
  const dry = v === 3 || (k.winter && v % 2 === 0);
  const cols: [RGB, RGB] = dry ? [hex(0x7a6a34), hex(0xc4aa5a)] : [hex(0x35602a), hex(0x93b04a)];
  const n = [15, 12, 18, 11, 16][v % 5];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 * 2.3 + rng();
    const r = 0.03 + rng() * (v === 2 ? 0.18 : 0.12);
    bladeAt(
      k,
      [Math.cos(a) * r, 0, Math.sin(a) * r],
      (0.2 + rng() * 0.2) * [1, 1.35, 0.72, 1.15, 0.9][v % 5],
      a + (v === 4 ? 0.8 : 0),
      rng() < 0.2 ? [cols[0], mix(cols[1], hex(0xd8c06a), 0.6)] : cols,
    );
  }
  k.env = 0.4;
}

export function makeFern(k: Kit, v: number): void {
  const rng = k.rng;
  const n = [8, 6, 10, 7, 9][v % 5];
  const g = GREENS[(v + 1) % 5];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832 + rng() * 0.4;
    const out: Vec = [Math.cos(a), 0, Math.sin(a)];
    const side: Vec = [-out[2], 0, out[0]];
    const L = (0.55 + rng() * 0.2) * [1, 0.78, 1.08, 0.88, 0.96][v % 5];
    const rise = (0.45 + rng() * 0.3) * [1, 1.45, 0.72, 1.1, 0.9][v % 5];
    const pts: Vec[] = [];
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      pts.push([out[0] * L * t * 0.9, 0.02 + rise * Math.sin(t * 2.0) * 0.5 - L * 0.3 * t * t, out[2] * L * t * 0.9]);
    }
    tube(
      k.solid,
      pts,
      pts.map((_q, j) => 0.012 * (1 - j / 6) + 0.003),
      flat(hex(0x4a6a2c)),
      { sides: 3, tip: true },
    );
    for (let j = 1; j < 6; j++) {
      const t = j / 6;
      const q = pts[j];
      const tan = norm(sub(pts[j + 1] ?? pts[j], pts[j - 1]));
      const ll = 0.2 * Math.sin(Math.PI * (0.1 + 0.9 * t) * 0.95) + 0.05;
      for (const sg of [-1, 1]) {
        const d = norm(add(add(scl(tan, 0.35), scl(side, sg)), [0, -0.15, 0]));
        leaf(
          k.solid,
          q,
          d,
          norm([-d[2], 0.3, d[0]]),
          ll,
          [0.075, 0.05, 0.085, 0.065, 0.055][v % 5],
          mix(g[0], g[1], 0.5),
          mix(g[1], g[2], t),
          { hint: [0, 1, 0.1], droop: 0.03, fold: 0.1 },
          0.75 + 0.25 * t,
          k.winter ? 0.4 : 0,
        );
      }
    }
  }
  k.env = 0.6;
}

export function makeLily(k: Kit, v: number): void {
  const rng = k.rng;
  const pads = 3 + (v % 2);
  const padCol: [RGB, RGB] = [hex(0x2f5a32), hex(0x5a8e44)];
  for (let p = 0; p < pads; p++) {
    const a = (p / pads) * 6.28 + rng();
    const r = p === 0 ? 0.05 : 0.22 + rng() * 0.15;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r * 0.9;
    const R = 0.17 + rng() * 0.07;
    const notch = rng() * 6.28;
    const seg = 14;
    const y = 0.025 + 0.004 * p;
    const col = (x: number, z: number): RGB =>
      mix(
        padCol[0],
        padCol[1],
        clamp(0.55 + 0.5 * fbm(x * 8, 0, z * 8) + (0.4 - Math.hypot(x - cx, z - cz) * 1.6) * 0.3),
      );
    const centre = k.solid.v(cx, y + 0.012, cz, 0, 1, 0, bake(col(cx, cz), 0, 1, 0, 1));
    const ring: number[] = [];
    for (let s = 0; s < seg; s++) {
      const ang = notch + 0.35 + (s / (seg - 1)) * (6.2832 - 0.7);
      const x = cx + Math.cos(ang) * R;
      const z = cz + Math.sin(ang) * R;
      ring.push(k.solid.v(x, y + 0.03 * 0 + 0.018, z, 0, 1, 0, bake(col(x, z), 0, 1, 0, 0.9)));
    }
    for (let s = 0; s < seg - 1; s++) k.solid.tri(centre, ring[s + 1], ring[s]);
  }
  // blossom
  const fc: Vec = [0.04 + 0.1 * Math.cos(v), 0.05, 0.03 + 0.1 * Math.sin(v)];
  const pink = v % 2 === 0 ? [hex(0xd69aae), hex(0xf6e4e4)] : [hex(0xe8e4d4), hex(0xfaf6ea)];
  if (!k.winter) {
    for (let ring = 0; ring < 2; ring++) {
      const n = ring === 0 ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832 + ring * 0.4;
        const u = norm([Math.cos(a) * (1 - ring * 0.35), 0.35 + ring * 0.8, Math.sin(a) * (1 - ring * 0.35)]);
        leaf(
          k.solid,
          fc,
          u,
          norm([-u[2], 0, u[0]]),
          0.12 - ring * 0.02,
          0.05,
          pink[0],
          pink[1],
          { hint: [0, 1, 0.1], fold: 0.1 },
          1.0,
        );
      }
    }
    blob(k.gloss, fc[0], fc[1] + 0.03, fc[2], 0.025, 0.02, 0.025, flat(hex(0xe0b030), 0.95), {
      detail: 1,
      bump: 0.1,
      cutY: -1,
    });
  }
  k.env = 0.1;
}

export function makePumpkin(k: Kit, v: number): void {
  const rng = k.rng;
  const dims: [number, number, number, number][] = [
    [0, 0, 0.3, 0.26],
    [0.34, 0.12, 0.16, 0.13],
  ];
  const ribs = 10;
  for (let pI = 0; pI < dims.length; pI++) {
    const [cx, cz, R, H] = dims[pI];
    const rings = 8;
    const seg = ribs * 2;
    const ids: number[][] = [];
    for (let j = 0; j <= rings; j++) {
      const lat = -Math.PI / 2 + (j / rings) * Math.PI;
      const row: number[] = [];
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * 6.2832;
        const rib = 1 + 0.09 * Math.cos(a * ribs);
        const rr = Math.cos(lat) * R * rib * (lat < -1.2 ? 0.9 : 1);
        let y = H + Math.sin(lat) * H * 0.95;
        if (j === rings) y -= 0.05;
        const x = cx + Math.cos(a) * rr;
        const z = cz + Math.sin(a) * rr;
        const nx = Math.cos(a) * Math.cos(lat);
        const ny = Math.sin(lat);
        const nz = Math.sin(a) * Math.cos(lat);
        const ribShade = 1.0 + 0.14 * Math.cos(a * ribs);
        const base = mix(hex(0xd0651c), hex(0xee9238), clamp(0.5 + 0.5 * Math.cos(a * ribs)) * 0.7 + (pI ? 0.2 : 0));
        const c = k.winter ? mix(base, hex(0x8a5a3a), 0.2) : base;
        const col = bake(c, nx, ny, nz, ribShade * (0.7 + 0.3 * smooth(-1, 1, Math.sin(lat))));
        row.push(k.gloss.v(x, Math.max(0.005, y), z, nx, ny, nz, col));
      }
      ids.push(row);
    }
    for (let j = 0; j < rings; j++) {
      for (let s = 0; s < seg; s++) {
        k.gloss.tri(ids[j][s], ids[j][s + 1], ids[j + 1][s + 1]);
        k.gloss.tri(ids[j][s], ids[j + 1][s + 1], ids[j + 1][s]);
      }
    }
    // stem
    const st: Vec[] = [
      [cx, H * 1.9, cz],
      [cx + 0.02, H * 2.1, cz + 0.01],
      [cx + 0.07, H * 2.3, cz + 0.03],
    ];
    tube(
      k.solid,
      [[cx, H * 1.85, cz], ...st],
      [0.05 * R * 3, 0.04 * R * 3, 0.035 * R * 3, 0.03 * R * 3],
      (x, y, z, nx, ny, nz) =>
        bake(mix(hex(0x4a5a2a), hex(0x7a6a3a), smooth(0, 1, fbm(x * 30, y * 30, z * 30))), nx, ny, nz, 0.9),
      { sides: 5, tip: true, ridge: 0.15 },
    );
  }
  // vine with big lobed leaves and tendrils
  const vine = curve(
    [
      [0.1, 0.52, -0.1],
      [-0.2, 0.2, -0.3],
      [-0.5, 0.05, -0.25],
      [-0.45, 0.03, 0.15],
      [-0.3, 0.03, 0.4],
    ],
    10,
  );
  tube(
    k.solid,
    vine,
    vine.map((_q, i) => 0.02 * (1 - i / 11) + 0.006),
    flat(hex(0x4a6a2a)),
    { sides: 4, tip: true },
  );
  for (let i = 0; i < 4; i++) {
    const q = vine[2 + i * 2];
    const a = i * 2.1 + v;
    const u = norm([Math.cos(a), 0.25, Math.sin(a)]);
    leaf(
      k.solid,
      add(q, [0, 0.0, 0]),
      u,
      perp(u),
      0.36,
      0.34,
      hex(0x2c5a2a),
      hex(0x5a8e3a),
      { hint: [0, 1, 0.15], droop: 0.04, fold: 0.1 },
      0.85,
      k.winter ? 0.4 : 0,
    );
    leaf(
      k.solid,
      q,
      norm([-u[2], 0.2, u[0]]),
      u,
      0.26,
      0.24,
      hex(0x2c5a2a),
      hex(0x4a7a34),
      { hint: [0, 1, 0.15], droop: 0.03 },
      0.8,
    );
  }
  void rng;
  void hash2;
  k.env = 0.7;
}
