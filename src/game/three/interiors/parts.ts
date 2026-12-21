// Small crafted things that make a surface look lived in. All sit on y0 and are centred on x,z.
import { bookRow, type Kit, P, rnd, tone, type V3 } from './kit.ts';

export function mug(m: Kit, c: number, x: number, y0: number, z: number, s = 1, turn = 0, glow = 0): void {
  const r = 0.042 * s;
  m.turn(
    c,
    x,
    y0,
    z,
    [
      [r * 0.82, 0],
      [r, 0.012 * s],
      [r * 1.05, 0.07 * s],
      [r * 1.03, 0.092 * s],
      [r * 0.9, 0.09 * s],
      [r * 0.9, 0.012 * s],
    ],
    10,
  );
  m.turn(
    glow ? 0x5b3822 : P.cream,
    x,
    y0 + 0.075 * s,
    z,
    [
      [r * 0.9, 0],
      [r * 0.9, 0.003],
    ],
    10,
  );
  const hx = Math.cos(turn) * r * 1.02,
    hz = -Math.sin(turn) * r * 1.02;
  m.tube(
    c,
    [
      [x + hx, y0 + 0.08 * s, z + hz],
      [x + hx * 1.9, y0 + 0.075 * s, z + hz * 1.9],
      [x + hx * 1.9, y0 + 0.035 * s, z + hz * 1.9],
      [x + hx, y0 + 0.022 * s, z + hz],
    ],
    0.0072 * s,
    8,
    5,
  );
}

export function plate(m: Kit, c: number, x: number, y0: number, z: number, r = 0.1, rim = P.cream): void {
  m.turn(
    c,
    x,
    y0,
    z,
    [
      [r * 0.5, 0],
      [r * 0.55, 0.004],
      [r * 0.7, 0.012],
      [r, 0.022],
      [r * 1.0, 0.026],
      [r * 0.9, 0.024],
      [r * 0.58, 0.01],
      [r * 0.4, 0.008],
    ],
    16,
  );
  m.turn(
    rim,
    x,
    y0 + 0.006,
    z,
    [
      [r * 0.28, 0],
      [r * 0.8, 0.003],
      [r * 0.9, 0.012],
    ],
    16,
  );
}

export function bowl(m: Kit, c: number, x: number, y0: number, z: number, r = 0.1, h = 0.07, inside = 0): void {
  m.turn(
    c,
    x,
    y0,
    z,
    [
      [r * 0.4, 0],
      [r * 0.55, 0.004],
      [r * 0.9, h * 0.5],
      [r, h],
      [r * 0.92, h],
      [r * 0.78, h * 0.5],
      [r * 0.4, h * 0.12],
    ],
    16,
  );
  if (inside)
    m.turn(
      inside,
      x,
      y0 + h * 0.2,
      z,
      [
        [r * 0.3, 0],
        [r * 0.78, h * 0.28],
        [r * 0.9, h * 0.76],
      ],
      14,
    );
}

export function apple(m: Kit, c: number, x: number, y: number, z: number, r = 0.05, seed = 0): void {
  const a = m.blob(c, x, y, z, r * 2, r * 1.8, r * 2, 0.8, 7);
  a.rotation.set(0.2 * rnd(seed), seed, 0.18 * rnd(seed + 3));
  m.cube(P.walnut, x, y + r * 0.74, z, 0.007, r * 0.55, 0.007);
  if (seed % 2 === 0) m.leaf(P.leaf, x + 0.004, y + r * 0.84, z, r * 0.9, r * 0.6, seed, 0.5);
}

export function lemon(m: Kit, x: number, y: number, z: number, r = 0.045, seed = 0): void {
  const a = m.blob(0xe3bf3a, x, y, z, r * 2.3, r * 1.7, r * 1.7, 0.85, 7);
  a.rotation.y = seed * 1.3;
  m.blob(
    0xd5ae30,
    x + Math.cos(seed * 1.3) * r * 1.2,
    y,
    z - Math.sin(seed * 1.3) * r * 1.2,
    r * 0.4,
    r * 0.4,
    r * 0.4,
    1,
    5,
  );
}

