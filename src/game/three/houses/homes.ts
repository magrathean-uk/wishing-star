// Cottages and houses
import { type Ctx, doorX, lookFor } from './common.ts';
import { type C, hex, mul } from './kit.ts';
import { mottle } from './kit.ts';
import {
  awning,
  bayWindow,
  chimney,
  cupola,
  doorAt,
  flowerBed,
  hangLantern,
  ivy,
  logPile,
  P,
  plaster,
  plinth,
  signBracket,
  snowLump,
  timberFrame,
  type WinO,
  windowAt,
  wing,
} from './parts.ts';

const FLOWERS: readonly C[][] = [
  [P.flowerRed, P.flowerCream, P.flowerGold],
  [P.flowerPink, P.flowerCream, P.flowerBlue],
  [P.flowerGold, P.flowerRed, P.flowerCream],
];

export interface PorchCfg {
  type: string;
  set: 'warm' | 'cool' | 'rust';
  inset: number; // body width reduction against the footprint
  wallH: number;
  rise: number;
  bays: number;
  dormers: number[];
  porchSpan: number;
  chimneyX: number;
  eaveWin: number; // window row height centre
  cupola?: boolean;
  tall?: boolean;
  flowers?: boolean;
  logs?: boolean;
  archWin?: boolean;
  tile?: [number, number];
}
export function porchHouse(c: Ctx, o: PorchCfg): void {
  const { k, w, v, winter } = c;
  const look = lookFor(v, c.snow, o.set);
  if (o.tile) look.roof = { ...look.roof, tw: o.tile[0], th: o.tile[1] };
  const dX = doorX(o.type, w);
  const L = w - o.inset;
  const zm = c.zFront - 0.3;
  const zb = c.zBack;
  const S = zm - zb;
  const zc = (zm + zb) / 2;
  const y0 = 0.3;
  const wallH = o.wallH;
  const rise = o.rise;
  const seed = 11 + v * 7 + c.seedOff;
  const winBase = (s: number): WinO => ({
    seed: s,
    trim: look.trim,
    shutter: look.shutter,
    box: true,
    mull: o.archWin ? 'bars' : 'cross',
    snow: winter,
    curtain: look.curtain,
    flowers: FLOWERS[v % 3],
    arch: o.archWin,
  });
  plinth(k, -L / 2, L / 2, zb, zm, y0, seed, winter);
  const bayIdx: number[] = [];
  wing(
    k,
    {
      x: 0,
      z: zc,
      y0,
      len: L,
      span: S,
      wallH,
      rise,
      wall: { fn: plaster(look.plaster, seed), kind: 'plaster', frame: true, timber: look.trim },
      roof: look.roof,
      seed,
      trim: look.trim,
      gableWindow: { ...winBase(seed + 1), box: false, shutter: undefined, arch: true },
      bays: o.bays,
      over: 0.22,
    },
    (inf) => {
      k.at(0, 0, S / 2, 0, () => {
        timberFrame(k, -L / 2, L / 2, y0, inf.yE, { seed, posts: o.bays, braces: !o.tall, col: look.trim });
        for (let i = 0; i < o.bays; i++) {
          const bx = inf.bayX(i);
          if (Math.abs(bx - dX) < o.porchSpan / 2 + 0.3) continue;
          bayIdx.push(i);
          windowAt(k, bx, o.eaveWin, Math.min(0.66, inf.bayW - 0.5), 0.74 + (o.tall ? 0.2 : 0), winBase(seed + 3 + i));
        }
      });
      k.at(0, 0, -S / 2, Math.PI, () => {
        timberFrame(k, -L / 2, L / 2, y0, inf.yE, { seed: seed + 1, posts: o.bays, braces: !o.tall, col: look.trim });
        for (let i = 0; i < o.bays; i++)
          windowAt(k, inf.bayX(i), o.eaveWin, Math.min(0.62, inf.bayW - 0.5), 0.74, {
            ...winBase(seed + 9 + i),
            shutter: undefined,
          });
      });
      for (const sx of [-1, 1])
        k.at(sx * (L / 2), 0, 0, (sx * Math.PI) / 2, () => {
          timberFrame(k, -S / 2, S / 2, y0, inf.yE, { seed: seed + 2, posts: 3, col: look.trim });
          windowAt(k, 0, o.eaveWin, 0.66, 0.74, winBase(seed + 15));
        });
    },
  );
  const zf2 = c.zFront;
  const len2 = zf2 - zc;
  const span2 = o.porchSpan;
  const rise2 = (span2 / 2) * (rise / (S / 2));
  wing(k, {
    x: dX,
    z: zc + len2 / 2,
    y0,
    len: len2,
    span: span2,
    wallH,
    rise: rise2,
    rot90: true,
    wall: { fn: plaster(look.plaster, seed + 4), kind: 'plaster', frame: true, timber: look.trim },
    roof: look.roof,
    seed: seed + 5,
    trim: look.trim,
    over: 0.18,
    rake: 0.1,
  });
  plinth(k, dX - span2 / 2, dX + span2 / 2, zc, zf2, y0, seed + 40, winter);
  k.at(dX, 0, zf2, 0, () =>
    timberFrame(k, -span2 / 2, span2 / 2, y0, y0 + wallH, { seed: seed + 6, posts: 3, braces: false, col: look.trim }),
  );
  k.at(0, 0, zf2, 0, () => {
    doorAt(k, dX, y0, 0.86, { seed, col: look.door, trim: look.trim, arch: true, star: true, steps: 2, snow: winter });
    windowAt(k, dX, y0 + wallH + rise2 * 0.38, 0.42, 0.42, {
      seed: seed + 7,
      trim: look.trim,
      round: true,
      mull: 'cross',
      snow: winter,
    });
    hangLantern(k, dX + span2 / 2 - 0.33, 1.85, 0, 0.26, 1);
    if (span2 > 1.9)
      windowAt(k, dX - span2 / 2 + 0.33, 1.3, 0.3, 0.55, {
        seed: seed + 8,
        trim: look.trim,
        mull: 'none',
        box: false,
        sill: false,
      });
  });
  const drop = (0.22 * rise) / (S / 2);
  const zd = zm + 0.22;
  for (const dx of o.dormers) {
    if (Math.abs(dx - dX) < span2 / 2 + 0.55) continue;
    wing(k, {
      x: dx,
      z: zd - 0.65,
      y0: y0 + wallH - drop - 0.05,
      len: 1.3,
      span: 1.0,
      wallH: 0.72,
      rise: 0.46,
      rot90: true,
      wall: { fn: plaster(look.plaster, seed + 30), kind: 'plaster', frame: false },
      roof: { ...look.roof, tw: 0.2, th: 0.13 },
      seed: seed + 31,
      trim: look.trim,
      over: 0.12,
      rake: 0.08,
      ends: [true, false],
    });
    k.at(0, 0, zd, 0, () =>
      windowAt(k, dx, y0 + wallH - drop + 0.28, 0.4, 0.46, {
        seed: seed + 33,
        trim: look.trim,
        mull: 'cross',
        snow: winter,
      }),
    );
  }
  chimney(k, o.chimneyX, zc - 0.45, y0 + wallH + rise - 1.0, y0 + wallH + rise + 0.45, {
    seed,
    snow: winter,
    lean: 0.03,
    pots: 2,
    w: 0.56,
  });
  if (o.cupola)
    cupola(k, dX, y0 + wallH + rise2 * 0.0 + rise2 - 0.0, zc + len2 / 2 - 0.2 + 0.0, 0.34, 0.55, {
      seed,
      wall: look.plaster,
      roof: look.roof.base,
      roofAlt: look.roof.alt,
      snow: winter,
      bell: true,
      clock: false,
    });
  if (o.logs !== false) logPile(k, L / 2 + 0.2, zc + 0.1, 'z', seed, 2, winter);
  flowerBed(k, -L / 2 + 0.55, zm + 0.2, 0.9, seed + 3, FLOWERS[v % 3]);
  if (!winter) k.at(-L / 2 + 0.25, 0, zm, 0, () => ivy(k, 0, 2.0, 0.5, seed, 0.05));
}

