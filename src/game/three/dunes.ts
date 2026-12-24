import { hash2 } from '../../core/cond.ts';
import { add, cross, dot, hex, lerp, mix, norm, type Part, perp, type RGB, scl, sub, type Vec } from './flora/kit.ts';
import { type Land, noise, submerged } from './land.ts';

// Where the island is mostly seen from: above and to the south.
const EYE: Vec = [0, 0.75, 0.66];
// Sun-bleached straw in winter, with some sage left in it in summer.
const WINTER: RGB[] = [0xbfa15e, 0xd3b877, 0xa98a4c, 0xddcb94, 0x9d955f].map(hex);
const SUMMER: RGB[] = [0x8f9c50, 0xaca65a, 0xc6ad64, 0x7d9052, 0xd4bf7e].map(hex);
const FROST = hex(0xe6e4d6);

const shaded = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** A tapering, arching ribbon: two quads and a point. `side` is half its width at the root. */
function blade(part: Part, pts: Vec[], side: Vec, base: RGB, tip: RGB): void {
  // The sand material turns the normal over on a back face, and the camera can
  // go all the way round. A normal near level keeps the far side out of the
  // dark, and each face is wound to look at the usual camera.
  let face = norm(cross(sub(pts[3], pts[0]), side));
  if (dot(face, EYE) < 0) face = scl(face, -1);
  const lit = norm([face[0], 0.35, face[2]]);
  const put = (q: Vec, t: number): number => {
    const k = part.v(q[0], q[1], q[2], lit[0], lit[1], lit[2], mix(base, tip, t ** 0.75));
    // U of zero keeps the blade solid, and V past one lets its end sway.
    part.uv.push(0, 1 + t);
    return k;
  };
  let prev: number[] = [];
  for (let i = 0; i < 3; i++) {
    const w = 1 - i * i * 0.11;
    const cur = [put(add(pts[i], scl(side, w)), i / 3), put(sub(pts[i], scl(side, w)), i / 3)];
    if (i) {
      if (dot(cross(sub(pts[i], pts[i - 1]), side), EYE) > 0) part.quad(prev[0], prev[1], cur[1], cur[0]);
      else part.quad(prev[0], cur[0], cur[1], prev[1]);
    }
    prev = cur;
  }
  const end = put(pts[3], 1);
  if (dot(cross(sub(pts[3], pts[2]), side), EYE) > 0) part.tri(prev[0], prev[1], end);
  else part.tri(prev[0], end, prev[1]);
}

/** A slim, pointed ear of seed, round enough to read from every side. */
function seedHead(part: Part, at: Vec, axis: Vec, length: number, colour: RGB): void {
  const u = perp(axis),
    v = cross(axis, u);
  const put = (q: Vec, n: Vec, light: number): number => {
    const k = part.v(q[0], q[1], q[2], n[0], n[1], n[2], shaded(colour, light));
    part.uv.push(0, 2);
    return k;
  };
  const up: Vec = [0, 1, 0];
  const foot = put(sub(at, scl(axis, length * 0.12)), up, 0.75);
  const ring = [0, 1, 2].map((k) => {
    const a = (k * Math.PI * 2) / 3;
    const out = add(scl(u, Math.cos(a)), scl(v, Math.sin(a)));
    return put(add(add(at, scl(out, 0.017)), scl(axis, length * 0.25)), norm(add(out, up)), 0.95);
  });
  const end = put(add(at, scl(axis, length * 0.88)), up, 1.15);
  for (let k = 0; k < 3; k++) {
    part.tri(ring[k], ring[(k + 1) % 3], end);
    part.tri(ring[(k + 1) % 3], ring[k], foot);
  }
}