export function carrot(m: Kit, x: number, y: number, z: number, yaw: number, len = 0.17, r = 0.021): void {
  const a: V3 = [x, y, z];
  const tipX = x + Math.sin(yaw) * len,
    tipZ = z + Math.cos(yaw) * len;
  const root = m.cyl(0xd9732a, 0, 0, 0, r, r * 0.12, len, 8);
  root.position.set((a[0] + tipX) / 2, y, (a[2] + tipZ) / 2);
  root.rotation.set(Math.PI / 2, 0, 0);
  root.rotation.order = 'YXZ';
  root.rotation.y = yaw + Math.PI;
  // frilly green top at the thick end
  for (let i = 0; i < 4; i++) {
    const lf = m.leaf(
      i % 2 ? P.leaf : 0x4e8043,
      x,
      y + 0.004,
      z,
      len * 0.45,
      r * 2.2,
      yaw + Math.PI + (i - 1.5) * 0.4,
      0.28 + (i % 2) * 0.1,
    );
    lf.rotation.z = (i - 1.5) * 0.2;
  }
}

export function teapot(m: Kit, c: number, x: number, y0: number, z: number, s = 1, trim = P.cream): void {
  m.turn(
    c,
    x,
    y0,
    z,
    [
      [0.045 * s, 0],
      [0.07 * s, 0.02 * s],
      [0.092 * s, 0.065 * s],
      [0.08 * s, 0.11 * s],
      [0.05 * s, 0.128 * s],
      [0.04 * s, 0.135 * s],
    ],
    14,
  );
  m.turn(
    trim,
    x,
    y0 + 0.13 * s,
    z,
    [
      [0.045 * s, 0],
      [0.042 * s, 0.012 * s],
      [0.01 * s, 0.03 * s],
      [0.016 * s, 0.045 * s],
    ],
    10,
  );
  m.tube(
    c,
    [
      [x + 0.08 * s, y0 + 0.1 * s, z],
      [x + 0.14 * s, y0 + 0.1 * s, z],
      [x + 0.15 * s, y0 + 0.05 * s, z],
      [x + 0.085 * s, y0 + 0.03 * s, z],
    ],
    0.011 * s,
    8,
    5,
  );
  m.tube(
    c,
    [
      [x - 0.08 * s, y0 + 0.03 * s, z],
      [x - 0.13 * s, y0 + 0.07 * s, z],
      [x - 0.15 * s, y0 + 0.11 * s, z],
    ],
    0.014 * s,
    8,
    5,
  );
}

export function kettle(m: Kit, c: number, x: number, y0: number, z: number, s = 1, handle = P.ebony): void {
  m.turn(
    c,
    x,
    y0,
    z,
    [
      [0.09 * s, 0],
      [0.1 * s, 0.01 * s],
      [0.095 * s, 0.1 * s],
      [0.07 * s, 0.14 * s],
      [0.045 * s, 0.155 * s],
    ],
    14,
  );
  m.turn(
    c,
    x,
    y0 + 0.15 * s,
    z,
    [
      [0.048 * s, 0],
      [0.03 * s, 0.012 * s],
      [0.01 * s, 0.024 * s],
    ],
    10,
  );
  m.tube(
    handle,
    [
      [x - 0.07 * s, y0 + 0.14 * s, z],
      [x, y0 + 0.235 * s, z],
      [x + 0.07 * s, y0 + 0.14 * s, z],
    ],
    0.011 * s,
    10,
    6,
  );
  m.tube(
    c,
    [
      [x + 0.08 * s, y0 + 0.06 * s, z],
      [x + 0.15 * s, y0 + 0.12 * s, z],
      [x + 0.17 * s, y0 + 0.15 * s, z],
    ],
    0.014 * s,
    8,
    5,
  );
}

export function jar(
  m: Kit,
  x: number,
  y0: number,
  z: number,
  r: number,
  h: number,
  stuff: number,
  lid = P.brass,
  label = true,
): void {
  m.cyl(0xb9c4b0, x, y0, z, r, r, h, 12);
  m.cyl(stuff, x, y0 + 0.006, z, r * 1.01, r * 1.01, h * 0.8, 12);
  m.cyl(lid, x, y0 + h, z, r * 1.04, r * 1.04, 0.022, 12);
  m.cyl(P.iron, x, y0 + h + 0.022, z, r * 0.3, r * 0.3, 0.01, 6);
  if (label) m.cube(P.paper, x, y0 + h * 0.3, z + r * 1.03, r * 1.1, h * 0.32, 0.004);
}

