import { holly, type Kit, type Maker, P, rnd, tone } from './kit.ts';
import { basket, carrot, mug, pile, plate } from './parts.ts';

const BIRCH = 0xd8bd8a;
const WOOL = 0xe4d6b4;
const MOSS = 0x6e7d45;

function yarn(m: Kit, c: number, x: number, y: number, z: number, r: number, seed = 0): void {
  m.blob(c, x, y, z, r * 2, r * 1.9, r * 2, 1, 9);
  for (let i = 0; i < 3; i++) {
    const ring = m.torus(tone(c, i + 2), x, y, z, r * 0.98, r * 0.05);
    ring.rotation.set(0.5 + i * 0.9 + seed, i * 1.1, 0.3);
  }
}

function lamb(m: Kit, x: number, y0: number, z: number, s: number, yaw: number): void {
  const k = m.sub(x, y0, z, yaw);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    k.blob(
      tone(WOOL, i),
      Math.sin(a) * 0.045 * s,
      (0.075 + (i % 2) * 0.02) * s,
      Math.cos(a) * 0.045 * s - 0.01 * s,
      0.1 * s,
      0.09 * s,
      0.1 * s,
      0.9,
      6,
    );
  }
  k.blob(0x4b3f3a, 0, 0.11 * s, 0.085 * s, 0.07 * s, 0.075 * s, 0.07 * s, 0.9, 7);
  for (const sd of [-1, 1]) {
    k.blob(0x4b3f3a, sd * 0.05 * s, 0.125 * s, 0.075 * s, 0.045 * s, 0.025 * s, 0.03 * s, 0.9, 5);
    k.cyl(0x4b3f3a, sd * 0.03 * s, 0, 0.04 * s, 0.009 * s, 0.009 * s, 0.045 * s, 5);
    k.cyl(0x4b3f3a, sd * 0.03 * s, 0, -0.04 * s, 0.009 * s, 0.009 * s, 0.045 * s, 5);
  }
}

function owl(m: Kit, c: number, x: number, y0: number, z: number, s: number): void {
  m.blob(c, x, y0 + 0.075 * s, z, 0.13 * s, 0.15 * s, 0.1 * s, 0.8, 8);
  for (const sd of [-1, 1]) {
    m.blob(P.cream, x + sd * 0.028 * s, y0 + 0.1 * s, z + 0.042 * s, 0.05 * s, 0.05 * s, 0.014 * s, 1, 7);
    m.blob(P.ebony, x + sd * 0.028 * s, y0 + 0.1 * s, z + 0.05 * s, 0.022 * s, 0.022 * s, 0.01 * s, 1, 5);
    m.cube(tone(c, 3), x + sd * 0.045 * s, y0 + 0.14 * s, z, 0.02 * s, 0.03 * s, 0.02 * s);
  }
  m.cube(P.mustard, x, y0 + 0.085 * s, z + 0.055 * s, 0.018 * s, 0.025 * s, 0.014 * s);
  m.blob(tone(c, 4), x, y0 + 0.055 * s, z + 0.03 * s, 0.08 * s, 0.07 * s, 0.05 * s, 0.9, 6);
}

