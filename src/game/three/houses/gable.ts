// Gable-front buildings: shop and house fronts with the door on the gable end, and their variants.
import { type Ctx, doorX, type Look, lookFor } from './common.ts';
import { type C, hex, mul } from './kit.ts';
import {
  awning,
  bayWindow,
  boards,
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
  type WallS,
  type WinO,
  windowAt,
  wing,
} from './parts.ts';

export const FL: readonly C[][] = [
  [P.flowerRed, P.flowerCream, P.flowerGold],
  [P.flowerPink, P.flowerCream, P.flowerBlue],
  [P.flowerGold, P.flowerRed, P.flowerCream],
];

export interface Frame {
  c: Ctx;
  look: Look;
  W: number;
  D: number;
  y0: number;
  yE: number;
  rise: number;
  wallH: number;
  dX: number;
  zm: number;
  zc: number;
  seed: number;
  winB: (s: number) => WinO;
}
export interface GableCfg {
  type: string;
  set: 'warm' | 'cool' | 'rust';
  inset?: number;
  frontInset?: number;
  wallH: number;
  rise: number;
  wall?: (look: Look, seed: number) => WallS;
  roofKind?: 'scallop' | 'slate' | 'shake';
  frame?: boolean;
  front: (f: Frame) => void;
  sides?: (f: Frame, sx: number, inf: { bayX: (i: number) => number; bayW: number }) => void;
  extras?: (f: Frame) => void;
  bays?: number;
  gableWin?: Partial<WinO> | null;
  chimney?: { x: number; z?: number; brick?: boolean; pots?: number } | null;
  over?: number;
  rake?: number;
  y0?: number;
  tweak?: (look: Look) => void;
}

/** Local frame helpers: front face frame has x = world x, y up, z out. */
export function gableHouse(c: Ctx, o: GableCfg): Frame {
  const { k, w, v, winter } = c;
  const look = lookFor(v, c.snow, o.set);
  if (o.roofKind) look.roof.kind = o.roofKind;
  if (o.tweak) o.tweak(look);
  const W = w - (o.inset ?? 0.4);
  const zm = c.zFront - (o.frontInset ?? 0.1);
  const zb = c.zBack;
  const D = zm - zb;
  const zc = (zm + zb) / 2;
  const y0 = o.y0 ?? 0.3;
  const seed = 71 + v * 13 + c.seedOff;
  const winB = (s: number): WinO => ({
    seed: s,
    trim: look.trim,
    shutter: look.shutter,
    box: true,
    mull: 'grid',
    snow: winter,
    curtain: look.curtain,
    flowers: FL[v % 3],
  });
  const f: Frame = {
    c,
    look,
    W,
    D,
    y0,
    yE: y0 + o.wallH,
    rise: o.rise,
    wallH: o.wallH,
    dX: doorX(o.type, w),
    zm,
    zc,
    seed,
    winB,
  };
  const wall: WallS = o.wall
    ? o.wall(look, seed)
    : { fn: plaster(look.plaster, seed), kind: 'plaster', frame: o.frame ?? true, timber: look.trim };
  plinth(c.k, -W / 2, W / 2, zb, zm, y0, seed, winter);
  const gw =
    o.gableWin === null
      ? null
      : { ...winB(seed + 1), box: false, shutter: undefined, round: true, ...(o.gableWin ?? {}) };
  wing(
    k,
    {
      x: 0,
      z: zc,
      y0,
      len: D,
      span: W,
      rot90: true,
      wall,
      wallH: o.wallH,
      rise: o.rise,
      roof: look.roof,
      seed,
      trim: look.trim,
      bays: o.bays ?? 3,
      over: o.over ?? 0.2,
      rake: o.rake ?? 0.14,
      gableWindow: gw,
    },
    (inf) => {
      k.at(-D / 2, 0, 0, -Math.PI / 2, () => o.front(f));
      k.at(D / 2, 0, 0, Math.PI / 2, () => {
        if (wall.frame) timberFrame(k, -W / 2, W / 2, y0, inf.yE, { seed: seed + 1, posts: 4, col: look.trim });
        for (const x of [-W * 0.26, W * 0.26])
          windowAt(k, x, y0 + 1.0, 0.62, 0.74, { ...winB(seed + 9), shutter: undefined });
      });
      for (const sx of [-1, 1])
        k.at(0, 0, (sx * W) / 2, sx > 0 ? 0 : Math.PI, () => {
          if (wall.frame) timberFrame(k, -D / 2, D / 2, y0, inf.yE, { seed: seed + 2, posts: 3, col: look.trim });
          if (o.sides) o.sides(f, sx, inf);
          else for (let i = 0; i < inf.bayX.length + 3; i++) void i;
          if (!o.sides)
            for (let i = 0; i < (o.bays ?? 3); i++) windowAt(k, inf.bayX(i), y0 + 1.0, 0.62, 0.74, winB(seed + 15 + i));
        });
    },
  );
  const ch = o.chimney === undefined ? { x: -0.7 } : o.chimney;
  if (ch)
    chimney(k, ch.x, ch.z ?? zc - 0.3, y0 + o.wallH + o.rise - 1.1, y0 + o.wallH + o.rise + 0.42, {
      seed,
      snow: winter,
      lean: 0.025,
      pots: ch.pots ?? 1,
      brick: ch.brick,
      w: 0.52,
    });
  if (o.extras) o.extras(f);
  return f;
}

