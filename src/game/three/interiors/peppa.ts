// Peppa's house: an English hill-top cottage. Berry velvet, duck-egg paint, gingham, blue-and-white china and turned
// legs; everything slightly muddy at the door.
import * as T from 'three';
import { bookRow, holly, type Kit, type Maker, P, rnd, tone } from './kit.ts';
import { apple, bowl, cupboard, jar, mug, plate, teapot } from './parts.ts';

const DUCK = 0x8eb0a4;
const CHINA = 0xdfe6e6;
const BLUE = 0x3a5f8a;

export const peppaSofa: Maker = (m, w, h, v, winter) => {
  const W = w - 0.1,
    hx = W / 2;
  const back = -h / 2 + 0.15;
  const velvet = [P.berry, 0x6f3a4a, 0x7b4a2d, 0x3e5e6e][v % 4]!;
  const zc = back + 0.36;
  // bun feet and a gathered skirt
  for (const x of [-hx + 0.1, hx - 0.1])
    for (const z of [back + 0.08, back + 0.72]) {
      m.turn(
        P.walnut,
        x,
        0,
        z,
        [
          [0.03, 0],
          [0.045, 0.02],
          [0.05, 0.05],
          [0.03, 0.09],
          [0.04, 0.11],
        ],
        10,
      );
    }
  m.slab(tone(velvet, 0), 0, 0.1, zc, W - 0.03, 0.2, 0.8, 0.012);
  for (let i = 0; i < 16; i++)
    m.cube(tone(velvet, i % 2 ? 4 : 1), -hx + 0.12 + (i * (W - 0.24)) / 15, 0.14, zc + 0.405, 0.1, 0.15, 0.015);
  // seat cushions with piping
  const iw = W - 0.5,
    cw = iw / 2;
  for (let i = 0; i < 2; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    m.pillow(tone(velvet, 3), x, 0.35, zc + 0.04, cw - 0.015, 0.22, 0.68, 12);
    m.cube(tone(velvet, 0), x, 0.455, zc + 0.375, cw - 0.07, 0.006, 0.008);
    m.cube(tone(velvet, 0), x, 0.3, zc + 0.385, cw - 0.04, 0.008, 0.008);
  }
  // button tufted back, diamond creases between the buttons
  m.slab(tone(velvet, 1), 0, 0.3, back + 0.07, W - 0.03, 0.46, 0.14, 0.012);
  const bw = W - 0.5;
  m.pillow(tone(velvet, 2), 0, 0.55, back + 0.14, bw, 0.5, 0.17, 14).rotation.x = -0.14;
  const cols = 6,
    rows = 2;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const bx = -bw / 2 + 0.16 + ((c + (r % 2) * 0.5) * (bw - 0.32)) / (cols - 0.5);
      const by = 0.46 + r * 0.2;
      if (r % 2 && c === cols - 1) continue;
      m.blob(tone(velvet, 0), bx, by, back + 0.235 - r * 0.012, 0.03, 0.03, 0.02, 1, 6);
      const cross = m.cube(
        tone(velvet, 0),
        bx + (bw - 0.32) / (cols - 0.5) / 2,
        by + 0.1,
        back + 0.228,
        0.003,
        0.16,
        0.004,
      );
      cross.rotation.z = 0.9;
      const cross2 = m.cube(
        tone(velvet, 0),
        bx + (bw - 0.32) / (cols - 0.5) / 2,
        by + 0.1,
        back + 0.228,
        0.003,
        0.16,
        0.004,
      );
      cross2.rotation.z = -0.9;
    }
  // rolled arms with a gathered rosette at the scroll
  for (const s of [-1, 1]) {
    const ax = s * (hx - 0.13);
    m.slab(tone(velvet, 1), ax, 0.2, zc + 0.02, 0.26, 0.28, 0.82, 0.014);
    m.lay(tone(velvet, 4), ax, 0.52, zc + 0.02, 0.135, 0.82, 'z', 14);
    m.disc(tone(velvet, 0), ax, 0.52, zc + 0.435, 0.115, 0.016, 14);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      m.blob(tone(velvet, 3), ax + Math.cos(a) * 0.04, 0.52 + Math.sin(a) * 0.04, zc + 0.45, 0.05, 0.05, 0.03, 1, 6);
    }
    m.blob(P.brassHi, ax, 0.52, zc + 0.465, 0.026, 0.026, 0.02, 1, 5);
  }
  // crochet antimacassar over the back, a chintz cushion and a folded quilt
  m.slab(P.cream, 0, 0.7, back + 0.14, 0.76, 0.16, 0.12, 0.01).rotation.x = -0.14;
  for (let i = 0; i < 9; i++) m.cube(P.cream, -0.32 + i * 0.08, 0.6, back + 0.225, 0.04, 0.05, 0.006);
  const cush = m.sub(-iw / 2 + 0.12, 0.56, zc - 0.04);
  cush.rotation.set(-0.3, 0.22, 0.05);
  cush.pillow(P.cream, 0, 0, 0, 0.4, 0.14, 0.36, 12);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047;
    cush.blob(i % 2 ? P.rose : P.wine, Math.cos(a) * 0.06, 0.056, Math.sin(a) * 0.05, 0.07, 0.03, 0.07, 1, 6);
  }
  cush.blob(P.mustard, 0, 0.065, 0, 0.05, 0.03, 0.05, 1, 6);
  const q = m.sub(hx - 0.13, 0.67, zc + 0.02);
  for (let i = 0; i < 4; i++) {
    q.slab([P.teal, P.mustard, P.cream, P.rose][i]!, 0, i * 0.028, 0, 0.25 - i * 0.01, 0.028, 0.4, 0.008).rotation.y =
      (i - 1.5) * 0.04;
  }
  if (winter) {
    holly(m, -hx + 0.13, 0.665, zc + 0.3, 1.2, 0.3);
  }
};

