// Rounded woodland travellers. Hip/knee and shoulder/elbow lengths agree
// with the pivot points in biped.ts, including the mitten used by tools.
import type { Dims, Part } from './biped.ts';
import { MeshBuilder, mix, shade, type V3 } from './kit.ts';
import type { Look } from './people.ts';

const cream = 0xffe4b1,
  brass = 0xf0b956,
  leather = 0x69402b,
  sole = 0x40231c;
const folk = new Set(['koala', 'pup', 'rabbit', 'pig', 'bear', 'cat', 'tapir']);
export function traveller(L: Look): boolean {
  return folk.has(L.kind) && L.outfit !== 'bare' && L.outfit !== 'armor';
}
export function smallFrame(L: Look, s: number, d: Dims): Dims {
  const round = L.kind === 'bear' || L.kind === 'koala' || L.kind === 'pig';
  const high = L.kind === 'rabbit';
  const leg = round ? 0.204 : high ? 0.221 : 0.237;
  return {
    ...d,
    hipY: (leg * 2 + 0.082) * s,
    L1: leg * s,
    L2: leg * s,
    legX: (round ? 0.106 : 0.092) * s,
    shX: (round ? 0.222 : 0.205) * s,
    waistY: 0.123 * s,
    shY: 0.294 * s,
    neckY: 0.366 * s,
    arm1: 0.207 * s,
    arm2: 0.193 * s,
    ankle: 0.082 * s,
  };
}
function part(b: MeshBuilder, s: number, name: string): Part {
  const g = b.build(name);
  g.scale(s, s, s);
  g.computeBoundingSphere();
  return { matte: g };
}
function trace(b: MeshBuilder, path: V3[], thin: number, c: number) {
  for (let i = 1; i < path.length; i++) b.limb(path[i - 1]!, path[i]!, thin, thin, c, { seg: 5, caps: false });
}
function travelCoat(L: Look, d: Dims, s: number) {
  const b = new MeshBuilder(),
    p = new MeshBuilder();
  const wide = d.shX / s > 0.213;
  const width = wide ? 1.065 : 0.955;
  const depth = wide ? 0.897 : 0.842;
  const dress = L.outfit === 'dress' || L.outfit === 'robe' || L.outfit === 'apron';
  const dungarees = L.outfit === 'overalls';
  const coat = L.top;
  const bib = dungarees ? L.bottom : coat;
  const edge = L.top2 ?? cream;
  const lower = dress ? 0.281 : 0.211;
  const radius = dress ? 0.277 : 0.244;
  const bottom = 0.123 - lower;
  b.lathe(
    [0, 0, 0],
    [
      [0, -0.088],
      [0.199, -0.082],
      [0.222, -0.053],
      [0.227, 0.083],
      [0.218, 0.162],
      [0.214, 0.248],
      [0.19, 0.297],
      [0.144, 0.33],
      [0, 0.33],
    ],
    coat,
    { scl: [width, 1, depth], seg: 18, mot: 0.11 },
  );
  p.lathe(
    [0, 0, 0],
    [
      [0, bottom],
      [radius - 0.02, bottom],
      [radius, bottom + 0.023],
      [radius - 0.007, -0.009],
      [0.221, 0.113],
      [0.211, 0.15],
      [0, 0.151],
    ],
    bib,
    { scl: [width, 1, depth], seg: 18, mot: 0.11 },
  );
  p.cyl([0, bottom + 0.036, 0], radius, radius + 0.002, 0.024, dungarees ? shade(bib, 1.31) : edge, {
    seg: 20,
    scl: [width, 1, depth],
  });
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    p.ell(
      [Math.sin(a) * (radius - 0.001) * width, bottom + 0.037, Math.cos(a) * (radius - 0.001) * depth],
      [0.007, 0.008, 0.007],
      brass,
      { seg: 4 },
    );
  }
  for (const side of [-1, 1]) {
    if (dungarees) {
      b.box([0.118 * side, 0.185, 0.153], [0.049, 0.257, 0.046], 0.011, L.bottom, { rot: [-0.26, 0, side * -0.109] });
      b.ell([0.134 * side, 0.29, -0.023], [0.046, 0.046, 0.183], L.bottom, { rot: [0.15, 0, 0], seg: 10 });
      b.box([0.118 * side, 0.166, -0.156], [0.049, 0.313, 0.05], 0.012, L.bottom);
      b.ell([0.117 * side, 0.116, 0.19], [0.02, 0.02, 0.016], brass, { seg: 7 });
    } else {
      p.box([side * 0.143, 0.016, 0.146], [0.102, 0.108, 0.052], 0.024, shade(coat, 0.87), {
        rot: [0, side * 0.56, side * 0.139],
      });
      p.ell([side * 0.163, 0.04, 0.167], [0.012, 0.012, 0.008], brass, { seg: 6 });
    }
  }
  if (dungarees) {
    b.box([0, 0.042, 0.184], [0.28, 0.209, 0.046], 0.024, bib);
    b.box([0, 0.036, 0.213], [0.152, 0.086, 0.027], 0.012, shade(bib, 1.42));
    b.star([0, 0.036, 0.23], 0.033, 0.009, brass);
  } else {
    b.box([0, 0.096, 0.222 * depth], [0.025, 0.227, 0.018], 0.007, shade(coat, 0.74));
    for (let i = 0; i < 3; i++)
      b.ell([0, 0.006 + 0.072 * i, 0.223 * depth + 0.015], [0.017, 0.016, 0.01], brass, { seg: 7 });
    if (L.kind === 'koala' || L.kind === 'rabbit') {
      for (const s0 of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const a = s0 * (0.21 + i * 0.255);
          const x = 0.221 * width * Math.sin(a),
            z = 0.223 * depth * Math.cos(a);
          trace(
            b,
            [
              [x - 0.018, 0.093, z + s0 * 0.017],
              [x, 0.064, z + 0.005],
              [x + 0.018, 0.093, z - s0 * 0.017],
            ],
            0.006,
            edge,
          );
        }
    }
  }
  const scarf =
    L.scarf ?? (L.kind === 'koala' ? 0xc3402a : L.kind === 'rabbit' ? 0x358768 : L.kind === 'pig' ? 0x8d3346 : edge);
  b.ell([0, 0.303, -0.022], [0.237, 0.084, 0.213], shade(scarf, 0.72), { seg: 15 });
  b.ring([0, 0.322, 0.006], 0.188, 0.052, scarf, {
    rot: [Math.PI / 2, 0, -0.12],
    seg: 16,
    scl: [1.02, 0.92, 1],
    mot: 0.14,
  });
  b.ring([0, 0.286, 0.005], 0.193, 0.044, shade(scarf, 0.92), {
    rot: [Math.PI / 2, -0.09, 0],
    seg: 16,
    scl: [1.08, 0.927, 1],
  });
  b.ell([-0.127, 0.269, 0.164], [0.076, 0.06, 0.051], scarf, { seg: 8 });
  b.box([-0.137, 0.183, 0.181], [0.103, 0.211, 0.043], 0.017, scarf, { rot: [-0.041, -0.42, -0.21] });
  b.box([-0.158, 0.108, 0.186], [0.108, 0.016, 0.049], 0.004, cream, { rot: [-0.041, -0.42, -0.21] });
  for (let i = 0; i < 4; i++)
    b.limb([-0.19 + i * 0.021, 0.086, 0.183], [-0.192 + i * 0.021, 0.044 + i * 0.005, 0.19], 0.008, 0.009, scarf, {
      seg: 5,
      caps: false,
    });
  b.star([0.098, 0.235, 0.217], 0.04, 0.009, brass, { rot: [0, 0.28, 0.11] });
  if (L.pack) {
    b.box([0, 0.11, -0.218], [0.33, 0.321, 0.17], 0.052, L.pack);
    b.box([0, 0.169, -0.302], [0.322, 0.149, 0.061], 0.029, shade(L.pack, 1.29));
    b.box([0, 0.102, -0.337], [0.066, 0.047, 0.016], 0.009, brass);
  }
  return { hips: part(p, s, 'coat.hem'), torso: part(b, s, 'coat') };
}

