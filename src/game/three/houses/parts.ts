// Architectural parts: palette, masonry, timber framing, windows, doors, chimneys, signs, greenery, wings with tiled roofs.
import { type C, type ColFn, hash3, hex, type Kit, mix, mottle, mul, noise3, rng } from './kit.ts';

export const P = {
  timber: hex(0x5a3b27),
  timberLight: hex(0x7a5538),
  timberGrey: hex(0x7b6c5a),
  timberDark: hex(0x3d2a1e),
  iron: hex(0x2c2c30),
  brass: hex(0xb48a3c),
  brassDark: hex(0x8a6a2c),
  cream: hex(0xe8d9b5),
  ochre: hex(0xd9b370),
  sage: hex(0xb2bf9c),
  rose: hex(0xd7a08f),
  mist: hex(0xaec0c4),
  linen: hex(0xefe5cf),
  slate: hex(0x4a5562),
  slateAlt: hex(0x5d6a78),
  slateWarm: hex(0x57535f),
  tile: hex(0x9a4535),
  tileAlt: hex(0xb2593f),
  shake: hex(0x6b4d38),
  shakeAlt: hex(0x84603f),
  moss: hex(0x56743f),
  berry: hex(0x8f2b34),
  berryLight: hex(0xb23a40),
  pine: hex(0x2c4f3e),
  pineDeep: hex(0x1f3a30),
  indigo: hex(0x2e405f),
  mustard: hex(0xc18d2e),
  stoneA: hex(0x978f82),
  stoneB: hex(0x827d77),
  stoneC: hex(0xa69c88),
  stoneD: hex(0x6d6b69),
  brick: hex(0x9b5139),
  brickAlt: hex(0x7f4333),
  snow: hex(0xf1efe9),
  snowShade: hex(0xc3cfdf),
  glowTop: hex(0xee9234),
  glowBot: hex(0xffd47c),
  leafA: hex(0x2d5c3b),
  leafB: hex(0x417444),
  leafC: hex(0x547f3d),
  leafD: hex(0x22463a),
  flowerRed: hex(0xb8303a),
  flowerCream: hex(0xefe2bd),
  flowerGold: hex(0xe0a83a),
  flowerBlue: hex(0x6d86b8),
  flowerPink: hex(0xc9667a),
  soil: hex(0x3b2b22),
  dark: hex(0x1c1814),
};

export const wallDark = (c: C) => mul(c, 0.62);

// ------------------------------------------------------------------ masonry

export interface StoneO {
  seed: number;
  palette?: readonly C[];
  depth?: number;
  rowH?: number;
  mortar?: C;
  snowTop?: boolean;
  maxW?: number;
}
/** Coursed stone blocks on the z=0 plane of the current frame, relief towards +z. */
export function stoneCourses(k: Kit, x0: number, x1: number, y0: number, y1: number, o: StoneO): void {
  const pal = o.palette ?? [P.stoneA, P.stoneB, P.stoneC, P.stoneD];
  const rowH = o.rowH ?? 0.22;
  const depth = o.depth ?? 0.05;
  const mortar = o.mortar ?? hex(0x4a443d);
  const maxW = o.maxW ?? 0.62;
  k.face([x0, y0, 0.002], [x1 - x0, 0, 0], [0, y1 - y0, 0], mortar);
  const rows = Math.max(1, Math.round((y1 - y0) / rowH));
  const rh = (y1 - y0) / rows;
  const g = 0.014;
  for (let r = 0; r < rows; r++) {
    const ya = y0 + r * rh;
    const yb = ya + rh;
    let x = x0 - hash3(r, 1, o.seed, 3) * 0.3;
    let i = 0;
    while (x < x1 - 0.02) {
      const w = 0.26 + hash3(r, i, o.seed, 5) * (maxW - 0.26);
      let ba = x;
      let bb = x + w;
      x = bb;
      i++;
      ba = Math.max(ba, x0);
      bb = Math.min(bb, x1);
      if (bb - ba < 0.07) continue;
      const hj = hash3(r, i, o.seed, 9);
      const c0 = pal[Math.floor(hj * pal.length) % pal.length];
      const c = mul(mix(c0, pal[(i + r) % pal.length], 0.3), 0.88 + hash3(r, i, o.seed, 11) * 0.24);
      const d = depth * (0.55 + hash3(r, i, o.seed, 13) * 0.7);
      const bev = Math.min(0.05, rh * 0.22);
      const ytop = yb - g - (hash3(r, i, o.seed, 17) - 0.5) * 0.02;
      const ybot = ya + g;
      const a = ba + g;
      const b = bb - g;
      k.quad([a, ybot, d], [b, ybot, d], [b, ytop - bev, d], [a, ytop - bev, d], [mul(c, 0.92), mul(c, 0.96), c, c]);
      // lit top bevel and shaded right bevel
      k.quad(
        [a, ytop - bev, d],
        [b, ytop - bev, d],
        [b - 0.012, ytop, d * 0.3],
        [a + 0.012, ytop, d * 0.3],
        mul(c, 1.14),
      );
      k.quad([b, ybot, d], [b, ybot + 0.01, 0.004], [b - 0.012, ytop, d * 0.3], [b, ytop - bev, d], mul(c, 0.7));
    }
  }
}

// ------------------------------------------------------------------ timber

const timberFn = (seed: number, base: C = P.timber): ColFn => mottle(base, seed, 0.09, 3.5, 0);

/** Exposed half-timbering on the z=0 plane: posts, rails and corner braces; protrudes towards +z. */
export function timberFrame(
  k: Kit,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  o: { seed: number; posts: number; col?: C; braces?: boolean; mid?: number; t?: number },
): void {
  const c = o.col ?? P.timber;
  const f = timberFn(o.seed, c);
  const t = o.t ?? 0.1;
  const d = 0.06;
  // rails
  k.box(x0, y0, 0, x1, y0 + t * 1.2, d, f, f, 8);
  k.box(x0, y1 - t * 1.3, 0, x1, y1, d + 0.01, f, f, 8);
  if (o.mid !== undefined) k.box(x0, o.mid - t / 2, 0, x1, o.mid + t / 2, d, f, f, 8);
  const n = o.posts;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const w = i === 0 || i === n ? t * 1.2 : t;
    const xa = i === 0 ? x0 : i === n ? x1 - w : x - w / 2;
    k.box(xa, y0, 0, xa + w, y1, d + (i % 2) * 0.004, f, f, 8);
  }
  if (o.braces) {
    const bw = (x1 - x0) / n;
    for (const bay of [0, n - 1]) {
      const cx = x0 + bw * (bay + 0.5);
      const h = y1 - y0 - t * 2.5;
      const ang = Math.atan2(bw - t * 1.6, h);
      const len = Math.hypot(bw - t * 1.6, h);
      const dir = bay === 0 ? 1 : -1;
      k.at(
        cx,
        (y0 + y1) / 2,
        0,
        0,
        () => {
          k.box(-t * 0.45, -len / 2, 0, t * 0.45, len / 2, d - 0.01, f, f, 8);
        },
        0,
        dir * ang,
      );
    }
  }
}

// ------------------------------------------------------------------ foliage & snow