export const peppaDresser: Maker = (m, w, h, _v, winter) => {
  const back = -h / 2 + 0.15;
  const W = w - 0.1;
  const x0 = -W / 2;
  // continuous cupboard base along the whole length, low enough to sit under the window sill
  const base = 0.8;
  cupboard(m, DUCK, 0, 0, back + 0.26, W, base, 0.52, 4);
  m.slab(P.pine, 0, base, back + 0.27, W + 0.04, 0.04, 0.56, 0.01);
  // tall plate rack on the left half only
  const rx = x0 + 0.37;
  for (const s of [-1, 1]) m.slab(tone(DUCK, 1), rx + s * 0.33, base + 0.04, back + 0.16, 0.05, 1.12, 0.28, 0.008);
  m.slab(tone(DUCK, 0), rx, base + 0.04, back + 0.03, 0.66, 1.1, 0.03, 0.006);
  m.slab(tone(DUCK, 4), rx, base + 1.14, back + 0.16, 0.76, 0.06, 0.32, 0.01);
  // scalloped cornice
  for (let i = 0; i < 6; i++)
    m.blob(tone(DUCK, 3), rx - 0.4 + i * 0.16, base + 1.14, back + 0.32, 0.15, 0.1, 0.03, 0.9, 8);
  for (const sy of [0.32, 0.72]) {
    m.slab(tone(DUCK, 2), rx, base + 0.04 + sy - 0.02, back + 0.17, 0.66, 0.035, 0.3, 0.006);
    m.cube(P.pine, rx, base + 0.04 + sy + 0.012, back + 0.325, 0.66, 0.03, 0.02);
    for (let i = 0; i < 4; i++) {
      const px = rx - 0.255 + i * 0.17;
      const c = i % 2 ? CHINA : 0xefe8d4;
      const p = m.disc(c, px, base + 0.04 + sy + 0.115, back + 0.255, 0.105, 0.018, 18);
      p.rotation.x = Math.PI / 2 - 0.2;
      const r = m.torus(BLUE, px, base + 0.04 + sy + 0.115, back + 0.265, 0.085, 0.009);
      r.rotation.x = -0.2;
      m.disc(BLUE, px, base + 0.04 + sy + 0.115, back + 0.268, 0.032, 0.006, 12).rotation.x = Math.PI / 2 - 0.2;
    }
  }
  // cups on hooks along the cornice shelf, a milk jug and a pair of candlesticks
  for (let i = 0; i < 4; i++) {
    const cx = rx - 0.27 + i * 0.18;
    m.cube(P.brass, cx, base + 0.42 - 0.003, back + 0.3, 0.008, 0.018, 0.008);
    mug(m, i % 2 ? P.mustard : CHINA, cx, base + 0.04 + 0.32 + 0.004, back + 0.26, 0.9, 0);
  }
  // right half: top of the cupboard holds tea things, a loaf and fruit (all forward of the window sill)
  const cx = 0.28;
  teapot(m, tone(CHINA, 3), cx + 0.06, base + 0.04, back + 0.4, 1.15, BLUE);
  m.slab(P.walnut, cx + 0.52, base + 0.04, back + 0.36, 0.3, 0.025, 0.2, 0.006);
  m.blob(0xc08a4f, cx + 0.52, base + 0.1, back + 0.36, 0.28, 0.12, 0.15, 0.7, 10);
  for (let i = 0; i < 3; i++)
    m.cube(0x8a5a2f, cx + 0.45 + i * 0.07, base + 0.153, back + 0.36, 0.015, 0.006, 0.06).rotation.y = 0.5;
  bowl(m, CHINA, cx - 0.25, base + 0.04, back + 0.4, 0.13, 0.075, 0);
  for (let i = 0; i < 4; i++)
    apple(
      m,
      i % 3 === 0 ? P.appleGreen : P.apple,
      cx - 0.25 + (rnd(i) - 0.5) * 0.12,
      base + 0.13 + (i > 2 ? 0.03 : 0),
      back + 0.4 + (rnd(i + 5) - 0.5) * 0.1,
      0.04,
      i,
    );
  jar(m, cx + 0.37, base + 0.04, back + 0.48, 0.045, 0.1, 0xa33a45, 0xefe6cf, false);
  if (winter) {
    holly(m, rx + 0.3, base + 1.2, back + 0.34, 1.2, 0.5);
    holly(m, cx + 0.5, base + 0.045, back + 0.48, 0.9, 0.5);
    for (let i = 0; i < 6; i++)
      m.blob(i % 2 ? P.berry : P.gold, rx - 0.35 + i * 0.14, base + 1.22, back + 0.34, 0.05, 0.05, 0.05, 1, 6);
  }
};

