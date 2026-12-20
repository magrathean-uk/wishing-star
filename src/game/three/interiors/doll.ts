import { holly, type Maker, P, rnd, tone } from './kit.ts';
import { basket, mug, pile } from './parts.ts';

const ROSE = 0xc98981;
const PLUM = 0x7b3b5a;
const LILAC = 0x9d89ad;
const SAGE = 0x8fa88f;
const IVORY = 0xf0e6cd;
const WHITE_OAK = 0xd9c39a;

function heart(s: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 28; i++) {
    const t = (i / 28) * Math.PI * 2;
    pts.push([
      (16 * Math.sin(t) ** 3 * s) / 16,
      ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s) / 16,
    ]);
  }
  return pts;
}

export const dollBed: Maker = (m, _w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const L = 0.76,
    W = 0.84;
  const z0 = back + L / 2 - 0.01;
  const quilt = [PLUM, 0x4f7c7c, P.berry, LILAC][v % 4]!;
  // white-painted frame, a scrolling headboard with a heart, and four slim canopy posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * (W / 2 - 0.03),
        pz = z0 + sz * (L / 2 - 0.03);
      const high = sz < 0 ? 1.52 : 1.45;
      m.turn(
        IVORY,
        px,
        0,
        pz,
        [
          [0.03, 0],
          [0.035, 0.03],
          [0.02, 0.06],
          [0.026, 0.1],
          [0.02, 0.16],
          [0.018, 0.9],
          [0.026, 0.95],
          [0.018, 1.0],
          [0.016, high - 0.04],
          [0.026, high - 0.02],
        ],
        10,
      );
      m.blob(P.brassHi, px, high, pz, 0.05, 0.05, 0.05, 1, 7);
    }
  }
  m.slab(IVORY, 0, 0.0, z0 - L / 2 + 0.03, W, 1.15, 0.045, 0.012);
  m.slab(tone(ROSE, 3), 0, 0.3, z0 - L / 2 + 0.057, W - 0.14, 0.78, 0.014, 0.006);
  const hr = m.flat(PLUM, heart(0.13), 0.02, 0, 0.84, z0 - L / 2 + 0.067);
  hr.scale.set(1, 1, 1);
  for (let i = 0; i < 5; i++) m.blob(P.brassHi, -0.24 + i * 0.12, 1.1, z0 - L / 2 + 0.06, 0.035, 0.035, 0.03, 1, 6);
  m.slab(IVORY, 0, 0.0, z0 + L / 2 - 0.03, W, 0.55, 0.04, 0.01);
  for (const sx of [-1, 1]) m.slab(IVORY, sx * (W / 2 - 0.03), 0.2, z0, 0.04, 0.2, L - 0.05, 0.008);
  // mattress, sheets and the plum quilt with a scalloped hem and embroidery
  m.slab(0xe9dfc6, 0, 0.26, z0 + 0.0, W - 0.1, 0.1, L - 0.1, 0.026);
  m.slab(tone(quilt, 1), 0, 0.34, z0 + 0.14, W - 0.08, 0.05, L * 0.62, 0.02);
  for (let i = 0; i < 6; i++)
    m.blob(tone(quilt, 3), -W / 2 + 0.12 + i * 0.123, 0.33, z0 + 0.14 + L * 0.31, 0.12, 0.1, 0.07, 0.9, 7);
  for (const sx of [-1, 1])
    for (let i = 0; i < 6; i++)
      m.blob(tone(quilt, 3), sx * (W / 2 - 0.04), 0.33, z0 - 0.3 + i * 0.12, 0.07, 0.1, 0.1, 0.9, 7);
  for (let i = 0; i < 6; i++) {
    const fx = -0.22 + (i % 3) * 0.22,
      fz = z0 + 0.1 + Math.floor(i / 3) * 0.2;
    for (let p = 0; p < 5; p++)
      m.blob(
        p % 2 ? P.cream : ROSE,
        fx + Math.cos(p * 1.26) * 0.03,
        0.368,
        fz + Math.sin(p * 1.26) * 0.03,
        0.03,
        0.01,
        0.03,
        1,
        5,
      );
    m.blob(P.mustard, fx, 0.372, fz, 0.02, 0.01, 0.02, 1, 5);
  }
  m.cube(IVORY, 0, 0.375, z0 - 0.08, W - 0.1, 0.02, 0.05);
  // pillows with lace trim
  for (const sx of [-1, 1]) {
    const p = m.pillow(tone(IVORY, 4), sx * 0.2, 0.4, z0 - L / 2 + 0.17, 0.32, 0.1, 0.24, 12);
    p.rotation.set(-0.15, sx * 0.08, 0);
    for (let i = 0; i < 6; i++)
      m.cube(P.cream, sx * 0.2 - 0.12 + i * 0.048, 0.38, z0 - L / 2 + 0.29, 0.03, 0.03, 0.006);
  }
  // sheer drapes tied back at the head posts and a gathered valance
  for (const sx of [-1, 1]) {
    const dx = sx * (W / 2 - 0.02);
    for (let i = 0; i < 3; i++)
      m.slab(
        tone(IVORY, i + 2),
        dx + sx * 0.018 * i,
        0.55 + i * 0.0,
        z0 - L / 2 + 0.06 + i * 0.04,
        0.012,
        0.95 - i * 0.05,
        0.04,
        0.003,
      );
    m.tube(
      P.rose,
      [
        [dx - sx * 0.01, 0.9, z0 - L / 2 + 0.02],
        [dx + sx * 0.02, 0.93, z0 - L / 2 + 0.05],
        [dx - sx * 0.01, 0.9, z0 - L / 2 + 0.08],
      ],
      0.008,
      6,
      4,
    );
  }
  for (const sx of [-1, 1])
    m.rod(
      IVORY,
      [sx * (W / 2 - 0.03), 1.43, z0 - L / 2 + 0.03],
      [sx * (W / 2 - 0.03), 1.43, z0 + L / 2 - 0.03],
      0.012,
      6,
    );
  for (const sz of [-1, 1])
    m.rod(
      IVORY,
      [-W / 2 + 0.03, 1.43, z0 + sz * (L / 2 - 0.03)],
      [W / 2 - 0.03, 1.43, z0 + sz * (L / 2 - 0.03)],
      0.012,
      6,
    );
  // a swag of sheer cream gathered over the rails, open enough to see the bed beneath
  for (const sz of [-1, 1])
    m.tube(
      tone(IVORY, 2),
      [
        [-W / 2 + 0.03, 1.42, z0 + sz * (L / 2 - 0.03)],
        [-W / 4, 1.3, z0 + sz * (L / 2 - 0.03)],
        [0, 1.36, z0 + sz * (L / 2 - 0.03)],
        [W / 4, 1.3, z0 + sz * (L / 2 - 0.03)],
        [W / 2 - 0.03, 1.42, z0 + sz * (L / 2 - 0.03)],
      ],
      0.03,
      20,
      6,
    );
  for (let i = 0; i < 9; i++) {
    const sx = -W / 2 + 0.05 + i * ((W - 0.1) / 8);
    m.blob(tone(ROSE, i), sx, 1.36, z0 + L / 2 - 0.02, (W - 0.1) / 8, 0.1, 0.04, 0.85, 8);
    m.blob(P.cream, sx, 1.3, z0 + L / 2 - 0.015, 0.028, 0.028, 0.028, 1, 5);
  }
  // fairy lights looped along the canopy rail
  const lights: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++)
    lights.push([-W / 2 + (i * W) / 8, 1.36 - Math.sin((i / 8) * Math.PI) * 0.0 - (i % 2) * 0.04, z0 + L / 2 - 0.0]);
  m.tube(P.iron, lights, 0.004, 24, 3);
  for (let i = 0; i <= 8; i++)
    m.blob(
      i % 2 ? 0xffd36a : 0xff9fb0,
      lights[i]![0],
      lights[i]![1] - 0.025,
      lights[i]![2],
      0.026,
      0.034,
      0.026,
      1,
      5,
      true,
    );
  if (winter) holly(m, W / 2 - 0.1, 0.36, z0 + 0.3, 1.2, 0.4);
};

