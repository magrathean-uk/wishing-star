// Palm, banana, blocky oak, burnt tree, thorn bush, stump and fallen gum.
import { barkPaint, litter, roots, type Pal } from './broadleaf.ts';
import {
  add,
  bake,
  bead,
  blob,
  clamp,
  cross,
  curve,
  dot,
  facet,
  fbm,
  flat,
  hash2,
  hex,
  type Kit,
  lerp,
  leaf,
  mix,
  mosaicBox,
  norm,
  type Part,
  perp,
  type RGB,
  scl,
  smooth,
  snowed,
  sub,
  tube,
  type Vec,
} from './kit.ts';

const VAR_H = [0.5, 0.1, 1.0, 0.7, 0.3];

// ---------------------------------------------------------------- palm
export function makePalm(k: Kit, v: number): void {
  const rng = k.rng;
  const H = lerp(3.4, 4.4, VAR_H[v]);
  const lean = [0.35, 0.6, 0.2, -0.55, 0.45][v];
  const leanAz = v * 1.7;
  const lx = Math.cos(leanAz) * lean;
  const lz = Math.sin(leanAz) * lean;
  const ctrl: Vec[] = [
    [0, -0.06, 0],
    [lx * 0.15, H * 0.3, lz * 0.15],
    [lx * 0.5, H * 0.65, lz * 0.5],
    [lx, H, lz],
  ];
  const path = curve(ctrl, 24);
  const bark = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
    const ring = Math.sin(y * 34);
    let c = mix(hex(0x8d7b5e), hex(0x5e4f3a), smooth(-0.2, 0.9, ring) * 0.7);
    c = mix(c, hex(0xaa9878), smooth(0.2, 1, fbm(x * 8, y * 2, z * 8)) * 0.4);
    if (k.winter) c = snowed(c, x, y, z, ny, 0.5);
    return bake(c, nx, ny, nz, 0.65 + 0.35 * smooth(0, 1.2, y));
  };
  const radii = path.map((_q, i) => {
    const u = i / (path.length - 1);
    const swell = 1 + 0.8 * (1 - u) ** 7;
    return 0.13 * lerp(1, 0.72, u) * swell * (1 + 0.07 * Math.sin(i * 2.1 * 1.7));
  });
  tube(k.solid, path, radii, bark, { sides: 7, ridge: 0.05, seed: v });
  // root bulb and a few surface roots
  roots(k, 5, 0.14, bark);
  const top: Vec = [lx, H, lz];
  const pal = { shade: hex(0x2c5a2c), mid: hex(0x4b8638), light: hex(0x8db44e), tip: hex(0xb2c868) };
  const nF = 11;
  for (let i = 0; i < nF; i++) {
    const az = (i / nF) * 6.2832 + rng() * 0.4;
    const out: Vec = [Math.cos(az), 0, Math.sin(az)];
    const L = 1.45 + rng() * 0.35;
    const rise = i % 3 === 0 ? 0.85 : 0.35 + rng() * 0.3;
    const cs: Vec[] = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      cs.push([
        top[0] + out[0] * L * t,
        top[1] + 0.12 + rise * L * Math.sin(Math.PI * t * 0.85) * 0.55 - L * 0.42 * t ** 2,
        top[2] + out[2] * L * t,
      ]);
    }
    const side: Vec = [-out[2], 0, out[0]];
    const rach = curve(cs, k.solid.compact ? 8 : 10);
    tube(
      k.solid,
      rach,
      rach.map((_q, j) => 0.028 * (1 - j / rach.length) + 0.004),
      flat(hex(0x7d8c42)),
      { sides: 3, tip: true },
    );
    const stations = k.solid.compact ? 17 : 21;
    for (let j = 0; j < stations; j++) {
      const t = 0.08 + (0.92 * j) / stations;
      // Between the path points, or the leaflets bunch up and leave the stalk bare.
      const f = t * (rach.length - 1);
      const idx = Math.min(rach.length - 2, Math.floor(f));
      const tan = norm(sub(rach[idx + 1], rach[idx]));
      const q = add(rach[idx], scl(sub(rach[idx + 1], rach[idx]), f - idx));
      const ll = 0.64 * Math.sin(Math.PI * (0.16 + 0.76 * t)) + 0.08;
      for (const sg of [-1, 1]) {
        const d = norm(add(add(scl(tan, 0.5 + 0.5 * t), scl(side, 0.9 * sg)), [0, -0.3 - t * 0.3, 0]));
        const tone = clamp(0.3 + 0.5 * (1 - t) + (rng() - 0.5) * 0.3);
        leaf(
          k.solid,
          q,
          d,
          norm(add(tan, scl(d, -dot(tan, d)))),
          ll,
          0.11,
          mix(pal.shade, pal.mid, tone),
          mix(pal.mid, pal.tip, t * (sg > 0 ? 1 : 0.7)),
          { hint: norm([side[0] * sg * 0.25, 0.85, side[2] * sg * 0.25 + 0.2]), droop: 0.07, fold: 0.18 },
          0.75 + 0.25 * t,
          k.winter ? 0.2 : 0,
        );
      }
    }
  }
  // heart bud, coconuts
  blob(k.solid, top[0], top[1] + 0.1, top[2], 0.12, 0.16, 0.12, flat(hex(0x7a8c3e)), { detail: 1, bump: 0.15 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4;
    bead(
      k.gloss,
      [top[0] + Math.cos(a) * 0.13, top[1] - 0.08 - (i % 2) * 0.05, top[2] + Math.sin(a) * 0.13],
      0.075,
      hex(0x4e3520),
      1,
      0.4,
    );
  }
  litter(k, 0.14, { shade: hex(0x6a5a2a), mid: hex(0x8a7a3a), light: hex(0xa8984a), accent: hex(0x9a8030) }, 8);
  k.fitHeight(lerp(3.4, 4.5, VAR_H[v]), 0);
}