function ladderChair(m: Kit, x: number, z: number, face: number): void {
  const k = m.sub(x, 0, z, face);
  const wood = P.walnut;
  for (const sx of [-1, 1]) {
    k.cyl(wood, sx * 0.17, 0, 0.17, 0.022, 0.026, 0.46, 8);
    k.cyl(wood, sx * 0.17, 0, -0.17, 0.022, 0.026, 0.46, 8);
    k.turn(
      wood,
      sx * 0.17,
      0.46,
      -0.17,
      [
        [0.026, 0],
        [0.026, 0.4],
        [0.036, 0.42],
        [0.02, 0.45],
      ],
      8,
    );
    for (const y of [0.15, 0.3]) k.cube(wood, sx * 0.17, y, 0, 0.018, 0.018, 0.34);
  }
  // rush seat: woven rings
  k.cube(tone(P.kraft, 2), 0, 0.44, 0, 0.38, 0.03, 0.38);
  for (let i = 0; i < 6; i++) k.cube(tone(P.kraft, i), 0, 0.466, 0, 0.36 - i * 0.055, 0.006, 0.36 - i * 0.055);
  // ladder back rungs
  for (let i = 0; i < 3; i++) k.cube(wood, 0, 0.6 + i * 0.12, -0.17, 0.34, 0.04, 0.025);
  for (const sx of [-1, 1]) k.cube(wood, sx * 0.17, 0.5, 0.17, 0.018, 0.018, 0.0);
  k.cube(P.rose, 0, 0.485, 0.0, 0.3, 0.016, 0.3);
}

