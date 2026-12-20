// Dollhouse, outback house, greenhouse and the treehouse.
import { type Ctx, doorX, lookFor } from './common.ts';
import { FL, gableHouse } from './gable.ts';
import { hex, mix, mottle, mul, rng } from './kit.ts';
import {
  awning,
  chimney,
  doorAt,
  flowerBed,
  hangLantern,
  ivy,
  leafCluster,
  P,
  plaster,
  snowLump,
  timberFrame,
  windowAt,
  wing,
  boards,
  stoneCourses,
} from './parts.ts';

export function dollhouse(c: Ctx): void {
  const { k, winter, v } = c;
  const rose = [hex(0xd2a091), hex(0xc7b27a), hex(0xa9b9a0)][v];
  const roofC = [hex(0x3f6a6c), hex(0x6a4a6a), hex(0x8a4a46)][v];
  gableHouse(c, {
    type: 'dollhouse',
    set: 'cool',
    inset: 0.9,
    frontInset: 0.15,
    wallH: 2.2,
    rise: 1.5,
    frame: false,
    bays: 3,
    gableWin: { round: true, mull: 'cross' },
    chimney: { x: 0.6, brick: true, pots: 2 },
    tweak: (look) => {
      look.plaster = rose;
      look.roof = { ...look.roof, base: roofC, alt: mix(roofC, hex(0xcfc09a), 0.25) };
      look.door = [P.mustard, P.pine, P.berry][v];
      look.trim = hex(0xeadfc6);
      look.shutter = [hex(0x4d7c78), hex(0x8a3a44), hex(0x4d6a8a)][v];
    },
    front: (f) => {
      const { look, y0, dX } = f;
      const x0 = -f.W / 2;
      k.box(x0, y0 + 1.1, 0, f.W / 2, y0 + 1.17, 0.07, look.trim, look.trim, 8);
      k.box(x0, f.yE - 0.1, 0, f.W / 2, f.yE, 0.09, look.trim, look.trim, 8);
      doorAt(k, dX, y0, 0.9, {
        seed: f.seed,
        col: look.door,
        trim: look.trim,
        arch: true,
        steps: 2,
        star: true,
        snow: winter,
        h: 1.75,
      });
      windowAt(k, 1.15, 1.4, 0.55, 0.85, { ...f.winB(f.seed + 2), arch: true, mull: 'bars' });
      for (const x of [-0.9, 0.9])
        windowAt(k, x, y0 + 1.75, 0.5, 0.55, { ...f.winB(f.seed + 4 + x), box: x > 0, shutter: look.shutter });
      // balcony slab and brass rail
      k.box(dX - 0.6, 2.18, 0, dX + 0.6, 2.25, 0.34, look.trim, mul(look.trim, 1.1), 8);
      k.with('brass', () => {
        for (let i = 0; i <= 6; i++)
          k.box(
            dX - 0.58 + (i * 1.16) / 6 - 0.012,
            2.25,
            0.3,
            dX - 0.58 + (i * 1.16) / 6 + 0.012,
            2.55,
            0.32,
            P.brass,
            P.brass,
            8,
          );
        k.box(dX - 0.6, 2.53, 0.29, dX + 0.6, 2.57, 0.33, P.brassDark, P.brassDark, 8);
        k.box(dX - 0.6, 2.25, 0.0, dX - 0.57, 2.57, 0.33, P.brassDark, P.brassDark, 8);
        k.box(dX + 0.57, 2.25, 0.0, dX + 0.6, 2.57, 0.33, P.brassDark, P.brassDark, 8);
      });
      hangLantern(k, dX - 0.8, 1.85, 0, 0.2, 0.9);
    },
    extras: (f) => {
      // round turret in the front-left corner with a scalloped cone
      const tx = -f.W / 2 + 0.2;
      const tz = f.zm - 0.08;
      const r = 0.52;
      const ty = f.y0;
      k.at(tx, 0, tz, 0, () => {
        k.lathe(
          [
            [r + 0.04, 0],
            [r + 0.04, ty],
            [r, ty],
          ],
          12,
          hex(0x6d675d),
          false,
        );
        k.tf(0, ty, 0);
        const wf = plaster(f.look.plaster, f.seed + 9);
        k.lathe(
          [
            [r, 0],
            [r, 2.4],
            [r + 0.07, 2.4],
            [r + 0.07, 2.5],
          ],
          12,
          wf,
          true,
        );
        for (let i = 0; i < 3; i++) {
          const a = Math.PI / 2 - 0.7 + i * 0.7;
          k.at(Math.cos(a) * r, 0, Math.sin(a) * r, Math.PI / 2 - a, () => {
            windowAt(k, 0, 0.9 + (i === 1 ? 0.45 : 0), 0.3, 0.5, {
              seed: f.seed + 20 + i,
              trim: f.look.trim,
              arch: true,
              mull: 'cross',
              snow: winter,
              sill: false,
            });
          });
        }
        const rf = mottle(f.look.roof.base, f.seed + 4, 0.16, 7, 0);
        k.lathe(
          [
            [r + 0.16, 2.5],
            [r + 0.1, 2.62],
            [r * 0.6, 3.3],
            [r * 0.2, 3.95],
            [0, 4.1],
          ],
          12,
          rf,
          true,
        );
        k.with('brass', () => {
          k.box(-0.012, 4.05, -0.012, 0.012, 4.35, 0.012, P.brass, P.brass, 8);
          k.blob(0, 4.38, 0, 0.06, 0.06, 0.06, P.brass, 6, 3, 0, 3);
        });
        if (winter) snowLump(k, 0, 3.4, 0, r * 0.5, 0.12, r * 0.5, 4);
        k.pop();
      });
      flowerBed(k, 1.1, f.zm + 0.2, 1.0, f.seed + 3, FL[v % 3]);
    },
  });
  void awning;
  void chimney;
}

