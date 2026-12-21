import { star } from '../decoration.ts';
import { holly, type Kit, type Maker, P, rnd, stroke, tone } from './kit.ts';
import { apple, basket, bowl, cupboard, jar, kettle, lemon, mug, potted, tin } from './parts.ts';

const BLOND = 0xd8b987;
const SKY = 0x6d93a6;

export const heelerCouch: Maker = (m, w, h, v, winter) => {
  const W = w - 0.1,
    hx = W / 2;
  const back = -h / 2 + 0.15;
  const fab = [P.denim, 0x5a7a73, 0x7b5d4d, 0x546d8d][v % 4]!;
  const zc = back + 0.4;
  // splayed blond legs
  for (const x of [-hx + 0.13, -hx / 3, hx / 3, hx - 0.13])
    for (const z of [back + 0.1, back + 0.7]) {
      const l = m.cyl(BLOND, x, 0, z, 0.024, 0.038, 0.17, 8);
      l.rotation.z = Math.sign(x) * -0.05;
    }
  m.slab(tone(BLOND, 1), 0, 0.15, zc, W - 0.06, 0.04, 0.78, 0.008);
  m.slab(tone(fab, 0), 0, 0.19, zc, W - 0.03, 0.14, 0.8, 0.012);
  // brass-headed studs along the front rail
  for (let i = 0; i < 28; i++)
    m.cube(P.brassHi, -hx + 0.2 + (i * (W - 0.4)) / 27, 0.235, zc + 0.405, 0.015, 0.015, 0.008);
  // seat cushions
  const iw = W - 0.46,
    cw = iw / 3;
  for (let i = 0; i < 3; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    m.pillow(tone(fab, 3 + (i % 2)), x, 0.385, zc + 0.05, cw - 0.015, 0.21, 0.66);
    m.cube(tone(fab, 0), x, 0.485, zc + 0.37, cw - 0.12, 0.004, 0.008);
  }
  // back frame and plump back cushions
  m.slab(tone(fab, 1), 0, 0.28, back + 0.085, W - 0.03, 0.4, 0.15, 0.012);
  for (let i = 0; i < 3; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    const p = m.pillow(tone(fab, 2 + (i % 2)), x, 0.65, back + 0.2, cw - 0.015, 0.4, 0.2);
    p.rotation.x = -0.2;
    p.rotation.z = (i - 1) * 0.015;
  }
  // rolled arms
  for (const s of [-1, 1]) {
    const ax = s * (hx - 0.115);
    m.slab(tone(fab, 1), ax, 0.27, zc + 0.02, 0.23, 0.31, 0.82, 0.012);
    m.lay(tone(fab, 4), ax, 0.595, zc + 0.02, 0.118, 0.82, 'z', 14);
    m.disc(tone(fab, 2), ax, 0.595, zc + 0.432, 0.1, 0.012, 14);
    m.disc(tone(P.brassHi, 2), ax, 0.595, zc + 0.44, 0.012, 0.01, 8);
    for (let i = 0; i < 5; i++) m.cube(P.brassHi, ax + s * 0.116, 0.33, zc - 0.28 + i * 0.16, 0.007, 0.015, 0.015);
  }
  // knitted mustard throw over the right arm with stripes and fringe
  const tx = hx - 0.115;
  m.slab(P.mustard, tx, 0.7, zc + 0.02, 0.27, 0.03, 0.56, 0.008);
  m.slab(P.mustard, tx + 0.124, 0.35, zc + 0.02, 0.026, 0.36, 0.56, 0.008);
  m.slab(tone(P.mustard, 4), tx - 0.1, 0.5, zc - 0.03, 0.1, 0.03, 0.52, 0.01).rotation.z = 0.25;
  for (let i = 0; i < 3; i++) {
    m.cube(i === 1 ? P.cream : P.rust, tx + 0.1385, 0.36, zc - 0.2 + i * 0.1 + 0.2 * 0.5 - 0.1, 0.004, 0.34, 0.035);
    m.cube(i === 1 ? P.cream : P.rust, tx, 0.7155, zc - 0.2 + i * 0.1 + 0.1, 0.25, 0.004, 0.035);
  }
  for (let i = 0; i < 10; i++) m.cube(tone(P.mustard, i), tx + 0.126, 0.14, zc - 0.22 + i * 0.054, 0.006, 0.06, 0.018);
  // scatter cushions
  const a = m.sub(-iw / 2 + cw * 0.5 - 0.05, 0.6, zc - 0.07);
  a.rotation.set(-0.32, 0.12, 0.04);
  a.pillow(P.mustard, 0, 0, 0, 0.38, 0.14, 0.34);
  a.cube(P.rust, 0, -0.04, 0.0, 0.22, 0.14, 0.22).rotation.y = Math.PI / 4;
  a.cube(P.cream, 0, -0.04, 0.0, 0.1, 0.152, 0.1).rotation.y = Math.PI / 4;
  a.blob(P.brassHi, 0, 0.025, 0.1, 0.03, 0.02, 0.03, 1, 5);
  const b = m.sub(iw / 2 - cw * 0.5 - 0.02, 0.59, zc - 0.04);
  b.rotation.set(-0.28, -0.14, -0.06);
  b.pillow(P.teal, 0, 0, 0, 0.36, 0.13, 0.32);
  for (let i = 0; i < 5; i++) b.cube(P.cream, -0.12 + i * 0.06, 0.0, 0.0, 0.016, 0.134, 0.3);
  if (winter) {
    holly(m, -hx + 0.1, 0.735, zc + 0.02, 1.2, 0.5);
    m.slab(P.berry, -hx + 0.11, 0.717, zc - 0.05, 0.12, 0.02, 0.4, 0.006);
  }
};