export const peppaTable: Maker = (m, _w, _h, _v, winter) => {
  const L = 1.42,
    D = 0.86,
    top = 0.76;
  // two chairs on the long sides, tucked in
  ladderChair(m, -0.3, D / 2 + 0.22, Math.PI);
  ladderChair(m, 0.38, -D / 2 - 0.22, 0);
  // turned legs and stretchers
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      m.turn(
        P.oakDark,
        sx * (L / 2 - 0.1),
        0,
        sz * (D / 2 - 0.1),
        [
          [0.03, 0],
          [0.036, 0.04],
          [0.03, 0.08],
          [0.042, 0.14],
          [0.03, 0.2],
          [0.028, 0.6],
          [0.04, 0.68],
          [0.04, top - 0.1],
        ],
        10,
      );
    }
  m.cube(P.oakDark, 0, 0.18, 0, 0.02, 0.03, D - 0.2);
  m.cube(P.oakDark, 0, 0.18, 0, L - 0.2, 0.03, 0.02);
  m.slab(P.oak, 0, top - 0.1, 0, L, 0.1, D, 0.014);
  for (let i = 1; i < 5; i++) m.cube(tone(P.oak, i), 0, top, -D / 2 + (i * D) / 5, L - 0.02, 0.004, 0.004);
  // gingham cloth: soft squares by weaving stripes across a cream ground
  m.slab(P.cream, 0, top, 0, L + 0.06, 0.012, D + 0.04, 0.004);
  const a = 0.12;
  for (let i = 0; i < 12; i++)
    m.cube(tone(P.berry, 1), -L / 2 + 0.07 + i * a, top + 0.012, 0, a * 0.5, 0.003, D + 0.03);
  for (let i = 0; i < 7; i++)
    m.cube(tone(P.berry, 3), 0, top + 0.0145, -D / 2 + 0.05 + i * a, L + 0.05, 0.003, a * 0.5);
  for (const s of [-1, 1]) {
    m.slab(P.cream, s * (L / 2 + 0.035), top - 0.17, 0, 0.012, 0.18, D, 0.004);
    m.slab(P.cream, 0, top - 0.17, s * (D / 2 + 0.025), L, 0.18, 0.012, 0.004);
    for (let i = 0; i < 7; i++)
      m.cube(tone(P.berry, 2), s * (L / 2 + 0.043), top - 0.17, -D / 2 + 0.08 + i * a, 0.003, 0.18, a * 0.5);
    for (let i = 0; i < 12; i++)
      m.cube(tone(P.berry, 2), -L / 2 + 0.07 + i * a, top - 0.17, s * (D / 2 + 0.033), a * 0.5, 0.18, 0.003);
  }
  const t = top + 0.016;
  // tea for two: plates, mugs, a pot under a cosy
  for (const [px, pz] of [
    [-0.35, 0.22],
    [0.15, -0.22],
  ] as const) {
    plate(m, CHINA, px, t, pz, 0.12, tone(BLUE, 3));
    mug(m, P.mustard, px + 0.17, t, pz - 0.04 * Math.sign(pz), 1, 0.5);
    m.cube(P.cream, px - 0.17, t, pz, 0.04, 0.004, 0.14);
    m.cube(0x9ca0a4, px - 0.175, t + 0.004, pz, 0.008, 0.003, 0.12);
  }
  teapot(m, tone(P.rose, 3), 0.42, t, 0.0, 1.3, BLUE);
  m.blob(P.berry, 0.42, t + 0.12, 0.0, 0.2, 0.13, 0.16, 0.7, 9);
  m.blob(P.cream, 0.42, t + 0.2, 0.0, 0.05, 0.04, 0.05, 1, 6);
  // loaf on a board and a jam jar with a gingham lid
  m.slab(P.pine, -0.2, t, -0.16, 0.36, 0.02, 0.2, 0.006);
  m.blob(0xbb843f, -0.2, t + 0.07, -0.16, 0.3, 0.12, 0.15, 0.7, 10);
  for (let i = 0; i < 3; i++)
    m.cube(0x7c4f27, -0.2 + (i - 1) * 0.08, t + 0.115, -0.16, 0.012, 0.005, 0.1).rotation.y = 0.6;
  jar(m, -0.52, t, -0.1, 0.05, 0.1, 0x8a1f35, P.cream, true);
  // jug of flowers
  m.turn(
    P.terracotta,
    0.0,
    t,
    0.0,
    [
      [0.04, 0],
      [0.065, 0.03],
      [0.06, 0.1],
      [0.035, 0.15],
      [0.05, 0.17],
      [0.04, 0.17],
    ],
    12,
  );
  if (winter) {
    holly(m, 0.0, t + 0.16, 0.0, 1.4, 0.2);
    holly(m, 0.0, t + 0.16, 0.0, 1.2, 2.7);
    m.cyl(P.cream, -0.55, t, 0.28, 0.025, 0.025, 0.12, 8);
    m.blob(P.gold, -0.55, t + 0.14, 0.28, 0.03, 0.04, 0.03, 1, 6, true);
  } else {
    for (let i = 0; i < 9; i++) {
      const aa = i * 0.7;
      m.tube(
        P.leaf,
        [
          [0, t + 0.15, 0],
          [Math.sin(aa) * 0.04, t + 0.26, Math.cos(aa) * 0.04],
          [Math.sin(aa) * 0.1, t + 0.3 + (i % 3) * 0.05, Math.cos(aa) * 0.1],
        ],
        0.004,
        6,
        4,
      );
      m.blob(
        [0xf0d36a, 0xe9e2d0, 0xd9605a][i % 3]!,
        Math.sin(aa) * 0.1,
        t + 0.31 + (i % 3) * 0.05,
        Math.cos(aa) * 0.1,
        0.06,
        0.03,
        0.06,
        1,
        6,
      );
      m.blob(P.mustard, Math.sin(aa) * 0.1, t + 0.325 + (i % 3) * 0.05, Math.cos(aa) * 0.1, 0.02, 0.015, 0.02, 1, 5);
    }
  }
};

