import { bow, holly, type Kit, type Maker, P, rnd, stroke, tone } from './kit.ts';
import { mug, stack } from './parts.ts';

const POST_RED = 0x9d2f2d;
const OAK = 0x9a6a3e;
const GREEN = 0x2f5a46;
const KRAFT = 0xb88e5a;
const BRASS = P.brass;

/** A scatter of letters: cream envelopes, some with a red stamp and a wax seal. */
function letter(m: Kit, x: number, y: number, z: number, yaw: number, seed: number, tilt = 0): void {
  const k = m.sub(x, y, z, yaw);
  k.rotation.x = tilt;
  const c = [P.paper, 0xe8d6a8, 0xd8c8a0, 0xcfd8cc][seed % 4]!;
  k.cube(tone(c, seed), 0, 0, 0, 0.13, 0.008, 0.2);
  k.cube(tone(c, seed + 2), 0, 0.0045, 0.005, 0.1, 0.002, 0.07);
  k.cube(seed % 2 ? P.berry : 0x2f5a7a, 0.045, 0.005, -0.075, 0.025, 0.002, 0.03);
  if (seed % 3 === 0) k.blob(P.berry, 0, 0.006, 0.03, 0.025, 0.008, 0.025, 1, 6);
}

export const pigeonHoles: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const d = 0.34;
  const z = back + d / 2;
  const W = w - 0.1;
  const tw = 0.76;
  const tx = -W / 2 + tw / 2;
  // tall sorting cabinet on the left: carved cornice, 4 x 8 pigeonholes with brass label frames
  const top = 2.1;
  m.slab(tone(OAK, 1), tx, 0.0, z + 0.015, tw + 0.04, 0.12, d + 0.03, 0.018);
  for (const s of [-1, 1]) m.slab(tone(OAK, 2), tx + s * (tw / 2 - 0.025), 0.12, z, 0.05, top - 0.12, d, 0.012);
  m.slab(tone(0x2a2320, 0), tx, 0.12, back + 0.02, tw - 0.06, top - 0.16, 0.02, 0.004);
  const cols = 3,
    rows = 8;
  const cw = (tw - 0.1) / cols,
    ch = (top - 0.22) / rows;
  for (let r = 0; r <= rows; r++)
    m.slab(tone(OAK, 3 + (r % 2)), tx, 0.12 + r * ch - 0.012, z, tw - 0.08, 0.024, d - 0.02, 0.006);
  for (let c = 1; c < cols; c++)
    m.slab(tone(OAK, c), tx - tw / 2 + 0.05 + c * cw, 0.12, z, 0.02, rows * ch, d - 0.02, 0.005);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const hx = tx - tw / 2 + 0.05 + (c + 0.5) * cw;
      const hy = 0.12 + r * ch;
      const n = r * cols + c;
      // brass label holder with a paper tag
      m.cube(tone(BRASS, n), hx, hy + 0.012, z + d / 2 - 0.004, cw - 0.05, 0.026, 0.006);
      m.cube(P.paper, hx, hy + 0.014, z + d / 2 + 0.0, cw - 0.07, 0.016, 0.003);
      // letters stuffed in at all angles
      const k = (n * 7 + v) % 5;
      for (let i = 0; i < k; i++) {
        const l = m.cube(
          tone([P.paper, 0xe8d6a8, 0xcfd8cc][(i + n) % 3]!, i + n),
          hx + (rnd(n * 3 + i) - 0.5) * 0.03,
          hy + 0.04 + i * 0.012,
          z + 0.02,
          cw - 0.07,
          0.07 + (i % 2) * 0.02,
          0.18,
        );
        l.rotation.z = (rnd(n + i * 5) - 0.5) * 0.2;
      }
      if (n % 5 === 2) m.cube(P.berry, hx + 0.02, hy + 0.12, z + 0.1, 0.03, 0.012, 0.012);
    }
  // cornice with a pediment and a clock
  m.slab(tone(OAK, 4), tx, top, z + 0.02, tw + 0.1, 0.06, d + 0.04, 0.014);
  m.slab(tone(OAK, 0), tx, top + 0.06, z + 0.03, tw - 0.1, 0.05, d - 0.1, 0.012);
  m.flat(
    tone(OAK, 2),
    [
      [-tw / 2 + 0.05, 0],
      [tw / 2 - 0.05, 0],
      [0, 0.17],
    ],
    0.07,
    tx,
    top + 0.11,
    z + 0.04,
  );
  m.disc(P.cream, tx, top + 0.16, z + 0.08, 0.065, 0.012, 20);
  m.torus(BRASS, tx, top + 0.16, z + 0.086, 0.066, 0.008);
  m.cube(P.ebony, tx, top + 0.178, z + 0.09, 0.006, 0.04, 0.003);
  m.cube(P.ebony, tx + 0.015, top + 0.16, z + 0.09, 0.03, 0.006, 0.003).rotation.z = 0.4;
  for (let i = 0; i < 12; i++)
    m.cube(
      P.ebony,
      tx + Math.sin(i * 0.5236) * 0.056,
      top + 0.16 + Math.cos(i * 0.5236) * 0.056,
      z + 0.09,
      0.004,
      0.006,
      0.002,
    );
  // right: a low sloping sorting desk with its own pigeonholes behind, a green leather top and a banker's lamp
  const dx = W / 2 - 0.575;
  const dw = 1.1;
  m.slab(tone(OAK, 0), dx, 0.0, z + 0.03, dw, 0.66, d + 0.04, 0.016);
  for (let i = 0; i < 2; i++) {
    m.slab(tone(OAK, 2 + i), dx - dw / 4 + i * (dw / 2), 0.06, z + d / 2 + 0.07, dw / 2 - 0.05, 0.5, 0.016, 0.006);
    m.slab(tone(0x3b2a22, i), dx - dw / 4 + i * (dw / 2), 0.12, z + d / 2 + 0.08, dw / 2 - 0.14, 0.38, 0.006, 0.003);
    m.cyl(BRASS, dx - dw / 4 + i * (dw / 2), 0.5, z + d / 2 + 0.09, 0.016, 0.016, 0.02, 8).rotation.x = Math.PI / 2;
  }
  const sl = m.slab(tone(OAK, 3), dx, 0.0, 0.0, dw + 0.04, 0.04, d + 0.18, 0.012);
  sl.position.set(dx, 0.7, z + 0.04);
  sl.rotation.x = 0.1;
  const lt = m.slab(GREEN, dx, 0.0, 0.0, dw - 0.1, 0.008, d + 0.02, 0.003);
  lt.position.set(dx, 0.725, z + 0.04);
  lt.rotation.x = 0.1;
  m.cube(BRASS, dx, 0.7, z + 0.04 - 0.09, dw - 0.1, 0.004, 0.004).rotation.x = 0;
  // low letter rack on the desk: five slots with sorted post
  for (let i = 0; i < 6; i++) m.cube(tone(OAK, i), dx - 0.3 + i * 0.12, 0.73, z + 0.0, 0.018, 0.09, 0.14);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++)
      m.cube(tone(P.paper, i + j), dx - 0.24 + i * 0.12, 0.76 + j * 0.0, z + 0.0 + (j - 1) * 0.04, 0.09, 0.07, 0.012);
  // ink well and a blotter, in front of the sill
  m.slab(tone(P.paper, 3), dx - 0.1, 0.735, z + 0.12, 0.22, 0.01, 0.15, 0.002).rotation.x = 0.1;
  m.turn(
    P.iron,
    dx + 0.28,
    0.73,
    z + 0.14,
    [
      [0.03, 0],
      [0.04, 0.01],
      [0.038, 0.04],
      [0.02, 0.05],
    ],
    10,
  );
  m.rod(P.cream, [dx + 0.28, 0.78, z + 0.14], [dx + 0.36, 0.9, z + 0.18], 0.004, 4);
  letter(m, dx - 0.1, 0.745, z + 0.13, 0.3, 2);
  stack(m, P.paper, dx + 0.0, 0.745, z + 0.14, 0.1, 0.15, 3, 0.2);
  if (winter) {
    holly(m, tx, top + 0.01, z + 0.15, 1.5, 0.2);
    m.tube(
      P.pineGreen,
      [
        [tx - tw / 2, top + 0.0, z + d / 2 + 0.05],
        [tx, top - 0.06, z + d / 2 + 0.06],
        [tx + tw / 2, top + 0.0, z + d / 2 + 0.05],
      ],
      0.02,
      16,
      6,
    );
    for (let i = 0; i < 5; i++)
      m.blob(
        i % 2 ? P.berry : P.gold,
        tx - tw / 2 + 0.12 + i * 0.18,
        top - 0.04 - Math.sin((i / 4) * Math.PI) * 0.05,
        z + d / 2 + 0.06,
        0.04,
        0.04,
        0.04,
        1,
        5,
      );
  }
};

