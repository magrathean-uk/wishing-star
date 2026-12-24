// Grass, fern, lily pads and pumpkin.
import {
  add,
  bake,
  blob,
  clamp,
  cross,
  curve,
  dot,
  fbm,
  flat,
  hex,
  type Kit,
  leaf,
  mix,
  norm,
  type Part,
  type RGB,
  scl,
  smooth,
  snowed,
  sub,
  tube,
  type Vec,
} from './kit.ts';
import { GREENS } from './shared.ts';

/** A vertex with its own colour, lit and frosted for the normal n. */
function put(p: Part, q: Vec, n: Vec, col: RGB, ao: number, snow: number): number {
  const c = snow > 0 ? snowed(col, q[0], q[1], q[2], n[1], snow) : col;
  return p.v(q[0], q[1], q[2], n[0], n[1], n[2], bake(c, n[0], n[1], n[2], ao));
}

/** A thin sheet is drawn from both sides: its front is the upper face, so that it takes the light from above. */
function upward(p: Part, a: number, b: number, c: number): void {
  const at = (i: number): Vec => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
  if (cross(sub(at(b), at(a)), sub(at(c), at(a)))[1] < 0) p.tri(a, c, b);
  else p.tri(a, b, c);
}

/** Stretch a low plant to its height and to its longer side on the ground. */
function sizeTo(p: Part, height: number, across: number): void {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.pos.length; i++) {
    min[i % 3] = Math.min(min[i % 3], p.pos[i]);
    max[i % 3] = Math.max(max[i % 3], p.pos[i]);
  }
  const s = across / Math.max(max[0] - min[0], max[2] - min[2]);
  p.scaleAll(s, height / max[1], s);
}

/** A curved blade, narrowing to a point. Two triangles a step, one at the tip. */
function blade(p: Part, pts: Vec[], width: number, side: Vec, base: RGB, tip: RGB, snow: number): void {
  const n = pts.length - 1;
  const along = sub(pts[n], pts[0]);
  const face = norm(cross(side, along));
  const up = face[1] < 0 ? -1 : 1;
  const lit = norm([face[0] * up * 0.45, 1, face[2] * up * 0.45]);
  // A back face gets the normal turned over. With the normal leaning to the side it does not turn black.
  const soft = norm([face[0] * up, 0.4, face[2] * up]);
  let prev: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const w = width * (t < 0.3 ? 0.8 + t * 0.67 : 1 - ((t - 0.3) / 0.7) ** 2 * 0.7);
    const col = mix(base, tip, t ** 1.2);
    const ao = 0.85 + 0.2 * smooth(0, 0.7, t);
    const frost = snow > 0 ? snowed(col, pts[i][0], pts[i][1], pts[i][2], lit[1], snow * t) : col;
    const shade = bake(frost, lit[0], lit[1], lit[2], ao);
    const cur = [1, -1].map((s) => {
      const q = add(pts[i], scl(side, w * s));
      return p.v(q[0], q[1], q[2], soft[0], soft[1], soft[2], shade);
    });
    if (i > 0) {
      upward(p, prev[0], prev[1], cur[1]);
      upward(p, prev[0], cur[1], cur[0]);
    }
    prev = cur;
  }
  const end = snow > 0 ? snowed(tip, pts[n][0], pts[n][1], pts[n][2], lit[1], snow) : tip;
  const q = pts[n];
  upward(
    p,
    prev[0],
    prev[1],
    p.v(q[0], q[1], q[2], soft[0], soft[1], soft[2], bake(end, lit[0], lit[1], lit[2], 1.05)),
  );
}

