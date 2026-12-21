// Playground rides and garden play things. Positions follow core/fun.ts: tile offsets there, minus half the
// footprint here, so a player sitting on a seat or standing on a mat is exactly where the model offers it.
import { C, Kit, type V3 } from './kit.ts';

const wood = C.oak;
const woodDark = C.oakDark;

function oval(rx: number, rz: number, n: number, cx = 0, cz = 0, y = 0, from = 0, to = Math.PI * 2): V3[] {
  const out: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    out.push([cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz]);
  }
  return out;
}

/** Trough chute from deck edge s to ground e, shared by both slides. */
function chute(m: Kit, s: V3, e: V3, width: number, body: number, rim: number, inner: number): void {
  const dx = e[0] - s[0];
  const dz = e[2] - s[2];
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const px = -uz;
  const pz = ux;
  const rise = s[1] - e[1];
  const prof = (u: number) => e[1] + rise * (1 - u) ** 1.55;
  const at = (u: number, side: number, lift: number): V3 => [
    s[0] + dx * u + px * side * width,
    prof(u) + lift,
    s[2] + dz * u + pz * side * width,
  ];
  m.sheet(
    (u, v) => {
      const side = v - 0.5;
      return at(u, side, 0.11 * (2 * side) ** 2 * 0.5 * Math.min(1, 0.4 + u));
    },
    16,
    8,
    (u, v) => (v < 0.06 || v > 0.94 ? rim : u > 0.9 ? inner : body),
    0.014,
    rim,
  );
  for (const sd of [-0.52, 0.52]) {
    const pts: V3[] = [];
    for (let i = 0; i <= 8; i++) pts.push(at(i / 8, sd, 0.075));
    m.tube(rim, pts, 0.026, 0.026, { rad: 6, steps: 16 });
  }
  // brass bolt heads down both lips
  for (let i = 1; i < 8; i += 2)
    for (const sd of [-0.5, 0.5]) {
      const p = at(i / 8, sd, 0.09);
      m.blob(C.brass, p[0], p[1] + 0.012, p[2], 0.016, 0.01, 0.016, { seg: 6, ao: 0, grain: 0 });
    }
  // curved-out foot lip
  const foot = at(1, 0, 0.0);
  m.beam(
    rim,
    [foot[0] - px * width * 0.55, foot[1] + 0.03, foot[2] - pz * width * 0.55],
    [foot[0] + px * width * 0.55, foot[1] + 0.03, foot[2] + pz * width * 0.55],
    0.04,
    0.06,
  );
}

function ladder(m: Kit, x0: number, z0: number, x1: number, z1: number, y1: number, rail: number, rung: number): void {
  const w = 0.17;
  for (const s of [-1, 1]) m.beam(rail, [x0 + s * w, 0.02, z0], [x1 + s * w, y1, z1], 0.05, 0.06);
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    m.cyl(rung, x0 + (x1 - x0) * t, y1 * t, z0 + (z1 - z0) * t, 0.022, 0.022, w * 2 + 0.05, {
      rot: [0, 0, Math.PI / 2],
      seg: 7,
    });
  }
}