// ---------------------------------------------------------------- banana
const MIDRIB = hex(0xb4c872);

/** A triangle whose front is the upper face, so a double-sided leaf is lit from above. */
function upTri(p: Part, a: number, b: number, c: number): void {
  const q = p.pos;
  const ux = q[b * 3] - q[a * 3];
  const uz = q[b * 3 + 2] - q[a * 3 + 2];
  const vx = q[c * 3] - q[a * 3];
  const vz = q[c * 3 + 2] - q[a * 3 + 2];
  if (uz * vx - ux * vz >= 0) p.tri(a, b, c);
  else p.tri(a, c, b);
}

/** One broad folded blade along a path: two halves raised from a pale midrib, round tipped and torn. */
function bananaBlade(
  k: Kit,
  pts: Vec[],
  side: Vec,
  half: number,
  base: RGB,
  tip: RGB,
  tears: Set<string>,
  ao: number,
): void {
  const p = k.solid;
  const n = pts.length - 1;
  const snow = k.winter ? 0.2 : 0;
  const tans = pts.map((_q, i) => norm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])));
  const ups = tans.map((t): Vec => {
    const u = norm(cross(t, side));
    return u[1] < 0 ? scl(u, -1) : u;
  });
  const sides = tans.map((t) => norm(sub(side, scl(t, dot(side, t)))));
  const wid = (i: number): number => {
    const t = i / n;
    const end = t > 0.62 ? Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.385) ** 2)) : 1;
    return half * (0.3 + 0.7 * smooth(0, 0.3, t)) * end;
  };
  const paint = (i: number, q: Vec, nn: Vec, c: RGB): number => {
    const lit = snow > 0 ? snowed(c, q[0], q[1], q[2], nn[1], snow) : c;
    return p.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], bake(lit, nn[0], nn[1], nn[2], ao * (i % 2 ? 0.93 : 1.03)));
  };
  /** Midrib, half way and edge vertices on one side of one station; `gap` slides them along the leaf. */
  const row = (i: number, sg: number, gap: number): number[] => {
    const q = pts[i];
    const w = wid(i);
    const s = scl(sides[i], sg);
    const colour = mix(base, tip, i / n);
    const wave = 0.035 * Math.sin(i * 2.3 + sg);
    return [
      [0, 0, 0.93],
      [0.56, 0.27, 1],
      [1, 0.3 + wave, 1.14],
    ].map(([across, lift, light]) => {
      const at = add(
        add(q, scl(s, w * across)),
        add(scl(ups[i], half * lift * (w / half)), scl(tans[i], gap * across)),
      );
      const nn = norm(add(ups[i], scl(s, 0.15 - across * 0.45)));
      return paint(i, at, nn, scl3(colour, light));
    });
  };
  for (const sg of [-1, 1]) {
    let prev = row(0, sg, 0);
    for (let i = 1; i <= n; i++) {
      const torn = tears.has(`${i}:${sg}`);
      const cur = row(i, sg, torn ? -0.055 : 0);
      for (let c = 0; c < 2; c++) {
        upTri(p, prev[c], prev[c + 1], cur[c + 1]);
        upTri(p, prev[c], cur[c + 1], cur[c]);
      }
      prev = torn ? row(i, sg, 0.055) : cur;
    }
  }
  // the midrib stands a little proud of both halves
  let last: number[] = [];
  for (let i = 0; i <= n; i++) {
    const r = 0.026 * (1 - (i / n) * 0.8);
    const cur = [-1, 1].map((sg) =>
      paint(i, add(add(pts[i], scl(sides[i], r * sg)), scl(ups[i], 0.014)), ups[i], MIDRIB),
    );
    if (i > 0) {
      upTri(p, last[0], last[1], cur[1]);
      upTri(p, last[0], cur[1], cur[0]);
    }
    last = cur;
  }
}
const scl3 = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];

/** A leaf from the crown: a short stalk, then a blade that rises and arches over. */
function bananaLeaf(k: Kit, from: Vec, az: number, rise: number, fall: number, L: number, age: number): void {
  const rng = k.rng;
  const out: Vec = [Math.cos(az), 0, Math.sin(az)];
  const n = k.solid.compact ? 7 : 9;
  const stalk = 0.2 * L;
  let q = add(from, [out[0] * Math.cos(rise) * stalk, Math.sin(rise) * stalk, out[2] * Math.cos(rise) * stalk]);
  tube(k.solid, [from, q], [0.04, 0.024], flat(hex(0x8ea64a), 0.92, k.winter ? 0.3 : 0), { sides: 3 });
  const pts: Vec[] = [q];
  for (let i = 1; i <= n; i++) {
    const t = (i - 0.5) / n;
    const e = rise - fall * t ** 1.5;
    const step = L / n;
    q = add(q, [out[0] * Math.cos(e) * step, Math.sin(e) * step, out[2] * Math.cos(e) * step]);
    pts.push(q);
  }
  // wind splits, never the same on both edges
  const tears = new Set<string>();
  const splits = 1 + Math.floor(rng() * 2 + age * 2);
  for (let i = 0; i < splits; i++) {
    tears.add(`${2 + Math.floor(rng() * (n - 3))}:${rng() < 0.5 ? -1 : 1}`);
  }
  const tone = rng();
  const young = mix(hex(0x4f9438), hex(0x71ac3e), tone);
  const old = mix(hex(0x2c682c), hex(0x66862e), tone);
  const base = mix(young, old, age);
  // Turn the blade a little about its stalk, so no two catch the light alike.
  const roll = (rng() - 0.5) * 0.7;
  bananaBlade(
    k,
    pts,
    norm([-out[2], roll, out[0]]),
    L * (0.19 + rng() * 0.04),
    base,
    mix(base, hex(0x9cc456), 0.45),
    tears,
    0.86 + 0.18 * (1 - age),
  );
}

