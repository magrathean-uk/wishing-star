// The baker's house: oven, bread table, loaves, flour.
import { hash2 } from '../../../core/cond.ts';
import { type Craft, type Maker, P, tone, type V3 } from './kit.ts';
import { basket } from './nook.ts';

const BURLAP = 0xb39a6c;

/** Round-bellied cloth sack, tied at the neck, with a hand-stencilled mark. Base at y, scale s ~ 0.65 tall. */
export function sack(
  m: Craft,
  x: number,
  y: number,
  z: number,
  s: number,
  col: number,
  seed: number,
  mark = P.berry,
  yaw = 0,
): void {
  const r: [number, number][] = [
    [0.001, 0],
    [0.3, 0],
    [0.36, 0.05],
    [0.38, 0.2],
    [0.35, 0.38],
    [0.27, 0.52],
    [0.14, 0.6],
    [0.1, 0.64],
    [0.13, 0.7],
    [0.2, 0.76],
    [0.17, 0.79],
    [0.08, 0.72],
    [0.001, 0.7],
  ];
  const body = m.lathe(col, r.map((p) => [p[0] * s, p[1] * s]) as [number, number][], x, y, z, {
    seg: 12,
    shade: [0.68, 1.08],
  });
  body.rotation.y = yaw;
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const at = (px: number, pz: number): [number, number] => [x + px * cy + pz * sy, z - px * sy + pz * cy];
  // neck cord, the frilled mouth and the central seam
  m.hoop(P.rope, x, y + 0.64 * s, z, 0.105 * s, 0.014 * s, undefined, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed;
    m.leaf(
      tone(col, 0.1, i, seed),
      x + Math.sin(a) * 0.08 * s,
      y + 0.7 * s,
      z + Math.cos(a) * 0.08 * s,
      0.17 * s,
      0.1 * s,
      [0.6 + hash2(i, seed, 2) * 0.4, a, 0],
    );
  }
  const [sx, sz] = at(0, -0.37 * s);
  for (let i = 0; i < 5; i++)
    m.box(tone(col, 0.25, i, 5), sx, y + (0.08 + i * 0.08) * s, sz - 0.0, 0.012 * s, 0.03 * s, 0.01 * s).rotation.y =
      yaw + (i % 2) * 0.3;
  // stencil mark: ring, wheat ear and rim of lettering dashes
  const [mx, mz] = at(0, 0.372 * s);
  const ring = m.hoop(mark, mx, y + 0.31 * s, mz, 0.12 * s, 0.01 * s, [0, yaw, 0], 14);
  ring.rotation.set(0, yaw, 0);
  m.blob(mark, mx, y + 0.31 * s, mz + 0.003, 0.013 * s, 0.1 * s, 0.006 * s, [0, yaw, 0]);
  for (let i = 0; i < 3; i++) {
    for (const k of [-1, 1]) {
      const [ex, ez] = at(k * 0.032 * s, 0.375 * s);
      m.blob(mark, ex, y + (0.26 + i * 0.05) * s, ez, 0.014 * s, 0.022 * s, 0.006 * s, [0, yaw, k * 0.8]);
    }
  }
  for (let i = 0; i < 5; i++) {
    const [ex, ez] = at((i - 2) * 0.055 * s, 0.36 * s);
    m.box(mark, ex, y + 0.14 * s, ez, 0.03 * s, 0.014 * s, 0.006 * s).rotation.y = yaw;
  }
}

function dusting(m: Craft, x: number, y: number, z: number, w: number, d: number, n: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    m.blob(
      tone(P.flour, 0.05, i, seed),
      x + (hash2(i, seed, 1) - 0.5) * w,
      y,
      z + (hash2(i, seed, 2) - 0.5) * d,
      0.02 + hash2(i, seed, 3) * 0.03,
      0.004,
      0.015 + hash2(i, seed, 4) * 0.02,
      [0, hash2(i, seed, 5) * 3, 0],
    );
  }
}

/** A round country boule, floured and slashed. */
export function boule(m: Craft, x: number, y: number, z: number, r: number, seed: number): void {
  const c = tone(P.bread, 0.1, seed);
  m.blob(c, x, y + r * 0.5, z, r, r * 0.58, r * 0.96, [0, seed, 0]);
  m.blob(tone(P.crust, 0.1, seed), x, y + r * 0.25, z, r * 1.01, r * 0.26, r * 0.97, [0, seed, 0]);
  for (let i = 0; i < 3; i++)
    m.box(0xf2dfb8, x + (i - 1) * r * 0.3, y + r * 0.98, z, r * 0.1, r * 0.04, r * 0.6).rotation.set(
      0,
      seed + 0.5,
      0.2 * (i - 1),
    );
  dusting(m, x, y + r * 1.0, z, r * 1.2, r * 1.2, 4, seed);
}

