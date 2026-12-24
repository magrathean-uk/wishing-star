// Flowers, the flower bed and the sunflower.
import {
  add,
  bake,
  blob,
  cross,
  curve,
  dot,
  fbm,
  hex,
  type Kit,
  lerp,
  mix,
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
import { lerpV3 } from './shared.ts';

const UP: Vec = [0, 1, 0];

/** A triangle wound to agree with its normals: the double-sided material lights the face, not the normal. */
function face(p: Part, a: number, b: number, c: number): void {
  const q = p.pos;
  const n = p.nor;
  const at = (i: number): Vec => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]];
  const g = cross(sub(at(b), at(a)), sub(at(c), at(a)));
  if (dot(g, [n[a * 3], n[a * 3 + 1], n[a * 3 + 2]]) >= 0) p.tri(a, b, c);
  else p.tri(a, c, b);
}

function point(p: Part, at: Vec, n: Vec, c: RGB, ao = 1): number {
  return p.v(at[0], at[1], at[2], n[0], n[1], n[2], bake(c, n[0], n[1], n[2], ao));
}

// ---------------------------------------------------------------- petals
/** Where a petal is widest and how it ends. All values are shares of its length or width. */
interface Shape {
  /** Width half way out. */
  belly: number;
  /** Distance and width of the shoulders below the tip. */
  at: number;
  shoulder: number;
  /** Distance of the tip: under `at` it is a notch, over it a point or a round end. */
  tip: number;
}

/**
 * One curved, cupped petal from `from` outwards along `out`, on a head which faces `f`. It climbs by `rise`, bends
 * back by `curl`, and runs from the colour `inner` at its foot to `outer` at its end. Six triangles, four on tablets.
 */
function petal(
  p: Part,
  from: Vec,
  f: Vec,
  out: Vec,
  length: number,
  width: number,
  shape: Shape,
  inner: RGB,
  outer: RGB,
  rise: number,
  curl: number,
): void {
  const side = norm(cross(f, out));
  const v = (t: number, across: number, lift: number, c: RGB, ao = 1): number => {
    const at = add(
      from,
      add(
        add(scl(out, length * t), scl(side, width * across)),
        scl(f, length * (rise * t - curl * t * t) + width * lift),
      ),
    );
    const slope = rise - 2 * curl * t;
    const n = norm(add(add(f, scl(out, -slope * 0.7)), add(scl(side, -across * 0.7), [0, 0.35, 0])));
    return point(p, at, n, c, ao);
  };
  const foot = v(0, 0, 0, inner, 0.85);
  const b = shape.belly / 2;
  const l = v(0.52, b, 0.16, mix(inner, outer, 0.75), 1.05);
  const c = v(0.55, 0, -0.02, mix(inner, outer, 0.4), 0.92);
  const r = v(0.52, -b, 0.16, mix(inner, outer, 0.75), 1.05);
  face(p, foot, l, c);
  face(p, foot, c, r);
  const tip = v(shape.tip, 0, 0.03, outer, 1.08);
  if (p.compact) {
    face(p, l, tip, c);
    face(p, c, tip, r);
    return;
  }
  const s = shape.shoulder / 2;
  const sl = v(shape.at, s, 0.1, outer, 1.08);
  const sr = v(shape.at, -s, 0.1, outer, 1.08);
  face(p, l, sl, c);
  face(p, c, sl, tip);
  face(p, c, tip, sr);
  face(p, c, sr, r);
}

/** A ring of petals round a head. */
function whorl(
  k: Kit,
  c: Vec,
  f: Vec,
  n: number,
  turn: number,
  from: number,
  length: number,
  width: number,
  shape: Shape,
  inner: RGB,
  outer: RGB,
  rise: number,
  curl: number,
): void {
  const s0 = perp(f);
  const s1 = cross(f, s0);
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + (k.rng() - 0.5) * 0.25) / n) * 6.2832;
    const out = add(scl(s0, Math.cos(a)), scl(s1, Math.sin(a)));
    const size = 0.9 + 0.18 * k.rng();
    // every other petal sits a little higher, so neighbours overlap without flickering
    const foot = add(c, add(scl(out, from), scl(f, (i % 2) * 0.004)));
    petal(k.solid, foot, f, out, length * size, width, shape, inner, outer, rise + (i % 2) * 0.05, curl);
  }
}

