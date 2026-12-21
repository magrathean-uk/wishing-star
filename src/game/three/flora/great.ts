// The Great Tree: a towering, richly garnished evergreen. lit = true adds the glowing gold star and glowing lights.
import { barkPaint, roots } from './broadleaf.ts';
import { bough, pineTrunk, skirt } from './conifer.ts';
import {
  add,
  bake,
  bead,
  clamp,
  curve,
  facet,
  hex,
  type Kit,
  leaf,
  lerp,
  mix,
  norm,
  type Part,
  perp,
  type RGB,
  scl,
  tube,
  type Vec,
  blob,
  fbm,
} from './kit.ts';

const GREAT_PAL = {
  shade: hex(0x0c2824),
  mid: hex(0x1a4a3a),
  light: hex(0x4a8a5e),
  tip: hex(0x8ab67e),
};
const BAUBLES: RGB[] = [
  hex(0x9b1c2a),
  hex(0xc99a2e),
  hex(0x9b1c2a),
  hex(0xe3d4b2),
  hex(0x6a1428),
  hex(0xc99a2e),
  hex(0x2f4f86),
];
const GOLD = hex(0xd9a63a);
const BRASS = hex(0xa97c32);

/** Hanging bulb: a six-sided bipyramid, flat-faceted. */
function bulb(p: Part, c: Vec, r: number, col: RGB, glow: boolean): void {
  const top: Vec = [c[0], c[1] + r * 0.7, c[2]];
  const bot: Vec = [c[0], c[1] - r * 1.25, c[2]];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 6.2832;
    const a1 = ((i + 1) / n) * 6.2832;
    const A: Vec = [c[0] + Math.cos(a0) * r, c[1], c[2] + Math.sin(a0) * r];
    const B: Vec = [c[0] + Math.cos(a1) * r, c[1], c[2] + Math.sin(a1) * r];
    const am = (a0 + a1) / 2;
    const out: Vec = [Math.cos(am), 0, Math.sin(am)];
    const lightK = 0.8 + 0.3 * Math.max(0, -out[0] * 0.52 + out[2] * 0.36 + 0.3);
    const cc: RGB = glow ? [col[0] * lightK, col[1] * lightK, col[2] * lightK] : bake(col, out[0], 0.1, out[2], 0.95);
    facet(p, top, A, B, [out[0], 0.5, out[2]], glow ? cc : bake(col, out[0], 0.6, out[2], 0.95));
    facet(p, bot, A, B, [out[0], -0.5, out[2]], cc);
  }
}

function star(p: Part, c: Vec, Ro: number, Rs: number, Ri: number, depth: number): void {
  const F: Vec = [c[0], c[1], c[2] + depth];
  const Bk: Vec = [c[0], c[1], c[2] - depth];
  const tips: Vec[] = [];
  const val: Vec[] = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * 6.2832;
    const r = i % 2 === 0 ? Ro : Rs;
    tips.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]);
    const av = a + 0.31416;
    val.push([c[0] + Math.cos(av) * Ri, c[1] + Math.sin(av) * Ri, c[2]]);
  }
  const bright: RGB = [1.0, 0.86, 0.42];
  const dark: RGB = [0.86, 0.5, 0.12];
  for (let i = 0; i < 10; i++) {
    const t = tips[i];
    const v0 = val[(i + 9) % 10];
    const v1 = val[i];
    for (const [a, b, par] of [
      [v0, t, 0],
      [t, v1, 1],
    ] as [Vec, Vec, number][]) {
      for (const side of [1, -1]) {
        const apex = side > 0 ? F : Bk;
        const fn = norm([(a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1], side * depth * 2.2]);
        const d = Math.max(0, fn[0] * -0.52 + fn[1] * 0.78 + fn[2] * 0.36);
        const k = clamp(d * 1.1 + (par ? 0.08 : -0.06) + (side > 0 ? 0.12 : -0.2));
        facet(p, apex, a, b, [fn[0], fn[1], fn[2]], mix(dark, bright, k));
      }
    }
  }
}

