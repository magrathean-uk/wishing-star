// Reeds, mushroom and wheat.
import {
  add,
  bake,
  blob,
  cross,
  curve,
  dot,
  fbm,
  flat,
  hex,
  type Kit,
  lerp,
  leaf,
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
import { basal } from './shared.ts';

/** A narrow blade that tapers to a point. Two triangles a step, one at the tip. */
function reedBlade(p: Part, pts: Vec[], widths: number[], side: Vec, base: RGB, tip: RGB, ao: number, snow: number) {
  const n = pts.length - 1;
  const normal = norm(cross(side, sub(pts[n], pts[0])));
  // Mostly upward light, leaning to the face of the blade, so neighbours differ.
  const lit = norm([normal[0] * 0.45, 1, normal[2] * 0.45]);
  const flip = dot(cross(sub(pts[1], pts[0]), side), lit) > 0;
  const put = (q: Vec, i: number): number => {
    let c = mix(base, tip, (i / n) ** 1.4);
    if (snow > 0) c = snowed(c, q[0], q[1], q[2], lit[1], snow * (i / n));
    const cc = bake(c, lit[0], lit[1], lit[2], ao * (0.66 + 0.34 * smooth(0, 0.5, q[1])));
    return p.v(q[0], q[1], q[2], lit[0], lit[1], lit[2], cc);
  };
  let prev: number[] = [];
  for (let i = 0; i < n; i++) {
    const w = widths[i];
    const cur = [put(add(pts[i], scl(side, w)), i), put(sub(pts[i], scl(side, w)), i)];
    if (i > 0) {
      if (flip) p.quad(prev[0], prev[1], cur[1], cur[0]);
      else p.quad(prev[0], cur[0], cur[1], prev[1]);
    }
    prev = cur;
  }
  const end = put(pts[n], n);
  if (flip) p.tri(prev[0], prev[1], end);
  else p.tri(prev[0], end, prev[1]);
}

export function makeReeds(k: Kit, v: number): void {
  const rng = k.rng;
  const light = k.solid.compact;
  const cols: [RGB, RGB][] = [
    [hex(0x2f4a22), hex(0x6e9038)],
    [hex(0x44602a), hex(0x93a64a)],
    [hex(0x586a2c), hex(0xb4b056)],
    [hex(0x3a5630), hex(0x7ea050)],
    [hex(0x6e6232), hex(0xceb068)],
  ];
  const n = (light ? 44 : 62) + ((v * 3) % 5);
  const wind = v * 1.3;
  for (let i = 0; i < n; i++) {
    // A golden-angle spiral fills the clump without rows or bare wedges.
    const a = i * 2.4 + v + rng() * 0.8;
    const edge = Math.sqrt((i + 0.5) / n);
    const r = edge * (0.25 + rng() * 0.09);
    const b: Vec = [Math.cos(a) * r, -0.02, Math.sin(a) * r];
    const h = lerp(1.45, 0.72, edge) * (0.72 + rng() * 0.45);
    // Outer blades fan away from the middle, and all of them give a little to one wind.
    const lx = Math.cos(a) * (0.08 + 0.3 * edge * rng()) + Math.cos(wind) * 0.1;
    const lz = Math.sin(a) * (0.08 + 0.3 * edge * rng()) + Math.sin(wind) * 0.1;
    const kink = i % 11 === 6 ? 0.45 : 0.04 + rng() * 0.16;
    const at = (t: number): Vec => [
      b[0] + lx * h * t * t * 1.15,
      b[1] + h * (t - kink * t ** 4),
      b[2] + lz * h * t * t * 1.15,
    ];
    const ts = light ? [0, 0.42, 0.74, 1] : [0, 0.3, 0.57, 0.8, 1];
    const w = 0.016 + rng() * 0.013;
    const turn = a + Math.PI / 2 + (rng() - 0.5) * 1.6;
    const c = cols[i % 9 === 4 ? 4 : (i + v) % 4];
    reedBlade(
      k.solid,
      ts.map(at),
      ts.map((t) => w * (t < 0.3 ? 0.8 + t * 0.67 : 1 - ((t - 0.3) / 0.7) ** 2 * 0.75)),
      [Math.cos(turn), 0, Math.sin(turn)],
      c[0],
      c[1],
      0.82 + 0.22 * rng(),
      k.winter ? 0.38 : 0,
    );
  }
  // bulrush heads: rounded brown spikes with a thin dry tip
  const heads = 4 + (v % 2);
  const brown = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
    const fur = mix(hex(0x4c2a16), hex(0x8a582e), 0.5 + 0.5 * fbm(x * 30, y * 30, z * 30));
    return bake(k.winter ? snowed(fur, x, y, z, ny, 0.8) : fur, nx, ny, nz, 0.95);
  };
  for (let i = 0; i < heads; i++) {
    const a = i * 2.4 + v * 1.9;
    const r = 0.05 + rng() * 0.13;
    const b: Vec = [Math.cos(a) * r, -0.02, Math.sin(a) * r];
    const h = 0.98 + rng() * 0.42;
    const sway = 0.08 + rng() * 0.2;
    const top = add(b, [Math.cos(a) * sway, h, Math.sin(a) * sway]);
    const sp = curve([b, add(b, [Math.cos(a) * sway * 0.2, h * 0.55, Math.sin(a) * sway * 0.2]), top], 3);
    tube(
      k.solid,
      sp,
      sp.map((_q, j) => 0.015 - j * 0.0018),
      flat(hex(0x84943e)),
      { sides: 3 },
    );
    const axis = norm(sub(top, sp[2]));
    const up = (d: number): Vec => add(top, scl(axis, d));
    const long = 0.2 + rng() * 0.08;
    tube(k.solid, [up(-0.02), up(0.012), up(long - 0.03), up(long)], [0.012, 0.038, 0.037, 0.01], brown, {
      sides: 6,
    });
    tube(k.solid, [up(long - 0.01), up(long + 0.14 + rng() * 0.08)], [0.011, 0.002], flat(hex(0xb09a52)), {
      sides: 3,
    });
  }
  k.env = 1.5;
}