/** Star rocket tower with a silver chute out of the hatch. */
export function rocketSlide(winter: boolean): Kit {
  const m = new Kit();
  const hull = 0xf0e3c4;
  const cx = -0.48;
  const cz = -0.6;
  const R = 0.44;
  const k = R / 0.54;
  const rp = (list: [number, number][]): [number, number][] => list.map(([r, y]) => [r * k, y]);
  // body, nose cone and engine skirt (one lathe each so the colours stay crisp)
  m.lathe(
    hull,
    cx,
    0.12,
    cz,
    rp([
      [0.36, 0],
      [0.5, 0.05],
      [0.54, 0.4],
      [0.54, 0.9],
      [0.52, 1.3],
      [0.47, 1.6],
    ]),
    { seg: 22, c2: 0xd9c49c, axis: '-y' },
  );
  m.lathe(
    C.berry,
    cx,
    1.72,
    cz,
    rp([
      [0.47, 0],
      [0.43, 0.2],
      [0.34, 0.5],
      [0.2, 0.8],
      [0.08, 1.0],
      [0.0, 1.07],
    ]),
    { seg: 22, c2: C.berryDeep, axis: '-y' },
  );
  m.lathe(
    C.steelDark,
    cx,
    0,
    cz,
    rp([
      [0.3, 0],
      [0.42, 0.04],
      [0.4, 0.12],
    ]),
    { seg: 18 },
  );
  m.loop(C.brass, cx, 1.7, cz, 0.475 * k, 0.022, { seg: 24 });
  m.loop(C.navy, cx, 0.78, cz, R, 0.065, { seg: 24 });
  m.loop(C.brass, cx, 0.9, cz, R, 0.016, { seg: 24 });
  m.loop(C.brass, cx, 0.66, cz, R + 0.008, 0.016, { seg: 24 });
  m.blob(C.brass, cx, 2.62, cz, 0.04, 0.04, 0.04, { seg: 8, ao: 0 });
  // three fins: east, west and north (prisms extrude along z, so turn each to stick out radially)
  for (const ex of [1, -1, 0] as const) {
    const fin = new Kit();
    fin.prism(
      C.berry,
      [
        [0, 1.0],
        [0.26, 0.18],
        [0.26, -0.02],
        [0, 0.02],
      ],
      0.07,
      0,
      0.12,
      0,
      { c2: C.berryDeep, axis: '-y' },
    );
    fin.position.set(cx + ex * (R - 0.04), 0, cz - (ex ? 0 : R - 0.04));
    fin.rotation.y = ex === 1 ? 0 : ex === -1 ? Math.PI : Math.PI / 2;
    m.add(fin);
  }
  // round hatch above the deck, lit from inside, and two portholes higher up
  const front = cz + R * 0.97;
  m.loop(C.brass, cx, 1.42, front + 0.02, 0.2, 0.036, { rot: [0, 0, 0], seg: 20 });
  m.cyl(0xffd48a, cx, 1.42, front, 0.18, 0.18, 0.04, { rot: [Math.PI / 2, 0, 0], seg: 16 });
  for (const j of [-1, 1])
    m.beam(C.brassDark, [cx + j * 0.18, 1.42, front + 0.025], [cx - j * 0.18, 1.42, front + 0.025], 0.018, 0.02);
  for (const j of [-1, 1]) {
    m.loop(C.brass, cx + j * 0.2, 2.0, cz + 0.36, 0.075, 0.02, { rot: [0.3, j * 0.45, 0], seg: 14 });
    m.blob(0xffd48a, cx + j * 0.19, 2.0, cz + 0.385, 0.065, 0.065, 0.03, { seg: 10, ao: 0, rot: [0.3, j * 0.45, 0] });
  }
  // deck, posts, rails, ladder
  const dy = 1.02;
  for (let i = 0; i < 5; i++)
    m.rbox(i % 2 ? wood : 0xc08850, -0.43, dy, -0.08 + i * 0.12, 0.96, 0.06, 0.11, 0.012, {
      seg: 1,
      grain: 0.07,
      seed: i,
    });
  m.beam(woodDark, [-0.9, dy - 0.07, -0.12], [0.04, dy - 0.07, -0.12], 0.07, 0.08);
  m.beam(woodDark, [-0.9, dy - 0.07, 0.52], [0.04, dy - 0.07, 0.52], 0.07, 0.08);
  for (const [x, z] of [
    [-0.88, -0.1],
    [0.0, -0.1],
    [-0.88, 0.5],
    [0.0, 0.5],
  ] as const) {
    m.cyl(C.teal, x, 0.5, z, 0.05, 0.05, 1.0, { seg: 10, c2: C.tealDeep, axis: '-y' });
    m.blob(C.brass, x, dy + 0.02, z, 0.045, 0.03, 0.045, { seg: 8, ao: 0 });
  }
  for (const x of [-0.88, 0.0]) m.beam(C.steelDark, [x, 0.1, -0.1], [x, 0.1, 0.5], 0.04, 0.04);
  // guard rails: west side, south side (leaving the ladder gap) and a handle bar over the chute entry
  m.beam(C.teal, [-0.88, dy + 0.46, -0.1], [-0.88, dy + 0.46, 0.5], 0.05, 0.05);
  m.beam(C.teal, [-0.88, dy + 0.22, -0.1], [-0.88, dy + 0.22, 0.5], 0.035, 0.035);
  m.beam(C.teal, [-0.3, dy + 0.46, 0.5], [0.0, dy + 0.46, 0.5], 0.05, 0.05);
  m.beam(C.teal, [-0.3, dy + 0.22, 0.5], [0.0, dy + 0.22, 0.5], 0.035, 0.035);
  m.tube(
    C.berry,
    [
      [-0.06, dy + 0.02, 0.0],
      [-0.06, dy + 0.4, 0.04],
      [0.05, dy + 0.55, 0.26],
      [-0.04, dy + 0.4, 0.48],
      [-0.04, dy + 0.02, 0.5],
    ],
    0.025,
    0.025,
    { rad: 7 },
  );
  ladder(m, -0.62, 0.98, -0.62, 0.56, dy, C.teal, C.steel);
  chute(m, [0.0, dy + 0.03, 0.22], [0.8, 0.1, 1.14], 0.38, 0xcdd3d6, C.berry, 0xe3e7e9);
  // painted ground ring under the foot of the slide: a worn rubber landing mat
  m.blob(0x4a4540, 0.8, 0.012, 1.14, 0.32, 0.02, 0.26, { seg: 12, grain: 0.1 });
  if (winter) {
    m.snow(cx, 2.74, cz, 0.05, 0.04, 0.05);
    m.snow(-0.43, dy + 0.05, 0.22, 0.4, 0.03, 0.22);
    m.snow(cx, 1.78, cz - 0.1, 0.3, 0.05, 0.28);
  }
  return m;
}