// ---------------------------------------------------------------- types

export function workshop(c: Ctx): void {
  const { k, winter, v } = c;
  gableHouse(c, {
    type: 'workshop',
    set: 'cool',
    inset: 1.75,
    wallH: 2.1,
    rise: 1.45,
    frame: false,
    roofKind: 'scallop',
    wall: (_look, seed) => ({
      fn: boards(v === 0 ? hex(0x8b7458) : v === 1 ? hex(0x7d6d62) : hex(0x6e7b6e), seed),
      kind: 'board',
      frame: false,
    }),
    gableWin: null,
    bays: 3,
    chimney: null,
    front: (f) => {
      const { look, y0, dX } = f;
      const dxl = dX;
      // posts and corner beams as exposed frame
      timberFrame(k, -f.W / 2, f.W / 2, y0, f.yE, { seed: f.seed, posts: 4, col: look.trim, braces: false });
      doorAt(k, dxl, y0, 0.96, {
        seed: f.seed,
        col: P.pine,
        trim: look.trim,
        arch: false,
        steps: 2,
        snow: winter,
        h: 1.7,
      });
      windowAt(k, 1.0, 1.35, 1.2, 0.9, { ...f.winB(f.seed + 2), shutter: look.shutter, mull: 'grid' });
      // hay loft door with a hoist beam
      const ly = f.yE + 0.5;
      k.box(-0.38, ly - 0.45, 0, 0.38, ly + 0.45, 0.05, mul(look.trim, 1.1), mul(look.trim, 1.2), 8);
      k.box(-0.34, ly - 0.41, 0.05, -0.02, ly + 0.41, 0.075, hex(0x6c5035), hex(0x6c5035), 8);
      k.box(0.02, ly - 0.41, 0.05, 0.34, ly + 0.41, 0.075, hex(0x77593a), hex(0x77593a), 8);
      k.box(-0.04, ly + 0.45, 0, 0.04, ly + 0.58, 0.4, look.trim, look.trim, 8);
      k.with('brass', () => {
        k.box(-0.01, ly + 0.2, 0.36, 0.01, ly + 0.55, 0.38, P.iron, P.iron, 8);
        k.blob(0, ly + 0.15, 0.37, 0.05, 0.05, 0.02, P.brass, 6, 3, 0, 4);
      });
      signBracket(k, f.W / 2 - 0.35, 2.15, 'gear', f.seed, 0.32);
      hangLantern(k, dxl + 0.75, 1.8, 0, 0.24, 0.9);
    },
    extras: (f) => {
      const { y0, zc, W, D } = f;
      // lean-to workshop bay on the east with its own shed roof, stacked planks and a stovepipe
      const x0 = W / 2;
      const x1 = x0 + 0.7;
      const z0 = zc - D / 2 + 0.2;
      const z1 = zc + D / 2 - 0.9;
      const hy = 1.85;
      k.box(x0 - 0.05, y0, z0, x1, hy, z1, boards(hex(0x7c6650), f.seed + 3), hex(0x6b5340), 8);
      k.tileRoof({
        O: [x0 - 0.12, hy + 0.5, z0 - 0.14],
        U: [0, 0, 1],
        V: [0.887, -0.461, 0],
        lu: z1 - z0 + 0.28,
        lv: 1.05,
        kind: 'scallop',
        base: f.look.roof.base,
        alt: f.look.roof.alt,
        tw: 0.26,
        th: 0.17,
        seed: f.seed + 8,
        snow: f.c.snow,
      });
      k.at(x1, 0, 0, Math.PI / 2, () => {
        windowAt(k, -(z0 + z1) / 2, 1.2, 0.7, 0.62, { ...f.winB(f.seed + 12), shutter: undefined, box: false });
      });
      for (let i = 0; i < 5; i++)
        k.box(
          x0 + 0.1 + i * 0.01,
          y0 + i * 0.1,
          z1 + 0.05,
          x1 - 0.1,
          y0 + i * 0.1 + 0.09,
          z1 + 0.62,
          hex(0xb89466),
          hex(0xd2b080),
          8,
        );
      k.with('matte', () => {
        k.cyl(x0 + 0.38, hy + 0.2, zc - 0.5, 0.08, 0.08, 1.0, 8, P.iron, true);
        k.cyl(x0 + 0.38, hy + 1.18, zc - 0.5, 0.12, 0.12, 0.06, 8, mul(P.iron, 1.2), true);
      });
      if (winter) snowLump(k, x0 + 0.38, hy + 1.24, zc - 0.5, 0.12, 0.05, 0.12);
      void logPile;
    },
  });
}