export const bingCraft: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const W = w - 0.14;
  const top = 0.78;
  const zc = back + 0.31;
  // sturdy birch trestles, deep apron and a pale oak top worn by years of paste and paper
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.16);
    for (const sz of [-1, 1]) m.rod(BIRCH, [x - s * 0.07, 0, zc + sz * 0.23], [x, top - 0.06, zc + sz * 0.17], 0.03, 7);
    m.slab(tone(BIRCH, 1), x, 0.12, zc, 0.05, 0.04, 0.52, 0.008);
    m.slab(tone(BIRCH, 2), x, top - 0.14, zc, 0.04, 0.12, 0.52, 0.008);
  }
  m.slab(tone(BIRCH, 1), 0, 0.15, zc, W - 0.3, 0.03, 0.05, 0.006);
  m.slab(tone(BIRCH, 3), 0, top - 0.19, zc + 0.24, W - 0.2, 0.15, 0.02, 0.006);
  m.slab(P.oak, 0, top - 0.06, zc, W, 0.06, 0.62, 0.012);
  // kraft cutting mat with paint blots
  m.slab(0x7e9a74, 0.08, top, zc + 0.05, 0.9, 0.008, 0.44, 0.002);
  for (let i = 0; i < 8; i++) {
    m.cube(
      [P.berry, P.mustard, P.teal, P.rust][i % 4]!,
      -0.3 + rnd(i) * 0.75,
      top + 0.008,
      zc - 0.08 + rnd(i + 4) * 0.26,
      0.03 + rnd(i + 2) * 0.03,
      0.002,
      0.03,
    );
  }
  // splashback pegboard along the wall
  const bz = back + 0.02;
  m.slab(0x5e7f72, 0, top + 0.0, bz, W, 0.62, 0.03, 0.01);
  m.slab(BIRCH, 0, top + 0.62, bz + 0.005, W + 0.04, 0.04, 0.05, 0.01);
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 3; j++)
      m.cube(0x3d5a50, -W / 2 + 0.15 + i * ((W - 0.3) / 6), top + 0.14 + j * 0.18, bz + 0.018, 0.016, 0.016, 0.004);
  // hanging things: scissors, ribbon spools and masking tape
  for (let i = 0; i < 3; i++) {
    const x = -W / 2 + 0.25 + i * 0.1;
    m.cube(P.brass, x, top + 0.46, bz + 0.03, 0.01, 0.014, 0.03);
  }
  m.bar(P.iron, [-0.8, top + 0.35, bz + 0.04], [-0.78, top + 0.5, bz + 0.04], 0.018, 0.006);
  m.bar(P.iron, [-0.74, top + 0.35, bz + 0.04], [-0.78, top + 0.5, bz + 0.04], 0.018, 0.006);
  m.torus(P.berry, -0.8, top + 0.33, bz + 0.04, 0.025, 0.006);
  m.torus(P.berry, -0.74, top + 0.33, bz + 0.04, 0.025, 0.006);
  const spools = [P.berry, P.mustard, P.teal, P.cream, P.rust];
  for (let i = 0; i < 5; i++) {
    const x = -0.4 + i * 0.17;
    m.cube(P.brass, x, top + 0.43, bz + 0.03, 0.01, 0.02, 0.05);
    m.lay(tone(spools[i]!, 1), x, top + 0.44, bz + 0.065, 0.045, 0.06, 'z', 12);
    m.lay(P.walnut, x, top + 0.44, bz + 0.065, 0.014, 0.08, 'z', 6);
  }
  for (let i = 0; i < 3; i++) {
    const x = 0.55 + i * 0.16;
    m.cube(P.brass, x, top + 0.46, bz + 0.03, 0.01, 0.014, 0.03);
    m.torus([P.mustard, P.teal, P.cream][i]!, x, top + 0.44, bz + 0.05, 0.045, 0.018);
  }
  // paper chain loops drooping between the nails
  const chain: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    chain.push([-0.85 + t * 1.7, top + 0.585 - Math.sin(t * Math.PI) * 0.09, bz + 0.06]);
  }
  for (let i = 0; i < chain.length; i++) {
    const r = m.torus(
      [P.berry, P.mustard, P.teal, P.cream][i % 4]!,
      chain[i]![0],
      chain[i]![1],
      chain[i]![2],
      0.026,
      0.008,
    );
    r.rotation.y = i % 2 ? Math.PI / 2 : 0;
  }
  // paper roll on a stand (kept below the lamp bracket)
  const rx = W / 2 - 0.2;
  for (const sx of [-1, 1]) m.slab(BIRCH, rx + sx * 0.26, top, zc - 0.17, 0.03, 0.4, 0.1, 0.008);
  m.lay(P.walnut, rx, top + 0.32, zc - 0.17, 0.012, 0.56, 'x', 6);
  m.lay(0xe6d6b8, rx, top + 0.32, zc - 0.17, 0.065, 0.46, 'x', 14);
  m.slab(0xe6d6b8, rx, top + 0.26, zc - 0.1, 0.46, 0.006, 0.2, 0.002).rotation.x = -0.15;
  // paint pot caddy, jar of brushes, felt stack and yarn
  m.slab(P.oakDark, -0.5, top, zc + 0.05, 0.36, 0.03, 0.2, 0.006);
  for (let i = 0; i < 3; i++) {
    m.cyl(P.cream, -0.62 + i * 0.12, top + 0.03, zc + 0.05, 0.045, 0.04, 0.07, 10);
    m.cyl([P.berry, P.mustard, P.teal][i]!, -0.62 + i * 0.12, top + 0.095, zc + 0.05, 0.036, 0.036, 0.008, 10);
  }
  m.cyl(0xa3735a, -0.2, top, zc - 0.1, 0.045, 0.05, 0.12, 10);
  for (let i = 0; i < 6; i++)
    m.rod(
      P.walnut,
      [-0.2, top + 0.1, zc - 0.1],
      [-0.2 + Math.sin(i * 1.05) * 0.04, top + 0.27 + (i % 2) * 0.03, zc - 0.1 + Math.cos(i * 1.05) * 0.04],
      0.006,
      5,
    );
  for (let i = 0; i < 5; i++)
    m.blob(
      [P.berry, P.mustard, P.teal, 0xd88f7a, P.sage][i]!,
      -0.2 + Math.sin(i * 1.26) * 0.04,
      top + 0.29 + (i % 2) * 0.03,
      zc - 0.1 + Math.cos(i * 1.26) * 0.04,
      0.018,
      0.04,
      0.012,
      1,
      5,
    );
  let fy = top;
  const felts = [P.berry, P.mustard, P.teal, P.sage, P.rose];
  for (let i = 0; i < 5; i++) {
    m.cube(tone(felts[i]!, 2), 0.4 + rnd(i) * 0.02, fy, zc + 0.08, 0.3, 0.012, 0.22).rotation.y =
      (rnd(i + 3) - 0.5) * 0.3;
    fy += 0.012;
  }
  m.cyl(P.cream, 0.15, top, zc + 0.18, 0.035, 0.035, 0.045, 10);
  m.cyl(0xb8b190, 0.15, top + 0.045, zc + 0.18, 0.03, 0.03, 0.01, 10);
  mug(m, P.sage, 0.0, top, zc + 0.2, 0.9, 0.6);
  m.bar(P.iron, [0.18, top + 0.008, zc + 0.22], [0.3, top + 0.008, zc + 0.21], 0.012, 0.006);
  // under the table: knitting basket with balls of wool and a tall bucket of rolled paper
  basket(m, 0xb68f58, -0.5, 0.2, zc + 0.02, 0.14, 0.19, true);
  const wools = [P.rust, P.mustard, P.teal, P.berry];
  for (let i = 0; i < 4; i++)
    yarn(
      m,
      wools[i]!,
      -0.5 + Math.sin(i * 1.5) * 0.06,
      0.4 + (i % 2) * 0.04,
      zc + 0.02 + Math.cos(i * 1.5) * 0.05,
      0.06,
      i,
    );
  m.tube(
    P.mustard,
    [
      [-0.45, 0.42, zc + 0.05],
      [-0.3, 0.3, zc + 0.2],
      [-0.1, 0.0, zc + 0.24],
      [0.05, 0.0, zc + 0.15],
    ],
    0.005,
    12,
    4,
  );
  m.cyl(P.rust, 0.5, 0.0, zc - 0.1, 0.1, 0.1, 0.34, 12);
  for (let i = 0; i < 6; i++)
    m.lay(tone(P.kraft, i), 0.5 + (i - 2.5) * 0.026, 0.4, zc - 0.1, 0.022, 0.26, 'z', 8).rotation.set(
      Math.PI / 2 + (i - 2.5) * 0.04,
      0,
      (i - 2.5) * 0.07,
    );
  if (winter) {
    holly(m, 0.0, top + 0.001, zc + 0.12, 1.3, 0.3);
    for (let i = 0; i < 5; i++)
      m.flat(
        i % 2 ? P.cream : P.berry,
        [
          [0, 0.04],
          [0.012, 0.012],
          [0.04, 0.0],
          [0.012, -0.012],
          [0, -0.04],
          [-0.012, -0.012],
          [-0.04, 0],
          [-0.012, 0.012],
        ],
        0.004,
        -0.75 + i * 0.35,
        top + 0.3 + (i % 2) * 0.1,
        bz + 0.04,
      );
  }
  void v;
};