export function cottage(c: Ctx): void {
  porchHouse(c, {
    type: 'cottage',
    set: 'warm',
    inset: 0.7,
    wallH: 1.9,
    rise: 1.4,
    bays: 4,
    dormers: [-1.65, 1.65],
    porchSpan: 2.1,
    chimneyX: c.v === 1 ? 1.5 : -1.5,
    eaveWin: 1.2,
  });
}
export function villagerA(c: Ctx): void {
  porchHouse(c, {
    type: 'villager_house_a',
    set: c.v === 0 ? 'rust' : 'cool',
    inset: 0.5,
    wallH: 1.8,
    rise: 1.3,
    bays: 3,
    dormers: [],
    porchSpan: 1.8,
    chimneyX: c.v === 1 ? 1.1 : -1.1,
    eaveWin: 1.2,
    logs: false,
  });
}
export function school(c: Ctx): void {
  porchHouse(c, {
    type: 'school',
    set: 'cool',
    inset: 0.5,
    wallH: 2.0,
    rise: 1.3,
    bays: 6,
    dormers: [-2.3, 2.3],
    porchSpan: 2.2,
    chimneyX: 2.0,
    eaveWin: 1.3,
    cupola: true,
    tall: true,
    logs: false,
    archWin: true,
    tile: [0.38, 0.26],
  });
}

