import { type Ctx, doorX } from './common.ts';
import { type Kit, hex, mul, mottle } from './kit.ts';
import { corners, entrance } from './gable.ts';
import { chimney, P, plaster, plinth, windowAt, wing } from './parts.ts';

const wood = hex(0x874620),
  dark = hex(0x552916),
  cream = hex(0xffe5ae),
  gold = hex(0xffb332);
const sides = [-1, 1];

function civic(c: Ctx, post: boolean): void {
  const { k, w, winter, v } = c;
  const dx = doorX(c.type, w),
    seed = v + 31;
  const zf = 1.097,
    zb = c.zBack,
    W = w - 0.462;
  const base = post ? hex(0xbb4024) : hex(0x5c6a83),
    alt = post ? hex(0xd55934) : hex(0x8292ae);
  const roof = { base, alt, kind: 'slate' as const, tw: 0.45, th: 0.338, snow: c.snow };
  const wall = post ? hex(0xc76241) : hex(0xffdf91);
  const height = post ? 2.149 : 1.948,
    rise = post ? 1.422 : 1.176;
  plinth(k, -W / 2, W / 2, zb, zf, 0.284, seed, winter);
  const wingWall = { fn: plaster(wall, seed), kind: 'plaster' as const, frame: false };
  wing(k, {
    x: 0,
    z: (zf + zb) / 2,
    y0: 0.283,
    len: W,
    span: zf - zb,
    wallH: height,
    rise,
    wall: wingWall,
    roof,
    seed,
    trim: wood,
    over: 0.187,
    gableWindow: { seed, trim: wood, sill: false },
  });
  corners(k, W, zb, zf, height + 0.283, 0.283);
  for (const side of sides)
    k.at((side * W) / 2, 0, (zf + zb) / 2, (side * Math.PI) / 2, () => {
      for (const x of [-0.566, 0.566])
        windowAt(k, x, 1.264, 0.684, 0.867, { seed, trim: cream, snow: winter, mull: 'cross' });
    });
  k.at(0, 0, zf, 0, () => {
    for (const x of post ? [-1.51, 1.521] : [-2.014, -1.34, 0.911, 2.016]) {
      windowAt(k, x, 1.253, post ? 0.777 : x < 0 ? 0.484 : 0.794, post ? 1.094 : 0.827, {
        seed,
        trim: cream,
        snow: winter,
        mull: 'cross',
        arch: post,
        frameW: 0.067,
      });
    }
    if (post) {
      for (let i = 0; i < 9; i++) {
        for (const x of [-1.976, 1.976])
          k.cbox(x, 0.389 + i * 0.211, 0.018, 0.213, 0.181, 0.094, i % 2 ? P.brick : hex(0xcd7958));
      }
    }
  });
  wing(k, {
    x: dx,
    z: 1.009,
    y0: 0.243,
    len: 0.963,
    span: post ? 1.726 : 1.404,
    rot90: true,
    wallH: post ? 2.244 : 1.811,
    rise: post ? 0.866 : 0.603,
    wall: wingWall,
    roof: { ...roof, tw: 0.291, th: 0.231 },
    seed: seed + 9,
    trim: cream,
    over: 0.134,
    rake: 0.081,
  });
  k.at(dx, 0, 1.497, 0, () => {
    entrance(k, 0, 0.202, post ? 1.05 : 0.91, 1.517, post, hex(0x345f89), winter, seed, true);
    if (post) {
      for (const x of [-0.738, 0.738]) {
        k.cbox(x, 1.22, 0.051, 0.145, 2.357, 0.138, cream);
        k.cbox(x, 0.242, 0.083, 0.239, 0.407, 0.197, cream);
      }
      clock(k, 2.407);
    }
  });
  if (post) {
    chimney(k, -1.327, -0.679, 2.563, 3.863, { seed, w: 0.547, snow: winter, brick: true });
    k.at(1.155, 0, 1.656, 0, () => {
      const red = hex(0xca3021);
      k.cyl(0, 0, 0, 0.228, 0.226, 0.197, 14, P.iron);
      k.cyl(0, 0.169, 0, 0.202, 0.203, 0.968, 14, red);
      k.cyl(0, 1.113, 0, 0.247, 0.252, 0.086, 14, P.berry);
      k.blob(0, 1.187, 0, 0.253, 0.121, 0.255, winter ? P.snow : red, 15, 6, 0);
      k.cbox(0, 0.949, 0.19, 0.268, 0.078, 0.046, dark);
      k.cbox(0, 0.657, 0.199, 0.243, 0.16, 0.029, cream);
    });
  } else {
    k.at(dx, 0.283 + height + rise - 0.086, -0.204, 0, () => {
      k.cbox(0, 0.079, 0, 0.819, 0.189, 0.79, cream);
      for (const x of sides) for (const z of sides) k.cbox(x * 0.319, 0.441, z * 0.243, 0.083, 0.645, 0.083, cream);
      k.with('brass', () => {
        k.lathe(
          [
            [0.199, 0.272],
            [0.121, 0.415],
            [0.116, 0.592],
            [0.048, 0.666],
          ],
          14,
          gold,
        );
        k.blob(0, 0.27, 0, 0.061, 0.094, 0.061, P.brass, 9, 4, 0);
      });
      wing(k, {
        x: 0,
        z: 0,
        y0: 0.726,
        len: 0.653,
        span: 0.698,
        rot90: true,
        wallH: 0.058,
        rise: 0.372,
        seed,
        roof: { ...roof, tw: 0.243, th: 0.17 },
        wall: wingWall,
        trim: cream,
        over: 0.103,
        rake: 0.069,
      });
      k.blob(0, 1.245, 0, 0.086, 0.106, 0.086, gold, 8, 5, 0);
    });
  }
}