/** Classic timber tower slide with a little shingled roof and a sunny chute. */
export function slide(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const roof = variant % 2 ? C.berry : C.tealDeep;
  const dy = 1.02;
  // deck
  for (let i = 0; i < 5; i++)
    m.rbox(i % 2 ? wood : 0xc08850, -0.43, dy, -0.08 + i * 0.12, 0.96, 0.06, 0.11, 0.012, {
      seg: 1,
      grain: 0.07,
      seed: i,
    });
  // four timber legs and braces, tower rises to the roof
  const px = [-0.9, 0.02];
  const pz = [-0.12, 0.52];
  for (const x of px)
    for (const z of pz) {
      m.beam(C.pine, [x, 0, z], [x, 2.05, z], 0.1, 0.1, { c2: 0x3d7456, axis: '-y' });
      m.blob(C.brass, x, 0.1, z, 0.012, 0.012, 0.012, { seg: 5 });
    }
  for (const x of px) {
    m.beam(woodDark, [x, 0.36, -0.12], [x, 0.36, 0.52], 0.06, 0.05);
    m.beam(woodDark, [x, dy - 0.07, -0.12], [x, dy - 0.07, 0.52], 0.08, 0.08);
  }
  m.beam(woodDark, [-0.9, dy - 0.07, -0.12], [0.02, dy - 0.07, -0.12], 0.08, 0.08);
  m.beam(woodDark, [-0.9, dy - 0.07, 0.52], [0.02, dy - 0.07, 0.52], 0.08, 0.08);
  m.beam(woodDark, [-0.9, 2.0, -0.12], [0.02, 2.0, -0.12], 0.08, 0.08);
  m.beam(woodDark, [-0.9, 2.0, 0.52], [0.02, 2.0, 0.52], 0.08, 0.08);
  // balusters: west and north sides full, south side leaves the ladder entry
  for (let i = 0; i < 7; i++)
    m.beam(wood, [-0.9, dy, -0.08 + i * 0.07], [-0.9, dy + 0.5, -0.08 + i * 0.07], 0.035, 0.035);
  for (let i = 0; i < 12; i++)
    m.beam(wood, [-0.86 + i * 0.075, dy, -0.12], [-0.86 + i * 0.075, dy + 0.5, -0.12], 0.035, 0.035);
  m.beam(woodDark, [-0.9, dy + 0.52, -0.12], [-0.9, dy + 0.52, 0.52], 0.07, 0.06);
  m.beam(woodDark, [-0.9, dy + 0.52, -0.12], [0.02, dy + 0.52, -0.12], 0.07, 0.06);
  for (let i = 0; i < 4; i++)
    m.beam(wood, [-0.28 + i * 0.075, dy, 0.52], [-0.28 + i * 0.075, dy + 0.4, 0.52], 0.035, 0.035);
  m.beam(woodDark, [-0.34, dy + 0.42, 0.52], [0.0, dy + 0.42, 0.52], 0.06, 0.05);
  // pitched roof, ridge along z, courses of shingles
  const rz = 0.2;
  for (const s of [-1, 1]) {
    for (let r = 0; r < 5; r++) {
      const t = r / 5;
      const x0 = -0.44 + s * (0.57 - t * 0.5);
      const y0 = 2.0 + t * 0.34;
      const sh = m.rbox(
        r % 2 ? roof : C.berryDeep === roof ? C.berry : roof,
        x0,
        y0 + 0.04,
        rz,
        0.19,
        0.045,
        0.82,
        0.014,
        { seg: 1, grain: 0.1, seed: r * 3 + (s > 0 ? 1 : 0) },
      );
      sh.rotation.z = -s * 0.5;
    }
  }
  m.beam(woodDark, [-0.44, 2.45, rz - 0.42], [-0.44, 2.45, rz + 0.42], 0.075, 0.075);
  m.prism(
    C.cream,
    [
      [-0.55, 0],
      [0.55, 0],
      [0, 0.4],
    ],
    0.03,
    -0.44,
    2.02,
    rz + 0.41,
    { ao: 0.12 },
  );
  m.blob(C.brass, -0.44, 2.18, rz + 0.44, 0.06, 0.06, 0.012, { seg: 10, ao: 0 });
  // ladder on the south face
  ladder(m, -0.58, 0.98, -0.58, 0.56, dy, C.pine, C.steel);
  chute(m, [0.0, dy + 0.03, 0.22], [0.8, 0.1, 1.14], 0.36, 0xf0be3c, wood, 0xf7d77a);
  m.blob(0xb99467, 0.8, 0.012, 1.14, 0.32, 0.02, 0.26, { seg: 12, grain: 0.12 });
  if (winter) {
    for (let r = 0; r < 4; r++)
      for (const s of [-1, 1]) m.snow(-0.44 + s * (0.56 - (r / 5) * 0.5), 2.06 + (r / 5) * 0.34, rz, 0.08, 0.02, 0.4);
    m.snow(-0.44, 2.5, rz, 0.04, 0.03, 0.38);
    m.snow(-0.43, dy + 0.05, 0.22, 0.4, 0.03, 0.22);
  }
  return m;
}

