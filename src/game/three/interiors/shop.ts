import { holly, type Kit, type Maker, P, rnd, tone } from './kit.ts';
import { jar, tin } from './parts.ts';

const OAK = 0xa07040;
const PINE = 0xcaa468;
const STEEL = 0x8f979a;
const STEEL_DARK = 0x5c6366;
const HANDLE = 0x8a5230;
const GREEN = 0x4e6f5c;

/** Saw-tooth edge: a row of small triangles along a blade. */
function teeth(m: Kit, c: number, x0: number, y: number, z: number, len: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * (len / n);
    m.flat(
      c,
      [
        [-len / n / 2, 0],
        [len / n / 2, 0],
        [-len / n / 4, -0.018],
      ],
      0.004,
      x,
      y,
      z,
    );
  }
}

function hammer(m: Kit, x: number, y: number, z: number, yaw = 0, s = 1): void {
  const k = m.sub(x, y, z);
  k.rotation.z = yaw;
  k.rod(HANDLE, [0, -0.14 * s, 0], [0, 0.12 * s, 0], 0.016 * s, 8);
  k.slab(tone(STEEL, 2), 0, 0.12 * s, 0, 0.1 * s, 0.04 * s, 0.035 * s, 0.006);
  k.slab(STEEL_DARK, 0.065 * s, 0.12 * s, 0, 0.03 * s, 0.032 * s, 0.03 * s, 0.004);
  k.flat(
    STEEL,
    [
      [-0.05 * s, 0.16 * s],
      [-0.1 * s, 0.2 * s],
      [-0.09 * s, 0.14 * s],
    ],
    0.024 * s,
    0,
    0,
    0,
  );
  k.cube(P.brass, 0, 0.1 * s, 0, 0.022 * s, 0.01 * s, 0.022 * s);
}

function spanner(m: Kit, x: number, y: number, z: number, rot: number, len: number): void {
  const k = m.sub(x, y, z);
  k.rotation.z = rot;
  k.cube(STEEL, 0, 0, 0, 0.026, len, 0.012);
  for (const e of [-1, 1]) {
    k.torus(STEEL, 0, e * (len / 2 + 0.01), 0, 0.024, 0.011, Math.PI * 1.5).rotation.z = e > 0 ? 0.8 : 0.8 + Math.PI;
  }
}

function chisel(m: Kit, x: number, y: number, z: number, wd: number, len: number): void {
  m.cyl(HANDLE, x, y, z, 0.014, 0.018, 0.1, 8);
  m.cyl(P.brass, x, y + 0.1, z, 0.017, 0.017, 0.012, 8);
  m.cube(STEEL, x, y + 0.112, z, wd, len, 0.008);
  m.cube(STEEL_DARK, x, y + 0.112 + len, z, wd, 0.012, 0.005);
}