export const heelerKitchen: Maker = (m, _w, h, _v, winter) => {
  const back = -h / 2 + 0.15;
  const teal = 0x4e7d84,
    top = BLOND,
    ink = 0x252226;
  // tall dresser at the left with open shelves, jars and a basket
  const dx = -1.04;
  cupboard(m, teal, dx, 0, back + 0.25, 0.86, 0.62, 0.5, 2);
  m.slab(top, dx, 0.62, back + 0.26, 0.92, 0.04, 0.56, 0.01);
  m.slab(tone(teal, 1), dx - 0.41, 0.66, back + 0.2, 0.04, 0.89, 0.36, 0.008);
  m.slab(tone(teal, 1), dx + 0.41, 0.66, back + 0.2, 0.04, 0.89, 0.36, 0.008);
  m.slab(tone(teal, 3), dx, 1.5, back + 0.2, 0.9, 0.045, 0.4, 0.008);
  m.slab(tone(teal, 2), dx, 0.99, back + 0.2, 0.82, 0.025, 0.34, 0.006);
  m.slab(tone(teal, 2), dx, 1.28, back + 0.2, 0.82, 0.025, 0.34, 0.006);
  m.slab(tone(teal, 0), dx, 0.66, back + 0.045, 0.82, 0.86, 0.02, 0.004);
  // lowest shelf: mixing bowls and a rattan basket
  bowl(m, P.cream, dx - 0.22, 0.66, back + 0.2, 0.12, 0.08, P.mustard);
  basket(m, 0xb98f54, dx + 0.2, 0.66, back + 0.2, 0.13, 0.2, false);
  // jars with grains and pasta
  const stuff = [0xd8c49a, 0xa4622e, 0xc2a064, 0x8a3f43];
  for (let i = 0; i < 4; i++) jar(m, dx - 0.3 + i * 0.2, 0.99, back + 0.19, 0.07, 0.16 - (i % 2) * 0.03, stuff[i]!);
  for (let i = 0; i < 3; i++)
    tin(m, i % 2 ? P.mustard : P.berry, dx - 0.24 + i * 0.24, 1.28, back + 0.2, 0.075, 0.14 + (i % 2) * 0.04);
  // plates standing on the top shelf
  for (let i = 0; i < 4; i++) {
    const p = m.disc(i % 2 ? P.cream : 0x8fb0b4, dx - 0.27 + i * 0.18, 1.62, back + 0.24, 0.1, 0.02, 16);
    p.rotation.x = Math.PI / 2 - 0.18;
    m.disc(P.mustard, dx - 0.27 + i * 0.18, 1.62, back + 0.252, 0.065, 0.008, 14).rotation.x = Math.PI / 2 - 0.18;
  }
  m.slab(tone(teal, 3), dx, 1.545, back + 0.07, 0.92, 0.04, 0.06, 0.006);
  // black enamel range in the middle
  const sx = 0.0;
  m.slab(ink, sx, 0.08, back + 0.31, 0.86, 0.74, 0.6, 0.012);
  for (const lx of [-0.37, 0.37]) m.cube(P.brass, sx + lx, 0, back + 0.55, 0.05, 0.08, 0.04);
  m.slab(tone(ink, 3), sx, 0.82, back + 0.31, 0.88, 0.035, 0.62, 0.01);
  m.slab(P.cream, sx, 0.15, back + 0.625, 0.7, 0.55, 0.012, 0.006);
  m.slab(ink, sx, 0.22, back + 0.632, 0.58, 0.4, 0.01, 0.004);
  m.lay(P.brassHi, sx, 0.62, back + 0.665, 0.012, 0.6, 'x', 8);
  for (const kx of [-0.3, -0.1, 0.1, 0.3]) {
    m.turn(
      P.brassHi,
      sx + kx,
      0.745,
      back + 0.628,
      [
        [0.014, 0],
        [0.017, 0.008],
        [0.011, 0.02],
      ],
      8,
    ).rotation.x = Math.PI / 2;
  }
  for (const [hx2, hz2] of [
    [-0.2, 0.2],
    [0.2, 0.2],
    [-0.2, 0.43],
    [0.2, 0.43],
  ] as const) {
    const r = m.torus(P.iron, sx + hx2, 0.862, back + hz2 + 0.0, 0.075, 0.01);
    r.rotation.x = Math.PI / 2;
    m.disc(0x1d1a1c, sx + hx2, 0.855, back + hz2, 0.05, 0.01, 12);
  }
  // tin-glazed kettle and a stew pot
  kettle(m, P.copper, sx - 0.2, 0.86, back + 0.2, 0.95);
  m.turn(
    0x6e7f86,
    sx + 0.2,
    0.86,
    back + 0.2,
    [
      [0.11, 0],
      [0.12, 0.01],
      [0.12, 0.15],
      [0.115, 0.155],
      [0.11, 0.15],
    ],
    14,
  );
  m.turn(
    0x58666d,
    sx + 0.2,
    1.012,
    back + 0.2,
    [
      [0.126, 0],
      [0.12, 0.016],
      [0.03, 0.03],
      [0.034, 0.05],
    ],
    14,
  );
  m.tube(
    P.iron,
    [
      [sx + 0.32, 0.95, back + 0.2],
      [sx + 0.43, 0.97, back + 0.2],
    ],
    0.012,
    4,
    5,
  );
  // hood and flue with a hanging pan
  m.slab(tone(teal, 0), sx, 1.5, back + 0.17, 0.9, 0.12, 0.3, 0.012);
  m.cube(tone(teal, 2), sx, 1.62, back + 0.09, 0.4, 0.72, 0.18);
  m.slab(tone(teal, 1), sx, 1.5, back + 0.31, 0.92, 0.035, 0.04, 0.006);
  m.lay(P.iron, sx, 1.43, back + 0.36, 0.012, 0.86, 'x', 8);
  for (let i = 0; i < 4; i++) {
    const x = sx - 0.3 + i * 0.2;
    m.tube(
      P.iron,
      [
        [x, 1.47, back + 0.36],
        [x, 1.43, back + 0.36],
        [x + 0.015, 1.4, back + 0.36],
      ],
      0.006,
      4,
      4,
    );
    if (i === 1) {
      m.cyl(P.copper, x + 0.02, 1.15, back + 0.3, 0.1, 0.11, 0.06, 14);
      m.tube(
        P.copper,
        [
          [x + 0.02, 1.2, back + 0.34],
          [x + 0.02, 1.35, back + 0.35],
          [x + 0.02, 1.43, back + 0.36],
        ],
        0.012,
        4,
        5,
      );
    }
    if (i === 2) m.blob(P.berry, x, 1.2, back + 0.36, 0.2, 0.24, 0.06, 0.8, 8);
  }
  // sink run at the right: stays under the window sill
  const kx = 1.0;
  cupboard(m, 0x5d8a8e, kx, 0, back + 0.31, 0.96, 0.8, 0.6, 2);
  m.slab(top, kx, 0.8, back + 0.31, 1.0, 0.045, 0.64, 0.01);
  m.cube(0x7f8a8d, kx - 0.2, 0.843, back + 0.34, 0.5, 0.004, 0.38);
  m.cube(0x3d4a4e, kx - 0.2, 0.846, back + 0.34, 0.42, 0.004, 0.3);
  m.cyl(P.brass, kx + 0.2, 0.845, back + 0.24, 0.022, 0.02, 0.18, 8);
  m.tube(
    P.brass,
    [
      [kx + 0.2, 1.02, back + 0.24],
      [kx + 0.2, 1.07, back + 0.3],
      [kx + 0.14, 1.06, back + 0.38],
      [kx + 0.08, 0.98, back + 0.38],
    ],
    0.011,
    10,
    6,
  );
  m.cube(P.brassHi, kx + 0.07, 0.96, back + 0.38, 0.026, 0.02, 0.026);
  m.slab(P.cream, kx, 0.845, back + 0.02, 1.0, 0.04, 0.02, 0.004);
  // dish rack, plates and fruit at the front edge
  const rz = back + 0.5;
  m.slab(tone(top, 1), kx - 0.3, 0.845, rz, 0.34, 0.02, 0.18, 0.005);
  for (let i = 0; i < 5; i++)
    m.disc(tone(P.cream, i), kx - 0.43 + i * 0.065, 0.97, rz, 0.075, 0.012, 14).rotation.x = Math.PI / 2 - 0.12;
  bowl(m, 0xa56a43, kx + 0.28, 0.845, rz, 0.12, 0.07, 0);
  for (let i = 0; i < 5; i++)
    lemon(m, kx + 0.28 + (rnd(i) - 0.5) * 0.12, 0.925 + (i % 2) * 0.03, rz + (rnd(i + 3) - 0.5) * 0.1, 0.04, i);
  mug(m, P.mustard, kx + 0.06, 0.845, rz + 0.02, 1.1, 1.2);
  // gingham tea towel on the oven rail and a wooden spoon jar
  for (let i = 0; i < 5; i++) {
    m.cube(i % 2 ? P.cream : 0xa84a4d, sx - 0.09 + i * 0.045, 1.17, back + 0.375, 0.045, 0.26, 0.006);
  }
  jar(m, sx + 0.33, 0.865, back + 0.52, 0.05, 0.12, 0xc8a06a, P.brass, false);
  if (winter) {
    holly(m, dx, 1.575, back + 0.25, 1.1, 0.2);
    holly(m, kx - 0.4, 0.865, rz - 0.02, 0.8, 1);
  }
  void stroke;
  void apple;
  void potted;
};