const LEAVES = [P.leafA, P.leafB, P.leafC, P.leafD];
export function leafCluster(
  k: Kit,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  n: number,
  seed: number,
  flowers?: readonly C[],
): void {
  const rn = rng(seed * 101 + 7);
  for (let i = 0; i < n; i++) {
    const a = rn() * Math.PI * 2;
    const rr = Math.sqrt(rn()) * r;
    const c = LEAVES[Math.floor(rn() * LEAVES.length)];
    k.leaf(
      cx + Math.cos(a) * rr,
      cy + (rn() - 0.3) * r * 0.6,
      cz + Math.sin(a) * rr,
      r * (0.7 + rn() * 0.5),
      rn() * 6.28,
      0.3 + rn() * 0.8,
      c,
    );
  }
  if (flowers) {
    const nf = Math.max(2, Math.floor(n / 3));
    for (let i = 0; i < nf; i++) {
      const a = rn() * Math.PI * 2;
      const rr = Math.sqrt(rn()) * r * 0.9;
      const fc = flowers[Math.floor(rn() * flowers.length)];
      k.blob(
        cx + Math.cos(a) * rr,
        cy + r * (0.3 + rn() * 0.4),
        cz + Math.sin(a) * rr,
        r * 0.16,
        r * 0.13,
        r * 0.16,
        fc,
        5,
        2,
        0.1,
        i,
      );
    }
  }
}
export function ivy(k: Kit, x: number, yTop: number, yBot: number, seed: number, z = 0.03, sway = 0.12): void {
  const rn = rng(seed * 17 + 3);
  let xx = x;
  for (let y = yTop; y > yBot; y -= 0.09 + rn() * 0.05) {
    xx += (rn() - 0.5) * sway;
    const c = LEAVES[Math.floor(rn() * LEAVES.length)];
    k.leaf(xx, y, z + rn() * 0.03, 0.13 + rn() * 0.06, (rn() - 0.5) * 2.4 + 0.0, 1.1 + rn() * 0.4, c, 0.8);
    if (rn() > 0.5)
      k.leaf(
        xx + (rn() - 0.5) * 0.14,
        y - 0.03,
        z + 0.02,
        0.11,
        (rn() - 0.5) * 3,
        1.0,
        LEAVES[(Math.floor(rn() * 4) + 1) % 4],
        0.8,
      );
  }
}
export function snowLump(
  k: Kit,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  seed = 0,
): void {
  k.blob(
    cx,
    cy,
    cz,
    rx,
    ry,
    rz,
    (x, y, z) =>
      mix(
        P.snowShade,
        P.snow,
        Math.min(1, 0.55 + noise3(x * 4, y * 4, z * 4, seed) * 0.7 + (Math.max(0, y - cy) / ry) * 0.25),
      ),
    7,
    3,
    0.12,
    seed,
  );
}

// ------------------------------------------------------------------ windows

export interface WinO {
  seed: number;
  trim: C;
  arch?: boolean;
  shutter?: C;
  box?: boolean;
  mull?: 'cross' | 'grid' | 'bars' | 'none';
  snow?: boolean;
  lit?: number;
  curtain?: C;
  sill?: boolean;
  round?: boolean;
  flowers?: readonly C[];
  frameW?: number;
}

