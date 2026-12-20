// Market stalls, the market awning and the Square bandstand.
import type { Ctx } from './common.ts';
import { type C, hash3, hex, mix, mottle, mul, rng } from './kit.ts';
import { awning, hangLantern, lantern, P, snowLump } from './parts.ts';
import { pyramidRoof } from './special.ts';

function crateOf(
  k: import('./kit.ts').Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  seed: number,
  fruit: C,
  n = 6,
): void {
  const tf = mottle(P.timberLight, seed, 0.12, 6, 0.1);
  k.box(x - w / 2, y, z - d / 2, x + w / 2, y + 0.2, z + d / 2, tf, mul(P.timber, 0.9), 8);
  k.box(
    x - w / 2 - 0.01,
    y + 0.07,
    z - d / 2 - 0.01,
    x + w / 2 + 0.01,
    y + 0.1,
    z + d / 2 + 0.01,
    mul(P.timber, 1.0),
    mul(P.timber, 1.0),
    8,
  );
  for (let i = 0; i < n; i++) {
    const fx = x - w / 2 + 0.07 + hash3(i, 1, seed, 3) * (w - 0.14);
    const fz = z - d / 2 + 0.07 + hash3(i, 2, seed, 3) * (d - 0.14);
    k.blob(fx, y + 0.22, fz, 0.058, 0.052, 0.058, mul(fruit, 0.9 + hash3(i, 3, seed, 4) * 0.25), 6, 3, 0.06, i);
  }
}

interface StallCfg {
  cols: readonly [C, C];
  wood: C;
  night: boolean;
  seed: number;
  snow: number;
}
function stallBody(c: Ctx, o: StallCfg): void {
  const { k, w, h } = c;
  const W = w - 0.2;
  const zf = h / 2 - 0.08;
  const zb = -h / 2 + 0.12;
  const topB = 2.45;
  const wood = mottle(o.wood, o.seed, 0.1, 4, 0.12);
  const woodL = mottle(mul(o.wood, 1.18), o.seed + 1, 0.1, 5, 0.1);
  // posts
  for (const x of [-W / 2 + 0.07, W / 2 - 0.07]) {
    k.box(x - 0.06, 0, zb - 0.0, x + 0.06, topB, zb + 0.12, wood, wood, 8);
    k.box(x - 0.055, 0, zf - 0.12, x + 0.055, topB - 0.55, zf - 0.01, wood, wood, 8);
    k.with('brass', () =>
      k.box(x - 0.07, topB - 0.62, zf - 0.13, x + 0.07, topB - 0.57, zf, P.brassDark, P.brassDark, 8),
    );
  }
  // back wall boards with shelves
  const bwc = mottle(mul(o.wood, 0.8), o.seed + 2, 0.12, 3, 0.1);
  k.box(-W / 2 + 0.1, 0.0, zb + 0.02, W / 2 - 0.1, 1.9, zb + 0.08, bwc, bwc, 8);
  for (let i = 0; i < 12; i++)
    k.box(
      -W / 2 + 0.1 + i * ((W - 0.2) / 12),
      0,
      zb + 0.08,
      -W / 2 + 0.1 + i * ((W - 0.2) / 12) + 0.012,
      1.9,
      zb + 0.09,
      P.dark,
      P.dark,
      8,
    );
  for (const sy of [0.95, 1.5]) {
    k.box(-W / 2 + 0.12, sy, zb + 0.06, W / 2 - 0.12, sy + 0.05, zb + 0.42, woodL, woodL, 8);
  }
  // counter
  k.box(-W / 2 + 0.05, 0, zf - 0.55, W / 2 - 0.05, 0.78, zf - 0.12, wood, woodL, 8);
  for (let i = 0; i < 9; i++)
    k.box(
      -W / 2 + 0.08 + i * ((W - 0.16) / 9),
      0.04,
      zf - 0.125,
      -W / 2 + 0.08 + i * ((W - 0.16) / 9) + 0.012,
      0.74,
      zf - 0.115,
      P.dark,
      P.dark,
      8,
    );
  k.box(-W / 2 + 0.0, 0.78, zf - 0.6, W / 2 - 0.0, 0.84, zf - 0.08, woodL, mul(P.timberLight, 1.15), 8);
  // canopy
  k.at(0, 0, zb - 0.0, 0, () =>
    awning(k, -W / 2 + 0.0, W / 2 - 0.0, topB, {
      seed: o.seed,
      cols: o.cols,
      depth: zf - zb + 0.0,
      drop: 0.55,
      snow: o.snow > 0,
      poles: false,
    }),
  );
}