export const heelerToybox: Maker = (m, _w, h, v, winter) => {
  const W = 0.8,
    D = 0.56;
  const z0 = -h / 2 + 0.2 + D / 2;
  const body = [SKY, 0x7f9a70, 0xc08a52, 0x8a6f95][v % 4]!;
  // chest body: painted pine with plank lines, sturdy blond corner posts
  m.slab(tone(body, 2), 0, 0.04, z0, W, 0.4, D, 0.012);
  for (let i = 1; i < 4; i++) m.cube(tone(body, 0), 0, 0.04 + i * 0.1, z0 + D / 2 + 0.002, W - 0.01, 0.004, 0.003);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) m.slab(BLOND, sx * (W / 2 - 0.02), 0, z0 + sz * (D / 2 - 0.02), 0.05, 0.46, 0.05, 0.006);
  m.slab(BLOND, 0, 0, z0 + D / 2, W - 0.02, 0.05, 0.02, 0.005);
  // painted stars on the front
  for (let i = 0; i < 3; i++) {
    const s = star(i === 1 ? P.mustard : P.cream, 0.065, 5, false);
    s.position.set(-0.22 + i * 0.22, 0.26 - (i % 2) * 0.03, z0 + D / 2 + 0.004);
    s.scale.set(1, 1, 0.3);
    s.rotation.z = (i - 1) * 0.2;
    m.add(s);
  }
  // rope handles
  for (const s of [-1, 1]) {
    m.tube(
      0xb99863,
      [
        [s * (W / 2 + 0.004), 0.32, z0 - 0.1],
        [s * (W / 2 + 0.06), 0.28, z0 - 0.08],
        [s * (W / 2 + 0.06), 0.24, z0 + 0.08],
        [s * (W / 2 + 0.004), 0.2, z0 + 0.1],
      ],
      0.011,
      8,
      5,
    );
  }
  // open lid, hinged at the back, standing up against the wall
  const lid = m.sub(0, 0.44, z0 - D / 2);
  lid.rotation.x = -1.75;
  lid.slab(tone(body, 1), 0, 0, 0.0, W + 0.04, 0.045, D + 0.04, 0.012).position.z = (D + 0.04) / 2;
  lid.cube(BLOND, 0, 0.0, D * 0.5, W + 0.04, 0.02, 0.05).position.y = -0.03;
  for (const s of [-1, 1]) m.cube(P.brass, s * 0.3, 0.46, z0 - D / 2 - 0.005, 0.07, 0.03, 0.012);
  // interior filled with toys
  m.cube(0x4c3b30, 0, 0.4, z0, W - 0.08, 0.02, D - 0.08);
  const ball = m.blob(0xb94a45, 0.12, 0.52, z0 + 0.04, 0.2, 0.2, 0.2, 1, 10);
  for (const [c, a] of [
    [P.cream, 0],
    [P.mustard, 1.0],
  ] as const) {
    const r = m.torus(c, 0.12, 0.52, z0 + 0.04, 0.1, 0.012);
    r.rotation.set(a, 0.5, 0);
  }
  void ball;
  const blockCols = [P.mustard, P.teal, P.berry, P.cream];
  for (let i = 0; i < 4; i++) {
    const b = m.slab(
      blockCols[i]!,
      -0.25 + (i % 2) * 0.12,
      0.4 + Math.floor(i / 2) * 0.1,
      z0 + (i - 1.5) * 0.06,
      0.1,
      0.1,
      0.1,
      0.008,
    );
    b.rotation.y = i * 0.7;
    m.cube(
      P.chalk,
      -0.25 + (i % 2) * 0.12,
      0.4 + Math.floor(i / 2) * 0.1 + 0.103,
      z0 + (i - 1.5) * 0.06,
      0.04,
      0.004,
      0.04,
    );
  }
  // a floppy-eared stuffed dog peeping over the front rim
  const fur = 0xc89a64;
  m.blob(fur, -0.04, 0.56, z0 + 0.08, 0.21, 0.19, 0.19, 0.85, 9);
  m.blob(tone(fur, 3), -0.04, 0.53, z0 + 0.2, 0.1, 0.08, 0.1, 0.9, 7);
  m.blob(P.ebony, -0.04, 0.55, z0 + 0.255, 0.035, 0.028, 0.03, 1, 5);
  for (const s of [-1, 1]) {
    const e = m.blob(tone(fur, 1), -0.04 + s * 0.11, 0.55, z0 + 0.06, 0.07, 0.17, 0.05, 0.9, 7);
    e.rotation.z = s * 0.25;
    m.blob(P.ebony, -0.04 + s * 0.045, 0.6, z0 + 0.17, 0.022, 0.022, 0.016, 1, 5);
  }
  // spinning top and tail of a wooden train
  m.turn(
    P.berry,
    0.31,
    0.41,
    z0 + 0.12,
    [
      [0.002, 0],
      [0.04, 0.05],
      [0.045, 0.08],
      [0.012, 0.11],
    ],
    10,
  );
  m.cube(P.teal, 0.28, 0.42, z0 - 0.12, 0.2, 0.06, 0.09);
  for (const x of [0.22, 0.34]) m.lay(P.ebony, x, 0.42, z0 - 0.075, 0.025, 0.012, 'z', 8);
  if (winter) {
    holly(m, 0.3, 0.46, z0 + D / 2 - 0.02, 1.0, 0.4);
    m.slab(P.berry, 0, 0.31, z0 + D / 2 + 0.002, W - 0.02, 0.03, 0.006, 0.002);
  }
};