export const bingArmchair: Maker = (m, _w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const body = [P.rust, P.teal, P.mustard, 0x7b5d84][v % 4]!;
  const zc = back + 0.4;
  // peg legs
  for (const x of [-0.3, 0.3])
    for (const z of [back + 0.08, back + 0.7]) {
      const l = m.cyl(BIRCH, x, 0, z, 0.022, 0.034, 0.2, 8);
      l.rotation.z = -Math.sign(x) * 0.08;
    }
  m.slab(tone(BIRCH, 2), 0, 0.17, zc, 0.78, 0.04, 0.76, 0.008);
  // knitted body: base, plump seat, wings and arms
  m.slab(tone(body, 1), 0, 0.2, zc, 0.8, 0.16, 0.78, 0.014);
  m.pillow(tone(body, 3), 0, 0.4, zc + 0.06, 0.6, 0.22, 0.58, 12);
  m.pillow(tone(body, 2), 0, 0.62, back + 0.1, 0.78, 0.5, 0.2, 14).rotation.x = -0.1;
  for (const s of [-1, 1]) {
    m.pillow(tone(body, 1), s * 0.37, 0.52, zc + 0.0, 0.18, 0.52, 0.74, 12);
    m.lay(tone(body, 4), s * 0.37, 0.72, zc, 0.095, 0.72, 'z', 12);
    // wing at the back
    const wing = m.pillow(tone(body, 0), s * 0.34, 0.62, back + 0.18, 0.2, 0.46, 0.28, 12);
    wing.rotation.set(-0.05, -s * 0.3, s * 0.06);
  }
  // cable-knit panels: pairs of twisting strands up the back, in oatmeal wool
  for (let c = 0; c < 4; c++) {
    const bx = -0.27 + c * 0.18;
    for (const ph of [0, Math.PI]) {
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push([bx + Math.sin(t * 6.3 + ph + c) * 0.028, 0.5 + t * 0.34, back + 0.205 - t * 0.012]);
      }
      m.tube(tone(WOOL, c + (ph ? 2 : 0)), pts, 0.016, 12, 4);
    }
  }
  for (let i = 0; i < 9; i++)
    m.cube(tone(WOOL, i), -0.3 + i * 0.075, 0.28, zc + 0.395, 0.06, 0.1, 0.012).rotation.z = i % 2 ? 0.2 : -0.2;
  // arm bobbles and a chunky striped blanket over the left arm
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      m.blob(WOOL, s * 0.37, 0.76 + (i % 2) * 0.0, zc + 0.35 - i * 0.0 + 0.0, 0.02, 0.02, 0.02, 1, 5);
  const bl = m.sub(-0.37, 0.8, zc);
  for (let i = 0; i < 4; i++)
    bl.slab([P.mustard, P.cream, P.teal, P.cream][i]!, 0, 0, -0.26 + i * 0.13, 0.22, 0.03, 0.125, 0.008);
  for (let i = 0; i < 4; i++)
    m.slab(
      [P.mustard, P.cream, P.teal, P.cream][i]!,
      -0.49,
      0.54,
      zc - 0.26 + i * 0.13 + 0.0,
      0.025,
      0.3,
      0.125,
      0.008,
    );
  for (let i = 0; i < 12; i++) m.cube(P.cream, -0.502, 0.38, zc - 0.28 + i * 0.045, 0.012, 0.07, 0.014);
  m.pillow(P.mustard, 0.08, 0.6, zc - 0.07, 0.3, 0.3, 0.12, 12).rotation.set(-0.3, 0.2, 0.1);
  for (let i = 0; i < 3; i++) m.blob(P.cream, 0.08 + (i - 1) * 0.07, 0.64, zc - 0.015, 0.05, 0.05, 0.016, 1, 6);
  if (winter) holly(m, 0.37, 0.86, zc + 0.15, 1.2, 0.4);
};