function welly(m: Kit, c: number, x: number, z: number, s: number, yaw: number): void {
  const k = m.sub(x, 0, z, yaw);
  // sole with tread, foot, shaft with a turned-over rim and a muddy lower half
  k.blob(0x2b2724, 0, 0.018 * s, 0.07 * s, 0.13 * s, 0.05 * s, 0.34 * s, 0.8, 10);
  k.blob(c, 0, 0.09 * s, 0.1 * s, 0.12 * s, 0.14 * s, 0.3 * s, 0.75, 12);
  k.cyl(c, 0, 0.05 * s, -0.045 * s, 0.062 * s, 0.056 * s, 0.31 * s, 12);
  k.cyl(tone(c, 3), 0, 0.32 * s, -0.045 * s, 0.068 * s, 0.075 * s, 0.045 * s, 12);
  k.torus(tone(c, 4), 0, 0.318 * s, -0.045 * s, 0.064 * s, 0.009 * s).rotation.x = Math.PI / 2;
  k.cube(0x2b2724, 0, 0, -0.075 * s, 0.1 * s, 0.03 * s, 0.07 * s);
  for (let i = 0; i < 5; i++) k.cube(0x2b2724, 0, 0.004, (0.0 + i * 0.045) * s, 0.12 * s, 0.01 * s, 0.014 * s);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    k.blob(
      tone(P.mud, i),
      Math.sin(a) * 0.055 * s,
      (0.05 + rnd(i) * 0.1) * s,
      (Math.cos(a) * 0.05 - 0.04) * s,
      0.05 * s,
      0.04 * s,
      0.04 * s,
      1,
      5,
    );
  }
  k.blob(P.mud, 0, 0.04 * s, 0.2 * s, 0.1 * s, 0.07 * s, 0.1 * s, 0.9, 6);
}

