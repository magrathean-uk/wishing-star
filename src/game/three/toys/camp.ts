// Forts, dens, kennels, a rainbow slinky bridge, a bronze mermaid fountain, a claw machine and a picnic.
import * as T from 'three';
import { sconce, star } from '../decoration.ts';
import { C, jitter, Kit, type V3 } from './kit.ts';

const card = 0xc99b62;
const cardLight = 0xdcb67e;
const cardDark = 0xa87a45;

/** Gabled dog kennel facing +z, about 1.5 wide and 1.4 deep. */
function kennelBody(m: Kit, winter: boolean, variant: number): void {
  const paint = variant % 2 ? 0x5e7f9c : C.pine;
  const roof = variant % 2 ? C.berryDeep : 0x4b5560;
  const hw = 0.7;
  const z0 = 0.62;
  m.rbox(C.oakDark, 0, 0.05, 0, 1.5, 0.1, 1.34, 0.02, { seg: 1 });
  // front gable with arched doorway cut through it
  const arch: [number, number][] = [[-0.3, 0]];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - (i / 10) * Math.PI;
    arch.push([Math.cos(a) * 0.3, 0.46 + Math.sin(a) * 0.3]);
  }
  arch.push([0.3, 0]);
  m.prism(
    paint,
    [
      [-hw, 0],
      [hw, 0],
      [hw, 0.82],
      [0, 1.3],
      [-hw, 0.82],
    ],
    0.07,
    0,
    0.1,
    z0,
    { c2: 0x3d6a54, axis: '-y', grain: 0.06 },
    [arch],
  );
  // vertical board grooves and trim frame
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i * 0.125) < 0.34) continue;
    m.slab(0x34503f, i * 0.125, 0.45, z0 + 0.037, 0.01, 0.7, 0.006);
  }
  m.tube(
    C.cream,
    [
      [-0.3, 0.1, z0 + 0.045],
      [-0.3, 0.46, z0 + 0.045],
      [-0.2, 0.68, z0 + 0.045],
      [0, 0.78, z0 + 0.045],
      [0.2, 0.68, z0 + 0.045],
      [0.3, 0.46, z0 + 0.045],
      [0.3, 0.1, z0 + 0.045],
    ],
    0.026,
    0.026,
    { rad: 6, steps: 24, caps: false },
  );
  m.beam(C.cream, [-hw, 0.82, z0 + 0.05], [0, 1.3, z0 + 0.05], 0.045, 0.03);
  m.beam(C.cream, [hw, 0.82, z0 + 0.05], [0, 1.3, z0 + 0.05], 0.045, 0.03);
  m.blob(C.brass, 0, 1.0, z0 + 0.05, 0.09, 0.05, 0.015, { seg: 10, ao: 0.1 });
  m.thread(
    0x6a4a1c,
    [
      [-0.05, 1.0, z0 + 0.066],
      [0.0, 1.015, z0 + 0.066],
      [0.05, 1.0, z0 + 0.066],
    ],
    0.006,
  );
  // back and side walls
  m.rbox(paint, 0, 0.41, -z0, hw * 2, 0.82, 0.07, 0.01, { seg: 1, c2: 0x3d6a54, axis: '-y' });
  m.prism(
    paint,
    [
      [-hw, 0],
      [hw, 0],
      [0, 0.48],
    ],
    0.07,
    0,
    0.82,
    -z0,
    { c2: 0x3d6a54, axis: '-y' },
  );
  for (const s of [-1, 1]) {
    m.rbox(paint, s * hw, 0.41, 0, 0.07, 0.82, z0 * 2, 0.01, { seg: 1, c2: 0x3d6a54, axis: '-y', seed: 2 });
    for (let i = -4; i <= 4; i++) m.slab(0x34503f, s * (hw + 0.037), 0.41, i * 0.14, 0.006, 0.8, 0.01);
    // roof slope: courses of shingles, overhanging
    for (let r = 0; r < 6; r++) {
      const t = r / 6;
      const y = 0.76 + (1.28 - 0.76) * (1 - 0.0) * (0.0 + t) + 0.0;
      const x = s * (hw + 0.09 - t * (hw + 0.04));
      const sh = m.rbox(
        r % 2 ? roof : variant % 2 ? C.berry : 0x5a6671,
        x,
        y + 0.05,
        0,
        0.2,
        0.045,
        z0 * 2 + 0.18,
        0.012,
        { seg: 1, grain: 0.1, seed: r + (s > 0 ? 9 : 0) },
      );
      sh.rotation.z = -s * 0.425;
    }
  }
  m.beam(C.oakDark, [0, 1.34, -z0 - 0.08], [0, 1.34, z0 + 0.08], 0.08, 0.08);
  // inside: floor, cushion, bone; a bowl and a chewed bone outside
  m.rbox(C.oak, 0, 0.11, 0, 1.2, 0.03, 1.1, 0.01, { seg: 1 });
  m.blob(C.berry, 0, 0.19, -0.1, 0.38, 0.09, 0.3, { seg: 12, grain: 0.1 });
  m.thread(
    C.cream,
    [
      [-0.3, 0.27, -0.1],
      [0, 0.285, -0.1],
      [0.3, 0.27, -0.1],
    ],
    0.005,
  );
  m.lathe(
    C.tealDeep,
    0.46,
    0.0,
    z0 + 0.2,
    [
      [0.08, 0],
      [0.12, 0.02],
      [0.14, 0.08],
      [0.15, 0.1],
      [0.12, 0.09],
      [0.1, 0.05],
    ],
    { seg: 14, c2: C.teal, axis: 'y' },
  );
  m.cyl(0x8a5a2b, 0.46, 0.06, z0 + 0.2, 0.1, 0.1, 0.02, { seg: 12 });
  m.blob(0xefe3c4, -0.45, 0.04, z0 + 0.22, 0.1, 0.03, 0.035, { seg: 8, rot: [0, 0.5, 0] });
  m.blob(0xefe3c4, -0.52, 0.045, z0 + 0.27, 0.045, 0.04, 0.04, { seg: 8 });
  m.blob(0xefe3c4, -0.38, 0.045, z0 + 0.18, 0.045, 0.04, 0.04, { seg: 8 });
  sconce(m, 0.52, 0.86, z0 + 0.0);
  m.rbox(C.oakDark, 0, 0.012, z0 + 0.22, 1.05, 0.024, 0.34, 0.01, { seg: 1, grain: 0.1 });
  if (winter) {
    for (const s of [-1, 1])
      for (let r = 0; r < 5; r++)
        m.snow(s * (hw + 0.02 - (r / 6) * (hw + 0.04)), 0.84 + (r / 6) * 0.52, 0, 0.1, 0.03, z0 + 0.05);
    m.snow(0, 1.4, 0, 0.05, 0.03, z0 + 0.04);
  }
}

export function kennel(winter: boolean, variant: number): Kit {
  const m = new Kit();
  kennelBody(m, winter, variant);
  return m;
}