export const postParcel: Maker = (m, _w, _h, v, winter) => {
  const z = 0;
  const paper = [KRAFT, 0xa8946a, 0xc29a62, 0xb08a60][v % 4]!;
  // a large parcel wrapped in kraft paper with folded corners, tied with twine and sealed with wax
  m.slab(tone(paper, 1), 0, 0.0, z, 0.7, 0.42, 0.54, 0.028);
  m.slab(tone(paper, 3), 0, 0.41, z, 0.64, 0.02, 0.5, 0.012);
  // folded flap lines
  m.cube(tone(paper, 0), 0, 0.432, z - 0.12, 0.62, 0.003, 0.004);
  m.cube(tone(paper, 0), 0, 0.432, z + 0.12, 0.62, 0.003, 0.004);
  m.cube(tone(paper, 4), 0, Math.LOG10E, z, 0.62, 0.002, 0.2);
  for (let i = 0; i < 4; i++)
    m.cube(tone(paper, 4), 0.352, 0.1 + i * 0.1, z + 0.12, 0.004, 0.003, 0.2).rotation.y = 0.2;
  // twine crossed over the top and down the front
  const tw = 0xd9c9a0;
  m.cube(tw, 0.0, 0.438, z, 0.012, 0.004, 0.55);
  m.cube(tw, 0.0, 0.438, z, 0.72, 0.004, 0.012);
  m.cube(tw, 0.0, 0.2, z + 0.274, 0.012, 0.44, 0.004);
  m.cube(tw, 0.356, 0.2, z, 0.004, 0.44, 0.012);
  m.cube(tw, 0.0, 0.14, z + 0.272, 0.7, 0.012, 0.004);
  m.blob(tw, 0.0, 0.445, z, 0.05, 0.03, 0.05, 1, 6);
  m.tube(
    tw,
    [
      [0.0, 0.445, z],
      [0.06, 0.47, z + 0.05],
      [0.1, 0.44, z + 0.1],
    ],
    0.005,
    8,
    4,
  );
  m.tube(
    tw,
    [
      [0.0, 0.445, z],
      [-0.06, 0.48, z + 0.03],
      [-0.1, 0.44, z + 0.08],
    ],
    0.005,
    8,
    4,
  );
  // wax seal with a posthorn stamp, a label, stamps and an 'AIR' band
  m.blob(P.berry, 0.0, 0.446, z + 0.0, 0.07, 0.02, 0.07, 1, 10);
  m.tube(
    P.cream,
    [
      [-0.02, 0.456, z + 0.01],
      [0.0, 0.46, z + 0.02],
      [0.02, 0.456, z + 0.01],
    ],
    0.004,
    6,
    4,
  );
  m.slab(P.paper, -0.12, 0.2, z + 0.278, 0.24, 0.18, 0.004, 0.002).rotation.z = 0.03;
  stroke(m, 'AIR', P.berry, -0.12, 0.22, z + 0.283, 0.05, 0.005);
  m.cube(0x2e4a6a, -0.12, 0.2, z + 0.283, 0.17, 0.006, 0.003);
  m.cube(P.ebony, -0.12, 0.18, z + 0.283, 0.17, 0.004, 0.003);
  for (let i = 0; i < 3; i++)
    m.slab(
      [P.berry, 0x2e5a7a, P.mustard][i]!,
      0.16 + (i % 2) * 0.06,
      0.22 + Math.floor(i / 2) * 0.07 - 0.02,
      z + 0.278,
      0.05,
      0.06,
      0.004,
      0.002,
    );
  m.cube(P.berry, 0.0, 0.04, z + 0.275, 0.7, 0.05, 0.003);
  for (let i = 0; i < 9; i++) m.cube(P.cream, -0.3 + i * 0.075, 0.04, z + 0.277, 0.03, 0.012, 0.002).rotation.z = 0.7;
  // a smaller parcel on top, tied with a ribbon
  const sm = m.sub(0.12, 0.43, z - 0.02);
  sm.rotation.y = 0.35;
  sm.slab(0xd3c6aa, 0, 0, 0, 0.3, 0.18, 0.24, 0.016);
  sm.cube(P.berry, 0, 0.0, 0, 0.04, 0.182, 0.242);
  sm.cube(P.berry, 0, 0.0, 0, 0.302, 0.182, 0.04);
  bow(sm, P.berry, 0, 0.2, 0.0, 1.3);
  if (winter) holly(m, -0.2, 0.44, z + 0.14, 1.2, 0.4);
};