export const shopToolboard: Maker = (m, w, h, _v, winter) => {
  const back = -h / 2 + 0.15;
  const W = w - 0.16;
  const z = back + 0.1;
  // free-standing frame: stout posts, cross rails and a green-painted board with the ghost of each tool outlined
  for (const s of [-1, 1]) {
    m.slab(OAK, s * (W / 2 - 0.04), 0, z, 0.08, 1.6, 0.12, 0.012);
    m.slab(tone(OAK, 1), s * (W / 2 - 0.04), 0, z + 0.14, 0.08, 0.08, 0.3, 0.01);
    m.cube(P.brass, s * (W / 2 - 0.04), 1.4, z + 0.062, 0.03, 0.03, 0.004);
  }
  m.slab(GREEN, 0, 0.55, z, W - 0.16, 1.0, 0.04, 0.008);
  for (const y of [0.52, 1.52]) m.slab(tone(OAK, 3), 0, y, z + 0.015, W - 0.08, 0.06, 0.08, 0.01);
  m.slab(tone(OAK, 2), 0, 0.0, z + 0.14, W - 0.08, 0.06, 0.04, 0.008);
  // ledge with tins of nails and a mug of pencils
  m.slab(tone(OAK, 0), 0, 0.5, z + 0.13, W - 0.1, 0.035, 0.22, 0.008);
  m.cube(OAK, 0, 0.535, z + 0.24, W - 0.1, 0.05, 0.02);
  tin(m, 0x7c4a3b, -0.7, 0.535, z + 0.12, 0.05, 0.08);
  tin(m, P.mustard, -0.57, 0.535, z + 0.12, 0.045, 0.1);
  tin(m, P.teal, -0.45, 0.535, z + 0.14, 0.04, 0.07);
  m.cyl(0xa2735a, 0.2, 0.535, z + 0.12, 0.04, 0.036, 0.09, 10);
  for (let i = 0; i < 5; i++)
    m.rod(
      P.mustard,
      [0.2, 0.62, z + 0.12],
      [0.2 + (i - 2) * 0.012, 0.72 + (i % 2) * 0.03, z + 0.12 + (i - 2) * 0.006],
      0.005,
      5,
    );
  m.slab(P.cream, 0.55, 0.535, z + 0.14, 0.2, 0.03, 0.12, 0.006);
  m.slab(P.mustard, 0.55, 0.565, z + 0.14, 0.17, 0.02, 0.1, 0.006);
  const ghost = 0x2f3f37;
  const pin = (x: number, y: number) => m.cube(P.brass, x, y, z + 0.024, 0.014, 0.01, 0.014);
  // handsaw with a gently tapered blade and toothed edge
  m.flat(
    ghost,
    [
      [-0.37, -0.04],
      [0.37, -0.12],
      [0.37, 0.12],
      [-0.37, 0.07],
    ],
    0.004,
    -0.58,
    1.18,
    z + 0.021,
  );
  m.flat(
    STEEL,
    [
      [-0.33, -0.015],
      [0.35, -0.095],
      [0.35, 0.09],
      [-0.33, 0.055],
    ],
    0.008,
    -0.58,
    1.18,
    z + 0.027,
  );
  teeth(m, STEEL_DARK, -0.91, 1.09, z + 0.034, 0.68, 22);
  m.flat(
    HANDLE,
    [
      [-0.07, -0.05],
      [0.08, -0.05],
      [0.09, 0.1],
      [0.0, 0.14],
      [-0.08, 0.08],
    ],
    0.03,
    -0.96,
    1.2,
    z + 0.03,
  );
  m.flat(
    P.ebony,
    [
      [-0.02, -0.0],
      [0.02, 0.0],
      [0.02, 0.07],
      [-0.02, 0.07],
    ],
    0.034,
    -0.97,
    1.2,
    z + 0.03,
  );
  pin(-0.4, 1.28);
  // claw hammer and mallet
  m.flat(
    ghost,
    [
      [-0.12, -0.17],
      [0.12, -0.17],
      [0.12, 0.26],
      [-0.12, 0.26],
    ],
    0.004,
    -0.02,
    1.15,
    z + 0.021,
  );
  hammer(m, -0.04, 1.14, z + 0.04, 0, 1.4);
  m.rod(HANDLE, [0.2, 0.9, z + 0.05], [0.2, 1.28, z + 0.05], 0.018, 8);
  m.slab(tone(OAK, 4), 0.2, 1.26, z + 0.05, 0.12, 0.12, 0.1, 0.012);
  m.cube(P.iron, 0.2, 1.27, z + 0.05, 0.13, 0.014, 0.105);
  m.cube(P.iron, 0.2, 1.33, z + 0.05, 0.13, 0.014, 0.105);
  // chisels in a graded row
  for (let i = 0; i < 5; i++) chisel(m, 0.5 + i * 0.075, 0.97, z + 0.03, 0.014 + i * 0.006, 0.17 + (i % 2) * 0.02);
  m.cube(OAK, 0.64, 0.95, z + 0.02, 0.4, 0.02, 0.01);
  // spanners and pliers
  spanner(m, -0.68, 0.88, z + 0.03, 0.2, 0.2);
  spanner(m, -0.6, 0.88, z + 0.03, -0.1, 0.24);
  spanner(m, -0.52, 0.88, z + 0.03, -0.25, 0.28);
  m.cube(P.berry, -0.25, 0.86, z + 0.03, 0.014, 0.09, 0.012).rotation.z = 0.3;
  m.cube(P.berry, -0.2, 0.86, z + 0.03, 0.014, 0.09, 0.012).rotation.z = -0.3;
  m.cube(STEEL, -0.225, 0.9, z + 0.03, 0.045, 0.06, 0.012);
  m.cube(STEEL, -0.225, 0.935, z + 0.03, 0.03, 0.05, 0.012);
  // try square, spirit level, tape measure, a coil of twine and a lantern hook
  m.flat(
    0x594028,
    [
      [0, 0],
      [0.18, 0],
      [0.18, 0.03],
      [0.03, 0.03],
      [0.03, 0.2],
      [0, 0.2],
    ],
    0.014,
    -0.15,
    1.28,
    z + 0.034,
  );
  m.flat(
    P.brassHi,
    [
      [0, 0],
      [0.012, 0],
      [0.012, 0.09],
      [0, 0.09],
    ],
    0.016,
    -0.14,
    1.34,
    z + 0.034,
  );
  m.slab(0xc9a04e, 0.12, 1.38, z + 0.03, 0.55, 0.06, 0.03, 0.008);
  m.slab(0xb9c9a0, 0.12, 1.395, z + 0.047, 0.07, 0.03, 0.006, 0.002);
  m.torus(0xe6dcc0, 0.44, 1.35, z + 0.04, 0.05, 0.012);
  m.cyl(0xe6dcc0, 0.44, 1.32, z + 0.04, 0.05, 0.05, 0.04, 14).rotation.x = Math.PI / 2;
  m.disc(0xd8a738, -0.72, 1.18, z + 0.04, 0.06, 0.05, 14);
  m.cube(P.ebony, -0.72, 1.18, z + 0.07, 0.07, 0.014, 0.01);
  m.tube(
    P.kraft,
    [
      [0.7, 1.0, z + 0.03],
      [0.62, 0.95, z + 0.05],
      [0.58, 1.03, z + 0.05],
      [0.66, 1.07, z + 0.04],
    ],
    0.01,
    10,
    5,
    true,
  );
  // wooden hand plane with its brass wheel
  m.slab(tone(OAK, 4), 0.66, 1.2, z + 0.045, 0.3, 0.07, 0.07, 0.012);
  m.slab(tone(HANDLE, 2), 0.72, 1.255, z + 0.045, 0.06, 0.07, 0.05, 0.01);
  m.cube(P.brassHi, 0.62, 1.255, z + 0.045, 0.022, 0.018, 0.04);
  m.cube(STEEL, 0.62, 1.34, z + 0.025, 0.02, 0.16, 0.01);
  if (winter) holly(m, W / 2 - 0.2, 1.52, z + 0.09, 1.3, 0.2);
};