/** A mullioned, amber-lit window. Frame is on z=0 plane of the wall, centre (cx, cy). */
export function windowAt(k: Kit, cx: number, cy: number, w: number, h: number, o: WinO): void {
  const lit = o.lit ?? 0.85 + hash3(Math.round(cx * 10), Math.round(cy * 10), o.seed, 1) * 0.25;
  const top = mul(P.glowTop, lit);
  const bot = mul(P.glowBot, lit);
  const fw = o.frameW ?? 0.065;
  const tf = timberFn(o.seed + 3, o.trim);
  const y0 = cy - h / 2;
  const y1 = cy + h / 2;
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const glowCol = (y: number): C => mix(bot, top, Math.min(1, Math.max(0, (y - y0) / h)));
  k.with('glow', () => {
    if (o.round) {
      const r = Math.min(w, h) / 2;
      const pts: [number, number, number][] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.012]);
      }
      k.poly(
        pts,
        pts.map((p) => glowCol(p[1])),
        pts.map(() => [0, 0, 1] as const),
      );
    } else if (o.arch) {
      const r = w / 2;
      const ys = y1 - r;
      const pts: [number, number, number][] = [
        [x0, y0, 0.012],
        [x1, y0, 0.012],
        [x1, ys, 0.012],
      ];
      for (let i = 1; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        pts.push([cx + Math.cos(a) * r, ys + Math.sin(a) * r, 0.012]);
      }
      pts.push([x0, ys, 0.012]);
      k.poly(
        pts,
        pts.map((p) => glowCol(p[1])),
        pts.map(() => [0, 0, 1] as const),
      );
    } else {
      const mid = (y0 + y1) / 2;
      k.quad(
        [x0, y0, 0.012],
        [x1, y0, 0.012],
        [x1, mid, 0.012],
        [x0, mid, 0.012],
        [bot, bot, glowCol(mid), glowCol(mid)],
      );
      k.quad(
        [x0, mid, 0.012],
        [x1, mid, 0.012],
        [x1, y1, 0.012],
        [x0, y1, 0.012],
        [glowCol(mid), glowCol(mid), top, top],
      );
    }
    if (o.curtain) {
      const cc = o.curtain;
      const ytop = o.arch ? y1 - w / 2 : y1;
      k.quad(
        [x0, ytop - h * 0.5, 0.016],
        [x0 + w * 0.22, ytop - h * 0.3, 0.016],
        [x0 + w * 0.22, ytop, 0.016],
        [x0, ytop, 0.016],
        [mul(cc, 0.8), cc, cc, cc],
      );
      k.quad(
        [x1 - w * 0.22, ytop - h * 0.3, 0.016],
        [x1, ytop - h * 0.5, 0.016],
        [x1, ytop, 0.016],
        [x1 - w * 0.22, ytop, 0.016],
        [cc, mul(cc, 0.8), cc, cc],
      );
    }
  });
  const d = 0.055;
  // frame
  if (o.round) {
    const r = Math.min(w, h) / 2;
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      k.at(
        cx + Math.cos(a) * r,
        cy + Math.sin(a) * r,
        0,
        0,
        () => k.box(-fw * 0.5, -0.1, 0, fw * 0.5, 0.1, d, tf, tf, 8),
        0,
        a,
      );
    }
  } else {
    k.box(x0 - fw, y0 - fw, 0, x0, o.arch ? y1 - w / 2 : y1 + fw, d, tf, tf, 8);
    k.box(x1, y0 - fw, 0, x1 + fw, o.arch ? y1 - w / 2 : y1 + fw, d, tf, tf, 8);
    k.box(x0 - fw, y0 - fw, 0, x1 + fw, y0, d, tf, tf, 8);
    if (o.arch) {
      const r = w / 2;
      const ys = y1 - r;
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * Math.PI;
        const arcLen = (Math.PI * (r + fw / 2)) / n + 0.01;
        k.at(
          cx + Math.cos(a) * (r + fw / 2),
          ys + Math.sin(a) * (r + fw / 2),
          0,
          0,
          () => k.box(-fw / 2, -arcLen / 2, 0, fw / 2, arcLen / 2, d, tf, tf, 8),
          0,
          a,
        );
      }
    } else {
      k.box(x0 - fw, y1, 0, x1 + fw, y1 + fw, d, tf, tf, 8);
    }
    const mull = o.mull ?? 'cross';
    const mw = 0.03;
    if (mull !== 'none') {
      const vy1 = o.arch ? y1 - w * 0.06 : y1;
      if (mull === 'bars') {
        for (const f of [-1, 0, 1])
          if (f === 0 || w > 0.5)
            k.box(cx + (f * w) / 4 - mw / 2, y0, 0, cx + (f * w) / 4 + mw / 2, vy1, d * 0.8, tf, tf, 8);
      } else {
        k.box(cx - mw / 2, y0, 0, cx + mw / 2, vy1, d * 0.8, tf, tf, 8);
        k.box(x0, cy - h * 0.1 - mw / 2, 0, x1, cy - h * 0.1 + mw / 2, d * 0.8, tf, tf, 8);
        if (mull === 'grid') {
          k.box(x0, cy + h * 0.2 - mw / 2, 0, x1, cy + h * 0.2 + mw / 2, d * 0.8, tf, tf, 8);
          k.box(cx - w / 4 - mw / 2, y0, 0, cx - w / 4 + mw / 2, vy1, d * 0.7, tf, tf, 8);
          k.box(cx + w / 4 - mw / 2, y0, 0, cx + w / 4 + mw / 2, vy1, d * 0.7, tf, tf, 8);
        }
      }
    }
    // sill and lintel
    if (o.sill !== false) {
      k.box(x0 - fw - 0.05, y0 - fw - 0.05, 0, x1 + fw + 0.05, y0 - fw + 0.01, 0.13, tf, mul(o.trim, 1.15), 8);
      if (!o.arch) k.box(x0 - fw - 0.04, y1 + fw, 0, x1 + fw + 0.04, y1 + fw + 0.07, 0.1, tf, tf, 8);
    }
    if (o.snow) {
      snowLump(k, cx, y0 - fw - 0.02, 0.07, w / 2 + fw + 0.02, 0.07, 0.09, o.seed);
      if (!o.arch) snowLump(k, cx, y1 + fw + 0.08, 0.05, w / 2 + fw, 0.06, 0.07, o.seed + 1);
    }
  }
  if (o.shutter && !o.round) {
    const sw = w * 0.46;
    const sf = timberFn(o.seed + 5, o.shutter);
    for (const side of [-1, 1]) {
      const sx = cx + side * (w / 2 + fw + sw / 2 + 0.02);
      const top2 = o.arch ? y1 - w * 0.2 : y1 + fw;
      k.box(sx - sw / 2, y0 - fw, 0, sx + sw / 2, top2, 0.04, sf, sf, 8);
      for (let s = 0; s < 4; s++) {
        const yy = y0 - fw + ((top2 - y0 + fw) * (s + 0.5)) / 4;
        k.box(
          sx - sw / 2 + 0.02,
          yy - 0.012,
          0.04,
          sx + sw / 2 - 0.02,
          yy + 0.012,
          0.052,
          mul(o.shutter, 0.7),
          mul(o.shutter, 0.8),
          8,
        );
      }
    }
  }
  if (o.box) {
    const bw = w + 0.12;
    const by = y0 - fw - 0.12;
    const bt = timberFn(o.seed + 9, P.timberLight);
    k.box(cx - bw / 2, by - 0.09, 0.02, cx + bw / 2, by + 0.07, 0.19, bt, P.soil, 8);
    const fl = o.flowers ?? [P.flowerRed, P.flowerCream, P.flowerGold];
    const nf = Math.max(3, Math.round(bw / 0.11));
    for (let i = 0; i < nf; i++) {
      const fx = cx - bw / 2 + 0.05 + ((bw - 0.1) * i) / (nf - 1);
      const hh = hash3(i, 3, o.seed, 4);
      k.blob(fx, by + 0.13 + hh * 0.05, 0.12 + (hh - 0.5) * 0.04, 0.045, 0.04, 0.045, fl[i % fl.length], 5, 2, 0.1, i);
      k.leaf(fx, by + 0.07, 0.17, 0.13, 0.0 + (hh - 0.5), 0.7, LEAVES[i % 4]);
      if (i % 2 === 0) k.leaf(fx + 0.03, by + 0.04, 0.2, 0.2 + hh * 0.1, (hh - 0.5) * 0.8, -1.3, LEAVES[(i + 1) % 4]);
    }
  }
}

// ------------------------------------------------------------------ doors