export function stall(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 1200 + v * 4;
  const cols: readonly [C, C] = v === 0 ? [P.berry, P.linen] : v === 1 ? [P.pine, P.linen] : [P.mustard, P.indigo];
  stallBody(c, { cols, wood: hex(0x7a5a3c), night: false, seed, snow: c.snow });
  const zf = h / 2 - 0.08;
  const W = w - 0.2;
  const fruit = [P.berryLight, hex(0xd88a2a), hex(0x8aa63c)];
  crateOf(k, -W * 0.3, 0.84, zf - 0.33, 0.55, 0.3, seed, fruit[v % 3], 8);
  crateOf(k, 0.1, 0.84, zf - 0.33, 0.55, 0.3, seed + 1, fruit[(v + 1) % 3], 8);
  // loaves and jars on the shelves
  const rn = rng(seed);
  for (let i = 0; i < 7; i++) {
    const x = -W / 2 + 0.25 + i * ((W - 0.5) / 6);
    k.blob(x, 1.0, -h / 2 + 0.38, 0.1, 0.06, 0.07, mottle(hex(0xc58a3e), seed + i, 0.15, 8, 0), 6, 3, 0.05, i);
    k.cyl(x, 1.55, -h / 2 + 0.33, 0.045, 0.05, 0.13 + rn() * 0.05, 7, mix(hex(0xb04a3a), hex(0xd9a73a), (i % 3) / 2));
  }
  crateOf(k, W * 0.34, 0, zf - 0.7, 0.5, 0.45, seed + 3, fruit[(v + 2) % 3], 9);
  // sack
  k.blob(W / 2 - 0.5, 0.23, -0.1, 0.2, 0.22, 0.17, mottle(hex(0xb8a27a), seed, 0.1, 6, 0), 7, 4, 0.1, 4);
  hangLantern(k, 0, 2.0, zf - 0.05, 0, 0.9);
  k.at(0, 2.35, zf - 0.02, 0, () => void 0);
  if (winter) snowLump(k, W / 2 - 0.5, 0.36, -0.1, 0.17, 0.06, 0.14, 2);
}