/** A domed centre of radius r and height h, mottled in two tones like stamens or seeds. */
function dome(k: Kit, c: Vec, f: Vec, r: number, h: number, dark: RGB, light: RGB, n: number): void {
  const p = k.solid;
  const s0 = perp(f);
  const s1 = cross(f, s0);
  const ring = (share: number, rise: number, count: number, col: RGB): number[] => {
    const ids: number[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.2832;
      const out = add(scl(s0, Math.cos(a)), scl(s1, Math.sin(a)));
      const at = add(c, add(scl(out, r * share), scl(f, h * rise)));
      ids.push(point(p, at, norm(add(f, scl(out, share * 1.2))), mix(col, light, (i % 2) * 0.55)));
    }
    return ids;
  };
  const apex = point(p, add(c, scl(f, h)), f, mix(dark, light, 0.3));
  const inner = ring(0.62, 0.78, n, dark);
  const rim = ring(1, 0.05, n, mix(dark, light, 0.25));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face(p, apex, inner[i], inner[j]);
    face(p, inner[i], rim[i], rim[j]);
    face(p, inner[i], rim[j], inner[j]);
  }
}

// ---------------------------------------------------------------- leaves and stems
/**
 * A shaped leaf with its foot at o: a pale midrib, two halves folded up from it, a belly, shoulders and a point.
 * Twelve triangles, eight for a slim one without shoulders.
 */
function blade(
  k: Kit,
  o: Vec,
  dir: Vec,
  length: number,
  width: number,
  base: RGB,
  tip: RGB,
  droop: number,
  broad = false,
): void {
  const p = k.solid;
  const u = norm(dir);
  let side = cross(u, UP);
  side = Math.hypot(...side) < 1e-3 ? perp(u) : norm(side);
  let up = norm(cross(side, u));
  if (up[1] < 0) up = scl(up, -1);
  const snow = k.winter ? 0.2 : 0;
  const v = (t: number, across: number, lift: number, c: RGB, ao = 1): number => {
    const at = add(add(o, scl(u, length * t)), add(scl(side, width * across), scl(up, width * lift)));
    at[1] -= droop * t * t;
    const n = norm(add(add(up, scl(side, -across * 0.8)), scl(u, droop * t * 2)));
    return point(p, at, n, snowed(mix(c, tip, t * 0.7), at[0], at[1], at[2], n[1], snow), ao);
  };
  const vein = mix(base, hex(0xb9d67a), 0.45);
  const rows = broad
    ? [
        [0.22, 0.46],
        [0.5, 0.5],
        [0.78, 0.3],
      ]
    : [
        [0.32, 0.46],
        [0.68, 0.38],
      ];
  const foot = v(0, 0, 0, vein, 0.85);
  let last: number[] = [];
  for (const [t, w] of rows) {
    const cur = [v(t, w, 0.14, base), v(t, 0, 0, vein), v(t, -w, 0.14, base)];
    if (!last.length) {
      face(p, foot, cur[0], cur[1]);
      face(p, foot, cur[1], cur[2]);
    } else {
      for (let i = 0; i < 2; i++) {
        face(p, last[i], cur[i], cur[i + 1]);
        face(p, last[i], cur[i + 1], last[i + 1]);
      }
    }
    last = cur;
  }
  const end = v(1, 0, 0.02, tip, 1.08);
  face(p, last[0], end, last[1]);
  face(p, last[1], end, last[2]);
}

const LEAVES: [RGB, RGB] = [hex(0x35662a), hex(0x7aaa44)];

/** A few leaves which rise from the ground and arch over, at the foot of a clump. */
function tuft(k: Kit, c: Vec, n: number, length: number, col: [RGB, RGB] = LEAVES): void {
  const rng = k.rng;
  const turn = rng() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + rng() * 0.5) / n) * 6.2832;
    const l = length * (0.75 + rng() * 0.45);
    blade(k, c, [Math.cos(a), 0.55 + rng() * 0.5, Math.sin(a)], l, l * 0.34, col[0], col[1], l * 0.32);
  }
}