function bark(m: Kit, rx: number, rz: number, z: number): void {
  m.blob(0x8e5f38, 0, 0.025, z, rx, 0.04, rz, { seg: 18, grain: 0.14, ao: 0.1 });
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399;
    const r = Math.sqrt((i + 0.5) / 26);
    m.blob(
      i % 3 ? 0xa6703f : 0x7a4f2e,
      Math.cos(a) * rx * r * 0.95,
      0.055,
      z + Math.sin(a) * rz * r * 0.95,
      0.06,
      0.012,
      0.03,
      { seg: 5, rot: [0, a, 0], ao: 0 },
    );
  }
}

function swingSeat(m: Kit, x: number, z: number, top: number, seat: number, y: number, hex: number): void {
  const start = m.children.length;
  for (const s of [-1, 1]) {
    const bx = x + s * 0.263;
    m.tube(
      C.steel,
      [
        [bx, top, z],
        [bx + s * 0.004, (top + y) / 2, z],
        [bx, y + 0.02, z],
      ],
      0.012,
      0.012,
      { rad: 5, caps: false },
    );
    for (let k = 0; k < 8; k++)
      m.loop(C.steelDark, bx, y + 0.1 + k * ((top - y - 0.15) / 8), z, 0.016, 0.005, {
        rot: [0, k % 2 ? Math.PI / 2 : 0, 0],
        seg: 6,
      });
    m.loop(C.brass, bx, top - 0.02, z, 0.032, 0.012, { rot: [0, 0, 0], seg: 8 });
  }
  m.rbox(hex, x, y, z, 0.604, 0.045, 0.292, 0.02, { seg: 2, c2: wood, axis: '-y', grain: 0.07 });
  m.rbox(woodDark, x, y - 0.03, z, 0.4, 0.02, 0.18, 0.008, { seg: 1 });
  const swing = new Kit();
  swing.name = seat === 0 ? 'swing-left' : 'swing-right';
  swing.add(...m.children.slice(start));
  m.add(swing);
}

/** Timber A-frame with two seats sitting where the players sit (z 0.62). */
export function swingSet(winter: boolean, variant: number): Kit {
  const m = new Kit();
  bark(m, 1.35, 0.92, 0.05);
  const z0 = 0.62;
  const top = 2.2;
  for (const x of [-1.28, 1.28]) {
    for (const s of [-1, 1]) {
      m.beam(C.pine, [x, 0, z0 + s * 0.4], [x, top, z0 + s * 0.02], 0.11, 0.11, { c2: 0x3d7456, axis: '-y' });
      m.blob(C.stoneDark, x, 0.02, z0 + s * 0.4, 0.09, 0.03, 0.09, { seg: 8 });
    }
    m.beam(woodDark, [x, 0.55, z0 - 0.19], [x, 0.55, z0 + 0.19], 0.05, 0.05);
    m.rbox(C.brass, x, top - 0.02, z0, 0.2, 0.14, 0.14, 0.02, { seg: 1 });
  }
  m.cyl(C.steel, 0, top + 0.02, z0, 0.055, 0.055, 2.7, { rot: [0, 0, Math.PI / 2], seg: 12 });
  m.cyl(wood, 0, top + 0.02, z0, 0.06, 0.06, 0.4, { rot: [0, 0, Math.PI / 2], seg: 8 });
  for (const x of [-0.46, 0.5]) m.loop(C.brass, x, top + 0.02, z0, 0.075, 0.012, { rot: [0, 0, 0], seg: 10 });
  swingSeat(m, -0.46, z0, top, 0, 0.46, variant % 2 ? C.teal : C.berry);
  swingSeat(m, 0.5, z0, top, 1, 0.46, variant % 2 ? C.berry : C.mustard);
  // bunting of little flags along the beam keeps it cheerful
  if (winter) {
    m.snow(0, top + 0.09, z0, 1.25, 0.04, 0.07);
    m.snow(-1.28, top + 0.07, z0, 0.1, 0.03, 0.1);
    m.snow(1.28, top + 0.07, z0, 0.1, 0.03, 0.1);
    m.snow(0, 0.08, 0.05, 1.2, 0.03, 0.8);
  }
  return m;
}