/** Placed kennel: a smaller house with its bedding blanket and bowl laid beside it. */
export function kennelItem(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const house = new Kit();
  kennelBody(house, winter, variant);
  house.scale.setScalar(0.55);
  house.position.set(-0.46, 0, -0.12);
  m.add(house);
  m.lathe(
    C.coral,
    0.52,
    0,
    0.2,
    [
      [0.07, 0],
      [0.11, 0.02],
      [0.13, 0.08],
      [0.14, 0.1],
      [0.11, 0.09],
      [0.09, 0.05],
    ],
    { seg: 14, c2: 0xf09a82, axis: 'y' },
  );
  m.cyl(0x8a5a2b, 0.52, 0.06, 0.2, 0.095, 0.095, 0.02, { seg: 12 });
  m.blob(0xefe3c4, 0.74, 0.04, 0.15, 0.1, 0.03, 0.035, { seg: 8, rot: [0, 0.6, 0] });
  m.blob(0xefe3c4, 0.67, 0.045, 0.1, 0.04, 0.035, 0.04, { seg: 8 });
  m.blob(0xefe3c4, 0.81, 0.045, 0.2, 0.04, 0.035, 0.04, { seg: 8 });
  m.blob(C.mustard, 0.52, 0.035, -0.18, 0.2, 0.04, 0.15, { seg: 12, grain: 0.1 });
  m.loop(C.cream, 0.52, 0.05, -0.18, 0.15, 0.01, { seg: 14 });
  return m;
}

/** A cardboard castle: tubes for towers, box walls, an arched gate and a lowered drawbridge flap. */
export function cardboardFort(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const fz = 0.8;
  const wallH = 0.95;
  const e = { grain: 0.09, c2: cardLight, axis: 'y' as const };
  // front wall with a hole for the gate
  const arch: [number, number][] = [[-0.62, 0]];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (i / 12) * Math.PI;
    arch.push([Math.cos(a) * 0.62, 0.42 + Math.sin(a) * 0.42]);
  }
  arch.push([0.62, 0]);
  m.prism(
    card,
    [
      [-1.5, 0],
      [1.5, 0],
      [1.5, wallH],
      [-1.5, wallH],
    ],
    0.1,
    0.05,
    0,
    fz,
    e,
    [arch],
  );
  m.tube(
    0xd04a3d,
    [
      [-0.66, 0.02, fz + 0.06],
      [-0.66, 0.42, fz + 0.06],
      [-0.4, 0.78, fz + 0.06],
      [0, 0.88, fz + 0.06],
      [0.4, 0.78, fz + 0.06],
      [0.66, 0.42, fz + 0.06],
      [0.66, 0.02, fz + 0.06],
    ],
    0.03,
    0.03,
    { rad: 5, steps: 24, caps: false, ao: 0, grain: 0.1 },
  );
  // painted bricks and tape
  for (let r = 0; r < 3; r++) {
    for (let i = -6; i <= 6; i++) {
      const x = i * 0.22 + (r % 2) * 0.11 + 0.05;
      if (Math.abs(x - 0.05) < 0.7 && r < 2) continue;
      if (x < -1.45 || x > 1.5) continue;
      m.slab(cardDark, x, 0.17 + r * 0.3, fz + 0.054, 0.2, 0.012, 0.004);
      m.slab(cardDark, x + 0.11, 0.32 + r * 0.3, fz + 0.054, 0.012, 0.28, 0.004);
    }
  }
  m.slab(0xeadcae, 0.05, 0.9, fz + 0.056, 3.0, 0.045, 0.006, { ao: 0.05 });
  // crenellations on every wall
  for (let i = 0; i < 8; i++)
    m.rbox(card, -1.35 + i * 0.4, wallH + 0.11, fz, 0.26, 0.22, 0.1, 0.01, { seg: 1, grain: 0.09, seed: i });
  // back and side walls
  const bz = -1.1;
  m.rbox(cardDark, 0.05, wallH / 2, bz, 3.0, wallH, 0.1, 0.01, { seg: 1, ...e });
  for (const s of [-1, 1]) {
    m.rbox(card, 0.05 + s * 1.45, wallH / 2, (fz + bz) / 2, 0.1, wallH, fz - bz, 0.01, { seg: 1, ...e, seed: 5 });
    for (let i = 0; i < 4; i++)
      m.rbox(card, 0.05 + s * 1.45, wallH + 0.11, bz + 0.3 + i * 0.5, 0.1, 0.22, 0.26, 0.01, {
        seg: 1,
        grain: 0.09,
        seed: i + 8,
      });
    m.slab(0x5b92a8, 0.05 + s * 1.5, 0.55, -0.1, 0.012, 0.3, 0.2);
  }
  for (let i = 0; i < 8; i++)
    m.rbox(cardDark, -1.35 + i * 0.4, wallH + 0.11, bz, 0.26, 0.22, 0.1, 0.01, { seg: 1, grain: 0.09, seed: i + 3 });
  // central keep: a big box with two cut windows and a flat red-crayon roof flag
  m.rbox(cardLight, 0.15, 0.85, -0.4, 1.3, 1.7, 1.1, 0.02, { seg: 1, grain: 0.08, c2: card, axis: 'y' });
  for (let i = 0; i < 4; i++) m.rbox(cardLight, -0.35 + i * 0.34, 1.82, -0.4 + 0.5, 0.22, 0.2, 0.1, 0.01, { seg: 1 });
  for (const x of [-0.18, 0.5]) {
    m.slab(0x2d2420, x, 1.15, 0.156, 0.26, 0.4, 0.01);
    m.slab(0xd9a441, x, 1.15, 0.163, 0.2, 0.34, 0.004, { ao: 0.0 });
    m.slab(C.berry, x - 0.06, 1.22, 0.167, 0.08, 0.2, 0.004);
  }
  m.beam(0x8c6b45, [0.15, 1.7, -0.4], [0.15, 2.4, -0.4], 0.03, 0.03);
  m.prism(
    C.berry,
    [
      [0, 0],
      [0.5, 0.12],
      [0, 0.24],
    ],
    0.012,
    0.15,
    2.16,
    -0.4,
    {},
  );
  // four corner towers: kitchen-roll tubes with paper cones, taller at the back
  for (const [x, z, h] of [
    [-1.5, fz, 1.5],
    [1.6, fz, 1.5],
    [-1.5, bz, 1.9],
    [1.6, bz, 1.9],
  ] as const) {
    m.cyl(cardLight, x, h / 2, z, 0.27, 0.27, h, { seg: 16, grain: 0.07, c2: card, axis: '-y' });
    for (let k = 0; k < 6; k++) m.loop(cardDark, x, 0.22 + k * (h / 6), z, 0.272, 0.008, { seg: 18 });
    m.loop(0xeadcae, x, h * 0.55, z, 0.275, 0.03, { seg: 18 });
    m.cone(variant % 2 ? C.sky : C.berry, x, h + 0.28, z, 0.34, 0.58, { seg: 16, c2: C.berryDeep, axis: '-y' });
    m.slab(0x2d2420, x, h * 0.72, z + 0.272, 0.1, 0.2, 0.01);
    m.slab(0xd9a441, x, h * 0.72, z + 0.276, 0.07, 0.16, 0.004);
  }
  m.beam(0x8c6b45, [-1.5, 2.1, bz], [-1.5, 2.65, bz], 0.025, 0.025);
  m.prism(
    C.mustard,
    [
      [0, 0],
      [0.42, 0.1],
      [0, 0.2],
    ],
    0.01,
    -1.5,
    2.45,
    bz,
    {},
  );
  // drawbridge: lowered flap with tape hinge and two string ropes
  const slope = new Kit();
  slope.rbox(card, 0, 0.0, 0, 1.3, 0.04, 0.58, 0.01, { seg: 1, ...e });
  for (let i = 0; i < 5; i++) slope.slab(cardDark, -0.52 + i * 0.26, 0.022, 0, 0.012, 0.004, 0.55);
  slope.slab(0xeadcae, 0, 0.026, -0.26, 1.3, 0.004, 0.05);
  slope.position.set(0.05, 0.05, fz + 0.36);
  slope.rotation.x = 0.06;
  m.add(slope);
  for (const s of [-1, 1])
    m.tube(
      0xb69a62,
      [
        [0.05 + s * 0.6, 0.86, fz + 0.07],
        [0.05 + s * 0.62, 0.55, fz + 0.45],
        [0.05 + s * 0.6, 0.1, fz + 0.78],
      ],
      0.012,
      0.012,
      { rad: 5, caps: false },
    );
  // shield: paper plate on the wall
  m.cyl(0xeadcae, 1.0, 0.62, fz + 0.06, 0.2, 0.2, 0.012, { rot: [Math.PI / 2, 0, 0], seg: 18 });
  m.cyl(C.berry, 1.0, 0.62, fz + 0.068, 0.14, 0.14, 0.01, { rot: [Math.PI / 2, 0, 0], seg: 16 });
  m.cyl(C.mustard, 1.0, 0.62, fz + 0.074, 0.06, 0.06, 0.01, { rot: [Math.PI / 2, 0, 0], seg: 12 });
  // crayon sun and flower
  m.blob(0xf2c230, -1.0, 0.62, fz + 0.06, 0.1, 0.1, 0.008, { seg: 10, ao: 0 });
  for (let i = 0; i < 8; i++)
    m.beam(
      0xf2c230,
      [-1.0 + Math.cos(i * 0.785) * 0.13, 0.62 + Math.sin(i * 0.785) * 0.13, fz + 0.062],
      [-1.0 + Math.cos(i * 0.785) * 0.2, 0.62 + Math.sin(i * 0.785) * 0.2, fz + 0.062],
      0.015,
      0.004,
    );
  // a few cardboard offcuts and a lollipop-stick sword
  m.rbox(cardDark, 1.5, 0.05, 1.25, 0.4, 0.1, 0.3, 0.01, { seg: 1, rot: [0, 0.4, 0] });
  m.beam(C.steel, [-1.1, 0.05, 1.2], [-0.6, 0.06, 1.35], 0.05, 0.012);
  m.beam(C.oakDark, [-1.12, 0.05, 1.19], [-1.18, 0.05, 1.17], 0.04, 0.025);
  if (winter) {
    for (let i = 0; i < 8; i++) m.snow(-1.35 + i * 0.4, wallH + 0.24, fz, 0.14, 0.03, 0.06);
    for (const [x, z, h] of [
      [-1.5, bz, 1.9],
      [1.6, bz, 1.9],
    ] as const)
      m.snow(x, h + 0.38, z, 0.2, 0.06, 0.2);
  }
  return m;
}