export const dollTeddy: Maker = (m, _w, _h, v, winter) => {
  const fur = [0xb9835a, 0xd2b38c, 0xa8785e, 0xc9a0a0][v % 4]!;
  const z = 0.0;
  // a seated, floppy bear built from many soft tufts, with a patched belly, a satin bow and button eyes
  const lump = (c: number, x: number, y: number, zz: number, w: number, h: number, d: number) => {
    m.blob(c, x, y, zz, w, h, d, 0.8, 9);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + x * 9;
      m.blob(
        tone(c, i + 1),
        x + Math.sin(a) * w * 0.3,
        y + Math.cos(a * 1.3) * h * 0.25,
        zz + Math.cos(a) * d * 0.3,
        w * 0.5,
        h * 0.45,
        d * 0.5,
        0.8,
        6,
      );
    }
  };
  lump(fur, 0, 0.18, z, 0.34, 0.32, 0.3);
  lump(tone(fur, 3), 0, 0.44, z + 0.02, 0.26, 0.24, 0.24);
  for (const s of [-1, 1]) {
    const ear = m.blob(fur, s * 0.1, 0.58, z, 0.1, 0.1, 0.06, 0.9, 7);
    ear.rotation.z = s * 0.3;
    m.blob(tone(ROSE, 2), s * 0.1, 0.58, z + 0.02, 0.06, 0.06, 0.03, 1, 6);
    lump(tone(fur, 1), s * 0.19, 0.2, z + 0.1, 0.1, 0.18, 0.12);
    lump(tone(fur, 2), s * 0.2, 0.3, z + 0.02, 0.1, 0.22, 0.1);
    m.blob(P.ebony, s * 0.05, 0.47, z + 0.115, 0.022, 0.022, 0.012, 1, 5);
    m.blob(P.brassHi, s * 0.05, 0.47, z + 0.13, 0.014, 0.014, 0.004, 1, 4);
    m.blob(P.cream, s * 0.08, 0.04, z + 0.2, 0.07, 0.05, 0.12, 0.9, 6);
    lump(tone(fur, 3), s * 0.1, 0.04, z + 0.15, 0.13, 0.09, 0.2);
  }
  m.blob(IVORY, 0, 0.43, z + 0.14, 0.12, 0.09, 0.09, 0.9, 8);
  m.blob(P.ebony, 0, 0.45, z + 0.185, 0.036, 0.024, 0.024, 1, 6);
  m.cube(P.ebony, 0, 0.41, z + 0.185, 0.003, 0.03, 0.003);
  m.cube(P.ebony, -0.02, 0.395, z + 0.185, 0.04, 0.003, 0.003).rotation.z = 0.2;
  m.cube(P.ebony, 0.02, 0.395, z + 0.185, 0.04, 0.003, 0.003).rotation.z = -0.2;
  // belly patch with stitches
  m.blob(tone(P.mustard, 1), 0.06, 0.19, z + 0.145, 0.1, 0.1, 0.015, 1, 7);
  for (let i = 0; i < 8; i++)
    m.cube(
      P.cream,
      0.06 + Math.cos(i * 0.785) * 0.05,
      0.19 + Math.sin(i * 0.785) * 0.05,
      z + 0.155,
      0.01,
      0.004,
      0.003,
    ).rotation.z = i * 0.785 + 1.5;
  // satin bow at the neck
  for (const s of [-1, 1]) {
    const loop = m.blob(P.berry, s * 0.05, 0.32, z + 0.115, 0.07, 0.05, 0.03, 0.9, 7);
    loop.rotation.z = s * 0.35;
  }
  m.blob(tone(P.berry, 3), 0, 0.32, z + 0.125, 0.03, 0.03, 0.03, 1, 5);
  if (winter) {
    m.blob(P.snow, 0.0, 0.595, z, 0.2, 0.05, 0.2, 0.9, 8);
    m.blob(P.berry, 0.07, 0.63, z, 0.07, 0.07, 0.07, 1, 6);
    m.cube(P.snow, 0.07, 0.675, z, 0.025, 0.025, 0.025);
  }
};