/** A round stem which leaves the ground outwards, climbs, and nods into its head. */
function stalk(k: Kit, base: Vec, top: Vec, r: number, steps: number): Vec[] {
  const rng = k.rng;
  const h = top[1] - base[1];
  const sway: Vec = [(rng() - 0.5) * 0.09, 0, (rng() - 0.5) * 0.09];
  const low = add(lerpV3(base, top, 0.3), [sway[0], h * 0.08, sway[2]]);
  const high = add(lerpV3(base, top, 0.72), [sway[0] * 0.6, h * 0.1, sway[2] * 0.6]);
  const pts = curve([base, low, high, top], steps);
  tube(
    k.solid,
    pts,
    pts.map((_q, i) => r * (1 - 0.35 * (i / steps))),
    (x, y, z, nx, ny, nz) => {
      const c = mix(hex(0x3c6a2a), hex(0x6c9c3c), y / (top[1] + 0.01));
      return bake(k.winter ? snowed(c, x, y, z, ny, 0.2) : c, nx, ny, nz, 0.75 + 0.25 * smooth(0, 0.3, y));
    },
    { sides: 3 },
  );
  return pts;
}

/** A closed bud: a plump teardrop of the petal colour in a green cup. */
function bud(k: Kit, pts: Vec[], col: [RGB, RGB]): void {
  const top = pts[pts.length - 1];
  const dir = norm(sub(top, pts[pts.length - 2]));
  const at = (d: number): Vec => add(top, scl(dir, d));
  tube(k.solid, [at(-0.008), at(0.018)], [0.009, 0.021], (_x, _y, _z, nx, ny, nz) => bake(LEAVES[0], nx, ny, nz), {
    sides: 4,
  });
  tube(
    k.solid,
    [at(0.018), at(0.043)],
    [0.021, 0.015],
    (_x, _y, _z, nx, ny, nz) => bake(mix(col[0], col[1], 0.35), nx, ny, nz),
    { sides: 4 },
  );
  tube(k.solid, [at(0.043), at(0.066)], [0.015, 0.001], (_x, _y, _z, nx, ny, nz) => bake(col[1], nx, ny, nz), {
    sides: 4,
  });
}

// ---------------------------------------------------------------- flowers
type Bloom = 'poppy' | 'cornflower' | 'buttercup' | 'cosmos' | 'daisy';

interface Ring {
  n: number;
  len: number;
  wid: number;
  rise: number;
  curl: number;
}

const BLOOMS: Record<
  Bloom,
  { outer: Ring; inner?: Ring; shape: Shape; cols: [RGB, RGB]; centre: [RGB, RGB]; dome: [number, number] }
> = {
  // broad round petals in a shallow cup round a dark heart
  poppy: {
    outer: { n: 5, len: 0.115, wid: 0.14, rise: 0.75, curl: 0.35 },
    inner: { n: 4, len: 0.082, wid: 0.1, rise: 1.0, curl: 0.3 },
    shape: { belly: 0.92, at: 0.88, shoulder: 0.72, tip: 1.03 },
    cols: [hex(0x8c1219), hex(0xe8503a)],
    centre: [hex(0x1a1016), hex(0x4a3248)],
    dome: [0.033, 0.026],
  },
  // ragged, with a notch in every petal
  cornflower: {
    outer: { n: 9, len: 0.11, wid: 0.052, rise: 0.45, curl: 0.3 },
    inner: { n: 6, len: 0.07, wid: 0.044, rise: 1.0, curl: 0.3 },
    shape: { belly: 0.75, at: 1.0, shoulder: 0.95, tip: 0.82 },
    cols: [hex(0x2f4596), hex(0x8ab0ee)],
    centre: [hex(0x3c2262), hex(0x7a54a8)],
    dome: [0.028, 0.026],
  },
  // glossy cups
  buttercup: {
    outer: { n: 6, len: 0.096, wid: 0.1, rise: 0.95, curl: 0.45 },
    inner: { n: 4, len: 0.062, wid: 0.07, rise: 1.2, curl: 0.4 },
    shape: { belly: 0.95, at: 0.87, shoulder: 0.76, tip: 1.02 },
    cols: [hex(0xd88a0c), hex(0xffe04e)],
    centre: [hex(0xc0640e), hex(0xf2b426)],
    dome: [0.028, 0.026],
  },
  // wide open, with two small points to each end
  cosmos: {
    outer: { n: 8, len: 0.12, wid: 0.08, rise: 0.45, curl: 0.3 },
    shape: { belly: 0.88, at: 0.98, shoulder: 0.66, tip: 0.91 },
    cols: [hex(0xb03c70), hex(0xf6b4ca)],
    centre: [hex(0xc88a14), hex(0xf6d044)],
    dome: [0.03, 0.022],
  },
  // two rings of slim petals
  daisy: {
    outer: { n: 13, len: 0.105, wid: 0.038, rise: 0.35, curl: 0.3 },
    inner: { n: 8, len: 0.072, wid: 0.034, rise: 0.75, curl: 0.3 },
    shape: { belly: 0.95, at: 0.88, shoulder: 0.72, tip: 1.03 },
    cols: [hex(0xd8d2b0), hex(0xfffcf2)],
    centre: [hex(0xc47c0c), hex(0xffd23a)],
    dome: [0.038, 0.028],
  },
};

