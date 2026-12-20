import { bookRow, holly, type Maker, P, rnd, tone } from './kit.ts';
import { mug, pile } from './parts.ts';

const OAK = 0xa87a4c;
const SPRUCE = 0xc9a266;
const SLATE = 0x4a5e6a;
const OCHRE = 0xc79a45;

export const blockBookshelf: Maker = (m, w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const d = 0.38;
  const z = back + d / 2;
  const W = w - 0.1;
  // tall case on the left (2.0 high), long low reading chest on the right that sits under a window
  const tw = 0.7;
  const tx = -W / 2 + 0.02 + tw / 2;
  const t = 0.05;
  m.slab(tone(OAK, 1), tx, 0.0, z, tw, 0.08, d + 0.04, 0.016);
  for (const s of [-1, 1])
    m.slab(tone(OAK, 2 + (s > 0 ? 1 : 0)), tx + s * (tw / 2 - t / 2), 0.08, z, t, 1.92, d, 0.018);
  m.slab(tone(OAK, 3), tx, 1.98, z, tw + 0.08, 0.08, d + 0.02, 0.02);
  m.slab(tone(SLATE, 0), tx, 0.08, back + 0.02, tw - 0.08, 1.9, 0.02, 0.004);
  const shelfY = [0.08, 0.46, 0.84, 1.22, 1.6];
  shelfY.forEach((y, i) => {
    m.slab(tone(OAK, i), tx, y, z, tw - 0.08, 0.04, d - 0.02, 0.01);
    if (i < 4) {
      if (i === 1) {
        // a shelf holding lying volumes and a fat candle
        const top = pile(m, tx - 0.12, y + 0.04, z, 5, 0.3, v);
        m.cyl(P.cream, tx + 0.25, y + 0.04, z, 0.04, 0.04, 0.12, 10);
        m.cyl(P.gold, tx + 0.25, y + 0.16, z, 0.005, 0.012, 0.02, 6, true);
        void top;
      } else bookRow(m, tx, y + 0.04, z + 0.02, tw - 0.14, 0.32, d - 0.1, v + i);
    }
  });
  // dowel pegs through the side panels, and a carved block on the cornice
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      m.cyl(tone(SPRUCE, i), tx + s * (tw / 2), 0.3 + i * 0.4, z + 0.12, 0.014, 0.014, 0.012, 6).rotation.z =
        Math.PI / 2;
  for (let i = 0; i < 3; i++) m.slab(tone(SPRUCE, i + 1), tx - 0.28 + i * 0.28, 2.06, z + 0.04, 0.2, 0.08, 0.2, 0.016);
  // low chest: block base, panel front, lid with a stack of ledgers
  const lw = 1.1;
  const lx = W / 2 - lw / 2 + 0.0;
  m.slab(tone(OAK, 0), lx, 0.0, z, lw, 0.78, d + 0.04, 0.02);
  for (let i = 0; i < 2; i++) {
    const cx = lx - lw / 4 + i * (lw / 2);
    m.slab(tone(SPRUCE, i), cx, 0.06, z + d / 2 + 0.02, lw / 2 - 0.05, 0.66, 0.02, 0.01);
    m.slab(tone(SLATE, i + 1), cx, 0.12, z + d / 2 + 0.034, lw / 2 - 0.15, 0.54, 0.008, 0.004);
    m.cyl(P.iron, cx + (i ? -0.1 : 0.1), 0.45, z + d / 2 + 0.045, 0.022, 0.022, 0.02, 8).rotation.x = Math.PI / 2;
  }
  m.slab(tone(OAK, 4), lx, 0.78, z, lw + 0.06, 0.05, d + 0.08, 0.014);
  m.slab(P.iron, lx, 0.5, z + d / 2 + 0.04, lw - 0.02, 0.012, 0.01, 0.003);
  pile(m, lx - 0.15, 0.83, z + 0.12, 4, 0.28, v + 3);
  mug(m, OCHRE, lx + 0.18, 0.83, z + 0.1, 1.0, 0.5);
  m.cyl(0x3e3b3b, lx + 0.3, 0.83, z + 0.06, 0.035, 0.032, 0.07, 8);
  for (let i = 0; i < 3; i++)
    m.rod(
      i === 1 ? P.berry : P.cream,
      [lx + 0.3, 0.9, z + 0.06],
      [lx + 0.3 + (i - 1) * 0.035, 1.06, z + 0.06 + (i - 1) * 0.01],
      0.006,
      4,
    );
  if (winter) {
    holly(m, tx + 0.1, 2.08, z + 0.12, 1.4, 0.3);
    holly(m, lx - 0.3, 0.83, z + 0.1, 1.0, 0.9);
  }
};