export function makeGrassTuft(k: Kit, v: number): void {
  const rng = k.rng;
  const dry = v === 3 || (k.winter && v % 2 === 0);
  const cols: [RGB, RGB] = dry ? [hex(0x8a7634), hex(0xd0b866)] : [hex(0x47782e), hex(0x9cbc4e)];
  const straw = hex(0xdcc474);
  const light = k.solid.compact;
  const full = [48, 40, 58, 36, 52][v];
  const n = light ? Math.floor(full * 0.71) : full;
  const ts = light ? [0, 0.45, 0.78, 1] : [0, 0.32, 0.58, 0.82, 1];
  for (let i = 0; i < n; i++) {
    // A golden-angle spiral: upright blades in the middle, long arching ones around them.
    const a = i * 2.4 + v + rng() * 0.7;
    const edge = Math.sqrt((i + 0.5) / n);
    const r = edge * (v === 2 ? 0.17 : 0.11);
    const out: Vec = [Math.cos(a), 0, Math.sin(a)];
    const h = (1 - 0.34 * edge) * (0.7 + rng() * 0.45);
    const reach = 0.15 + edge * (0.45 + rng() * 0.45);
    const droop = edge * edge * (0.2 + rng() * 0.3);
    const pts = ts.map((t): Vec => {
      const d = r + reach * t * t;
      return [out[0] * d, h * (t * (1 + droop) - droop * t * t * t * 1.4), out[2] * d];
    });
    const turn = a + Math.PI / 2 + (rng() - 0.5) * 1.1;
    const tip = rng() < 0.18 ? mix(cols[1], straw, 0.65) : cols[1];
    blade(k.solid, pts, 0.034 + rng() * 0.018, [Math.cos(turn), 0, Math.sin(turn)], cols[0], tip, k.winter ? 0.28 : 0);
  }
  sizeTo(k.solid, [0.38, 0.5, 0.26, 0.38, 0.31][v], [0.99, 0.94, 1.09, 0.91, 0.91][v]);
  k.env = 0.4;
}

/** One frond: a thin midrib with paired leaflets which get smaller towards the tip. */
function frond(k: Kit, a: number, L: number, rise: number, pairs: number, g: [RGB, RGB, RGB], inner: boolean): void {
  const out: Vec = [Math.cos(a), 0, Math.sin(a)];
  const side: Vec = [-out[2], 0, out[0]];
  const bend = (k.rng() - 0.5) * 0.14;
  const at = (t: number): Vec => {
    const d = L * t * (inner ? 0.75 : 1);
    const s = L * bend * t * t;
    const y = 0.015 + rise * (2.3 * t - (inner ? 1.3 : 2) * t * t);
    return [out[0] * d + side[0] * s, y, out[2] * d + side[2] * s];
  };
  const snow = k.winter ? 0.26 : 0;
  const up: Vec = [0, 1, 0];
  const rib = hex(0x557430);
  const steps = 4;
  let prev: number[] = [];
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const w = 0.011 * (1 - t * 0.7);
    const q = at(t);
    const cur = [1, -1].map((s) => put(k.solid, add(q, scl(side, w * s)), up, rib, 0.85, 0));
    if (i > 0) {
      upward(k.solid, prev[0], prev[1], cur[1]);
      upward(k.solid, prev[0], cur[1], cur[0]);
    }
    prev = cur;
  }
  upward(k.solid, prev[0], prev[1], put(k.solid, at(1), up, rib, 0.95, 0));

  const gap = 0.8 / pairs;
  for (let j = 0; j <= pairs; j++) {
    const last = j === pairs;
    const t = last ? 0.95 : 0.14 + gap * j;
    const q = at(t);
    const tan = norm(sub(at(Math.min(1, t + 0.05)), at(t - 0.05)));
    const ll = L * (0.035 + 0.23 * (1 - t) ** 0.65 * smooth(0, 0.32, t));
    const half = L * gap * 0.62 * (1 - t * 0.45);
    const col = mix(g[1], g[2], t * 0.85);
    const ao = 0.72 + 0.26 * t;
    for (const sg of last ? [0] : [-1, 1]) {
      const d = last ? tan : norm(add(add(scl(tan, 0.5), scl(side, sg)), [0, -0.16, 0]));
      const w = last ? side : norm(sub(tan, scl(d, dot(tan, d))));
      // The two halves of a frond lean apart, so one catches more light.
      const lean = inner ? 0.8 : 0.35;
      const n = norm([out[0] * 0.2 + side[0] * sg * lean, inner ? 0.5 : 1, out[2] * 0.2 + side[2] * sg * lean]);
      const length = last ? ll * 1.8 : ll;
      const belly = add(q, scl(d, length * 0.42));
      const tip = add(add(q, scl(d, length)), [0, -length * 0.14, 0]);
      const base = put(k.solid, q, n, mix(g[0], col, 0.35), ao, 0);
      const front = put(k.solid, add(belly, scl(w, half)), n, col, ao, snow * t);
      const end = put(k.solid, tip, n, mix(col, g[2], 0.45), ao * 1.08, snow);
      const back = put(k.solid, add(belly, scl(w, -half)), n, mix(g[0], col, 0.7), ao, snow * t);
      upward(k.solid, base, front, end);
      upward(k.solid, base, end, back);
    }
  }
}

