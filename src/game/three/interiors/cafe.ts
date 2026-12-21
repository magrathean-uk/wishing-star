import { bow, holly, type Kit, type Maker, P, rnd, stroke, tone } from './kit.ts';
import { apple, basket, jar, mug, plate, teapot } from './parts.ts';

const MARBLE = 0xdad3c2;
const BERRY = 0x7e2c36;
const WALNUT = 0x5f3a2a;
const CREAM = 0xf1e5c4;
const COCOA = 0x4a2a1e;

function cupcake(m: Kit, x: number, y0: number, z: number, c: number, s = 1, cherry = true): void {
  m.cyl(tone(0xc9a06a, 1), x, y0, z, 0.026 * s, 0.038 * s, 0.045 * s, 12);
  for (let i = 0; i < 6; i++)
    m.cube(
      tone(0xa17a48, i),
      x + Math.sin(i * 1.05) * 0.032 * s,
      y0 + 0.0,
      z + Math.cos(i * 1.05) * 0.032 * s,
      0.004,
      0.04 * s,
      0.004,
    ).rotation.y = i * 1.05;
  m.turn(
    tone(c, 2),
    x,
    y0 + 0.04 * s,
    z,
    [
      [0.036 * s, 0],
      [0.042 * s, 0.012 * s],
      [0.035 * s, 0.026 * s],
      [0.028 * s, 0.038 * s],
      [0.02 * s, 0.05 * s],
      [0.011 * s, 0.062 * s],
      [0.004 * s, 0.07 * s],
    ],
    10,
  );
  if (cherry) m.blob(P.berry, x, y0 + 0.082 * s, z, 0.02 * s, 0.02 * s, 0.02 * s, 1, 6);
}

function layerCake(m: Kit, x: number, y0: number, z: number, r: number, sponge: number, icing: number): void {
  m.cyl(sponge, x, y0, z, r, r, r * 1.2, 18);
  m.cyl(tone(icing, 1), x, y0 + r * 0.55, z, r * 1.02, r * 1.02, r * 0.22, 18);
  m.cyl(tone(sponge, 4), x, y0 + r * 0.2, z, r * 1.015, r * 1.015, r * 0.12, 18);
  m.turn(
    icing,
    x,
    y0 + r * 1.2,
    z,
    [
      [r * 1.02, 0],
      [r * 0.98, r * 0.12],
      [r * 0.2, r * 0.14],
    ],
    18,
  );
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10;
    m.blob(
      icing,
      x + Math.cos(a) * r * 0.92,
      y0 + r * 1.18,
      z + Math.sin(a) * r * 0.92,
      r * 0.24,
      r * 0.24,
      r * 0.24,
      1,
      6,
    );
    if (i % 2 === 0)
      m.blob(
        P.berry,
        x + Math.cos(a) * r * 0.74,
        y0 + r * 1.38,
        z + Math.sin(a) * r * 0.74,
        r * 0.2,
        r * 0.2,
        r * 0.2,
        1,
        6,
      );
  }
}

function tart(m: Kit, x: number, y0: number, z: number, r: number, fill: number, berries: number[]): void {
  m.turn(
    0xc79a58,
    x,
    y0,
    z,
    [
      [r * 0.8, 0],
      [r, 0.01],
      [r * 1.05, 0.04],
      [r * 0.95, 0.04],
      [r * 0.85, 0.012],
    ],
    18,
  );
  m.cyl(fill, x, y0 + 0.012, z, r * 0.88, r * 0.88, 0.03, 18);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const rr = (r * 0.7 * Math.sqrt(i + 0.5)) / 3;
    m.blob(
      berries[i % berries.length]!,
      x + Math.cos(a) * rr,
      y0 + 0.052,
      z + Math.sin(a) * rr,
      0.034,
      0.03,
      0.034,
      1,
      6,
    );
  }
  for (let i = 0; i < 16; i++)
    m.cube(
      tone(0xb7884a, i),
      x + Math.cos(i * 0.39) * r * 1.0,
      y0 + 0.02,
      z + Math.sin(i * 0.39) * r * 1.0,
      0.014,
      0.036,
      0.012,
    ).rotation.y = -i * 0.39;
}

function eclair(m: Kit, x: number, y0: number, z: number, yaw: number): void {
  const k = m.sub(x, y0, z, yaw);
  k.lay(0xd8aa63, 0, 0.022, 0, 0.022, 0.15, 'x', 10);
  k.lay(COCOA, 0, 0.037, 0, 0.022, 0.15, 'x', 10).scale.set(1, 1, 0.55);
  k.blob(P.cream, 0, 0.024, 0.021, 0.13, 0.012, 0.01, 1, 5);
}

function cakeStand(m: Kit, x: number, y0: number, z: number, r: number, h: number, c = P.cream): void {
  m.turn(
    c,
    x,
    y0,
    z,
    [
      [r * 0.34, 0],
      [r * 0.4, 0.008],
      [r * 0.18, 0.03],
      [r * 0.1, 0.05],
      [0.014, h * 0.5],
      [0.014, h - 0.03],
      [r * 0.12, h - 0.015],
      [r * 0.85, h - 0.005],
      [r, h],
    ],
    20,
  );
  m.turn(
    tone(c, 1),
    x,
    y0 + h,
    z,
    [
      [r, 0],
      [r * 1.0, 0.01],
      [r * 0.6, 0.012],
    ],
    20,
  );
  m.torus(P.brass, x, y0 + h + 0.008, z, r * 0.98, 0.005).rotation.x = Math.PI / 2;
}