function bloomAt(k: Kit, kind: Bloom, c: Vec, towards: Vec, scale: number): void {
  const b = BLOOMS[kind];
  const f = norm(towards);
  const turn = k.rng() * 6.28;
  const ring = (r: Ring, at: number, inner: RGB, outer: RGB): void =>
    whorl(
      k,
      add(c, scl(f, at)),
      f,
      r.n,
      turn + at * 30,
      0.008 * scale,
      r.len * scale,
      r.wid * scale,
      b.shape,
      inner,
      outer,
      r.rise,
      r.curl,
    );
  ring(b.outer, 0, b.cols[0], b.cols[1]);
  if (b.inner) ring(b.inner, 0.009 * scale, mix(b.cols[0], b.cols[1], 0.15), mix(b.cols[0], b.cols[1], 0.78));
  dome(
    k,
    add(c, scl(f, 0.006 * scale)),
    f,
    b.dome[0] * scale,
    b.dome[1] * scale,
    b.centre[0],
    b.centre[1],
    k.solid.compact ? 5 : 7,
  );
}

/** Heads of different heights on curved stems, which fan out from one root. */
function flowerCluster(k: Kit, kind: Bloom, spread: number, count: number, hMin: number, hMax: number): void {
  const rng = k.rng;
  const turn = rng() * 6.28;
  const heights = [0.55, 1, 0.12, 0.72];
  for (let i = 0; i < count; i++) {
    const a = turn + (i / count) * 6.28 + (rng() - 0.5) * 0.7;
    const lean: Vec = [Math.cos(a), 0, Math.sin(a)];
    const base: Vec = [lean[0] * 0.035, 0, lean[2] * 0.035];
    const h = lerp(hMin, hMax, count === 1 ? 0.6 + 0.4 * rng() : heights[i]);
    const r = count === 1 ? 0.04 : spread * (0.7 + 0.45 * rng());
    const top: Vec = [lean[0] * r, h, lean[2] * r];
    const pts = stalk(k, base, top, 0.012, 5);
    // one or two leaves low on the stem
    for (let l = 0; l < (i % 2 === 0 ? 2 : 1); l++) {
      const b = a + 1.7 + l * 3;
      blade(k, pts[1 + l], [Math.cos(b), 0.7, Math.sin(b)], 0.14, 0.05, LEAVES[0], LEAVES[1], 0.04);
    }
    // heads tip towards the front, or the ones at the back show only their shaded undersides
    bloomAt(k, kind, top, [lean[0] * 0.45 + 0.15, 1, lean[2] * 0.25 + 0.65], 1 + rng() * 0.12);
  }
  // a bud between the open heads
  const a = turn + Math.PI / count;
  const budTop: Vec = [Math.cos(a) * spread * 0.95, hMin * (0.72 + 0.16 * rng()), Math.sin(a) * spread * 0.95];
  bud(k, stalk(k, [0, 0, 0], budTop, 0.009, 4), BLOOMS[kind].cols);
  tuft(k, [0, 0.005, 0], 5, 0.2);
}

const KIND_OF: Record<string, Bloom> = {
  flower_red: 'poppy',
  flower_blue: 'cornflower',
  flower_yellow: 'buttercup',
  flower_pink: 'cosmos',
  flower_white: 'daisy',
};