/** Hands of upturned fingers on a hanging stalk, with the purple flower below. */
function bananaBunch(k: Kit, top: Vec, az: number): void {
  const out: Vec = [Math.cos(az), 0, Math.sin(az)];
  const at = (r: number, y: number): Vec => add(top, [out[0] * r, y, out[2] * r]);
  const stalk = curve([at(0.05, -0.05), at(0.34, 0.06), at(0.52, -0.22), at(0.55, -0.6), at(0.55, -0.98)], 12);
  tube(
    k.solid,
    stalk,
    stalk.map((_q, i) => 0.042 - i * 0.0018),
    flat(hex(0x6c8a34)),
    { sides: 4 },
  );
  const hands = 4;
  for (let h = 0; h < hands; h++) {
    const c = stalk[6 + h * 2 - (h === hands - 1 ? 1 : 0)];
    const fingers = h === hands - 1 ? 5 : 7;
    const size = 1 - h * 0.09;
    for (let f = 0; f < fingers; f++) {
      const a = (f / fingers) * 6.2832 + h * 0.7;
      const d: Vec = [Math.cos(a), 0, Math.sin(a)];
      const elbow = add(c, [d[0] * 0.14 * size, -0.07 * size, d[2] * 0.14 * size]);
      const end = add(c, [d[0] * 0.19 * size, 0.09 * size, d[2] * 0.19 * size]);
      const ripe = mix(hex(0xecc634), hex(0xb4bc3c), h / hands + (f % 2) * 0.12);
      tube(k.gloss, [c, elbow, end], [0.022, 0.047 * size, 0.012], flat(ripe, 1), { sides: 4, tip: true });
    }
  }
  const end = stalk[stalk.length - 1];
  tube(
    k.solid,
    [end, add(end, [0, -0.08, 0]), add(end, [0, -0.17, 0]), add(end, [0, -0.27, 0])],
    [0.03, 0.09, 0.072, 0.006],
    flat(hex(0x6e2448), 0.98),
    { sides: 6 },
  );
}