export function postOffice(c: Ctx): void {
  const { k, winter, v } = c;
  gableHouse(c, {
    type: 'post_office',
    set: 'warm',
    inset: 0.55,
    wallH: 2.1,
    rise: 1.25,
    frame: false,
    wall: (_look, seed) => ({
      fn: plaster(v === 0 ? hex(0xb0614a) : v === 1 ? hex(0xa7673f) : hex(0x94705f), seed, 0.25),
      kind: 'plaster',
      frame: false,
    }),
    gableWin: { round: true },
    bays: 3,
    chimney: { x: -0.9, brick: true },
    front: (f) => {
      const { look, y0, dX } = f;
      const tr = P.cream;
      const trimC = mul(tr, 0.95);
      // cream string courses and quoin pilasters
      k.box(-f.W / 2 - 0.02, y0 + 0.9, 0, f.W / 2 + 0.02, y0 + 0.96, 0.07, trimC, trimC, 8);
      k.box(-f.W / 2 - 0.02, f.yE - 0.12, 0, f.W / 2 + 0.02, f.yE, 0.09, trimC, trimC, 8);
      for (const sx of [-1, 1])
        k.box(
          sx * (f.W / 2) - 0.12 + (sx > 0 ? 0.1 : 0.1),
          y0,
          0,
          sx * (f.W / 2) + 0.12 * 0 + (sx > 0 ? 0.02 : 0.14),
          f.yE,
          0.06,
          trimC,
          trimC,
          8,
        );
      doorAt(k, dX, y0, 0.95, {
        seed: f.seed,
        col: P.berry,
        trim: tr,
        arch: true,
        steps: 2,
        snow: winter,
        star: false,
        glassTop: false,
        h: 1.75,
      });
      for (const sx of [-1, 1])
        windowAt(k, sx * 1.35, 1.45, 0.62, 0.9, {
          ...f.winB(f.seed + 5 + sx),
          trim: tr,
          arch: true,
          shutter: undefined,
          mull: 'bars',
          box: false,
        });
      // brass letter slot plate and hanging envelope
      k.with('brass', () => k.box(dX - 0.16, y0 + 0.95, 0.07, dX + 0.16, y0 + 1.0, 0.09, P.brass, P.brass, 8));
      signBracket(k, f.W / 2 - 0.2, 2.2, 'letter', f.seed, 0.32);
      hangLantern(k, dX - 0.8, 1.8, 0, 0.24, 0.9);
      void look;
    },
    extras: (f) => {
      cupola(k, 0, f.yE + f.rise - 0.05, f.zc - 0.1, 0.28, 0.36, {
        capH: 0.5,
        seed: f.seed,
        wall: P.cream,
        roof: f.look.roof.base,
        roofAlt: f.look.roof.alt,
        snow: winter,
        bell: false,
        clock: true,
      });
      flowerBed(k, f.dX + 1.45, f.zm + 0.22, 0.6, f.seed + 4, FL[v % 3]);
    },
  });
}