/** A blanket fort draped over the furniture: patchwork quilt, door flaps, cushions and fairy lights. */
export function blanketFort(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const quilt =
    variant % 2
      ? [C.berry, C.cream, C.teal, C.mustard, C.pine, C.plum]
      : [C.teal, C.mustard, C.berry, C.cream, C.sky, C.pine];
  const patch = (u: number, v: number): number => {
    const iu = Math.floor(u * 6);
    const iv = Math.floor(v * 4);
    const base = quilt[(iu * 3 + iv * 5 + Math.floor(jitter(iu, iv) * 2)) % quilt.length]!;
    const fu = u * 6 - iu;
    const fv = v * 4 - iv;
    return fu < 0.08 || fv < 0.12 ? C.cream : base;
  };
  const ridge = 1.22;
  const hx = 1.25;
  const halfD = 0.92;
  // each slope runs from the floor edge up to the ridge; the middle sags between the supports
  const slope =
    (side: number) =>
    (u: number, v: number): V3 => {
      const x = (u - 0.5) * 2 * hx;
      const sag = 0.14 * Math.sin(Math.PI * u);
      const t = v;
      const z = side * halfD * (1 - t) + side * 0.05;
      const y =
        0.04 +
        (ridge - 0.04) * t -
        sag * t +
        0.03 * Math.sin(u * 17 + side) * (1 - t) * 0.5 +
        0.04 * Math.sin(u * 9) * t * (1 - t);
      return [x, y, z];
    };
  m.sheet(slope(-1), 24, 8, (u, v) => patch(u, v), 0.02, 0, true);
  // front slope in three parts so the doorway shows the inside
  const front = (u0: number, u1: number, v0: number, v1: number, col: (u: number, v: number) => number) =>
    m.sheet(
      (a, b) => slope(1)(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b),
      Math.round((u1 - u0) * 40),
      Math.round((v1 - v0) * 8),
      (a, b) => col(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b),
      0.02,
      0,
      true,
    );
  front(0, 0.36, 0, 1, (u, v) => patch(u, 1 - v));
  front(0.64, 1, 0, 1, (u, v) => patch(u, 1 - v));
  front(0.36, 0.64, 0.58, 1, (u, v) => patch(u, 1 - v));
  // tied-back door flaps (rolled cloth)
  for (const s of [-1, 1]) {
    m.tube(
      C.cream,
      [
        [s * 0.3, 0.05, halfD * 0.72],
        [s * 0.34, 0.35, halfD * 0.62],
        [s * 0.4, 0.62, halfD * 0.44],
      ],
      0.07,
      0.05,
      { rad: 8 },
    );
    m.loop(C.berry, s * 0.34, 0.36, halfD * 0.61, 0.075, 0.012, { rot: [0.5, 0, 0.3], seg: 10 });
  }
  // ends: triangular drapes with a pegged hem
  for (const s of [-1, 1])
    m.sheet(
      (u, v) => [
        s * (hx - 0.02 + 0.0 * v),
        0.04 + v * (ridge - 0.04) - 0.1 * v * (1 - v) * 0.5,
        (u - 0.5) * 2 * halfD * (1 - v) * 0.97 + 0.0,
      ],
      10,
      8,
      (u, v) =>
        v < 0.1
          ? C.cream
          : (Math.floor(u * 5) + Math.floor(v * 4)) % 2
            ? quilt[2 + (s > 0 ? 1 : 0)]!
            : quilt[4 + (s > 0 ? 1 : 0)]!,
      0.02,
      0,
      true,
    );
  // ridge: broom handle and book stacks holding the corners
  m.beam(C.oakDark, [-hx - 0.1, ridge + 0.0, 0.03], [hx + 0.1, ridge + 0.0, 0.03], 0.05, 0.05);
  for (const s of [-1, 1]) {
    m.rbox(C.berryDeep, s * 1.1, 0.08, -0.6, 0.34, 0.16, 0.26, 0.015, { seg: 1, rot: [0, 0.1 * s, 0] });
    m.rbox(C.navy, s * 1.1, 0.2, -0.6, 0.3, 0.07, 0.22, 0.015, { seg: 1 });
    m.rbox(C.mustard, s * 1.1, 0.2, 0.6, 0.3, 0.08, 0.22, 0.015, { seg: 1, rot: [0, 0.3, 0] });
  }
  // inside: rug, cushions and a sleepy plush
  m.rbox(0x7e3a3a, 0, 0.03, 0.2, 1.6, 0.04, 1.0, 0.015, { seg: 1, grain: 0.12 });
  for (let i = 0; i < 3; i++)
    m.blob([C.mustard, C.coral, C.sky][i]!, -0.6 + i * 0.3, 0.14, 0.12 - (i % 2) * 0.2, 0.2, 0.1, 0.18, {
      seg: 10,
      grain: 0.1,
      rot: [0, i, 0],
    });
  // fairy lights swagged along the door lintel
  m.thread(
    0x3a2e28,
    Array.from({ length: 6 }, (_, i): V3 => [-0.5 + i * 0.2, 0.77 - 0.1 * Math.sin((i / 5) * Math.PI), 0.465]),
    0.006,
  );
  for (let i = 0; i < 9; i++)
    m.bulb(
      [0xffe19a, 0xffb36b, 0xfff0c0][i % 3]!,
      -0.46 + i * 0.115,
      0.75 - 0.1 * Math.sin((i / 8) * Math.PI),
      0.465,
      0.03,
    );
  for (let i = 0; i < 14; i++) {
    const x = -1.1 + i * 0.17;
    m.rbox(i % 3 ? C.berry : C.mustard, x, 0.12, -halfD + 0.04, 0.035, 0.07, 0.03, 0.005, { seg: 1 });
  }
  if (winter) m.snow(0, ridge + 0.05, 0, 1.0, 0.03, 0.12);
  return m;
}