export interface DoorO {
  seed: number;
  col: C;
  trim: C;
  arch?: boolean;
  star?: boolean;
  glassTop?: boolean;
  steps?: number;
  stepW?: number;
  snow?: boolean;
  doubleLeaf?: boolean;
  h?: number;
}
/** Carved plank door on the wall plane z=0, standing at y0 (floor of the doorway). */
export function doorAt(k: Kit, cx: number, y0: number, w: number, o: DoorO): number {
  const h = o.h ?? 1.7;
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const r = o.arch ? w / 2 : 0;
  const ys = y0 + h - r;
  const df = mottle(o.col, o.seed, 0.08, 4, 0);
  const tf = timberFn(o.seed + 11, o.trim);
  // dark reveal
  k.face([x0 - 0.02, y0, 0.004], [w + 0.04, 0, 0], [0, h + 0.02 - r * 0, 0], mul(o.col, 0.3));
  // leaf as a polygon (arched or square), slightly proud
  const pts: [number, number, number][] = [
    [x0, y0, 0.03],
    [x1, y0, 0.03],
    [x1, ys, 0.03],
  ];
  if (o.arch)
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      pts.push([cx + Math.cos(a) * r, ys + Math.sin(a) * r, 0.03]);
    }
  else pts.push([x1, y0 + h, 0.03]);
  pts.push(o.arch ? [x0, ys, 0.03] : [x0, y0 + h, 0.03]);
  const dc = pts.map((p) => {
    const t = (p[1] - y0) / h;
    return mul(df(p[0], p[1], 0), 0.82 + t * 0.25);
  });
  k.poly(
    pts,
    dc,
    pts.map(() => [0, 0, 1] as const),
  );
  // plank grooves
  const n = Math.max(3, Math.round(w / 0.15));
  for (let i = 1; i < n; i++) {
    const gx = x0 + (w * i) / n;
    const gh = o.arch ? ys + Math.sqrt(Math.max(0, r * r - (gx - cx) ** 2)) : y0 + h;
    k.box(gx - 0.006, y0, 0.03, gx + 0.006, gh - 0.02, 0.036, mul(o.col, 0.45), mul(o.col, 0.45), 8);
  }
  // iron straps with brass studs
  for (const fy of [0.28, 0.72]) {
    const yy = y0 + h * fy;
    k.box(x0 + 0.01, yy - 0.04, 0.03, x1 - 0.01, yy + 0.04, 0.05, P.iron, P.iron, 8);
    k.with('brass', () => {
      for (let i = 0; i <= 4; i++)
        k.blob(x0 + 0.08 + ((w - 0.16) * i) / 4, yy, 0.055, 0.016, 0.016, 0.014, P.brass, 5, 2, 0, i);
    });
  }
  if (o.star) {
    const sy = y0 + h * 0.52;
    const sr = Math.min(0.17, w * 0.2);
    const pts2: [number, number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const rr = i % 2 === 0 ? sr : sr * 0.45;
      pts2.push([cx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 0.058]);
    }
    k.with('brass', () =>
      k.poly(
        pts2,
        [P.brass],
        pts2.map(() => [0, 0, 1] as const),
      ),
    );
  }
  if (o.glassTop) {
    const gy = y0 + h * 0.78;
    k.with('glow', () => {
      const gp: [number, number, number][] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        gp.push([cx + Math.cos(a) * w * 0.17, gy + Math.sin(a) * w * 0.17, 0.045]);
      }
      k.poly(
        gp,
        [mix(P.glowBot, P.glowTop, 0.3)],
        gp.map(() => [0, 0, 1] as const),
      );
    });
  }
  // knob / ring handle
  k.with('brass', () => {
    k.blob(cx + w * 0.3, y0 + h * 0.46, 0.075, 0.03, 0.03, 0.03, P.brass, 6, 3, 0, 1);
    k.blob(cx + w * 0.3, y0 + h * 0.46, 0.05, 0.05, 0.05, 0.008, P.brassDark, 8, 2, 0, 2);
  });
  // frame
  const fw = 0.1;
  k.box(x0 - fw, y0, 0, x0, o.arch ? ys : y0 + h + fw, 0.1, tf, tf, 8);
  k.box(x1, y0, 0, x1 + fw, o.arch ? ys : y0 + h + fw, 0.1, tf, tf, 8);
  if (o.arch) {
    const m = 9;
    for (let i = 0; i < m; i++) {
      const a = ((i + 0.5) / m) * Math.PI;
      const arc = (Math.PI * (r + fw / 2)) / m + 0.02;
      k.at(
        cx + Math.cos(a) * (r + fw / 2),
        ys + Math.sin(a) * (r + fw / 2),
        0,
        0,
        () => k.box(-fw / 2, -arc / 2, 0, fw / 2, arc / 2, 0.1, tf, tf, 8),
        0,
        a,
      );
    }
    // keystone
    k.box(cx - 0.06, ys + r + 0.0, 0, cx + 0.06, ys + r + fw + 0.04, 0.12, tf, mul(o.trim, 1.2), 8);
  } else {
    k.box(x0 - fw - 0.04, y0 + h, 0, x1 + fw + 0.04, y0 + h + fw + 0.04, 0.13, tf, tf, 8);
  }
  // step stones
  const ns = o.steps ?? 2;
  const sw = o.stepW ?? w + 0.5;
  for (let i = 0; i < ns; i++) {
    const hh = 0.1 * (ns - i);
    const dd = 0.12 + (i + 1) * 0.17;
    const sc = mul(mix(P.stoneA, P.stoneC, i / 2), 0.95 - i * 0.04);
    k.box(cx - sw / 2, 0, 0.0, cx + sw / 2, hh, dd, sc, mul(sc, 1.12), 8);
    if (o.snow) snowLump(k, cx, hh + 0.01, dd - 0.1, sw / 2 - 0.05, 0.04, 0.09, i + o.seed);
  }
  return ns * 0.17 + 0.12;
}

// ------------------------------------------------------------------ chimney

export function chimney(
  k: Kit,
  x: number,
  z: number,
  yBase: number,
  yTop: number,
  o: { seed: number; col?: C; lean?: number; pots?: number; snow?: boolean; w?: number; brick?: boolean },
): void {
  const rn = rng(o.seed * 13 + 1);
  const w = o.w ?? 0.5;
  const course = 0.17;
  const nC = Math.max(2, Math.round((yTop - yBase) / course));
  const pal = o.brick ? [P.brick, P.brickAlt, mul(P.brick, 1.12)] : [P.stoneA, P.stoneB, P.stoneC];
  let ox = 0;
  let oz = 0;
  const lean = o.lean ?? 0.012;
  for (let i = 0; i < nC; i++) {
    const y = yBase + i * course;
    const ww = w * (1 - (i / nC) * 0.1);
    ox += (rn() - 0.4) * lean * (i / nC + 0.3);
    oz += (rn() - 0.5) * lean * 0.5;
    const c = mul(pal[i % pal.length], 0.88 + rn() * 0.2);
    const rot = (rn() - 0.5) * 0.08 * (i / nC + 0.3);
    k.at(x + ox, y, z + oz, rot, () =>
      k.box(-ww / 2, 0, -ww * 0.45, ww / 2, course * 0.96, ww * 0.45, c, mul(c, 1.1), 8),
    );
  }
  const yc = yBase + nC * course;
  const capC = mul(P.stoneB, 0.9);
  k.at(x + ox, yc, z + oz, 0, () => {
    k.box(-w * 0.62, 0, -w * 0.55, w * 0.62, 0.07, w * 0.55, capC, mul(capC, 1.15), 8);
    k.box(-w * 0.5, 0.07, -w * 0.43, w * 0.5, 0.12, w * 0.43, mul(P.stoneA, 0.8), P.dark, 8);
    const np = o.pots ?? 1;
    for (let i = 0; i < np; i++) {
      const px = np === 1 ? 0 : (i - 0.5) * w * 0.5;
      k.tf(px, 0.12, 0);
      if (i === 0) k.flue(0.264);
      k.lathe(
        [
          [0.07, 0],
          [0.075, 0.12],
          [0.06, 0.2],
          [0.08, 0.24],
          [0.075, 0.26],
        ],
        8,
        mottle(hex(0xa8553a), o.seed + i, 0.1, 6, 0),
      );
      k.pop();
    }
    if (o.snow) snowLump(k, 0, 0.12, 0, w * 0.5, 0.06, w * 0.42, o.seed);
  });
}

// ------------------------------------------------------------------ lanterns, signs, emblems

export function lantern(k: Kit, x: number, y: number, z: number, s = 1, glowCol: C = P.glowBot): void {
  k.at(x, y, z, 0, () => {
    k.with('brass', () => {
      k.lathe(
        [
          [0.0, 0.0],
          [0.05 * s, 0.0],
          [0.052 * s, 0.03 * s],
          [0.02 * s, 0.04 * s],
        ],
        8,
        P.brass,
      );
      k.lathe(
        [
          [0.07 * s, 0.17 * s],
          [0.075 * s, 0.19 * s],
          [0.02 * s, 0.27 * s],
          [0.0, 0.28 * s],
        ],
        8,
        P.brassDark,
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        k.box(
          Math.cos(a) * 0.058 * s - 0.006 * s,
          0.03 * s,
          Math.sin(a) * 0.058 * s - 0.006 * s,
          Math.cos(a) * 0.058 * s + 0.006 * s,
          0.18 * s,
          Math.sin(a) * 0.058 * s + 0.006 * s,
          P.brassDark,
          P.brassDark,
          8,
        );
      }
    });
    k.with('glow', () =>
      k.lathe(
        [
          [0.048 * s, 0.035 * s],
          [0.058 * s, 0.1 * s],
          [0.052 * s, 0.17 * s],
        ],
        8,
        glowCol,
        false,
      ),
    );
  });
}
export function hangLantern(k: Kit, x: number, y: number, z: number, arm = 0.3, s = 1): void {
  // wall bracket along +z (frame: wall plane z=0), lantern hangs at its end
  k.with('brass', () => {
    k.box(x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, arm, P.brassDark, P.brassDark, 8);
    k.box(x - 0.012, y - 0.2 * s, z + arm - 0.01, x + 0.012, y, z + arm + 0.01, P.brassDark, P.brassDark, 8);
  });
  lantern(k, x, y - 0.2 * s - 0.27 * s, z + arm, s);
}