function sector(
  m: Kit,
  c: number,
  cx: number,
  cz: number,
  r0: number,
  r1: number,
  a0: number,
  a1: number,
  y: number,
  t: number,
): void {
  const pts: [number, number][] = [];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([Math.cos(a) * r1, -Math.sin(a) * r1]);
  }
  for (let i = n; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([Math.cos(a) * r0, -Math.sin(a) * r0]);
  }
  const mesh = m.flat(c, pts, t, cx, y, cz);
  mesh.rotation.x = -Math.PI / 2;
}

export const heelerPlaymat: Maker = (m, w, h, _v, winter) => {
  const W = w - 0.14,
    D = h - 0.14;
  const y = 0.002;
  // woven border and felt ground
  m.slab(P.mustard, 0, y, 0, W, 0.026, D, 0.008);
  m.slab(tone(P.cream, 2), 0, y + 0.02, 0, W - 0.12, 0.016, D - 0.12, 0.004);
  m.slab(tone(P.sage, 1), 0, y + 0.03, 0, W - 0.2, 0.014, D - 0.2, 0.004);
  for (let i = 0; i < 36; i++) {
    const t = i / 36;
    m.cube(P.rust, -W / 2 + 0.07 + t * (W - 0.14), y + 0.027, D / 2 - 0.06, 0.028, 0.006, 0.024);
    m.cube(P.rust, -W / 2 + 0.07 + t * (W - 0.14), y + 0.027, -D / 2 + 0.06, 0.028, 0.006, 0.024);
  }
  for (let i = 0; i < 32; i++) {
    const t = i / 32;
    m.cube(P.rust, W / 2 - 0.06, y + 0.027, -D / 2 + 0.07 + t * (D - 0.14), 0.024, 0.006, 0.028);
    m.cube(P.rust, -W / 2 + 0.06, y + 0.027, -D / 2 + 0.07 + t * (D - 0.14), 0.024, 0.006, 0.028);
  }
  // stitched road loop with dashed centre line
  const rx = W / 2 - 0.38,
    rz = D / 2 - 0.38,
    r = 0.26,
    rw = 0.19;
  const road = 0x4a4d52;
  const top = y + 0.044;
  m.cube(road, 0, top - 0.004, rz, 2 * (rx - r), 0.012, rw);
  m.cube(road, 0, top - 0.004, -rz, 2 * (rx - r), 0.012, rw);
  m.cube(road, rx, top - 0.004, 0, rw, 0.012, 2 * (rz - r));
  m.cube(road, -rx, top - 0.004, 0, rw, 0.012, 2 * (rz - r));
  const arcs: [number, number, number, number][] = [
    [rx - r, rz - r, 0, Math.PI / 2],
    [-(rx - r), rz - r, Math.PI / 2, Math.PI],
    [-(rx - r), -(rz - r), Math.PI, 1.5 * Math.PI],
    [rx - r, -(rz - r), 1.5 * Math.PI, 2 * Math.PI],
  ];
  for (const [cx, cz, a0, a1] of arcs) sector(m, road, cx, cz, r - rw / 2, r + rw / 2, a0, a1, top + 0.002, 0.012);
  for (let i = 0; i < 9; i++) {
    const x = -rx + r + ((i + 0.5) * (2 * (rx - r))) / 9;
    m.cube(P.cream, x, top + 0.008, rz, 0.07, 0.004, 0.018);
    m.cube(P.cream, x, top + 0.008, -rz, 0.07, 0.004, 0.018);
  }
  for (let i = 0; i < 5; i++) {
    const z = -rz + r + ((i + 0.5) * (2 * (rz - r))) / 5;
    m.cube(P.cream, rx, top + 0.008, z, 0.018, 0.004, 0.07);
    m.cube(P.cream, -rx, top + 0.008, z, 0.018, 0.004, 0.07);
  }
  // felt pond, trees and little houses inside the loop
  m.blob(0x5c8da0, -0.28, top + 0.004, 0.1, 0.55, 0.03, 0.32, 0.9, 12);
  m.blob(0x8fb4bd, -0.3, top + 0.016, 0.09, 0.3, 0.012, 0.15, 0.9, 10);
  for (let i = 0; i < 4; i++) {
    const tx = 0.3 + (i % 2) * 0.2,
      tz = -0.2 + Math.floor(i / 2) * 0.2;
    m.cube(P.walnut, tx, top, tz, 0.02, 0.03, 0.02);
    m.blob(tone(P.leafDeep, i), tx, top + 0.055, tz, 0.11, 0.07, 0.11, 0.9, 7);
  }
  for (let i = 0; i < 2; i++) {
    const hx = 0.3 + i * 0.28,
      hz = 0.22;
    m.slab([P.rose, P.mustard][i]!, hx, top - 0.004, hz, 0.15, 0.05, 0.12, 0.004);
    const roof = m.cube(P.rust, hx, top + 0.046, hz, 0.17, 0.018, 0.1);
    roof.rotation.z = 0;
    m.cube(P.berry, hx, top + 0.058, hz, 0.1, 0.014, 0.08);
    m.cube(P.ebony, hx, top, hz + 0.062, 0.03, 0.036, 0.004);
  }
  // a wooden car parked by the verge
  const cx = -0.5,
    cz = rz - 0.02;
  m.slab(P.berry, cx, top + 0.01, cz + 0.0, 0.14, 0.04, 0.07, 0.01);
  m.slab(tone(P.berry, 2), cx - 0.01, top + 0.05, cz, 0.07, 0.03, 0.06, 0.01);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) m.lay(P.ebony, cx + sx * 0.04, top + 0.022, cz + sz * 0.04, 0.02, 0.014, 'z', 8);
  void stroke;
  if (winter) {
    for (let i = 0; i < 5; i++)
      m.blob(
        P.snow,
        0.3 + (i % 2) * 0.2 + (i > 3 ? 0.1 : 0),
        top + 0.08 + (i % 2) * 0.02,
        -0.2 + Math.floor(i / 2) * 0.2,
        0.05,
        0.03,
        0.05,
        1,
        5,
      );
  }
};