export const bingBeanbag: Maker = (m, _w, _h, v, winter) => {
  const c = [MOSS, 0x8a5a3c, 0x3f6070, 0x9a7a3d][v % 4]!;
  // squashed, slumped bag in ribbed corduroy: a plump back, a sat-in dip and slack folds
  m.blob(tone(c, 1), 0, 0.22, 0.02, 0.94, 0.44, 0.94, 0.62, 20);
  m.blob(tone(c, 3), 0.02, 0.36, -0.2, 0.78, 0.5, 0.5, 0.62, 16);
  m.blob(tone(c, 0), 0, 0.37, 0.12, 0.5, 0.1, 0.46, 0.8, 12);
  m.blob(tone(c, 2), -0.28, 0.3, 0.22, 0.3, 0.26, 0.34, 0.7, 10);
  m.blob(tone(c, 4), 0.3, 0.28, 0.24, 0.3, 0.24, 0.3, 0.7, 10);
  // corduroy wale lines and panel seams
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const pts: [number, number, number][] = [];
    for (let t = 0; t <= 6; t++) {
      const k = t / 6;
      const r = 0.2 + Math.sin(k * Math.PI * 0.95) * 0.3;
      pts.push([Math.sin(a) * r, 0.04 + Math.sin(k * 1.4) * 0.34, Math.cos(a) * r]);
    }
    m.tube(tone(c, 4), pts, 0.006, 8, 4);
  }
  // loop handle and a brass popper
  m.tube(
    tone(c, 3),
    [
      [0.3, 0.45, -0.22],
      [0.36, 0.55, -0.26],
      [0.42, 0.45, -0.3],
    ],
    0.02,
    8,
    5,
  );
  m.cyl(P.brass, 0.0, 0.38, 0.4, 0.014, 0.014, 0.01, 8);
  // knitted cushion and a mug tucked beside it
  const pil = m.sub(-0.15, 0.4, -0.2);
  pil.rotation.set(-0.5, 0.4, 0);
  pil.pillow(P.mustard, 0, 0, 0, 0.3, 0.1, 0.28, 10);
  for (let i = 0; i < 5; i++) pil.cube(WOOL, -0.1 + i * 0.05, 0.05, 0, 0.014, 0.004, 0.26);
  if (winter) holly(m, 0.3, 0.47, 0.1, 1.1, 0.5);
};