function glassCase(m: Kit, x: number, y0: number, z: number): void {
  // an open brass-framed display with a mirrored back, as a baker would set it out; cakes on two plates
  const w = 0.82,
    d = 0.42,
    h = 0.5;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      m.cyl(P.brass, x + sx * (w / 2 - 0.012), y0, z + sz * (d / 2 - 0.012), 0.012, 0.012, h, 8);
  for (const y of [0.0, h]) m.slab(tone(P.brass, 2), x, y0 + y - 0.01, z, w, 0.025, d, 0.006);
  m.slab(0xb6bdb4, x, y0 + 0.015, z - d / 2 + 0.01, w - 0.04, h - 0.03, 0.008, 0.002);
  m.slab(WALNUT, x, y0 + h + 0.012, z, w + 0.04, 0.04, d + 0.04, 0.012);
  m.cube(P.brass, x, y0 + h + 0.052, z + d / 2 - 0.0, w, 0.012, 0.012);
  m.slab(tone(P.brass, 1), x, y0 + h * 0.5, z, w - 0.04, 0.012, d - 0.04, 0.004);
  layerCake(m, x - 0.2, y0 + h * 0.5 + 0.012, z + 0.02, 0.1, 0xd9b36b, P.cream);
  tart(m, x + 0.2, y0 + h * 0.5 + 0.012, z + 0.02, 0.1, 0xe8d08a, [P.berry, 0x3b4f8a, P.berry]);
  tart(m, x - 0.2, y0 + 0.012, z + 0.03, 0.1, 0x6a3c2a, [P.gold, 0xf0e2c0]);
  for (let i = 0; i < 3; i++) eclair(m, x + 0.12 + (i % 2) * 0.05, y0 + 0.012, z - 0.07 + i * 0.09, 0.08);
  m.cube(P.paper, x - 0.34, y0 + 0.03, z + d / 2 - 0.02, 0.1, 0.05, 0.004).rotation.x = -0.4;
}