export const heelerPlant: Maker = (m, w, h, v, winter) => {
  const z = 0;
  // blond tripod stand under a rattan-wrapped planter
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    m.rod(
      BLOND,
      [Math.sin(a) * 0.17, 0.0, Math.cos(a) * 0.17 + z],
      [Math.sin(a) * 0.08, 0.3, Math.cos(a) * 0.08 + z],
      0.018,
      7,
    );
  }
  m.cyl(tone(BLOND, 1), 0, 0.28, z, 0.13, 0.13, 0.025, 14);
  const pot = [0xb98f54, P.terracotta, 0xc8c0a8, 0x687f7a][v % 4]!;
  basket(m, pot, 0, 0.305, z, 0.2, 0.26, false);
  m.turn(
    P.mud,
    0,
    0.55,
    z,
    [
      [0.17, 0],
      [0.18, 0.01],
    ],
    12,
  );
  // fiddle-leaf fig: a clustering of broad, veined leaves up thin stems
  const stems = 10;
  for (let i = 0; i < stems; i++) {
    const a = i * 2.4 + 0.5;
    const lean = 0.08 + 0.1 * rnd(i);
    const hgt = 0.36 + 0.4 * rnd(i + 8);
    const top: [number, number, number] = [Math.sin(a) * (0.12 + lean), 0.55 + hgt, Math.cos(a) * (0.12 + lean) + z];
    m.tube(
      0x6b5a3a,
      [
        [Math.sin(a) * 0.03, 0.56, Math.cos(a) * 0.03 + z],
        [Math.sin(a) * 0.05, 0.56 + hgt * 0.5, Math.cos(a) * 0.05 + z],
        top,
      ],
      0.011,
      8,
      5,
    );
    for (let j = 0; j < 5; j++) {
      const f = 0.22 + j * 0.2;
      const y = 0.56 + hgt * f;
      const px = Math.sin(a) * (0.03 + 0.1 * f),
        pz = Math.cos(a) * (0.03 + 0.1 * f) + z;
      const ya = a + (j % 2 ? 1.4 : -1.4) + rnd(i * 4 + j);
      const lf = m.leaf(
        tone(i % 2 ? P.leaf : 0x4b7f4a, i + j),
        px,
        y,
        pz,
        0.26 - j * 0.015,
        0.17,
        ya,
        0.35 + 0.25 * rnd(i + j),
      );
      lf.rotation.z = 0.12 * (j % 2 ? 1 : -1);
      m.leaf(tone(P.leafDeep, j), px, y + 0.004, pz, 0.15, 0.03, ya, 0.35 + 0.25 * rnd(i + j));
    }
    m.leaf(tone(P.leaf, i), top[0], top[1], top[2], 0.22, 0.14, a, 1.2);
  }
  if (winter) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      m.blob(
        i % 2 ? P.berry : P.gold,
        Math.sin(a) * 0.28,
        0.9 + (i % 4) * 0.17,
        Math.cos(a) * 0.28 + z,
        0.05,
        0.05,
        0.05,
        1,
        6,
      );
    }
    m.tube(
      P.gold,
      [
        [-0.3, 1.5, 0],
        [-0.1, 1.2, 0.2],
        [0.2, 1.0, 0.25],
        [0.32, 0.8, 0.1],
      ],
      0.007,
      12,
      4,
    );
  }
  void w;
  void h;
};