export const shopSawhorse: Maker = (m, w, h, v, winter) => {
  const hh = 0.7;
  const z = 0.0;
  // two A-frame horses
  for (const s of [-1, 1]) {
    const x = s * 0.62;
    m.slab(tone(PINE, 2), x, hh - 0.1, z, 0.1, 0.1, 0.62, 0.014);
    for (const sz of [-1, 1]) {
      for (const sx of [-0.04, 0.04])
        m.rod(
          tone(OAK, 1),
          [x + sx * 0, hh - 0.08, z + sz * 0.22],
          [x + sx * 0.5 + (sx > 0 ? 0.08 : -0.08), 0, z + sz * 0.36],
          0.026,
          6,
        );
    }
    m.cube(tone(PINE, 4), x, 0.25, z, 0.04, 0.03, 0.6);
    m.cube(P.iron, x, hh - 0.06, z + 0.3, 0.11, 0.02, 0.012);
  }
  // the plank being sawn: pale pine with a kerf, knots, a pencil line and a clamp
  const bz = z;
  m.slab(tone(PINE, 3), -0.1, hh, bz, 1.5, 0.045, 0.22, 0.008);
  m.cube(tone(PINE, 1), 0.78, hh, bz + 0.01, 0.5, 0.045, 0.2).rotation.y = -0.12;
  m.cube(0x4c3721, 0.52, hh + 0.046, bz + 0.0, 0.012, 0.002, 0.23);
  for (let i = 0; i < 3; i++) m.cube(tone(OAK, i), -0.1, hh + 0.046, bz - 0.07 + i * 0.07, 1.4, 0.002, 0.006);
  m.blob(0x5a3d22, -0.5, hh + 0.047, bz + 0.03, 0.06, 0.004, 0.035, 1, 6);
  m.blob(0x5a3d22, 0.1, hh + 0.047, bz - 0.04, 0.04, 0.004, 0.03, 1, 6);
  // handsaw resting in the kerf
  m.flat(
    STEEL,
    [
      [-0.26, -0.02],
      [0.26, -0.07],
      [0.26, 0.07],
      [-0.26, 0.04],
    ],
    0.006,
    0.42,
    hh + 0.09,
    bz + 0.1,
  ).rotation.set(0.2, 0.0, 0);
  teeth(m, STEEL_DARK, 0.16, hh + 0.02, bz + 0.12, 0.5, 14);
  m.flat(
    HANDLE,
    [
      [-0.06, -0.04],
      [0.07, -0.04],
      [0.08, 0.08],
      [0.0, 0.11],
      [-0.07, 0.06],
    ],
    0.026,
    0.74,
    hh + 0.12,
    bz + 0.1,
  );
  // carpenter's pencil and try square
  m.cube(P.berry, -0.55, hh + 0.056, bz + 0.08, 0.14, 0.012, 0.018).rotation.y = 0.5;
  m.cube(P.ebony, -0.62, hh + 0.056, bz + 0.1, 0.02, 0.012, 0.014).rotation.y = 0.5;
  // clamp holding the plank
  m.slab(P.iron, -0.62, hh + 0.045, bz, 0.07, 0.016, 0.24, 0.004);
  m.slab(P.iron, -0.62, hh - 0.06, bz, 0.07, 0.016, 0.24, 0.004);
  m.slab(P.iron, -0.62, hh - 0.045, bz - 0.12, 0.02, 0.12, 0.016, 0.004);
  m.rod(P.iron, [-0.62, hh - 0.045, bz + 0.12], [-0.62, hh + 0.12, bz + 0.12], 0.008, 6);
  m.rod(P.iron, [-0.66, hh + 0.12, bz + 0.12], [-0.58, hh + 0.12, bz + 0.12], 0.007, 6);
  // sawdust drifts and curled shavings on the floor, plus offcuts
  for (let i = 0; i < 12; i++) {
    const a = rnd(i) * 6.28;
    m.blob(
      i % 3 ? 0xe5c58a : 0xd0aa68,
      0.45 + Math.sin(a) * 0.3 * rnd(i + 4),
      0.01,
      0.05 + Math.cos(a) * 0.3,
      0.12 + rnd(i + 2) * 0.1,
      0.02,
      0.09,
      0.9,
      6,
    );
  }
  for (let i = 0; i < 5; i++) {
    const r = m.torus(P.blond, 0.5 + rnd(i) * 0.3, 0.05, 0.3 - rnd(i + 8) * 0.3, 0.04, 0.007, 4.4);
    r.rotation.set(Math.PI / 2 - 0.3 + i * 0.2, i, 0);
  }
  m.slab(tone(PINE, 0), -0.75, 0, 0.35, 0.3, 0.03, 0.06, 0.006).rotation.y = 0.4;
  m.slab(tone(PINE, 2), -0.62, 0, 0.4, 0.2, 0.03, 0.08, 0.006).rotation.y = -0.3;
  if (winter) holly(m, -0.1, hh + 0.046, bz - 0.01, 1.2, 0.2);
  void w;
  void h;
  void v;
};