export function cafe(c: Ctx): void {
  const { k, w, v, winter } = c;
  const look = lookFor(v, c.snow, 'rust');
  const dX = doorX('cafe', w);
  const W = w - 0.55;
  const zm = c.zFront - 0.1;
  const zb = c.zBack;
  const D = zm - zb;
  const zc = (zm + zb) / 2;
  const y0 = 0.3;
  const wallH = 2.0;
  const rise = 1.35;
  const seed = 41 + v * 9;
  const aw: readonly [C, C] = v === 0 ? [P.berry, P.linen] : v === 1 ? [P.pine, P.linen] : [P.indigo, hex(0xe6d6a8)];
  const winB = (s: number): WinO => ({
    seed: s,
    trim: look.trim,
    shutter: look.shutter,
    box: true,
    mull: 'grid',
    snow: winter,
    curtain: look.curtain,
    flowers: FLOWERS[(v + 1) % 3],
  });
  plinth(k, -W / 2, W / 2, zb, zm, y0, seed, winter);
  wing(
    k,
    {
      x: 0,
      z: zc,
      y0,
      len: D,
      span: W,
      rot90: true,
      wall: { fn: plaster(look.plaster, seed), kind: 'plaster', frame: true, timber: look.trim },
      wallH,
      rise,
      roof: look.roof,
      seed,
      trim: look.trim,
      bays: 3,
      over: 0.2,
      rake: 0.14,
      gableWindow: { ...winB(seed + 1), box: false, shutter: undefined, round: true },
    },
    (inf) => {
      // front (local -x end, facing world +z)
      k.at(-D / 2, 0, 0, -Math.PI / 2, () => {
        timberFrame(k, -W / 2, W / 2, y0, inf.yE, {
          seed,
          posts: 5,
          braces: false,
          col: look.trim,
          mid: y0 + wallH * 0.84,
        });
        bayWindow(k, -1.45, 1.0, 0.95, 0.9, {
          seed: seed + 2,
          trim: look.trim,
          roof: mul(look.roof.base, 1.0),
          snow: winter,
        });
        windowAt(k, 1.55, 1.35, 0.7, 0.8, winB(seed + 3));
        awning(k, dX - 0.78, dX + 0.78, 2.12, { seed, cols: aw, depth: 0.46, drop: 0.5, snow: winter });
        doorAt(k, dX, y0, 0.88, {
          seed,
          col: look.door,
          trim: look.trim,
          arch: false,
          glassTop: true,
          steps: 1,
          snow: winter,
          h: 1.62,
        });
        signBracket(k, 2.1, 2.05, 'apple', seed, 0.3);
        hangLantern(k, dX - 0.95, 1.75, 0, 0.24, 0.9);
        k.box(dX + 1.0, y0, 0.0, dX + 1.0 + 0.38, y0 + 0.5, 0.04, P.timberDark, P.timberDark, 8);
        k.box(dX + 1.02, y0 + 0.03, 0.04, dX + 1.36, y0 + 0.47, 0.05, hex(0x2d3436), hex(0x2d3436), 8);
        for (let i = 0; i < 4; i++)
          k.box(
            dX + 1.06,
            y0 + 0.1 + i * 0.09,
            0.05,
            dX + 1.06 + 0.12 + (i % 2) * 0.12,
            y0 + 0.115 + i * 0.09,
            0.052,
            hex(0xe5dfcd),
            hex(0xe5dfcd),
            8,
          );
      });
      k.at(D / 2, 0, 0, Math.PI / 2, () => {
        timberFrame(k, -W / 2, W / 2, y0, inf.yE, { seed: seed + 1, posts: 4, col: look.trim });
        for (const x of [-1.2, 1.2]) windowAt(k, x, 1.3, 0.62, 0.74, { ...winB(seed + 9), shutter: undefined });
      });
      for (const sx of [-1, 1])
        k.at(0, 0, (sx * W) / 2, sx > 0 ? 0 : Math.PI, () => {
          timberFrame(k, -D / 2, D / 2, y0, inf.yE, { seed: seed + 2, posts: 3, col: look.trim });
          for (let i = 0; i < 3; i++)
            if (!(sx > 0 && i === 0)) windowAt(k, inf.bayX(i), 1.3, 0.62, 0.74, winB(seed + 15 + i));
        });
    },
  );
  chimney(k, 0.5, zc - 0.5, y0 + wallH + rise - 1.2, y0 + wallH + rise + 0.45, {
    seed,
    snow: winter,
    lean: 0.025,
    pots: 1,
    brick: true,
    w: 0.54,
  });
  flowerBed(k, dX + 1.5, zm + 0.25, 0.7, seed + 4, FLOWERS[v % 3]);
  void ivy;
  void logPile;
  void mottle;
  void snowLump;
}