/** A kids' lean-to teepee den of branches and patchwork cloth, with a lantern. */
export function den(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const panels =
    variant % 2
      ? [C.pine, C.cream, C.berry, C.mustard, C.teal, C.cream, C.pine]
      : [C.berry, C.cream, C.pine, C.mustard, C.tealDeep, C.cream, C.berryDeep];
  const gapA = Math.PI * 0.5;
  const gap = 0.9;
  const sweep = Math.PI * 2 - gap;
  const a0 = gapA + gap / 2;
  const R = 0.84;
  const H = 1.7;
  m.sheet(
    (u, v) => {
      const a = a0 + u * sweep;
      const scallop = Math.abs(Math.sin(u * 7 * Math.PI));
      const r = R * (1 - v) * (1 - 0.06 * scallop * (1 - v)) + 0.03;
      return [Math.cos(a) * r, 0.0 + v * H, Math.sin(a) * r];
    },
    28,
    8,
    (u, v) => {
      const panel = Math.min(6, Math.floor(u * 7));
      const f = u * 7 - panel;
      return f < 0.045 || f > 0.955 ? C.cream : v < 0.05 ? 0x4d3a2b : panels[panel]!;
    },
    0.02,
    C.linen,
  );
  // poles crossing above the tip, each a rough branch
  for (let i = 0; i < 8; i++) {
    const a = a0 + (i / 7) * sweep;
    const x = Math.cos(a) * (R + 0.02);
    const z = Math.sin(a) * (R + 0.02);
    m.limb(C.oakDark, [x, 0.035, z], [x * 0.03, H + 0.18 + (i % 2) * 0.08, z * 0.03], 0.034, 0.02, {
      seg: 6,
      grain: 0.1,
    });
  }
  // door edge poles and tied-back flaps
  for (const s of [-1, 1]) {
    const a = gapA + s * (gap / 2);
    m.tube(
      C.cream,
      [
        [Math.cos(a) * 0.82, 0.05, Math.sin(a) * 0.82],
        [Math.cos(a) * 0.62, 0.55, Math.sin(a) * 0.62],
        [Math.cos(a) * 0.4, 1.0, Math.sin(a) * 0.4],
      ],
      0.06,
      0.04,
      { rad: 7 },
    );
  }
  // pennant, log seats, lantern and a rug
  m.beam(C.oakDark, [0, H, 0], [0, H + 0.55, 0], 0.025, 0.025);
  m.prism(
    C.mustard,
    [
      [0, 0],
      [0.4, 0.1],
      [0, 0.22],
    ],
    0.01,
    0.0,
    H + 0.3,
    0,
    { rot: [0, 0.8, 0] } as never,
  );
  m.blob(0x6a3a3a, 0, 0.015, 0.7, 0.5, 0.02, 0.3, { seg: 14, grain: 0.12 });
  for (const [x, z] of [
    [-0.7, 0.84],
    [0.72, 0.82],
  ] as const) {
    m.cyl(0x8a6a48, x, 0.14, z, 0.17, 0.16, 0.28, { seg: 12, grain: 0.1, c2: 0xb98b54, axis: 'y' });
    m.cyl(0xd9b37a, x, 0.285, z, 0.14, 0.14, 0.012, { seg: 12 });
    m.loop(0xbf9560, x, 0.285, z, 0.1, 0.004, { seg: 12 });
  }
  m.blob(C.mustard, -0.7, 0.31, 0.84, 0.15, 0.04, 0.12, { seg: 8, grain: 0.1 });
  // floor lantern with a brass cap and a lit glass
  m.cyl(C.steelDark, 0.4, 0.02, 0.62, 0.09, 0.09, 0.04, { seg: 10 });
  m.cyl(C.brass, 0.4, 0.2, 0.62, 0.075, 0.075, 0.03, { seg: 10 });
  m.cone(C.brassDark, 0.4, 0.26, 0.62, 0.09, 0.07, { seg: 10 });
  m.loop(C.brass, 0.4, 0.32, 0.62, 0.035, 0.008, { rot: [0, 0, 0], seg: 10 });
  m.bulb(0xffcb76, 0.4, 0.12, 0.62, 0.075);
  m.blob(C.berry, -0.25, 0.1, 0.1, 0.22, 0.08, 0.17, { seg: 10, grain: 0.1 });
  if (winter) m.snow(0, H + 0.02, 0, 0.12, 0.05, 0.12);
  return m;
}