export const shopShelves: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const d = 0.34;
  const z = back + d / 2;
  // left half: a low cabinet with drawers and a vice, under the window; right half: tall open shelves
  const lx = -0.5;
  m.slab(tone(OAK, 0), lx, 0.0, z + 0.01, 0.92, 0.8, d + 0.04, 0.014);
  for (let i = 0; i < 3; i++) {
    const dx = lx - 0.3 + i * 0.3;
    m.slab(tone(GREEN, i), dx, 0.06, z + d / 2 + 0.04, 0.27, 0.68, 0.016, 0.005);
    m.slab(tone(GREEN, i + 2), dx, 0.1, z + d / 2 + 0.05, 0.2, 0.6, 0.006, 0.003);
    m.cube(P.brass, dx, 0.38, z + d / 2 + 0.06, 0.1, 0.012, 0.02);
    m.cube(P.paper, dx, 0.55, z + d / 2 + 0.056, 0.14, 0.05, 0.004);
  }
  m.slab(P.oak, lx, 0.8, z, 0.96, 0.05, d + 0.1, 0.012);
  // bench vice, clamped to the front corner
  const vx = lx + 0.3,
    vz = z + 0.12;
  m.slab(P.iron, vx, 0.85, vz, 0.14, 0.08, 0.1, 0.008);
  m.slab(P.iron, vx, 0.93, vz, 0.11, 0.03, 0.08, 0.006);
  m.cube(P.iron, vx, 0.85, vz + 0.06, 0.1, 0.07, 0.03);
  m.rod(P.iron, [vx, 0.88, vz + 0.07], [vx, 0.88, vz + 0.19], 0.011, 6);
  m.rod(P.iron, [vx - 0.05, 0.88, vz + 0.19], [vx + 0.05, 0.88, vz + 0.19], 0.008, 6);
  // wood glue pot and a block plane on the worktop (low, in front of the sill)
  m.cyl(0x8a6a3a, lx - 0.25, 0.85, z + 0.12, 0.05, 0.045, 0.07, 10);
  m.cube(P.ebony, lx - 0.25, 0.92, z + 0.12, 0.02, 0.05, 0.02);
  m.rod(HANDLE, [lx - 0.25, 0.96, z + 0.12], [lx - 0.2, 1.02, z + 0.1], 0.007, 5);
  tin(m, 0x7c4a3b, lx - 0.1, 0.85, z + 0.12, 0.05, 0.09);
  m.slab(tone(OAK, 4), lx + 0.02, 0.85, z + 0.12, 0.16, 0.04, 0.06, 0.008);
  // tall open shelving on the right with uprights, rails and shelves
  const rx = 0.5;
  for (const s of [-1, 1]) m.slab(tone(OAK, 2), rx + s * 0.46, 0.0, z, 0.06, 1.56, d, 0.012);
  m.slab(tone(GREEN, 4), rx, 0.0, back + 0.02, 0.92, 1.56, 0.02, 0.004);
  const ys = [0.02, 0.42, 0.82, 1.22, 1.52];
  ys.forEach((y, i) => m.slab(tone(OAK, 1 + (i % 2)), rx, y, z, 0.92, 0.04, d, 0.008));
  m.cube(P.iron, rx, 0.75, z + d / 2, 0.8, 0.012, 0.012);
  // contents: jars of screws and nails, paint tins, glue, sandpaper, a lantern, rope, a bird-house in progress
  const stuff = [0xb0a07c, 0x8a8a8e, 0x9a6a3a, 0xc8b484];
  for (let i = 0; i < 4; i++)
    jar(m, rx - 0.33 + i * 0.22, 0.06, z + 0.02, 0.07, 0.15 + (i % 2) * 0.04, stuff[i]!, P.iron);
  for (let i = 0; i < 4; i++)
    tin(m, [P.berry, P.teal, P.mustard, P.cream][i]!, rx - 0.3 + i * 0.2, 0.46, z + 0.02 + (i % 2) * 0.05, 0.075, 0.12);
  for (let i = 0; i < 3; i++)
    m.cyl(i % 2 ? P.cream : P.pineGreen, rx - 0.3 + i * 0.18, 0.46 + 0.12, z + 0.0, 0.07, 0.07, 0.01, 12);
  // rope coil and oil can
  for (let i = 0; i < 6; i++)
    m.torus(tone(P.kraft, i), rx - 0.26, 0.86 + i * 0.03, z, 0.1, 0.022).rotation.x = Math.PI / 2;
  m.turn(
    P.copper,
    rx + 0.12,
    0.84,
    z,
    [
      [0.06, 0],
      [0.065, 0.015],
      [0.06, 0.12],
      [0.03, 0.14],
      [0.02, 0.15],
    ],
    12,
  );
  m.rod(P.copper, [rx + 0.12, 0.96, z], [rx + 0.28, 1.02, z], 0.012, 6);
  m.tube(
    P.copper,
    [
      [rx + 0.06, 0.92, z],
      [rx + 0.0, 1.0, z],
      [rx + 0.06, 0.96, z],
    ],
    0.008,
    6,
    4,
  );
  // lantern
  m.cyl(P.iron, rx + 0.26, 0.84, z, 0.06, 0.06, 0.012, 8);
  m.cyl(0xf0cc78, rx + 0.26, 0.852, z, 0.045, 0.045, 0.1, 8, true);
  for (let i = 0; i < 4; i++)
    m.rod(
      P.iron,
      [rx + 0.26 + Math.cos(i * 1.57) * 0.05, 0.85, z + Math.sin(i * 1.57) * 0.05],
      [rx + 0.26 + Math.cos(i * 1.57) * 0.05, 0.97, z + Math.sin(i * 1.57) * 0.05],
      0.004,
      4,
    );
  m.cyl(P.iron, rx + 0.26, 0.96, z, 0.065, 0.02, 0.04, 8);
  m.tube(
    P.iron,
    [
      [rx + 0.2, 0.98, z],
      [rx + 0.26, 1.08, z],
      [rx + 0.32, 0.98, z],
    ],
    0.005,
    8,
    4,
  );
  // sandpaper reams and a part-built birdhouse
  for (let i = 0; i < 3; i++)
    m.cube(tone(P.kraft, i + 1), rx + 0.0, 1.23 + i * 0.016, z, 0.3, 0.014, 0.22).rotation.y = i * 0.15;
  m.slab(PINE, rx + 0.28, 1.26, z, 0.2, 0.18, 0.18, 0.008);
  m.cube(OAK, rx + 0.28, 1.44, z + 0.02, 0.26, 0.03, 0.22).rotation.z = 0.22;
  m.cube(OAK, rx + 0.28, 1.44, z - 0.02, 0.26, 0.03, 0.22).rotation.z = -0.22;
  m.disc(P.ebony, rx + 0.28, 1.34, z + 0.092, 0.04, 0.008, 10);
  for (let i = 0; i < 5; i++) m.cube(tone(PINE, i), rx - 0.3 + i * 0.07, 1.56, z, 0.05, 0.016, 0.2);
  m.cyl(P.iron, rx - 0.3, 1.23, z + 0.06, 0.07, 0.07, 0.08, 10);
  m.cyl(P.rust, rx - 0.3, 1.23 + 0.08, z + 0.06, 0.07, 0.07, 0.005, 10);
  if (winter) {
    holly(m, rx - 0.3, 1.56, z + 0.1, 1.2, 0.2);
    holly(m, lx + 0.4, 0.85, z + 0.2, 0.9, 1);
  }
  void w;
  void v;
};