export function makeBanana(k: Kit, v: number, picked = false): void {
  const rng = k.rng;
  const H = lerp(3.0, 3.7, VAR_H[v]);
  const nStem = v === 2 ? 2 : v === 4 ? 4 : 3;
  let fruit: { top: Vec; az: number } | undefined;
  for (let s = 0; s < nStem; s++) {
    const a = s * 2.4 + v;
    const off: Vec = s === 0 ? [0, 0, 0] : [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32];
    const h = H * (s === 0 ? 0.62 : 0.4 + rng() * 0.14);
    const lean = s === 0 ? 0.12 : 0.24;
    const ctrl: Vec[] = [
      [off[0], -0.04, off[2]],
      [off[0] + Math.cos(a) * lean * 0.35, h * 0.5, off[2] + Math.sin(a) * lean * 0.35],
      [off[0] + Math.cos(a) * lean, h, off[2] + Math.sin(a) * lean],
    ];
    const smoothPath = curve(ctrl, 24);
    // Pairs of points close together make the ringed scars of old leaf sheaths.
    const nodes = [0, 3, 4, 8, 9, 13, 14, 18, 19, 24];
    const path = nodes.map((i) => smoothPath[i]);
    const lips = [4, 9, 14, 19].map((i) => smoothPath[i][1]);
    const girth = s === 0 ? 0.155 : 0.12;
    const stemP = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
      const streak = fbm(x * 12, y * 1.5, z * 12);
      let c = mix(hex(0x6f8a3a), hex(0xa4b254), smooth(-0.3, 0.8, streak));
      c = mix(c, hex(0x7a5c34), smooth(0.25, 0.75, fbm(x * 7 + s, y * 3, z * 7)) * 0.65);
      if (y < 0.6) c = mix(c, hex(0x5e4e2c), 0.6 * (1 - y / 0.6));
      if (lips.some((l) => Math.abs(y - l) < 0.035)) c = mix(c, hex(0x4a3a20), 0.7);
      return bake(k.winter ? snowed(c, x, y, z, ny, 0.5) : c, nx, ny, nz, 0.72 + 0.28 * smooth(0, 1, y));
    };
    tube(
      k.solid,
      path,
      path.map((_q, i) => girth * lerp(1.2, 0.56, nodes[i] / 24) * (lips.includes(path[i][1]) ? 1.14 : 1)),
      stemP,
      { sides: 8, ridge: 0.05, seed: s },
    );
    const top = path[path.length - 1];
    const bunchAz = a + 0.9;
    // A crowded clump carries fewer leaves on each side stem.
    const nL = s === 0 ? 6 : nStem === 4 ? 4 : 5;
    for (let l = 0; l < nL; l++) {
      // The fruiting stem leaves a gap in its crown for the bunch.
      const az = s === 0 ? bunchAz + 0.75 + (l / (nL - 1)) * 4.8 + rng() * 0.2 : a + (l / nL) * 6.2832 + rng() * 0.5;
      const age = ((l * 2) % nL) / (nL - 1);
      const size = (s === 0 ? 1.45 : 1.15) + rng() * 0.3;
      bananaLeaf(k, add(top, [0, -age * 0.22, 0]), az, 1.25 - age * 0.85, 2.4 - age * 0.55, size, age);
    }
    // the youngest leaf, still rolled, stands straight up
    const spear: Vec = [top[0] + Math.cos(a) * 0.1, top[1] + 0.75, top[2] + Math.sin(a) * 0.1];
    tube(
      k.solid,
      [top, mixVec(top, spear, 0.5), spear],
      [0.05, 0.055, 0.006],
      flat(hex(0x8fbc4a), 1, k.winter ? 0.3 : 0),
      { sides: 5, tip: true },
    );
    if (s === 0) fruit = { top, az: bunchAz };
  }
  // Drawn after the plant, without random numbers, so a picked plant keeps its shape.
  if (!picked && fruit) bananaBunch(k, fruit.top, fruit.az);
  roots(k, 4, 0.12, flat(hex(0x6a5a34)));
  litter(k, 0.15, { shade: hex(0x5a5a2a), mid: hex(0x8a8a3a), light: hex(0xa8a84a), accent: hex(0x9a8a30) }, 6);
  k.fitHeight(lerp(3.0, 3.9, VAR_H[v]), 0);
}
const mixVec = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------- block oak
export function makeBlockOak(k: Kit, v: number): void {
  const rng = k.rng;
  const layers = v === 2 || v === 3 ? 4 : 3;
  const cell = 0.64;
  const trunkH = 2.0;
  const bark = (face: number, i: number, j: number, x: number, y: number, z: number): RGB => {
    const h = hash2(i + face * 7, j, Math.floor(y * 4));
    const stripe = Math.abs(fbm(x * 14, y * 2, z * 14)) > 0.4;
    const c = mix(hex(0x5a4128), hex(0x3d2b1b), stripe ? 0.8 : h * 0.5);
    return bake(
      face === 2 && k.winter ? hex(0xe8eef5) : c,
      face === 0 ? 1 : face === 1 ? -1 : 0,
      face === 2 ? 1 : 0,
      face === 4 ? 1 : face === 5 ? -1 : 0,
      0.95,
    );
  };
  const normals: Vec[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const bakeFace = (base: RGB, face: number, ao: number): RGB =>
    bake(base, normals[face][0], normals[face][1], normals[face][2], ao);
  void bark;
  const trunkCol = (face: number, i: number, j: number, x: number, y: number, z: number): RGB => {
    const h = hash2(i + face * 7, j, Math.floor(y * 3));
    const stripe = Math.abs(fbm(x * 14, y * 2, z * 14)) > 0.42;
    let c = mix(hex(0x6a4c2e), hex(0x432f1d), stripe ? 0.85 : h * 0.55);
    if (face === 2) c = k.winter ? hex(0xe8eef5) : hex(0x8a6a44);
    return bakeFace(c, face, 0.7 + 0.3 * smooth(0, 1.2, y));
  };
  // trunk: three stacked sections, slightly tapering
  for (let i = 0; i < 3; i++) {
    const w = 0.52 - i * 0.03;
    mosaicBox(
      k.solid,
      [0, (trunkH / 3) * (i + 0.5), 0],
      [w, trunkH / 3, w],
      2,
      trunkCol,
      i < 2 ? [false, false, true, true, false, false] : [],
    );
  }
  // blocky root toes
  for (let i = 0; i < 4; i++) {
    const a = i * 1.5708 + 0.78;
    const o: Vec = [Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3];
    mosaicBox(k.solid, o, [0.24, 0.2, 0.24], 1, trunkCol);
  }
  // crown from stacked layers of cubes
  const cells = new Set<string>();
  const key = (i: number, l: number, j: number): string => `${i},${l},${j}`;
  for (let l = 0; l < layers; l++) {
    const top = l === layers - 1;
    const reach = top ? 1 : l === 0 ? 1.4 : 2;
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const dd = Math.hypot(i, j);
        if (dd > reach + 0.15 + (l === 0 ? 0 : 0.0)) continue;
        if (top && Math.abs(i) + Math.abs(j) > 1) continue;
        if (!top && dd > 2.0 && rng() < 0.55) continue;
        if (l > 0 && dd > 1.4 && rng() < 0.18) continue;
        // lean the crown a bit with the variant
        const si = v === 3 && l >= 2 ? i + 1 : i;
        cells.add(key(si, l, j));
      }
    }
  }
  const half = cell / 2;
  const leafCols = [hex(0x2f5a26), hex(0x3f7030), hex(0x4f8238), hex(0x2a4e22), hex(0x6a9a3e)];
  for (const kk of cells) {
    const [i, l, j] = kk.split(',').map(Number);
    const exposed = (di: number, dl: number, dj: number): boolean => !cells.has(key(i + di, l + dl, j + dj));
    const skip = [
      !exposed(1, 0, 0),
      !exposed(-1, 0, 0),
      !exposed(0, 1, 0),
      !exposed(0, -1, 0),
      !exposed(0, 0, 1),
      !exposed(0, 0, -1),
    ];
    const cx = i * cell;
    const cy = trunkH + l * cell + half;
    const cz = j * cell;
    const leafColour = (face: number, a: number, b: number, x: number, y: number, z: number): RGB => {
      const h = hash2(a + i * 5 + face, b + j * 3, l * 7 + 11);
      let c = leafCols[Math.floor(h * leafCols.length)];
      if (hash2(a, b, i + j + l) > 0.86) c = mix(c, hex(0xc79a2c), 0.5);
      if (face === 2 && k.winter) c = mix(c, hex(0xe8eef5), hash2(a, b, l + 3) > 0.2 ? 0.92 : 0.4);
      const depth = 0.6 + 0.4 * smooth(0, 3, y - trunkH) * (face === 3 ? 0.7 : 1);
      return bakeFace(c, face, depth * (0.9 + 0.1 * fbm(x * 3, y * 3, z * 3)));
    };
    mosaicBox(k.solid, [cx, cy, cz], [cell, cell, cell], 2, leafColour, skip);
  }
  k.env = trunkH + layers * cell;
  litter(k, 0.3, { shade: hex(0x3a4a20), mid: hex(0x4f7a2e), light: hex(0x6a9a3e), accent: hex(0xc79a2c) }, 8);
  void perp;
  void bead;
  void facet;
  void blob;
  void roots;
  void barkPaint;
  void ({} as Pal);
}