export const dollCraft: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const W = w - 0.1;
  const top = 0.76;
  const zc = back + 0.32;
  // a pale oak table with scalloped apron and tapered legs
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      m.cyl(tone(WHITE_OAK, 1), sx * (W / 2 - 0.08), 0, zc + sz * 0.24, 0.02, 0.034, top - 0.06, 8);
  for (let i = 0; i < 9; i++)
    m.blob(
      tone(ROSE, i),
      -W / 2 + 0.17 + i * ((W - 0.34) / 8),
      top - 0.14,
      zc + 0.31,
      (W - 0.34) / 8 + 0.01,
      0.1,
      0.02,
      0.9,
      8,
    );
  m.slab(tone(ROSE, 2), 0, top - 0.17, zc + 0.31, W - 0.1, 0.07, 0.02, 0.006);
  m.slab(tone(WHITE_OAK, 2), 0, top - 0.06, zc, W, 0.06, 0.68, 0.014);
  m.slab(tone(IVORY, 1), 0.0, top, zc + 0.0, W - 0.12, 0.012, 0.58, 0.004);
  // quilted pink cutting mat on the left, in front of the window sill
  m.slab(tone(SAGE, 1), -0.55, top + 0.012, zc + 0.12, 0.6, 0.008, 0.36, 0.002);
  for (let i = 0; i < 8; i++) m.cube(tone(SAGE, 3), -0.82 + i * 0.075, top + 0.02, zc + 0.12, 0.003, 0.002, 0.34);
  // felt pieces, scissors and a pincushion
  for (let i = 0; i < 4; i++)
    m.flat([ROSE, LILAC, P.mustard, SAGE][i]!, heart(0.05), 0.006, -0.7 + i * 0.1, top + 0.016, zc + 0.14).rotation.set(
      -Math.PI / 2,
      0,
      i * 0.5,
    );
  m.bar(P.brassHi, [-0.4, top + 0.02, zc + 0.15], [-0.32, top + 0.02, zc + 0.04], 0.012, 0.004);
  m.bar(P.brassHi, [-0.32, top + 0.02, zc + 0.15], [-0.4, top + 0.02, zc + 0.04], 0.012, 0.004);
  m.blob(P.berry, -0.22, top + 0.04, zc + 0.22, 0.09, 0.06, 0.09, 0.9, 8);
  for (let i = 0; i < 6; i++)
    m.cube(
      i % 2 ? P.cream : P.mustard,
      -0.22 + Math.sin(i * 1.1) * 0.025,
      top + 0.075,
      zc + 0.22 + Math.cos(i * 1.1) * 0.025,
      0.004,
      0.04,
      0.004,
    ).rotation.set(0.3 * Math.cos(i), 0, 0.3 * Math.sin(i));
  // a tiny treadle-style sewing machine on the right half, set forward of the sill
  const sx = 0.45,
    sz = zc + 0.1;
  m.slab(0x2f2a2e, sx, top, sz, 0.34, 0.03, 0.18, 0.008);
  m.slab(0x3b3236, sx, top + 0.03, sz - 0.02, 0.3, 0.1, 0.1, 0.012);
  m.slab(0x3b3236, sx + 0.12, top + 0.13, sz - 0.02, 0.08, 0.12, 0.1, 0.012);
  m.slab(0x3b3236, sx - 0.02, top + 0.2, sz - 0.02, 0.26, 0.05, 0.1, 0.012);
  m.disc(P.brassHi, sx - 0.17, top + 0.14, sz + 0.03, 0.05, 0.01, 14);
  m.disc(P.berry, sx - 0.17, top + 0.14, sz + 0.036, 0.03, 0.01, 12);
  m.cube(P.brassHi, sx - 0.13, top + 0.15, sz + 0.0, 0.004, 0.04, 0.004);
  m.cyl(P.brass, sx - 0.12, top + 0.04, sz + 0.06, 0.008, 0.008, 0.14, 6);
  m.blob(P.iron, sx - 0.12, top + 0.012, sz - 0.0, 0.1, 0.02, 0.06, 0.9, 6);
  m.blob(P.cream, sx + 0.14, top + 0.255, sz - 0.02, 0.07, 0.07, 0.07, 1, 7);
  m.cyl(P.cream, sx + 0.14, top + 0.23, sz - 0.02, 0.01, 0.01, 0.03, 6);
  m.blob(ROSE, sx + 0.1, top + 0.045, sz + 0.07, 0.14, 0.04, 0.06, 0.9, 7);
  // thread reels, buttons in a saucer, a basket of yarn
  const reels = [P.berry, P.mustard, LILAC, SAGE, P.rust];
  for (let i = 0; i < 5; i++) {
    m.cyl(P.walnut, 0.0 + i * 0.045, top, zc - 0.2, 0.016, 0.016, 0.06, 8);
    m.cyl(reels[i]!, 0.0 + i * 0.045, top + 0.005, zc - 0.2, 0.02, 0.02, 0.05, 8);
  }
  m.cyl(IVORY, 0.12, top, zc + 0.2, 0.07, 0.05, 0.02, 14);
  for (let i = 0; i < 14; i++)
    m.cyl(
      [P.berry, P.cream, P.mustard, P.teal][i % 4]!,
      0.12 + Math.sin(i * 2.4) * 0.04 * rnd(i + 1),
      top + 0.02 + (i > 8 ? 0.01 : 0),
      zc + 0.2 + Math.cos(i * 2.4) * 0.04 * rnd(i + 1),
      0.012,
      0.012,
      0.005,
      6,
    );
  basket(m, 0xb89358, -0.8, 0.0, zc + 0.04, 0.13, 0.17, false);
  for (let i = 0; i < 3; i++)
    m.blob(
      [ROSE, LILAC, P.mustard][i]!,
      -0.8 + Math.sin(i * 2.1) * 0.05,
      0.2,
      zc + 0.04 + Math.cos(i * 2.1) * 0.05,
      0.1,
      0.1,
      0.1,
      1,
      8,
    );
  // bunting from the shelf edge with scalloped flags
  const bz = zc - 0.3;
  m.tube(
    P.kraft,
    [
      [0.1, top + 0.5, bz],
      [0.35, top + 0.4, bz],
      [0.7, top + 0.4, bz],
      [W / 2 - 0.05, top + 0.5, bz],
    ],
    0.005,
    20,
    3,
  );
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const px = 0.14 + t * (W / 2 - 0.2);
    const py = top + 0.46 - Math.sin(t * Math.PI) * 0.06 - 0.02;
    m.flat(
      [ROSE, P.cream, LILAC, SAGE, P.mustard][i % 5]!,
      [
        [-0.05, 0],
        [0.05, 0],
        [0.0, -0.1],
      ],
      0.006,
      px,
      py,
      bz + 0.002,
    );
  }
  // paper garland bow on the table edge, and a mug of pens
  mug(m, 0xb6c8b0, 0.6, top, zc - 0.22, 1.0, 1);
  for (let i = 0; i < 4; i++)
    m.rod(
      [P.berry, P.teal, P.mustard, P.plum][i]!,
      [0.6, top + 0.08, zc - 0.22],
      [0.6 + (i - 1.5) * 0.02, top + 0.16, zc - 0.22 + (i % 2) * 0.01],
      0.005,
      4,
    );
  pile(m, 0.3, top, zc - 0.2, 3, 0.2, v);
  if (winter) {
    holly(m, 0.0, top + 0.01, zc + 0.05, 1.2, 0.2);
    for (let i = 0; i < 5; i++)
      m.flat(
        i % 2 ? P.cream : P.berry,
        [
          [0, 0.03],
          [0.008, 0.008],
          [0.03, 0],
          [0.008, -0.008],
          [0, -0.03],
          [-0.008, -0.008],
          [-0.03, 0],
          [-0.008, 0.008],
        ],
        0.004,
        -0.7 + i * 0.35,
        top + 0.3,
        bz + 0.01,
      );
  }
};