/** Garden swing: a smaller frame holding a plank seat and a tyre on a rope. */
export function gardenSwing(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const top = 1.95;
  for (const x of [-0.86, 0.86]) {
    for (const s of [-1, 1]) m.beam(C.oakDark, [x, 0, s * 0.32], [x, top, s * 0.02], 0.1, 0.1, { c2: wood, axis: 'y' });
    m.beam(woodDark, [x, 0.5, -0.16], [x, 0.5, 0.16], 0.045, 0.045);
  }
  m.beam(C.oak, [-0.96, top + 0.02, 0], [0.96, top + 0.02, 0], 0.13, 0.12, { c2: C.oakDark, axis: '-y' });
  for (const x of [-0.82, 0.82]) m.rbox(C.brass, x, top - 0.02, 0, 0.17, 0.1, 0.17, 0.02, { seg: 1 });
  swingSeat(m, -0.32, 0, top - 0.04, 0, 0.42, variant % 2 ? C.teal : C.berry);
  // tyre swing on a single hemp rope
  m.tube(
    0xb69a62,
    [
      [0.38, top - 0.05, 0],
      [0.38, 1.2, 0],
      [0.38, 0.62, 0],
    ],
    0.02,
    0.02,
    { rad: 6, caps: false },
  );
  m.loop(C.brass, 0.38, top - 0.04, 0, 0.035, 0.012, { rot: [0, 0, 0], seg: 8 });
  m.loop(0x2c2a29, 0.38, 0.4, 0, 0.2, 0.085, { rot: [Math.PI / 2 - 0.1, 0, 0], seg: 18 });
  m.loop(0x3d3a38, 0.38, 0.4, 0, 0.2, 0.05, { rot: [Math.PI / 2 - 0.1, 0, 0], seg: 18 });
  for (const s of [-1, 1]) m.blob(0xd9b24a, 0.38 + s * 0.2, 0.4, 0, 0.012, 0.09, 0.02, { seg: 6, ao: 0 });
  m.blob(0x7a5c3a, 0, 0.02, 0, 0.9, 0.03, 0.4, { seg: 14, grain: 0.12 });
  if (winter) {
    m.snow(0, top + 0.1, 0, 0.9, 0.04, 0.07);
    m.snow(-0.32, 0.45, 0, 0.2, 0.025, 0.1);
  }
  return m;
}