function cubby(
  m: Kit,
  x: number,
  y0: number,
  z: number,
  w: number,
  h: number,
  d: number,
  i: number,
  kind: number,
): void {
  const back = [P.sage, P.mustard, 0xb77a58, P.sky, P.rose][i % 5]!;
  m.slab(tone(back, 1), x, y0, z - d / 2 + 0.01, w, h, 0.012, 0.003);
  const c = tone(back, 4);
  const sz = Math.min(w, h);
  switch (kind % 6) {
    case 0:
      basket(m, 0xb5905a, x, y0, z, sz * 0.3, h * 0.6, false);
      yarn(m, P.berry, x - 0.04, y0 + h * 0.7, z, 0.05, i);
      yarn(m, P.teal, x + 0.05, y0 + h * 0.68, z + 0.02, 0.045, i + 2);
      break;
    case 1:
      pile(m, x, y0, z, 4, w * 0.7, i);
      m.blob(0x4b3f3a, x + 0.12, y0 + 0.09, z + 0.04, 0.12, 0.14, 0.1, 0.9, 7);
      break;
    case 2:
      lamb(m, x, y0, z + 0.02, 1.6, 0.3);
      break;
    case 3: {
      const b = [P.berry, P.mustard, P.teal, P.cream];
      for (let k = 0; k < 6; k++) {
        const bl = m.slab(
          tone(b[k % 4]!, k),
          x - 0.1 + (k % 3) * 0.09,
          y0 + Math.floor(k / 3) * 0.075,
          z + 0.02,
          0.07,
          0.07,
          0.07,
          0.006,
        );
        bl.rotation.y = k * 0.4;
      }
      break;
    }
    case 4:
      owl(m, tone(P.rust, i), x - 0.07, y0, z, 1.5);
      owl(m, tone(P.teal, i), x + 0.1, y0, z + 0.02, 1.2);
      break;
    default:
      m.cyl(c, x - 0.08, y0, z, 0.06, 0.06, 0.13, 10);
      for (let k = 0; k < 4; k++)
        m.rod(P.walnut, [x - 0.08, y0 + 0.12, z], [x - 0.08 + (k - 1.5) * 0.03, y0 + 0.26, z], 0.007, 5);
      m.slab(P.mustard, x + 0.1, y0, z + 0.04, 0.14, 0.05, 0.1, 0.006);
      m.slab(P.teal, x + 0.1, y0 + 0.05, z + 0.04, 0.12, 0.05, 0.09, 0.006);
  }
}