/** 3D emblem facing +z hanging from y. kind decides the shape. */
export function emblem(k: Kit, kind: string, x: number, y: number, z: number, seed = 0): void {
  k.at(x, y, z, 0.35, () => {
    switch (kind) {
      case 'cup': {
        k.lathe(
          [
            [0.0, 0],
            [0.07, 0],
            [0.12, 0.05],
            [0.14, 0.17],
            [0.12, 0.17],
          ],
          12,
          hex(0xefe8d8),
          false,
        );
        k.lathe(
          [
            [0.12, 0.17],
            [0.0, 0.14],
          ],
          12,
          hex(0x7a4a2c),
          false,
        );
        k.at(
          0.15,
          0.1,
          0,
          0,
          () =>
            k.lathe(
              [
                [0.04, 0],
                [0.04, 0.04],
              ],
              6,
              hex(0xefe8d8),
              false,
            ),
          0,
          Math.PI / 2,
        );
        k.box(0.12, 0.06, -0.015, 0.2, 0.14, 0.015, hex(0xefe8d8), hex(0xefe8d8), 8);
        break;
      }
      case 'gear': {
        k.at(
          0,
          0.18,
          0,
          0,
          () => {
            k.lathe(
              [
                [0.15, -0.025],
                [0.15, 0.025],
              ],
              14,
              P.iron,
              true,
            );
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              k.at(
                Math.cos(a) * 0.17,
                Math.sin(a) * 0.17,
                0,
                0,
                () => k.box(-0.035, -0.04, -0.03, 0.035, 0.04, 0.03, P.iron, P.iron, 8),
                0,
                a,
              );
            }
          },
          Math.PI / 2,
        );
        k.with('brass', () =>
          k.at(
            0,
            0.18,
            0.03,
            0,
            () =>
              k.lathe(
                [
                  [0.05, 0],
                  [0.04, 0.015],
                ],
                8,
                P.brass,
                true,
              ),
            Math.PI / 2,
          ),
        );
        break;
      }
      case 'apple': {
        k.blob(0, 0.13, 0, 0.14, 0.12, 0.14, mottle(P.berryLight, seed + 1, 0.15, 5), 9, 5, 0.04, 2);
        k.box(-0.008, 0.23, -0.008, 0.008, 0.31, 0.008, P.timber, P.timber, 8);
        k.leaf(0.01, 0.28, 0, 0.14, 0.9, 0.5, P.leafB, 0.7);
        break;
      }
      case 'bell': {
        k.with('brass', () => {
          k.lathe(
            [
              [0.15, 0],
              [0.13, 0.04],
              [0.09, 0.14],
              [0.07, 0.21],
              [0.03, 0.25],
              [0.0, 0.26],
            ],
            12,
            P.brass,
            false,
          );
          k.blob(0, 0.0, 0, 0.03, 0.03, 0.03, P.brassDark, 5, 2, 0, 3);
        });
        break;
      }
      case 'letter': {
        k.cbox(0, 0.1, 0, 0.3, 0.2, 0.04, hex(0xe8dcc0), hex(0xf4ead2));
        k.poly(
          [
            [-0.15, 0.2, 0.021],
            [0.15, 0.2, 0.021],
            [0, 0.09, 0.022],
          ],
          [hex(0xd8c8a4)],
          [
            [0, 0, 1],
            [0, 0, 1],
            [0, 0, 1],
          ],
        );
        k.blob(0, 0.1, 0.03, 0.035, 0.035, 0.012, P.berry, 6, 2, 0, 5);
        break;
      }
      case 'star': {
        const pts: [number, number, number][] = [];
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
          const rr = i % 2 === 0 ? 0.17 : 0.075;
          pts.push([Math.cos(a) * rr, 0.17 + Math.sin(a) * rr, 0.0]);
        }
        k.with('brass', () => {
          k.poly(
            pts,
            [P.brass],
            pts.map(() => [0, 0, 1] as const),
          );
          k.poly(
            [...pts].reverse(),
            [P.brassDark],
            pts.map(() => [0, 0, -1] as const),
          );
        });
        break;
      }
      case 'loaf': {
        k.blob(0, 0.08, 0, 0.17, 0.08, 0.09, mottle(hex(0xc88a3f), seed, 0.12, 6), 9, 4, 0.04, 4);
        for (let i = -1; i <= 1; i++)
          k.box(i * 0.07 - 0.012, 0.13, -0.04, i * 0.07 + 0.012, 0.155, 0.04, hex(0xe6bb70), hex(0xe6bb70), 8);
        break;
      }
      case 'book': {
        k.cbox(0, 0.1, 0, 0.22, 0.3, 0.05, hex(0x6b2a30), hex(0xe8dcc0));
        k.cbox(0, 0.1, 0.027, 0.17, 0.25, 0.006, hex(0xd0b274), hex(0xd0b274));
        break;
      }
      default: {
        k.blob(0, 0.1, 0, 0.1, 0.1, 0.1, P.brass, 7, 4, 0, 1);
      }
    }
  });
}
export function signBracket(k: Kit, x: number, y: number, kind: string, seed = 0, arm = 0.34): void {
  k.with('brass', () => {
    k.box(x - 0.018, y - 0.018, 0, x + 0.018, y + 0.018, arm, P.iron, P.iron, 8);
    k.box(x - 0.014, y - 0.2, 0.0, x + 0.014, y + 0.12, 0.03, P.iron, P.iron, 8);
    k.blob(x, y, arm, 0.035, 0.035, 0.035, P.brass, 6, 3, 0, 2);
  });
  k.box(x - 0.006, y - 0.12, arm - 0.02, x + 0.006, y, arm - 0.014, P.iron, P.iron, 8);
  emblem(k, kind, x, y - 0.4, arm - 0.02, seed);
}

// ------------------------------------------------------------------ wings (walls + tiled gable roofs)

export interface WallS {
  fn: ColFn;
  kind: 'plaster' | 'board' | 'stone';
  frame?: boolean;
  timber?: C;
  stone?: readonly C[];
}
export interface RoofS {
  kind: 'scallop' | 'slate' | 'shake';
  base: C;
  alt: C;
  moss?: C;
  tw: number;
  th: number;
  snow: number;
}
export interface WingO {
  x: number;
  z: number;
  y0: number;
  len: number;
  span: number;
  wallH: number;
  rise: number;
  rot90?: boolean;
  wall: WallS;
  roof: RoofS;
  over?: number;
  rake?: number;
  seed: number;
  trim: C;
  ends?: readonly [boolean, boolean];
  gableWindow?: WinO | null;
  bays?: number;
}
export interface WingInfo {
  bays: number;
  bayW: number;
  /** x centre of bay i in the wing frame */
  bayX: (i: number) => number;
  yE: number;
  yR: number;
}

export const plaster = (base: C, seed: number, grime = 0.18): ColFn => mottle(base, seed, 0.07, 1.8, grime);
export const boards = (base: C, seed: number): ColFn => {
  const m = mottle(base, seed, 0.1, 2, 0.15);
  return (x, y, z) => {
    const s = Math.floor((x + z) / 0.14);
    const k = 0.86 + hash3(s, 5, seed, 8) * 0.28;
    const c = m(x, y, z);
    return [c[0] * k, c[1] * k, c[2] * k];
  };
};

