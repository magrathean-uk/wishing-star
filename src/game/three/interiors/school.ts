import { star } from '../decoration.ts';
import { bookRow, holly, type Maker, P, rnd, stroke, tone } from './kit.ts';
import { mug, pile } from './parts.ts';

const OAK = 0xa27248;
const IRON = 0x2f2b2d;
const SLATE = 0x2c433e;
const GREENLEATHER = 0x2f5a46;

export const blackboard: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const W = w - 0.14;
  const z = back + 0.1;
  const top = 1.52;
  // a big framed slate on two stout posts, chalk tray, duster and chalk, covered in the morning's lesson
  for (const s of [-1, 1]) {
    m.slab(tone(OAK, 1), s * (W / 2 - 0.05), 0, z, 0.1, top, 0.12, 0.014);
    m.slab(tone(OAK, 3), s * (W / 2 - 0.05), 0, z + 0.08, 0.16, 0.07, 0.32, 0.012);
    m.cube(P.brassHi, s * (W / 2 - 0.05), top - 0.14, z + 0.062, 0.03, 0.03, 0.006);
  }
  m.slab(tone(OAK, 0), 0, 0.5, z, W - 0.1, 1.0, 0.06, 0.018);
  m.slab(SLATE, 0, 0.56, z + 0.034, W - 0.26, 0.86, 0.012, 0.004);
  // ghosts of earlier lessons: faint smears
  for (let i = 0; i < 7; i++)
    m.slab(
      tone(0x4f6a62, i),
      -0.6 + rnd(i) * 1.2,
      0.7 + rnd(i + 3) * 0.7,
      z + 0.041,
      0.16 + rnd(i + 8) * 0.2,
      0.002,
      0.04,
      0.001,
    ).rotation.set(0, 0, rnd(i + 5) - 0.5);
  // tray
  m.slab(tone(OAK, 4), 0, 0.46, z + 0.12, W - 0.1, 0.035, 0.14, 0.008);
  m.cube(tone(OAK, 2), 0, 0.495, z + 0.19, W - 0.1, 0.045, 0.014);
  for (let i = 0; i < 6; i++)
    m.lay(
      [P.chalk, P.rose, P.mustard, P.chalk, 0xa9c8d8, P.chalk][i]!,
      -0.5 + i * 0.04,
      0.505,
      z + 0.13,
      0.009,
      0.07,
      'x',
      6,
    ).rotation.set(0, (i - 2.5) * 0.15, Math.PI / 2);
  m.slab(0x6a5a3a, 0.55, 0.495, z + 0.12, 0.16, 0.05, 0.06, 0.008);
  m.slab(0xd8d0bc, 0.55, 0.545, z + 0.12, 0.16, 0.02, 0.06, 0.004);
  // the lesson: letters, a sum, a drawing of a sun and a house, and a star for good work
  stroke(m, 'ABC', P.chalk, -0.55, 1.26, z + 0.042, 0.2, 0.014);
  stroke(m, 'DE', P.chalk, -0.05, 1.26, z + 0.042, 0.2, 0.014);
  stroke(m, '1+2=3', 0xf1d77a, -0.5, 0.86, z + 0.042, 0.17, 0.012);
  stroke(m, '4+1=5', 0xf0ece0, -0.5, 0.64, z + 0.042, 0.14, 0.01);
  // sun
  const sun: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++)
    sun.push([0.55 + Math.cos((i / 14) * Math.PI * 2) * 0.1, 1.28 + Math.sin((i / 14) * Math.PI * 2) * 0.1, z + 0.043]);
  m.tube(0xf1d77a, sun, 0.006, 20, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    m.bar(
      0xf1d77a,
      [0.55 + Math.cos(a) * 0.13, 1.28 + Math.sin(a) * 0.13, z + 0.043],
      [0.55 + Math.cos(a) * 0.19, 1.28 + Math.sin(a) * 0.19, z + 0.043],
      0.008,
      0.004,
    );
  }
  // house
  const hx = 0.35,
    hy = 0.62;
  m.bar(P.chalk, [hx, hy, z + 0.043], [hx + 0.24, hy, z + 0.043], 0.008, 0.004);
  m.bar(P.chalk, [hx, hy, z + 0.043], [hx, hy + 0.2, z + 0.043], 0.008, 0.004);
  m.bar(P.chalk, [hx + 0.24, hy, z + 0.043], [hx + 0.24, hy + 0.2, z + 0.043], 0.008, 0.004);
  m.bar(P.chalk, [hx - 0.03, hy + 0.2, z + 0.043], [hx + 0.12, hy + 0.34, z + 0.043], 0.008, 0.004);
  m.bar(P.chalk, [hx + 0.27, hy + 0.2, z + 0.043], [hx + 0.12, hy + 0.34, z + 0.043], 0.008, 0.004);
  m.bar(P.rose, [hx + 0.09, hy, z + 0.043], [hx + 0.09, hy + 0.12, z + 0.043], 0.008, 0.004);
  m.bar(P.rose, [hx + 0.17, hy, z + 0.043], [hx + 0.17, hy + 0.12, z + 0.043], 0.008, 0.004);
  m.bar(P.rose, [hx + 0.09, hy + 0.12, z + 0.043], [hx + 0.17, hy + 0.12, z + 0.043], 0.008, 0.004);
  const st = star(0xf1d77a, 0.07, 5, false);
  st.position.set(0.72, 0.82, z + 0.042);
  st.scale.set(1, 1, 0.3);
  m.add(st);
  // a rolled map hanging above on brass hooks
  m.lay(0xc9b78a, 0, top + 0.0, z + 0.07, 0.04, W - 0.2, 'x', 12);
  for (const s of [-1, 1])
    m.cyl(P.brassHi, s * (W / 2 - 0.1), top - 0.04, z + 0.07, 0.03, 0.03, 0.08, 8).rotation.z = Math.PI / 2;
  void v;
  if (winter) {
    // chalk snowflakes and a paper chain across the top of the frame
    for (let i = 0; i < 3; i++) {
      const fx = -0.8 + i * 0.1;
      for (let k = 0; k < 3; k++)
        m.bar(
          P.chalk,
          [fx + Math.cos(k * 1.047) * 0.04, 0.5 + 0.6 + Math.sin(k * 1.047) * 0.04, z + 0.043],
          [fx - Math.cos(k * 1.047) * 0.04, 1.1 - Math.sin(k * 1.047) * 0.04 + 0.0, z + 0.043],
          0.005,
          0.003,
        );
    }
    holly(m, W / 2 - 0.15, 0.54, z + 0.14, 1.2, 0.3);
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      m.torus(
        [P.berry, P.pineGreen, P.cream][i % 3]!,
        -W / 2 + 0.2 + t * (W - 0.4),
        top - 0.1 - Math.sin(t * Math.PI) * 0.07,
        z + 0.1,
        0.03,
        0.008,
      ).rotation.y = i % 2 ? 1.57 : 0;
    }
  }
};