export function makeFern(k: Kit, v: number): void {
  const rng = k.rng;
  const n = [11, 8, 13, 9, 12][v];
  const pairs = k.solid.compact ? 12 : 16;
  const g = GREENS[(v + 1) % 5];
  // The young fronds in the middle stand up; the old ones around them arch to the ground.
  const young = Math.round(n * 0.3);
  for (let i = 0; i < n; i++) {
    const inner = i < young;
    const a = inner ? (i / young) * 6.2832 + v + 0.6 : ((i - young) / (n - young)) * 6.2832 + rng() * 0.35;
    const L = inner ? 0.4 + rng() * 0.08 : 0.58 + rng() * 0.14;
    const rise = inner ? 0.17 + rng() * 0.05 : 0.12 + rng() * 0.09;
    frond(k, a, L, rise, pairs, g, inner);
  }
  sizeTo(k.solid, [0.31, 0.46, 0.33, 0.32, 0.28][v], [1.28, 1.03, 1.49, 1.12, 1.3][v]);
  k.env = 0.6;
}

/** A round floating leaf with a notch, a turned-up rim and pale veins. 36 triangles. */
function pad(k: Kit, cx: number, cz: number, R: number, y: number, notch: number): void {
  const seg = 12;
  const up: Vec = [0, 1, 0];
  const deep = hex(0x2c5630);
  const green = hex(0x528a40);
  const vein = hex(0x93b85a);
  const edge = hex(0x6c7c38);
  const snow = k.winter ? 0.08 : 0;
  const centre = put(k.solid, [cx, y + 0.002, cz], up, vein, 1, 0);
  const inner: number[] = [];
  const rim: number[] = [];
  for (let s = 0; s <= seg; s++) {
    const ang = notch + 0.24 + (s / seg) * (6.2832 - 0.48);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const patch = clamp(0.5 + 0.6 * fbm((cx + c * R) * 9, 0, (cz + sn * R) * 9));
    const body = mix(deep, green, 0.35 + 0.65 * patch);
    inner.push(
      put(k.solid, [cx + c * R * 0.8, y, cz + sn * R * 0.8], up, s % 2 ? mix(body, vein, 0.55) : body, 1, snow * 0.5),
    );
    rim.push(
      put(
        k.solid,
        [cx + c * R * 1.02, y + 0.017, cz + sn * R * 1.02],
        norm([-c * 0.45, 1, -sn * 0.45]),
        mix(body, edge, 0.6),
        1.05,
        snow,
      ),
    );
  }
  for (let s = 0; s < seg; s++) {
    upward(k.solid, centre, inner[s], inner[s + 1]);
    upward(k.solid, inner[s], rim[s], rim[s + 1]);
    upward(k.solid, inner[s], rim[s + 1], inner[s + 1]);
  }
}