/** Rainbow slinky bridge along z (5 long): painted slats with two coiled-spring rails. */
export function slinkyBridge(): Kit {
  const m = new Kit();
  const arch = (z: number) => 0.045 + 0.2 * Math.max(0, 1 - (z / 2.45) ** 2);
  const cols = [C.berry, C.coral, C.mustard, C.lime, C.teal, C.sky, C.plum];
  const n = 24;
  for (let i = 0; i < n; i++) {
    const z = -2.3 + (i / (n - 1)) * 4.6;
    const slope = ((-(0.4 * z) / (2.45 * 2.45)) * 0.5 * 2) / (1 + 0.0);
    const s = m.slab(cols[i % cols.length]!, 0, arch(z), z, 1.6, 0.05, 0.17, {
      ao: 0.12,
      hi: 0.1,
      grain: 0.07,
      seed: i,
    });
    s.rotation.x = slope * 0.0 + Math.atan2(arch(z + 0.05) - arch(z - 0.05), 0.1) * -1;
  }
  // stringers beneath
  for (const s of [-1, 1]) {
    const pts: V3[] = [];
    for (let i = 0; i <= 10; i++) {
      const z = -2.4 + i * 0.48;
      pts.push([s * 0.74, arch(z) - 0.012, z]);
    }
    m.tube(C.oakDark, pts, 0.03, 0.03, { rad: 6, steps: 20, caps: true });
    // slinky: one painted coil per turn
    const turns = 15;
    for (let t = 0; t < turns; t++) {
      const cp: V3[] = [];
      const z0 = -2.35 + (t / turns) * 4.7;
      const z1 = -2.35 + ((t + 1) / turns) * 4.7;
      for (let k = 0; k <= 8; k++) {
        const f = k / 8;
        const a = f * Math.PI * 2 - Math.PI / 2;
        const z = z0 + (z1 - z0) * f;
        cp.push([s * (0.8 + Math.cos(a) * 0.13 * 0.7), arch(z) + 0.2 + Math.sin(a) * 0.16, z]);
      }
      m.tube(cols[(t + (s > 0 ? 3 : 0)) % cols.length]!, cp, 0.021, 0.021, {
        rad: 5,
        steps: 8,
        caps: false,
        ao: 0.1,
        hi: 0.18,
      });
    }
    for (const z of [-2.35, 2.35]) {
      m.cyl(C.oakDark, s * 0.8, arch(z) + 0.18, z, 0.055, 0.05, 0.4, { seg: 8, grain: 0.1 });
      m.blob(C.brass, s * 0.8, arch(z) + 0.4, z, 0.06, 0.04, 0.06, { seg: 8 });
    }
  }
  return m;
}

/** Weathered bronze mermaid on a rock in a stone basin; frozen jets of water. */
export function mermaidFountain(winter: boolean): Kit {
  const m = new Kit();
  const bronze = 0xb8864f;
  const patina = 0x62a894;
  // stone basin, plinth, lip and an inner floor
  m.lathe(
    C.stoneDark,
    0,
    0,
    0,
    [
      [0.62, 0],
      [0.8, 0.02],
      [0.84, 0.12],
    ],
    { seg: 28, grain: 0.1 },
  );
  m.lathe(
    C.stone,
    0,
    0.1,
    0,
    [
      [0.84, 0],
      [0.88, 0.1],
      [0.88, 0.3],
      [0.84, 0.34],
      [0.8, 0.36],
      [0.8, 0.28],
      [0.7, 0.2],
    ],
    { seg: 28, grain: 0.1, c2: 0xbab7a8, axis: 'y' },
  );
  m.loop(0xb9b5a6, 0, 0.47, 0, 0.86, 0.04, { seg: 32, grain: 0.1 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    // scalloped shell carvings on the outside
    m.blob(0xc3c0b1, Math.cos(a) * 0.885, 0.25, Math.sin(a) * 0.885, 0.07, 0.09, 0.025, {
      seg: 8,
      rot: [0, -a + Math.PI / 2, 0],
      grain: 0.08,
    });
    m.blob(C.moss, Math.cos(a + 0.2) * 0.87, 0.14, Math.sin(a + 0.2) * 0.87, 0.07, 0.04, 0.03, { seg: 6, grain: 0.1 });
  }
  // water: opaque glassy aqua with ripple rings round the rock
  m.sheet(
    (u, v) => {
      const a = u * Math.PI * 2;
      const r = 0.2 + v * 0.58;
      return [Math.cos(a) * r, 0.36 + Math.sin(r * 24) * 0.005, Math.sin(a) * r];
    },
    28,
    6,
    (_u, v) => (winter ? (Math.sin(v * 22) > 0.4 ? 0xf0f6fa : 0xcfe3ee) : Math.sin(v * 24) > 0.6 ? 0xa6e4ea : 0x4faebf),
  );
  // the rock: heaped, mossy
  for (const [x, z, r, h] of [
    [0, 0, 0.3, 0.5],
    [0.18, 0.1, 0.18, 0.34],
    [-0.17, 0.12, 0.17, 0.3],
    [0.04, -0.17, 0.16, 0.38],
  ] as const)
    m.blob(0x8d8c80, x, 0.4 + h / 2 - 0.12, z, r, h * 0.7, r, { seg: 12, grain: 0.12, ao: 0.3 });
  m.blob(C.moss, -0.15, 0.62, 0.15, 0.1, 0.04, 0.08, { seg: 8, grain: 0.1 });
  // mermaid: seated on the rock, tail sweeping forward and up into a fluke, hair down her back
  const sy = 0.8;
  const tailPts: V3[] = [
    [0.0, sy, 0.02],
    [0.16, sy - 0.16, 0.2],
    [0.34, sy - 0.3, 0.34],
    [0.52, sy - 0.2, 0.42],
    [0.6, sy + 0.02, 0.4],
  ];
  m.tube(patina, tailPts, 0.14, 0.035, { rad: 8, steps: 22, c2: 0x9bd0bb, axis: 'y' });
  const curve = new T.CatmullRomCurve3(tailPts.map((q) => new T.Vector3(q[0], q[1], q[2])));
  for (let i = 1; i < 9; i++) {
    const q = curve.getPoint(i / 9);
    const r = 0.14 - (0.105 * i) / 9;
    m.blob(i % 2 ? 0x4f8c7b : 0x86c2ab, q.x, q.y + r * 0.62, q.z + r * 0.12, r * 0.5, r * 0.16, r * 0.5, {
      seg: 7,
      ao: 0.05,
      grain: 0.05,
      rot: [0.5, 0, 0.2],
    });
  }
  for (const f of [-1, 1])
    m.blob(0x7fbba5, 0.6 + f * 0.08, sy + 0.11, 0.4, 0.075, 0.016, 0.05, {
      seg: 8,
      rot: [0, 0.2, -f * 0.7],
      grain: 0.05,
    });
  m.blob(bronze, 0.0, sy + 0.2, 0.03, 0.15, 0.17, 0.11, { seg: 12, c2: 0xd7aa72, axis: 'y' });
  m.blob(0xd9aa72, 0.0, sy + 0.42, 0.04, 0.12, 0.17, 0.095, { seg: 12 });
  m.blob(patina, 0.0, sy + 0.34, 0.1, 0.13, 0.04, 0.045, { seg: 9, grain: 0.08 });
  m.blob(0xd9aa72, 0.0, sy + 0.66, 0.05, 0.085, 0.09, 0.08, { seg: 11 });
  m.blob(0x6a4a2a, 0.0, sy + 0.7, -0.01, 0.1, 0.095, 0.09, { seg: 10, grain: 0.1 });
  m.blob(0x6a4a2a, 0.0, sy + 0.72, 0.07, 0.085, 0.04, 0.03, { seg: 8, grain: 0.1 });
  for (const q of [-1, 1])
    m.blob(0x2b1d15, q * 0.032, sy + 0.665, 0.12, 0.011, 0.011, 0.008, { seg: 5, ao: 0, grain: 0 });
  m.blob(0xe8a58a, 0.0, sy + 0.635, 0.125, 0.016, 0.01, 0.008, { seg: 5, ao: 0, grain: 0 });
  for (const q of [-1, 1]) {
    m.tube(
      0x6a4a2a,
      [
        [q * 0.07, sy + 0.7, -0.03],
        [q * 0.12, sy + 0.5, -0.1],
        [q * 0.12, sy + 0.25, -0.13],
        [q * 0.08, sy + 0.04, -0.1],
      ],
      0.045,
      0.014,
      { rad: 6, steps: 12, grain: 0.1 },
    );
  }
  // one hand lifts a shell, the other rests on the rock
  m.limb(bronze, [0.12, sy + 0.45, 0.04], [0.22, sy + 0.62, 0.14], 0.04, 0.032, { seg: 7 });
  m.limb(bronze, [0.22, sy + 0.62, 0.14], [0.2, sy + 0.82, 0.18], 0.032, 0.03, { seg: 7 });
  m.limb(bronze, [-0.12, sy + 0.45, 0.04], [-0.2, sy + 0.28, 0.12], 0.04, 0.032, { seg: 7 });
  m.blob(0xf0e0c0, 0.2, sy + 0.88, 0.18, 0.08, 0.035, 0.065, { seg: 9, rot: [0.5, 0, 0.3], grain: 0.05 });
  m.blob(0xd9a14c, 0.0, sy + 0.8, 0.07, 0.04, 0.012, 0.04, { seg: 6, rot: [0.4, 0, 0] });
  // jets: a pair of arching streams from little brass dolphin spouts into the basin
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    m.blob(C.brass, cx * 0.82, 0.5, cz * 0.82, 0.05, 0.05, 0.05, { seg: 8 });
    m.tube(
      0xbfeef2,
      [
        [cx * 0.8, 0.52, cz * 0.8],
        [cx * 0.66, 0.66, cz * 0.66],
        [cx * 0.52, 0.52, cz * 0.52],
        [cx * 0.45, 0.38, cz * 0.45],
      ],
      0.016,
      0.01,
      { rad: 5, steps: 14, ao: 0, grain: 0, caps: false },
    );
    m.blob(0xe6f8fa, cx * 0.45, 0.37, cz * 0.45, 0.05, 0.015, 0.05, { seg: 8, ao: 0 });
  }
  // the shell she lifts pours a thin stream into the basin
  m.tube(
    0xbfeef2,
    [
      [0.26, sy + 0.86, 0.2],
      [0.33, sy + 0.7, 0.24],
      [0.36, sy + 0.3, 0.3],
      [0.37, 0.4, 0.33],
    ],
    0.013,
    0.01,
    { rad: 5, steps: 14, ao: 0, grain: 0, caps: false },
  );
  if (winter) {
    for (let i = 0; i < 10; i++) {
      const a = i * 0.7;
      m.snow(Math.cos(a) * 0.86, 0.52, Math.sin(a) * 0.86, 0.14, 0.03, 0.08);
    }
    m.snow(0, 0.84, 0, 0.16, 0.05, 0.16);
  }
  return m;
}