export function makeMushroom(k: Kit, v: number): void {
  const rng = k.rng;
  const n = 5 + (v % 2);
  for (let i = 0; i < n; i++) {
    const a = i * 2.3 + v;
    const r = i === 0 ? 0 : 0.14 + rng() * 0.14;
    const b: Vec = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const big = i === 0 ? 1 : 0.5 + rng() * 0.35;
    const h = 0.17 * big + 0.04;
    const red = i % 3 !== 2;
    const capR = (red ? 0.11 : 0.085) * big + 0.025;
    const lean: Vec = [(rng() - 0.5) * 0.05, 0, (rng() - 0.5) * 0.05];
    const top: Vec = [b[0] + lean[0], h, b[2] + lean[2]];
    const sp = curve([b, add(b, [lean[0] * 0.3, h * 0.5, lean[2] * 0.3]), top], 3);
    tube(
      k.solid,
      sp,
      [0.028 * big + 0.01, 0.022 * big + 0.008, 0.02 * big + 0.007, 0.02 * big + 0.007],
      (_x, y, _z, nx, ny, nz) =>
        bake(mix(hex(0xe8dec6), hex(0xc4b898), smooth(0.2, 0, y)), nx, ny, nz, 0.8 + 0.2 * smooth(0, h, y)),
      { sides: 6 },
    );
    blob(
      k.solid,
      top[0],
      top[1] + 0.01,
      top[2],
      capR,
      capR * 0.62,
      capR,
      (x, y, z, nx, ny, nz) => {
        if (red) {
          const spot = Math.abs(fbm(x * 55, y * 55, z * 55)) > 0.62 && ny > 0.3;
          const c = spot ? hex(0xf0e6cc) : mix(hex(0x9a1c24), hex(0xc02e2a), smooth(0.2, 1, ny));
          return bake(k.winter && ny > 0.5 ? mix(c, hex(0xe9eff5), 0.5) : c, nx, ny, nz, 0.95);
        }
        return bake(mix(hex(0x7a5232), hex(0xa27a4c), smooth(0.2, 1, ny)), nx, ny, nz, 0.95);
      },
      { detail: k.constrained ? 0 : 2, bump: 0.04, seed: i, cutY: 0.0 },
    );
    if (k.constrained) continue;
    // pale gill skirt under the cap
    blob(k.solid, top[0], top[1] + 0.005, top[2], capR * 0.92, 0.012, capR * 0.92, flat(hex(0xd8ccb0), 0.7), {
      detail: 1,
      bump: 0,
    });
  }
  basal(k, [0, 0.0, 0], 4, 0.14, 0.05, [hex(0x3c5a28), hex(0x6a8a3c)]);
  blob(
    k.solid,
    0.05,
    0.015,
    0.02,
    0.26,
    0.03,
    0.22,
    (x, y, z, nx, ny, nz) =>
      bake(mix(hex(0x4a6a2a), hex(0x7a9a3c), 0.5 + 0.5 * fbm(x * 12, y * 12, z * 12)), nx, ny, nz, 0.85),
    { detail: k.constrained ? 0 : 1, bump: 0.3, cutY: -0.1 },
  );
  k.env = 0.3;
}