export const cafeCounter: Maker = (m, w, h, v, winter) => {
  const W = w - 0.1,
    hx = W / 2;
  const back = -h / 2 + 0.15; // -0.85
  const bd = 0.46;
  const bz = back + bd / 2;
  // ---- back bar along the wall: a low run (fits under the window) between two tall dressers
  m.slab(tone(WALNUT, 1), 0, 0.0, bz, W, 0.84, bd, 0.016);
  m.slab(P.ebony, 0, 0.0, bz + 0.02, W - 0.06, 0.07, bd - 0.04, 0.01);
  for (let i = 0; i < 6; i++) {
    const cx = -hx + 0.25 + i * ((W - 0.5) / 5);
    m.slab(tone(BERRY, i), cx, 0.09, bz + bd / 2 + 0.006, (W - 0.5) / 5 - 0.04, 0.68, 0.016, 0.006);
    m.slab(tone(BERRY, i + 2), cx, 0.14, bz + bd / 2 + 0.016, (W - 0.5) / 5 - 0.14, 0.58, 0.006, 0.003);
    m.cyl(P.brassHi, cx + (i % 2 ? -0.1 : 0.1), 0.45, bz + bd / 2 + 0.028, 0.015, 0.015, 0.02, 8).rotation.x =
      Math.PI / 2;
  }
  m.slab(MARBLE, 0, 0.84, bz, W + 0.04, 0.04, bd + 0.04, 0.012);
  for (let i = 0; i < 9; i++)
    m.cube(tone(0x8d887c, i), -hx + 0.2 + i * 0.3, 0.883, bz + (rnd(i) - 0.5) * 0.3, 0.2, 0.002, 0.012).rotation.y =
      rnd(i + 4) * 1.5;
  // tall dressers each side: shelves of crockery and jars
  for (const s of [-1, 1]) {
    const dx = s * (hx - 0.4);
    const dw = 0.8;
    for (const e of [-1, 1]) m.slab(tone(WALNUT, 3), dx + e * (dw / 2 - 0.025), 0.88, bz, 0.05, 1.08, bd - 0.04, 0.01);
    m.slab(tone(WALNUT, 0), dx, 0.88, back + 0.02, dw - 0.05, 1.08, 0.02, 0.004);
    m.slab(tone(WALNUT, 4), dx, 1.96, bz, dw + 0.08, 0.06, bd, 0.014);
    for (let i = 0; i < 5; i++)
      m.blob(tone(WALNUT, 2), dx - 0.32 + i * 0.16, 1.97, bz + bd / 2, 0.15, 0.08, 0.03, 0.9, 7);
    for (const y of [1.2, 1.55]) m.slab(tone(P.pine, 2), dx, y, bz, dw - 0.05, 0.03, bd - 0.06, 0.008);
    m.slab(tone(P.pine, 2), dx, 0.9, bz, dw - 0.05, 0.03, bd - 0.06, 0.008);
  }
  // left dresser: stacks of plates, cups on a row, cake tins
  const L = -hx + 0.4;
  for (let i = 0; i < 4; i++) m.cyl(i % 2 ? CREAM : 0xdfe6e6, L - 0.2, 0.93 + i * 0.02, bz, 0.11, 0.11, 0.012, 16);
  for (let i = 0; i < 4; i++) mug(m, [P.berry, CREAM, P.mustard, 0x8fb0a4][i]!, L - 0.25 + i * 0.16, 1.23, bz, 1.1, 0);
  for (let i = 0; i < 4; i++) {
    const p = m.disc(i % 2 ? CREAM : 0xdfe6e6, L - 0.27 + i * 0.18, 1.7, bz + 0.1, 0.1, 0.014, 18);
    p.rotation.x = Math.PI / 2 - 0.2;
    m.torus(P.berry, L - 0.27 + i * 0.18, 1.7, bz + 0.108, 0.082, 0.007).rotation.x = -0.2;
  }
  for (let i = 0; i < 3; i++) {
    m.cyl([P.berry, P.mustard, P.teal][i]!, L - 0.2 + i * 0.22, 1.585, bz, 0.09, 0.09, 0.08, 14);
    m.cyl(P.brassHi, L - 0.2 + i * 0.22, 1.665, bz, 0.092, 0.092, 0.01, 14);
  }
  teapot(m, CREAM, L + 0.28, 1.23, bz, 1.0, P.berry);
  // right dresser: coffee beans, loose tea and preserves
  const R = hx - 0.4;
  for (let i = 0; i < 4; i++)
    jar(m, R - 0.27 + i * 0.18, 0.92, bz, 0.07, 0.2, [0x4a2a1e, 0x6a4026, 0x7a4a2a, 0x3a2418][i]!, P.brass);
  for (let i = 0; i < 4; i++)
    jar(m, R - 0.27 + i * 0.18, 1.23, bz, 0.065, 0.17, [0xa9323a, 0xd8a838, 0x7b2d45, 0xb35a2c][i]!, P.cream);
  for (let i = 0; i < 4; i++)
    m.cyl(tone([P.teal, P.berry, P.mustard, P.pineGreen][i]!, i), R - 0.27 + i * 0.18, 1.58, bz, 0.075, 0.075, 0.2, 12);
  for (let i = 0; i < 4; i++) m.cyl(P.cream, R - 0.27 + i * 0.18, 1.7, bz + 0.0, 0.076, 0.076, 0.03, 12);
  for (let i = 0; i < 4; i++) m.cyl(P.brassHi, R - 0.27 + i * 0.18, 1.78, bz, 0.03, 0.04, 0.03, 8);
  // ---- the espresso machine on the low run, forward of the window sill
  const ex = 0;
  const ez = back + 0.65;
  m.slab(P.brass, ex, 0.88, ez, 0.62, 0.04, 0.38, 0.01);
  m.slab(tone(P.brass, 2), ex, 0.92, ez, 0.56, 0.34, 0.34, 0.02);
  m.slab(tone(0x9a9a92, 3), ex, 0.92, ez + 0.17, 0.5, 0.2, 0.012, 0.004);
  m.turn(
    P.brassHi,
    ex,
    1.26,
    ez,
    [
      [0.18, 0],
      [0.2, 0.01],
      [0.16, 0.08],
      [0.07, 0.15],
      [0.03, 0.18],
    ],
    18,
  );
  m.blob(P.brassHi, ex, 1.46, ez, 0.07, 0.07, 0.07, 1, 8);
  m.disc(P.cream, ex, 1.14, ez + 0.172, 0.05, 0.015, 14);
  m.disc(P.ebony, ex, 1.14, ez + 0.18, 0.035, 0.004, 12);
  m.cube(P.berry, ex, 1.14, ez + 0.183, 0.003, 0.03, 0.002).rotation.z = 0.7;
  for (const s of [-1, 1]) {
    m.cyl(P.iron, ex + s * 0.15, 0.8, ez + 0.19, 0.028, 0.028, 0.06, 10);
    m.cube(WALNUT, ex + s * 0.15, 1.0, ez + 0.26, 0.03, 0.03, 0.15);
    m.rod(P.brassHi, [ex + s * 0.15, 1.05, ez + 0.17], [ex + s * 0.15, 0.94, ez + 0.19], 0.014, 6);
    m.cyl(P.iron, ex + s * 0.15, 0.94, ez + 0.19, 0.03, 0.03, 0.012, 10);
  }
  m.tube(
    P.brassHi,
    [
      [ex + 0.26, 1.1, ez + 0.1],
      [ex + 0.32, 1.0, ez + 0.1],
      [ex + 0.3, 0.9, ez + 0.14],
    ],
    0.008,
    10,
    5,
  );
  for (let i = 0; i < 6; i++) m.cube(P.iron, ex - 0.2 + i * 0.08, 0.89, ez + 0.2, 0.012, 0.008, 0.07);
  // cups warming on the top rail
  for (let i = 0; i < 4; i++) mug(m, i % 2 ? CREAM : P.berry, ex - 0.12 + i * 0.08, 1.44 + 0.0, ez - 0.1, 0.55, 0);
  // grinder with a bean hopper
  m.slab(P.iron, 0.55, 0.88, ez + 0.05, 0.14, 0.26, 0.16, 0.012);
  m.turn(
    0x6a4026,
    0.55,
    1.14,
    ez + 0.05,
    [
      [0.04, 0],
      [0.07, 0.04],
      [0.075, 0.12],
      [0.03, 0.16],
    ],
    12,
  );
  m.cyl(P.brass, 0.55, 1.3, ez + 0.05, 0.035, 0.035, 0.02, 10);
  // ---- the serving counter, panelled and marble-topped
  const cz0 = -0.04,
    cd = 0.78,
    ch = 0.97;
  const cz = cz0 + cd / 2;
  m.slab(P.ebony, 0, 0.0, cz - 0.02, W - 0.04, 0.09, cd - 0.08, 0.01);
  m.slab(BERRY, 0, 0.09, cz, W, ch - 0.14, cd - 0.04, 0.018);
  const slats = 30;
  for (let i = 0; i < slats; i++) {
    const sx = -hx + 0.05 + (i + 0.5) * ((W - 0.1) / slats);
    m.cube(tone(BERRY, i % 2 ? 4 : 1), sx, 0.13, cz + cd / 2 - 0.018, (W - 0.1) / slats - 0.006, ch - 0.34, 0.016);
  }
  for (const y of [0.1, ch - 0.18]) m.slab(tone(BERRY, 3), 0, y, cz + cd / 2 - 0.004, W - 0.02, 0.06, 0.03, 0.01);
  for (let i = 0; i < 4; i++)
    m.slab(
      tone(WALNUT, 2),
      -hx + 0.0 + i * (W / 3),
      0.09,
      cz + cd / 2 - 0.004,
      0.08,
      ch - 0.14,
      0.036,
      0.01,
    ).position.x = -hx + 0.05 + (i * (W - 0.1)) / 3;
  m.slab(MARBLE, 0, ch - 0.05, cz + 0.02, W + 0.08, 0.05, cd + 0.12, 0.012);
  for (let i = 0; i < 10; i++)
    m.cube(
      tone(0x8d887c, i),
      -hx + 0.2 + i * 0.28,
      ch + 0.0015,
      cz + (rnd(i + 8) - 0.5) * 0.7,
      0.18,
      0.002,
      0.012,
    ).rotation.y = rnd(i) * 2;
  // brass foot rail and its posts, with a gentle shine
  m.lay(P.brassHi, 0, 0.2, cz + cd / 2 + 0.1, 0.022, W - 0.4, 'x', 10);
  for (let i = 0; i < 4; i++) {
    const px = -hx + 0.3 + i * ((W - 0.6) / 3);
    m.rod(P.brass, [px, 0.2, cz + cd / 2 + 0.1], [px, 0.2, cz + cd / 2 - 0.01], 0.012, 6);
    m.blob(P.brassHi, px, 0.2, cz + cd / 2 + 0.1, 0.06, 0.06, 0.06, 1, 6);
  }
  // ---- on the counter: pastry case, register, bread and pastries, menu easel
  const top = ch;
  glassCase(m, -hx + 0.55, top, cz - 0.02);
  // cash register
  const rx = -0.1;
  m.slab(P.brass, rx, top, cz - 0.1, 0.34, 0.11, 0.3, 0.012);
  m.slab(tone(P.brass, 2), rx, top + 0.11, cz - 0.06, 0.3, 0.11, 0.2, 0.01).rotation.x = 0.0;
  for (let i = 0; i < 12; i++)
    m.cube(
      i % 4 === 3 ? P.berry : P.cream,
      rx - 0.11 + (i % 4) * 0.074,
      top + 0.172 + Math.floor(i / 4) * 0.012,
      cz - 0.1 + Math.floor(i / 4) * 0.03 - 0.03,
      0.05,
      0.012,
      0.02,
    );
  m.slab(P.brassHi, rx, top + 0.22, cz - 0.15, 0.28, 0.2, 0.05, 0.01);
  m.disc(P.cream, rx, top + 0.32, cz - 0.121, 0.06, 0.008, 14);
  for (let i = 0; i < 3; i++)
    m.cube(P.ebony, rx - 0.08 + i * 0.08, top + 0.36 + (i % 2 ? 0.0 : 0.0), cz - 0.125, 0.04, 0.025, 0.004);
  m.slab(P.brass, rx + 0.22, top, cz + 0.08, 0.1, 0.06, 0.1, 0.01);
  m.blob(P.brassHi, rx + 0.22, top + 0.07, cz + 0.08, 0.11, 0.06, 0.11, 0.9, 10);
  m.blob(P.brassHi, rx + 0.22, top + 0.1, cz + 0.08, 0.02, 0.02, 0.02, 1, 5);
  // jar for tips
  jar(m, rx - 0.3, top, cz + 0.05, 0.06, 0.12, 0xc9a050, P.brass, true);
  // bread basket and pastries
  basket(m, 0xb98f54, 0.6, top, cz + 0.02, 0.17, 0.16, false);
  for (let i = 0; i < 5; i++) {
    const l = m.blob(
      tone(0xc99a50, i),
      0.52 + i * 0.045,
      top + 0.18,
      cz - 0.02 + (i % 2) * 0.06,
      0.05,
      0.05,
      0.38,
      0.7,
      9,
    );
    l.rotation.set(0.0, 0.6 - i * 0.2, 0.8 - i * 0.1);
  }
  for (let i = 0; i < 4; i++) {
    m.blob(
      tone(0xd0a35c, i),
      0.65 + (i % 2) * 0.06,
      top + 0.15,
      cz - 0.04 + Math.floor(i / 2) * 0.1,
      0.09,
      0.06,
      0.09,
      0.8,
      8,
    );
  }
  cakeStand(m, 0.98, top, cz + 0.1, 0.17, 0.12, CREAM);
  for (let i = 0; i < 5; i++)
    cupcake(
      m,
      0.98 + Math.sin(i * 1.26) * 0.09,
      top + 0.125,
      cz + 0.1 + Math.cos(i * 1.26) * 0.09,
      [P.rose, P.cream, 0xc99ac0, P.mustard, P.berry][i]!,
      1.0,
      i % 2 === 0,
    );
  cupcake(m, 0.98, top + 0.125, cz + 0.1, P.berry, 1.1, true);
  // menu easel at the left front corner (chalk board with lettering)
  m.slab(tone(WALNUT, 3), 0.28, top, cz + 0.28, 0.3, 0.4, 0.03, 0.01).rotation.x = -0.2;
  m.slab(P.board, 0.28, top + 0.035, cz + 0.285, 0.25, 0.33, 0.012, 0.004).rotation.x = -0.2;
  stroke(m, 'CAKE', P.chalk, 0.28, top + 0.27, cz + 0.3, 0.05, 0.005);
  stroke(m, 'TEA', P.chalk, 0.28, top + 0.19, cz + 0.3, 0.05, 0.005);
  m.cube(P.berry, 0.28, top + 0.14, cz + 0.3, 0.14, 0.004, 0.003);
  m.rod(P.walnut, [0.18, top, cz + 0.3], [0.2, top + 0.2, cz + 0.2], 0.012, 5);
  m.rod(P.walnut, [0.38, top, cz + 0.3], [0.36, top + 0.2, cz + 0.2], 0.012, 5);
  // ---- awning: canopy over the serving edge on two turned posts, with a scalloped valance
  const pz = cz + cd / 2 + 0.05;
  for (const s of [-1, 1]) {
    const px = s * (hx - 0.05);
    m.turn(
      WALNUT,
      px,
      top + 0.03,
      pz,
      [
        [0.04, 0],
        [0.04, 0.05],
        [0.025, 0.1],
        [0.025, 0.9],
        [0.04, 0.95],
        [0.03, 1.0],
      ],
      10,
    );
    m.blob(P.brassHi, px, top + 1.04, pz, 0.07, 0.07, 0.07, 1, 7);
  }
  const stripes = 12;
  const sw = (W - 0.04) / stripes;
  for (let i = 0; i < stripes; i++) {
    const sx = -hx + 0.02 + (i + 0.5) * sw;
    const c = i % 2 ? CREAM : BERRY;
    const slope = m.slab(tone(c, i), sx, 0, 0, sw - 0.004, 0.02, 0.38, 0.005);
    slope.position.set(sx, 1.98, cz + cd / 2 - 0.02);
    slope.rotation.x = 0.22;
    m.flat(tone(c, i + 1), arc(sw / 2 - 0.003), 0.015, sx, 1.94, cz + cd / 2 + 0.17);
  }
  m.lay(P.brass, 0, 2.04, cz + cd / 2 - 0.2, 0.015, W, 'x', 8);
  if (winter) {
    m.tube(
      P.pineGreen,
      [
        [-hx + 0.05, 1.9, cz + cd / 2 + 0.2],
        [-hx * 0.5, 1.8, cz + cd / 2 + 0.2],
        [0, 1.88, cz + cd / 2 + 0.2],
        [hx * 0.5, 1.8, cz + cd / 2 + 0.2],
        [hx - 0.05, 1.9, cz + cd / 2 + 0.2],
      ],
      0.03,
      20,
      6,
    );
    for (let i = 0; i < 9; i++)
      m.blob(
        i % 2 ? P.berry : P.gold,
        -hx * 0.9 + i * hx * 0.225,
        1.84 - Math.abs(Math.sin(i * 0.7)) * 0.02,
        cz + cd / 2 + 0.22,
        0.05,
        0.05,
        0.05,
        1,
        6,
      );
    holly(m, 0.95, top + 0.0, cz + 0.28, 1.2, 0.2);
    bow(m, P.berry, 0, 1.88, cz + cd / 2 + 0.23, 1.4);
  }
  void v;
};