export function makeFlower(k: Kit, type: string, v: number): void {
  const kind = KIND_OF[type];
  flowerCluster(k, kind, 0.2 + 0.015 * (v % 3), 3 + (v % 2), 0.27, 0.45);
  k.env = 0.55;
}

const ORDER: Bloom[] = ['poppy', 'cornflower', 'buttercup', 'cosmos', 'daisy'];

export function makeLoneFlower(k: Kit, v: number): void {
  const kind = ORDER[v % 5];
  const rng = k.rng;
  flowerCluster(k, kind, 0.13, 1, 0.4, 0.48);
  // a few grass blades at the foot
  for (let i = 0; i < 4; i++) {
    const a = rng() * 6.28;
    const h = 0.3 + rng() * 0.14;
    const at: Vec = [(rng() - 0.5) * 0.25, 0, (rng() - 0.5) * 0.25];
    blade(k, at, [Math.cos(a) * 0.85, 1, Math.sin(a) * 0.85], h, 0.038, LEAVES[0], LEAVES[1], h * 0.34);
  }
  k.env = 0.55;
}

export function makeFlowerBed(k: Kit, v: number): void {
  const rng = k.rng;
  // low turned soil with a stone rim, then mixed planting
  const soil = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB =>
    bake(
      k.winter
        ? mix(hex(0x4a3a2c), hex(0xe9eff5), 0.55 * smooth(0.3, 0.9, ny))
        : mix(hex(0x3f2d20), hex(0x5a4330), 0.5 + 0.5 * fbm(x * 12, y * 12, z * 12)),
      nx,
      ny,
      nz,
      0.9,
    );
  blob(k.solid, 0, 0.02, 0, 0.44, 0.07, 0.4, soil, { detail: 2, bump: 0.08, seed: v, cutY: -0.1 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.2832;
    const rr = 0.44;
    blob(
      k.solid,
      Math.cos(a) * rr,
      0.035,
      Math.sin(a) * rr * 0.92,
      0.075,
      0.05,
      0.065,
      (x, y, z, nx, ny, nz) =>
        bake(
          k.winter
            ? mix(hex(0x8a847a), hex(0xe9eff5), 0.5 * smooth(0.4, 0.9, ny))
            : mix(hex(0x8a8274), hex(0xb0a690), 0.5 + 0.5 * fbm(x * 15, y * 15, z * 15)),
          nx,
          ny,
          nz,
          0.92,
        ),
      { detail: 0, bump: 0.2, seed: i },
    );
  }
  const kinds: Bloom[] = [ORDER[v % 5], ORDER[(v + 1) % 5], ORDER[(v + 2) % 5], ORDER[(v + 3) % 5]];
  const count = k.winter ? 4 : 11;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 6.28 * 1.6 + rng() * 0.4;
    const r = 0.05 + 0.3 * Math.sqrt(i / count);
    const base: Vec = [Math.cos(a) * r, 0.04, Math.sin(a) * r * 0.9];
    const top: Vec = [base[0] * 1.08, 0.21 + rng() * 0.19, base[2] * 1.08];
    const pts = stalk(k, base, top, 0.01, 3);
    blade(k, pts[1], [Math.cos(a + 1.5), 0.6, Math.sin(a + 1.5)], 0.13, 0.048, LEAVES[0], LEAVES[1], 0.03);
    bloomAt(k, kinds[i % 4], top, [base[0] * 0.8 + 0.15, 1, base[2] * 0.8 + 0.45], 0.8);
  }
  if (k.winter) {
    // hardy green tufts so the bed is not empty
    const hardy: [RGB, RGB] = [hex(0x2c4a2a), hex(0x5a8a40)];
    tuft(k, [0.1, 0.05, 0.05], 5, 0.18, hardy);
    tuft(k, [-0.2, 0.05, -0.1], 5, 0.16, hardy);
  } else {
    tuft(k, [0.05, 0.05, 0.0], 7, 0.21);
    tuft(k, [-0.19, 0.05, 0.11], 5, 0.15);
  }
  k.env = 0.5;
}