export function makeLily(k: Kit, v: number): void {
  const rng = k.rng;
  const pads = 3 + (v % 2);
  for (let p = 0; p < pads; p++) {
    const a = (p / pads) * 6.28 + rng();
    const r = p === 0 ? 0.05 : 0.22 + rng() * 0.15;
    const R = 0.17 + rng() * 0.07;
    pad(k, Math.cos(a) * r, Math.sin(a) * r * 0.9, R, 0.034 + 0.005 * p, rng() * 6.28);
  }
  // blossom
  const fc: Vec = [0.04 + 0.1 * Math.cos(v), 0.06, 0.03 + 0.1 * Math.sin(v)];
  const pink = v % 2 === 0 ? [hex(0xd69aae), hex(0xf6e4e4)] : [hex(0xe8e4d4), hex(0xfaf6ea)];
  if (!k.winter) {
    for (let ring = 0; ring < 2; ring++) {
      const n = ring === 0 ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832 + ring * 0.4;
        const u = norm([Math.cos(a) * (1 - ring * 0.35), 0.35 + ring * 0.8, Math.sin(a) * (1 - ring * 0.35)]);
        leaf(
          k.solid,
          fc,
          u,
          norm([-u[2], 0, u[0]]),
          0.12 - ring * 0.02,
          0.05,
          pink[0],
          pink[1],
          { hint: [0, 1, 0.1], fold: 0.1 },
          1.0,
        );
      }
    }
    blob(k.gloss, fc[0], fc[1] + 0.03, fc[2], 0.025, 0.02, 0.025, flat(hex(0xe0b030), 0.95), {
      detail: 1,
      bump: 0.1,
      cutY: -1,
    });
  }
  k.env = 0.1;
}

/** Outline of a pumpkin from the bottom to the dimple at the top: width and height as shares of R and 2H. */
const PROFILE: [number, number][] = [
  [0, 0.06],
  [0.56, 0],
  [0.9, 0.15],
  [1.03, 0.42],
  [0.98, 0.7],
  [0.78, 0.91],
  [0.48, 1],
  [0.2, 0.95],
  [0, 0.87],
];

/** A closed pumpkin with `ribs` rounded ribs, `cut` faces to each rib. */
function gourd(k: Kit, cx: number, cz: number, R: number, H: number, ribs: number, cut: number, turn: number): void {
  const p = k.gloss;
  const seg = ribs * cut;
  const last = PROFILE.length - 1;
  const bulge = (s: number): number => Math.sin((Math.PI * (s % cut)) / cut) ** 0.6;
  const point = (j: number, s: number): Vec => {
    const [w, h] = PROFILE[j];
    const a = (s / seg) * 6.2832 + turn;
    const r = w * R * (0.88 + 0.14 * bulge(s));
    return [cx + Math.cos(a) * r, 0.008 + h * H * 2, cz + Math.sin(a) * r];
  };
  const vertex = (j: number, s: number): number => {
    const pole = j === 0 || j === last;
    const q = point(j, s);
    let n: Vec = [0, j === 0 ? -1 : 1, 0];
    if (!pole) {
      // The normal follows the ribs, so that each one catches the light.
      const round = sub(point(j, (s + 1) % seg), point(j, (s + seg - 1) % seg));
      n = norm(cross(sub(point(j + 1, s), point(j - 1, s)), round));
    }
    const b = pole ? 0.3 : bulge(s);
    let c = mix(hex(0xa8440e), hex(0xf08c2a), 0.25 + 0.75 * b);
    c = mix(c, hex(0x6a7428), smooth(0.93, 1, PROFILE[j][1]) * (j > last - 3 ? 0.55 : 0));
    if (k.winter) c = snowed(mix(c, hex(0x8a5a3a), 0.18), q[0], q[1], q[2], n[1], 0.3);
    const col = bake(c, n[0], n[1], n[2], 0.72 + 0.32 * smooth(0, 0.8, PROFILE[j][1]));
    return p.v(q[0], q[1], q[2], n[0], n[1], n[2], col);
  };
  const rows: number[][] = [];
  for (let j = 0; j <= last; j++) {
    if (j === 0 || j === last) rows.push(new Array<number>(seg).fill(vertex(j, 0)));
    else rows.push(Array.from({ length: seg }, (_q, s) => vertex(j, s)));
  }
  for (let j = 0; j < last; j++) {
    for (let s = 0; s < seg; s++) {
      const t = (s + 1) % seg;
      if (j > 0) p.tri(rows[j][s], rows[j + 1][t], rows[j][t]);
      if (j < last - 1) p.tri(rows[j][s], rows[j + 1][s], rows[j + 1][t]);
    }
  }
  // stalk
  const top = 0.008 + H * 1.74;
  tube(
    k.solid,
    [
      [cx, top, cz],
      [cx + 0.008, top + H * 0.28, cz + 0.004],
      [cx + 0.03, top + H * 0.47, cz + 0.012],
      [cx + 0.08, top + H * 0.56, cz + 0.035],
    ],
    [R * 0.19, R * 0.11, R * 0.095, R * 0.1],
    (x, y, z, nx, ny, nz) =>
      bake(mix(hex(0x56662a), hex(0x9a8448), smooth(0, 1, fbm(x * 30, y * 30, z * 30))), nx, ny, nz, 0.95),
    { sides: 5, tip: true, ridge: 0.25 },
  );
}