export const postBag: Maker = (m, _w, h, v, winter) => {
  const z = -h / 2 + 0.46;
  // a canvas mail sack, slumped and creased, with the drawstring top rolled over and a leather strap
  const can = [0xb8a47a, 0x9d9072, 0xc2ad82, 0xa49470][v % 4]!;
  m.blob(tone(can, 2), 0, 0.28, z, 0.62, 0.56, 0.54, 0.65, 14);
  m.blob(tone(can, 3), -0.1, 0.34, z + 0.06, 0.4, 0.44, 0.38, 0.7, 10);
  m.blob(tone(can, 1), 0.12, 0.2, z + 0.12, 0.36, 0.32, 0.3, 0.7, 10);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    m.tube(
      tone(can, 0),
      [
        [Math.sin(a) * 0.1, 0.12, Math.cos(a) * 0.12 + z],
        [Math.sin(a) * 0.2, 0.3, Math.cos(a) * 0.22 + z],
        [Math.sin(a) * 0.12, 0.5, Math.cos(a) * 0.14 + z],
      ],
      0.006,
      8,
      4,
    );
  }
  // the neck, bound with cord
  m.turn(
    tone(can, 4),
    0,
    0.52,
    z,
    [
      [0.1, 0],
      [0.12, 0.02],
      [0.09, 0.07],
      [0.12, 0.13],
      [0.15, 0.18],
      [0.1, 0.19],
    ],
    12,
  );
  m.torus(0x6a4b2e, 0, 0.58, z, 0.095, 0.014).rotation.x = Math.PI / 2;
  m.tube(
    0x6a4b2e,
    [
      [0.09, 0.58, z],
      [0.16, 0.54, z + 0.06],
      [0.18, 0.44, z + 0.08],
    ],
    0.006,
    8,
    4,
  );
  m.tube(
    0x6a4b2e,
    [
      [0.07, 0.58, z + 0.06],
      [0.1, 0.46, z + 0.12],
      [0.08, 0.4, z + 0.12],
    ],
    0.006,
    8,
    4,
  );
  // leather strap and brass buckle round the belly
  m.torus(0x5b3a26, 0, 0.3, z, 0.29, 0.02).rotation.x = Math.PI / 2;
  m.cube(BRASS, 0.0, 0.3, z + 0.29, 0.05, 0.05, 0.012);
  m.cube(0x3e2a1d, 0.0, 0.3, z + 0.296, 0.03, 0.03, 0.006);
  // stencilled posthorn and 'POST' lettering in post-office red
  m.blob(POST_RED, 0.0, 0.42, z + 0.255, 0.2, 0.18, 0.02, 1, 8).scale.set(1, 1, 0.2);
  m.tube(
    P.cream,
    [
      [-0.04, 0.4, z + 0.266],
      [-0.02, 0.44, z + 0.268],
      [0.03, 0.44, z + 0.268],
      [0.05, 0.4, z + 0.266],
    ],
    0.008,
    8,
    4,
  );
  stroke(m, 'POST', POST_RED, 0.0, 0.2, z + 0.27, 0.075, 0.009);
  // brass tag and a few letters spilled on the floor
  m.disc(BRASS, 0.2, 0.18, z + 0.27, 0.03, 0.006, 12);
  letter(m, 0.26, 0.004, z + 0.32, 0.4, 1);
  letter(m, 0.14, 0.004, z + 0.36, -0.5, 2);
  letter(m, -0.22, 0.004, z + 0.3, 0.9, 3);
  if (winter) holly(m, -0.25, 0.3, z + 0.28, 1.2, 0.2);
};