export const dollSofa: Maker = (root, _w, h, v, winter) => {
  // slightly smaller than its footprint: it is a doll-sized sofa with a tail
  const m = root.sub(0, 0, 0);
  m.scale.setScalar(0.92);
  const back = -h / 2 + 0.15;
  const zc = back + 0.4;
  const velvet = [PLUM, 0x4f7c7c, 0x9a5a6c, 0x6b6f98][v % 4]!;
  const trim = ROSE;
  // gilt bun feet
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      m.turn(
        P.brass,
        sx * 0.36,
        0,
        zc + sz * 0.3,
        [
          [0.025, 0],
          [0.04, 0.02],
          [0.03, 0.07],
          [0.04, 0.1],
        ],
        8,
      );
  m.slab(tone(velvet, 0), 0, 0.1, zc, 0.86, 0.17, 0.76, 0.02);
  m.pillow(tone(velvet, 3), 0, 0.33, zc + 0.06, 0.62, 0.17, 0.58, 14);
  m.cube(trim, 0, 0.405, zc + 0.35, 0.58, 0.005, 0.01);
  // a back that rises into two cat ears (kept under the window sill), with whisker stitches and button eyes
  m.slab(tone(velvet, 1), 0, 0.25, back + 0.1, 0.88, 0.44, 0.14, 0.02);
  m.pillow(tone(velvet, 2), 0, 0.56, back + 0.14, 0.7, 0.4, 0.15, 14).rotation.x = -0.12;
  for (const s of [-1, 1]) {
    m.flat(
      tone(velvet, 1),
      [
        [-0.07, 0],
        [0.07, 0],
        [s * 0.02, 0.15],
      ],
      0.1,
      s * 0.3,
      0.62,
      back + 0.12,
    ).rotation.z = s * -0.1;
    m.flat(
      ROSE,
      [
        [-0.04, 0],
        [0.04, 0],
        [s * 0.012, 0.085],
      ],
      0.012,
      s * 0.3,
      0.64,
      back + 0.175,
    ).rotation.z = s * -0.1;
    m.blob(P.mustard, s * 0.12, 0.55, back + 0.226, 0.075, 0.075, 0.016, 1, 8);
    m.blob(P.ebony, s * 0.12, 0.55, back + 0.236, 0.045, 0.06, 0.01, 1, 7);
    m.blob(P.cream, s * 0.108, 0.565, back + 0.242, 0.014, 0.014, 0.004, 1, 4);
    for (let i = 0; i < 3; i++) {
      m.bar(P.cream, [s * 0.22, 0.46 + i * 0.02, back + 0.228], [s * 0.4, 0.43 + i * 0.07, back + 0.228], 0.005, 0.003);
    }
  }
  m.blob(ROSE, 0, 0.5, back + 0.228, 0.04, 0.03, 0.012, 1, 6);
  m.cube(P.ebony, 0, 0.47, back + 0.228, 0.003, 0.03, 0.003);
  // rolled arms with brass nails
  for (const s of [-1, 1]) {
    const ax = s * 0.36;
    m.slab(tone(velvet, 1), ax * 1.2, 0.17, zc + 0.02, 0.14, 0.2, 0.78, 0.014);
    m.lay(tone(velvet, 4), s * 0.43, 0.42, zc + 0.02, 0.085, 0.76, 'z', 12);
    for (let i = 0; i < 5; i++) m.cube(P.brassHi, s * 0.5, 0.24, zc - 0.28 + i * 0.14, 0.006, 0.014, 0.014);
  }
  // curled tail down the right arm and a toy mouse
  m.tube(
    tone(velvet, 4),
    [
      [0.43, 0.5, zc + 0.3],
      [0.5, 0.42, zc + 0.35],
      [0.5, 0.25, zc + 0.4],
      [0.44, 0.14, zc + 0.43],
      [0.36, 0.12, zc + 0.46],
    ],
    0.032,
    16,
    7,
  );
  m.blob(ROSE, 0.36, 0.12, zc + 0.46, 0.06, 0.06, 0.06, 1, 7);
  m.blob(IVORY, -0.2, 0.46, zc + 0.12, 0.08, 0.04, 0.05, 0.9, 7);
  m.blob(P.ebony, -0.17, 0.47, zc + 0.14, 0.012, 0.012, 0.012, 1, 4);
  // a lace-edged cushion with a bow
  const c = m.sub(0.17, 0.5, zc - 0.08);
  c.rotation.set(-0.3, 0.3, 0.1);
  c.pillow(IVORY, 0, 0, 0, 0.26, 0.09, 0.24, 10);
  for (let i = 0; i < 6; i++)
    c.blob(i % 2 ? ROSE : LILAC, Math.cos(i * 1.05) * 0.04, 0.04, Math.sin(i * 1.05) * 0.04, 0.045, 0.012, 0.045, 1, 5);
  if (winter) holly(m, -0.43, 0.505, zc + 0.15, 1.2, 0.3);
};