/** A broad five-lobed leaf with a pale middle. Nine triangles. */
function lobed(k: Kit, c: Vec, a: number, size: number): void {
  const snow = k.winter ? 0.22 : 0;
  const up: Vec = [0, 1, 0];
  const centre = put(k.solid, c, up, hex(0x8cae4a), 0.95, snow * 0.5);
  const rim: number[] = [];
  const reach = [1.15, 0.72, 1, 0.7, 0.5, 0.7, 1, 0.72];
  for (let i = 0; i < reach.length; i++) {
    // The wide gap at the back is the notch where the stalk joins.
    const turn = i === 0 ? 0 : i < 4 ? i * 0.72 : i === 4 ? Math.PI : (i - 8) * 0.72;
    const r = size * (i === 4 ? 0.22 : reach[i]);
    const x = Math.cos(a + turn);
    const z = Math.sin(a + turn);
    const q: Vec = [c[0] + x * r, Math.max(0.012, c[1] + (i % 2 ? 0.012 : -0.028)), c[2] + z * r];
    const n = norm([x * 0.3, 1, z * 0.3]);
    rim.push(put(k.solid, q, n, i % 2 ? hex(0x35682c) : hex(0x55883a), 0.9, snow));
  }
  for (let i = 0; i < rim.length; i++) upward(k.solid, centre, rim[i], rim[(i + 1) % rim.length]);
}

export function makePumpkin(k: Kit, v: number): void {
  const light = k.solid.compact;
  const squash = [1, 1.04, 0.95, 1.02, 0.97][v];
  gourd(k, 0, 0, 0.3 / Math.sqrt(squash), 0.255 * squash, 9, light ? 3 : 4, v * 0.37);
  gourd(k, 0.35, 0.14, 0.16, 0.125 * squash, 9, light ? 2 : 3, v * 0.9);
  // vine over the shoulder of the big one and along the ground
  const vine = curve(
    [
      [0, 0.49 * squash, -0.02],
      [-0.14, 0.48 * squash, -0.18],
      [-0.28, 0.27, -0.28],
      [-0.5, 0.04, -0.23],
      [-0.46, 0.03, 0.15],
      [-0.28, 0.03, 0.4],
    ],
    9,
  );
  tube(
    k.solid,
    vine,
    vine.map((_q, i) => 0.022 * (1 - i / 10) + 0.006),
    flat(hex(0x4a6a2a), 1, k.winter ? 0.3 : 0),
    { sides: 3, tip: true },
  );
  const spots: [number, number, number][] = [
    [3, 2.2, 0.19],
    [4, 4.2, 0.15],
    [6, 2.8, 0.2],
    [7, 0.9, 0.14],
    [9, 1.2, 0.13],
  ];
  for (const [i, a, size] of spots) {
    const x = Math.cos(a + v * 0.5);
    const z = Math.sin(a + v * 0.5);
    lobed(k, add(vine[i], [x * size * 0.35, 0.07, z * size * 0.35]), a + v * 0.5, size);
  }
  k.env = 0.7;
}
