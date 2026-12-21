// The four gable-front homes share joinery, but retain their map silhouettes.
import { type Ctx, doorX } from './common.ts';
import { type C, type Kit, hex, mul } from './kit.ts';
import { boards, chimney, doorAt, P, plaster, plinth, windowAt, wing } from './parts.ts';

export const FL: readonly C[][] = [
  [P.flowerRed, P.flowerCream, P.flowerGold],
  [P.flowerPink, P.flowerCream, P.flowerBlue],
  [P.flowerGold, P.flowerRed, P.flowerCream],
];
const timber = hex(0x874a22),
  gold = hex(0xf7b742),
  biscuit = hex(0xd2ac82);
const sides = [-1, 1];

// Jambs and nine wedge stones around the door. These also frame the
// post office and school entrances.
export function entrance(
  k: Kit,
  x: number,
  y: number,
  w: number,
  h: number,
  arch: boolean,
  col: C,
  snow: boolean,
  seed: number,
  glass = false,
): void {
  doorAt(k, x, y, w, { seed, col, trim: timber, arch, glassTop: glass, snow, h, steps: 2 });
  const spring = y + h - (arch ? w / 2 : 0);
  k.with('stone', () => {
    for (const sd of sides)
      for (let j = 0; j < 4; j++) {
        const dy = (spring - y) / 4;
        k.cbox(
          x + sd * (w / 2 + 0.124),
          y + (j + 0.5) * dy,
          0.085,
          0.226,
          dy - 0.014,
          0.19,
          mul(biscuit, 1 - 0.107 * (j % 2)),
        );
      }
    if (arch) {
      for (let i = 0; i < 9; i++) {
        const a = ((i + 0.5) * Math.PI) / 9;
        const r = w / 2 + 0.122;
        k.at(
          x + Math.cos(a) * r,
          spring + Math.sin(a) * r,
          0.092,
          0,
          () => {
            k.cbox(0, 0, 0, i === 4 ? 0.315 : 0.233, r * 0.334, 0.205, i === 4 ? P.cream : biscuit, undefined, 0);
          },
          0,
          a,
        );
      }
    } else k.cbox(x, spring + 0.095, 0.094, w + 0.55, 0.225, 0.22, biscuit);
  });
  k.with('brass', () => {
    k.blob(x + 0.29 * w, y + 0.696, 0.126, 0.078, 0.079, 0.072, gold, 10, 5, 0);
    if (arch && !glass)
      for (const d of [0.379, 1.014]) {
        k.cbox(x - 0.357 * w, y + d, 0.115, 0.318, 0.058, 0.057, P.iron);
        k.blob(x - 0.224 * w, y + d, 0.138, 0.051, 0.042, 0.035, P.brass, 7, 4, 0);
      }
  });
}
export function corners(k: Kit, w: number, z0: number, z1: number, height: number, base = 0.296): void {
  const n = Math.ceil((height - base) / 0.361),
    dy = (height - base) / n;
  k.with('stone', () => {
    for (const s of sides)
      for (const t of sides)
        for (let j = 0; j < n; j++) {
          const len = j % 2 ? 0.278 : 0.376;
          const z = t === 1 ? z1 : z0;
          k.cbox(
            s * (w / 2 - len / 2 + 0.055),
            base + (j + 0.5) * dy,
            z - t * 0.067,
            len,
            dy - 0.014,
            0.255,
            mul(biscuit, 0.872 + 0.125 * (j % 2)),
          );
        }
  });
}