/**
 * Builds a gabled wing centred on (x,z). Local frame: x along the ridge, z across (front = +z). The optional detail
 * callback runs inside that frame so windows and doors can be placed on its four faces.
 */
export function wing(k: Kit, o: WingO, detail?: (info: WingInfo) => void): WingInfo {
  const L = o.len;
  const S = o.span;
  const over = o.over ?? 0.2;
  const rake = o.rake ?? 0.12;
  const yE = o.y0 + o.wallH;
  const yR = yE + o.rise;
  const half = S / 2;
  const bays = o.bays ?? Math.max(1, Math.round(L / 1.25));
  const bayW = L / bays;
  const info: WingInfo = { bays, bayW, bayX: (i) => -L / 2 + bayW * (i + 0.5), yE, yR };
  k.tf(o.x, 0, o.z, o.rot90 ? Math.PI / 2 : 0);
  // body
  const wallFn = o.wall.fn;
  k.box(-L / 2, o.y0, -half, L / 2, yE, half, wallFn, wallFn, 8 | 4);
  const ends = o.ends ?? [true, true];
  for (const [i, sgn] of [
    [0, -1],
    [1, 1],
  ] as const) {
    if (!ends[i]) continue;
    k.at((sgn * L) / 2, 0, 0, (sgn * Math.PI) / 2, () => {
      k.extrude(
        [
          [-half, yE],
          [half, yE],
          [0, yR],
        ],
        -0.25,
        0,
        wallFn,
        0.5,
      );
      if (o.wall.frame) {
        const tcol = o.wall.timber ?? P.timber;
        const f = timberFn(o.seed + 20 + i, tcol);
        const dd = 0.06;
        k.box(-half, yE - 0.07, 0, half, yE + 0.07, dd, f, f, 8);
        k.box(-0.055, yE, 0, 0.055, yR - 0.02, dd, f, f, 8);
        for (const sd of [-1, 1]) {
          const len = Math.hypot(half * 0.5, o.rise * 0.5);
          k.at(
            sd * half * 0.25,
            yE + o.rise * 0.25,
            0,
            0,
            () => k.box(-0.04, -len / 2, 0, 0.04, len / 2, dd - 0.01, f, f, 8),
            0,
            sd * Math.atan2(half * 0.5, o.rise * 0.5),
          );
        }
      }
      if (o.gableWindow) {
        const gw = o.gableWindow;
        const wy = yE + o.rise * 0.36;
        windowAt(k, 0, wy, Math.min(0.5, half * 0.5), Math.min(0.62, o.rise * 0.55), { ...gw, seed: gw.seed + i });
      }
    });
  }
  // roof
  const drop = (over * o.rise) / half;
  const a = o.rise + drop;
  const b = half + over;
  const Lv = Math.hypot(a, b);
  const lu = L + rake * 2;
  const rf = o.roof;
  const snow = rf.snow;
  k.tileRoof({
    O: [-L / 2 - rake, yE - drop, half + over],
    U: [1, 0, 0],
    V: [0, a / Lv, -b / Lv],
    lu,
    lv: Lv,
    kind: rf.kind,
    base: rf.base,
    alt: rf.alt,
    moss: rf.moss,
    tw: rf.tw,
    th: rf.th,
    seed: o.seed * 3 + 1,
    snow,
  });
  k.tileRoof({
    O: [L / 2 + rake, yE - drop, -half - over],
    U: [-1, 0, 0],
    V: [0, a / Lv, b / Lv],
    lu,
    lv: Lv,
    kind: rf.kind,
    base: rf.base,
    alt: rf.alt,
    moss: rf.moss,
    tw: rf.tw,
    th: rf.th,
    seed: o.seed * 3 + 2,
    snow,
  });
  // ridge roll
  const rc = mul(rf.base, 0.7);
  k.at(
    L / 2 + rake + 0.02,
    yR + 0.015,
    0,
    0,
    () =>
      k.lathe(
        [
          [0.075, 0],
          [0.085, 0.1],
          [0.085, lu - 0.1],
          [0.075, lu],
        ],
        7,
        mottle(rc, o.seed, 0.1, 4, 0),
      ),
    0,
    Math.PI / 2,
  );
  if (snow > 0) {
    const n = Math.max(2, Math.round(lu / 0.45));
    for (let i = 0; i < n; i++)
      snowLump(k, -L / 2 - rake + ((i + 0.5) * lu) / n, yR + 0.07, 0, (lu / n) * 0.62, 0.11, 0.16, i + o.seed);
  }
  // fascia, rake boards
  const fc = timberFn(o.seed + 31, o.trim);
  for (const sgn of [-1, 1]) {
    k.box(
      -L / 2 - rake,
      yE - drop - 0.09,
      sgn * (half + over) - 0.025,
      L / 2 + rake,
      yE - drop + 0.03,
      sgn * (half + over) + 0.025,
      fc,
      fc,
      8,
    );
    for (const sx of [-1, 1]) {
      k.at(
        sx * (L / 2 + rake),
        (yE - drop + yR) / 2 + 0.01,
        sgn * (b / 2),
        0,
        () => {
          k.box(-0.028, -0.07, -Lv / 2, 0.028, 0.07, Lv / 2, fc, fc, 8);
        },
        sgn * Math.atan2(a, b),
      );
    }
  }
  if (o.wall.kind === 'stone') {
    const qc = [P.stoneC, P.stoneA];
    const nq = Math.max(2, Math.floor(o.wallH / 0.3));
    const hh = o.wallH / nq - 0.025;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (let i = 0; i < nq; i++) {
          const c = mul(qc[i % 2], 0.95 + hash3(i, sx, sz, o.seed) * 0.15);
          const yy = o.y0 + i * (o.wallH / nq);
          const lx = i % 2 === 0 ? 0.4 : 0.22;
          const lz = i % 2 === 0 ? 0.22 : 0.4;
          const xa = sx > 0 ? L / 2 - lx : -L / 2;
          const za = sz > 0 ? half - lz : -half;
          k.box(xa, yy, za, xa + lx + (sx > 0 ? 0.04 : 0), yy + hh, za + lz + (sz > 0 ? 0.04 : 0), c, mul(c, 1.1), 8);
          if (sx < 0) k.box(xa - 0.04, yy, za, xa + 0.001, yy + hh, za + lz + (sz > 0 ? 0.04 : 0), c, c, 8 | 1);
          if (sz < 0) k.box(xa, yy, za - 0.04, xa + lx, yy + hh, za + 0.001, c, c, 8 | 16);
        }
  }
  if (detail) detail(info);
  k.pop();
  return info;
}

// ------------------------------------------------------------------ misc dressing