export const peppaBoots: Maker = (m, _w, _h, _v, winter) => {
  // slatted boot tray with a puddle beside it
  const tz = -0.06;
  m.slab(P.oakDark, 0, 0, tz, 0.8, 0.045, 0.5, 0.01);
  for (let i = 0; i < 7; i++) m.cube(tone(P.oak, i), 0, 0.045, tz - 0.21 + i * 0.07, 0.76, 0.012, 0.06);
  for (const s of [-1, 1]) m.slab(P.oakDark, s * 0.39, 0.045, tz, 0.03, 0.05, 0.5, 0.005);
  m.slab(P.oakDark, 0, 0.045, tz + 0.245, 0.8, 0.05, 0.03, 0.005);
  welly(m, P.berry, -0.2, tz - 0.0, 1.0, 0.07);
  welly(m, P.berry, 0.0, tz + 0.02, 1.0, -0.05);
  welly(m, P.mustard, 0.27, tz + 0.04, 0.75, 0.2);
  welly(m, tone(P.mustard, 3), 0.17, tz - 0.07, 0.72, -0.1);
  // meltwater and a few mud prints on the boards
  m.blob(0x6e8c97, -0.1, 0.004, 0.36, 0.46, 0.012, 0.2, 0.9, 14);
  m.blob(0x9ab6bd, -0.16, 0.012, 0.35, 0.2, 0.006, 0.07, 0.9, 10);
  for (let i = 0; i < 4; i++) m.blob(P.mud, 0.26 - i * 0.05, 0.005, 0.28 + (i % 2) * 0.1, 0.07, 0.008, 0.1, 0.9, 6);
  if (winter) {
    for (let i = 0; i < 5; i++)
      m.blob(P.snow, -0.3 + i * 0.12, 0.06, tz + 0.25 + (i % 2) * 0.03, 0.06, 0.02, 0.05, 1, 5);
    m.tube(
      P.berry,
      [
        [-0.2, 0.34, tz - 0.045],
        [-0.2, 0.3, tz - 0.0],
        [-0.23, 0.26, tz + 0.04],
      ],
      0.01,
      6,
      4,
    );
  }
};

export const peppaBooks: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const z0 = back + 0.17;
  const wood = tone(P.berry, 0);
  const W = 0.8;
  // a small book trolley on casters: scalloped end panels, two shelves, picture books face-out on the sloped top
  for (const s of [-1, 1]) {
    m.slab(wood, s * (W / 2 - 0.02), 0.07, z0, 0.04, 0.92, 0.34, 0.008);
    m.flat(
      wood,
      [
        [-0.17, 0],
        [0.17, 0],
        [0.17, 0.1],
        [0.1, 0.16],
        [0.0, 0.1],
        [-0.1, 0.16],
        [-0.17, 0.1],
      ],
      0.04,
      s * (W / 2 - 0.02),
      0.99,
      z0,
    ).rotation.y = Math.PI / 2;
    m.disc(P.iron, s * (W / 2 - 0.02), 0.04, z0 - 0.12, 0.04, 0.03, 10).rotation.z = Math.PI / 2;
    m.disc(P.iron, s * (W / 2 - 0.02), 0.04, z0 + 0.12, 0.04, 0.03, 10).rotation.z = Math.PI / 2;
  }
  m.slab(tone(wood, 2), 0, 0.09, z0 - 0.015, W - 0.02, 0.9, 0.025, 0.006);
  for (const y of [0.07, 0.37, 0.66]) m.slab(tone(wood, 3), 0, y, z0, W - 0.04, 0.03, 0.34, 0.008);
  m.slab(P.pine, 0, 0.66, z0 + 0.17, W - 0.04, 0.03, 0.01, 0.003);
  bookRow(m, 0, 0.1, z0 + 0.01, W - 0.1, 0.25, 0.22, 1 + v);
  bookRow(m, -0.02, 0.4, z0 + 0.01, W - 0.14, 0.23, 0.22, 3 + v);
  // sloped display ledge with picture books facing out
  m.slab(P.pine, 0, 0.69, z0 + 0.03, W - 0.04, 0.02, 0.3, 0.006).rotation.x = 0.0;
  const covers = [P.mustard, P.teal, P.rose, P.berry, P.sage, P.denim];
  for (let i = 0; i < 5; i++) {
    const b = m.slab(tone(covers[(i + v) % 6]!, i), -0.28 + i * 0.14, 0.72, z0 + 0.04, 0.12, 0.2, 0.014, 0.003);
    b.rotation.x = -0.18;
    m.cube(P.cream, -0.28 + i * 0.14, 0.82, z0 + 0.052, 0.07, 0.05, 0.003).rotation.x = -0.18;
    m.cube(tone(covers[(i + v + 2) % 6]!, 1), -0.28 + i * 0.14, 0.77, z0 + 0.052, 0.07, 0.07, 0.003).rotation.x = -0.18;
  }
  m.cube(P.pine, 0, 0.7, z0 + 0.19, W - 0.04, 0.024, 0.02);
  if (winter) holly(m, 0.3, 0.98, z0 - 0.02, 1.2, 0.4);
  void w;
};