export function familyHome(c: Ctx): void {
  const { k, type, w, winter, v } = c;
  const home = type === 'cottage',
    rabbits = type === 'bing_house';
  const W = w - 0.51,
    zf = 1.45,
    zb = -1.702,
    y0 = 0.283;
  const wallH = home ? 2.155 : rabbits ? 3.079 : 2.879;
  const eave = y0 + wallH,
    rise = home ? 1.534 : rabbits ? 1.405 : 1.244;
  const seed = c.seedOff + v * 71;
  const door = doorX(type, w);
  const colour = home ? hex(0x965021) : rabbits ? hex(0x577835) : hex(0xc44027);
  const wall = home ? hex(0xffecd0) : rabbits ? hex(0xf9dbac) : hex(0xffc04b);
  const tile = [hex(0xc95727), hex(0xc53f28), hex(0xce512b)][v]!;
  plinth(k, -W / 2, W / 2, zb, zf, y0, seed, winter);
  wing(k, {
    x: 0,
    z: (zf + zb) / 2,
    y0,
    len: zf - zb,
    span: W,
    rot90: true,
    wallH,
    rise,
    wall: { fn: plaster(wall, seed), kind: 'plaster', frame: false },
    roof: { base: tile, alt: hex(0xe37337), kind: 'scallop', tw: 0.408, th: 0.298, snow: c.snow },
    over: 0.213,
    rake: 0.159,
    seed,
    trim: timber,
  });
  corners(k, W, zb, zf, eave, y0);
  const pane = (x: number, y: number, size: number, flowers = false) => {
    windowAt(k, x, y, size, size * 1.066, {
      seed: seed + Math.round(x * 17 + y * 23),
      arch: flowers,
      trim: timber,
      box: flowers,
      flowers: FL[v],
      snow: winter,
      mull: 'cross',
      frameW: 0.072,
    });
    if (!flowers) k.cbox(x, y - size * 0.568, 0.078, size + 0.25, 0.114, 0.179, winter ? P.snow : biscuit);
  };
  k.at(0, 0, zf, 0, () => {
    entrance(
      k,
      door,
      y0,
      home ? 1.162 : rabbits ? 0.901 : 0.762,
      home ? 1.825 : 1.329,
      home || rabbits,
      colour,
      winter,
      seed,
    );
    if (home) {
      for (const s of sides) {
        pane(s * 1.413, 1.338, 0.818, true);
        k.at(
          s * 0.512,
          eave + 0.438,
          0.08,
          0,
          () => k.cbox(0, 0, 0, 0.12, 1.381, 0.147, timber, undefined, 0),
          0,
          -s * 0.828,
        );
      }
      k.cbox(0, eave + rise * 0.454, 0.093, 0.174, rise * 0.91, 0.147, timber);
      // The rear face must clear the plaster when the camera passes
      // through the cottage. Keep the front face at the same depth.
      k.cbox(0, eave, 0.108, W + 0.054, 0.205, 0.192, timber);
      k.blob(0, eave, 0.227, 0.087, 0.087, 0.047, P.brass, 10, 4, 0);
    } else {
      for (const sd of sides) {
        pane(sd * (rabbits ? 1.31 : 1.037), 2.419, rabbits ? 0.717 : 0.633);
        const x = rabbits ? sd * 1.331 : sd === 1 ? 0.914 : -1.326;
        pane(x, 0.978, rabbits ? 0.674 : sd === 1 ? 0.709 : 0.442);
      }
      if (rabbits) {
        k.cbox(0, 1.766, 0.058, W + 0.087, 0.15, 0.126, timber);
        k.cbox(0, eave, 0.051, W, 0.103, 0.106, timber);
        windowAt(k, 0, eave + 0.488, 0.618, 0.618, { seed, round: true, trim: timber, sill: false });
        k.cbox(0, eave + 0.488, 0.059, 0.034, 0.612, 0.032, timber);
        k.cbox(0, eave + 0.488, 0.061, 0.612, 0.034, 0.033, timber);
      }
    }
  });
  for (const s of sides)
    k.at((s * W) / 2, 0, (zf + zb) / 2, (s * Math.PI) / 2, () => {
      for (const x of [-0.684, 0.683]) {
        pane(x, home ? 1.315 : 1.028, home ? 0.721 : 0.592);
        if (!home) pane(x, 2.446, 0.647);
      }
      if (rabbits) k.cbox(0, 1.766, 0.053, zf - zb, 0.15, 0.138, timber);
    });
  k.at(0, 0, zb, Math.PI, () => {
    for (const s of sides) pane(s * 0.992, 1.119, 0.701);
  });
  const chimneyX = rabbits ? -1.285 : home ? 1.377 : 1.051;
  chimney(k, chimneyX, -0.581, eave + 0.093, eave + rise + 0.128, { seed, snow: winter, brick: home, w: 0.564 });
}

