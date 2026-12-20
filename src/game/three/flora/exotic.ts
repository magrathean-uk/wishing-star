// Palm, banana, blocky oak, burnt tree, thorn bush, stump and fallen gum.
import { barkPaint, litter, roots, type Pal } from './broadleaf.ts';
import {
  add,
  bake,
  bead,
  blob,
  clamp,
  curve,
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
  perp,
  ribbon,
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
    const rach = curve(cs, 4);
    tube(
      k.solid,
      rach,
      rach.map((_q, j) => 0.022 * (1 - j / rach.length) + 0.006),
      flat(hex(0x6a7a3a)),
      { sides: 3, tip: true },
    );
    const stations = 10;
    for (let j = 1; j <= stations; j++) {
      const t = j / (stations + 1);
      const idx = Math.min(rach.length - 2, Math.round(t * (rach.length - 1)));
      const q = rach[idx];
      const tan = norm(sub(rach[idx + 1], rach[idx]));
      const ll = 0.8 * Math.sin(Math.PI * (0.1 + 0.9 * t) * 0.9) * (0.6 + 0.4 * (1 - t * 0.5));
      for (const sg of [-1, 1]) {
        const d = norm(add(add(scl(tan, 0.45), scl(side, 0.95 * sg)), [0, -0.5 - t * 0.35, 0]));
        const tone = clamp(0.3 + 0.5 * (1 - t) + (rng() - 0.5) * 0.3);
        leaf(
          k.solid,
          q,
          d,
          norm([-d[2], 0.2, d[0]]),
          ll,
          0.17,
          mix(pal.shade, pal.mid, tone),
          mix(pal.mid, pal.tip, t),
          { hint: norm([0, 0.85, 0.2]), droop: 0.06, fold: 0.1 },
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
export function makeBanana(k: Kit, v: number, picked = false): void {
  const rng = k.rng;
  const H = lerp(3.0, 3.7, VAR_H[v]);
  const nStem = v === 2 ? 2 : v === 4 ? 4 : 3;
  const pal = { shade: hex(0x24562a), mid: hex(0x3f7e34), light: hex(0x78ac48) };
  let bunchDone = false;
  for (let s = 0; s < nStem; s++) {
    const a = s * 2.4 + v;
    const off: Vec = s === 0 ? [0, 0, 0] : [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3];
    const h = H * (s === 0 ? 0.62 : 0.5 + rng() * 0.1);
    const lean: Vec = [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12];
    const path = curve(
      [
        [off[0], -0.04, off[2]],
        [off[0] + lean[0] * 0.5, h * 0.5, off[2] + lean[2] * 0.5],
        [off[0] + lean[0], h, off[2] + lean[2]],
      ],
      6,
    );
    const stemP = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
      const streak = fbm(x * 12, y * 1.5, z * 12);
      let c = mix(hex(0x6f8a3a), hex(0x9aa850), smooth(-0.3, 0.8, streak));
      if (y < 0.6) c = mix(c, hex(0x6a5a34), 0.5 * (1 - y / 0.6));
      return bake(k.winter ? snowed(c, x, y, z, ny, 0.5) : c, nx, ny, nz, 0.7 + 0.3 * smooth(0, 1, y));
    };
    tube(
      k.solid,
      path,
      path.map((_q, i) => 0.14 * lerp(1.15, 0.7, i / (path.length - 1))),
      stemP,
      { sides: 8, ridge: 0.06, seed: s },
    );
    const top = path[path.length - 1];
    const nL = 6;
    for (let l = 0; l < nL; l++) {
      const az = a + (l / nL) * 6.2832 + rng() * 0.5;
      const out: Vec = [Math.cos(az), 0, Math.sin(az)];
      const L = 1.35 + rng() * 0.4;
      const up = l === 0 ? 1.3 : 0.5 + rng() * 0.5;
      const pts: Vec[] = [];
      for (let q = 0; q <= 6; q++) {
        const t = q / 6;
        pts.push([
          top[0] + out[0] * L * t,
          top[1] + 0.05 + up * L * 0.45 * Math.sin(Math.PI * t * 0.8) - L * 0.5 * t * t,
          top[2] + out[2] * L * t,
        ]);
      }
      const wd = [0.03, 0.17, 0.27, 0.29, 0.24, 0.14, 0.02];
      const tone = rng();
      const hint = norm([0, 1, 0.15]);
      ribbon(
        k.solid,
        pts,
        wd,
        [-out[2], 0.25, out[0]],
        mix(pal.shade, pal.mid, tone),
        mix(pal.mid, pal.light, tone * 0.8 + 0.2),
        hint,
        0.8 + 0.2 * (l / nL),
        k.winter ? 0.2 : 0,
        hex(0xc5d88a),
      );
    }
    if (!picked && !bunchDone && s === 0) {
      bunchDone = true;
      const stalk = [
        add(top, [0.05, 0.0, 0.05]),
        add(top, [0.28, 0.1, 0.28]),
        add(top, [0.38, -0.35, 0.36]),
        add(top, [0.36, -0.6, 0.34]),
      ];
      const sp = curve(stalk, 5);
      tube(
        k.solid,
        sp,
        sp.map(() => 0.03),
        flat(hex(0x5a7a30)),
        { sides: 4 },
      );
      // hands of bananas
      for (let hnd = 0; hnd < 3; hnd++) {
        const hc = sp[Math.min(sp.length - 1, 3 + hnd)];
        for (let f = 0; f < 5; f++) {
          const fa = (f / 5) * 6.28 + hnd;
          const base: Vec = [hc[0] + Math.cos(fa) * 0.05, hc[1] - 0.02, hc[2] + Math.sin(fa) * 0.05];
          const tipP: Vec = [hc[0] + Math.cos(fa) * 0.16, hc[1] - 0.32, hc[2] + Math.sin(fa) * 0.16];
          const midP: Vec = [hc[0] + Math.cos(fa) * 0.19, hc[1] - 0.16, hc[2] + Math.sin(fa) * 0.19];
          const yel = mix(hex(0xd6b43a), hex(0x9ab040), hnd / 3);
          tube(k.gloss, [base, midP, add(tipP, [0, 0.05, 0])], [0.028, 0.034, 0.016], flat(yel, 0.95), {
            sides: 4,
            tip: true,
          });
        }
      }
      blob(
        k.solid,
        sp[sp.length - 1][0],
        sp[sp.length - 1][1] - 0.16,
        sp[sp.length - 1][2],
        0.08,
        0.17,
        0.08,
        flat(hex(0x5c1f40), 0.95),
        { detail: 1, bump: 0.08 },
      );
    }
  }
  roots(k, 4, 0.12, flat(hex(0x6a5a34)));
  litter(k, 0.15, { shade: hex(0x5a5a2a), mid: hex(0x8a8a3a), light: hex(0xa8a84a), accent: hex(0x9a8a30) }, 6);
  k.fitHeight(lerp(3.0, 3.9, VAR_H[v]), 0);
}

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
  const cane = hex(0x3b2a30);
  const canePale = hex(0x6a4a44);
  const canes = 13 + (v % 3);
  const H = lerp(0.95, 1.25, VAR_H[v]);
  const paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number): RGB => {
    const c = mix(cane, canePale, smooth(0, 0.8, fbm(x * 6, y * 6, z * 6)) * 0.6);
    return bake(k.winter ? snowed(c, x, y, z, ny, 0.5) : c, nx, ny, nz, 0.7 + 0.3 * smooth(0, 0.7, y));
  };
  const thornCol = hex(0x24181c);
  for (let i = 0; i < canes; i++) {
    const a = (i / canes) * 6.28 + rng() * 0.5;
    const out: Vec = [Math.cos(a), 0, Math.sin(a)];
    const reach = 0.35 + rng() * 0.25;
    const up = H * (0.6 + rng() * 0.4);
    const ctrl: Vec[] = [
      [out[0] * 0.04, 0, out[2] * 0.04],
      [out[0] * reach * 0.35, up * 0.65, out[2] * reach * 0.35],
      [out[0] * reach * 0.9, up, out[2] * reach * 0.9],
      [out[0] * (reach + 0.22), up * 0.62, out[2] * (reach + 0.22)],
      [out[0] * (reach + 0.3), up * 0.2 + 0.05, out[2] * (reach + 0.3)],
    ];
    const p = curve(ctrl, 8);
    tube(
      k.solid,
      p,
      p.map((_q, j) => 0.032 * (1 - j / p.length) + 0.006),
      paint,
      { sides: 4, tip: true },
    );
    for (let t = 2; t < p.length - 1; t += 2) {
      const b = p[t];
      const tn = norm(sub(p[t + 1], p[t - 1]));
      const sd = perp(tn);
      for (const sg of [-1, 1]) {
        const d = norm(add(scl(sd, sg), scl(tn, -0.3)));
        const tp = add(b, scl(d, 0.07));
        const w = perp(d);
        facet(
          k.solid,
          add(b, scl(w, 0.012)),
          add(b, scl(w, -0.012)),
          tp,
          d,
          bake(thornCol, d[0], d[1] + 0.3, d[2], 0.9),
        );
        facet(
          k.solid,
          add(b, [0, 0.012, 0]),
          add(b, [0, -0.012, 0]),
          tp,
          d,
          bake(thornCol, d[0], d[1] + 0.3, d[2], 0.9),
        );
      }
    }
    // a few small dark leaves and sparse red hips
    if (!k.winter || rng() < 0.3) {
      for (let t = 3; t < p.length; t += 2) {
        const u = norm([rng() - 0.5, 0.3, rng() - 0.5]);
        leaf(k.solid, p[t], u, perp(u), 0.14, 0.09, hex(0x2c4a2a), hex(0x4a6a34), { hint: [0, 1, 0.2], droop: 0.02 });
      }
    }
    if (rng() < 0.6) bead(k.gloss, add(p[4 + (i % 3)], [0, -0.04, 0]), 0.03, hex(0xa01c28), 1, 0.5);
  }
  litter(k, 0.1, { shade: hex(0x3a2a20), mid: hex(0x4f3a2c), light: hex(0x6a4c38), accent: hex(0x6a3a22) }, 6);
  k.env = H;
  k.fitTo(H, H, 0);
}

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