export const blockCraft: Maker = (m, _w, h, v, winter) => {
  const back = -h / 2 + 0.15;
  const z = back + 0.31;
  const top = 0.8;
  // chunky workbench: squared legs with pegged stretchers, drawer and a lower shelf with a stone-filled bucket
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) m.slab(tone(OAK, 1), sx * 0.38, 0, z + sz * 0.24, 0.1, top - 0.1, 0.1, 0.014);
  for (const sz of [-1, 1]) m.slab(tone(SPRUCE, 2), 0, 0.14, z + sz * 0.24, 0.7, 0.07, 0.05, 0.01);
  for (const sx of [-1, 1]) m.slab(tone(SPRUCE, 3), sx * 0.38, 0.14, z, 0.05, 0.07, 0.4, 0.01);
  m.slab(tone(OAK, 2), 0, 0.22, z, 0.66, 0.035, 0.44, 0.008);
  m.slab(tone(OAK, 0), 0, top - 0.17, z + 0.0, 0.8, 0.08, 0.54, 0.012);
  m.slab(tone(SPRUCE, 0), 0.0, top - 0.165, z + 0.28, 0.36, 0.07, 0.02, 0.006);
  m.cyl(P.iron, 0, top - 0.13, z + 0.3, 0.02, 0.02, 0.02, 8).rotation.x = Math.PI / 2;
  // thick top with a 3x3 inlaid crafting grid
  m.slab(tone(OAK, 3), 0, top - 0.1, z + 0.01, 0.94, 0.1, 0.64, 0.018);
  const grid = [OCHRE, SLATE, P.berry, SPRUCE, 0xd0c8b0, P.teal, SPRUCE, P.sage, OCHRE];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const i = r * 3 + c;
      m.slab(
        tone(grid[(i + v) % grid.length]!, i),
        -0.2 + c * 0.2,
        top - 0.005,
        z - 0.06 + (r - 1) * 0.19 + 0.06,
        0.17,
        0.012,
        0.17,
        0.004,
      );
    }
  m.slab(P.ebony, 0, top - 0.008, z + 0.0, 0.62, 0.006, 0.6, 0.002);
  for (let i = 0; i < 4; i++) {
    m.cube(P.iron, -0.3 + i * 0.2, top + 0.003, z, 0.01, 0.002, 0.6);
    m.cube(P.iron, 0, top + 0.003, z - 0.3 + i * 0.2, 0.62, 0.002, 0.01);
  }
  // hand tools hung from the right edge, a mallet and a saw blade tucked in
  m.slab(P.iron, 0.41, 0.45, z, 0.03, 0.3, 0.2, 0.005);
  m.rod(P.brass, [0.4, 0.65, z - 0.08], [0.4, 0.65, z + 0.08], 0.008, 5);
  m.rod(0x8a5230, [0.4, 0.62, z + 0.0], [0.4, 0.34, z + 0.0], 0.015, 6);
  m.slab(OAK, 0.4, 0.6, z + 0.0, 0.1, 0.12, 0.08, 0.012);
  // small anvil block and a mug on top, kept low in front
  m.slab(P.iron, -0.3, top + 0.01, z + 0.3, 0.16, 0.04, 0.1, 0.01);
  m.slab(P.iron, -0.3, top + 0.05, z + 0.3, 0.12, 0.03, 0.09, 0.006);
  m.cube(P.iron, -0.4, top + 0.07, z + 0.3, 0.06, 0.02, 0.05);
  mug(m, P.teal, 0.28, top + 0.0, z + 0.3, 0.9, 0.4);
  // lower shelf: a bucket of stone chips and rolled hide
  m.cyl(0x6a5642, -0.2, 0.255, z, 0.12, 0.14, 0.2, 12);
  for (let i = 0; i < 6; i++)
    m.blob(
      tone(P.stone, i),
      -0.2 + Math.sin(i * 1.4) * 0.06,
      0.46 + (i % 2) * 0.01,
      z + Math.cos(i * 1.4) * 0.06,
      0.08,
      0.06,
      0.07,
      0.8,
      5,
    );
  m.lay(0xa5693c, 0.2, 0.31, z, 0.05, 0.4, 'z', 10);
  m.torus(P.berry, 0.2, 0.31, z + 0.12, 0.05, 0.01).rotation.x = 0;
  if (winter) holly(m, 0.0, top + 0.012, z - 0.28, 1.0, 0.3);
};