export function heelerHouse(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const look = lookFor(v, c.snow, 'cool');
  const wallC = [hex(0xcdd3bf), hex(0xd9cfae), hex(0xc4d0d2)][v];
  const roofB = [hex(0x8c4a3c), hex(0x5f7063), hex(0x7e5448)][v];
  const roofA = mul(roofB, 0.78);
  const dX = doorX('heeler_house', w);
  const seed = 400 + v * 5;
  const L = w - 0.5;
  const dkY = 0.62;
  const zv = h / 2 - 0.6; // veranda front edge
  const zw = zv - 0.72; // house wall
  const zb = -h / 2 + 0.3;
  const S = zw - zb;
  const zc = (zw + zb) / 2;
  const wallH = 2.2;
  const rise = 1.0;
  // stumps and lattice skirt
  const lat = hex(0x6a5a46);
  for (let i = 0; i <= 5; i++) {
    const x = -L / 2 + 0.1 + (i * (L - 0.2)) / 5;
    k.cyl(x, 0, zv - 0.12, 0.07, 0.065, dkY, 6, mottle(P.timberGrey, seed + i, 0.1, 5, 0.2));
  }
  k.box(-L / 2, 0.08, zv - 0.14, L / 2, dkY - 0.04, zv - 0.1, mul(lat, 0.7), lat, 8);
  for (let i = 0; i < 18; i++)
    k.box(
      -L / 2 + 0.05 + i * ((L - 0.1) / 17) - 0.012,
      0.1,
      zv - 0.1,
      -L / 2 + 0.05 + i * ((L - 0.1) / 17) + 0.012,
      dkY - 0.06,
      zv - 0.085,
      hex(0xb7a58a),
      hex(0xb7a58a),
      8,
    );
  k.box(-L / 2, 0.08, zb, -L / 2 + 0.02, dkY - 0.04, zv - 0.1, mul(lat, 0.7), lat, 8);
  k.box(L / 2 - 0.02, 0.08, zb, L / 2, dkY - 0.04, zv - 0.1, mul(lat, 0.7), lat, 8);
  // deck
  k.box(
    -L / 2,
    dkY - 0.06,
    zb,
    L / 2,
    dkY,
    zv,
    mottle(P.timberLight, seed, 0.1, 3, 0),
    mottle(mul(P.timberLight, 1.1), seed + 2, 0.1, 5, 0),
    8,
  );
  // weatherboard walls
  const info = wing(
    k,
    {
      x: 0,
      z: zc,
      y0: dkY,
      len: L - 0.5,
      span: S,
      wallH,
      rise,
      wall: { fn: boards(wallC, seed), kind: 'board', frame: false },
      roof: { kind: 'slate', base: roofB, alt: roofA, tw: 0.15, th: 0.78, snow: c.snow },
      seed,
      trim: P.linen,
      over: 0.3,
      rake: 0.2,
      bays: 4,
      gableWindow: { seed, trim: P.linen, arch: true, mull: 'bars', snow: winter },
    },
    (inf) => {
      k.at(0, 0, S / 2, 0, () => {
        for (const bx of [0, 1, 3])
          windowAt(k, inf.bayX(bx) + (bx === 1 ? -0.1 : 0), dkY + 0.85, 0.72, 0.9, {
            seed: seed + bx,
            trim: P.linen,
            shutter: look.shutter,
            mull: 'grid',
            snow: winter,
            curtain: look.curtain,
          });
        doorAt(k, dX, dkY, 0.92, {
          seed,
          col: look.door,
          trim: P.linen,
          arch: false,
          steps: 0,
          glassTop: true,
          snow: winter,
          h: 1.62,
        });
      });
      for (const sx of [-1, 1])
        k.at(sx * ((L - 0.5) / 2), 0, 0, (sx * Math.PI) / 2, () =>
          windowAt(k, 0, dkY + 1.0, 0.7, 0.9, {
            seed: seed + 9,
            trim: P.linen,
            shutter: look.shutter,
            mull: 'grid',
            snow: winter,
          }),
        );
      k.at(0, 0, -S / 2, Math.PI, () => {
        for (let i = 0; i < 4; i++)
          windowAt(k, inf.bayX(i), dkY + 1.0, 0.7, 0.9, {
            seed: seed + 11 + i,
            trim: P.linen,
            mull: 'grid',
            snow: winter,
          });
      });
    },
  );
  void info;
  // veranda: shed roof, posts, rails
  const vy = dkY + wallH - 0.05;
  const vdz = zv + 0.12 - (zw - 0.02);
  const vdy = 0.35;
  const vl = Math.hypot(vdy, vdz);
  k.tileRoof({
    O: [-L / 2 - 0.1, vy - vdy, zv + 0.12],
    U: [1, 0, 0],
    V: [0, vdy / vl, -vdz / vl],
    lu: L + 0.2,
    lv: vl,
    kind: 'slate',
    base: roofB,
    alt: roofA,
    tw: 0.15,
    th: 0.78,
    seed: seed + 5,
    snow: c.snow,
  });
  const np = 7;
  for (let i = 0; i < np; i++) {
    const x = -L / 2 + 0.1 + (i * (L - 0.2)) / (np - 1);
    k.box(x - 0.045, dkY, zv - 0.12, x + 0.045, vy - vdy - 0.03, zv - 0.03, P.linen, mul(P.linen, 1.1), 8);
    k.box(
      x - 0.07,
      vy - vdy - 0.07,
      zv - 0.14,
      x + 0.07,
      vy - vdy,
      zv - 0.01,
      mul(P.linen, 0.85),
      mul(P.linen, 0.9),
      8,
    );
    if (i > 0) {
      // fretwork brackets
      const xa = x - (L - 0.2) / (np - 1) / 2;
      k.box(
        xa - 0.012,
        vy - vdy - 0.25,
        zv - 0.07,
        xa + 0.012,
        vy - vdy - 0.05,
        zv - 0.05,
        mul(P.linen, 0.9),
        mul(P.linen, 0.9),
        8,
      );
    }
  }
  // balustrade rails, broken for the stairs
  const gap0 = dX - 0.55;
  const gap1 = dX + 0.55;
  for (const [a, b] of [
    [-L / 2 + 0.1, gap0],
    [gap1, L / 2 - 0.1],
  ] as const) {
    k.box(a, dkY + 0.85, zv - 0.09, b, dkY + 0.9, zv - 0.04, P.linen, P.linen, 8);
    k.box(a, dkY + 0.12, zv - 0.09, b, dkY + 0.16, zv - 0.04, P.linen, P.linen, 8);
    const n = Math.round((b - a) / 0.14);
    for (let i = 0; i <= n; i++)
      k.box(
        a + (i * (b - a)) / n - 0.012,
        dkY + 0.16,
        zv - 0.075,
        a + (i * (b - a)) / n + 0.012,
        dkY + 0.85,
        zv - 0.055,
        P.linen,
        P.linen,
        8,
      );
  }
  // stairs down at the door
  for (let i = 0; i < 3; i++)
    k.box(
      dX - 0.5,
      0,
      zv - 0.1,
      dX + 0.5,
      dkY - (i + 1) * 0.2 + 0.2 - 0.0,
      zv + 0.12 + i * 0.16 + 0.0,
      mottle(P.timberLight, seed + i, 0.1, 4, 0),
      mul(P.timberLight, 1.15),
      8,
    );
  chimney(k, 1.9, zc - 0.3, dkY + wallH + rise - 0.8, dkY + wallH + rise + 0.5, {
    seed,
    snow: winter,
    lean: 0.02,
    pots: 1,
    brick: true,
    w: 0.5,
  });
  flowerBed(k, -L / 2 + 0.6, zv + 0.35, 1.0, seed + 3, FL[v % 3]);
  void stoneCourses;
}