export function tin(m: Kit, c: number, x: number, y0: number, z: number, r: number, h: number, band = P.cream): void {
  m.cyl(c, x, y0, z, r, r, h, 12);
  m.cyl(band, x, y0 + h * 0.32, z, r * 1.02, r * 1.02, h * 0.34, 12);
  m.cyl(tone(c, 3), x, y0 + h, z, r * 1.05, r * 1.05, 0.016, 12);
}

export function basket(m: Kit, c: number, x: number, y0: number, z: number, r: number, h: number, handle = true): void {
  const ribs: [number, number][] = [[r * 0.7, 0]];
  for (let i = 0; i <= 8; i++) ribs.push([r * (0.76 + 0.22 * (i / 8)) * (i % 2 ? 1.03 : 1), (h * i) / 8]);
  ribs.push([r * 0.92, h]);
  ribs.push([r * 0.85, h * 0.98]);
  ribs.push([r * 0.7, h * 0.7]);
  m.turn(c, x, y0, z, ribs, 14);
  m.turn(
    tone(c, 4),
    x,
    y0 + h * 0.95,
    z,
    [
      [r * 0.96, 0],
      [r * 1.03, 0.012],
      [r * 0.9, 0.024],
    ],
    14,
  );
  if (handle)
    m.tube(
      tone(c, 1),
      [
        [x - r * 0.95, y0 + h, z],
        [x, y0 + h + r * 1.1, z],
        [x + r * 0.95, y0 + h, z],
      ],
      0.012,
      12,
      5,
    );
}

/** Painted cupboard: carcass, panelled doors, knobs and a plinth. Faces +Z with its front at z+d/2. */
export function cupboard(
  m: Kit,
  c: number,
  x: number,
  y0: number,
  z: number,
  w: number,
  h: number,
  d: number,
  doors: number,
  knob = P.brass,
  trim = tone(c, 4),
) {
  m.slab(tone(c, 0), x, y0 + 0.07, z - 0.01, w, h - 0.07, d - 0.02, 0.01);
  m.slab(P.ebony, x, y0, z + 0.01, w - 0.04, 0.075, d - 0.06, 0.006);
  const dw = (w - 0.03) / doors;
  for (let i = 0; i < doors; i++) {
    const dx = x - w / 2 + 0.015 + dw * (i + 0.5);
    m.slab(c, dx, y0 + 0.085, z + d / 2 - 0.012, dw - 0.014, h - 0.1, 0.026, 0.006);
    m.slab(trim, dx, y0 + 0.13, z + d / 2 + 0.002, dw - 0.1, h - 0.19, 0.012, 0.004);
    m.slab(tone(c, 2), dx, y0 + 0.16, z + d / 2 + 0.007, dw - 0.16, h - 0.25, 0.006, 0.003);
    const kx = i % 2 ? dx - dw * 0.4 : dx + dw * 0.4;
    m.turn(
      knob,
      kx,
      y0 + h * 0.52,
      z + d / 2 + 0.012,
      [
        [0.014, 0],
        [0.016, 0.006],
        [0.01, 0.015],
        [0.016, 0.02],
      ],
      8,
    ).rotation.x = Math.PI / 2;
  }
}

/** Chest of drawers: n rows, each with a panel front and cup handles. */
export function drawers(
  m: Kit,
  c: number,
  x: number,
  y0: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rows: number,
  cols = 1,
  knob = P.brass,
) {
  m.slab(tone(c, 0), x, y0 + 0.06, z - 0.01, w, h - 0.06, d - 0.02, 0.01);
  m.slab(P.ebony, x, y0, z, w - 0.05, 0.065, d - 0.07, 0.006);
  const dh = (h - 0.1) / rows,
    dw = (w - 0.04) / cols;
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) {
      const dx = x - w / 2 + 0.02 + dw * (k + 0.5);
      const dy = y0 + 0.08 + dh * r;
      m.slab(tone(c, r + k + 1), dx, dy, z + d / 2 - 0.012, dw - 0.014, dh - 0.014, 0.026, 0.006);
      m.slab(tone(c, r + k + 3), dx, dy + 0.025, z + d / 2 + 0.003, dw - 0.07, dh - 0.065, 0.008, 0.004);
      m.turn(
        knob,
        dx,
        dy + dh / 2,
        z + d / 2 + 0.015,
        [
          [0.012, 0],
          [0.014, 0.006],
          [0.009, 0.014],
          [0.015, 0.02],
        ],
        8,
      ).rotation.x = Math.PI / 2;
    }
}