export const shopStool: Maker = (m, _w, _h, _v, winter) => {
  const z = 0.1;
  // a saddle-seated three-legged workshop stool with splayed legs and a rung ring
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.2;
    const bx = Math.sin(a) * 0.29,
      bz = Math.cos(a) * 0.29 + z;
    const tx = Math.sin(a) * 0.15,
      tz = Math.cos(a) * 0.15 + z;
    m.rod(tone(OAK, i), [bx, 0, bz], [tx, 0.47, tz], 0.034, 8);
    m.cyl(tone(OAK, 3), bx, 0, bz, 0.028, 0.03, 0.012, 8);
    const rx = Math.sin(a + 2.094) * 0.2,
      rz = Math.cos(a + 2.094) * 0.2 + z;
    m.rod(tone(OAK, i + 1), [Math.sin(a) * 0.22, 0.19, Math.cos(a) * 0.22 + z], [rx, 0.19, rz], 0.016, 6);
  }
  m.cyl(tone(OAK, 1), 0, 0.46, z, 0.24, 0.23, 0.05, 20);
  m.cyl(tone(OAK, 4), 0, 0.5, z, 0.21, 0.22, 0.02, 20);
  m.blob(tone(OAK, 3), 0, 0.515, z, 0.4, 0.04, 0.4, 0.8, 14);
  // worn dish where it is sat on, a rag and a few nails
  m.blob(tone(OAK, 0), 0.0, 0.52, z + 0.02, 0.24, 0.01, 0.22, 1, 10);
  m.cube(P.rust, 0.05, 0.536, z + 0.12, 0.2, 0.012, 0.14).rotation.y = 0.5;
  m.cube(tone(P.rust, 1), 0.04, 0.548, z + 0.11, 0.16, 0.008, 0.1).rotation.y = 0.3;
  for (let i = 0; i < 3; i++) m.cube(P.iron, -0.16 + i * 0.03, 0.53, z - 0.12, 0.005, 0.004, 0.03).rotation.y = i;
  if (winter) holly(m, -0.22, 0.52, z + 0.02, 0.9, 0.5);
};