/** A baguette with diagonal cuts, lying along X with the given yaw. */
export function baguette(m: Craft, x: number, y: number, z: number, len: number, yaw: number, seed: number): void {
  const c = tone(P.bread, 0.1, seed);
  const dx = Math.cos(yaw) * len;
  const dz = -Math.sin(yaw) * len;
  m.limb(c, [x - dx / 2, y + 0.04, z - dz / 2], [x + dx / 2, y + 0.04, z + dz / 2], 0.038, 0.038, 7);
  m.blob(c, x - dx / 2, y + 0.04, z - dz / 2, 0.038);
  m.blob(c, x + dx / 2, y + 0.04, z + dz / 2, 0.038);
  m.limb(
    P.crust,
    [x - (dx / 2) * 0.98, y + 0.022, z - (dz / 2) * 0.98],
    [x + (dx / 2) * 0.98, y + 0.022, z + (dz / 2) * 0.98],
    0.04,
    0.04,
    6,
  );
  for (let i = 0; i < 5; i++) {
    const t = (i - 2) * 0.17;
    m.box(0xf0d9a8, x + dx * t, y + 0.074, z + dz * t, 0.07, 0.008, 0.014).rotation.y = yaw + 0.7;
  }
}

/** A three-strand plait. */
export function plait(m: Craft, x: number, y: number, z: number, len: number, yaw: number, seed: number): void {
  const c = tone(0xc98a38, 0.1, seed);
  const ax: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const pts: V3[][] = [[], [], []];
  const n = 14;
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i <= n; i++) {
      const t = i / n - 0.5;
      const w = Math.sin(t * Math.PI * 5 + (k * Math.PI * 2) / 3) * 0.032;
      const taper = 1 - (Math.abs(t) * 2) ** 2 * 0.5;
      const px = x + ax[0] * t * len + -ax[2] * w * taper;
      const pz = z + ax[2] * t * len + ax[0] * w * taper;
      pts[k]!.push([px, y + 0.04 + Math.cos(t * Math.PI * 5 + (k * Math.PI * 2) / 3) * 0.012 * taper, pz]);
    }
    m.tube(tone(c, 0.06, k), pts[k]!, 0.026, { seg: 18, radial: 4 });
  }
  m.limb(
    P.crust,
    [x - ax[0] * len * 0.45, y + 0.015, z - ax[2] * len * 0.45],
    [x + ax[0] * len * 0.45, y + 0.015, z + ax[2] * len * 0.45],
    0.05,
    0.05,
    6,
  );
}

function peel(m: Craft, x: number, z: number, lean: number): void {
  m.limb(P.oakLight, [x, 0.0, z], [x + lean, 1.75, z - 0.18], 0.022, 0.018, 6);
  m.slab(P.pine, x - 0.02, 0.06, z + 0.02, 0.36, 0.015, 0.38, [0.18, 0, 0]);
}