function arc(r: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    pts.push([Math.cos(a) * r, -Math.sin(a) * r * 0.9]);
  }
  return pts;
}

export const cafeCakes: Maker = (m, _w, _h, v, winter) => {
  const top = 0.78;
  const z = 0;
  // cast-iron pedestal table with a marble top
  m.turn(
    P.iron,
    0,
    0,
    z,
    [
      [0.3, 0],
      [0.31, 0.02],
      [0.24, 0.05],
      [0.1, 0.12],
      [0.05, 0.2],
      [0.04, 0.4],
      [0.06, 0.55],
      [0.045, 0.62],
      [0.08, 0.7],
    ],
    18,
  );
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.4;
    m.tube(
      P.iron,
      [
        [Math.sin(a) * 0.05, 0.16, Math.cos(a) * 0.05],
        [Math.sin(a) * 0.2, 0.1, Math.cos(a) * 0.2],
        [Math.sin(a) * 0.3, 0.02, Math.cos(a) * 0.3],
      ],
      0.016,
      10,
      5,
    );
    m.blob(P.iron, Math.sin(a) * 0.3, 0.025, Math.cos(a) * 0.3, 0.06, 0.04, 0.06, 1, 6);
  }
  m.cyl(P.iron, 0, top - 0.09, z, 0.3, 0.3, 0.03, 22);
  m.cyl(MARBLE, 0, top - 0.06, z, 0.33, 0.33, 0.06, 26);
  m.torus(tone(MARBLE, 4), 0, top, z, 0.33, 0.008).rotation.x = Math.PI / 2;
  for (let i = 0; i < 7; i++)
    m.cube(
      tone(0x8d887c, i),
      -0.2 + rnd(i) * 0.4,
      top + 0.0015,
      -0.2 + rnd(i + 5) * 0.4,
      0.1 + rnd(i) * 0.1,
      0.002,
      0.01,
    ).rotation.y = rnd(i) * 3;
  // doily and a three-tier stand of cupcakes
  m.cyl(P.cream, 0, top + 0.0, z - 0.05, 0.19, 0.19, 0.004, 22);
  cakeStand(m, 0, top, z - 0.04, 0.2, 0.17, CREAM);
  cakeStand(m, 0, top + 0.17, z - 0.04, 0.14, 0.15, CREAM);
  cakeStand(m, 0, top + 0.32, z - 0.04, 0.09, 0.12, CREAM);
  const flavours = [P.rose, P.cream, 0xc99ac0, 0xe8c25a, 0xb0d0b0, P.berry];
  for (let i = 0; i < 6; i++)
    cupcake(
      m,
      Math.sin(i * 1.047 + v) * 0.12,
      top + 0.185,
      z - 0.04 + Math.cos(i * 1.047 + v) * 0.12,
      flavours[i]!,
      0.9,
      i % 2 === 0,
    );
  for (let i = 0; i < 4; i++)
    cupcake(
      m,
      Math.sin(i * 1.57) * 0.08,
      top + 0.335,
      z - 0.04 + Math.cos(i * 1.57) * 0.08,
      flavours[(i + 2) % 6]!,
      0.9,
      true,
    );
  m.blob(P.gold, 0, top + 0.475, z - 0.04, 0.05, 0.05, 0.05, 1, 6);
  m.blob(P.berry, 0, top + 0.515, z - 0.04, 0.03, 0.03, 0.03, 1, 6);
  // sponge cake with a slice taken on a plate, a tart and macarons
  plate(m, CREAM, 0.12, top, z + 0.26, 0.14, P.berry);
  layerCake(m, 0.12, top + 0.02, z + 0.26, 0.075, 0xd9b36b, CREAM);
  m.slab(tone(0xd9b36b, 2), 0.2, top + 0.02, z + 0.3, 0.03, 0.06, 0.06, 0.004).rotation.y = 0.5;
  plate(m, 0xdfe6e6, -0.18, top, z + 0.2, 0.1, BERRY);
  for (let i = 0; i < 3; i++) {
    const cc = [P.rose, 0xbcd2a8, 0xe8c25a][i]!;
    m.blob(cc, -0.2 + i * 0.05, top + 0.035, z + 0.2 - (i % 2) * 0.02, 0.055, 0.028, 0.055, 0.9, 8);
    m.blob(P.cream, -0.2 + i * 0.05, top + 0.028, z + 0.2 - (i % 2) * 0.02, 0.05, 0.012, 0.05, 0.9, 8);
  }
  tart(m, -0.12, top, z - 0.28, 0.09, 0xe8d08a, [P.berry, 0x3b4f8a]);
  mug(m, P.berry, 0.28, top, z - 0.1, 1.0, 2);
  m.cube(P.cream, 0.28, top, z - 0.22, 0.1, 0.004, 0.1).rotation.y = 0.5;
  if (winter) {
    for (let i = 0; i < 12; i++)
      m.blob(P.snow, -0.28 + rnd(i) * 0.56, top + 0.006, -0.3 + rnd(i + 7) * 0.5, 0.012, 0.008, 0.012, 1, 4);
    // gingerbread figures with piping
    for (let i = 0; i < 3; i++) {
      const gx = 0.17 + i * 0.07,
        gz = z + 0.02 - i * 0.08;
      m.flat(
        0x9a5f31,
        [
          [-0.018, 0],
          [0.018, 0],
          [0.02, 0.04],
          [0.045, 0.06],
          [0.04, 0.08],
          [0.015, 0.065],
          [0.012, 0.09],
          [-0.012, 0.09],
          [-0.015, 0.065],
          [-0.04, 0.08],
          [-0.045, 0.06],
          [-0.02, 0.04],
        ],
        0.008,
        gx,
        top + 0.004,
        gz,
      ).rotation.x = -Math.PI / 2;
    }
    holly(m, 0.0, top + 0.1, z + 0.35, 0.9, 0.2);
  }
};