export const schoolDesk: Maker = (m, w, h, v, winter) => {
  const W = w - 0.14;
  const hx = W / 2;
  const zd = -0.1;
  const deskD = 0.5;
  const hDesk = 0.74;
  // cast-iron end frames: scrolled legs joined to the bench seat, with gold line detail
  for (const s of [-1, 1]) {
    const x = s * (hx - 0.05);
    m.slab(IRON, x, 0.0, zd - 0.2, 0.05, 0.1, 0.1, 0.008);
    m.slab(IRON, x, 0.0, 0.38, 0.05, 0.08, 0.1, 0.008);
    m.rod(IRON, [x, 0.08, zd - 0.2], [x, hDesk - 0.04, zd - 0.2], 0.028, 8);
    m.rod(IRON, [x, 0.06, 0.38], [x, 0.4, 0.38], 0.024, 8);
    m.slab(IRON, x, 0.4, 0.04, 0.045, 0.05, 0.7, 0.008);
    m.rod(IRON, [x, 0.4, zd - 0.2], [x, 0.14, zd + 0.04], 0.016, 6);
    m.rod(IRON, [x, 0.14, zd + 0.04], [x, 0.14, 0.34], 0.016, 6);
    // scroll
    m.torus(IRON, x, 0.24, zd + 0.12, 0.07, 0.014, Math.PI * 1.6).rotation.y = Math.PI / 2;
    m.torus(IRON, x, 0.55, zd - 0.12, 0.04, 0.012, Math.PI * 1.5).rotation.y = Math.PI / 2;
    m.cyl(P.brassHi, x, 0.55, zd - 0.2, 0.034, 0.034, 0.01, 8);
    m.cyl(P.brass, x, hDesk - 0.04, zd - 0.2, 0.032, 0.032, 0.014, 8);
  }
  // the sloping desk lid with pencil groove, inkwell holes and a lip
  const lid = m.slab(tone(OAK, 2), 0, 0, 0, W, 0.04, deskD, 0.012);
  lid.position.set(0, hDesk, zd);
  lid.rotation.x = 0.11;
  m.slab(tone(OAK, 4), 0, hDesk - 0.01, zd + deskD / 2 + 0.0, W, 0.05, 0.05, 0.01);
  m.slab(tone(OAK, 1), 0, hDesk + 0.0, zd - deskD / 2 + 0.0, W, 0.09, 0.05, 0.01);
  // grained planks
  for (let i = 1; i < 5; i++)
    m.cube(tone(OAK, i), 0, hDesk + 0.025, zd + (i - 2.5) * 0.1, W - 0.04, 0.002, 0.003).rotation.x = 0.11;
  // book shelf beneath the lid with books and a slate
  m.slab(tone(OAK, 0), 0, 0.5, zd - 0.0, W - 0.2, 0.025, deskD - 0.1, 0.006);
  m.slab(tone(OAK, 3), 0, 0.5, zd - deskD / 2 + 0.08, W - 0.2, 0.15, 0.015, 0.004);
  bookRow(m, 0, 0.525, zd - 0.12, W - 0.3, 0.17, 0.2, v + 2);
  // ink wells (brass lidded) and pens
  for (const s of [-1, 1]) {
    const ix = s * 0.4;
    m.cyl(P.brassHi, ix, hDesk + 0.0 + 0.045, zd - 0.12, 0.04, 0.042, 0.02, 12);
    m.cyl(P.ebony, ix, hDesk + 0.062, zd - 0.12, 0.028, 0.028, 0.004, 10);
    m.cube(P.cream, ix + 0.07, hDesk + 0.058, zd - 0.05, 0.004, 0.004, 0.16).rotation.y = 0.05;
    m.blob(0x2a4a8a, ix - 0.07, hDesk + 0.056, zd - 0.06, 0.03, 0.006, 0.03, 1, 6);
  }
  // an open exercise book, a slate with chalk, and an apple for teacher
  const b1 = m.sub(-0.4, hDesk + 0.062, zd + 0.06);
  b1.rotation.set(0.11, 0.1, 0);
  b1.slab(0x7a5a38, 0, 0, 0, 0.26, 0.02, 0.19, 0.004);
  b1.cube(P.paper, -0.06, 0.02, 0, 0.12, 0.004, 0.17);
  b1.cube(P.paper, 0.065, 0.02, 0, 0.12, 0.004, 0.17);
  for (let i = 0; i < 5; i++) {
    b1.cube(0x3a4a7a, -0.06, 0.023, -0.06 + i * 0.03, 0.09, 0.0015, 0.002);
    b1.cube(0x3a4a7a, 0.065, 0.023, -0.06 + i * 0.03, 0.09 - (i % 2) * 0.03, 0.0015, 0.002);
  }
  const sl = m.sub(0.38, hDesk + 0.062, zd + 0.06);
  sl.rotation.set(0.11, -0.15, 0);
  sl.slab(P.walnut, 0, 0, 0, 0.2, 0.014, 0.16, 0.004);
  sl.cube(SLATE, 0, 0.012, 0, 0.17, 0.004, 0.13);
  sl.cube(P.chalk, -0.03, 0.016, -0.0, 0.05, 0.002, 0.003);
  sl.lay(P.chalk, 0.06, 0.02, 0.04, 0.006, 0.04, 'z', 5);
  m.blob(P.apple, 0.05, hDesk + 0.1, zd + 0.15, 0.07, 0.065, 0.07, 0.8, 8);
  m.cube(P.walnut, 0.05, hDesk + 0.137, zd + 0.15, 0.005, 0.02, 0.005);
  m.leaf(P.leaf, 0.052, hDesk + 0.14, zd + 0.15, 0.04, 0.025, 0.6, 0.4);
  // the bench: planked seat with rounded edge, worn dish and a scarf
  m.slab(tone(OAK, 3), 0, 0.4, 0.38, W - 0.08, 0.05, 0.26, 0.018);
  for (let i = 0; i < 3; i++) m.cube(tone(OAK, i), 0, 0.452, 0.38 - 0.08 + i * 0.08, W - 0.12, 0.002, 0.003);
  m.slab(IRON, 0, 0.36, 0.38, W - 0.2, 0.025, 0.05, 0.006);
  void h;
  if (winter) {
    // a long woollen scarf left on the bench
    m.slab(P.berry, -0.35, 0.452, 0.38, 0.6, 0.025, 0.1, 0.008);
    for (let i = 0; i < 6; i++) m.cube(P.cream, -0.62 + i * 0.1, 0.466, 0.38, 0.03, 0.002, 0.1);
    for (let i = 0; i < 5; i++) m.cube(P.berry, -0.66, 0.44, 0.34 + i * 0.02, 0.04, 0.02, 0.008);
    holly(m, 0.5, hDesk + 0.062, zd + 0.1, 1.0, 0.3);
  }
};