export function makeWheat(k: Kit, _v: number): void {
  const rng = k.rng;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28;
    const r = Math.sqrt(rng()) * 0.3;
    const b: Vec = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const h = 0.75 + rng() * 0.3;
    const la = rng() * 6.28;
    const bend = 0.04 + rng() * 0.14;
    const top: Vec = [b[0] + Math.cos(la) * bend, h, b[2] + Math.sin(la) * bend];
    const sp = curve([b, add(b, [Math.cos(la) * bend * 0.1, h * 0.5, Math.sin(la) * bend * 0.1]), top], 4);
    const straw = mix(hex(0xa88a3c), hex(0xd2b45a), rng());
    tube(
      k.solid,
      sp,
      sp.map(() => 0.009),
      flat(straw, 0.9),
      { sides: 3 },
    );
    // ear: grain pairs
    const dir = norm([Math.cos(la) * 0.4, 1, Math.sin(la) * 0.4]);
    const side = perp(dir);
    const ear = mix(hex(0xc29a38), hex(0xe2c460), rng());
    for (let g = 0; g < 5; g++) {
      const q = add(top, scl(dir, g * 0.032));
      for (const sg of [-1, 1]) {
        const u = norm(add(scl(dir, 0.8), scl(side, 0.35 * sg)));
        leaf(
          k.solid,
          q,
          u,
          norm(cross(u, side)),
          0.09,
          0.02,
          ear,
          mix(ear, hex(0xf0dc90), 0.5),
          { hint: [0, 1, 0.2], fold: 0.1 },
          1.0,
        );
      }
    }
    const tip = add(top, scl(dir, 0.17));
    tube(
      k.solid,
      [add(top, scl(dir, 0.1)), tip, add(tip, scl(dir, 0.12))],
      [0.004, 0.003, 0.001],
      flat(hex(0xdcc678), 1),
      { sides: 3, tip: true },
    );
    if (i < 8) {
      const bb: Vec = sp[1];
      const u = norm([Math.cos(a + 1.5), 0.5, Math.sin(a + 1.5)]);
      leaf(k.solid, bb, u, perp(u), 0.3, 0.03, hex(0x8a8a3a), hex(0xc4b058), { hint: [0, 1, 0.1], droop: 0.1 });
    }
  }
  k.env = 1.1;
}