export function outfit(L: Look, s: number, D: Dims) {
  const mk = (side: number) => {
    const u = new MeshBuilder(),
      f = new MeshBuilder(),
      t = new MeshBuilder(),
      sh = new MeshBuilder(),
      ft = new MeshBuilder();
    const a = D.arm1 / s,
      b = D.arm2 / s,
      d = D.L1 / s,
      e = D.L2 / s;
    const sleeve = L.top;
    const cuff = L.top2 ?? cream;
    const boot = L.shoe ?? leather;
    const paw = L.skin;
    u.limb([0, 0, 0], [0, -a, 0], 0.084, 0.073, sleeve, { seg: 10, mot: 0.1 });
    u.ell([0, -0.034, 0], [0.094, 0.097, 0.094], sleeve, { seg: 10 });
    f.limb([0, 0, 0], [0, 0.077 - b, 0], 0.075, 0.069, sleeve, { seg: 10 });
    f.cyl([0, 0.057 - b, 0], 0.079, 0.076, 0.063, cuff, { seg: 11, mot: 0.16 });
    f.cyl([0, 0.067 - b, 0], 0.082, 0.08, 0.013, shade(sleeve, 0.82), { seg: 11 });
    f.ell([0, -b - 0.015, 0], [0.068, 0.081, 0.073], paw, { seg: 10, mot: 0.11 });
    f.ell([-side * 0.043, -b + 0.003, 0.055], [0.028, 0.045, 0.031], paw, { seg: 7 });
    for (let i = -1; i <= 1; i++)
      f.ell([side * 0.034, -b - 0.055, i * 0.028], [0.028, 0.033, 0.019], mix(paw, cuff, 0.097), { seg: 6 });
    t.limb([0, 0.013, 0], [0, -d, 0], 0.096, 0.081, L.bottom, { seg: 11 });
    sh.limb([0, 0, 0], [0, -e * 0.61, 0], 0.082, 0.069, L.bottom, { seg: 11 });
    sh.cyl([0, -e + 0.077, 0], 0.085, 0.071, 0.15, boot, { seg: 11 });
    sh.cyl([0, -e + 0.138, 0], 0.094, 0.09, 0.054, shade(boot, 1.39), { seg: 11 });
    sh.cyl([0, -e + 0.167, 0], 0.088, 0.089, 0.018, cuff, { seg: 11 });
    sh.ell([side * 0.09, -e + 0.121, 0.009], [0.012, 0.025, 0.024], brass, { seg: 6 });
    ft.ell([0, -0.028, 0.035], [0.081, 0.053, 0.114], boot, { seg: 11 });
    ft.cyl([0, -0.063, 0.04], 0.084, 0.084, 0.034, sole, { seg: 12, scl: [1, 1, 1.44] });
    ft.cyl([0, -0.017, 0], 0.073, 0.074, 0.051, boot, { seg: 10 });
    for (let i = 0; i < 2; i++)
      ft.limb(
        [-0.043, 0.014 - i * 0.004, 0.056 + i * 0.022],
        [0.043, 0.014 - i * 0.004, 0.056 + i * 0.022],
        0.005,
        0.005,
        cuff,
        { seg: 5, caps: false },
      );
    return {
      u: part(u, s, 'sleeve'),
      f: part(f, s, 'paw'),
      t: part(t, s, 'breeches'),
      sh: part(sh, s, 'boot'),
      ft: part(ft, s, 'toe'),
    };
  };
  const l = mk(1),
    r = mk(-1);
  return {
    ...travelCoat(L, D, s),
    uL: l.u,
    fL: l.f,
    uR: r.u,
    fR: r.f,
    tL: l.t,
    tR: r.t,
    sL: l.sh,
    sR: r.sh,
    ftL: l.ft,
    ftR: r.ft,
  };
}