export const postCounter: Maker = (m, w, h, v, winter) => {
  const W = w - 0.1,
    hx = W / 2;
  const z = 0.0;
  const D = 0.62;
  const top = 0.98;
  // long oak counter: raised-panel front, brass kick, green leather inlay and a marble-edged ledge
  m.slab(P.ebony, 0, 0.0, z, W - 0.04, 0.09, D - 0.06, 0.01);
  m.slab(tone(OAK, 1), 0, 0.09, z, W, top - 0.14, D, 0.016);
  const panels = 6;
  const pw = (W - 0.1) / panels;
  for (let i = 0; i < panels; i++) {
    const cx = -hx + 0.05 + (i + 0.5) * pw;
    m.slab(tone(OAK, 2 + (i % 2)), cx, 0.14, z + D / 2 + 0.008, pw - 0.06, top - 0.24, 0.02, 0.008);
    m.slab(tone(OAK, 4), cx, 0.2, z + D / 2 + 0.02, pw - 0.18, top - 0.36, 0.01, 0.005);
    m.cyl(BRASS, cx, top * 0.5 - 0.02, z + D / 2 + 0.032, 0.012, 0.012, 0.014, 8).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i <= panels; i++)
    m.slab(tone(OAK, 0), -hx + 0.05 + i * pw, 0.09, z + D / 2 + 0.005, 0.04, top - 0.14, 0.03, 0.01);
  m.cube(BRASS, 0, 0.05, z + D / 2 - 0.02, W - 0.04, 0.05, 0.006);
  m.slab(tone(OAK, 4), 0, top - 0.06, z + 0.02, W + 0.08, 0.06, D + 0.12, 0.014);
  m.slab(GREEN, 0, top, z + 0.1, W - 0.3, 0.008, D - 0.1, 0.002);
  m.cube(BRASS, 0, top + 0.003, z + 0.1, W - 0.3, 0.003, 0.006).position.z = z + 0.1 + (D - 0.1) / 2;
  // brass teller grille, an arch of bars over the middle and a pass-through
  const gx = 0.0;
  const gz = z - 0.2;
  const gw = 1.0;
  for (const s of [-1, 1])
    m.turn(
      BRASS,
      gx + s * (gw / 2),
      top,
      gz,
      [
        [0.03, 0],
        [0.032, 0.03],
        [0.02, 0.06],
        [0.016, 0.5],
        [0.025, 0.54],
        [0.02, 0.6],
      ],
      10,
    );
  const arc: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    arc.push([gx - Math.cos(a) * (gw / 2), top + 0.58 + Math.sin(a) * 0.14, gz]);
  }
  m.tube(BRASS, arc, 0.012, 20, 6);
  m.lay(BRASS, gx, top + 0.6, gz, 0.013, gw, 'x', 8);
  for (let i = 0; i < 17; i++) {
    const bx = gx - gw / 2 + 0.03 + i * ((gw - 0.06) / 16);
    m.rod(BRASS, [bx, top + 0.58, gz], [bx, top + 0.28, gz], 0.006, 5);
  }
  m.slab(tone(OAK, 3), gx, top + 0.22, gz, gw + 0.04, 0.06, 0.06, 0.01);
  // sign on the grille
  m.slab(P.cream, gx, top + 0.7, gz + 0.02, 0.4, 0.1, 0.012, 0.004);
  stroke(m, 'POST', POST_RED, gx, top + 0.725, gz + 0.03, 0.05, 0.006);
  // brass scales and weights
  const sx = -0.95;
  m.slab(tone(OAK, 2), sx, top, z + 0.1, 0.3, 0.025, 0.2, 0.006);
  m.turn(
    BRASS,
    sx,
    top + 0.02,
    z + 0.1,
    [
      [0.05, 0],
      [0.04, 0.03],
      [0.015, 0.06],
      [0.012, 0.2],
      [0.02, 0.22],
    ],
    10,
  );
  m.lay(BRASS, sx, top + 0.24, z + 0.1, 0.008, 0.36, 'x', 6);
  for (const s of [-1, 1]) {
    m.tube(
      BRASS,
      [
        [sx + s * 0.18, top + 0.24, z + 0.1],
        [sx + s * 0.18, top + 0.16, z + 0.1],
      ],
      0.004,
      4,
      4,
    );
    m.turn(
      BRASS,
      sx + s * 0.18,
      top + 0.04,
      z + 0.1,
      [
        [0.002, 0.12],
        [0.07, 0.115],
        [0.075, 0.12],
      ],
      14,
    );
    for (const q of [0, 2.1, 4.2])
      m.rod(
        BRASS,
        [sx + s * 0.18, top + 0.16, z + 0.1],
        [sx + s * 0.18 + Math.cos(q) * 0.07, top + 0.12, z + 0.1 + Math.sin(q) * 0.07],
        0.002,
        3,
      );
  }
  for (let i = 0; i < 4; i++)
    m.cyl(
      tone(BRASS, i),
      sx + 0.19 + i * 0.0,
      top + 0.16 + i * 0.012,
      z + 0.1,
      0.02 - i * 0.003,
      0.02 - i * 0.003,
      0.012,
      8,
    );
  letter(m, sx + 0.17, top + 0.16, z + 0.1, 0.2, 2);
  // desk bell, stamp rack and pad, string dispenser, hanging pen, letters
  const bx = 0.62;
  m.turn(
    BRASS,
    bx,
    top,
    z + 0.2,
    [
      [0.045, 0],
      [0.05, 0.015],
      [0.04, 0.03],
      [0.03, 0.045],
      [0.004, 0.05],
    ],
    14,
  );
  m.blob(BRASS, bx, top + 0.06, z + 0.2, 0.02, 0.02, 0.02, 1, 6);
  m.slab(0x2a3e5e, bx + 0.22, top, z + 0.2, 0.12, 0.03, 0.08, 0.008);
  m.slab(P.berry, bx + 0.22, top + 0.03, z + 0.2, 0.1, 0.006, 0.06, 0.002);
  for (let i = 0; i < 3; i++)
    m.rod(0x6a4b2e, [bx + 0.45 + i * 0.04, top, z + 0.2], [bx + 0.45 + i * 0.04, top + 0.09, z + 0.2], 0.012, 6);
  m.slab(tone(OAK, 1), bx + 0.5, top, z + 0.2, 0.18, 0.02, 0.1, 0.005);
  m.cyl(P.kraft, hx - 0.28, top, z + 0.05, 0.05, 0.05, 0.1, 10);
  m.tube(
    P.cream,
    [
      [hx - 0.28, top + 0.1, z + 0.05],
      [hx - 0.2, top + 0.18, z + 0.08],
      [hx - 0.14, top + 0.1, z + 0.12],
    ],
    0.004,
    8,
    4,
  );
  stack(m, P.paper, bx + 0.0, top, z - 0.12, 0.18, 0.12, 5, 0.1);
  letter(m, 0.4, top + 0.005, z + 0.0, -0.2, 3);
  letter(m, hx - 0.52, top + 0.005, z - 0.12, 0.4, 1);
  mug(m, P.cream, 0.95, top, z - 0.12, 1.0, 0.5);
  void v;
  void bow;
  void h;
  if (winter) {
    holly(m, -hx + 0.3, top + 0.0, z + 0.22, 1.3, 0.3);
    m.tube(
      P.pineGreen,
      [
        [gx - gw / 2, top + 0.6, gz + 0.03],
        [gx - gw / 4, top + 0.5, gz + 0.03],
        [gx, top + 0.56, gz + 0.03],
        [gx + gw / 4, top + 0.5, gz + 0.03],
        [gx + gw / 2, top + 0.6, gz + 0.03],
      ],
      0.022,
      18,
      6,
    );
    for (let i = 0; i < 6; i++)
      m.blob(
        i % 2 ? P.berry : P.gold,
        gx - gw / 2 + 0.1 + i * 0.16,
        top + 0.56 - Math.sin((i / 5) * Math.PI) * 0.06,
        gz + 0.05,
        0.04,
        0.04,
        0.04,
        1,
        5,
      );
  }
};