export const coatPegs: Maker = (m, _w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const z = back + 0.06;
  const W = 0.86;
  // oak peg rail with turned pegs, a shelf above for hats and lunch boxes, a coat bench below
  m.slab(tone(OAK, 1), 0, 1.06, z, W, 0.14, 0.05, 0.014);
  m.slab(tone(OAK, 3), 0, 0.5, z, W, 1.6, 0.03, 0.01);
  for (const s of [-1, 1]) m.slab(tone(OAK, 2), s * (W / 2 - 0.02), 0.0, z + 0.02, 0.05, 1.76, 0.08, 0.012);
  m.slab(tone(OAK, 4), 0, 1.74, z + 0.1, W + 0.06, 0.04, 0.24, 0.01);
  m.cube(tone(OAK, 2), 0, 1.78, z + 0.22, W + 0.06, 0.07, 0.014);
  const pegX = [-0.3, 0, 0.3];
  for (const px of pegX) {
    m.turn(
      tone(OAK, 3),
      px,
      1.1,
      z + 0.025,
      [
        [0.016, 0],
        [0.018, 0.04],
        [0.012, 0.09],
        [0.022, 0.12],
        [0.028, 0.14],
      ],
      8,
    ).rotation.x = Math.PI / 2;
    m.cyl(tone(OAK, 3), px, 1.1, z + 0.17, 0.028, 0.028, 0.01, 8).rotation.x = Math.PI / 2;
  }
  // hanging coats: duffle coat with toggles, a rain mac, and a cape; plus hats and a satchel
  const coat = (x: number, c: number, len: number, trim: number, sw: number) => {
    const g = m.sub(x, 1.06, z + 0.17);
    g.blob(tone(c, 1), 0, -len / 2, 0.015, 0.26, len, 0.09, 0.8, 10);
    g.blob(tone(c, 3), 0, -len * 0.22, 0.0, 0.3, len * 0.55, 0.1, 0.7, 10);
    g.blob(tone(c, 2), 0, 0.02, 0.0, 0.18, 0.12, 0.1, 0.9, 8);
    for (const s of [-1, 1]) {
      const arm = g.blob(tone(c, 4), s * 0.16, -len * 0.38, 0.02, 0.08, len * 0.6, 0.08, 0.8, 8);
      arm.rotation.z = s * 0.05;
    }
    for (let i = 0; i < 3; i++) g.cube(trim, 0, -0.11 - i * 0.12, 0.062, 0.02 + sw * 0.0, 0.045, 0.012);
    g.cube(P.ebony, 0, -len * 0.35, 0.062, 0.003, len * 0.7, 0.003);
    g.cube(tone(trim, 3), 0, 0.0, 0.05, 0.16, 0.025, 0.06);
  };
  coat(-0.3, P.berry, 0.62, 0xd8c8a0, 1);
  coat(0.0, 0xc7a23d, 0.55, 0x2e3a2e, 1);
  coat(0.3, P.pineGreen, 0.68, 0xd8c8a0, 1);
  // scarf and woolly hat on the end peg, satchel on the shelf bracket
  m.tube(
    P.mustard,
    [
      [-0.3, 1.12, z + 0.2],
      [-0.33, 0.9, z + 0.25],
      [-0.31, 0.7, z + 0.24],
    ],
    0.03,
    12,
    6,
  );
  for (let i = 0; i < 4; i++) m.cube(P.cream, -0.325 + (i % 2) * 0.005, 0.95 - i * 0.07, z + 0.27, 0.07, 0.012, 0.015);
  m.blob(0x546a7a, 0.3, 1.24, z + 0.24, 0.17, 0.14, 0.17, 0.8, 10);
  m.blob(P.berry, 0.3, 1.31, z + 0.24, 0.06, 0.06, 0.06, 1, 7);
  m.torus(tone(0x546a7a, 4), 0.3, 1.17, z + 0.24, 0.075, 0.025).rotation.x = Math.PI / 2;
  // shelf: caps, a lunch tin and a stack of readers
  for (let i = 0; i < 3; i++)
    m.blob([P.berry, 0x546a7a, P.mustard][i]!, -0.28 + i * 0.1, 1.82, z + 0.1, 0.14, 0.06, 0.14, 0.8, 8);
  m.slab(0x6c8a76, 0.15, 1.78, z + 0.1, 0.2, 0.1, 0.14, 0.01);
  m.cube(P.brass, 0.15, 1.865, z + 0.1, 0.05, 0.01, 0.02);
  pile(m, 0.32, 1.78, z + 0.1, 3, 0.18, v);
  // boot bench below with a pair of wellies
  m.slab(tone(OAK, 0), 0, 0.28, z + 0.2, W, 0.045, 0.28, 0.012);
  for (const s of [-1, 1]) m.slab(tone(OAK, 3), s * (W / 2 - 0.05), 0.0, z + 0.2, 0.06, 0.28, 0.26, 0.01);
  m.slab(tone(OAK, 1), 0, 0.14, z + 0.2, W - 0.1, 0.03, 0.24, 0.008);
  for (const [bx, c] of [
    [-0.18, P.berry],
    [0.02, P.pineGreen],
  ] as const) {
    m.blob(c, bx, 0.38, z + 0.25, 0.1, 0.12, 0.2, 0.75, 9);
    m.cyl(c, bx, 0.3, z + 0.2, 0.05, 0.055, 0.24, 10);
    m.cyl(tone(c, 3), bx, 0.54, z + 0.2, 0.06, 0.07, 0.04, 10);
  }
  m.blob(P.mud, -0.18, 0.15, z + 0.3, 0.1, 0.03, 0.1, 0.9, 6);
  m.blob(0x546a7a, 0.28, 0.35, z + 0.22, 0.16, 0.1, 0.16, 0.8, 8);
  if (winter) {
    m.tube(
      P.pineGreen,
      [
        [-0.4, 1.74, z + 0.22],
        [-0.2, 1.68, z + 0.22],
        [0, 1.74, z + 0.22],
        [0.2, 1.68, z + 0.22],
        [0.4, 1.74, z + 0.22],
      ],
      0.02,
      16,
      6,
    );
    for (let i = 0; i < 5; i++)
      m.blob(i % 2 ? P.berry : P.gold, -0.4 + i * 0.2, 1.7 - (i % 2) * 0.01, z + 0.24, 0.04, 0.04, 0.04, 1, 5);
    for (let i = 0; i < 4; i++)
      m.blob(P.snow, -0.3 + i * 0.07, 0.13, z + 0.28 + (i % 2) * 0.05, 0.05, 0.02, 0.04, 1, 5);
  }
};