export function greenhouse(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const dX = doorX('greenhouse', w);
  const seed = 500 + v * 3;
  const W = w - 0.5;
  const zf = h / 2 - 0.5;
  const zb = -h / 2 + 0.2;
  const D = zf - zb;
  const zc = (zf + zb) / 2;
  const frameC = [hex(0x365443), hex(0xe4dcc4), hex(0x3a4a62)][v];
  const brickC = [P.brick, P.stoneA, hex(0x9a7a5a)][v];
  const baseH = 0.62;
  const wallH = 1.5;
  const rise = 0.85;
  const yE = baseH + wallH;
  const yR = yE + rise;
  const paneTop = hex(0xf2dd9a);
  const paneBot = hex(0x6b8a4a);
  const rn = rng(seed);
  // brick/stone dwarf walls
  k.box(-W / 2, 0, zb, W / 2, baseH, zf, hex(0x4a443d), mottle(mul(brickC, 1.0), seed, 0.08, 3, 0.1), 8);
  const so = {
    seed,
    palette: [brickC, mul(brickC, 0.88), mul(brickC, 1.1)],
    depth: 0.04,
    rowH: 0.16,
    mortar: hex(0x5a4a40),
  };
  k.at(0, 0, zf, 0, () => stoneCourses(k, -W / 2, W / 2, 0, baseH, so));
  k.at(0, 0, zb, Math.PI, () => stoneCourses(k, -W / 2, W / 2, 0, baseH, so));
  for (const sx of [-1, 1])
    k.at((sx * W) / 2, 0, zc, (sx * Math.PI) / 2, () => stoneCourses(k, -D / 2, D / 2, 0, baseH, so));
  k.box(
    -W / 2 - 0.05,
    baseH - 0.02,
    zb - 0.05,
    W / 2 + 0.05,
    baseH + 0.05,
    zf + 0.05,
    mul(brickC, 1.2),
    mul(P.stoneC, 1.0),
    8,
  );
  const bar = mottle(frameC, seed + 1, 0.06, 4, 0);
  const pane = (
    a: [number, number, number],
    b: [number, number, number],
    cc: [number, number, number],
    d: [number, number, number],
    lit: number,
  ) => {
    const t = mul(paneTop, lit);
    const bt = mix(paneBot, hex(0xcfd98a), 0.15);
    k.with('glow', () => k.quad(a, b, cc, d, [mul(bt, lit), mul(bt, lit), t, t]));
  };
  const nCols = Math.round(W / 0.5);
  const nRows = 3;
  // glazed front/back
  const wallFace = (zPos: number, rot: number, len: number, hasDoor: boolean) => {
    k.at(0, 0, zPos, rot, () => {
      const cw = len / nCols;
      for (let i = 0; i < nCols; i++) {
        const x0 = -len / 2 + i * cw;
        if (hasDoor && Math.abs(x0 + cw / 2 - dX) < 0.6) continue;
        for (let r = 0; r < nRows; r++) {
          const y0 = baseH + 0.05 + (r * (wallH - 0.05)) / nRows;
          const y1 = y0 + (wallH - 0.05) / nRows;
          const lit = 0.82 + rn() * 0.3;
          pane(
            [x0 + 0.02, y0 + 0.02, 0.0],
            [x0 + cw - 0.02, y0 + 0.02, 0.0],
            [x0 + cw - 0.02, y1 - 0.02, 0.0],
            [x0 + 0.02, y1 - 0.02, 0.0],
            lit,
          );
        }
        k.box(x0 - 0.02, baseH, 0, x0 + 0.02, yE, 0.06, bar, bar, 8);
      }
      k.box(-len / 2 - 0.03, baseH, 0, len / 2 + 0.03, baseH + 0.05, 0.07, bar, bar, 8);
      k.box(-len / 2 - 0.03, yE - 0.04, 0, len / 2 + 0.03, yE + 0.04, 0.08, bar, bar, 8);
      for (let r = 1; r < nRows; r++)
        k.box(
          -len / 2,
          baseH + 0.05 + (r * (wallH - 0.05)) / nRows - 0.015,
          0,
          len / 2,
          baseH + 0.05 + (r * (wallH - 0.05)) / nRows + 0.015,
          0.045,
          bar,
          bar,
          8,
        );
    });
  };
  wallFace(zf, 0, W, true);
  wallFace(zb, Math.PI, W, false);
  for (const sx of [-1, 1]) {
    k.at((sx * W) / 2, 0, zc, (sx * Math.PI) / 2, () => {
      const nd = Math.round(D / 0.5);
      const cw = D / nd;
      for (let i = 0; i < nd; i++) {
        const x0 = -D / 2 + i * cw;
        for (let r = 0; r < nRows; r++) {
          const y0 = baseH + 0.05 + (r * (wallH - 0.05)) / nRows;
          const y1 = y0 + (wallH - 0.05) / nRows;
          pane(
            [x0 + 0.02, y0 + 0.02, 0.0],
            [x0 + cw - 0.02, y0 + 0.02, 0.0],
            [x0 + cw - 0.02, y1 - 0.02, 0.0],
            [x0 + 0.02, y1 - 0.02, 0.0],
            0.8 + rn() * 0.3,
          );
        }
        k.box(x0 - 0.02, baseH, 0, x0 + 0.02, yE, 0.06, bar, bar, 8);
      }
      k.box(-D / 2, yE - 0.04, 0, D / 2, yE + 0.04, 0.08, bar, bar, 8);
    });
  }
  // roof: glazed pitched planes along x (two slopes), ridge brass
  const half = D / 2;
  const slope = Math.hypot(half, rise);
  for (const sgn of [-1, 1]) {
    const nc = nCols;
    const cw = W / nc;
    const nrr = 4;
    k.at(0, yE, zc + sgn * half, 0, () => {
      for (let i = 0; i < nc; i++) {
        const x0 = -W / 2 + i * cw;
        for (let r = 0; r < nrr; r++) {
          const t0 = r / nrr;
          const t1 = (r + 1) / nrr;
          const P0: [number, number, number] = [x0 + 0.02, rise * t0, -sgn * half * t0];
          const P1: [number, number, number] = [x0 + cw - 0.02, rise * t0, -sgn * half * t0];
          const P2: [number, number, number] = [x0 + cw - 0.02, rise * t1, -sgn * half * t1];
          const P3: [number, number, number] = [x0 + 0.02, rise * t1, -sgn * half * t1];
          const lit = 0.8 + rn() * 0.3;
          const tt = mul(paneTop, lit);
          const bb = mul(mix(paneBot, hex(0xcfd98a), 0.3), lit);
          k.with('glow', () =>
            sgn > 0
              ? k.quad(
                  P0,
                  P1,
                  P2,
                  P3,
                  [bb, bb, tt, tt],
                  [
                    [0, 1, sgn * 0.5],
                    [0, 1, 0.5],
                    [0, 1, 0.5],
                    [0, 1, 0.5],
                  ],
                )
              : k.quad(
                  P1,
                  P0,
                  P3,
                  P2,
                  [bb, bb, tt, tt],
                  [
                    [0, 1, -0.5],
                    [0, 1, -0.5],
                    [0, 1, -0.5],
                    [0, 1, -0.5],
                  ],
                ),
          );
        }
      }
      k.box(-W / 2 - 0.04, -0.04, -0.05, W / 2 + 0.04, 0.05, 0.05, bar, bar, 8);
    });
    for (let i = 0; i <= nc; i++) {
      const bx = -W / 2 + i * (W / nc);
      k.at(
        bx,
        yE + rise / 2,
        zc + sgn * half * 0.5,
        0,
        () => k.box(-0.022, -0.022, -slope / 2, 0.022, 0.022, slope / 2, bar, bar, 8),
        sgn * Math.atan2(rise, half),
      );
    }
  }
  // glazed east and west gables
  for (const sx of [-1, 1])
    k.at((sx * W) / 2, yE, zc, (sx * Math.PI) / 2, () => {
      const nn = Math.round(D / 0.5);
      for (let i = 0; i < nn; i++) {
        const fa = -D / 2 + (D * i) / nn;
        const fb = -D / 2 + (D * (i + 1)) / nn;
        const ha = rise * (1 - Math.abs(fa) / (D / 2));
        const hb = rise * (1 - Math.abs(fb) / (D / 2));
        const tt = mul(paneTop, 0.9 + rn() * 0.2);
        const hh = (v: number) => Math.max(0.03, v - 0.03);
        k.with('glow', () =>
          k.poly(
            [
              [fa + 0.02, 0.0, 0.0],
              [fb - 0.02, 0.0, 0.0],
              [fb - 0.02, hh(hb), 0.0],
              [fa + 0.02, hh(ha), 0.0],
            ],
            [mul(tt, 0.9), mul(tt, 0.9), tt, tt],
            [
              [0, 0, 1],
              [0, 0, 1],
              [0, 0, 1],
              [0, 0, 1],
            ],
          ),
        );
        k.box(fa - 0.02, 0, 0, fa + 0.02, ha, 0.05, bar, bar, 8);
      }
      k.box(-0.025, 0, 0, 0.025, rise, 0.05, bar, bar, 8);
    });
  // ridge cap in brass with finials
  k.with('brass', () => {
    k.box(-W / 2 - 0.05, yR - 0.05, zc - 0.045 + 0.0, W / 2 + 0.05, yR + 0.07, zc + 0.045, P.brass, P.brassDark, 8);
    for (const sx of [-1, 1]) {
      k.box(
        sx * (W / 2 + 0.03) - 0.012,
        yR,
        zc - 0.012,
        sx * (W / 2 + 0.03) + 0.012,
        yR + 0.3,
        zc + 0.012,
        P.brass,
        P.brass,
        8,
      );
      k.blob(sx * (W / 2 + 0.03), yR + 0.32, zc, 0.04, 0.04, 0.04, P.brass, 6, 3, 0, 1);
    }
  });
  // door in the glazed front: green plank door with brass
  k.at(0, 0, zf, 0, () => {
    doorAt(k, dX, baseH - 0.3 + 0.3 - 0.0, 0.86, {
      seed,
      col: frameC,
      trim: mul(frameC, 0.8),
      arch: false,
      steps: 1,
      glassTop: true,
      snow: winter,
      h: 1.55,
    });
    hangLantern(k, dX + 0.7, 1.9, 0, 0.2, 0.8);
  });
  // pots and a climbing vine outside
  flowerBed(k, -W / 2 + 0.7, zf + 0.12, 1.1, seed + 3, FL[v % 3]);
  for (let i = 0; i < 3; i++) {
    const px = 0.7 + i * 0.4;
    k.cyl(px, 0, zf + 0.12, 0.13, 0.1, 0.22, 8, mottle(hex(0xa8553a), seed + i, 0.1, 6, 0.1));
    leafCluster(k, px, 0.28, zf + 0.12, 0.16, 8, seed + i, FL[(v + i) % 3]);
  }
  if (winter) {
    for (let i = 0; i < 5; i++)
      snowLump(k, -W / 2 + ((i + 0.5) * W) / 5, yR - 0.15, zc + 0.0 + (i % 2 ? 0.45 : -0.4), W / 10, 0.07, 0.34, i);
  } else {
    k.at(-W / 2 + 0.1, 0, zf, 0, () => ivy(k, 0, 2.0, 0.3, seed, 0.08));
  }
  void timberFrame;
  void awning;
  void chimney;
  void plaster;
}