// ---------------------------------------------------------------- burnt tree
export function makeBurnt(k: Kit, v: number): void {
  const rng = k.rng;
  const H = lerp(3.0, 3.8, VAR_H[v]);
  const char = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
    const crack = Math.abs(fbm(x * 11, y * 4, z * 11));
    let c = mix(hex(0x1c1816), hex(0x3a322c), smooth(0.2, 0.9, crack));
    if (crack < 0.07) c = mix(c, hex(0x7a2a12), 0.6);
    if (k.winter) c = snowed(c, x, y, z, ny, 0.45);
    return bake(c, nx, ny, nz, 0.7 + 0.3 * smooth(0, 1.3, y));
  };
  const lean: Vec = [Math.cos(v * 2.2) * 0.22, 0, Math.sin(v * 2.2) * 0.22];
  const path = curve(
    [
      [0, -0.05, 0],
      [lean[0] * 0.3, H * 0.35, lean[2] * 0.3],
      [lean[0] * 0.8, H * 0.75, lean[2] * 0.8],
      [lean[0], H, lean[2]],
    ],
    12,
  );
  tube(
    k.solid,
    path,
    path.map((_q, i) => 0.22 * lerp(1, 0.55, i / 12) * (1 + 0.8 * (1 - i / 12) ** 6)),
    char,
    { sides: 8, ridge: 0.28, seed: v },
  );
  roots(k, 6, 0.22, char);
  // jagged broken crown
  const top: Vec = path[path.length - 1];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rng();
    const hh = 0.25 + rng() * 0.55;
    const d: Vec = [Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35];
    const b: Vec = [top[0] + Math.cos(a) * 0.08, top[1] - 0.1, top[2] + Math.sin(a) * 0.08];
    tube(k.solid, [b, add(b, scl(norm(d), hh * 0.5)), add(b, scl(norm(d), hh))], [0.075, 0.05, 0.008], char, {
      sides: 4,
      tip: true,
    });
  }
  // two charred limbs, snapped short
  for (let i = 0; i < 3; i++) {
    const a = v + i * 2.2;
    const y = H * (0.5 + 0.17 * i);
    const o: Vec = [path[Math.round((y / H) * 12)][0], y, path[Math.round((y / H) * 12)][2]];
    const d = norm([Math.cos(a), 0.55, Math.sin(a)]);
    const mid = add(o, scl(d, 0.55));
    const end = add(add(mid, scl(norm([Math.cos(a + 0.5), 0.25, Math.sin(a + 0.5)]), 0.5)), [0, 0.12, 0]);
    const lp = curve([o, mid, end], 4);
    tube(
      k.solid,
      lp,
      lp.map((_q, j) => 0.085 * (1 - j / 5) + 0.012),
      char,
      { sides: 5, ridge: 0.2, seed: i, tip: true },
    );
    // a few dead twig stubs on it
    for (let t = 0; t < 2; t++) {
      const b = lp[2 + t];
      const td = norm([Math.cos(a + t * 2 + 1), 0.6, Math.sin(a + t * 2 + 1)]);
      tube(k.solid, [b, add(b, scl(td, 0.17)), add(b, scl(td, 0.32))], [0.03, 0.02, 0.004], char, {
        sides: 3,
        tip: true,
      });
    }
  }
  // embers glowing deep in the cracks (few, small)
  for (let i = 0; i < 7; i++) {
    const t = 0.08 + rng() * 0.5;
    const idx = Math.round(t * 12);
    const q = path[idx];
    const a = rng() * 6.28;
    const r = 0.2 * lerp(1, 0.55, t) + 0.01;
    const c: Vec = [q[0] + Math.cos(a) * r, q[1], q[2] + Math.sin(a) * r];
    const col: RGB = mix([0.62, 0.14, 0.03], [0.95, 0.4, 0.08], rng());
    const s = 0.018 + rng() * 0.016;
    facet(
      k.glow,
      [c[0], c[1] + s * 1.6, c[2]],
      [c[0] + Math.cos(a) * 0.01 - Math.sin(a) * s, c[1], c[2] + Math.sin(a) * 0.01 + Math.cos(a) * s],
      [c[0] + Math.cos(a) * 0.01 + Math.sin(a) * s, c[1], c[2] + Math.sin(a) * 0.01 - Math.cos(a) * s],
      [Math.cos(a), 0.2, Math.sin(a)],
      col,
    );
    facet(
      k.glow,
      [c[0], c[1] - s * 1.6, c[2]],
      [c[0] + Math.cos(a) * 0.01 - Math.sin(a) * s, c[1], c[2] + Math.sin(a) * 0.01 + Math.cos(a) * s],
      [c[0] + Math.cos(a) * 0.01 + Math.sin(a) * s, c[1], c[2] + Math.sin(a) * 0.01 - Math.cos(a) * s],
      [Math.cos(a), -0.2, Math.sin(a)],
      mul3(col, 0.7),
    );
  }
  // ash and soot at the foot, charred logs
  for (let i = 0; i < 4; i++) {
    const a = rng() * 6.28;
    const rr = 0.4 + rng() * 0.4;
    blob(
      k.solid,
      Math.cos(a) * rr,
      0.012,
      Math.sin(a) * rr,
      0.28 + rng() * 0.2,
      0.025,
      0.22 + rng() * 0.15,
      (x, _y, z, nx, ny, nz) =>
        bake(
          k.winter
            ? mix(hex(0x4a4640), hex(0xd8dfe6), 0.5)
            : mix(hex(0x2a2623), hex(0x5a544d), 0.5 + 0.5 * fbm(x * 9, 0, z * 9)),
          nx,
          ny,
          nz,
          0.9,
        ),
      { detail: 1, bump: 0.2, seed: i, cutY: -0.1 },
    );
  }
  k.env = H;
  k.fitTo(H, H, 0);
}
const mul3 = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];