export const teacherDesk: Maker = (m, _w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const z = back + 0.33;
  const top = 0.8;
  // a big pedestal desk: two stacks of drawers either side of a knee well, green leather top and brass handles
  m.slab(tone(OAK, 1), -0.31, 0.0, z, 0.3, top - 0.06, 0.62, 0.014);
  m.slab(tone(OAK, 2), 0.31, 0.0, z, 0.3, top - 0.06, 0.62, 0.014);
  m.slab(tone(OAK, 0), 0, 0.3, z - 0.28, 0.4, 0.44, 0.03, 0.008);
  for (let i = 0; i < 4; i++) {
    const y = 0.06 + i * 0.17;
    m.slab(tone(OAK, 3 + (i % 2)), 0.31, y, z + 0.318, 0.27, 0.15, 0.02, 0.006);
    m.slab(tone(OAK, 4), 0.31, y + 0.02, z + 0.33, 0.2, 0.11, 0.008, 0.004);
    m.cyl(P.brassHi, 0.31, y + 0.075, z + 0.345, 0.014, 0.014, 0.016, 8).rotation.x = Math.PI / 2;
  }
  m.slab(tone(OAK, 3), -0.31, 0.06, z + 0.318, 0.27, 0.66, 0.02, 0.006);
  m.slab(tone(OAK, 4), -0.31, 0.12, z + 0.33, 0.2, 0.54, 0.008, 0.004);
  m.cyl(P.brassHi, -0.31, 0.5, z + 0.345, 0.014, 0.014, 0.016, 8).rotation.x = Math.PI / 2;
  m.slab(tone(OAK, 4), 0, top - 0.06, z + 0.01, 0.94, 0.06, 0.7, 0.016);
  m.slab(GREENLEATHER, 0, top, z + 0.02, 0.76, 0.008, 0.52, 0.002);
  m.cube(P.brass, 0, top + 0.004, z + 0.02, 0.76, 0.002, 0.004).position.z = z + 0.28;
  m.cube(P.brass, 0, top + 0.004, z + 0.02, 0.76, 0.002, 0.004).position.z = z - 0.24;
  // globe on a turned stand (set forward of the window sill), brass hand bell, register, inkstand, apple
  const gx = -0.22,
    gz = z + 0.16;
  m.turn(
    P.walnut,
    gx,
    top,
    gz,
    [
      [0.07, 0],
      [0.075, 0.01],
      [0.03, 0.04],
      [0.02, 0.1],
    ],
    12,
  );
  m.torus(P.brassHi, gx, top + 0.22, gz, 0.115, 0.008).rotation.y = 0.5;
  m.blob(0x5b86a0, gx, top + 0.22, gz, 0.22, 0.22, 0.22, 1, 18);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    m.blob(
      [0x6f8a52, 0xb8a05e][i % 2]!,
      gx + Math.sin(a) * 0.07,
      top + 0.22 + Math.cos(a * 1.7) * 0.07,
      gz + Math.cos(a) * 0.07 + 0.02,
      0.07,
      0.06,
      0.05,
      0.8,
      6,
    );
  }
  m.cyl(P.brassHi, gx, top + 0.1, gz, 0.012, 0.012, 0.03, 6);
  m.turn(
    P.brassHi,
    0.22,
    top,
    z + 0.2,
    [
      [0.04, 0],
      [0.048, 0.014],
      [0.036, 0.03],
      [0.028, 0.045],
      [0.004, 0.05],
    ],
    14,
  );
  m.blob(P.walnut, 0.22, top + 0.06, z + 0.2, 0.02, 0.02, 0.02, 1, 6);
  // register book and pen
  m.slab(0x6a2a2a, 0.02, top, z + 0.02, 0.22, 0.03, 0.3, 0.006).rotation.y = 0.15;
  m.slab(P.paper, 0.02, top + 0.02, z + 0.02, 0.2, 0.012, 0.28, 0.003).rotation.y = 0.15;
  m.cube(P.cream, 0.1, top + 0.036, z + 0.14, 0.2, 0.008, 0.01).rotation.y = 0.3;
  m.slab(tone(OAK, 3), 0.3, top, z - 0.02, 0.2, 0.025, 0.12, 0.006);
  for (const s of [-1, 1]) m.cyl(P.iron, 0.3 + s * 0.05, top + 0.025, z - 0.02, 0.028, 0.025, 0.04, 8);
  m.rod(P.cream, [0.25, top + 0.06, z - 0.02], [0.2, top + 0.16, z - 0.06], 0.005, 4);
  m.blob(P.apple, 0.26, top + 0.045, z + 0.24, 0.07, 0.065, 0.07, 0.8, 8);
  m.leaf(P.leaf, 0.262, top + 0.08, z + 0.24, 0.04, 0.025, 0.2, 0.4);
  m.cube(P.walnut, 0.26, top + 0.08, z + 0.24, 0.005, 0.02, 0.005);
  mug(m, 0xdfe6e6, -0.4, top, z - 0.18, 0.9, 0.8);
  void v;
  if (winter) {
    holly(m, 0.0, top + 0.01, z + 0.25, 1.1, 0.3);
    m.blob(P.snow, 0.4, top + 0.01, z + 0.2, 0.04, 0.02, 0.04, 1, 5);
  }
};