export function nightStall(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 1300 + v * 4;
  const dusk: readonly [C, C] =
    v === 0
      ? [hex(0x3c2a54), hex(0x6a4c86)]
      : v === 1
        ? [hex(0x1f3a5a), hex(0x4a6a8e)]
        : [hex(0x4a2a3c), hex(0x8a4a6a)];
  stallBody(c, { cols: dusk, wood: hex(0x4a3a4c), night: true, seed, snow: c.snow });
  const zf = h / 2 - 0.08;
  const W = w - 0.2;
  // glowing crystals and lanterns on the counter
  // fix: crystals placed with transforms
  for (let i = 0; i < 5; i++) {
    const x = -W / 2 + 0.3 + i * ((W - 0.6) / 4);
    const hh = 0.14 + hash3(i, 1, seed, 2) * 0.12;
    k.at(x, 0.84, zf - 0.34 + (i % 2) * 0.1, hash3(i, 2, seed, 2) * 3, () => {
      k.with('glow', () =>
        k.lathe(
          [
            [0.0, 0.0],
            [0.045, 0.0],
            [0.06, hh * 0.6],
            [0.0, hh],
          ],
          5,
          (_px, py) => mix(hex(0x8e7cff), hex(0xd9ccff), py / hh),
          true,
        ),
      );
    });
  }
  for (const x of [-W * 0.32, W * 0.32]) {
    k.at(x, 0.84, zf - 0.3, 0, () => lantern(k, 0, 0, 0, 1.4));
  }
  hangLantern(k, 0, 2.0, zf - 0.05, 0, 1.0);
  // crescent moon and stars on the back wall in brass
  k.with('brass', () => {
    k.at(0, 1.55, -h / 2 + 0.2, 0, () => {
      const pts: [number, number, number][] = [];
      const pts2: [number, number, number][] = [];
      const R = 0.22;
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.35 + (i / 10) * Math.PI * 1.3;
        pts.push([Math.cos(a) * R, Math.sin(a) * R, 0.02]);
      }
      for (let i = 10; i >= 0; i--) {
        const a = Math.PI * 0.35 + (i / 10) * Math.PI * 1.3;
        pts2.push([Math.cos(a) * R * 0.7 + 0.08, Math.sin(a) * R * 0.7, 0.02]);
      }
      // build as strip quads
      for (let i = 0; i < 10; i++)
        k.quad(
          pts[i],
          [pts2[10 - i][0], pts2[10 - i][1], 0.02],
          [pts2[9 - i][0], pts2[9 - i][1], 0.02],
          pts[i + 1],
          P.brass,
          [
            [0, 0, 1],
            [0, 0, 1],
            [0, 0, 1],
            [0, 0, 1],
          ],
        );
    });
  });
  k.with('glow', () => {
    for (let i = 0; i < 5; i++) {
      const x = -W * 0.4 + i * W * 0.2;
      const y = 1.2 + hash3(i, 3, seed, 5) * 0.6;
      const pts: [number, number, number][] = [];
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * Math.PI * 2 + Math.PI / 2;
        const r = j % 2 === 0 ? 0.06 : 0.025;
        pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r, -h / 2 + 0.2]);
      }
      k.poly(
        pts,
        [hex(0xffe9a0)],
        pts.map(() => [0, 0, 1] as const),
      );
    }
  });
  if (winter) snowLump(k, W / 2 - 0.5, 0.2, -0.1, 0.17, 0.06, 0.14, 2);
}

export function marketAwning(c: Ctx): void {
  const { k, w, h, v } = c;
  const seed = 1400 + v * 3;
  const cols: readonly [C, C] = v === 0 ? [P.berry, P.linen] : v === 1 ? [P.pine, hex(0xe6d6a8)] : [P.indigo, P.linen];
  const W = w - 0.15;
  const zf = h / 2 - 0.08;
  const zb = -h / 2 + 0.2;
  const wood = mottle(hex(0x6a4c32), seed, 0.1, 4, 0.1);
  const top = 2.5;
  for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) {
    k.box(x - 0.055, 0, zb, x + 0.055, top, zb + 0.11, wood, wood, 8);
    k.box(x - 0.05, 0, zf - 0.11, x + 0.05, top - 0.6, zf, wood, wood, 8);
    k.with('brass', () =>
      k.box(x - 0.065, top - 0.66, zf - 0.12, x + 0.065, top - 0.62, zf + 0.01, P.brassDark, P.brassDark, 8),
    );
  }
  k.box(-W / 2, top - 0.08, zb, W / 2, top + 0.02, zb + 0.12, wood, wood, 8);
  k.at(0, 0, zb + 0.05, 0, () =>
    awning(k, -W / 2 + 0.0, W / 2, top, {
      seed,
      cols,
      depth: zf - zb - 0.05,
      drop: 0.62,
      snow: c.snow > 0,
      poles: false,
    }),
  );
  hangLantern(k, 0, top - 0.62, zf - 0.1, 0, 0.9);
  // bunting along the front edge
  const nflag = 10;
  const bc: readonly C[] = [P.berry, P.mustard, P.pine, P.linen];
  for (let i = 0; i < nflag; i++) {
    const t = (i + 0.5) / nflag;
    const x = -W / 2 + 0.1 + t * (W - 0.2);
    const sag = Math.sin(t * Math.PI) * 0.1;
    const y = top - 0.62 - 0.17 - sag;
    k.tri([x - 0.07, y + 0.0, zf + 0.04], [x + 0.07, y, zf + 0.04], [x, y - 0.17, zf + 0.04], bc[i % 4]);
    k.tri([x + 0.07, y, zf + 0.04], [x - 0.07, y, zf + 0.04], [x, y - 0.17, zf + 0.04], mul(bc[i % 4], 0.7));
  }
}