export function makeGreatTree(k: Kit, lit: boolean): void {
  const rng = k.rng;
  const snow = k.winter ? 0.6 : 0;
  const bark = barkPaint(
    k,
    { dark: hex(0x2a1d16), mid: hex(0x4f3829), light: hex(0x7a5a40), mark: hex(0x20170f) },
    'rough',
    1.7,
    0.4,
  );
  const tipY = 6.1;
  pineTrunk(k, tipY + 0.15, 0.34, bark, 0, 3);
  roots(k, 8, 0.34, bark);
  // moss-capped stones between the roots, cosy and worn
  for (let i = 0; i < 4; i++) {
    const a = 0.6 + i * 1.7;
    const rr = 0.78 + (i % 2) * 0.22;
    blob(
      k.solid,
      Math.cos(a) * rr,
      0.05,
      Math.sin(a) * rr,
      0.17,
      0.11,
      0.14,
      (x, y, z, nx, ny, nz) => {
        const moss = ny > 0.35 && fbm(x * 7, y * 7, z * 7) > -0.3;
        const base = moss ? hex(0x5a6e30) : hex(0x7a746a);
        return bake(k.winter && ny > 0.4 ? mix(base, hex(0xeaf0f6), 0.8) : base, nx, ny, nz, 0.9);
      },
      { detail: 1, bump: 0.22, seed: i },
    );
  }

  // On low-power graphics keep the same outline, crown and strands of
  // light. Most of the small overlapping needles sit below a pixel.
  const tiers = k.constrained ? 9 : 12;
  const y0 = 1.3;
  const yTop = 5.85;
  const Rmax = 1.95;
  const boughs: { pts: Vec[]; tier: number; az: number; R: number; y: number }[] = [];
  const tierR: number[] = [];
  const tierY: number[] = [];
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1);
    const y = lerp(y0, yTop, u ** 0.92);
    const R = Rmax * (1 - u) ** 0.82 + 0.2;
    tierR.push(R);
    tierY.push(y);
    const n = Math.round((5 + (8 * R) / Rmax) * (k.constrained ? 0.82 : 1));
    const rot = rng() * 6.28;
    skirt(k, y - 0.04, R * 0.95, 0.42 * (1 - u * 0.5), n + 2, GREAT_PAL, snow, rot);
    for (let i = 0; i < n; i++) {
      const az = rot + (i / n) * 6.2832 + (rng() - 0.5) * 0.3;
      const L = R * (0.9 + rng() * 0.18);
      const segs = k.constrained ? 4 : u < 0.4 ? 7 : u < 0.75 ? 6 : 5;
      const pts = bough(k, [0, y + (rng() - 0.5) * 0.06, 0], az, {
        segs,
        length: L,
        droop: 0.55 + 0.25 * (1 - u),
        curl: 0.2 + 0.1 * (1 - u),
        frondLen: 0.42 + 0.2 * (R / Rmax),
        frondWid: 0.11 + 0.04 * (R / Rmax),
        top: true,
        under: false,
        spine: !k.constrained && u < 0.85,
        pal: GREAT_PAL,
        snow,
        sag: 0.12,
        ao: 0.66 + 0.34 * u,
      });
      boughs.push({ pts, tier: t, az, R, y });
    }
  }
  // crown brush
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283;
    const d = norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]);
    leaf(
      k.solid,
      [0, tipY - 0.5, 0],
      d,
      norm([-d[2], 0, d[0]]),
      0.62,
      0.16,
      GREAT_PAL.mid,
      GREAT_PAL.tip,
      { hint: [0, 1, 0] },
      1,
      snow,
    );
  }

  // Sampling the branches with replacement used to put several colours
  // on the exact same surface. Find a clear spot without consuming the
  // next random number, so the rest of the lights keep their positions.
  const ornaments: { c: Vec; r: number }[] = [];
  const clear = (c: Vec, r: number) => {
    for (const o of ornaments) {
      const dx = o.c[0] - c[0],
        dy = o.c[1] - c[1],
        dz = o.c[2] - c[2];
      if (dx * dx + dy * dy + dz * dz < (r + o.r + 0.018) ** 2) return false;
    }
    ornaments.push({ c, r });
    return true;
  };
  // ---- baubles hung under outer boughs
  for (let i = 0; i < (k.constrained ? 44 : 70); i++) {
    const start = Math.floor(rng() * boughs.length);
    if (boughs[start].tier < 1 || boughs[start].tier > tiers - 3) continue;
    const s = 0.78 + rng() * 0.22;
    const col = BAUBLES[Math.floor(rng() * BAUBLES.length)];
    for (let j = 0; j < boughs.length; j++) {
      const cand = boughs[(start + j) % boughs.length];
      if (cand.tier < 1 || cand.tier > tiers - 3) continue;
      const idx = Math.round(s * (cand.pts.length - 1));
      const q = cand.pts[idx];
      const r = lerp(0.12, 0.17, cand.R / Rmax);
      const drop = 0.1 + r;
      const c: Vec = [q[0], q[1] - drop, q[2]];
      if (!clear(c, r)) continue;
      // Reflected fairy light should keep the glass colour. A constant
      // amber emission turned even the blue and red baubles brown.
      bead(lit ? k.glow : k.gloss, c, r, col, 1, 0.7);
      // gold cap and hanger
      bead(k.gloss, [c[0], c[1] + r * 0.95, c[2]], r * 0.3, GOLD, 0, 0.5);
      tube(
        k.gloss,
        [
          [q[0], q[1] - 0.01, q[2]],
          [c[0], c[1] + r, c[2]],
        ],
        [0.006, 0.006],
        (_x, _y, _z, nx, ny, nz) => bake(BRASS, nx, ny, nz),
        { sides: 3 },
      );
      break;
    }
  }
  // ---- small gold stars among the boughs
  for (let i = 0; i < 9; i++) {
    const cand = boughs[Math.floor(rng() * boughs.length)];
    if (cand.tier < 2 || cand.tier > tiers - 3) continue;
    const q = cand.pts[Math.min(cand.pts.length - 1, 3)];
    const c: Vec = [q[0], q[1] + 0.02, q[2] + 0.1];
    if (clear(c, 0.1)) star(lit ? k.lit : k.gloss, c, 0.1, 0.06, 0.045, 0.02);
  }
  // ---- red bows
  for (let i = 0; i < 7; i++) {
    const cand = boughs[Math.floor(rng() * boughs.length)];
    if (cand.tier < 2 || cand.tier > tiers - 4) continue;
    const q = cand.pts[cand.pts.length - 2];
    const red = hex(0x8c1626);
    const paintRed = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB =>
      bake(red, nx, ny, nz, 0.95 + 0.05 * fbm(x * 9, y * 9, z * 9));
    const bc: Vec = [q[0], q[1] + 0.06, q[2]];
    if (!clear(bc, 0.17)) continue;
    const side = perp(norm([q[0], 0, q[2]]));
    blob(k.solid, bc[0] + side[0] * 0.09, bc[1], bc[2] + side[2] * 0.09, 0.09, 0.05, 0.045, paintRed, {
      detail: 0,
      bump: 0.05,
    });
    blob(k.solid, bc[0] - side[0] * 0.09, bc[1], bc[2] - side[2] * 0.09, 0.09, 0.05, 0.045, paintRed, {
      detail: 0,
      bump: 0.05,
    });
    blob(k.solid, bc[0], bc[1], bc[2], 0.035, 0.035, 0.035, paintRed, { detail: 0, bump: 0 });
    for (const sg of [-1, 1]) {
      leaf(
        k.solid,
        bc,
        norm([sg * 0.4 * side[0], -1, sg * 0.4 * side[2]]),
        norm(side),
        0.2,
        0.045,
        red,
        mix(red, hex(0x5a0f1a), 0.4),
        { hint: [0, 0.5, 0.5] },
      );
    }
  }

  // ---- fairy lights: spiralling strings that swag between boughs, plus cascading drops
  const wire: RGB = hex(0x8a6a2c);
  const bulbCol: RGB = lit ? hex(0xffcf68) : hex(0xb59a62);
  const surf = (y: number): number => {
    // outer foliage radius at height y
    const u = clamp((y - y0) / (yTop - y0));
    return Rmax * (1 - u) ** 0.82 * 0.8 + 0.12;
  };
  const strings = 4;
  for (let sIdx = 0; sIdx < strings; sIdx++) {
    const turns = 3.4 + sIdx * 0.2;
    const a0 = (sIdx / strings) * 6.283;
    const N = k.constrained ? 48 : 76;
    const pts: Vec[] = [];
    for (let i = 0; i <= N; i++) {
      const tau = i / N;
      const y = lerp(5.55, 1.35, tau);
      const ang = a0 + tau * turns * 6.283;
      const swag = 0.15 * Math.abs(Math.sin(tau * turns * Math.PI * 2));
      const rr = surf(y - swag) + 0.04;
      pts.push([Math.cos(ang) * rr, y - swag, Math.sin(ang) * rr]);
    }
    tube(
      k.gloss,
      pts,
      pts.map(() => 0.012),
      (_x, _y, _z, nx, ny, nz) => bake(wire, nx, ny, nz, 1),
      { sides: 3 },
    );
    for (let i = 3; i <= N; i += 2) {
      const q = pts[i];
      bulb(lit ? k.glow : k.gloss, [q[0], q[1] - 0.03, q[2]], 0.058, bulbCol, lit);
    }
  }
  // cascading strands from the outer tips of the lower tiers
  const hung = new Set<Vec>();
  for (let i = 0; i < (k.constrained ? 15 : 26); i++) {
    const cand = boughs[Math.floor(rng() * boughs.length)];
    if (cand.tier > 10 || cand.tier < 1) continue;
    const q = cand.pts[cand.pts.length - 1];
    const len = 0.35 + rng() * 0.4;
    if (hung.has(q)) continue;
    hung.add(q);
    const pts: Vec[] = [q, [q[0], q[1] - len * 0.5, q[2]], [q[0], q[1] - len, q[2]]];
    tube(k.gloss, pts, [0.01, 0.01, 0.01], (_x, _y, _z, nx, ny, nz) => bake(wire, nx, ny, nz, 1), { sides: 3 });
    for (let j = 1; j <= 3; j++)
      bulb(lit ? k.glow : k.gloss, [q[0], q[1] - (len * j) / 3 + 0.04, q[2]], 0.05, bulbCol, lit);
  }
  // ---- garlands: gold beads and berry-red beads, swagged in gentler spirals
  for (let g = 0; g < 2; g++) {
    const col = g === 0 ? GOLD : hex(0x9b1c2a);
    const a0 = 1.2 + g * 3.1;
    const N = k.constrained ? 30 : 44;
    for (let i = 0; i <= N; i++) {
      const tau = i / N;
      const y = lerp(5.1, 1.6, tau);
      const ang = a0 + tau * 3.0 * 6.283;
      const swag = 0.2 * Math.abs(Math.sin(tau * 3.0 * 6.283 * 0.5 * 2));
      const rr = surf(y - swag) + 0.07;
      bead(k.gloss, [Math.cos(ang) * rr, y - swag, Math.sin(ang) * rr], 0.034, col, 0, 0.6);
    }
  }

  // ---- crown
  if (lit) {
    k.glow.tris;
    star(k.glow, [0, tipY + 0.36, 0.02], 0.44, 0.25, 0.16, 0.14);
    // brass collar holding the star
    tube(
      k.gloss,
      [
        [0, tipY - 0.05, 0],
        [0, tipY + 0.12, 0],
      ],
      [0.04, 0.05],
      (_x, _y, _z, nx, ny, nz) => bake(BRASS, nx, ny, nz),
      { sides: 6 },
    );
  } else {
    const red = hex(0x8c1626);
    const bc: Vec = [0, tipY + 0.3, 0];
    const pr = (_x: number, _y: number, _z: number, nx: number, ny: number, nz: number): RGB =>
      bake(red, nx, ny, nz, 0.97);
    tube(
      k.gloss,
      [
        [0, tipY - 0.05, 0],
        [0, tipY + 0.2, 0],
        [0, tipY + 0.44, 0],
      ],
      [0.035, 0.024, 0.004],
      (_x, _y, _z, nx, ny, nz) => bake(BRASS, nx, ny, nz),
      { sides: 5, tip: true },
    );
    blob(k.solid, 0.17, bc[1], 0, 0.17, 0.09, 0.08, pr, { detail: 1, bump: 0.06 });
    blob(k.solid, -0.17, bc[1], 0, 0.17, 0.09, 0.08, pr, { detail: 1, bump: 0.06 });
    blob(k.solid, 0, bc[1], 0, 0.07, 0.07, 0.07, pr, { detail: 0, bump: 0 });
    for (const sg of [-1, 1])
      leaf(
        k.solid,
        [0, bc[1], 0.03],
        norm([sg * 0.5, -1, 0.3]),
        [0, 0, 1],
        0.38,
        0.07,
        red,
        mix(red, hex(0x5a0f1a), 0.4),
        { hint: [0, 0.4, 0.9] },
      );
  }
  void curve;
  void add;
  void scl;
  void tierR;
  void tierY;
}