export function bingHouse(c: Ctx): void {
  const { k, winter, v } = c;
  gableHouse(c, {
    type: 'bing_house',
    set: 'rust',
    inset: 0.6,
    wallH: 1.95,
    rise: 1.4,
    frame: false,
    wall: (_look, seed) => ({
      fn: plaster(v === 0 ? hex(0xc79a6c) : v === 1 ? hex(0xb88f72) : hex(0xc9b08b), seed, 0.2),
      kind: 'plaster',
      frame: false,
    }),
    gableWin: { arch: true, round: false },
    bays: 3,
    chimney: { x: 0.8, brick: true },
    front: (f) => {
      const { look, y0, dX } = f;
      // pent porch canopy over the door
      doorAt(k, dX, y0, 0.9, {
        seed: f.seed,
        col: look.door,
        trim: P.linen,
        arch: false,
        steps: 2,
        snow: winter,
        h: 1.66,
        glassTop: true,
      });
      k.tileRoof({
        O: [dX - 0.75, 2.25, 0.5],
        U: [1, 0, 0],
        V: [0, 0.35, -0.5].map((n) => n / Math.hypot(0.35, 0.5)) as unknown as [number, number, number],
        lu: 1.5,
        lv: Math.hypot(0.35, 0.5) + 0.0,
        kind: 'scallop',
        base: look.roof.base,
        alt: look.roof.alt,
        tw: 0.22,
        th: 0.14,
        seed: f.seed,
        snow: c.snow * 0.8,
      });
      for (const sx of [-0.7, 0.7])
        k.box(dX + sx - 0.035, y0 + 0.1, 0.43, dX + sx + 0.035, 2.2, 0.5, P.linen, P.linen, 8);
      windowAt(k, -1.25, 1.3, 0.8, 0.9, { ...f.winB(f.seed + 2), trim: P.linen, shutter: undefined, mull: 'grid' });
      windowAt(k, 1.4, 1.3, 0.8, 0.9, { ...f.winB(f.seed + 3), trim: P.linen, shutter: undefined, mull: 'grid' });
      hangLantern(k, dX - 0.95, 1.85, 0, 0.22, 0.9);
    },
    extras: (f) => {
      flowerBed(k, -1.3, f.zm + 0.22, 1.0, f.seed + 4, FL[v % 3]);
      flowerBed(k, 1.5, f.zm + 0.22, 0.7, f.seed + 5, FL[(v + 1) % 3]);
    },
  });
}

export function peppaHouse(c: Ctx): void {
  const { k, winter, v } = c;
  gableHouse(c, {
    type: 'peppa_house',
    set: 'warm',
    inset: 0.7,
    wallH: 2.15,
    rise: 1.5,
    frame: true,
    bays: 3,
    gableWin: { round: false, arch: true },
    chimney: { x: 0.55, z: 0.0, pots: 2 },
    front: (f) => {
      const { look, y0, dX } = f;
      timberFrame(k, -f.W / 2, f.W / 2, y0, f.yE, { seed: f.seed, posts: 3, col: look.trim, mid: y0 + 1.32 });
      doorAt(k, dX, y0, 0.86, {
        seed: f.seed,
        col: look.door,
        trim: look.trim,
        arch: true,
        steps: 2,
        star: v !== 1,
        snow: winter,
      });
      windowAt(k, 0.95, 1.3, 0.55, 0.7, f.winB(f.seed + 2));
      windowAt(k, -0.95, 2.1, 0.5, 0.65, f.winB(f.seed + 3));
      windowAt(k, 0.95, 2.35 - 0.1, 0.5, 0.6, { ...f.winB(f.seed + 4), box: false });
      hangLantern(k, dX + 0.72, 1.85, 0, 0.24, 0.9);
    },
    extras: (f) => flowerBed(k, -1.0, f.zm + 0.2, 0.7, f.seed + 4, FL[v % 3]),
  });
}