export const tinyStair: Maker = (m, _w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const W = 0.7;
  const steps = 5;
  const rise = 0.15,
    run = 0.145;
  const zFront = 0.4;
  const runner = [P.berry, PLUM, 0x4f7c7c, LILAC][v % 4]!;
  // five little steps, white-painted stringers, a rose runner held by brass rods, and a baluster rail either side
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.02);
    const poly: [number, number][] = [
      [zFront, 0],
      [zFront, rise],
    ];
    for (let i = 1; i < steps; i++) {
      poly.push([zFront - i * run, rise * i]);
      poly.push([zFront - i * run, rise * (i + 1)]);
    }
    poly.push([zFront - steps * run, rise * steps], [zFront - steps * run, 0]);
    const st = m.flat(
      tone(IVORY, s > 0 ? 3 : 1),
      poly.map(([zz, y]) => [-zz, y] as [number, number]),
      0.04,
      x,
      0,
      0,
    );
    st.rotation.y = Math.PI / 2;
    st.position.set(x, 0, 0);
  }
  for (let i = 0; i < steps; i++) {
    const zf = zFront - i * run;
    const y = i * rise;
    m.slab(tone(WHITE_OAK, i), 0, y, zf - run / 2, W, rise, run, 0.008);
    m.slab(tone(runner, i), 0, y + rise - 0.002, zf - run / 2 + 0.01, W - 0.2, 0.012, run - 0.016, 0.004);
    m.slab(tone(runner, i + 2), 0, y + 0.01, zf + 0.002, W - 0.2, rise - 0.02, 0.01, 0.003);
    m.lay(P.brassHi, 0, y + rise - 0.002, zf - run / 2 + 0.01, 0.008, W - 0.16, 'x', 6);
    // balusters
    for (const s of [-1, 1]) {
      m.cyl(IVORY, s * (W / 2 + 0.02), y + rise, zf - run / 2, 0.01, 0.014, 0.28, 6);
    }
  }
  // handrails following the slope, newel posts with acorn caps
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.02);
    m.rod(
      WHITE_OAK,
      [x, rise + 0.3, zFront - 0.05],
      [x, rise * steps + 0.3 - 0.02, zFront - steps * run + 0.04],
      0.016,
      8,
    );
    m.turn(
      IVORY,
      x,
      0,
      zFront + 0.02,
      [
        [0.034, 0],
        [0.04, 0.03],
        [0.026, 0.07],
        [0.03, 0.5],
        [0.04, 0.52],
        [0.036, 0.57],
      ],
      10,
    );
    m.blob(P.brassHi, x, 0.62, zFront + 0.02, 0.06, 0.07, 0.06, 0.9, 7);
    m.turn(
      IVORY,
      x,
      rise * steps,
      zFront - steps * run + 0.02,
      [
        [0.034, 0],
        [0.026, 0.04],
        [0.026, 0.5],
        [0.036, 0.52],
      ],
      10,
    );
    m.blob(P.brassHi, x, rise * steps + 0.55, zFront - steps * run + 0.02, 0.06, 0.07, 0.06, 0.9, 7);
  }
  // landing and a round fairy door set into the wall, with a brass knob and a lantern
  const lz = back + 0.1;
  m.slab(tone(WHITE_OAK, 3), 0, rise * steps - 0.02, lz + 0.03, W, 0.03, 0.18, 0.008);
  m.slab(tone(IVORY, 2), 0, 0.0, lz, W, rise * steps, 0.2, 0.008);
  const dh = 0.5;
  m.slab(tone(PLUM, 2), 0, rise * steps + 0.0, back + 0.03, 0.34, dh, 0.03, 0.008);
  m.blob(tone(PLUM, 2), 0, rise * steps + dh, back + 0.03, 0.34, 0.2, 0.03, 0.9, 12);
  m.slab(tone(PLUM, 4), 0, rise * steps + 0.04, back + 0.05, 0.22, dh - 0.04, 0.012, 0.004);
  m.blob(tone(PLUM, 4), 0, rise * steps + dh - 0.02, back + 0.05, 0.22, 0.12, 0.012, 0.9, 10);
  m.blob(P.brassHi, 0.09, rise * steps + 0.25, back + 0.075, 0.03, 0.03, 0.03, 1, 6);
  for (let i = 0; i < 3; i++) m.cube(P.brass, -0.15, rise * steps + 0.08 + i * 0.15, back + 0.05, 0.03, 0.04, 0.01);
  for (const s of [-1, 1]) m.slab(IVORY, s * 0.2, rise * steps, back + 0.04, 0.04, dh + 0.06, 0.03, 0.008);
  m.tube(
    P.iron,
    [
      [0.3, 1.2, lz + 0.05],
      [0.3, 1.1, lz + 0.05],
    ],
    0.005,
    4,
    4,
  );
  m.cyl(P.brass, 0.3, 1.0, lz + 0.06, 0.035, 0.05, 0.1, 8);
  m.blob(0xffcf74, 0.3, 1.03, lz + 0.06, 0.06, 0.08, 0.06, 1, 7, true);
  m.rod(P.iron, [0.3, 1.12, lz + 0.06], [0.3, 1.3, lz + 0.06], 0.004, 4);
  // a tiny rosette of flowers on the bottom newel
  for (let i = 0; i < 5; i++)
    m.blob(
      [ROSE, P.cream, LILAC][i % 3]!,
      -(W / 2 + 0.02) + Math.sin(i * 1.26) * 0.03,
      0.67 + Math.cos(i * 1.26) * 0.03,
      zFront + 0.04,
      0.035,
      0.035,
      0.03,
      1,
      6,
    );
  if (winter) holly(m, W / 2 + 0.02, 0.66, zFront + 0.03, 1.1, 0.5);
};