export function workshop(c: Ctx): void {
  const { k, type, w, v, winter } = c;
  const W = w - 0.55,
    zf = 1.415,
    zb = c.zBack,
    seed = v + 88;
  const door = doorX(type, w);
  const wood = hex(0xae622d),
    trim = hex(0x79401c);
  const green = hex(0x50713e),
    pale = hex(0x89a55f);
  plinth(k, -W / 2, W / 2, zb, zf, 0.34, seed, winter);
  wing(k, {
    x: 0,
    z: (zf + zb) / 2,
    y0: 0.34,
    len: zf - zb,
    span: W,
    rot90: true,
    wallH: 2.093,
    rise: 1.311,
    wall: { kind: 'plaster', fn: boards(wood, seed), frame: true, timber: trim },
    roof: { kind: 'shake', tw: 0.453, th: 0.79, base: green, alt: pale, snow: c.snow },
    seed,
    trim,
    over: 0.237,
  });
  for (const s of sides)
    k.at((s * W) / 2, 0, (zf + zb) / 2, (s * Math.PI) / 2, () => {
      for (let i = 0; i < 6; i++) k.cbox(0, 0.548 + i * 0.331, 0.083, zf - zb, 0.302, 0.161, mul(wood, 1 + i * 0.034));
      windowAt(k, 0, 1.45, 0.97, 0.862, { seed, trim, box: false, mull: 'grid', snow: winter });
    });
  k.at(0, 0, zf, 0, () => {
    doorAt(k, door, 0.242, 1.807, { seed, col: wood, trim, steps: 1, snow: winter, h: 1.904, doubleLeaf: true });
    k.with('timber', () => {
      k.cbox(0, 2.399, 0.067, W, 0.183, 0.168, trim);
      for (const s of sides) {
        k.cbox(s * (W / 2 - 0.073), 1.315, 0.073, 0.163, 2.29, 0.164, trim);
        k.at(
          door + s * 0.48,
          1.141,
          0.106,
          0,
          () => k.cbox(0, 0, 0, 0.112, 1.849, 0.076, trim, undefined, 0),
          0,
          s * 0.548,
        );
      }
      k.cbox(door, 2.423, 0.228, 1.647, 0.453, 0.157, wood);
    });
    for (const s of sides) {
      k.cbox(door + s * 0.617, 1.86, 0.19, 0.384, 0.085, 0.05, P.iron);
      k.cbox(door + s * 0.091, 1.041, 0.211, 0.053, 0.284, 0.065, P.iron);
    }
    k.with('brass', () => {
      k.cbox(door, 2.403, 0.325, 0.646, 0.107, 0.044, gold);
      k.at(door + 0.043, 2.506, 0.327, 0, () => k.cbox(0, 0, 0, 0.076, 0.268, 0.043, gold), 0, -0.586);
    });
    windowAt(k, 1.068, 1.332, 1.392, 1.119, { seed, trim, mull: 'grid', frameW: 0.096, snow: winter });
  });
  k.with('brass', () => {
    k.cyl(1.385, 2.757, -0.639, 0.128, 0.135, 1.068, 10, P.iron);
    k.cyl(1.385, 3.75, -0.639, 0.179, 0.172, 0.074, 10, trim);
    k.cyl(1.385, 3.838, -0.639, 0.244, 0.049, 0.135, 10, winter ? P.snow : P.brass);
    k.at(1.385, 0, -0.639, 0, () => k.flue(3.952));
  });
}