export function nannyNook(c: Ctx): void {
  const { k, winter, v } = c;
  gableHouse(c, {
    type: 'nanny_nook',
    set: 'cool',
    inset: 0.55,
    wallH: 1.65,
    rise: 1.25,
    roofKind: 'shake',
    frame: true,
    bays: 2,
    gableWin: { round: true },
    tweak: (look) => {
      look.roof = { ...look.roof, base: P.shake, alt: P.shakeAlt, moss: P.moss };
    },
    chimney: { x: 0.6, brick: false },
    front: (f) => {
      const { look, y0, dX } = f;
      timberFrame(k, -f.W / 2, f.W / 2, y0, f.yE, { seed: f.seed, posts: 3, col: look.trim });
      doorAt(k, dX, y0, 0.8, {
        seed: f.seed,
        col: look.door,
        trim: look.trim,
        arch: true,
        steps: 1,
        star: true,
        snow: winter,
        h: 1.5,
      });
      windowAt(k, 0.85, 1.15, 0.5, 0.62, { ...f.winB(f.seed + 2), arch: true, mull: 'bars' });
      hangLantern(k, dX - 0.7, 1.6, 0, 0.2, 0.8);
      // rose arbour over the door
      for (const sx of [-0.62, 0.62]) {
        k.box(dX + sx - 0.03, 0, 0.18, dX + sx + 0.03, 1.8, 0.24, look.trim, look.trim, 8);
        if (!winter) ivy(k, dX + sx, 1.8, 0.3, f.seed + sx * 10, 0.22, 0.05);
      }
      k.box(dX - 0.68, 1.78, 0.14, dX + 0.68, 1.85, 0.28, look.trim, look.trim, 8);
    },
    extras: (f) => flowerBed(k, 0.9, f.zm + 0.2, 0.7, f.seed + 4, FL[(v + 1) % 3]),
  });
}

export function villagerB(c: Ctx): void {
  const { k, winter, v } = c;
  gableHouse(c, {
    type: 'villager_house_b',
    set: v === 0 ? 'cool' : v === 1 ? 'warm' : 'rust',
    inset: 0.5,
    wallH: 1.85,
    rise: 1.5,
    frame: false,
    wall: (look, seed) => ({ fn: plaster(mul(look.plaster, 0.92), seed, 0.25), kind: 'stone', frame: false }),
    bays: 3,
    gableWin: { round: false, arch: true },
    chimney: { x: v === 1 ? 0.7 : -0.7, brick: false, pots: 1 },
    front: (f) => {
      const { look, y0, dX } = f;
      // dressed stone surround and coursed stone on the lower wall
      k.at(0, 0, 0, 0, () => {
        const sx = [-f.W / 2 + 0.38, f.W / 2 - 0.38];
        for (const x of sx) void x;
      });
      doorAt(k, dX, y0, 0.86, {
        seed: f.seed,
        col: look.door,
        trim: look.trim,
        arch: false,
        steps: 2,
        snow: winter,
        star: false,
        glassTop: true,
      });
      windowAt(k, 0.9, 1.3, 0.62, 0.76, f.winB(f.seed + 2));
      hangLantern(k, dX - 0.7, 1.8, 0, 0.24, 0.9);
    },
    extras: (f) => {
      flowerBed(k, dX0(f) + 1.1, f.zm + 0.22, 0.7, f.seed + 4, FL[v % 3]);
      if (!winter) k.at(f.W / 2 - 0.1, 0, f.zm, 0, () => ivy(k, 0, 2.2, 0.4, f.seed + 6, 0.04));
    },
  });
}
const dX0 = (f: Frame) => f.dX;
void bayWindow;
void awning;
void hex;