// ---------------------------------------------------------------- thorn bush
export function makeThorn(k: Kit, v: number): void {
  const rng = k.rng;
  const H = lerp(0.95, 1.25, VAR_H[v]);
  // Bramble canes: plum red, with some younger olive ones.
  const caneCols = [hex(0x7a3440), hex(0x6e4438), hex(0x66622e)];
  const paint =
    (cane: RGB) =>
    (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
      const c = mix(cane, hex(0xa0665a), smooth(0, 0.8, fbm(x * 6, y * 6, z * 6)) * 0.5);
      return bake(k.winter ? snowed(c, x, y, z, ny, 0.42) : c, nx, ny, nz, 0.72 + 0.34 * smooth(0, 0.7, y));
    };
  const thornCol = hex(0xead7ac);
  // A sharp three-sided spike, pale so that it stands out against the leaves.
  const prick = (at: Vec, along: Vec, out: Vec, r: number): void => {
    const d = norm(add(out, scl(along, -0.45)));
    const a = perp(d);
    const b = cross(d, a);
    const root = add(at, scl(d, r * 0.7));
    const tip = add(at, scl(d, r + 0.075));
    const feet = [0, 2.094, 4.189].map((t) => add(root, add(scl(a, Math.cos(t) * 0.02), scl(b, Math.sin(t) * 0.02))));
    for (let i = 0; i < 3; i++) {
      const p = feet[i];
      const q = feet[(i + 1) % 3];
      const face = norm(sub(scl(add(p, q), 0.5), root));
      facet(k.solid, p, q, tip, face, bake(thornCol, face[0], face[1] + 0.5, face[2], 1.05));
    }
  };
  const canes: Vec[][] = [];
  const point = (a: number, r: number, y: number): Vec => [Math.cos(a) * r * 1.15, y, Math.sin(a) * r * 1.15];
  // Long canes spring from the middle and bow over to the ground all round.
  const arching = 9;
  for (let i = 0; i < arching; i++) {
    const a = ((i + rng() * 0.6) / arching) * 6.28;
    const reach = 0.66 + rng() * 0.1;
    const up = H * (i % 3 === 0 ? 1 : 0.62 + rng() * 0.25);
    const twist = (rng() - 0.5) * 0.9;
    canes.push(
      curve(
        [
          point(a + 3.14, 0.07, 0),
          point(a, reach * 0.22, up * 0.75),
          point(a + twist * 0.5, reach * 0.66, up),
          point(a + twist, reach, up * (0.12 + rng() * 0.3)),
        ],
        8,
      ),
    );
  }
  // Others loop across from side to side and knot the middle together.
  const crossing = 9;
  for (let i = 0; i < crossing; i++) {
    const a = ((i + rng() * 0.5) / crossing) * 6.28;
    const to = a + 2 + rng() * 1.6;
    const up = H * (0.3 + 0.6 * ((i * 3) % crossing)) * (1 / (0.3 + 0.6 * (crossing - 1))) + H * 0.22;
    canes.push(
      curve(
        [
          point(a, 0.48 + rng() * 0.14, 0.03),
          point(a + 0.5, 0.4, Math.min(H * 0.9, up)),
          point(to - 0.5, 0.36, Math.min(H * 0.82, up * 0.85)),
          point(to, 0.58 + rng() * 0.14, 0.12 + rng() * 0.25),
        ],
        8,
      ),
    );
  }
  canes.forEach((p, i) => {
    const thick = i < arching ? 0.042 : 0.032;
    const radius = p.map((_q, j) => lerp(thick, 0.009, j / (p.length - 1)));
    tube(k.solid, p, radius, paint(caneCols[i % 3]), { sides: 4, tip: true });
    // thorns all the way along, turning round the cane
    for (let j = 1; j < p.length - 1; j++) {
      const along = norm(sub(p[j + 1], p[j - 1]));
      const s = perp(along);
      const t = cross(along, s);
      const turn = j * 2.4 + i;
      const out = add(scl(s, Math.cos(turn)), scl(t, Math.sin(turn)));
      prick(p[j], along, out, radius[j]);
      if (j % 2 === 0) prick(lerpVec(p[j], p[j + 1], 0.5), along, scl(out, -1), radius[j]);
    }
  });
  // small toothed leaves in threes, fewer and browner in winter
  const sprigs = k.winter ? 20 : 34;
  for (let i = 0; i < sprigs; i++) {
    const p = canes[i % canes.length];
    const at = p[2 + Math.floor(rng() * 5)];
    const turn = rng() * 6.28;
    const dark = k.winter ? hex(0x2c4424) : hex(0x2c5426);
    const light = k.winter ? hex(0x5a6a30) : hex(0x5e8c34);
    for (let j = -1; j <= 1; j++) {
      const u = norm([Math.cos(turn + j * 1.1), 0.3 + rng() * 0.3, Math.sin(turn + j * 1.1)]);
      leaf(
        k.solid,
        at,
        u,
        perp(u),
        j ? 0.11 : 0.15,
        j ? 0.07 : 0.095,
        dark,
        light,
        { hint: [0, 1, 0.2], droop: 0.025, fold: 0.18 },
        0.72 + 0.3 * smooth(0, 0.8, at[1]),
        k.winter ? 0.08 : 0,
      );
    }
  }
  // blackberries and red ones, in little pairs on the outside of the tangle
  for (let i = 0; i < 7; i++) {
    const p = canes[(i * 5) % canes.length];
    const at = p[3 + (i % 3)];
    const [ox, , oz] = norm([at[0], 0, at[2]]);
    const col = i % 3 === 2 ? hex(0x3a1638) : hex(0xc21f30);
    bead(k.gloss, [at[0] + ox * 0.045, at[1] - 0.035, at[2] + oz * 0.045], 0.045, col, 0, 0.8);
    bead(k.gloss, [at[0] + ox * 0.02 - oz * 0.06, at[1] - 0.075, at[2] + oz * 0.02 + ox * 0.06], 0.035, col, 0, 0.8);
  }
  litter(k, 0.1, { shade: hex(0x3a2a20), mid: hex(0x4f3a2c), light: hex(0x6a4c38), accent: hex(0x6a3a22) }, 6);
  k.fitHeight(H, 0);
  k.env = H;
}
const lerpVec = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------- tree stump
export function makeStump(k: Kit, v: number): void {
  const rng = k.rng;
  const R = [0.34, 0.38, 0.31, 0.36, 0.4][v];
  const H = [0.46, 0.4, 0.55, 0.5, 0.38][v];
  const bark = barkPaint(
    k,
    { dark: hex(0x2f241b), mid: hex(0x594431), light: hex(0x866a4a), mark: hex(0x241b14) },
    'rough',
    v * 2,
    0.5,
  );
  const path: Vec[] = [];
  const rad: number[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    path.push([0, t * H, 0]);
    rad.push(R * (1 + 0.28 * (1 - t) ** 3) * (1 + (i === 5 ? 0.02 : 0)));
  }
  tube(k.solid, path, rad, bark, { sides: 12, ridge: 0.1, seed: v, cap: false });
  // top face: concentric rings
  const rings = 6;
  const seg = 14;
  const topY = H;
  const heart = hex(0xb98a58);
  const light = hex(0xe0bf8c);
  const line = hex(0x95693a);
  const ringCol = (r: number, a: number): RGB => {
    const ring = Math.sin(r * 38 + fbm(Math.cos(a) * 2, r * 3, v) * 1.5);
    let c = mix(light, line, smooth(0.2, 1, ring) * 0.7);
    c = mix(c, heart, smooth(0.5, 0, r) * 0.7);
    if (r > 0.9) c = mix(c, hex(0x6a4c30), 0.5);
    if (k.winter && !(r < 0.35 && a < 3)) c = mix(c, hex(0xe9eff5), 0.85 * smooth(0.0, 0.4, 1 - r * 0.7));
    return bake(c, 0, 1, 0, 0.98);
  };
  const cen = k.solid.v(0, topY + 0.015, 0, 0, 1, 0, ringCol(0, 0));
  let prev: number[] = [];
  for (let r = 1; r <= rings; r++) {
    const rr = (r / rings) * R * 0.98;
    const cur: number[] = [];
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * 6.2832;
      const wob = 1 + 0.04 * fbm(a * 3, r, v);
      cur.push(
        k.solid.v(
          Math.cos(a) * rr * wob,
          topY + 0.01 + 0.015 * (r / rings) - 0.01 * Math.sin(a * 2 + v),
          Math.sin(a) * rr * wob,
          0,
          1,
          0,
          ringCol(r / rings, a),
        ),
      );
    }
    for (let s = 0; s < seg; s++) {
      const s2 = (s + 1) % seg;
      if (r === 1) k.solid.tri(cen, cur[s2], cur[s]);
      else {
        k.solid.tri(prev[s], prev[s2], cur[s2]);
        k.solid.tri(prev[s], cur[s2], cur[s]);
      }
    }
    prev = cur;
  }
  roots(k, 5, R * 0.55, bark);
  // moss on the shaded side, a pair of toadstools
  for (let i = 0; i < 3; i++) {
    const a = 2.4 + i * 0.5;
    blob(
      k.solid,
      Math.cos(a) * (R + 0.02),
      0.07 + i * 0.03,
      Math.sin(a) * (R + 0.02),
      0.1,
      0.06,
      0.08,
      (x, y, z, nx, ny, nz) =>
        bake(
          k.winter
            ? mix(hex(0x5c7a40), hex(0xe9eff5), 0.5)
            : mix(hex(0x4a6a2a), hex(0x7a9a3c), 0.5 + 0.5 * fbm(x * 12, y * 12, z * 12)),
          nx,
          ny,
          nz,
          0.9,
        ),
      { detail: 1, bump: 0.3, seed: i },
    );
  }
  if (!k.winter) {
    for (let i = 0; i < 2; i++) {
      const a = 0.8 + i * 0.7;
      const b: Vec = [Math.cos(a) * (R * 1.2), 0, Math.sin(a) * (R * 1.2)];
      tube(k.solid, [b, add(b, [0, 0.07, 0]), add(b, [0, 0.12, 0])], [0.018, 0.015, 0.014], flat(hex(0xe6dcc4)), {
        sides: 5,
      });
      blob(
        k.solid,
        b[0],
        b[1] + 0.13,
        b[2],
        0.05 + i * 0.015,
        0.032,
        0.05 + i * 0.015,
        (x, y, z, nx, ny, nz) =>
          bake(
            mix(hex(0xa02028), hex(0xeee2c8), smooth(0.8, 1.2, Math.abs(fbm(x * 40, y * 40, z * 40)) * 3)),
            nx,
            ny,
            nz,
            0.95,
          ),
        { detail: 1, bump: 0.05, cutY: -0.2 },
      );
    }
  }
  litter(k, R * 0.5, { shade: hex(0x6a4a2a), mid: hex(0x8a6a34), light: hex(0xa88a44), accent: hex(0xa8762a) }, 6);
  void rng;
  k.env = H;
}