export const peppaLamp: Maker = (m, _w, _h, _v, winter) => {
  const z = 0;
  const wood = P.walnut;
  // heavy turned foot, a little tripod tray table and a slim brass stem
  m.turn(
    wood,
    0,
    0,
    z,
    [
      [0.18, 0],
      [0.2, 0.015],
      [0.17, 0.05],
      [0.09, 0.1],
      [0.06, 0.16],
      [0.045, 0.2],
      [0.05, 0.5],
      [0.048, 0.52],
    ],
    16,
  );
  m.cyl(P.brass, 0, 0.5, z, 0.052, 0.052, 0.025, 12);
  m.turn(
    wood,
    0,
    0.5,
    z,
    [
      [0.2, 0.0],
      [0.28, 0.02],
      [0.3, 0.05],
      [0.26, 0.055],
    ],
    20,
  );
  m.disc(P.cream, 0, 0.56, z, 0.2, 0.006, 18).rotation.x = 0;
  m.put(new T.CylinderGeometry(0.22, 0.22, 0.008, 18), P.cream, 0, 0.555, z);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    m.blob(P.cream, Math.sin(a) * 0.23, 0.556, Math.cos(a) * 0.23 + z, 0.05, 0.012, 0.05, 1, 5);
  }
  // reading things on the tray table
  m.cube(P.teal, 0.07, 0.56, z + 0.1, 0.17, 0.035, 0.12).rotation.y = 0.4;
  m.cube(P.cream, 0.07, 0.563, z + 0.1, 0.15, 0.025, 0.105).rotation.y = 0.4;
  mug(m, CHINA, -0.12, 0.56, z + 0.12, 0.9, 2.2);
  m.cyl(P.brass, 0, 0.58, z, 0.016, 0.012, 0.95, 8);
  m.cyl(P.brass, 0, 1.5, z, 0.012, 0.012, 0.06, 8);
  // pleated shade with glowing silk, braided top rim and a drop fringe
  m.turn(
    0xf2c27a,
    0,
    0,
    z,
    [
      [0.13, 1.2],
      [0.15, 1.26],
      [0.18, 1.34],
      [0.205, 1.41],
    ],
    24,
    1,
    1,
    true,
  );
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    m.cube(0xe3a65a, Math.sin(a) * 0.178, 1.215, Math.cos(a) * 0.178 + z, 0.02, 0.19, 0.012).rotation.y = a;
  }
  m.cyl(0xf2c27a, 0, 1.41, z, 0.2, 0.2, 0.01, 24, true);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    m.cube(P.berry, Math.sin(a) * 0.212, 1.17, Math.cos(a) * 0.212 + z, 0.02, 0.06, 0.02);
  }
  m.torus(P.brass, 0, 1.2, z, 0.16, 0.012).rotation.x = Math.PI / 2;
  m.torus(P.berry, 0, 1.42, z, 0.205, 0.01).rotation.x = Math.PI / 2;
  // lit core so the warm glow shows through the silk at night
  m.cyl(0xffd081, 0, 1.24, z, 0.06, 0.07, 0.15, 10, true);
  m.tube(
    P.brass,
    [
      [0.1, 1.2, z],
      [0.12, 1.1, z + 0.02],
      [0.12, 1.0, z + 0.02],
    ],
    0.004,
    6,
    4,
  );
  m.blob(P.brassHi, 0.12, 0.99, z + 0.02, 0.025, 0.03, 0.025, 1, 6);
  if (winter) holly(m, 0.15, 0.565, z - 0.13, 1.1, 0.5);
};