/** See-saw: plank along x with seats at x = -0.78 and +0.78 (z -0.18). */
export function seesaw(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const z = -0.12;
  const py = 0.44;
  // half-buried tyre buffers
  for (const s of [-1, 1]) {
    m.loop(0x2d2b2a, s * 1.18, 0.18, z, 0.15, 0.062, { rot: [0, 0, 0], seg: 16 });
    m.loop(C.berry, s * 1.18, 0.18, z, 0.15, 0.03, { rot: [0, 0, 0], seg: 14 });
  }
  // fulcrum: twin cheek plates and a brass axle
  for (const s of [-1, 1]) {
    m.prism(
      variant % 2 ? C.berry : C.teal,
      [
        [-0.3, 0],
        [0.3, 0],
        [0.12, 0.34],
        [-0.12, 0.34],
      ],
      0.05,
      0,
      0,
      z + s * 0.14,
      { c2: C.tealDeep, axis: '-y' },
    );
  }
  m.beam(C.steelDark, [-0.36, 0.02, z], [0.36, 0.02, z], 0.05, 0.3);
  m.cyl(C.brass, 0, 0.36, z, 0.035, 0.035, 0.38, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  const beam = m.children.length;
  // plank
  m.rbox(wood, 0, py, z, 2.5, 0.075, 0.28, 0.02, { seg: 1, grain: 0.07, c2: 0xc58b52, axis: 'y' });
  for (const s of [-1, 1]) {
    m.rbox(s > 0 ? C.berry : C.mustard, s * 1.18, py + 0.001, z, 0.3, 0.08, 0.29, 0.02, { seg: 1 });
    // seat pad, foot bar, grab handle
    m.rbox(variant % 2 ? C.pine : C.tealDeep, s * 0.8, py + 0.06, z, 0.34, 0.05, 0.26, 0.02, { seg: 2 });
    m.beam(C.steelDark, [s * 0.52, py + 0.04, z], [s * 0.52, py + 0.36, z], 0.026, 0.026);
    m.tube(
      C.steel,
      [
        [s * 0.52, py + 0.36, z - 0.12],
        [s * 0.52, py + 0.4, z],
        [s * 0.52, py + 0.36, z + 0.12],
      ],
      0.02,
      0.02,
      { rad: 6 },
    );
    m.cyl(C.berry, s * 0.52, py + 0.4, z, 0.03, 0.03, 0.24, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    m.beam(C.steelDark, [s * 1.0, py + 0.04, z + 0.12], [s * 1.0, py - 0.04, z + 0.12], 0.02, 0.02);
    m.blob(C.brass, s * 0.62, py + 0.04, z + 0.14, 0.014, 0.01, 0.014, { seg: 6, ao: 0 });
  }
  const plank = new Kit();
  plank.name = 'rocker';
  plank.add(...m.children.slice(beam));
  m.add(plank);
  m.blob(0x9a8052, 0, 0.01, z, 1.3, 0.02, 0.3, { seg: 16, grain: 0.14 });
  if (winter) {
    m.snow(0, py + 0.07, z, 0.5, 0.025, 0.12);
    m.snow(0, 0.35, z, 0.3, 0.03, 0.2);
  }
  return m;
}

/** Round trampoline, mat centre (0,-0.1): bouncers stand at x +-0.42. */
export function trampoline(winter: boolean, variant: number): Kit {
  const m = new Kit();
  const cz = -0.1;
  const rx = 1.18;
  const rz = 0.84;
  const y = 0.58;
  const pad = variant % 2 ? C.teal : C.berry;
  // legs: paired steel U-feet
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    const x = Math.cos(a) * rx * 0.97;
    const zz = cz + Math.sin(a) * rz * 0.97;
    m.beam(C.steelDark, [x, 0.02, zz], [x, y - 0.03, zz], 0.045, 0.045);
    const fx = Math.cos(a) * 0.22;
    const fz = Math.sin(a) * 0.16;
    m.beam(C.steelDark, [x - fx, 0.025, zz - fz], [x + fx, 0.025, zz + fz], 0.05, 0.05);
  }
  // steel ring, padded edge, springs, mat
  m.tube(C.steel, oval(rx * 0.93, rz * 0.93, 24, 0, cz, y - 0.06), 0.03, 0.03, {
    rad: 6,
    closed: true,
    steps: 36,
    caps: false,
  });
  m.tube(pad, oval(rx * 0.94, rz * 0.94, 28, 0, cz, y + 0.0), 0.075, 0.075, {
    rad: 8,
    closed: true,
    steps: 40,
    caps: false,
    c2: C.berryDeep,
    axis: '-y',
  });
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const x0 = Math.cos(a) * rx * 0.86;
    const z0 = cz + Math.sin(a) * rz * 0.86;
    const x1 = Math.cos(a) * rx * 0.76;
    const z1 = cz + Math.sin(a) * rz * 0.76;
    m.beam(C.steel, [x0, y - 0.05, z0], [x1, y - 0.015, z1], 0.014, 0.014);
    m.beam(C.steelDark, [x0, y - 0.045, z0], [x1, y - 0.01, z1], 0.008, 0.02);
  }
  m.sheet(
    (u, v) => {
      const a = u * Math.PI * 2;
      const r = v * 0.78;
      return [
        Math.cos(a) * rx * r,
        y - 0.015 + 0.02 * Math.sin(r * 2.8) * 0 - 0.018 * (1 - (1 - v) ** 2) * 0.0 + 0.0 - 0.012 * v * v,
        cz + Math.sin(a) * rz * r,
      ];
    },
    28,
    6,
    (u, v) =>
      v > 0.94
        ? C.brass
        : v > 0.5 && v < 0.54
          ? 0x4d5a77
          : (Math.floor(u * 8) + (v > 0.5 ? 1 : 0)) % 2
            ? 0x30456e
            : 0x2a3c62,
    0.01,
    0x1f2b45,
  );
  // little step with a handle
  m.rbox(wood, 0, 0.12, 0.9, 0.5, 0.06, 0.26, 0.02, { seg: 1 });
  m.rbox(wood, 0, 0.3, 0.74, 0.5, 0.06, 0.2, 0.02, { seg: 1 });
  for (const s of [-1, 1]) m.beam(C.steelDark, [s * 0.22, 0, 0.9], [s * 0.22, 0.34, 0.74], 0.03, 0.03);
  if (winter) {
    m.snow(0, y - 0.0, cz, 0.55, 0.03, 0.35);
    for (let i = 0; i < 7; i++)
      m.snow(
        Math.cos(i * 0.9 + 0.3) * rx * 0.94,
        y + 0.07,
        cz + Math.sin(i * 0.9 + 0.3) * rz * 0.94,
        0.12,
        0.025,
        0.07,
      );
  }
  return m;
}