export function treehouse(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const dX = doorX('treehouse', w);
  const seed = 600 + v * 3;
  const rn = rng(seed);
  const bark = mottle(hex(0x5b4332), seed, 0.14, 4.5, 0.12);
  const tx = 0.55;
  const tz = -0.35;
  const deckY = 1.95;
  const roofC = [P.shake, hex(0x6c5a3c), hex(0x5a6a46)][v];
  // trunk with root flare
  k.at(tx, 0, tz, 0, () => {
    k.lathe(
      [
        [0.95, 0],
        [0.78, 0.22],
        [0.64, 0.7],
        [0.6, 1.6],
        [0.56, 2.8],
        [0.5, 3.8],
        [0.46, 4.4],
      ],
      10,
      bark,
      false,
      true,
    );
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.3;
      k.at(Math.cos(a) * 0.6, 0.0, Math.sin(a) * 0.6, -a, () =>
        k.blob(0.35, 0.17, 0, 0.5, 0.18, 0.16, bark, 6, 3, 0.15, i),
      );
    }
  });
  // lower log hut with the real doorway
  const hx0 = -1.85;
  const hx1 = -0.55;
  const hz0 = -0.5;
  const hz1 = 1.2;
  const logC = mottle(hex(0x7a5a3c), seed + 1, 0.12, 5, 0.1);
  k.box(hx0 + 0.04, 0, hz0 + 0.04, hx1 - 0.04, deckY, hz1 - 0.04, hex(0x2c2218), hex(0x2c2218), 8);
  const rows = 11;
  const rh = deckY / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh + rh / 2;
    k.at(
      (hx0 + hx1) / 2,
      y,
      hz1,
      0,
      () =>
        k.lathe(
          [
            [rh * 0.54, -(hx1 - hx0) / 2 - 0.05],
            [rh * 0.54, (hx1 - hx0) / 2 + 0.05],
          ],
          7,
          logC,
          true,
        ),
      0,
      Math.PI / 2,
    );
    k.at(
      (hx0 + hx1) / 2,
      y,
      hz0,
      0,
      () =>
        k.lathe(
          [
            [rh * 0.54, -(hx1 - hx0) / 2 - 0.05],
            [rh * 0.54, (hx1 - hx0) / 2 + 0.05],
          ],
          7,
          logC,
          true,
        ),
      0,
      Math.PI / 2,
    );
    for (const hx of [hx0, hx1])
      k.at(
        hx,
        y + (r % 2 ? 0.0 : 0.0),
        (hz0 + hz1) / 2,
        0,
        () =>
          k.lathe(
            [
              [rh * 0.54, -(hz1 - hz0) / 2 - 0.05],
              [rh * 0.54, (hz1 - hz0) / 2 + 0.05],
            ],
            7,
            logC,
            true,
          ),
        Math.PI / 2,
        0,
      );
  }
  k.at(0, 0, hz1, 0, () => {
    doorAt(k, dX + 0.0, 0.0, 0.8, {
      seed,
      col: hex(0x5a3e2a),
      trim: P.timberDark,
      arch: true,
      steps: 0,
      star: false,
      glassTop: false,
      snow: winter,
      h: 1.55,
    });
    hangLantern(k, dX + 0.7, 1.5, 0, 0.18, 0.8);
  });
  // deck
  const dx0 = -1.9;
  const dx1 = 1.45;
  const dz0 = -1.25;
  const dz1 = 1.3;
  k.box(
    dx0,
    deckY - 0.1,
    dz0,
    dx1,
    deckY,
    dz1,
    mottle(P.timberLight, seed, 0.12, 6, 0),
    mottle(mul(P.timberLight, 1.1), seed + 2, 0.12, 8, 0),
    8,
  );
  for (let i = 0; i < 18; i++)
    k.box(
      dx0 + i * ((dx1 - dx0) / 18) - 0.005,
      deckY - 0.1,
      dz1,
      dx0 + i * ((dx1 - dx0) / 18) + 0.005,
      deckY,
      dz1 + 0.012,
      P.dark,
      P.dark,
      8,
    );
  // support posts on the east half
  for (const [px, pz] of [
    [1.25, 1.1],
    [1.25, -1.05],
    [-0.1, 1.1],
  ] as const)
    k.cyl(px, 0, pz, 0.09, 0.075, deckY - 0.1, 7, bark);
  // upper cabin
  const cx0 = -1.65;
  const cx1 = -0.2;
  const cz0 = -1.0;
  const cz1 = 0.95;
  const cy1 = deckY + 1.15;
  const cabC = mottle(hex(0xa88a63), seed + 3, 0.08, 3, 0.1);
  k.box(cx0, deckY, cz0, cx1, cy1, cz1, cabC, cabC, 8 | 4);
  for (let i = 0; i < 9; i++)
    k.box(
      cx0 - 0.02,
      deckY + 0.05 + i * 0.125,
      cz1 - 0.01,
      cx1 + 0.02,
      deckY + 0.05 + i * 0.125 + 0.015,
      cz1 + 0.02,
      hex(0x6f5538),
      hex(0x6f5538),
      8,
    );
  k.at((cx0 + cx1) / 2, 0, cz1, 0, () => {
    windowAt(k, 0.0, deckY + 0.65, 0.45, 0.55, {
      seed,
      trim: P.timberDark,
      round: false,
      arch: true,
      mull: 'cross',
      snow: winter,
      box: true,
      flowers: FL[v % 3],
      shutter: hex(0x2f5140),
    });
  });
  k.at(cx1, 0, (cz0 + cz1) / 2, Math.PI / 2, () =>
    windowAt(k, 0.0, deckY + 0.65, 0.5, 0.5, {
      seed: seed + 5,
      trim: P.timberDark,
      round: true,
      mull: 'cross',
      snow: winter,
    }),
  );
  // cabin roof via a wing-like pair of tiled planes (ridge along x)
  const roofRise = 0.85;
  const spanZ = cz1 - cz0;
  const lenX = cx1 - cx0;
  const cxm = (cx0 + cx1) / 2;
  const czm = (cz0 + cz1) / 2;
  const ov = 0.28;
  const a = roofRise + (ov * roofRise) / (spanZ / 2);
  const b = spanZ / 2 + ov;
  const Lv = Math.hypot(a, b);
  const rf = { kind: 'shake' as const, base: roofC, alt: mul(roofC, 1.25), tw: 0.24, th: 0.17 };
  k.tileRoof({
    O: [cx0 - 0.15, cy1 - (ov * roofRise) / (spanZ / 2), cz1 + ov],
    U: [1, 0, 0],
    V: [0, a / Lv, -b / Lv],
    lu: lenX + 0.3,
    lv: Lv,
    ...rf,
    seed: seed + 6,
    snow: c.snow,
  });
  k.tileRoof({
    O: [cx1 + 0.15, cy1 - (ov * roofRise) / (spanZ / 2), cz0 - ov],
    U: [-1, 0, 0],
    V: [0, a / Lv, b / Lv],
    lu: lenX + 0.3,
    lv: Lv,
    ...rf,
    seed: seed + 7,
    snow: c.snow,
  });
  for (const sx of [cx0, cx1])
    k.at(sx, cy1, czm, ((sx < cxm ? -1 : 1) * Math.PI) / 2, () =>
      k.extrude(
        [
          [-spanZ / 2, 0],
          [spanZ / 2, 0],
          [0, roofRise],
        ],
        -0.2,
        0,
        cabC,
      ),
    );
  k.at(
    cxm,
    cy1 + roofRise + 0.02,
    czm,
    0,
    () =>
      k.lathe(
        [
          [0.07, -lenX / 2 - 0.15],
          [0.07, lenX / 2 + 0.15],
        ],
        6,
        mul(roofC, 0.7),
        false,
      ),
    0,
    Math.PI / 2,
  );
  // railing around the deck (front and east), a rope ladder look via stairs
  for (const side of [0, 1]) {
    const n = side === 0 ? 14 : 10;
    const len = side === 0 ? dx1 - dx0 : dz1 - dz0;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (side === 0) {
        const px = dx0 + t * len;
        if (px > cx0 - 0.02 && px < cx1 + 0.02) continue;
        if (px > -0.3 && px < 0.6) continue;
        k.cyl(px, deckY, dz1 - 0.05, 0.022, 0.022, 0.62, 5, P.timberLight);
      } else {
        k.cyl(dx1 - 0.05, deckY, dz0 + t * len, 0.022, 0.022, 0.62, 5, P.timberLight);
      }
    }
  }
  k.box(dx0, deckY + 0.6, dz1 - 0.07, -0.3, deckY + 0.66, dz1 - 0.03, P.timberLight, P.timberLight, 8);
  k.box(0.6, deckY + 0.6, dz1 - 0.07, dx1, deckY + 0.66, dz1 - 0.03, P.timberLight, P.timberLight, 8);
  k.box(dx1 - 0.07, deckY + 0.6, dz0, dx1 - 0.03, deckY + 0.66, dz1, P.timberLight, P.timberLight, 8);
  // stairs on the front, climbing west to the deck gap
  const ns = 9;
  for (let i = 0; i < ns; i++) {
    const x = 1.5 - (i * 1.85) / ns;
    const top = ((i + 1) * (deckY - 0.1)) / ns;
    k.box(x - 0.21, 0, 1.3, x, top, 1.8, mottle(P.timberLight, seed + i, 0.1, 6, 0.1), mul(P.timberLight, 1.15), 8);
  }
  k.box(-0.35, deckY - 0.1, 1.3, 1.5, deckY, 1.8, P.timberLight, P.timberLight, 8);
  // leafy canopy
  const canopy = [P.leafD, P.leafA, P.pineDeep, P.leafB];
  for (let i = 0; i < 16; i++) {
    const a2 = rn() * Math.PI * 2;
    const rr = 0.2 + rn() * 1.1;
    const px = tx + Math.cos(a2) * rr * 0.9;
    const pz = tz + Math.sin(a2) * rr * 0.8;
    const py = 3.9 + rn() * 1.3;
    const r = 0.6 + rn() * 0.35;
    const qx = Math.max(-1.9 + r, Math.min(1.9 - r, px));
    const qz = Math.max(-2 + r, Math.min(1.7 - r, pz));
    k.blob(qx, py, qz, r, r * 0.7, r, mottle(canopy[i % 4], seed + i, 0.15, 3, 0), 8, 4, 0.18, i);
  }
  if (winter)
    for (let i = 0; i < 4; i++)
      snowLump(k, tx + (rn() - 0.5) * 1.6, 4.9 + rn() * 0.5, tz + (rn() - 0.5) * 1.4, 0.55, 0.12, 0.5, i);
  void ivy;
  void timberFrame;
  void plaster;
  void chimney;
  void w;
  void h;
}