/** Lit arcade claw machine facing +z, about 1.5 wide and 2 high. */
export function clawMachine(variant: number): Kit {
  const m = new Kit();
  const body = variant % 2 ? C.tealDeep : C.navy;
  const trim = C.berry;
  // plinth cabinet
  m.rbox(body, 0, 0.36, 0, 1.46, 0.72, 1.18, 0.03, { seg: 1, c2: 0x1b2742, axis: '-y' });
  m.rbox(trim, 0, 0.36, 0.595, 1.2, 0.5, 0.02, 0.01, { seg: 1 });
  m.rbox(0x1a1210, 0.0, 0.2, 0.608, 0.5, 0.2, 0.012, 0.01, { seg: 1 });
  m.rbox(C.brass, 0.0, 0.31, 0.612, 0.5, 0.025, 0.015, 0.005, { seg: 1 });
  m.rbox(C.brassDark, -0.46, 0.52, 0.61, 0.1, 0.012, 0.02, 0.004, { seg: 1 });
  for (let i = 0; i < 5; i++) m.orb(C.brass, -0.55 + i * 0.275, 0.07, 0.61, 0.018, 0.018, 0.01);
  // slanted control deck: joystick, two lit buttons, a coin slot
  const deck = m.rbox(0x2a3552, 0, 0.76, 0.5, 1.46, 0.1, 0.46, 0.03, { seg: 1 });
  deck.rotation.x = -0.18;
  m.rbox(C.brass, 0.4, 0.8, 0.62, 0.2, 0.1, 0.04, 0.01, { seg: 1, rot: [-0.18, 0, 0] });
  m.rbox(0x0e0b0a, 0.4, 0.8, 0.644, 0.025, 0.07, 0.01, 0.003, { seg: 1, rot: [-0.18, 0, 0] });
  m.cyl(C.steelDark, -0.38, 0.84, 0.54, 0.035, 0.035, 0.05, { seg: 10 });
  m.cyl(C.steel, -0.38, 0.92, 0.54, 0.012, 0.012, 0.15, { seg: 6 });
  m.blob(C.berry, -0.38, 1.0, 0.54, 0.05, 0.05, 0.05, { seg: 12, hi: 0.2 });
  m.bulb(0xff6a52, -0.1, 0.83, 0.58, 0.045);
  m.bulb(0xffd25a, 0.08, 0.84, 0.57, 0.045);
  m.loop(C.brass, -0.1, 0.83, 0.58, 0.05, 0.01, { rot: [Math.PI / 2 - 0.18, 0, 0], seg: 12 });
  m.loop(C.brass, 0.08, 0.84, 0.57, 0.05, 0.01, { rot: [Math.PI / 2 - 0.18, 0, 0], seg: 12 });
  // cabinet: back panel, side rails, glass frame (open between so the prizes show)
  const top = 1.78;
  m.rbox(body, 0, 1.35, -0.545, 1.46, 1.1, 0.1, 0.02, { seg: 1 });
  m.rbox(0x2c7d86, 0, 1.3, -0.49, 1.3, 0.9, 0.02, 0.01, { seg: 1, c2: 0x1e5963, axis: '-y' });
  for (let i = 0; i < 12; i++)
    m.bulb(0xffe9a0, -0.55 + (i % 4) * 0.37 + (i % 3) * 0.04, 1.0 + (i % 5) * 0.16, -0.475, 0.018);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1])
      m.rbox(trim, sx * 0.7, 1.35, sz * 0.5, 0.075, 1.1, 0.075, 0.015, { seg: 1, c2: C.berryDeep, axis: '-y' });
    m.rbox(body, sx * 0.72, 1.3, 0, 0.04, 0.02, 1.0, 0.005, { seg: 1 });
    m.rbox(body, sx * 0.72, 1.7, 0, 0.04, 0.03, 1.0, 0.005, { seg: 1 });
    m.rbox(C.steelDark, sx * 0.72, 1.0, 0, 0.03, 0.02, 1.0, 0.005, { seg: 1 });
    m.rbox(C.steel, sx * 0.725, 1.5, 0, 0.01, 0.8, 0.012, 0.004, { seg: 1, c2: 0xdce6ec, axis: 'y' });
  }
  m.rbox(C.steelDark, 0, 0.9, 0.5, 1.4, 0.03, 0.04, 0.005, { seg: 1 });
  m.rbox(C.steel, 0, 1.0, 0.505, 1.34, 0.02, 0.012, 0.004, { seg: 1 });
  m.rbox(C.steelDark, 0, 1.76, 0.5, 1.4, 0.04, 0.04, 0.005, { seg: 1 });
  m.rbox(0x4a3f3a, 0, 0.88, 0, 1.38, 0.05, 1.0, 0.01, { seg: 1 });
  // prizes: a pile of soft toys under the claw
  const pal = [C.coral, C.mustard, C.sky, C.lime, C.berry, C.lilac, C.teal, C.cream];
  for (let i = 0; i < 16; i++) {
    const r = 0.1 + jitter(i) * 0.04;
    const x = -0.52 + (i % 5) * 0.26 + jitter(i, 1) * 0.1;
    const z = -0.32 + Math.floor(i / 5) * 0.3 + jitter(i, 2) * 0.1;
    m.blob(pal[i % pal.length]!, x, 0.95 + r * 0.9 + (i > 10 ? 0.12 : 0), z, r, r * 0.95, r, { seg: 10, grain: 0.09 });
    if (i % 3 === 0) {
      m.blob(
        pal[(i + 3) % pal.length]!,
        x - r * 0.6,
        0.95 + r * 1.65 + (i > 10 ? 0.12 : 0),
        z,
        r * 0.4,
        r * 0.4,
        r * 0.35,
        { seg: 6 },
      );
      m.blob(
        pal[(i + 3) % pal.length]!,
        x + r * 0.6,
        0.95 + r * 1.65 + (i > 10 ? 0.12 : 0),
        z,
        r * 0.4,
        r * 0.4,
        r * 0.35,
        { seg: 6 },
      );
    }
  }
  // gantry, carriage, cable and the three-fingered claw
  m.beam(C.steel, [-0.66, top - 0.1, 0.0], [0.66, top - 0.1, 0.0], 0.04, 0.04);
  m.beam(C.steel, [0.1, top - 0.1, -0.45], [0.1, top - 0.1, 0.45], 0.035, 0.035);
  m.rbox(C.brass, 0.1, top - 0.1, 0.0, 0.2, 0.09, 0.14, 0.02, { seg: 1 });
  m.cyl(C.steelDark, 0.1, 1.5, 0.0, 0.01, 0.01, 0.4, { seg: 5 });
  m.cyl(C.brass, 0.1, 1.27, 0.0, 0.07, 0.06, 0.08, { seg: 10 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    m.tube(
      C.steel,
      [
        [0.1 + Math.cos(a) * 0.05, 1.25, Math.sin(a) * 0.05],
        [0.1 + Math.cos(a) * 0.14, 1.16, Math.sin(a) * 0.14],
        [0.1 + Math.cos(a) * 0.1, 1.04, Math.sin(a) * 0.1],
      ],
      0.014,
      0.01,
      { rad: 5, hi: 0.2 },
    );
  }
  // marquee with star and lit bulbs
  m.rbox(trim, 0, 1.96, 0.0, 1.5, 0.36, 1.2, 0.04, { seg: 1, c2: C.berryDeep, axis: '-y' });
  m.rbox(0xffe7a8, 0, 1.96, 0.61, 1.2, 0.24, 0.012, 0.01, { seg: 1, ao: 0 });
  m.rbox(C.berryDeep, 0, 2.16, 0, 1.54, 0.04, 1.24, 0.02, { seg: 1 });
  m.rbox(C.brass, 0, 2.19, 0.0, 1.0, 0.025, 0.9, 0.01, { seg: 1 });
  const st = star(C.berry, 0.11, 5, true);
  st.position.set(0, 1.96, 0.62);
  m.add(st);
  for (const sx of [-1, 1]) {
    const s2 = star(0xf0a02c, 0.065, 5, true);
    s2.position.set(sx * 0.4, 1.96, 0.62);
    m.add(s2);
    const s3 = star(0xf0a02c, 0.04, 5, true);
    s3.position.set(sx * 0.2, 1.96, 0.62);
    m.add(s3);
  }
  for (let i = 0; i < 12; i++) m.bulb(0xffd870, -0.66 + i * 0.12, 1.78, 0.62, 0.024);
  // glowing interior light strip
  m.rbox(0xfff1cc, 0, 1.76, 0.0, 1.0, 0.025, 0.4, 0.005, { seg: 1, ao: 0 });
  m.rbox(0x23181a, 0, 0.01, 0, 1.54, 0.02, 1.26, 0.01, { seg: 1 });
  return m;
}