function sandSheet(m: Kit, rx: number, rz: number, winter: boolean): void {
  const base = winter ? 0xd8cfb8 : 0xe5c98f;
  m.sheet(
    (u, v) => {
      const x = (u - 0.5) * 2 * rx;
      const z = (v - 0.5) * 2 * rz;
      const edge = Math.max(Math.abs(x) / rx, Math.abs(z) / rz);
      const ripple = Math.sin(x * 5.3 + Math.sin(z * 2.7) * 1.4) * 0.008 + Math.sin(z * 4.1 - x * 1.9) * 0.006;
      const mound = Math.max(0, edge - 0.78) * 0.12;
      return [x, 0.17 + ripple + mound - Math.max(0, edge - 0.96) * 0.5, z];
    },
    22,
    22,
    (u, v) => {
      const x = (u - 0.5) * 2 * rx;
      const z = (v - 0.5) * 2 * rz;
      const s = Math.sin(x * 5.3 + Math.sin(z * 2.7) * 1.4);
      const damp = Math.max(0, 1 - Math.hypot(x + 0.5 * rx, z - 0.55 * rz) / 0.35);
      return damp > 0.1 ? 0xc3a56c : s > 0.5 ? 0xf0d9a2 : s < -0.5 ? 0xd3b27a : base;
    },
  );
}

/** A timber-framed sandbox. All of it stays under knee height so players sit in it. */
export function sandbox(w: number, h: number, winter: boolean, variant: number): Kit {
  const m = new Kit();
  const rx = Math.max(0.8, w * 0.45);
  const rz = Math.max(0.8, h * 0.45);
  const board = variant % 2 ? 0x6b8f6a : 0x8a6a45;
  for (const s of [-1, 1]) {
    m.rbox(board, 0, 0.14, s * rz, rx * 2, 0.26, 0.09, 0.02, { seg: 1, grain: 0.08, c2: wood, axis: 'y' });
    m.rbox(board, s * rx, 0.14, 0, 0.09, 0.26, rz * 2, 0.02, { seg: 1, grain: 0.08, c2: wood, axis: 'y', seed: 4 });
    // wide sitting caps along the rim
    m.rbox(wood, 0, 0.28, s * (rz + 0.02), rx * 2 + 0.1, 0.035, 0.15, 0.015, { seg: 1, grain: 0.06 });
    m.rbox(wood, s * (rx + 0.02), 0.28, 0, 0.15, 0.035, rz * 2 + 0.1, 0.015, { seg: 1, grain: 0.06, seed: 2 });
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      m.rbox(woodDark, sx * rx, 0.17, sz * rz, 0.14, 0.34, 0.14, 0.02, { seg: 1 });
      m.rbox(C.mustard, sx * rx, 0.355, sz * rz, 0.18, 0.04, 0.18, 0.02, { seg: 1 });
    }
  sandSheet(m, rx - 0.02, rz - 0.02, winter);
  // things left behind in the far-east corner: bucket, spade, rake, shell
  const bx = rx * 0.62;
  const bz = rz * 0.58;
  m.lathe(
    C.coral,
    bx,
    0.15,
    bz,
    [
      [0.07, 0],
      [0.095, 0.1],
      [0.1, 0.14],
      [0.11, 0.16],
    ],
    { seg: 14, c2: 0xf09a82, axis: 'y' },
  );
  m.loop(C.coral, bx, 0.31, bz, 0.11, 0.012, { seg: 14 });
  m.tube(
    C.steel,
    [
      [bx - 0.1, 0.3, bz],
      [bx, 0.4, bz],
      [bx + 0.1, 0.3, bz],
    ],
    0.008,
    0.008,
    { rad: 5 },
  );
  m.beam(C.sky, [bx + 0.18, 0.17, bz + 0.02], [bx + 0.42, 0.3, bz + 0.12], 0.03, 0.03);
  m.rbox(C.sky, bx + 0.16, 0.18, bz + 0.02, 0.1, 0.02, 0.12, 0.01, { seg: 1, rot: [0, 0.4, 0.4] });
  m.beam(C.mustard, [bx - 0.36, 0.19, bz + 0.06], [bx - 0.2, 0.2, bz + 0.36], 0.025, 0.025);
  for (let i = 0; i < 4; i++)
    m.beam(
      C.mustard,
      [bx - 0.36 + i * 0.03, 0.19, bz + 0.06 + i * 0.015],
      [bx - 0.4 + i * 0.03, 0.19, bz - 0.05],
      0.01,
      0.01,
    );
  m.blob(0xf1cdb8, -rx * 0.7, 0.19, rz * 0.8, 0.045, 0.02, 0.05, { seg: 8, rot: [0, 0.5, 0] });
  m.blob(0xe9b9a4, -rx * 0.62, 0.185, rz * 0.7, 0.03, 0.014, 0.034, { seg: 8, rot: [0, 1.5, 0] });
  if (winter) {
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const)
      m.snow(sx * rx, 0.395, sz * rz, 0.1, 0.03, 0.1);
    m.snow(0, 0.305, -rz - 0.01, rx * 0.8, 0.025, 0.07);
    m.snow(-rx * 0.65, 0.18, -rz * 0.7, 0.34, 0.03, 0.22);
  }
  return m;
}