export const blockBed: Maker = (m, w, _h, v, winter) => {
  const L = w - 0.12;
  const D = 0.9;
  const x0 = -L / 2;
  const z = 0;
  const frame = tone(OAK, 1);
  // chunky posts with block finials: head at the west end, taller than the foot
  const headH = 0.88,
    footH = 0.54;
  for (const sz of [-1, 1]) {
    m.slab(tone(OAK, 2), x0 + 0.06, 0, z + sz * (D / 2 - 0.06), 0.12, headH, 0.12, 0.018);
    m.slab(tone(SPRUCE, 1), x0 + 0.06, headH, z + sz * (D / 2 - 0.06), 0.15, 0.08, 0.15, 0.02);
    m.slab(tone(OAK, 3), -x0 - 0.06, 0, z + sz * (D / 2 - 0.06), 0.12, footH, 0.12, 0.018);
    m.slab(tone(SPRUCE, 2), -x0 - 0.06, footH, z + sz * (D / 2 - 0.06), 0.14, 0.06, 0.14, 0.018);
  }
  // side rails and slatted base
  for (const sz of [-1, 1]) m.slab(frame, 0, 0.14, z + sz * (D / 2 - 0.03), L - 0.2, 0.2, 0.05, 0.012);
  m.slab(tone(OAK, 0), 0, 0.12, z, L - 0.2, 0.05, D - 0.1, 0.01);
  for (let i = 0; i < 8; i++) m.cube(tone(SPRUCE, i), x0 + 0.2 + i * ((L - 0.4) / 7), 0.17, z, 0.08, 0.03, D - 0.1);
  // head and foot boards with inset panels and dowel pegs
  m.slab(tone(OAK, 4), x0 + 0.06, 0.18, z, 0.07, 0.62, D - 0.2, 0.014);
  m.slab(tone(SLATE, 3), x0 + 0.1, 0.3, z, 0.02, 0.36, D - 0.34, 0.006);
  m.slab(tone(OAK, 3), -x0 - 0.06, 0.18, z, 0.06, 0.3, D - 0.2, 0.014);
  for (let i = 0; i < 3; i++)
    m.cyl(P.brass, x0 + 0.1, 0.5 + (i % 2) * 0.12, z - 0.18 + i * 0.18, 0.012, 0.012, 0.014, 6).rotation.z =
      Math.PI / 2;
  // mattress, bolster and pillows
  m.slab(0xdacba7, 0.0, 0.2, z, L - 0.3, 0.14, D - 0.1, 0.03);
  m.pillow(P.cream, x0 + 0.28, 0.4, z - 0.2, 0.3, 0.12, 0.34, 12).rotation.set(0, 0.1, 0.12);
  m.pillow(tone(P.cream, 1), x0 + 0.28, 0.4, z + 0.2, 0.3, 0.12, 0.34, 12).rotation.set(0, -0.08, 0.12);
  m.cube(P.berry, x0 + 0.27, 0.45, z - 0.2, 0.2, 0.01, 0.01);
  // patchwork quilt: each square a different painted block of cloth
  const cols = [P.berry, P.mustard, SLATE, P.sage, P.cream, P.rust, P.teal, P.rose];
  const qx0 = x0 + 0.5,
    qL = L - 0.8;
  const nx = 7,
    nz = 4;
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++) {
      const idx = (i * 3 + k * 5 + v) % cols.length;
      const cx = qx0 + ((i + 0.5) * qL) / nx;
      const cz = z - D / 2 + 0.07 + ((k + 0.5) * (D - 0.14)) / nz;
      m.slab(tone(cols[idx]!, i + k), cx, 0.33, cz, qL / nx - 0.006, 0.05, (D - 0.14) / nz - 0.006, 0.012);
      if ((i + k) % 2 === 0)
        m.slab(
          tone(cols[(idx + 3) % cols.length]!, k),
          cx,
          0.38,
          cz,
          qL / nx - 0.07,
          0.006,
          (D - 0.14) / nz - 0.07,
          0.002,
        );
      m.cube(P.cream, cx, 0.386, cz, 0.012, 0.003, 0.012);
    }
  // quilt hangs over the near edge
  for (let i = 0; i < nx; i++) {
    const idx = (i * 3 + v + 2) % cols.length;
    m.slab(
      tone(cols[idx]!, i),
      qx0 + ((i + 0.5) * qL) / nx,
      0.18,
      z + D / 2 - 0.045,
      qL / nx - 0.006,
      0.17,
      0.03,
      0.008,
    );
  }
  // folded wool blanket at the foot, a book and a candle on the rail
  for (let i = 0; i < 3; i++)
    m.slab([P.cream, SLATE, P.cream][i]!, -x0 - 0.3, 0.38 + i * 0.03, z, 0.28, 0.03, D - 0.2, 0.01);
  m.cube(P.berry, -x0 - 0.3, 0.38, z - 0.34, 0.28, 0.1, 0.01);
  if (winter) {
    holly(m, -x0 - 0.06, footH + 0.07, z + 0.2, 1.2, 0.5);
  }
};