export function makeSunflower(k: Kit, v: number): void {
  const rng = k.rng;
  const p = k.solid;
  const H = 1.25 + 0.15 * (v % 3);
  const top: Vec = [0.08, H, 0.06];
  const f = norm([0.45, 0.35, 0.82]);
  // the stalk runs into the back of the head
  const neck = sub(top, scl(f, 0.045));
  const sp = curve([[0, 0, 0], [-0.04, H * 0.45, 0.01], [0.01, H * 0.82, -0.02], [0.05, H * 0.97, -0.01], neck], 8);
  tube(
    p,
    sp,
    sp.map((_q, i) => 0.036 * (1 - 0.4 * (i / 8))),
    (x, y, z, nx, ny, nz) =>
      bake(mix(hex(0x4a6a2a), hex(0x7a9a3c), 0.5 + 0.5 * fbm(x * 20, y * 4, z * 20)), nx, ny, nz, 0.75 + 0.25 * y),
    { sides: 4, ridge: 0.1 },
  );
  // broad heart-shaped leaves which hang from short leaf stalks
  for (let i = 0; i < 6; i++) {
    const t = 0.12 + i * 0.12;
    const n = t * (sp.length - 1);
    const q = lerpV3(sp[Math.floor(n)], sp[Math.floor(n) + 1], n % 1);
    // left and right in turn, a little forward of the face, where their breadth shows; the top one hangs behind
    const sweep = i === 5 ? Math.PI : (i % 2 ? 1 : -1) * (1.15 + 0.35 * Math.sin(i * 2 + v));
    const a = Math.atan2(f[2], f[0]) + sweep;
    const size = 1 - Math.abs(i - 2) * 0.09;
    const out: Vec = [Math.cos(a), 0, Math.sin(a)];
    const foot = add(q, [out[0] * 0.09, 0.06, out[2] * 0.09]);
    tube(p, [q, foot], [0.014, 0.01], (_x, _y, _z, nx, ny, nz) => bake(hex(0x58782e), nx, ny, nz), { sides: 3 });
    const dir: Vec = [out[0], 0.4, out[2]];
    blade(k, foot, dir, 0.34 * size, 0.31 * size, hex(0x2c5a24), hex(0x64963a), 0.23 * size, true);
  }
  // green sepals behind, then two rings of pointed petals, the front ring cupped forward
  const pointed: Shape = { belly: 0.95, at: 0.74, shoulder: 0.56, tip: 1.08 };
  const back = sub(top, scl(f, 0.022));
  whorl(k, back, f, 11, 0.1, 0.07, 0.11, 0.06, pointed, hex(0x3c5c1e), hex(0x74942e), -0.1, 0.25);
  const n = p.compact ? 14 : 16;
  whorl(k, sub(top, scl(f, 0.008)), f, n, 0.2, 0.09, 0.145, 0.07, pointed, hex(0xc47408), hex(0xf2b414), 0.2, 0.3);
  whorl(k, top, f, n, 0.2 + Math.PI / n, 0.085, 0.12, 0.064, pointed, hex(0xe29a0a), hex(0xffdc42), 0.6, 0.5);
  // the face: a low dome, set with seeds in the two-way spiral of a real head
  const R = 0.108;
  const h = 0.04;
  dome(k, top, f, R, h, hex(0x2c180e), hex(0x5a3a1c), p.compact ? 10 : 14);
  const s0 = perp(f);
  const s1 = cross(f, s0);
  const seeds = p.compact ? 22 : 34;
  for (let i = 0; i < seeds; i++) {
    const share = Math.sqrt((i + 0.5) / seeds);
    const a = i * 2.39996;
    const out = add(scl(s0, Math.cos(a)), scl(s1, Math.sin(a)));
    const side = cross(f, out);
    const lift = h * (1 - 0.6 * share * share) + 0.001;
    const c = add(top, add(scl(out, R * share * 0.93), scl(f, lift)));
    const s = 0.0125;
    const tone = mix(hex(0x6a4420), hex(0xc08a2c), smooth(0.55, 1, share) + (rng() - 0.5) * 0.3);
    const apex = point(p, add(c, scl(f, 0.011)), f, tone, 1.1);
    const ring = [0, 2.0944, 4.1888].map((b) => {
      const d = add(scl(out, Math.cos(b)), scl(side, Math.sin(b)));
      return point(p, add(c, scl(d, s)), norm(add(f, d)), mix(tone, hex(0x2c180e), 0.6));
    });
    for (let j = 0; j < 3; j++) face(p, apex, ring[j], ring[(j + 1) % 3]);
  }
  k.env = H + 0.2;
}