/** Inflatable round paddling pool with segmented tubes, glittering water and a duck. */
export function pool(w: number, h: number, winter: boolean, variant: number): Kit {
  const m = new Kit();
  const rx = Math.max(0.7, w * 0.45);
  const rz = Math.max(0.55, h * 0.42);
  const cz = h > 1.5 ? 0.02 : 0;
  const cols = variant % 2 ? [C.coral, C.cream, C.teal, C.cream] : [C.sky, C.cream, C.berry, C.cream];
  const n = 12;
  for (let ring = 0; ring < 2; ring++) {
    const sc = 1 - ring * 0.035;
    const yy = 0.1 + ring * 0.19;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2 + 0.02;
      const pts: V3[] = [];
      for (let k = 0; k <= 3; k++) {
        const a = a0 + ((a1 - a0) * k) / 3;
        pts.push([Math.cos(a) * rx * sc, yy, cz + Math.sin(a) * rz * sc]);
      }
      m.tube(cols[(i + ring) % 4]!, pts, 0.105, 0.105, { rad: 8, steps: 4, caps: false, ao: 0.16, hi: 0.14 });
    }
  }
  // brass valve cap
  m.cyl(C.berry, rx * 0.7, 0.34, cz + rz * 0.72, 0.03, 0.04, 0.05, { seg: 8 });
  // water and floor
  const water = winter ? 0xcfe3ee : 0x56b7d2;
  m.sheet(
    (u, v) => {
      const a = u * Math.PI * 2;
      const r = v * 0.9;
      const ripple = Math.sin(r * 14 - 0.4) * 0.006 * v + Math.sin(a * 5 + r * 6) * 0.004;
      return [Math.cos(a) * rx * r, 0.22 + ripple, cz + Math.sin(a) * rz * r];
    },
    26,
    8,
    (u, v) => {
      const s = Math.sin(v * 14 - 0.4) + Math.sin(u * Math.PI * 10 + v * 6);
      return winter ? (s > 0.8 ? 0xf1f7fa : 0xcfe3ee) : s > 1.1 ? 0x9de0ee : s < -1.1 ? 0x3f9ec0 : water;
    },
  );
  m.tube(0xcdeff7, oval(rx * 0.55, rz * 0.5, 14, 0.1, cz - 0.02, 0.24, 0.3, 4.2), 0.012, 0.012, {
    rad: 5,
    steps: 16,
    caps: false,
    ao: 0,
    grain: 0,
  });
  // duck, bucket and an inflated beach ball afloat at the back
  const dx = -rx * 0.55;
  const dz = cz - rz * 0.3;
  m.blob(0xf6cf44, dx, 0.3, dz, 0.1, 0.07, 0.13, { seg: 12, c2: 0xfbe58e, axis: 'y' });
  m.blob(0xf6cf44, dx, 0.4, dz + 0.1, 0.065, 0.065, 0.065, { seg: 10 });
  m.blob(0xf08a2e, dx, 0.39, dz + 0.17, 0.035, 0.014, 0.04, { seg: 8, ao: 0 });
  m.blob(0xf6cf44, dx, 0.34, dz - 0.14, 0.04, 0.05, 0.05, { seg: 8, rot: [0.4, 0, 0] });
  for (const s of [-1, 1]) m.eye(dx + s * 0.04, 0.42, dz + 0.15, 0.011);
  const bx = rx * 0.3;
  const bz = cz - rz * 0.45;
  m.blob(C.cream, bx, 0.34, bz, 0.12, 0.12, 0.12, { seg: 12 });
  for (let i = 0; i < 4; i++)
    m.blob(
      [C.berry, C.mustard, C.teal, C.coral][i]!,
      bx + Math.sin(i * 1.57) * 0.06,
      0.34 + Math.cos(i * 1.57) * 0.06,
      bz + 0.07,
      0.05,
      0.05,
      0.05,
      { seg: 6, ao: 0.05 },
    );
  // pool sits on a patch of trodden grass
  m.blob(0x6c8a4d, 0, 0.012, cz, rx + 0.14, 0.02, rz + 0.12, { seg: 20, grain: 0.12 });
  if (winter) {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.74;
      m.snow(Math.cos(a) * rx * 0.97, 0.43, cz + Math.sin(a) * rz * 0.97, 0.14, 0.03, 0.08);
    }
  }
  return m;
}