export const heelerBalloon: Maker = (m, _w, _h, v, winter) => {
  const cols = winter ? [P.berry, P.pineGreen, P.cream, P.mustard] : [P.berry, P.teal, P.mustard, P.cream];
  const anchor: [number, number, number] = [0.02, 0.1, 0.02];
  // small stitched weight: a drawstring sack
  m.turn(
    0xb59463,
    0,
    0,
    0,
    [
      [0.1, 0],
      [0.12, 0.03],
      [0.1, 0.1],
      [0.06, 0.15],
      [0.03, 0.17],
    ],
    10,
  );
  m.tube(
    P.berry,
    [
      [-0.05, 0.16, 0.03],
      [0, 0.19, 0.06],
      [0.05, 0.16, 0.03],
    ],
    0.008,
    6,
    4,
  );
  m.tube(
    P.cream,
    [
      [0, 0.16, 0.0],
      [0.04, 0.1, 0.07],
      [0.02, 0.02, 0.1],
    ],
    0.007,
    6,
    4,
  );
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + v;
    const rx = Math.sin(a) * 0.12,
      rz = Math.cos(a) * 0.12;
    const by = 1.12 + rnd(i + 2) * 0.35;
    const c = cols[i % cols.length]!;
    const top: [number, number, number] = [rx * 1.5, by, rz * 1.5];
    // a latex balloon, slightly pear shaped, matt finish and a pinched knot
    const r = 0.145 - (i % 3) * 0.008;
    const b = m.turn(
      c,
      top[0],
      by,
      top[2],
      [
        [0.012, -r * 1.12],
        [0.03, -r * 1.05],
        [r * 0.7, -r * 0.7],
        [r, -0.1 * r],
        [r * 0.96, r * 0.4],
        [r * 0.7, r * 0.85],
        [r * 0.3, r * 1.12],
        [0.012, r * 1.18],
      ],
      22,
    );
    b.rotation.z = Math.sin(a) * 0.12;
    m.cube(tone(c, 4), top[0], by - r * 1.16, top[2], 0.03, 0.04, 0.03);
    m.blob(tone(c, 4), top[0], by - r * 1.2, top[2], 0.04, 0.02, 0.04, 1, 6);
    // highlight sheen painted as a pale fleck
    m.blob(mixLight(c), top[0] - 0.055, by + r * 0.4, top[2] + 0.085, 0.05, 0.09, 0.02, 1, 6).rotation.z = 0.5;
    m.tube(
      P.cream,
      [[top[0], by - r * 1.2, top[2]], [top[0] * 0.5 + 0.01, by * 0.5, top[2] * 0.5 + 0.02], anchor],
      0.0035,
      16,
      3,
    );
  }
  // curling ribbon tails
  m.tube(
    P.berry,
    [
      [0.02, 0.9, 0.03],
      [0.1, 0.84, 0.04],
      [0.06, 0.78, 0.08],
      [0.12, 0.73, 0.05],
      [0.09, 0.67, 0.09],
    ],
    0.004,
    14,
    3,
  );
  m.tube(
    P.gold,
    [
      [0.0, 0.88, 0.0],
      [-0.07, 0.82, 0.05],
      [-0.03, 0.76, 0.0],
      [-0.1, 0.7, 0.04],
    ],
    0.004,
    14,
    3,
  );
};

function mixLight(c: number): number {
  return lighten(c);
}
function lighten(c: number): number {
  const r = (c >> 16) & 255,
    g = (c >> 8) & 255,
    b = c & 255;
  const f = (v: number) => Math.min(255, Math.round(v + (255 - v) * 0.4));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}