/** Four turned/tapered legs for a rectangular top. Returns nothing; legs stand on y0 and reach height h. */
export function legs(
  m: Kit,
  c: number,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  r = 0.03,
  y0 = 0,
  flare = 0.7,
) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) m.cyl(c, x + (sx * w) / 2, y0, z + (sz * d) / 2, r * flare, r, h, 8);
}

/** A potted foliage plant: pot + a sheaf of leaves. */
export function potted(
  m: Kit,
  x: number,
  y0: number,
  z: number,
  scale: number,
  leafCol: number,
  potCol: number,
  n = 9,
  seed = 0,
) {
  const s = scale;
  m.turn(
    potCol,
    x,
    y0,
    z,
    [
      [0.1 * s, 0],
      [0.12 * s, 0.01 * s],
      [0.14 * s, 0.14 * s],
      [0.155 * s, 0.17 * s],
      [0.14 * s, 0.17 * s],
      [0.12 * s, 0.15 * s],
    ],
    14,
  );
  m.turn(
    P.mud,
    x,
    y0 + 0.15 * s,
    z,
    [
      [0.12 * s, 0],
      [0.12 * s, 0.01 * s],
    ],
    12,
  );
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed;
    const el = 0.7 + 0.6 * rnd(i + seed);
    const l = m.leaf(
      tone(leafCol, i + seed),
      x + Math.sin(a) * 0.02 * s,
      y0 + 0.16 * s,
      z + Math.cos(a) * 0.02 * s,
      (0.26 + 0.14 * rnd(i * 3 + seed)) * s,
      0.11 * s,
      a,
      el,
    );
    l.rotation.z = 0.08 * (i % 3);
  }
}

/** A short pile of loose letters / cards lying flat. */
export function stack(
  m: Kit,
  c: number,
  x: number,
  y0: number,
  z: number,
  w: number,
  d: number,
  n: number,
  yaw = 0,
): number {
  let y = y0;
  for (let i = 0; i < n; i++) {
    const t = 0.012 + rnd(i + w * 9) * 0.01;
    const p = m.cube(tone(c, i), x + (rnd(i * 5) - 0.5) * 0.012, y, z + (rnd(i * 7) - 0.5) * 0.012, w, t, d);
    p.rotation.y = yaw + (rnd(i * 11) - 0.5) * 0.12;
    y += t;
  }
  return y;
}

/** Lying books, spines facing the viewer, gold bands. Returns the top. */
export function pile(m: Kit, x: number, y0: number, z: number, n: number, w = 0.26, seed = 0): number {
  const cols = [0x8a3f43, 0x37635c, 0x3d6f78, 0xa4622e, 0x683a4c, 0x4f5f3c];
  let y = y0;
  for (let i = 0; i < n; i++) {
    const t = 0.035 + rnd(i + seed) * 0.03;
    const ww = w * (0.85 + rnd(i * 3 + seed) * 0.25);
    const b = m.cube(
      tone(cols[(i + seed) % cols.length]!, i),
      x + (rnd(i + 9 + seed) - 0.5) * 0.03,
      y,
      z,
      ww,
      t,
      w * 0.72,
    );
    b.rotation.y = (rnd(i * 5 + seed) - 0.5) * 0.35;
    m.cube(
      P.cream,
      x + (rnd(i + 9 + seed) - 0.5) * 0.03 - 0.005,
      y + 0.004,
      z - 0.006,
      ww * 0.94,
      t - 0.008,
      w * 0.72 + 0.004,
    ).rotation.y = b.rotation.y;
    y += t;
  }
  return y;
}

export { bookRow };