export const appleCrate: Maker = (m, _w, h, v, winter) => {
  const L = 0.8,
    D = 0.54,
    H = 0.4;
  const z = 0.0;
  const col = [P.apple, P.appleGreen, 0xd8a43a, 0xa8432e][v % 4]!;
  // slatted orchard crate with end cleats, nail heads and a stencilled mark
  m.slab(tone(P.oakDark, 0), 0, 0.0, z, L - 0.06, 0.03, D - 0.04, 0.008);
  for (const s of [-1, 1]) m.slab(tone(P.oak, 3), s * (L / 2 - 0.03), 0, z, 0.05, H + 0.03, D, 0.01);
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      m.slab(
        tone(P.pine, i + (s > 0 ? 2 : 0)),
        0,
        0.02 + i * 0.12,
        z + s * (D / 2 - 0.012),
        L - 0.08,
        0.1,
        0.024,
        0.006,
      );
      for (const e of [-1, 1])
        m.cube(P.iron, e * (L / 2 - 0.03), 0.07 + i * 0.12, z + s * (D / 2 + 0.002), 0.008, 0.008, 0.004);
    }
  for (let i = 0; i < 3; i++) m.slab(tone(P.pine, i), L / 2 - 0.0, 0.03 + i * 0.12, z, 0.01, 0.1, D - 0.06, 0.004);
  // stencilled apple on the front boards
  m.blob(BERRY, -0.12, 0.2, z + D / 2 + 0.002, 0.14, 0.14, 0.004, 1, 8);
  m.blob(P.pineGreen, -0.06, 0.28, z + D / 2 + 0.003, 0.04, 0.025, 0.004, 1, 5).rotation.z = 0.5;
  stroke(m, 'APPLES', 0x4b2d22, 0.1, 0.17, z + D / 2 + 0.003, 0.085, 0.009);
  // heaped apples, each one slightly different
  const cols = L > 0 ? 4 : 0;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < cols + (r % 2 ? 0 : 1); c++) {
      const x = -0.27 + (c + (r % 2 ? 0.5 : 0)) * 0.135 - (r % 2 ? 0 : 0.0);
      const zz = z - 0.17 + r * 0.17;
      const n = r * 5 + c;
      const heaped = r === 1 ? 0.05 : 0;
      const cc = rnd(n) > 0.8 ? tone(col, 4) : tone(col, n);
      apple(m, cc, x + (rnd(n + 2) - 0.5) * 0.02, 0.37 + heaped, zz, 0.055 + rnd(n) * 0.008, n);
      if (r === 1 && c % 2 === 0) apple(m, tone(col, n + 2), x + 0.03, 0.44 + heaped, zz + 0.02, 0.05, n + 1);
    }
  // straw wisps, rope handles
  for (let i = 0; i < 6; i++)
    m.cube(0xd8bb6a, -0.3 + i * 0.12, 0.43, z + D / 2 - 0.06, 0.006, 0.006, 0.12).rotation.set(0.2, i, 0.3);
  for (const s of [-1, 1])
    m.tube(
      0xb99863,
      [
        [s * (L / 2 + 0.004), 0.3, z - 0.08],
        [s * (L / 2 + 0.05), 0.27, z - 0.06],
        [s * (L / 2 + 0.05), 0.2, z + 0.06],
        [s * (L / 2 + 0.004), 0.17, z + 0.08],
      ],
      0.009,
      8,
      5,
    );
  if (winter) holly(m, 0.28, 0.5, z + 0.1, 1.1, 0.5);
  void h;
};