/** Rubble plinth around a rectangle, from y=0 to y1. */
export function plinth(
  k: Kit,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y1: number,
  seed: number,
  snow = false,
): void {
  const m = 0.045;
  k.box(x0 - m, 0, z0 - m, x1 + m, y1, z1 + m, hex(0x4a443d), hex(0x6d675d), 8);
  const so = { seed, depth: 0.05, rowH: 0.19 };
  k.at(0, 0, z1 + m, 0, () => stoneCourses(k, x0 - m, x1 + m, 0, y1, so));
  k.at(0, 0, z0 - m, Math.PI, () => stoneCourses(k, -(x1 + m), -(x0 - m), 0, y1, { ...so, seed: seed + 1 }));
  k.at(x1 + m, 0, 0, Math.PI / 2, () => stoneCourses(k, -(z1 + m), -(z0 - m), 0, y1, { ...so, seed: seed + 2 }));
  k.at(x0 - m, 0, 0, -Math.PI / 2, () => stoneCourses(k, z0 - m, z1 + m, 0, y1, { ...so, seed: seed + 3 }));
  if (snow) {
    const n = Math.round((x1 - x0) / 0.7);
    for (let i = 0; i < n; i++)
      snowLump(k, x0 + ((i + 0.5) * (x1 - x0)) / n, 0.09, z1 + m + 0.1, 0.4, 0.11, 0.15, seed + i);
  }
}
export function logPile(k: Kit, x: number, z: number, along: 'x' | 'z', seed: number, rows = 3, snow = false): void {
  const rn = rng(seed + 55);
  k.at(x, 0, z, along === 'z' ? 0 : Math.PI / 2, () => {
    for (let r = 0; r < rows; r++) {
      const n = rows - r;
      for (let i = 0; i < n; i++) {
        const cx = (i - (n - 1) / 2) * 0.15;
        const cy = 0.075 + r * 0.13;
        const len = 0.8 + rn() * 0.12;
        k.at(
          cx,
          cy,
          -len / 2,
          0,
          () => {
            k.lathe(
              [
                [0.072 + rn() * 0.01, 0],
                [0.072, len],
              ],
              7,
              (x, y, z) =>
                y > len - 0.01 || y < 0.01
                  ? hex(0xc9a074)
                  : mottle(P.timberLight, seed + i + r * 5, 0.14, 8, 0)(x, y, z),
              true,
            );
          },
          Math.PI / 2,
        );
      }
    }
    if (snow) snowLump(k, 0, rows * 0.13 + 0.04, 0, ((rows - 1) * 0.15) / 2 + 0.1, 0.06, 0.45, seed);
  });
}

export function flowerBed(k: Kit, x: number, z: number, w: number, seed: number, flowers: readonly C[], d = 0.3): void {
  const rn = rng(seed + 77);
  k.blob(x, 0.05, z, w / 2, 0.05, d / 2, mottle(P.soil, seed, 0.15, 5, 0), 8, 3, 0.1, seed);
  const n = Math.max(4, Math.round(w / 0.17));
  for (let i = 0; i < n; i++) {
    const fx = x - w / 2 + 0.08 + ((w - 0.16) * i) / (n - 1);
    const fz = z + (rn() - 0.5) * d * 0.5;
    const hh = 0.12 + rn() * 0.16;
    k.leaf(fx, 0.07, fz, 0.16 + rn() * 0.1, rn() * 6.28, 0.9, LEAVES[i % 4]);
    k.leaf(fx, 0.07, fz, 0.14, rn() * 6.28, 0.6, LEAVES[(i + 2) % 4]);
    k.blob(fx, 0.1 + hh, fz, 0.045, 0.038, 0.045, flowers[i % flowers.length], 5, 2, 0.12, i);
  }
}

export interface AwningO {
  seed: number;
  cols: readonly [C, C];
  depth: number;
  drop: number;
  snow?: boolean;
  poles?: boolean;
  scallop?: boolean;
}
/** Striped, scalloped cloth awning from the wall plane (z=0) at height yTop, falling to yTop-drop at z=depth. */
export function awning(k: Kit, x0: number, x1: number, yTop: number, o: AwningO): void {
  const n = Math.max(2, Math.round((x1 - x0) / 0.24));
  const sw = (x1 - x0) / n;
  const yb = yTop - o.drop;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * sw;
    const b = a + sw;
    const c = o.cols[i % 2];
    const ca = mul(c, 0.95 + hash3(i, 1, o.seed, 2) * 0.1);
    const mid = yTop - o.drop * 0.55;
    // two panels so the cloth sags a little
    k.quad(
      [a, yTop, 0.0],
      [b, yTop, 0.0],
      [b, mid - 0.02, o.depth * 0.55],
      [a, mid - 0.02, o.depth * 0.55],
      [mul(ca, 0.85), mul(ca, 0.85), ca, ca],
      [
        [0, 0.6, 0.8],
        [0, 0.6, 0.8],
        [0, 0.6, 0.8],
        [0, 0.6, 0.8],
      ],
    );
    k.quad(
      [a, mid - 0.02, o.depth * 0.55],
      [b, mid - 0.02, o.depth * 0.55],
      [b, yb, o.depth],
      [a, yb, o.depth],
      [ca, ca, mul(ca, 1.08), mul(ca, 1.08)],
      [
        [0, 0.8, 0.6],
        [0, 0.8, 0.6],
        [0, 0.8, 0.6],
        [0, 0.8, 0.6],
      ],
    );
    // scalloped valance
    const vd = 0.12;
    const pts: [number, number, number][] = [
      [a, yb, o.depth],
      [b, yb, o.depth],
    ];
    pts.push(
      [b - sw * 0.1, yb - vd * 0.55, o.depth + 0.01],
      [(a + b) / 2, yb - vd, o.depth + 0.015],
      [a + sw * 0.1, yb - vd * 0.55, o.depth + 0.01],
    );
    k.poly(
      pts,
      [mul(c, 0.92), mul(c, 0.92), mul(c, 0.78), mul(c, 0.7), mul(c, 0.78)],
      pts.map(() => [0, 0, 1] as const),
    );
  }
  const side = mul(o.cols[0], 0.7);
  for (const sx of [x0, x1]) {
    k.tri([sx, yTop, 0], [sx, yb, o.depth], [sx, yb, 0.0], side);
    k.tri([sx, yTop, 0], [sx, yb, 0.0], [sx, yb, o.depth], side);
  }
  if (o.poles !== false) {
    for (const sx of [x0 + 0.04, x1 - 0.04]) {
      k.box(sx - 0.02, 0, o.depth - 0.03, sx + 0.02, yb, o.depth + 0.01, P.timberDark, P.timberDark, 8);
      k.with('brass', () => k.blob(sx, yb + 0.02, o.depth - 0.01, 0.035, 0.035, 0.035, P.brass, 6, 3, 0, 1));
    }
  }
  if (o.snow) {
    snowLump(k, (x0 + x1) / 2, yTop - o.drop * 0.28, o.depth * 0.3, (x1 - x0) / 2 - 0.05, 0.05, o.depth * 0.32, o.seed);
  }
}