export const dollVase: Maker = (m, _w, _h, v, winter) => {
  const z = 0.0;
  // a turned stand with a thrown lilac vase; poppies, wheat and bells on supple stems
  m.cyl(P.walnut, 0, 0, z, 0.2, 0.22, 0.04, 16);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    m.rod(
      P.walnut,
      [Math.sin(a) * 0.18, 0.04, Math.cos(a) * 0.18 + z],
      [Math.sin(a) * 0.12, 0.38, Math.cos(a) * 0.12 + z],
      0.018,
      7,
    );
  }
  m.cyl(tone(P.walnut, 3), 0, 0.37, z, 0.17, 0.17, 0.03, 16);
  const vase = [LILAC, 0x8aa89a, ROSE, 0x8da0c0][v % 4]!;
  m.turn(
    vase,
    0,
    0.4,
    z,
    [
      [0.07, 0],
      [0.12, 0.02],
      [0.16, 0.12],
      [0.15, 0.24],
      [0.09, 0.34],
      [0.065, 0.4],
      [0.085, 0.45],
      [0.075, 0.45],
      [0.05, 0.42],
      [0.05, 0.1],
    ],
    20,
  );
  m.torus(P.cream, 0, 0.58, z, 0.15, 0.007).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++)
    m.blob(
      P.cream,
      Math.sin(i * 1.05) * 0.145,
      0.55 + (i % 2) * 0.04,
      Math.cos(i * 1.05) * 0.145 + z,
      0.05,
      0.05,
      0.012,
      1,
      6,
    );
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const fx = Math.sin(a) * 0.16,
      fz = Math.cos(a) * 0.16 + z;
    m.blob(i % 2 ? P.rose : P.cream, fx, 0.6 + (i % 3) * 0.04, fz, 0.06, 0.04, 0.05, 1, 6);
  }
  const heads = winter ? [P.berry, 0xefeef2, P.berry] : [0xd9442f, 0xe8703a, P.berry];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + v;
    const hgt = 0.98 + rnd(i) * 0.5;
    const rr = 0.04 + 0.12 * rnd(i + 3);
    const tx = Math.sin(a) * rr * 1.4,
      tz = Math.cos(a) * rr * 1.4 + z;
    m.tube(
      0x6c8a4a,
      [
        [0, 0.86, z],
        [tx * 0.4, 0.86 + hgt * 0.3, tz * 0.4],
        [tx * 0.8, 0.86 + hgt * 0.5, tz * 0.8],
        [tx, 0.86 + hgt * 0.5 + 0.1, tz],
      ],
      0.007,
      10,
      5,
    );
    const c = heads[i % heads.length]!;
    for (let p = 0; p < 4; p++) {
      const pa = p * 1.571 + i;
      const pt = m.blob(
        tone(c, p + i),
        tx + Math.sin(pa) * 0.035,
        0.86 + hgt * 0.5 + 0.13,
        tz + Math.cos(pa) * 0.035,
        0.08,
        0.04,
        0.07,
        0.9,
        7,
      );
      pt.rotation.set(Math.cos(pa) * 0.6, 0, -Math.sin(pa) * 0.6);
    }
    m.blob(P.ebony, tx, 0.86 + hgt * 0.5 + 0.12, tz, 0.04, 0.03, 0.04, 1, 6);
    m.blob(0x6c8a4a, tx, 0.86 + hgt * 0.5 + 0.11, tz, 0.025, 0.04, 0.025, 1, 5);
  }
  // sprays of wheat
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.4;
    const tx = Math.sin(a) * 0.14,
      tz = Math.cos(a) * 0.14 + z;
    m.tube(
      0xc9a85a,
      [
        [0, 0.86, z],
        [tx * 0.5, 1.2, tz * 0.5],
        [tx, 1.52 + (i % 2) * 0.05, tz],
      ],
      0.005,
      10,
      4,
    );
    for (let k = 0; k < 6; k++) {
      m.leaf(
        tone(0xd3b268, k + i),
        tx,
        1.52 + (i % 2) * 0.05 + k * 0.03 - 0.1,
        tz,
        0.07,
        0.025,
        a + (k % 2 ? 0.4 : -0.4),
        1.0,
      );
    }
  }
  // trailing bells and a tiny brass tag
  m.tube(
    P.brassHi,
    [
      [0.15, 0.6, z + 0.05],
      [0.25, 0.5, z + 0.1],
      [0.2, 0.42, z + 0.2],
    ],
    0.005,
    8,
    4,
  );
  m.blob(P.brassHi, 0.2, 0.4, z + 0.2, 0.04, 0.05, 0.04, 1, 6);
  if (winter) holly(m, -0.2, 0.04, z + 0.2, 1.2, 0.5);
};