function bentwood(m: Kit, x: number, z: number, yaw: number): void {
  const k = m.sub(x, 0, z, yaw);
  const wood = 0x5a3a28;
  // four splayed rods under a caned round seat; a hoop back made from two long bent rails
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.785;
    const tx = Math.sin(a) * 0.15,
      tz = Math.cos(a) * 0.15;
    k.rod(wood, [Math.sin(a) * 0.19, 0, Math.cos(a) * 0.19], [tx, 0.44, tz], 0.014, 7);
  }
  k.torus(wood, 0, 0.3, 0, 0.16, 0.012).rotation.x = Math.PI / 2;
  k.cyl(wood, 0, 0.42, 0, 0.2, 0.2, 0.03, 20);
  k.cyl(P.kraft, 0, 0.45, 0, 0.17, 0.17, 0.012, 20);
  k.torus(tone(P.kraft, 3), 0, 0.457, 0, 0.17, 0.008).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) k.cube(tone(P.kraft, i), 0, 0.452, 0, 0.003, 0.003, 0.32).rotation.y = i * 0.52;
  k.cyl(P.berry, 0, 0.455, 0, 0.14, 0.14, 0.03, 18);
  for (const s of [-1, 1]) {
    k.tube(
      wood,
      [
        [s * 0.15, 0.44, -0.15],
        [s * 0.17, 0.65, -0.2],
        [s * 0.15, 0.82, -0.2],
      ],
      0.014,
      10,
      6,
    );
  }
  k.tube(
    wood,
    [
      [-0.15, 0.82, -0.2],
      [-0.1, 0.9, -0.22],
      [0.0, 0.93, -0.23],
      [0.1, 0.9, -0.22],
      [0.15, 0.82, -0.2],
    ],
    0.013,
    14,
    6,
  );
  k.tube(
    wood,
    [
      [-0.16, 0.7, -0.2],
      [0, 0.73, -0.215],
      [0.16, 0.7, -0.2],
    ],
    0.012,
    8,
    5,
  );
}