export const shopPlanks: Maker = (m, w, h, v, winter) => {
  const z = 0;
  const base = 0.06;
  // timber stickered to season: five layers of boards separated with spacer sticks, end-grain facing the room
  const layers = 6;
  for (let l = 0; l < layers; l++) {
    const y = base + l * 0.125;
    const n = l % 2 ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const bw = 0.88 / n - 0.012;
      const x0 = -0.44 + (i + 0.5) * (0.88 / n);
      const c = tone(l % 3 === 0 ? PINE : OAK, l * 2 + i);
      m.slab(
        c,
        x0,
        y,
        z - 0.02 + (rnd(l * 4 + i) - 0.5) * 0.03,
        bw,
        0.075,
        0.82 - (i % 2) * 0.05 + rnd(l + i) * 0.04,
        0.008,
      );
      // end grain rings on the +Z ends
      m.disc(tone(c, 3), x0, y + 0.0375, z + 0.39 - (i % 2) * 0.025, bw * 0.38, 0.006, 10).scale.y = 0.5;
      m.cube(tone(c, 0), x0, y + 0.012, z + 0.405 - (i % 2) * 0.025, bw * 0.8, 0.003, 0.003);
      m.cube(0x4b3220, x0 + (rnd(i + l) - 0.5) * 0.04, y + 0.076, z + (rnd(l + i * 3) - 0.5) * 0.5, 0.03, 0.002, 0.02);
    }
    if (l < layers - 1) for (const s of [-0.28, 0.28]) m.cube(P.kraft, 0, y + 0.075, z + s, 0.9, 0.05, 0.04);
  }
  // pallet base and a binding strap
  m.slab(tone(P.oakDark, 1), 0, 0, z, 0.94, 0.06, 0.9, 0.01);
  for (const s of [-0.34, 0, 0.34]) m.slab(P.oakDark, s, 0, z, 0.1, 0.06, 0.94, 0.008);
  const top = base + layers * 0.125 - 0.04;
  m.slab(P.iron, 0, 0.1, z + 0.12, 0.92, 0.03, 0.006, 0.002);
  m.cube(P.brass, 0.3, 0.105, z + 0.126, 0.04, 0.04, 0.004);
  // two long boards leaning, one stamped
  const lean = m.slab(tone(PINE, 3), 0.4, 0, z - 0.42, 0.18, 0.9, 0.03, 0.008);
  lean.rotation.x = 0.0;
  m.cube(P.berry, 0.0, top + 0.04, z - 0.05, 0.2, 0.012, 0.08);
  m.cube(P.cream, 0.0, top + 0.047, z - 0.05, 0.14, 0.004, 0.05);
  if (winter) {
    m.blob(P.snow, -0.1, top + 0.045, z, 0.55, 0.05, 0.4, 0.8, 10);
    holly(m, 0.22, top + 0.06, z + 0.2, 1.2, 0.3);
  }
  void w;
  void h;
  void v;
};