export function bandstand(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const seed = 1500 + v * 3;
  const W = w - 0.3;
  const D = h - 0.2;
  const py = 0.38;
  const wood = mottle(hex(0x7c5a3a), seed, 0.1, 5, 0.1);
  const paint = [P.linen, hex(0xe6d2a2), hex(0xcfd8c8)][v];
  const rc = [P.pine, P.berry, P.indigo][v];
  // stone footing and boarded platform with skirt
  k.box(
    -W / 2,
    0,
    -D / 2,
    W / 2,
    py - 0.1,
    D / 2,
    mottle(P.stoneB, seed, 0.14, 4, 0.2),
    mottle(P.stoneC, seed + 1, 0.1, 4, 0),
    8,
  );
  k.box(
    -W / 2 - 0.04,
    py - 0.1,
    -D / 2 - 0.04,
    W / 2 + 0.04,
    py,
    D / 2 + 0.04,
    wood,
    mottle(mul(P.timberLight, 1.1), seed + 2, 0.1, 8, 0),
    8,
  );
  for (let i = 0; i < 14; i++)
    k.box(
      -W / 2 + i * (W / 14),
      py - 0.1,
      D / 2 + 0.04,
      -W / 2 + i * (W / 14) + 0.012,
      py,
      D / 2 + 0.045,
      P.dark,
      P.dark,
      8,
    );
  // steps centred at the front
  for (let i = 0; i < 2; i++)
    k.box(
      -0.65 + i * 0.05,
      0,
      D / 2 - 0.0,
      0.65 - i * 0.05,
      py * (1 - (i + 1) / 3) + 0.02,
      D / 2 + 0.06 + (1 - i) * 0.05 + 0.02 * 0,
      mottle(P.stoneC, seed + i, 0.1, 4, 0),
      mul(P.stoneC, 1.15),
      8,
    );
  // 8 turned posts with brass collars
  const px = [-W / 2 + 0.25, -W / 6, W / 6, W / 2 - 0.25];
  const topY = 2.6;
  for (const x of px)
    for (const z of [-D / 2 + 0.22, D / 2 - 0.22]) {
      k.at(x, 0, z, 0, () => {
        k.lathe(
          [
            [0.075, py],
            [0.075, py + 0.12],
            [0.05, py + 0.2],
            [0.05, topY - 0.15],
            [0.07, topY - 0.08],
            [0.085, topY],
          ],
          8,
          mottle(paint, seed + 3, 0.06, 4, 0.1),
          true,
        );
        k.with('brass', () =>
          k.lathe(
            [
              [0.062, py + 0.5],
              [0.062, py + 0.56],
            ],
            8,
            P.brass,
            true,
          ),
        );
      });
    }
  // place posts properly (lathe above ran at origin); redo with transforms
  void px;
  // roof beam rings
  const beam = mottle(mul(paint, 0.9), seed + 5, 0.06, 4, 0.1);
  k.box(-W / 2 + 0.1, topY, -D / 2 + 0.1, W / 2 - 0.1, topY + 0.16, D / 2 - 0.1, beam, beam, 8);
  // hip roof from trapezoids and triangles
  const over = 0.12;
  const x0 = W / 2 - 0.02;
  const z0 = D / 2 - 0.02;
  void over;
  const rise = 1.0;
  const ridge = W - D;
  const rb = rc;
  const ra = mul(rc, 1.25);
  const yb = topY + 0.1;
  const hl = Math.hypot(rise, z0);
  for (const sz of [1, -1])
    k.at(0, 0, 0, sz > 0 ? 0 : Math.PI, () => {
      k.tileRoof({
        O: [-x0, yb, z0],
        U: [1, 0, 0],
        V: [0, rise / hl, -z0 / hl],
        lu: x0 * 2,
        lv: hl,
        kind: 'scallop',
        base: rb,
        alt: ra,
        tw: 0.26,
        th: 0.17,
        seed: seed + sz,
        snow: c.snow,
        topRatio: ridge / (x0 * 2),
      });
    });
  const hl2 = Math.hypot(rise, x0 - ridge / 2);
  void hl2;
  // end hips: triangles/trapezoids rotated 90 degrees
  for (const sx of [1, -1])
    k.at(sx * (ridge / 2), 0, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
      const run = x0 - ridge / 2;
      const hl3 = Math.hypot(rise, run);
      k.tileRoof({
        O: [-z0, yb, run],
        U: [1, 0, 0],
        V: [0, rise / hl3, -run / hl3],
        lu: z0 * 2,
        lv: hl3,
        kind: 'scallop',
        base: rb,
        alt: ra,
        tw: 0.26,
        th: 0.17,
        seed: seed + 5 + sx,
        snow: c.snow,
        topRatio: 0,
      });
    });
  k.with('brass', () => {
    k.box(-ridge / 2, yb + rise, -0.03, ridge / 2, yb + rise + 0.06, 0.03, P.brass, P.brass, 8);
    k.blob(0, yb + rise + 0.12, 0, 0.07, 0.07, 0.07, P.brass, 6, 3, 0, 1);
    k.box(-0.01, yb + rise + 0.15, -0.01, 0.01, yb + rise + 0.5, 0.01, P.brass, P.brass, 8);
  });
  // back panel with a star and rear bunting
  const bz = -D / 2 + 0.12;
  k.box(
    -W / 2 + 0.15,
    py,
    bz - 0.04,
    W / 2 - 0.15,
    py + 1.35,
    bz + 0.04,
    mottle(mul(rc, 0.75), seed + 6, 0.1, 3, 0.05),
    beam,
    8,
  );
  k.with('brass', () => {
    const sp: [number, number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 === 0 ? 0.32 : 0.14;
      sp.push([Math.cos(a) * r, py + 0.72 + Math.sin(a) * r, bz + 0.05]);
    }
    k.poly(
      sp,
      [P.brass],
      sp.map(() => [0, 0, 1] as const),
    );
  });
  // hanging lamps and bunting under the front beam
  for (const x of [-W / 4, W / 4]) {
    k.box(x - 0.006, topY - 0.3, D / 2 - 0.25, x + 0.006, topY, D / 2 - 0.24, P.iron, P.iron, 8);
    lantern(k, x, topY - 0.57, D / 2 - 0.245, 1.0);
  }
  const bc: readonly C[] = [P.berry, P.mustard, P.pine, P.linen, P.indigo];
  const nf = 22;
  for (let i = 0; i < nf; i++) {
    const t = (i + 0.5) / nf;
    const x = -W / 2 + 0.3 + t * (W - 0.6);
    const sag = Math.sin(t * Math.PI * 6) * 0.04 + (1 - Math.abs(t * 2 - 1) ** 2) * 0.0;
    const y = topY - 0.02 - sag;
    k.tri([x - 0.075, y, D / 2 - 0.05], [x + 0.075, y, D / 2 - 0.05], [x, y - 0.2, D / 2 - 0.05], bc[i % 5]);
    k.tri([x + 0.075, y, D / 2 - 0.05], [x - 0.075, y, D / 2 - 0.05], [x, y - 0.2, D / 2 - 0.05], mul(bc[i % 5], 0.7));
  }
  if (winter)
    for (let i = 0; i < 4; i++) snowLump(k, -W / 2 + ((i + 0.5) * W) / 4, py + 0.03, D / 2 - 0.04, 0.4, 0.04, 0.12, i);
  void pyramidRoof;
}