/** Gingham picnic rug with a hamper and tea set laid on the northern half. */
export function picnicBlanket(w: number, h: number, winter: boolean): Kit {
  const m = new Kit();
  const bw = Math.min(w, h) * 0.46;
  const checks = winter ? [0x7b2a34, 0xefe0b6, 0x4a2128] : [0xc9444e, 0xf6ead0, 0x9a2f3b];
  m.sheet(
    (u, v) => {
      const x = (u - 0.5) * 2 * bw;
      const z = (v - 0.5) * 2 * bw;
      return [
        x,
        0.025 +
          0.012 * Math.sin(x * 4.5 + z * 2.2) * Math.min(1, Math.hypot(x, z)) +
          Math.max(0, Math.abs(x) - bw * 0.92) * -0.05,
        z,
      ];
    },
    20,
    20,
    (u, v) => {
      const a = Math.floor(u * 10) % 2 === 0;
      const b = Math.floor(v * 10) % 2 === 0;
      return a && b ? checks[2]! : a || b ? checks[0]! : checks[1]!;
    },
    0.015,
    0x5a3a30,
    true,
  );
  // knotted fringe
  for (let i = 0; i < 22; i++) {
    const t = -bw + 0.04 + (i / 21) * (bw * 2 - 0.08);
    m.beam(C.cream, [t, 0.02, bw + 0.01], [t + 0.012, 0.012, bw + 0.09], 0.012, 0.012);
    m.beam(C.cream, [t, 0.02, -bw - 0.01], [t - 0.012, 0.012, -bw - 0.09], 0.012, 0.012);
  }
  // wicker hamper with a hinged lid, ribbon and a cloth peeking out
  const hx = -bw * 0.45;
  const hz = -bw * 0.5;
  m.rbox(0xb98a52, hx, 0.17, hz, 0.5, 0.28, 0.34, 0.05, { seg: 2, grain: 0.1, c2: 0x8c6334, axis: '-y' });
  for (let i = 0; i < 6; i++) m.slab(0x8f6a38, hx, 0.07 + i * 0.045, hz + 0.172, 0.5, 0.012, 0.006);
  for (let i = 0; i < 8; i++) m.slab(0x8f6a38, hx - 0.21 + i * 0.06, 0.17, hz + 0.172, 0.012, 0.26, 0.006);
  const lid = m.rbox(0xc79a62, hx - 0.0, 0.36, hz - 0.1, 0.52, 0.05, 0.19, 0.02, { seg: 1, grain: 0.1 });
  lid.rotation.x = -0.5;
  m.rbox(0xc79a62, hx, 0.33, hz + 0.1, 0.5, 0.05, 0.19, 0.02, { seg: 1, grain: 0.1 }).rotation.x = 0.02;
  m.tube(
    0x8c6334,
    [
      [hx - 0.26, 0.3, hz],
      [hx - 0.26, 0.5, hz],
      [hx + 0.26, 0.5, hz],
      [hx + 0.26, 0.3, hz],
    ],
    0.017,
    0.017,
    { rad: 6, steps: 18, caps: false },
  );
  m.blob(C.cream, hx + 0.05, 0.36, hz + 0.1, 0.13, 0.04, 0.07, { seg: 8, grain: 0.1 });
  m.rbox(C.berry, hx + 0.12, 0.34, hz + 0.18, 0.05, 0.015, 0.06, 0.004, { seg: 1 });
  // teapot on a saucer-tray, two cups, bread, jam jar, apples
  const tx = bw * 0.35;
  const tz = -bw * 0.5;
  m.lathe(
    C.tealDeep,
    tx,
    0.025,
    tz,
    [
      [0.0, 0],
      [0.09, 0.0],
      [0.13, 0.07],
      [0.13, 0.12],
      [0.09, 0.17],
      [0.05, 0.19],
      [0.0, 0.19],
    ],
    { seg: 16, c2: C.teal, axis: 'y' },
  );
  m.lathe(
    C.cream,
    tx,
    0.21,
    tz,
    [
      [0.0, 0],
      [0.05, 0],
      [0.04, 0.03],
      [0.01, 0.045],
      [0.0, 0.05],
    ],
    { seg: 10 },
  );
  m.tube(
    C.tealDeep,
    [
      [tx + 0.11, 0.1, tz],
      [tx + 0.2, 0.17, tz],
      [tx + 0.22, 0.25, tz],
    ],
    0.022,
    0.012,
    { rad: 6 },
  );
  m.tube(
    C.tealDeep,
    [
      [tx - 0.11, 0.2, tz],
      [tx - 0.21, 0.22, tz],
      [tx - 0.2, 0.12, tz],
    ],
    0.015,
    0.015,
    { rad: 6, caps: false },
  );
  for (const [dx, dz] of [
    [0.0, 0.3],
    [0.2, 0.28],
  ] as const) {
    m.lathe(
      C.cream,
      tx + dx - 0.3,
      0.025,
      tz + dz - 0.05,
      [
        [0.0, 0],
        [0.04, 0.0],
        [0.055, 0.02],
        [0.06, 0.07],
        [0.05, 0.07],
        [0.04, 0.03],
      ],
      { seg: 12, c2: 0xe3d3aa, axis: 'y' },
    );
    m.loop(C.cream, tx + dx - 0.36, 0.06, tz + dz - 0.05, 0.02, 0.006, { rot: [0, Math.PI / 2, 0], seg: 8 });
    m.cyl(0x7d5232, tx + dx - 0.3, 0.092, tz + dz - 0.05, 0.047, 0.047, 0.004, { seg: 10 });
  }
  m.blob(0xc88a45, bw * 0.05, 0.075, -bw * 0.28, 0.15, 0.05, 0.07, { seg: 10, grain: 0.1, c2: 0xe8b672, axis: 'y' });
  for (let i = 0; i < 4; i++) m.slab(0x9a6430, bw * 0.05 - 0.09 + i * 0.06, 0.1, -bw * 0.28, 0.01, 0.015, 0.075);
  m.cyl(0xc8b9a0, bw * 0.55, 0.07, -bw * 0.12, 0.05, 0.05, 0.09, { seg: 10 });
  m.cyl(0xa1223a, bw * 0.55, 0.12, -bw * 0.12, 0.05, 0.05, 0.015, { seg: 10 });
  m.cyl(C.berry, bw * 0.55, 0.14, -bw * 0.12, 0.052, 0.052, 0.02, { seg: 10 });
  for (let i = 0; i < 3; i++) {
    const ax = bw * 0.62 + i * 0.09;
    m.blob(i === 1 ? 0xd2c64a : 0xc43b3a, ax, 0.075, bw * 0.05 + i * 0.07, 0.06, 0.055, 0.06, { seg: 10, hi: 0.15 });
    m.beam(C.oakDark, [ax, 0.12, bw * 0.05 + i * 0.07], [ax + 0.01, 0.16, bw * 0.05 + i * 0.07], 0.007, 0.007);
  }
  return m;
}