// ---------------------------------------------------------------- fallen gum (lying along +Z, 2 wide x 3 deep)
export function makeFallenGum(k: Kit, v: number, w: number, d: number): void {
  const rng = k.rng;
  const Lh = Math.max(2, d) * 0.5 - 0.3;
  const R0 = 0.4 * Math.min(1.15, w / 2);
  const bark = barkPaint(
    k,
    { dark: hex(0x7a6a5a), mid: hex(0x9a8c78), light: hex(0xcfc4ac), mark: hex(0x9c7a62) },
    'gum',
    3 + v,
    0.5,
  );
  const ctrl: Vec[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    ctrl.push([Math.sin(t * 3 + v) * 0.1, R0 * (1 - 0.3 * t) * 0.95 + 0.02, lerp(-Lh, Lh, t)]);
  }
  const path = curve(ctrl, 12);
  const rad = path.map((_q, i) => R0 * lerp(1.0, 0.62, i / (path.length - 1)));
  tube(k.solid, path, rad, bark, { sides: 10, ridge: 0.12, seed: v });
  // broken end: pale heartwood and splinters
  const end = path[path.length - 1];
  const er = rad[rad.length - 1];
  const cen = k.solid.v(end[0], end[1], end[2] + 0.05, 0, 0.1, 1, bake(hex(0xd8b98a), 0, 0.1, 1));
  const ring: number[] = [];
  for (let s = 0; s < 10; s++) {
    const a = (s / 10) * 6.2832;
    ring.push(
      k.solid.v(
        end[0] + Math.cos(a) * er * 0.95,
        end[1] + Math.sin(a) * er * 0.95,
        end[2],
        0,
        0.1,
        1,
        bake(mix(hex(0xc29a66), hex(0x8a6a44), 0.5 + 0.5 * Math.sin(a * 3)), 0, 0.1, 1),
      ),
    );
  }
  for (let s = 0; s < 10; s++) k.solid.tri(cen, ring[s], ring[(s + 1) % 10]);
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * 6.2832 + 0.2;
    const b: Vec = [end[0] + Math.cos(a) * er * 0.8, end[1] + Math.sin(a) * er * 0.8, end[2]];
    tube(
      k.solid,
      [
        b,
        add(b, [Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.1 + rng() * 0.12]),
        add(b, [Math.cos(a) * 0.05, Math.sin(a) * 0.04 + 0.04, 0.2 + rng() * 0.18]),
      ],
      [0.05, 0.035, 0.004],
      flat(hex(0xcba878), 0.95),
      { sides: 3, tip: true },
    );
  }
  // upturned root plate at the far end
  const rb = path[0];
  blob(
    k.solid,
    rb[0],
    0.55,
    rb[2] - 0.1,
    0.5,
    0.46,
    0.18,
    (x, y, z, nx, ny, nz) =>
      bake(mix(hex(0x4a3524), hex(0x6a5038), 0.5 + 0.5 * fbm(x * 8, y * 8, z * 8)), nx, ny, nz, 0.8),
    { detail: 1, bump: 0.3, seed: v },
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.2832;
    const s: Vec = [rb[0] + Math.cos(a) * 0.18, rb[1] + Math.sin(a) * 0.18, rb[2] - 0.1];
    const out = norm([Math.cos(a), Math.sin(a) * 0.7 + 0.4, -0.7]);
    const m1 = add(s, scl(out, 0.4));
    m1[1] = Math.max(0.04, m1[1]);
    const m2 = add(add(m1, scl(norm([Math.cos(a + 0.4), Math.sin(a) * 0.5 + 0.1, -0.6]), 0.4)), [0, -0.1, 0]);
    m2[1] = Math.max(0.03, m2[1]);
    const rp = curve([s, m1, m2], 4);
    tube(
      k.solid,
      rp,
      rp.map((_q, j) => 0.075 * (1 - j / 5) + 0.01),
      bark,
      { sides: 4, ridge: 0.1, seed: i, tip: true },
    );
  }
  // dead limbs with wilting blue-grey leaves
  for (let i = 0; i < 3; i++) {
    const t = 0.35 + i * 0.22;
    const idx = Math.round(t * (path.length - 1));
    const o = add(path[idx], [0, rad[idx] * 0.6, 0]);
    const a = i % 2 === 0 ? 1 : -1;
    const dir = norm([a * 0.8, 0.8, 0.25]);
    const m = add(o, scl(dir, 0.5));
    const e = add(m, scl(norm([a * 0.6, 0.2, 0.5]), 0.45));
    const lp = curve([o, m, e], 4);
    tube(
      k.solid,
      lp,
      lp.map((_q, j) => 0.07 * (1 - j / 5) + 0.012),
      bark,
      { sides: 5, ridge: 0.1, seed: i, tip: true },
    );
    for (let j = 0; j < 7; j++) {
      const q = lp[2 + (j % 3)];
      const u = norm([a * (0.3 + rng() * 0.5), -0.5 - rng() * 0.4, rng() - 0.3]);
      const dry = rng() < 0.4;
      const c = dry ? hex(0x8a6e3c) : hex(0x6a8a6a);
      leaf(
        k.solid,
        q,
        u,
        perp(u),
        0.42,
        0.08,
        mix(c, hex(0x3b5a49), 0.4),
        c,
        { hint: [0, 0.8, 0.2], droop: 0.1 },
        0.9,
        k.winter ? 0.4 : 0,
      );
    }
  }
  // moss, bracket fungus, leaf litter
  for (let i = 0; i < 4; i++) {
    const t = 0.2 + rng() * 0.6;
    const idx = Math.round(t * (path.length - 1));
    const q = path[idx];
    blob(
      k.solid,
      q[0] + (rng() - 0.5) * 0.15,
      q[1] + rad[idx] * 0.85,
      q[2],
      0.13,
      0.05,
      0.2,
      (x, y, z, nx, ny, nz) =>
        bake(
          k.winter
            ? mix(hex(0x5c7a40), hex(0xe9eff5), 0.7)
            : mix(hex(0x4a6a2a), hex(0x7a9a3c), 0.5 + 0.5 * fbm(x * 12, y * 12, z * 12)),
          nx,
          ny,
          nz,
          0.9,
        ),
      { detail: 1, bump: 0.3, seed: i, cutY: -0.2 },
    );
  }
  for (let i = 0; i < 2; i++) {
    const idx = Math.round((0.45 + i * 0.25) * (path.length - 1));
    const q = path[idx];
    blob(k.solid, q[0] + rad[idx] * 0.95, q[1] + 0.05, q[2], 0.11, 0.03, 0.09, flat(hex(0xc4a070), 0.9), {
      detail: 1,
      bump: 0.1,
      cutY: -0.2,
    });
  }
  litter(k, 0.2, { shade: hex(0x5a5a3a), mid: hex(0x8a7a4a), light: hex(0xa89a5a), accent: hex(0xa8864a) }, 22);
  k.env = 1;
}