export const dollCatbed: Maker = (m, _w, _h, v, winter) => {
  const z = 0.0;
  const cat = [0xc9803f, 0x8a8f96, 0x3b3532, 0xd8c9aa][v % 4]!;
  const stripe = tone(cat, 0, 0.4);
  // plush bolster ring in plum with cream cushion and a dished interior
  m.torus(PLUM, 0, 0.1, z, 0.31, 0.1).rotation.x = Math.PI / 2;
  m.cyl(tone(PLUM, 1), 0, 0.0, z, 0.36, 0.36, 0.04, 24);
  m.cyl(IVORY, 0, 0.04, z, 0.28, 0.28, 0.05, 24);
  m.blob(tone(IVORY, 3), 0, 0.075, z, 0.5, 0.06, 0.5, 0.8, 14);
  for (let i = 0; i < 8; i++)
    m.blob(tone(P.cream, i), Math.sin(i * 0.785) * 0.22, 0.09, Math.cos(i * 0.785) * 0.22 + z, 0.07, 0.035, 0.07, 1, 5);
  // a sleeping cat, curled nose-to-tail
  m.tube(
    cat,
    [
      [0.12, 0.14, z + 0.14],
      [0.2, 0.15, z + 0.0],
      [0.1, 0.16, z - 0.15],
      [-0.08, 0.16, z - 0.2],
      [-0.2, 0.15, z - 0.08],
      [-0.2, 0.14, z + 0.08],
    ],
    0.095,
    20,
    10,
  );
  m.blob(cat, 0.05, 0.19, z - 0.03, 0.34, 0.16, 0.3, 0.8, 11);
  for (let i = 0; i < 6; i++) {
    const a = i * 0.9;
    m.bar(
      stripe,
      [Math.cos(a) * 0.16 - 0.0, 0.26, Math.sin(a) * 0.16 + z - 0.04],
      [Math.cos(a) * 0.19, 0.17, Math.sin(a) * 0.19 + z - 0.04],
      0.012,
      0.01,
    );
  }
  const hx = -0.2,
    hz = z + 0.1;
  m.blob(tone(cat, 3), hx, 0.17, hz, 0.15, 0.13, 0.15, 0.85, 10);
  for (const s of [-1, 1]) {
    m.flat(
      tone(cat, 1),
      [
        [-0.03, 0],
        [0.03, 0],
        [0, 0.07],
      ],
      0.016,
      hx + s * 0.05,
      0.22,
      hz - 0.02,
    ).rotation.z = s * -0.2;
    m.flat(
      ROSE,
      [
        [-0.015, 0],
        [0.015, 0],
        [0, 0.04],
      ],
      0.004,
      hx + s * 0.05,
      0.225,
      hz - 0.012,
    ).rotation.z = s * -0.2;
    m.bar(P.ebony, [hx + s * 0.03, 0.18, hz + 0.07], [hx + s * 0.06, 0.18, hz + 0.065], 0.008, 0.003);
  }
  m.blob(ROSE, hx, 0.165, hz + 0.075, 0.02, 0.014, 0.01, 1, 5);
  m.blob(P.cream, hx - 0.0, 0.15, hz + 0.065, 0.06, 0.05, 0.04, 1, 6);
  // paws tucked under the chin and a white-tipped tail across the nose
  for (const s of [-1, 1]) m.blob(P.cream, hx + s * 0.04, 0.12, hz + 0.1, 0.045, 0.035, 0.06, 0.9, 6);
  m.tube(
    cat,
    [
      [-0.16, 0.14, z + 0.14],
      [-0.26, 0.15, z + 0.12],
      [-0.3, 0.16, z + 0.02],
    ],
    0.03,
    10,
    6,
  );
  m.blob(P.cream, -0.3, 0.16, z + 0.02, 0.055, 0.055, 0.055, 1, 6);
  // wool mouse toy and a tiny brass name tag
  m.blob(P.rose, 0.27, 0.12, z + 0.2, 0.08, 0.05, 0.05, 0.9, 7);
  m.tube(
    P.cream,
    [
      [0.31, 0.12, z + 0.2],
      [0.36, 0.1, z + 0.23],
      [0.38, 0.06, z + 0.2],
    ],
    0.004,
    8,
    4,
  );
  m.cyl(P.brassHi, 0.22, 0.11, z - 0.02, 0.014, 0.014, 0.004, 8);
  if (winter) {
    m.blob(P.berry, -0.2, 0.28, hz, 0.12, 0.04, 0.12, 0.9, 8);
    m.blob(P.snow, -0.2, 0.31, hz, 0.1, 0.03, 0.1, 0.9, 8);
    m.blob(P.snow, -0.2, 0.34, hz, 0.025, 0.025, 0.025, 1, 5);
  }
};