/** One piece of wooden railway: variant 0 straight along x, 1 straight along z, 2 curved. */
export function toyTrack(variant: number): Kit {
  const m = new Kit();
  const kind = Math.abs(Math.floor(variant)) % 3;
  const body = new Kit();
  const tone = [0xc8995c, 0xb98a52][Math.abs(Math.floor(variant / 3)) % 2]!;
  if (kind === 2) {
    // quarter turn about (-0.5, -0.5): curve centre on the corner
    const R = 0.5;
    const pts: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * (Math.PI / 2);
      pts.push([-0.5 + Math.sin(a) * R, 0.03, -0.5 + Math.cos(a) * R]);
    }
    // seat the piece as a thick ribbon of oak with routed groove
    body.sheet(
      (u, v) => {
        const a = u * (Math.PI / 2);
        const r = R + (v - 0.5) * 0.3;
        return [-0.5 + Math.sin(a) * r, 0.055 + (v < 0.12 || v > 0.88 ? 0.015 : 0.0), -0.5 + Math.cos(a) * r];
      },
      12,
      6,
      (_u, v) => (v < 0.12 || v > 0.88 ? tone : 0xe3bd81),
      0.05,
      0x8c6334,
    );
    for (const s of [-0.065, 0.065]) {
      const g: V3[] = pts.map((_p, i) => {
        const a = (i / 12) * (Math.PI / 2);
        return [-0.5 + Math.sin(a) * (R + s), 0.062, -0.5 + Math.cos(a) * (R + s)];
      });
      body.tube(0x5d3b21, g, 0.015, 0.015, { rad: 4, steps: 14, caps: false, ao: 0, grain: 0 });
    }
  } else {
    body.rbox(tone, 0, 0.03, 0, 1.0, 0.06, 0.32, 0.02, { seg: 1, grain: 0.08, c2: 0xe0b878, axis: 'y' });
    for (const s of [-0.065, 0.065]) body.rbox(0x5d3b21, 0, 0.062, s, 1.0, 0.014, 0.036, 0.005, { seg: 1, ao: 0 });
    // male peg and female socket
    body.cyl(tone, 0.5, 0.03, 0, 0.045, 0.045, 0.06, { rot: [0, 0, 0], seg: 10 });
    body.rbox(tone, 0.545, 0.03, 0, 0.09, 0.06, 0.1, 0.02, { seg: 1 });
    body.cyl(0x4a2f1b, -0.44, 0.062, 0, 0.05, 0.05, 0.004, { seg: 10 });
    body.blob(0xc43b3a, 0.1, 0.066, 0.12, 0.04, 0.005, 0.04, { seg: 8, ao: 0 });
    for (let i = 0; i < 3; i++) body.slab(0x6a4528, -0.3 + i * 0.28, 0.062, 0.145, 0.002, 0.002, 0.2);
    if (kind === 1) body.rotation.y = Math.PI / 2;
  }
  m.add(body);
  return m;
}