export const shopToolbox: Maker = (m, _w, _h, _v, winter) => {
  const z = 0;
  const red = 0x9c3a2e;
  // a painted tin toolbox: swept ends, folded lid thrown open, cantilever tray and a swing handle
  m.slab(tone(red, 1), 0, 0.02, z + 0.02, 0.74, 0.22, 0.34, 0.016);
  m.slab(tone(red, 3), 0, 0.24, z + 0.02, 0.76, 0.03, 0.36, 0.008);
  m.cube(0x1f1b1c, 0, 0.255, z + 0.02, 0.68, 0.01, 0.3);
  for (const s of [-1, 1]) m.slab(tone(red, 0), s * 0.355, 0.02, z + 0.02, 0.04, 0.22, 0.3, 0.008);
  m.cube(P.cream, 0, 0.11, z + 0.2, 0.26, 0.09, 0.004);
  m.cube(0x3e302a, 0, 0.12, z + 0.202, 0.2, 0.012, 0.004);
  for (const s of [-1, 1]) {
    m.cube(P.brass, s * 0.27, 0.19, z + 0.2, 0.06, 0.035, 0.012);
    m.cyl(P.iron, s * 0.36, 0.1, z - 0.04, 0.03, 0.03, 0.04, 8).rotation.z = Math.PI / 2;
  }
  // lid hinged up at the back
  const lid = m.sub(0, 0.265, z - 0.16);
  lid.rotation.x = -1.5;
  lid.slab(tone(red, 2), 0, 0, 0.0, 0.76, 0.02, 0.34, 0.008).position.z = 0.17;
  lid.cube(P.cream, 0, 0.012, 0.3, 0.28, 0.004, 0.06);
  // lift-out tray with the little things
  m.slab(tone(red, 4), 0, 0.2, z - 0.02, 0.62, 0.04, 0.2, 0.006);
  for (let i = 0; i < 7; i++)
    m.cube(
      tone(STEEL, i),
      -0.22 + i * 0.07,
      0.24,
      z - 0.06 + (i % 2) * 0.1,
      0.018,
      0.012,
      0.02 + (i % 3) * 0.01,
    ).rotation.y = i;
  for (let i = 0; i < 4; i++)
    m.blob(P.brassHi, 0.2 + i * 0.02, 0.254, z + 0.04 + (i % 2) * 0.02, 0.014, 0.014, 0.014, 1, 4);
  // tools within: hammer, screwdriver and a folding rule
  hammerFlat(m, -0.12, z + 0.1);
  m.rod(HANDLE, [0.18, 0.27, z + 0.14], [0.34, 0.27, z + 0.14], 0.013, 6);
  m.cube(STEEL, 0.36, 0.27, z + 0.14, 0.06, 0.007, 0.007);
  for (let i = 0; i < 5; i++)
    m.cube(0xc9a04e, 0.0 + i * 0.045, 0.29, z + 0.08, 0.044, 0.009, 0.02).rotation.y = i % 2 ? 0.2 : -0.2;
  // handle
  m.tube(
    P.iron,
    [
      [-0.27, 0.27, z + 0.1],
      [-0.2, 0.45, z + 0.1],
      [0, 0.5, z + 0.1],
      [0.2, 0.45, z + 0.1],
      [0.27, 0.27, z + 0.1],
    ],
    0.012,
    16,
    6,
  );
  m.lay(0x6f3b2c, 0, 0.5, z + 0.1, 0.019, 0.2, 'x', 8);
  // cotton glove
  m.blob(P.cream, 0.28, 0.025, z + 0.34, 0.14, 0.04, 0.09, 0.8, 7).rotation.y = 0.6;
  for (let i = 0; i < 4; i++)
    m.blob(P.cream, 0.35 + i * 0.015, 0.025, z + 0.31 + i * 0.015, 0.1, 0.03, 0.025, 0.9, 5).rotation.y = 0.6;
  if (winter) holly(m, -0.2, 0.0, z + 0.36, 0.9, 0.5);
};

function hammerFlat(m: Kit, x: number, z: number): void {
  const k = m.sub(x, 0.27, z);
  k.rotation.y = 1.3;
  k.rod(HANDLE, [-0.1, 0.0, 0], [0.12, 0.0, 0], 0.013, 6);
  k.slab(STEEL, -0.12, 0.0, 0, 0.05, 0.04, 0.035, 0.006).position.y = -0.02;
}