/** Three-sided bay window on the wall plane, centre cx, glazed between y0 and y0+h, projecting d. */
export function bayWindow(
  k: Kit,
  cx: number,
  y0: number,
  w: number,
  h: number,
  o: { seed: number; trim: C; roof: C; snow?: boolean; d?: number },
): void {
  const d = o.d ?? 0.32;
  const A: [number, number] = [cx - w / 2 - d, 0];
  const B: [number, number] = [cx - w / 2, d];
  const Cc: [number, number] = [cx + w / 2, d];
  const D: [number, number] = [cx + w / 2 + d, 0];
  const tf = timberFn(o.seed, o.trim);
  const y1 = y0 + h;
  const pts = [A, B, Cc, D];
  const ys = y0 - 0.38;
  // skirt panels
  for (let i = 0; i < 3; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    k.quad(
      [p[0], ys, p[1]],
      [q[0], ys, q[1]],
      [q[0], y0, q[1]],
      [p[0], y0, p[1]],
      [mul(P.stoneA, 0.8), mul(P.stoneA, 0.8), P.stoneC, P.stoneC],
    );
  }
  k.poly(
    [
      [A[0], ys, A[1]],
      [B[0], ys, B[1]],
      [Cc[0], ys, Cc[1]],
      [D[0], ys, D[1]],
    ],
    [P.stoneB],
    [
      [0, -1, 0],
      [0, -1, 0],
      [0, -1, 0],
      [0, -1, 0],
    ],
  );
  // glass
  k.with('glow', () => {
    for (let i = 0; i < 3; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const lit = 0.9 + hash3(i, 2, o.seed, 3) * 0.2;
      const bt = mul(P.glowBot, lit);
      const tp = mul(P.glowTop, lit);
      k.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [bt, bt, tp, tp]);
    }
  });
  // mullions
  for (let i = 0; i < 3; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    const mx = (p[0] + q[0]) / 2;
    const mz = (p[1] + q[1]) / 2;
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    k.at(mx, 0, mz, -ang, () => {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      k.box(-len / 2, y0 + h * 0.62, 0, len / 2, y0 + h * 0.62 + 0.03, 0.045, tf, tf, 8);
      k.box(-0.015, y0, 0, 0.015, y1, 0.04, tf, tf, 8);
    });
  }
  for (const p of pts) k.box(p[0] - 0.035, y0 - 0.04, p[1] - 0.035, p[0] + 0.035, y1 + 0.06, p[1] + 0.035, tf, tf, 8);
  // sill and head
  const head: [number, number, number][] = [
    [A[0] - 0.04, y1, A[1]],
    [B[0] - 0.02, y1, B[1] + 0.05],
    [Cc[0] + 0.02, y1, Cc[1] + 0.05],
    [D[0] + 0.04, y1, D[1]],
  ];
  k.poly(
    head.map((p) => [p[0], p[1], p[2]] as [number, number, number]),
    [o.trim],
    head.map(() => [0, -1, 0] as const),
  );
  // little roof: slope back to the wall
  const top = y1 + 0.06;
  const rise2 = 0.34;
  const rc = o.roof;
  k.quad(
    [B[0], top, B[1] + 0.05],
    [Cc[0], top, Cc[1] + 0.05],
    [Cc[0], top + rise2, 0],
    [B[0], top + rise2, 0],
    [rc, rc, mul(rc, 1.1), mul(rc, 1.1)],
    [
      [0, 0.8, 0.6],
      [0, 0.8, 0.6],
      [0, 0.8, 0.6],
      [0, 0.8, 0.6],
    ],
  );
  k.tri([A[0] - 0.04, top, 0], [B[0], top, B[1] + 0.05], [B[0], top + rise2, 0], mul(rc, 0.85));
  k.tri([Cc[0], top, Cc[1] + 0.05], [D[0] + 0.04, top, 0], [Cc[0], top + rise2, 0], mul(rc, 0.75));
  k.quad([A[0] - 0.04, top, 0], [B[0], top + 0.0, 0], [B[0], top + rise2, 0], [A[0] - 0.04, top, 0.0], mul(rc, 0.7));
  if (o.snow) snowLump(k, cx, top + 0.2, 0.17, w / 2 + 0.1, 0.07, 0.2, o.seed);
}

/** Octagonal cupola/turret with a bell inside open louvres and a scalloped cone cap. */
export function cupola(
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  o: { seed: number; wall: C; roof: C; roofAlt: C; snow?: boolean; bell?: boolean; clock?: boolean; capH?: number },
): void {
  const capH = o.capH ?? r * 2.0;
  k.at(x, y, z, 0, () => {
    const wf = mottle(o.wall, o.seed, 0.08, 3, 0.1);
    k.lathe(
      [
        [r * 1.12, 0],
        [r * 1.12, 0.07],
        [r, 0.07],
        [r, h],
        [r * 1.15, h],
        [r * 1.15, h + 0.07],
      ],
      8,
      wf,
      true,
      false,
      Math.PI / 8,
    );
    // dark openings and posts
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      k.at(0, 0, 0, -a + Math.PI / 2, () => {
        const wz = r * 0.924;
        const op = r * 0.5;
        k.box(-op, h * 0.25, wz - 0.01, op, h * 0.9, wz + 0.02, P.dark, P.dark, 8);
        k.box(-op - 0.04, h * 0.2, wz, -op, h * 0.92, wz + 0.04, P.timberDark, P.timberDark, 8);
        k.box(op, h * 0.2, wz, op + 0.04, h * 0.92, wz + 0.04, P.timberDark, P.timberDark, 8);
        k.box(-op - 0.04, h * 0.9, wz, op + 0.04, h * 0.95, wz + 0.05, P.timberDark, P.timberDark, 8);
        if (o.clock && i === 0) {
          k.with('glow', () => {
            const pts: [number, number, number][] = [];
            for (let j = 0; j < 12; j++)
              pts.push([
                Math.cos((j / 12) * 6.283) * op * 0.82,
                h * 0.55 + Math.sin((j / 12) * 6.283) * op * 0.82,
                wz + 0.05,
              ]);
            k.poly(
              pts,
              [hex(0xf7e6b6)],
              pts.map(() => [0, 0, 1] as const),
            );
          });
          k.with('brass', () => {
            k.box(-0.01, h * 0.55, wz + 0.052, 0.01, h * 0.55 + op * 0.6, wz + 0.058, P.brassDark, P.brassDark, 8);
            k.box(0, h * 0.55 - 0.01, wz + 0.052, op * 0.45, h * 0.55 + 0.01, wz + 0.058, P.brassDark, P.brassDark, 8);
          });
        }
      });
    }
    if (o.bell !== false)
      k.with('brass', () =>
        k.at(0, h * 0.35, 0, 0, () =>
          k.lathe(
            [
              [0.13, 0],
              [0.11, 0.05],
              [0.08, 0.16],
              [0.05, 0.24],
              [0.0, 0.26],
            ],
            10,
            P.brass,
            false,
          ),
        ),
      );
    const rf = mottle(o.roof, o.seed + 4, 0.14, 7, 0);
    k.lathe(
      [
        [r * 1.25, h + 0.07],
        [r * 1.12, h + capH * 0.2],
        [r * 0.6, h + capH * 0.62],
        [r * 0.22, h + capH * 0.92],
        [0.0, h + capH],
      ],
      8,
      rf,
      true,
      false,
      Math.PI / 8,
    );
    k.with('brass', () => {
      k.box(-0.012, h + capH - 0.02, -0.012, 0.012, h + capH + 0.2, 0.012, P.brass, P.brass, 8);
      k.blob(0, h + capH + 0.22, 0, 0.04, 0.04, 0.04, P.brass, 6, 3, 0, 2);
    });
    if (o.snow) snowLump(k, 0, h + capH * 0.62, 0, r * 0.55, capH * 0.18, r * 0.55, o.seed);
  });
}