export const bingShelf: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const d = 0.34;
  const zc = back + d / 2;
  const t = 0.03;
  // Three low columns stay under the window sill (0.86); two tall ones climb beyond the curtain, like steps.
  const lows = [-0.74, -0.34, 0.06];
  const talls = [0.43, 0.78];
  const base = 0.06;
  const chLow = 0.37,
    chTall = 0.4;
  let n = 0;
  for (const x of lows) {
    for (let r = 0; r < 2; r++) cubby(m, x, base + r * (chLow + t), zc, 0.4 - t, chLow - 0.01, d, n++, n + v);
    m.slab(tone(BIRCH, 2), x, base + 2 * (chLow + t) - t, zc, 0.4 + t, t, d, 0.006);
  }
  for (const x of talls) {
    for (let r = 0; r < 4; r++) cubby(m, x, base + r * (chTall + t), zc, 0.35 - t, chTall - 0.01, d, n++, n + v);
    for (let r = 1; r <= 4; r++) m.slab(tone(BIRCH, r), x, base + r * (chTall + t) - t, zc, 0.35 + t, t, d, 0.006);
  }
  const lowTop = base + 2 * (chLow + t);
  const tallTop = base + 4 * (chTall + t);
  for (const x of [-0.94, -0.54, -0.14, 0.255])
    m.slab(tone(BIRCH, 3), x, 0, zc, t, x > 0.2 ? tallTop : lowTop, d, 0.006);
  for (const x of [0.6, 0.955]) m.slab(tone(BIRCH, 1), x, 0, zc, t, tallTop, d, 0.006);
  m.slab(tone(BIRCH, 0), -0.34, 0.0, zc, 1.2, base, d, 0.008);
  m.slab(tone(BIRCH, 0), 0.6, 0.0, zc, 0.7, base, d, 0.008);
  // things on top, forward of the window sill
  const tz = zc + 0.07;
  const fz = zc + 0.12;
  potted(m, -0.74, lowTop, fz, 0.7, 0x6a8a58, P.terracotta);
  m.blob(P.berry, -0.3, lowTop + 0.1, fz, 0.16, 0.2, 0.14, 0.85, 9);
  m.cube(P.cream, -0.3, lowTop + 0.165, fz + 0.07, 0.03, 0.03, 0.006);
  lamb(m, 0.06, lowTop, fz, 1.3, 0.3);
  lamb(m, 0.43, tallTop, tz, 1.4, -0.3);
  owl(m, P.mustard, 0.8, tallTop, tz, 1.4);
  if (winter) {
    holly(m, 0.6, tallTop, tz + 0.05, 1.3, 0.6);
    m.tube(
      P.berry,
      [
        [-0.95, lowTop - 0.01, zc + 0.18],
        [-0.6, lowTop - 0.07, zc + 0.19],
        [-0.2, lowTop - 0.01, zc + 0.18],
      ],
      0.008,
      10,
      4,
    );
  }
  void w;
};