// A clump of dry marram: many fine blades that arch out of one tussock, and a
// few thin stalks with ears above them. Negative space between clumps matters
// to the shell hunt.
function sheaf(part: Part, x: number, y: number, z: number, h: number, seed: number, cold: boolean): void {
  const palette = cold ? WINTER : SUMMER;
  const blades = 22 + Math.floor(hash2(seed, 1, 48) * 12);
  const heads = 2 + Math.floor(hash2(seed, 2, 48) * 2);
  // All of a clump gives a little to one wind.
  const lean = 0.07 + 0.06 * hash2(seed, 3, 48);
  for (let n = 0; n < heads + blades; n++) {
    const f = (k: number) => hash2(n, seed, k + 750);
    const stalk = n < heads;
    // A golden-angle spiral fills the clump without rows or bare wedges.
    const a = n * 2.4 + f(0) * 0.9 + seed;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const edge = stalk ? 0.25 : Math.sqrt((n - heads + 0.5) / blades);
    const root = edge * (0.05 + 0.11 * f(3));
    const len = (stalk ? 1.12 + f(1) * 0.22 : lerp(1.3, 0.8, edge) * (0.75 + f(1) * 0.35)) * h;
    const sprawl = (stalk ? 0.2 + f(2) * 0.2 : 0.16 + edge * (0.35 + f(2) * 0.55)) * h;
    // Some outer blades have broken over and point back at the sand.
    const kink = stalk ? 0.06 : n % 6 === 5 ? 0.5 : 0.08 + f(4) * 0.22;
    const bow = (f(5) - 0.5) * 0.22 * h;
    const point = (t: number): Vec => {
      const out = root + t * t * sprawl;
      return [
        x + dx * out - dz * bow * t * t + t * t * lean,
        y - 0.033 + len * (t - kink * t ** 4) * (stalk ? 1.12 : 1.18),
        z + dz * out + dx * bow * t * t,
      ];
    };
    const pts = [0, 0.4, 0.73, 1].map(point);
    const turn = a + Math.PI / 2 + (f(6) - 0.5) * 1.7;
    const half = stalk ? 0.007 : 0.01 + f(7) * 0.01;
    const straw = palette[Math.floor(f(8) * palette.length)];
    const tip = cold ? mix(straw, FROST, f(9) * 0.45) : straw;
    const shade = 0.95 + f(10) * 0.3;
    blade(part, pts, [Math.cos(turn) * half, 0, Math.sin(turn) * half], shaded(straw, shade * 0.5), shaded(tip, shade));
    if (stalk) {
      const axis = norm(sub(pts[3], pts[2]));
      seedHead(part, pts[3], axis, 0.1 + f(11) * 0.05, mix(WINTER[3], WINTER[2], f(12)));
    }
  }
}

export function dune(part: Part, land: Land, i: number, j: number, cold: boolean): void {
  const seed = i + j * land.area.w;
  let edge = false;
  for (const [x, z] of [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ]) {
    const tile = land.tile(i + x, j + z);
    if (submerged(tile)) return;
    if (tile !== 's') edge = true;
  }
  const drift = noise(i * 0.449, j * 0.414, 730);
  // Wind leaves the open foreshore bare. Spear grass grips the upper
  // slopes and gathers against the stone boundary of the dunes.
  if (drift < (edge ? 0.411 : 0.688) || hash2(i, j, 74) > 0.827) return;
  const n = edge ? 3 : 2;
  for (let k = 0; k < n; k++) {
    const x = i + hash2(seed, k, 91),
      z = j + hash2(seed, k, 92);
    if (
      land.onTrack(x - 0.38, z) ||
      land.onTrack(x + 0.38, z) ||
      land.onTrack(x, z - 0.38) ||
      land.onTrack(x, z + 0.38)
    )
      continue;
    const y = land.ground(x, z);
    if (y < -0.102 || y > 0.157) continue;
    const h = (0.207 + 0.33 * hash2(seed, k, 93)) * (cold ? 0.732 : 1);
    sheaf(part, x, y, z, h, seed + k * 983, cold);
  }
}