export const postNotices: Maker = (m, w, h, v, winter) => {
  const W = w - 0.14;
  const z = 0.0;
  const top = 1.78;
  // a double-sided notice board on two stout posts with a little pitched hood, covered in pinned papers
  for (const s of [-1, 1]) {
    m.slab(tone(OAK, 1), s * (W / 2 - 0.05), 0.0, z, 0.1, top - 0.1, 0.12, 0.016);
    m.slab(tone(OAK, 3), s * (W / 2 - 0.05), 0.0, z, 0.16, 0.08, 0.34, 0.012);
    m.blob(BRASS, s * (W / 2 - 0.05), top - 0.04, z, 0.08, 0.08, 0.08, 1, 8);
  }
  m.slab(tone(OAK, 2), 0, 0.82, z, W - 0.1, 0.06, 0.1, 0.012);
  m.slab(tone(OAK, 0), 0, 0.86, z, W, 0.9, 0.06, 0.02);
  m.slab(0xb08a5a, 0, 0.9, z + 0.034, W - 0.14, 0.82, 0.012, 0.004);
  // hood
  m.cube(tone(OAK, 4), 0, top - 0.02, z - 0.14, W + 0.06, 0.04, 0.3).rotation.x = 0.0;
  const roof = m.slab(tone(POST_RED, 0), 0, 0.0, 0.0, W + 0.1, 0.035, 0.4, 0.01);
  roof.position.set(0, top - 0.02, z + 0.02);
  roof.rotation.x = -0.16;
  m.cube(tone(POST_RED, 3), 0, top - 0.04, z + 0.22, W + 0.08, 0.04, 0.02);
  // pinned papers: parish notice, route map, rates chart, wanted-style poster, pinned letters and a calendar
  const pin = (x: number, y: number, c = P.berry) => m.blob(c, x, y, z + 0.056, 0.022, 0.022, 0.016, 1, 5);
  const paper = (x: number, y: number, ww: number, hh: number, c: number, rot: number, seed: number) => {
    const p = m.slab(tone(c, seed), x, y - hh / 2, z + 0.042 + (seed % 3) * 0.003, ww, hh, 0.004, 0.001);
    p.rotation.z = rot;
    p.position.y = y;
    pin(x, y + hh / 2 - 0.03);
    return p;
  };
  paper(-0.6, 1.3, 0.34, 0.44, P.paper, 0.03, 0);
  stroke(m, 'NEWS', P.ebony, -0.6, 1.4, z + 0.05, 0.07, 0.005);
  for (let i = 0; i < 5; i++)
    m.cube(P.ebony, -0.6, 1.3 - i * 0.04 + 0.04, z + 0.048, 0.24 - (i % 3) * 0.04, 0.008, 0.002);
  // a route map, hand-drawn in coloured ink
  paper(-0.1, 1.28, 0.5, 0.4, 0xd7c9a0, -0.02, 1);
  m.tube(
    0x5a8aa8,
    [
      [-0.32, 1.38, z + 0.05],
      [-0.22, 1.3, z + 0.05],
      [-0.12, 1.34, z + 0.05],
      [0.0, 1.22, z + 0.05],
      [0.08, 1.17, z + 0.05],
    ],
    0.004,
    14,
    3,
  );
  m.tube(
    P.berry,
    [
      [-0.3, 1.15, z + 0.05],
      [-0.16, 1.22, z + 0.05],
      [-0.04, 1.26, z + 0.05],
      [0.1, 1.32, z + 0.05],
    ],
    0.003,
    14,
    3,
  );
  for (const [px, py] of [
    [-0.22, 1.3],
    [-0.04, 1.26],
    [0.08, 1.17],
    [-0.3, 1.15],
    [0.1, 1.32],
  ] as const)
    m.blob(P.ebony, px, py, z + 0.052, 0.025, 0.025, 0.01, 1, 5);
  m.blob(0x6a9a56, -0.0, 1.25, z + 0.049, 0.14, 0.1, 0.004, 1, 6);
  // wanted-style poster
  paper(0.5, 1.28, 0.36, 0.48, 0xdcc89a, 0.04, 2);
  stroke(m, 'WANTED', P.ebony, 0.5, 1.44, z + 0.05, 0.05, 0.005);
  m.blob(P.ebony, 0.5, 1.28, z + 0.05, 0.14, 0.15, 0.003, 1, 8);
  m.blob(0xd9b996, 0.5, 1.28, z + 0.0515, 0.11, 0.12, 0.002, 1, 8);
  // lower row
  paper(-0.55, 1.0, 0.26, 0.3, 0xe8d6a8, -0.05, 3);
  paper(-0.2, 0.98, 0.32, 0.24, 0xcfd8cc, 0.02, 4);
  for (let i = 0; i < 4; i++) m.cube(P.ebony, -0.2, 1.04 - i * 0.04, z + 0.048, 0.24, 0.008, 0.002);
  paper(0.2, 1.02, 0.28, 0.32, 0xd8c8a0, 0.06, 5);
  paper(0.55, 0.98, 0.3, 0.26, P.paper, -0.03, 6);
  // letter-rate chart with a table of lines and stamps
  for (let i = 0; i < 5; i++) {
    m.cube(P.ebony, 0.2, 1.1 - i * 0.05, z + 0.048, 0.2, 0.004, 0.002);
    m.cube(0x2e4a6a, 0.12 + (i % 2) * 0.1, 1.08 - i * 0.05, z + 0.048, 0.03, 0.01, 0.002);
  }
  for (let i = 0; i < 6; i++)
    m.slab(
      [P.berry, 0x2e5a7a, P.mustard, 0x4f7a48][i % 4]!,
      0.4 + (i % 3) * 0.06,
      0.92 + Math.floor(i / 3) * 0.07,
      z + 0.05,
      0.05,
      0.06,
      0.003,
      0.001,
    );
  // twine criss-crossed across the lower corner, brass sign plate, and a little shelf for leaflets
  m.tube(
    0xd9c9a0,
    [
      [-0.74, 1.46, z + 0.057],
      [-0.5, 1.0, z + 0.057],
      [-0.28, 1.46, z + 0.057],
    ],
    0.003,
    10,
    3,
  );
  m.slab(tone(OAK, 3), 0, 0.72, z + 0.1, W - 0.3, 0.03, 0.16, 0.006);
  m.cube(OAK, 0, 0.74, z + 0.18, W - 0.3, 0.05, 0.012);
  for (let i = 0; i < 5; i++)
    m.cube(
      [P.cream, P.mustard, P.rose, 0xb6c8b0, P.cream][i]!,
      -0.5 + i * 0.25,
      0.8,
      z + 0.11,
      0.1,
      0.14,
      0.012,
    ).rotation.x = -0.1;
  // reverse side of the board: brown paper and a pinned flyer so it doesn't look blank from the wings
  m.slab(0xb08a5a, 0, 0.9, z - 0.034, W - 0.14, 0.82, 0.012, 0.004);
  m.slab(P.paper, 0.2, 1.2, z - 0.044, 0.3, 0.4, 0.004, 0.001);
  m.slab(0xe8d6a8, -0.3, 1.05, z - 0.044, 0.34, 0.3, 0.004, 0.001);
  // brass plaque
  m.slab(BRASS, 0, 0.5, z + 0.065, 0.46, 0.1, 0.012, 0.004);
  stroke(m, 'NOTICES', P.ebony, 0, 0.53, z + 0.074, 0.04, 0.004);
  void v;
  void h;
  if (winter) {
    holly(m, -W / 2 + 0.15, 1.58, z + 0.06, 1.4, 0.3);
    holly(m, W / 2 - 0.15, 0.66, z + 0.1, 1.2, 0.3);
    m.blob(P.snow, 0, top, z - 0.1, W * 0.9, 0.05, 0.22, 0.9, 12);
  }
};