function potted(m: Kit, x: number, y0: number, z: number, s: number, leafCol: number, potCol: number): void {
  m.turn(
    potCol,
    x,
    y0,
    z,
    [
      [0.07 * s, 0],
      [0.09 * s, 0.02 * s],
      [0.11 * s, 0.16 * s],
      [0.085 * s, 0.17 * s],
    ],
    12,
  );
  m.turn(
    P.mud,
    x,
    y0 + 0.15 * s,
    z,
    [
      [0.09 * s, 0],
      [0.09 * s, 0.01],
    ],
    10,
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    m.rod(
      tone(leafCol, i),
      [x, y0 + 0.15 * s, z],
      [x + Math.sin(a) * 0.1 * s, y0 + (0.3 + (i % 3) * 0.08) * s, z + Math.cos(a) * 0.1 * s],
      0.01,
      5,
    );
    m.blob(
      tone(leafCol, i + 1),
      x + Math.sin(a) * 0.1 * s,
      y0 + (0.32 + (i % 3) * 0.08) * s,
      z + Math.cos(a) * 0.1 * s,
      0.06 * s,
      0.14 * s,
      0.05 * s,
      0.9,
      6,
    );
  }
}

export const bingSnack: Maker = (m, _w, _h, _v, winter) => {
  // a low round tea table and two toadstool stools, like a picnic
  const top = 0.5;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    m.rod(
      BIRCH,
      [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2 + 0.08],
      [Math.sin(a) * 0.12, top - 0.04, Math.cos(a) * 0.12 + 0.08],
      0.025,
      7,
    );
  }
  m.cyl(BIRCH, 0, top - 0.06, 0.08, 0.31, 0.31, 0.06, 20);
  m.cyl(tone(P.sage, 3), 0, top, 0.08, 0.3, 0.3, 0.012, 20);
  m.torus(P.cream, 0, top + 0.01, 0.08, 0.3, 0.008).rotation.x = Math.PI / 2;
  // plate of carrots, a dip bowl and a beaker of milk
  plate(m, P.cream, -0.03, top + 0.012, 0.08, 0.15, P.sage);
  for (let i = 0; i < 6; i++)
    carrot(
      m,
      -0.07 + (i % 3) * 0.04,
      top + 0.04 + Math.floor(i / 3) * 0.035,
      0.1 + (i - 2.5) * 0.015,
      0.9 + (i - 2.5) * 0.15 + (i % 2) * 0.5,
    );
  m.cyl(0xb8a46b, 0.16, top + 0.012, 0.0, 0.05, 0.045, 0.05, 12);
  m.cyl(0xd3b87a, 0.16, top + 0.058, 0.0, 0.04, 0.04, 0.004, 12);
  mug(m, 0x6f93a8, -0.17, top + 0.012, 0.0, 1.0, 1.5);
  m.cyl(P.cream, -0.17, top + 0.07, 0.0, 0.034, 0.034, 0.004, 10);
  m.slab(P.berry, 0.12, top + 0.012, 0.2, 0.12, 0.006, 0.1, 0.002).rotation.y = 0.5;
  for (const [sx, sz, yaw] of [
    [-0.35, -0.3, 0.3],
    [0.33, -0.32, -0.4],
  ] as const) {
    m.cyl(BIRCH, sx, 0, sz, 0.05, 0.04, 0.2, 10);
    m.turn(
      P.berry,
      sx,
      0.2,
      sz,
      [
        [0.13, 0],
        [0.15, 0.015],
        [0.1, 0.06],
        [0.05, 0.085],
        [0.001, 0.09],
      ],
      14,
    );
    for (let i = 0; i < 6; i++)
      m.blob(
        P.cream,
        sx + Math.cos(i * 2.1 + yaw) * 0.06,
        0.255 + (i % 2) * 0.01,
        sz + Math.sin(i * 2.1 + yaw) * 0.06,
        0.035,
        0.012,
        0.035,
        1,
        5,
      );
  }
  if (winter) holly(m, 0.2, top + 0.012, 0.22, 1.0, 1);
};