export const cafeSeat: Maker = (m, _w, h, _v, winter) => {
  const tz = 0.5,
    top = 0.74;
  // a two-top bistro table with marble, flanked by two chairs facing each other where the seats are
  m.turn(
    P.iron,
    0,
    0,
    tz,
    [
      [0.2, 0],
      [0.21, 0.015],
      [0.16, 0.04],
      [0.06, 0.1],
      [0.035, 0.2],
      [0.04, 0.55],
      [0.06, 0.62],
      [0.05, 0.66],
    ],
    16,
  );
  m.cyl(P.iron, 0, top - 0.09, tz, 0.22, 0.22, 0.025, 20);
  m.cyl(MARBLE, 0, top - 0.065, tz, 0.3, 0.3, 0.05, 24);
  m.torus(tone(MARBLE, 4), 0, top - 0.015, tz, 0.3, 0.007).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++)
    m.cube(
      tone(0x8d887c, i),
      -0.1 + rnd(i) * 0.2,
      top - 0.0135,
      tz - 0.1 + rnd(i + 3) * 0.2,
      0.12,
      0.002,
      0.01,
    ).rotation.y = rnd(i) * 3;
  bentwood(m, -0.6, tz, Math.PI / 2);
  bentwood(m, 0.6, tz, -Math.PI / 2);
  // a pot of tea for two, one slice of cake and a candle in a brass stick
  teapot(m, CREAM, 0.0, top - 0.012, tz - 0.02, 1.0, P.berry);
  mug(m, CREAM, -0.18, top - 0.012, tz + 0.1, 1.0, 0.3);
  mug(m, P.berry, 0.19, top - 0.012, tz - 0.1, 1.0, 2.8);
  plate(m, CREAM, -0.12, top - 0.012, tz - 0.14, 0.09, BERRY);
  m.cube(0xe3c07a, -0.12, top + 0.012, tz - 0.14, 0.06, 0.04, 0.04).rotation.y = 0.5;
  m.blob(P.berry, -0.12, top + 0.04, tz - 0.14, 0.02, 0.02, 0.02, 1, 5);
  m.cyl(P.brass, 0.17, top - 0.012, tz + 0.12, 0.025, 0.012, 0.03, 8);
  m.cyl(P.cream, 0.17, top + 0.018, tz + 0.12, 0.01, 0.01, 0.05, 6);
  m.blob(0xffc060, 0.17, top + 0.08, tz + 0.12, 0.012, 0.025, 0.012, 1, 5, true);
  // behind: a terracotta urn with a clipped bay tree, and an A-board with the tea of the day
  const pz = -h / 2 + 0.38;
  m.turn(
    P.terracotta,
    0.0,
    0,
    pz,
    [
      [0.12, 0],
      [0.16, 0.02],
      [0.2, 0.12],
      [0.24, 0.3],
      [0.22, 0.34],
      [0.26, 0.37],
      [0.22, 0.37],
    ],
    16,
  );
  m.turn(
    P.mud,
    0,
    0.36,
    pz,
    [
      [0.2, 0],
      [0.2, 0.01],
    ],
    12,
  );
  m.cyl(0x6b4a30, 0, 0.36, pz, 0.025, 0.03, 0.5, 8);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const rr = 0.18 * Math.sqrt((i + 1) / 18);
    m.blob(
      tone(P.leaf, i),
      Math.sin(a) * rr,
      0.98 + Math.cos(i * 1.7) * 0.1,
      Math.cos(a) * rr + pz,
      0.2,
      0.18,
      0.2,
      0.9,
      7,
    );
  }
  m.blob(tone(P.leafDeep, 2), 0, 1.0, pz, 0.34, 0.3, 0.34, 0.9, 9);
  m.slab(tone(WALNUT, 3), -0.6, 0.0, pz + 0.05, 0.34, 0.62, 0.03, 0.008).rotation.x = -0.14;
  m.slab(P.board, -0.6, 0.06, pz + 0.07, 0.28, 0.5, 0.01, 0.003).rotation.x = -0.14;
  stroke(m, 'TEA', P.chalk, -0.6, 0.38, pz + 0.085, 0.09, 0.008);
  stroke(m, 'CAKE', P.chalk, -0.6, 0.24, pz + 0.09, 0.07, 0.007);
  m.cube(P.berry, -0.6, 0.18, pz + 0.095, 0.2, 0.006, 0.004);
  m.rod(P.walnut, [-0.7, 0.0, pz - 0.2], [-0.66, 0.6, pz + 0.04], 0.015, 5);
  m.rod(P.walnut, [-0.5, 0.0, pz - 0.2], [-0.54, 0.6, pz + 0.04], 0.015, 5);
  if (winter) {
    holly(m, 0.0, top + 0.0, tz + 0.18, 1.2, 0.3);
    for (let i = 0; i < 7; i++)
      m.blob(
        i % 2 ? P.berry : P.gold,
        Math.sin(i * 0.9) * 0.25,
        1.0 + Math.cos(i * 2) * 0.1,
        pz + Math.cos(i * 0.9) * 0.25,
        0.04,
        0.04,
        0.04,
        1,
        5,
      );
  }
};