export const make: Record<string, Maker> = {
  bake_oven(m, c) {
    // stone plinth with a log store, brick beehive dome, apron shelf, iron door and chimney
    const stone = P.stone;
    m.slab(P.stoneDark, 0, 0.04, 0, 1.76, 0.08, 1.66);
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3);
      for (let j = 0; j < 5; j++) {
        const w = 0.34 + hash2(i, j, 4) * 0.02;
        const x = -0.72 + j * 0.36 + (row % 2) * 0.17;
        if (x > 0.78) continue;
        m.box(tone(stone, 0.12, i * 5 + j), x, 0.18 + row * 0.115, 0.76, w, 0.105, 0.14);
        m.box(
          tone(stone, 0.12, j * 5 + i, 3),
          -0.78,
          0.18 + row * 0.115,
          -0.4 + (row % 2) * 0.1 + j * 0.2 - 0.3,
          0.14,
          0.105,
          0.19,
        );
        m.box(
          tone(stone, 0.12, j * 5 + i, 4),
          0.78,
          0.18 + row * 0.115,
          -0.4 + (row % 2) * 0.1 + j * 0.2 - 0.3,
          0.14,
          0.105,
          0.19,
        );
      }
    }
    m.slab(tone(stone, 0.05, 5), 0, 0.56, -0.06, 1.7, 0.1, 1.5);
    m.slab(P.stoneLight, 0, 0.62, 0.0, 1.72, 0.04, 1.54);
    // log store: dark alcove stacked with split birch
    m.slab(P.soot, 0, 0.3, 0.72, 0.9, 0.38, 0.05);
    for (let i = 0; i < 10; i++) {
      const row = Math.floor(i / 5);
      const x = -0.36 + (i % 5) * 0.18 + row * 0.09;
      m.limb(
        tone(i % 2 ? 0xd9d1c0 : P.oakLight, 0.2, i),
        [x, 0.16 + row * 0.16, 0.66],
        [x, 0.16 + row * 0.16, 0.8],
        0.075,
        0.075,
        7,
      );
      m.blob(tone(P.oakLight, 0.2, i, 9), x, 0.16 + row * 0.16, 0.805, 0.07, 0.07, 0.01);
    }
    // dome in brick courses
    const R = 0.78;
    const prof: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const th = (i / 8) * (Math.PI / 2) * 0.96;
      prof.push([Math.cos(th) * R, Math.sin(th) * R * 0.95]);
    }
    prof.push([0.001, R * 0.95]);
    m.lathe(P.brick, prof, 0, 0.64, -0.06, { seg: 20, shade: [0.72, 1.1] });
    for (let i = 1; i < 8; i++) {
      const th = (i / 8.5) * (Math.PI / 2);
      m.hoop(
        tone(0xb89a78, 0.1, i),
        0,
        0.64 + Math.sin(th) * R * 0.95,
        -0.06,
        Math.cos(th) * R * 1.003,
        0.006,
        undefined,
        16,
      );
    }
    // scorched and sooty crown, a few darker bricks
    for (let i = 0; i < 18; i++) {
      const a = hash2(i, 1, 1) * 6.28;
      const th = 0.25 + hash2(i, 2, 1) * 1.1;
      m.box(
        tone(P.brick, 0.25, i),
        Math.sin(a) * Math.cos(th) * R * 1.0,
        0.64 + Math.sin(th) * R * 0.955,
        -0.06 + Math.cos(a) * Math.cos(th) * R * 1.0,
        0.11,
        0.05,
        0.05,
      ).rotation.set(0, a, 0);
    }
    // mouth: arch of voussoirs, soot halo and the glowing fire within
    const mc: V3 = [0, 0.98, 0.7];
    m.slab(P.stoneDark, 0, 0.75, 0.66, 0.66, 0.34, 0.14);
    m.blob(P.soot, 0, 0.98, 0.7, 0.27, 0.26, 0.08);
    m.blob(0xff8a2b, 0, 0.96, 0.745, 0.22, 0.2, 0.03, undefined, true);
    m.blob(0xffd27a, 0.02, 0.9, 0.762, 0.14, 0.11, 0.02, undefined, true);
    m.blob(0xffeaa8, 0.0, 0.86, 0.77, 0.07, 0.05, 0.015, undefined, true);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (i / 8);
      const px = Math.cos(a) * 0.3;
      const py = mc[1] + Math.sin(a) * 0.3;
      m.slab(tone(0xb9a07c, 0.12, i), px, py, mc[2] + 0.02, 0.1, 0.13, 0.15, [0, 0, a - Math.PI / 2]);
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) m.slab(tone(0xb9a07c, 0.12, i + s), s * 0.3, 0.64 + i * 0.12, 0.72, 0.1, 0.11, 0.15);
    // iron door resting against the plinth and a tool rail
    m.slab(P.iron, 0.58, 0.82, 0.8, 0.36, 0.52, 0.03, [0, -0.15, 0]);
    m.hoop(P.brass, 0.58, 0.9, 0.83, 0.05, 0.007, [0, -0.15, 0], 10);
    m.studs(P.ironWarm, [0.42, 0.62, 0.82], [0.74, 0.62, 0.82], 4, 0.012);
    peel(m, -0.78, 0.76, 0.1);
    m.limb(P.iron, [-0.64, 0.08, 0.84], [-0.5, 1.2, 0.5], 0.01, 0.01, 5);
    // chimney: brick stack with a stepped collar and a lead cap
    m.slab(P.brick, 0, 1.38, -0.4, 0.34, 0.3, 0.3);
    m.slab(tone(P.brick, 0.08, 3), 0, 1.7, -0.4, 0.26, 0.5, 0.24);
    m.slab(P.stoneLight, 0, 1.97, -0.4, 0.36, 0.06, 0.34);
    m.slab(P.slateDark, 0, 2.03, -0.4, 0.3, 0.05, 0.28);
    for (const s of [-1, 1]) m.limb(P.iron, [s * 0.11, 1.99, -0.4], [s * 0.11, 2.1, -0.4], 0.012, 0.012, 5);
    // loaves resting on the apron, and a tray of rolls
    boule(m, -0.32, 0.64, 0.5, 0.11, c.variant + 1);
    baguette(m, 0.15, 0.64, 0.52, 0.5, 0.3, c.variant + 2);
    for (let i = 0; i < 4; i++)
      m.blob(tone(P.bread, 0.1, i), 0.5 + (i % 2) * 0.12, 0.69, 0.42 + Math.floor(i / 2) * 0.12, 0.055, 0.04, 0.055);
    m.slab(P.iron, 0.55, 0.65, 0.48, 0.34, 0.015, 0.3);
    // brass sign plaque and a spill of ash
    m.slab(P.brass, 0, 0.5, 0.835, 0.26, 0.05, 0.012);
    m.blob(0xbfb8ae, 0.3, 0.645, 0.62, 0.08, 0.005, 0.04, [0, 0.4, 0]);
    if (c.winter) m.puff(P.snow, 0, 2.07, -0.4, 0.34, 0.02, 0.3);
  },

  bread_table(m, c) {
    const top = 0.88;
    const len = 2.84;
    // scrubbed beech block top on a timber trestle with a lower shelf of baskets and flour bins
    for (const x of [-1.2, 1.2]) {
      for (const z of [-0.28, 0.28]) m.slab(tone(P.oakDark, 0.08, x * 3, z), x, 0.43, z, 0.1, 0.86, 0.1);
      m.slab(P.oakDark, x, 0.72, 0, 0.09, 0.09, 0.62);
      m.slab(P.oakDark, x, 0.2, 0, 0.09, 0.08, 0.62);
    }
    m.slab(P.oak, 0, 0.74, 0.28, len - 0.3, 0.1, 0.06);
    m.slab(P.oak, 0, 0.74, -0.28, len - 0.3, 0.1, 0.06);
    m.slab(P.oakDark, 0, 0.2, 0.28, len - 0.3, 0.06, 0.05);
    m.slab(P.oakDark, 0, 0.2, -0.28, len - 0.3, 0.06, 0.05);
    m.boards(P.oakLight, 0, 0.22, 0, len - 0.3, 0.025, 0.66, 5, 17);
    m.boards(tone(P.pine, 0.05, 3), 0, top - 0.04, 0, len, 0.08, 0.78, 6, 19);
    m.slab(P.oak, 0, top - 0.04, 0.41, len + 0.03, 0.07, 0.03);
    m.slab(P.oak, 0, top - 0.04, -0.41, len + 0.03, 0.07, 0.03);
    for (const s of [-1, 1]) m.slab(P.oak, s * (len / 2 + 0.01), top - 0.04, 0, 0.03, 0.07, 0.8);
    // knife nicks and flour ghosting
    for (let i = 0; i < 14; i++)
      m.box(
        0xe9dcbf,
        -1.3 + hash2(i, 1, 1) * 2.6,
        top + 0.0,
        -0.3 + hash2(i, 2, 1) * 0.6,
        0.15 + hash2(i, 3, 1) * 0.2,
        0.002,
        0.012,
      ).rotation.y = hash2(i, 4, 1) * 0.5;
    dusting(m, 0, top + 0.002, 0.0, 2.6, 0.6, 8, 4);
    // under: bins with scoops and a basket of rolls
    m.slab(P.pine, -0.85, 0.34, 0.0, 0.7, 0.2, 0.46);
    m.slab(P.oakDark, -0.85, 0.45, 0.0, 0.74, 0.02, 0.5);
    for (let i = 0; i < 5; i++) m.blob(tone(P.flour, 0.04, i), -0.85 + (i - 2) * 0.12, 0.46, 0.0, 0.06, 0.02, 0.2);
    sack(m, 0.0, 0.234, 0.0, 0.8, BURLAP, 3, P.berry, 0.2);
    basket(m, 0.8, 0.234, 0.0, 0.17, 0.26, 0.15, 0xb98c55, 14);
    for (let i = 0; i < 6; i++)
      m.blob(tone(P.bread, 0.1, i), 0.8 + Math.sin(i * 1.1) * 0.09, 0.4, Math.cos(i * 1.1) * 0.09, 0.07, 0.05, 0.07);
    // on top, from left: dough under a damp cloth, rolling pin, scraper, loaf rows on linen, scale
    m.lathe(
      0xb55c3a,
      [
        [0.001, 0],
        [0.12, 0],
        [0.19, 0.11],
        [0.2, 0.13],
        [0.18, 0.13],
        [0.001, 0.02],
      ],
      -1.15,
      top,
      0.05,
      { seg: 14, shade: [0.7, 1.05] },
    );
    m.puff(P.cream, -1.15, top + 0.15, 0.05, 0.38, 0.07, 0.34);
    m.blob(0xf2e6c6, -1.15, top + 0.18, 0.05, 0.14, 0.05, 0.12);
    for (let i = 0; i < 4; i++) m.box(P.woolBlue, -1.3 + i * 0.07, top + 0.186, 0.05, 0.012, 0.005, 0.3);
    m.limb(P.oakLight, [-0.8, top + 0.03, 0.22], [-0.45, top + 0.03, 0.2], 0.035, 0.035, 8);
    m.limb(P.oak, [-0.84, top + 0.03, 0.225], [-0.8, top + 0.03, 0.22], 0.015, 0.015, 6);
    m.limb(P.oak, [-0.45, top + 0.03, 0.2], [-0.4, top + 0.03, 0.2], 0.015, 0.015, 6);
    m.slab(0x8b9094, -0.62, top + 0.012, -0.15, 0.14, 0.014, 0.1, [0, 0.4, 0]);
    m.slab(P.oak, -0.62, top + 0.03, -0.15, 0.14, 0.04, 0.025, [0, 0.4, 0]);
    // linen cloth with baguettes, boules and a plait
    m.slab(P.linen, 0.25, top + 0.006, 0.0, 1.3, 0.01, 0.62);
    for (let i = 0; i < 5; i++)
      m.box(tone(P.woolBlue, 0.06, i), 0.25, top + 0.012, -0.27 + i * 0.002, 1.3, 0.002, 0.012).position.z =
        -0.29 + 0.0;
    for (let i = 0; i < 3; i++) baguette(m, -0.15, top, -0.18 + i * 0.1, 0.54, 0.06 * i - 0.08, c.variant + i);
    for (let i = 0; i < 2; i++) boule(m, 0.4 + i * 0.3, top + 0.005, -0.12, 0.115, 3 + i + c.variant);
    plait(m, 0.6, top + 0.005, 0.2, 0.5, 0.2, 7);
    boule(m, 0.3, top + 0.005, 0.2, 0.09, 11);
    // balance scale with brass pans and weights
    m.lathe(
      P.iron,
      [
        [0.001, 0],
        [0.07, 0],
        [0.04, 0.03],
        [0.02, 0.35],
        [0.001, 0.36],
      ],
      1.18,
      top,
      -0.18,
      { seg: 8 },
    );
    m.limb(P.brass, [1.0, top + 0.34, -0.18], [1.36, top + 0.34, -0.18], 0.01, 0.01, 6);
    for (const s of [-1, 1]) {
      const px = 1.18 + s * 0.18;
      m.tube(
        P.brass,
        [
          [px, top + 0.33, -0.18],
          [px - 0.05, top + 0.2, -0.18],
          [px, top + 0.095, -0.2],
        ],
        0.005,
        { seg: 8, radial: 3 },
      );
      m.tube(
        P.brass,
        [
          [px, top + 0.33, -0.18],
          [px + 0.05, top + 0.2, -0.18],
          [px, top + 0.095, -0.16],
        ],
        0.005,
        { seg: 8, radial: 3 },
      );
      m.lathe(
        P.brassBright,
        [
          [0.001, 0],
          [0.07, 0.02],
          [0.08, 0.03],
          [0.07, 0.03],
          [0.001, 0.015],
        ],
        px,
        top + 0.08,
        -0.18,
        { seg: 10 },
      );
    }
    for (let i = 0; i < 3; i++)
      m.col(P.brass, 1.42 - 0.04 * i, top + 0.0, 0.22, 0.03 - i * 0.006, 0.02 - i * 0.004, 0.04 + i * 0.01, 8);
    // the day's bake chalked on a slate propped at the back
    m.slab(P.slateDark, 1.25, top + 0.14, 0.3, 0.3, 0.26, 0.02, [-0.25, 0, 0]);
    m.slab(P.oak, 1.25, top + 0.13, 0.3, 0.33, 0.29, 0.015, [-0.25, 0, 0]);
    for (let i = 0; i < 4; i++)
      m.box(
        P.cream,
        1.2 + (i % 2) * 0.03,
        top + 0.2 - i * 0.045,
        0.28 - i * 0.012,
        0.14 - (i % 2) * 0.05,
        0.007,
        0.005,
      );
  },

  baker_bread(m, c) {
    // flat wicker basket with a linen lining: baguettes standing tall, boules and a plait
    basket(m, 0, 0, 0, 0.3, 0.44, 0.17, 0xb98c55, 20);
    m.puff(P.linen, 0, 0.1, 0.0, 0.7, 0.04, 0.7);
    for (let i = 0; i < 8; i++) m.box(P.woolBlue, -0.25 + i * 0.07, 0.125, 0, 0.012, 0.004, 0.64);
    // upright baguettes
    for (let i = 0; i < 4; i++) {
      const x = -0.12 + i * 0.075;
      const z = -0.1 + (i % 2) * 0.05;
      const tilt = (i - 1.5) * 0.09;
      m.limb(
        tone(P.bread, 0.1, i + c.variant),
        [x, 0.1, z],
        [x + tilt * 0.4, 0.62 + (i % 2) * 0.05, z - 0.08 + i * 0.02],
        0.04,
        0.036,
        7,
      );
      m.blob(tone(P.bread, 0.1, i + c.variant), x + tilt * 0.4, 0.62 + (i % 2) * 0.05, z - 0.08 + i * 0.02, 0.037);
      for (let k = 0; k < 4; k++) {
        const t = 0.3 + k * 0.17;
        m.box(
          0xf0d9a8,
          x + tilt * 0.4 * t,
          0.1 + 0.5 * t,
          z - (0.08 - i * 0.02) * t + 0.036,
          0.012,
          0.075,
          0.01,
        ).rotation.z = 0.6;
      }
    }
    boule(m, -0.15, 0.1, 0.22, 0.13, 2 + c.variant);
    boule(m, 0.15, 0.1, 0.22, 0.11, 5);
    plait(m, 0.0, 0.1, 0.34, 0.34, 0.1, 9);
    // a paper tag and a spill of flour
    m.slab(P.cream, 0.36, 0.2, 0.3, 0.1, 0.07, 0.008, [0.2, 0.4, 0.0]);
    m.tube(
      P.berry,
      [
        [0.34, 0.2, 0.28],
        [0.3, 0.22, 0.2],
        [0.26, 0.19, 0.14],
      ],
      0.004,
      { seg: 6, radial: 3 },
    );
    dusting(m, 0, 0.125, 0.0, 0.6, 0.6, 6, 1);
  },

  flour_sack(m, c) {
    sack(m, 0, 0.0, 0.0, 1.1, tone(0xcdbd98, 0.04, 2), 5, [P.berry, 0x3d5f78, P.pineGreen, P.berry][c.variant % 4]!);
    // flour dusting its shoulders, spilled on the floor, and a scoop buried in the mouth
    dusting(m, 0, 0.58, 0, 0.5, 0.5, 6, 3);
    m.blob(0xf1e8d2, 0.06, 0.006, 0.4, 0.09, 0.008, 0.06);
    m.slab(P.oakLight, 0.14, 0.78, -0.02, 0.07, 0.14, 0.05, [0.2, 0, -0.5]);
    m.limb(P.oakLight, [0.12, 0.76, -0.02], [0.22, 0.88, 0.0], 0.012, 0.012, 5);
    m.puff(P.flour, 0.04, 0.012, 0.28, 0.2, 0.014, 0.12, [0, 0.3, 0]);
    // sewn label with a tag on twine
    m.slab(P.cream, -0.2, 0.46, 0.35, 0.12, 0.08, 0.006, [-0.2, -0.45, 0.1]);
    m.box(P.berry, -0.2, 0.45, 0.356, 0.07, 0.008, 0.004).rotation.y = -0.45;
  },
};