function clock(k: Kit, y: number): void {
  k.at(
    0,
    y,
    0.097,
    0,
    () => {
      k.cyl(0, 0, 0, 0.495, 0.496, 0.113, 32, dark);
      k.cyl(0, 0.115, 0, 0.465, 0.442, 0.034, 32, gold);
      k.cyl(0, 0.15, 0, 0.405, 0.405, 0.016, 32, cream);
    },
    Math.PI / 2,
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    k.at(0.34 * Math.sin(a), y + 0.34 * Math.cos(a), 0.27, 0, () => k.cbox(0, 0, 0, 0.025, 0.068, 0.024, dark), 0, -a);
  }
  for (const s of sides)
    k.at(0, y, 0.287, 0, () => k.cbox(0, 0.119, 0, 0.034, s < 0 ? 0.363 : 0.27, 0.03, dark), 0, s * 0.88);
  k.blob(0, y, 0.297, 0.046, 0.047, 0.023, gold, 9, 4, 0);
}
export function school(c: Ctx): void {
  civic(c, false);
}
export function postOffice(c: Ctx): void {
  civic(c, true);
}

/** Chunky timber or sandstone. Four stepped courses make a square roof. */
export function villager(c: Ctx): void {
  const { k, w, h, winter, v } = c,
    straw = c.type === 'villager_house_b';
  const door = doorX(c.type, w),
    side = w / 2 - 0.254,
    front = h / 2 - 0.286;
  const sand = hex(0xe7bf7f),
    ochre = hex(0xeab63d),
    pine = hex(0xba7636);
  const wall = straw ? sand : pine;
  const wallH = 1.986;
  k.cbox(0, wallH / 2, 0, side * 2 - 0.042, wallH, front * 2 - 0.042, mul(wall, 0.639));
  for (let i = 0; i < 4; i++)
    k.at(0, 0, 0, (i * Math.PI) / 2, () => {
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 6; col++) {
          const x = ((col + 0.5) / 3 - 1) * side,
            y = (row + 0.5) * wallH * 0.25;
          const colr = straw ? sand : row < 2 ? P.stoneC : pine;
          k.with(straw || row < 2 ? 'stone' : 'timber', () => {
            k.cbox(
              x,
              y,
              front,
              side / 3 - 0.016,
              wallH / 4 - 0.017,
              0.089,
              mul(colr, 0.921 + 0.087 * Math.sin(19 * col + 3 * row + i + v)),
            );
          });
        }
      if (!straw) {
        k.with('timber', () => k.cbox(-side + 0.014, 0.968, front, 0.329, 1.936, 0.32, wood));
        k.cbox(-side + 0.014, 1.855, front + 0.128, 0.321, 0.272, 0.147, pine);
        k.cbox(-side + 0.014, 1.855, front + 0.21, 0.181, 0.152, 0.044, wood);
      }
      for (const x of i === 0 ? [-1.169, 0.843] : [-0.832, 0.832]) {
        k.cbox(x, 1.064, front + 0.052, 0.593, 0.609, 0.113, wood);
        k.with('glow', () => k.cbox(x, 1.07, front + 0.107, 0.452, 0.451, 0.038, P.glowBot));
        if (!straw) k.cbox(x, 1.066, front + 0.146, 0.04, 0.48, 0.034, cream);
        k.cbox(x, 0.778, front + 0.122, 0.657, 0.092, 0.193, wall);
      }
    });
  k.at(door, 0, front + 0.082, 0, () => {
    k.cbox(0, 0.808, 0, 0.744, 1.616, 0.096, dark);
    k.cbox(0, 0.781, 0.053, 0.645, 1.535, 0.051, wood);
    for (const y of [0.37, 0.901, 1.299])
      for (const s of sides) {
        k.with(y > 0.778 ? 'glow' : 'timber', () =>
          k.cbox(s * 0.154, y, 0.085, 0.197, 0.26, 0.024, y > 0.778 ? gold : mul(wood, 0.581)),
        );
      }
    k.cbox(0.246, 0.723, 0.114, 0.081, 0.081, 0.058, P.iron);
  });
  for (let j = 0; j < 4; j++) {
    const dim = 3.96 - j * 0.773,
      y = wallH + j * 0.356;
    const c = straw ? ochre : pine;
    k.cbox(0, y + 0.126, 0, dim, 0.359, dim, mottle(c, v + j, 0.263, 5), winter ? P.snow : mul(c, 1.13), 0);
    for (let i = 0; i < 4; i++)
      k.at(0, y, 0, (i * Math.PI) / 2, () => {
        for (let n = 1; n <= 5 - j; n++)
          k.cbox((n / (6 - j) - 0.5) * dim, 0.151, dim / 2, 0.082, 0.323, 0.029, straw ? P.brick : wood);
        if (winter) k.cbox(0, 0.294, dim / 2, dim + 0.016, 0.119, 0.09, P.snow);
      });
  }
}