export const bingSunflower: Maker = (m, _w, h, v, winter) => {
  const z = -h / 2 + 0.58;
  // a big terracotta pot with a banded rim, and a very tall sunflower leaning to the light
  m.turn(
    P.terracotta,
    0,
    0,
    z,
    [
      [0.14, 0],
      [0.17, 0.02],
      [0.2, 0.3],
      [0.225, 0.32],
      [0.225, 0.37],
      [0.2, 0.37],
    ],
    16,
  );
  m.turn(
    P.clay,
    0,
    0.36,
    z,
    [
      [0.2, 0],
      [0.2, 0.01],
    ],
    14,
  );
  m.turn(
    P.mud,
    0,
    0.35,
    z,
    [
      [0.19, 0],
      [0.19, 0.01],
    ],
    12,
  );
  const stem: [number, number, number][] = [
    [0, 0.36, z],
    [0.02, 0.7, z + 0.03],
    [0.03, 1.05, z + 0.08],
    [0.0, 1.32, z + 0.16],
  ];
  m.tube(0x58723d, stem, 0.026, 14, 7);
  for (let i = 0; i < 6; i++) {
    const y = 0.5 + i * 0.13;
    const a = i * 2.2 + v;
    const l = m.leaf(tone(P.leaf, i), 0.02, y, z + 0.03 + y * 0.06, 0.28 - i * 0.015, 0.2, a, 0.25 + 0.1 * (i % 2));
    l.rotation.z = 0.1;
  }
  // flower head facing +Z: seeds, ray petals in two rings, sepals
  const hy = 1.34,
    hz = z + 0.2;
  m.disc(0x4c321f, 0, hy, hz, 0.15, 0.05, 22).rotation.x = Math.PI / 2 - 0.2;
  const seeds = m.sub(0, hy, hz);
  seeds.rotation.x = -0.2;
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 8 + r * 5; i++) {
      const a = (i * Math.PI * 2) / (8 + r * 5) + r;
      const rr = 0.02 + r * 0.04;
      seeds.blob(
        r % 2 ? 0x2d1d12 : 0x6a4a2a,
        Math.cos(a) * rr,
        Math.sin(a) * rr,
        0.03 + r * 0.004,
        0.03,
        0.03,
        0.016,
        1,
        5,
      );
    }
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI * 2) / 14 + r * 0.22;
      const p = seeds.blob(
        tone(P.gold, i + r * 2),
        Math.cos(a) * (0.19 + r * 0.01),
        Math.sin(a) * (0.19 + r * 0.01),
        0.012 - r * 0.006,
        0.07,
        0.15,
        0.012,
        0.9,
        6,
      );
      p.rotation.z = a - Math.PI / 2;
    }
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10;
    const s = seeds.leaf(P.leafDeep, Math.cos(a) * 0.12, Math.sin(a) * 0.12, -0.04, 0.1, 0.05, 0, 1);
    s.rotation.set(0, 0, a - Math.PI / 2);
  }
  if (winter) {
    holly(m, 0.16, 0.38, z + 0.1, 1.2, 0.3);
    m.tube(
      P.gold,
      [
        [-0.2, 0.3, z + 0.18],
        [-0.1, 0.5, z + 0.25],
        [0.0, 0.6, z + 0.2],
      ],
      0.007,
      8,
      4,
    );
  }
};