export const blockFlowerpot: Maker = (m, _w, _h, v, winter) => {
  const z = 0.0;
  const pot = [P.terracotta, SLATE, 0x8c6c3a, P.clay][v % 4]!;
  // stepped, square-shouldered glazed planter with a chunky rim and feet
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) m.slab(P.walnut, sx * 0.17, 0, z + sz * 0.17, 0.08, 0.06, 0.08, 0.012);
  m.slab(tone(pot, 1), 0, 0.06, z, 0.44, 0.1, 0.44, 0.02);
  m.slab(tone(pot, 3), 0, 0.16, z, 0.5, 0.2, 0.5, 0.025);
  m.slab(tone(pot, 4), 0, 0.36, z, 0.56, 0.06, 0.56, 0.02);
  m.slab(P.mud, 0, 0.405, z, 0.5, 0.01, 0.5, 0.003);
  for (let i = 0; i < 4; i++)
    m.slab(P.brass, -0.15 + i * 0.1, 0.2 + (i % 2) * 0.1, z + 0.253, 0.04, 0.04, 0.004, 0.002);
  // red tulips, trumpets of cream, dark leaves, a dense tuft of foliage
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const r = 0.04 + 0.2 * Math.sqrt((i + 1) / 14);
    m.leaf(
      tone(P.leafDeep, i),
      Math.sin(a) * 0.1,
      0.4,
      Math.cos(a) * 0.1 + z,
      0.28 + rnd(i) * 0.14,
      0.09,
      a,
      0.7 + 0.5 * rnd(i + 3),
    );
    void r;
  }
  const bloom = winter ? [P.berry, P.cream, P.berry] : [P.berry, 0xe0786a, P.mustard, P.cream];
  for (let i = 0; i < 8; i++) {
    const a = i * 0.9 + 0.3;
    const rr = 0.07 + 0.09 * rnd(i);
    const hh = 0.82 + 0.4 * rnd(i + 5);
    const tx = Math.sin(a) * rr * 1.4,
      tz = Math.cos(a) * rr * 1.4 + z;
    m.tube(
      0x58723d,
      [
        [Math.sin(a) * 0.03, 0.4, Math.cos(a) * 0.03 + z],
        [tx * 0.6, 0.4 + hh * 0.55, tz * 0.6],
        [tx, 0.4 + hh, tz],
      ],
      0.011,
      10,
      5,
    );
    const c = bloom[i % bloom.length]!;
    const head = m.turn(
      tone(c, i),
      tx,
      0.4 + hh,
      tz,
      [
        [0.01, -0.02],
        [0.05, 0.0],
        [0.06, 0.05],
        [0.05, 0.1],
        [0.03, 0.12],
      ],
      10,
    );
    head.rotation.set(Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2);
    for (let p = 0; p < 3; p++)
      m.blob(
        tone(c, p + 2),
        tx + Math.sin(a + p * 2.1) * 0.03,
        0.4 + hh + 0.1,
        tz + Math.cos(a + p * 2.1) * 0.03,
        0.04,
        0.07,
        0.04,
        1,
        5,
      );
  }
  if (winter) {
    for (let i = 0; i < 5; i++)
      m.blob(P.snow, -0.18 + i * 0.09, 0.42, z + 0.12 - (i % 2) * 0.2, 0.1, 0.04, 0.08, 0.9, 6);
    holly(m, 0.0, 0.42, z + 0.22, 1.1, 0);
  }
};
