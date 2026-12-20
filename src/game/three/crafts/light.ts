// The lighthouse: keeper's furniture, the stair, the great lamp and the lamp-room window.
import { hash2 } from '../../../core/cond.ts';
import { type Craft, type Maker, P, tone, type V3 } from './kit.ts';
import { bookRow, bookStack } from './nook.ts';

const NAVY = 0x2f4559;
const WASH = 0xe6dfcd;

function quilt(
  m: Craft,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  cols: number,
  rows: number,
  seed: number,
): void {
  const pal = [P.berry, NAVY, P.mustard, P.cream, P.pineGreen, 0x9b6a4a];
  m.puff(tone(P.cream, 0.04, 1), x, y, z, w, 0.05, d);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const c = pal[Math.floor(hash2(i, j, seed) * pal.length)]!;
      const pw = w / cols;
      const pd = d / rows;
      m.puff(
        tone(c, 0.08, i * 7 + j, seed),
        x - w / 2 + pw * (i + 0.5),
        y + 0.021,
        z - d / 2 + pd * (j + 0.5),
        pw * 0.94,
        0.02,
        pd * 0.94,
      );
    }
  }
}

export const make: Record<string, Maker> = {
  lh_bucket(m, c) {
    m.scale.setScalar(0.92);
    const stave = tone(P.oakLight, 0.1, 4);
    m.col(P.oakDark, 0, 0.0, 0, 0.215, 0.215, 0.025, 14);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      m.slab(tone(stave, 0.14, i), Math.sin(a) * 0.222, 0.19, Math.cos(a) * 0.222, 0.1, 0.34, 0.025, [
        0.0,
        a,
        0,
      ]).rotation.set(-Math.cos(a) * 0.09 * 0 + 0, a, 0);
    }
    // tapering is faked by banded rings; iron hoops with a rivet
    m.hoop(P.iron, 0, 0.05, 0, 0.222, 0.012, undefined, 16);
    m.hoop(P.iron, 0, 0.17, 0, 0.234, 0.011, undefined, 18);
    m.hoop(P.iron, 0, 0.33, 0, 0.246, 0.013, undefined, 18);
    m.blob(P.ironWarm, 0.0, 0.17, 0.243, 0.014, 0.014, 0.01);
    // whitewash inside, a drip crusted on the staves and a rope bail
    m.lathe(
      WASH,
      [
        [0.001, 0.28],
        [0.226, 0.28],
        [0.23, 0.285],
        [0.001, 0.285],
      ],
      0,
      0,
      0,
      { seg: 16 },
    );
    m.blob(WASH, 0.07, 0.288, 0.0, 0.08, 0.012, 0.07);
    for (const dx of [0.0, 0.08, -0.12])
      m.blob(
        WASH,
        Math.sin(dx * 5) * 0.236,
        0.27 - Math.abs(dx) * 0.4,
        Math.cos(dx * 5) * 0.236,
        0.016,
        0.035 + Math.abs(dx) * 0.3,
        0.008,
        [0, dx * 5, 0],
      );
    m.tube(
      P.rope,
      [
        [-0.24, 0.34, 0],
        [-0.22, 0.52, 0.02],
        [0, 0.6, 0.03],
        [0.22, 0.52, 0.02],
        [0.24, 0.34, 0],
      ],
      0.014,
      { seg: 20, radial: 5 },
    );
    m.blob(P.iron, -0.24, 0.34, 0, 0.02);
    m.blob(P.iron, 0.24, 0.34, 0, 0.02);
    // lime brush leaning inside, bristles stained
    m.limb(P.oak, [0.1, 0.3, -0.05], [0.26, 0.74, -0.1], 0.016, 0.012, 7);
    m.slab(tone(P.pine, 0.1, 2), 0.28, 0.77, -0.1, 0.08, 0.09, 0.03, [0, 0, -0.35]);
    m.slab(WASH, 0.1, 0.4, -0.04, 0.07, 0.12, 0.035, [0, 0, 0.15]);
    if (c.winter) m.puff(P.snow, 0, 0.286, 0, 0.4, 0.015, 0.4);
  },

  tower_stair(m) {
    // six worn stone treads cut into the wall, timber nosing, a rope rail on iron eyes
    const n = 7;
    const run = 0.86 / n;
    for (let i = 0; i < n; i++) {
      const h = 0.14 + i * 0.13;
      const z = 0.43 - run * (i + 0.5);
      m.slab(tone(P.stone, 0.1, i, 2), 0, h / 2, z, 0.92, h, run, undefined);
      m.slab(tone(P.oakLight, 0.12, i), 0, h + 0.005, z + run * 0.35, 0.9, 0.025, run * 0.34);
      for (const s of [-1, 1]) m.slab(tone(P.stoneDark, 0.1, i, s), s * 0.47, h / 2, z, 0.04, h, run);
      m.blob(tone(P.stoneLight, 0.1, i), (hash2(i, 1, 1) - 0.5) * 0.4, h + 0.02, z - 0.02, 0.1, 0.01, 0.05);
    }
    // iron rail posts and rope
    const pts: V3[] = [];
    for (let i = 0; i < n; i += 2) {
      const h = 0.14 + i * 0.13;
      const z = 0.43 - run * (i + 0.5);
      m.limb(P.iron, [0.44, h, z], [0.44, h + 0.62, z], 0.014, 0.012, 6);
      m.blob(P.iron, 0.44, h + 0.64, z, 0.022);
      pts.push([0.44, h + 0.62, z]);
    }
    m.tube(P.rope, pts, 0.016, { seg: 12, radial: 5 });
    // a lantern niche's sooty arch at the bottom of the flight
    m.slab(P.stoneDark, -0.41, 0.35, -0.05, 0.1, 0.1, 0.4).scale.y = 0.1;
  },

  keeper_bed(m, c) {
    const w = 0.84;
    const len = 1.86;
    // oak frame: turned corner posts with finials, headboard with a carved ship's wheel, low footboard
    const post = (x: number, z: number, hgt: number) => {
      m.lathe(
        P.oakDark,
        [
          [0.001, 0],
          [0.045, 0],
          [0.05, 0.05],
          [0.04, 0.12],
          [0.05, hgt * 0.6],
          [0.04, hgt - 0.1],
          [0.055, hgt - 0.07],
          [0.04, hgt - 0.03],
          [0.001, hgt],
        ],
        x,
        0,
        z,
        { seg: 10, shade: [0.7, 1.05] },
      );
      m.blob(P.brass, x, hgt + 0.02, z, 0.032);
    };
    post(-w / 2, -len / 2, 1.05);
    post(w / 2, -len / 2, 1.05);
    post(-w / 2, len / 2, 0.62);
    post(w / 2, len / 2, 0.62);
    for (const s of [-1, 1]) m.slab(P.oak, s * (w / 2), 0.28, 0, 0.06, 0.14, len - 0.1);
    m.boards(P.oakLight, 0, 0.22, 0.0, w - 0.06, 0.03, len - 0.1, 7, 6);
    // headboard planks with arched crown
    m.slab(P.oak, 0, 0.75, -len / 2, w - 0.1, 0.5, 0.06);
    m.slab(P.oakDark, 0, 1.0, -len / 2, w - 0.02, 0.07, 0.07);
    m.slab(P.oakDark, 0, 0.52, -len / 2, w - 0.02, 0.06, 0.07);
    for (let i = 0; i < 5; i++)
      m.slab(tone(P.oak, 0.12, i), -0.32 + i * 0.16, 0.76, -len / 2 + 0.036, 0.15, 0.44, 0.012);
    m.hoop(P.brass, 0, 0.77, -len / 2 + 0.05, 0.14, 0.014, [0, 0, 0], 16);
    m.hoop(P.brass, 0, 0.77, -len / 2 + 0.05, 0.05, 0.016, [0, 0, 0], 10);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      m.limb(
        P.brass,
        [Math.sin(a) * 0.05, 0.77 + Math.cos(a) * 0.05, -len / 2 + 0.05],
        [Math.sin(a) * 0.19, 0.77 + Math.cos(a) * 0.19, -len / 2 + 0.05],
        0.011,
        0.014,
        5,
      );
    }
    m.slab(P.oak, 0, 0.42, len / 2, w - 0.1, 0.34, 0.05);
    m.slab(P.oakDark, 0, 0.62, len / 2, w - 0.02, 0.06, 0.06);
    // mattress with the keeper's quilt, a bolster pillow, a navy striped pillow and a folded blanket
    m.puff(P.linen, 0, 0.36, 0.0, w - 0.1, 0.2, len - 0.2);
    quilt(m, 0, 0.47, 0.3, w - 0.14, len - 0.7, 4, 6, 3 + c.variant);
    m.puff(P.cream, 0, 0.5, -0.42, w - 0.16, 0.1, 0.3, [0.06, 0, 0]);
    m.puff(P.cream, 0, 0.55, -0.55, 0.54, 0.13, 0.26, [0.15, 0, 0]);
    for (let i = 0; i < 4; i++) m.box(NAVY, -0.2 + i * 0.13, 0.62, -0.51, 0.04, 0.005, 0.2).rotation.x = 0.15;
    m.puff(P.wool, 0.0, 0.56, -0.32, w - 0.2, 0.06, 0.16);
    m.puff(NAVY, 0, 0.54, 0.76, w - 0.18, 0.07, 0.22);
    for (let i = 0; i < 4; i++)
      m.puff(i % 2 ? P.cream : P.mustard, 0, 0.545 + i * 0.012, 0.76 + (i - 1.5) * 0.045, w - 0.2, 0.012, 0.035);
    // chart-case and slippers peeking from underneath
    m.slab(P.walnut, 0.2, 0.06, 0.35, 0.28, 0.09, 0.16, [0, 0.4, 0]);
    m.puff(P.berryDark, -0.2, 0.025, 0.48, 0.1, 0.045, 0.17, [0, -0.2, 0]);
    m.puff(P.berryDark, -0.1, 0.025, 0.36, 0.1, 0.045, 0.17, [0, 0.1, 0]);
  },

  keeper_books(m, c) {
    const w = 0.82;
    const d = 0.38;
    const h = 1.05;
    const paint = 0x39566b;
    m.slab(P.iron, 0, 0.035, 0, w, 0.07, d);
    for (const s of [-1, 1]) m.slab(tone(paint, 0.05, s), s * (w / 2 - 0.025), h / 2 + 0.03, 0, 0.05, h - 0.04, d);
    m.slab(tone(paint, 0.04, 3), 0, h / 2 + 0.03, -d / 2 + 0.012, w - 0.06, h - 0.04, 0.025);
    m.slab(P.oak, 0, h + 0.02, 0.01, w + 0.06, 0.04, d + 0.05);
    // fiddle rails along each shelf keep books in a rolling sea
    const shelves = [0.07, 0.4, 0.72];
    for (const y of shelves) {
      m.slab(P.oakLight, 0, y + 0.015, 0, w - 0.06, 0.03, d - 0.02);
      m.slab(P.brass, 0, y + 0.058, d / 2 - 0.02, w - 0.09, 0.012, 0.012);
      for (let i = 0; i < 4; i++)
        m.limb(
          P.brass,
          [-w / 2 + 0.1 + i * 0.2, y + 0.03, d / 2 - 0.02],
          [-w / 2 + 0.1 + i * 0.2, y + 0.07, d / 2 - 0.02],
          0.007,
          0.007,
          4,
        );
    }
    bookRow(m, -w / 2 + 0.05, w / 2 - 0.05, 0.1, -0.02, d * 0.7, 21 + c.variant, 0.27);
    bookRow(m, -w / 2 + 0.05, 0.05, 0.43, -0.02, d * 0.7, 22, 0.25);
    // log books lie flat; a rolled chart in a rack
    bookStack(m, 0.22, 0.43, 0.0, 0.3, 0.24, 4, 8);
    for (let i = 0; i < 3; i++) {
      m.limb(tone(P.cream, 0.08, i), [-0.3 + i * 0.1, 0.75, -0.08], [-0.28 + i * 0.1, 0.75, 0.15], 0.032, 0.032, 8);
      m.hoop(P.berry, -0.29 + i * 0.1, 0.75, 0.0, 0.034, 0.006, [0, 0, 1.55], 8);
    }
    bookRow(m, 0.1, w / 2 - 0.05, 0.75, -0.02, d * 0.7, 25, 0.24);
    // brass sextant and a ship in a bottle on top
    m.limb(P.brass, [-0.1, h + 0.05, 0.1], [-0.2, h + 0.3, -0.05], 0.012, 0.012, 6);
    m.limb(P.brass, [-0.1, h + 0.05, 0.1], [0.05, h + 0.3, -0.05], 0.012, 0.012, 6);
    m.tube(
      P.brassBright,
      [
        [-0.2, h + 0.3, -0.05],
        [-0.07, h + 0.38, -0.05],
        [0.05, h + 0.3, -0.05],
      ],
      0.012,
      { seg: 10, radial: 4 },
    );
    m.blob(P.glass, -0.07, h + 0.2, -0.05, 0.03, 0.03, 0.01);
    m.lathe(
      P.glass,
      [
        [0.001, 0],
        [0.05, 0],
        [0.06, 0.06],
        [0.04, 0.1],
        [0.02, 0.16],
        [0.001, 0.17],
      ],
      0.24,
      h + 0.04,
      0.0,
      { seg: 8, rot: [0, 0, Math.PI / 2 - 0.0] },
    ).position.set(0.17, h + 0.1, 0);
    m.slab(P.oakDark, 0.24, h + 0.06, 0.0, 0.26, 0.03, 0.1);
    m.slab(P.cream, 0.24, h + 0.115, 0.0, 0.1, 0.07, 0.008);
    m.blob(P.berry, 0.24, h + 0.09, 0.0, 0.06, 0.02, 0.012);
    m.slab(P.oakDark, 0.24, h + 0.09, 0.0, 0.008, 0.08, 0.008);
  },

  keeper_chair(m, c) {
    const wood = P.oak;
    // slat-backed captain's chair, rush-woven seat, turned legs with stretchers
    const seatH = 0.46;
    for (const x of [-0.22, 0.22]) {
      for (const z of [-0.2, 0.2]) {
        m.lathe(
          tone(wood, 0.08, x * 9, z),
          [
            [0.025, 0],
            [0.03, 0.15],
            [0.04, 0.2],
            [0.03, 0.26],
            [0.03, seatH],
          ],
          x * (z < 0 ? 1.12 : 1),
          0,
          z * 1.0 + (z < 0 ? -0.03 : 0),
          { seg: 8 },
        );
      }
    }
    for (const z of [-0.23, 0.2]) m.limb(P.oakDark, [-0.25, 0.16, z], [0.25, 0.16, z], 0.014, 0.014, 6);
    for (const x of [-0.25, 0.25]) m.limb(P.oakDark, [x, 0.19, -0.22], [x, 0.19, 0.2], 0.014, 0.014, 6);
    m.slab(wood, 0, seatH + 0.015, 0, 0.5, 0.04, 0.46);
    m.slab(P.oakDark, 0, seatH + 0.005, 0.22, 0.5, 0.05, 0.03);
    // woven rush inlay
    for (let i = 0; i < 8; i++) m.box(tone(P.hay, 0.12, i), 0, seatH + 0.037, -0.17 + i * 0.045, 0.38, 0.005, 0.04);
    for (let i = 0; i < 6; i++)
      m.box(tone(0xc29a52, 0.12, i), -0.14 + i * 0.056, seatH + 0.041, 0.0, 0.03, 0.004, 0.38);
    // back: two stiles, curved crest rail and four spindle slats
    for (const s of [-1, 1]) {
      m.limb(P.oakDark, [s * 0.25, seatH + 0.02, -0.23], [s * 0.25, 0.97, -0.27], 0.028, 0.022, 7);
      m.blob(P.brass, s * 0.25, 0.99, -0.27, 0.026);
    }
    m.tube(
      P.oakDark,
      [
        [-0.25, 0.88, -0.27],
        [-0.12, 0.92, -0.265],
        [0.12, 0.92, -0.265],
        [0.25, 0.88, -0.27],
      ],
      0.03,
      { seg: 10, radial: 5 },
    );
    m.slab(P.oak, 0, 0.8, -0.27, 0.46, 0.07, 0.02);
    for (let i = 0; i < 5; i++)
      m.limb(P.oak, [-0.16 + i * 0.08, seatH + 0.04, -0.24], [-0.16 + i * 0.08, 0.77, -0.27], 0.012, 0.012, 5);
    // folded wool blanket, a tied seat cushion
    m.puff(c.variant % 2 ? P.wool : NAVY, 0.0, seatH + 0.065, 0.02, 0.36, 0.05, 0.3, [0, 0.1, 0]);
    for (let i = 0; i < 3; i++)
      m.box(P.cream, -0.1 + i * 0.1, seatH + 0.093, 0.02, 0.025, 0.004, 0.28).rotation.y = 0.1;
    m.limb(P.berry, [-0.2, seatH + 0.06, 0.19], [-0.27, seatH - 0.1, 0.24], 0.006, 0.006, 4);
  },

  keeper_table(m, c) {
    const top = 0.75;
    const wood = tone(P.oak, 0.04, 3);
    for (const x of [-0.37, 0.37]) {
      for (const z of [-0.3, 0.3]) {
        m.lathe(
          tone(P.oakDark, 0.1, x * 9, z),
          [
            [0.03, 0],
            [0.034, 0.1],
            [0.045, 0.2],
            [0.034, 0.3],
            [0.04, 0.4],
            [0.034, 0.5],
            [0.045, 0.6],
            [0.04, 0.68],
          ],
          x,
          0,
          z,
          { seg: 8 },
        );
      }
    }
    m.slab(P.oakDark, 0, 0.62, 0.34, 0.78, 0.07, 0.03);
    m.slab(P.oakDark, 0, 0.62, -0.34, 0.78, 0.07, 0.03);
    m.slab(P.oakDark, 0.4, 0.62, 0, 0.03, 0.07, 0.62);
    m.slab(P.oakDark, -0.4, 0.62, 0, 0.03, 0.07, 0.62);
    // shallow drawer with a brass pull and escutcheon
    m.slab(P.oak, 0, 0.62, 0.352, 0.4, 0.09, 0.02);
    m.hoop(P.brass, 0, 0.62, 0.372, 0.022, 0.006, [0, 0, 0], 10);
    m.blob(P.brass, 0, 0.62, 0.364, 0.012);
    m.boards(wood, 0, top - 0.02, 0, 0.9, 0.04, 0.78, 5, 14);
    m.slab(P.oakDark, 0, top, 0.4, 0.92, 0.025, 0.025);
    // a chart with a rolled corner pinned under brass dividers, a compass rose
    m.slab(tone(0xe3d3a8, 0.04, 2), 0.0, top + 0.008, 0.02, 0.56, 0.006, 0.44, [0, 0.05, 0]);
    for (let i = 0; i < 7; i++)
      m.blob(
        tone(0xc2b27e, 0.1, i),
        -0.2 + hash2(i, 1, 1) * 0.35,
        top + 0.012,
        -0.12 + hash2(i, 2, 1) * 0.25,
        0.04 + hash2(i, 3, 1) * 0.03,
        0.002,
        0.03,
      );
    m.hoop(P.berryDark, -0.17, top + 0.012, 0.0, 0.06, 0.003, undefined, 14);
    for (let i = 0; i < 4; i++)
      m.box(P.berryDark, -0.17, top + 0.013, 0.0, 0.003, 0.002, 0.14).rotation.y = (i * Math.PI) / 4;
    m.puff(tone(0xe3d3a8, 0.04, 3), 0.27, top + 0.02, 0.2, 0.1, 0.03, 0.11, [0, 0.4, 0]);
    m.tube(
      P.brass,
      [
        [0.2, top + 0.014, 0.0],
        [0.1, top + 0.04, 0.1],
        [0.2, top + 0.014, 0.2],
      ],
      0.006,
      { seg: 8, radial: 4 },
    );
    m.limb(P.brassBright, [0.1, top + 0.034, 0.1], [0.27, top + 0.012, 0.24], 0.005, 0.003, 4);
    m.limb(P.brassBright, [0.1, top + 0.034, 0.1], [0.12, top + 0.012, 0.26], 0.005, 0.003, 4);
    // tin mug, ink well with a quill and a clay pipe
    m.lathe(
      0x8f959a,
      [
        [0.001, 0],
        [0.04, 0],
        [0.045, 0.1],
        [0.05, 0.105],
        [0.001, 0.105],
      ],
      -0.34,
      top,
      -0.22,
      { seg: 10, shade: [0.75, 1.05] },
    );
    m.tube(
      0x8f959a,
      [
        [-0.3, top + 0.08, -0.22],
        [-0.25, top + 0.08, -0.22],
        [-0.25, top + 0.03, -0.22],
        [-0.3, top + 0.02, -0.22],
      ],
      0.007,
      { seg: 8, radial: 4 },
    );
    m.lathe(
      P.glass,
      [
        [0.001, 0],
        [0.04, 0],
        [0.04, 0.04],
        [0.02, 0.05],
        [0.001, 0.05],
      ],
      0.3,
      top,
      -0.25,
      { seg: 8 },
    );
    m.blob(0x1e2a45, 0.3, top + 0.032, -0.25, 0.028, 0.006, 0.028);
    m.limb(P.cream, [0.3, top + 0.04, -0.25], [0.38, top + 0.24, -0.3], 0.007, 0.002, 4);
    m.leaf(P.cream, 0.34, top + 0.14, -0.27, 0.1, 0.03, [-1.0, 3.1, 0.0]);
    m.limb(0xe8e0cf, [0.05, top + 0.01, -0.28], [0.2, top + 0.015, -0.3], 0.006, 0.006, 5);
    m.blob(0xe8e0cf, 0.0, top + 0.03, -0.28, 0.02, 0.02, 0.02);
    if (c.variant % 2) m.slab(P.mustard, -0.1, top + 0.012, 0.3, 0.12, 0.016, 0.08, [0, 0.3, 0]);
  },

  keeper_lamp(m, c) {
    // standing paraffin lamp: cast foot, fluted brass stem, amber font, glass chimney, deep green shade
    m.lathe(
      P.iron,
      [
        [0.001, 0],
        [0.3, 0],
        [0.32, 0.03],
        [0.26, 0.07],
        [0.12, 0.13],
        [0.07, 0.2],
        [0.001, 0.2],
      ],
      0,
      0,
      0,
      { seg: 14, shade: [0.7, 1.05] },
    );
    m.hoop(P.brass, 0, 0.04, 0, 0.3, 0.012, undefined, 16);
    m.lathe(
      P.brass,
      [
        [0.001, 0.2],
        [0.04, 0.2],
        [0.035, 0.4],
        [0.055, 0.44],
        [0.035, 0.48],
        [0.035, 0.9],
        [0.05, 0.95],
        [0.001, 0.95],
      ],
      0,
      0,
      0,
      { seg: 10, shade: [0.8, 1.1] },
    );
    for (let i = 0; i < 4; i++) m.hoop(P.brassBright, 0, 0.55 + i * 0.1, 0, 0.038, 0.006, undefined, 10);
    // font and burner
    m.lathe(
      0xb87a35,
      [
        [0.001, 0.93],
        [0.1, 0.95],
        [0.14, 1.03],
        [0.1, 1.1],
        [0.001, 1.11],
      ],
      0,
      0,
      0,
      { seg: 14, shade: [0.8, 1.15] },
    );
    m.blob(0xffe0a0, 0.0, 1.03, 0.0, 0.08, 0.08, 0.08, undefined, true);
    m.col(P.brass, 0, 1.1, 0, 0.07, 0.055, 0.06, 10);
    m.tube(
      P.brass,
      [
        [0.13, 1.03, 0.0],
        [0.2, 1.01, 0.0],
        [0.2, 0.9, 0.0],
        [0.04, 0.82, 0.0],
      ],
      0.012,
      { seg: 10, radial: 4 },
    );
    // chimney and flame: the warm light of the lamp
    m.lathe(
      P.glass,
      [
        [0.05, 1.16],
        [0.065, 1.22],
        [0.045, 1.28],
        [0.04, 1.5],
        [0.05, 1.5],
        [0.05, 1.28],
        [0.07, 1.22],
        [0.055, 1.16],
      ],
      0,
      0,
      0,
      { seg: 10 },
    );
    m.blob(0xffcf78, 0.0, 1.26, 0.0, 0.032, 0.11, 0.032, undefined, true);
    m.blob(0xfff0c0, 0.0, 1.22, 0.0, 0.015, 0.05, 0.015, undefined, true);
    m.lathe(
      [P.pineGreen, P.berryDark, 0x2f4559][c.variant % 3]!,
      [
        [0.001, 1.58],
        [0.1, 1.5],
        [0.2, 1.33],
        [0.22, 1.3],
        [0.2, 1.3],
        [0.08, 1.46],
        [0.001, 1.5],
      ],
      0,
      0,
      0,
      { seg: 14, shade: [0.8, 1.1] },
    );
    m.hoop(P.brass, 0, 1.31, 0, 0.215, 0.007, undefined, 16);
    m.blob(P.brass, 0, 1.6, 0, 0.026);
    // a little draped shawl at the foot
    m.puff(P.wool, 0.16, 0.07, 0.15, 0.2, 0.025, 0.14, [0, 0.4, 0]);
  },

  big_lamp(m, c) {
    // the great lens: iron drum base, brass lantern gallery, stacked prisms around a flame
    m.lathe(
      P.stoneDark,
      [
        [0.001, 0],
        [0.9, 0],
        [0.92, 0.04],
        [0.86, 0.22],
        [0.001, 0.22],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.7, 1.0] },
    );
    m.lathe(
      P.iron,
      [
        [0.001, 0.22],
        [0.82, 0.22],
        [0.82, 0.32],
        [0.7, 0.34],
        [0.001, 0.34],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.8, 1.05] },
    );
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.blob(P.brass, Math.sin(a) * 0.76, 0.3, Math.cos(a) * 0.76, 0.028, 0.02, 0.028);
    }
    m.lathe(
      P.brass,
      [
        [0.001, 0.34],
        [0.7, 0.34],
        [0.72, 0.4],
        [0.62, 0.46],
        [0.6, 0.56],
        [0.001, 0.56],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.8, 1.12] },
    );
    m.hoop(P.brassBright, 0, 0.47, 0, 0.66, 0.015, undefined, 22);
    // pedestal beneath the flame and the inner burner
    m.lathe(
      P.brass,
      [
        [0.001, 0.56],
        [0.12, 0.56],
        [0.09, 0.7],
        [0.07, 0.8],
        [0.12, 0.84],
        [0.001, 0.86],
      ],
      0,
      0,
      0,
      { seg: 12, shade: [0.8, 1.15] },
    );
    m.blob(0xffd68a, 0, 1.15, 0, 0.17, 0.27, 0.17, undefined, true);
    m.blob(0xfff4d0, 0, 1.13, 0, 0.09, 0.17, 0.09, undefined, true);
    // concentric prism zones, each a toothed step in glass; faint green, with polished ridges
    const glass = [0xb4d4cf, 0xc2ddd6, 0xa5c9c7];
    const bands = [0.62, 0.78, 0.94, 1.1, 1.26, 1.42, 1.58];
    bands.forEach((y, i) => {
      const mid = Math.abs(y - 1.1) < 0.1;
      const r = 0.58 - Math.abs(y - 1.1) * 0.14;
      const prof: [number, number][] = [
        [r - 0.04, y],
        [r, y + 0.015],
        [r - 0.03, y + 0.045],
        [r + 0.015, y + 0.07],
        [r - 0.03, y + 0.1],
        [r, y + 0.13],
        [r - 0.04, y + 0.155],
      ];
      m.lathe(glass[i % 3]!, prof, 0, 0, 0, { seg: 20, shade: [0.85, 1.12] });
      if (!mid) m.hoop(P.brass, 0, y + 0.155, 0, r - 0.01, 0.01, undefined, 20);
    });
    // bullseye lens at the face
    m.blob(0xcfe7de, 0, 1.17, 0.5, 0.26, 0.26, 0.08);
    m.hoop(P.brassBright, 0, 1.17, 0.52, 0.28, 0.024, [0, 0, 0], 20);
    for (const r of [0.2, 0.13]) m.hoop(0xa9cdc7, 0, 1.17, 0.575, r, 0.009, [0, 0, 0], 18);
    m.blob(0xffffff, -0.07, 1.25, 0.57, 0.04, 0.03, 0.012);
    // brass astragals (window bars) and the lantern's belt rings
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      m.limb(
        P.brass,
        [Math.sin(a) * 0.74, 0.56, Math.cos(a) * 0.74],
        [Math.sin(a) * 0.6, 1.8, Math.cos(a) * 0.6],
        0.028,
        0.024,
        6,
      );
    }
    m.hoop(P.brass, 0, 0.6, 0, 0.74, 0.02, undefined, 24);
    m.hoop(P.brass, 0, 1.78, 0, 0.62, 0.025, undefined, 24);
    // roof: copper-green dome, ventilator and weather vane
    m.lathe(
      0x4f7a6d,
      [
        [0.001, 1.95],
        [0.14, 1.93],
        [0.45, 1.88],
        [0.62, 1.8],
        [0.66, 1.77],
        [0.001, 1.77],
      ],
      0,
      0,
      0,
      { seg: 20, shade: [0.7, 1.1] },
    );
    m.lathe(
      P.brass,
      [
        [0.12, 1.93],
        [0.1, 2.02],
        [0.05, 2.08],
        [0.001, 2.1],
      ],
      0,
      0,
      0,
      { seg: 10 },
    );
    m.blob(P.brassBright, 0, 2.16, 0, 0.06);
    m.limb(P.iron, [0, 2.2, 0], [0, 2.45, 0], 0.01, 0.007, 5);
    m.slab(P.iron, 0, 2.38, 0, 0.3, 0.03, 0.006);
    m.point(P.iron, 0.18, 2.38, 0, 0.03, 0.08).rotation.z = -Math.PI / 2;
    m.hoop(P.brass, 0, 2.32, 0, 0.07, 0.006, [0, 0, 0], 10);
    // maintenance things: oil can, polishing cloth draped on the rail, a brass key
    m.lathe(
      P.copper,
      [
        [0.001, 0],
        [0.06, 0],
        [0.065, 0.11],
        [0.03, 0.15],
        [0.001, 0.15],
      ],
      0.78,
      0.22,
      0.28,
      { seg: 10 },
    ).scale.setScalar(0.9);
    m.limb(P.copper, [0.76, 0.34, 0.28], [0.7, 0.45, 0.3], 0.012, 0.006, 5);
    m.puff(P.cream, -0.5, 0.37, 0.64, 0.22, 0.025, 0.14, [0, 0.4, 0.2]);
    if (c.winter) m.puff(P.snow, 0, 1.95, 0, 0.4, 0.04, 0.4);
  },

  lamp_window(m, c) {
    const w = 0.9;
    const hh = 1.1;
    const frame = WASH;
    // deep timber surround with a rounded top, painted lime-white and chipped to oak
    const arch = (y0: number, rr: number, thick: number, depth: number, col: number, zc: number) => {
      m.tube(
        col,
        Array.from({ length: 9 }, (_, i): V3 => {
          const a = (i / 8) * Math.PI;
          return [Math.cos(a) * rr, y0 + Math.sin(a) * rr, zc];
        }),
        thick,
        { seg: 18, radial: 4 },
      );
      void depth;
    };
    const top = hh / 2 - w / 2;
    m.slab(frame, -w / 2 + 0.05, (top - hh / 2) / 2, 0, 0.1, top + hh / 2, 0.2);
    m.slab(frame, w / 2 - 0.05, (top - hh / 2) / 2, 0, 0.1, top + hh / 2, 0.2);
    m.slab(frame, 0, -hh / 2 + 0.04, 0, w, 0.08, 0.2);
    arch(top - 0.0 + 0.0, w / 2 - 0.02, 0.05, 0.2, frame, 0.0);
    arch(top, w / 2 - 0.02, 0.04, 0.2, frame, 0.07);
    arch(top, w / 2 - 0.02, 0.04, 0.2, frame, -0.07);
    // glass: pale cool sky above the horizon and deep sea below, with a glint of lamp light
    const skyH = hh * 0.52;
    m.slab(0x8fb6c4, 0, top * 0.0 + (hh / 2 - skyH / 2) - 0.04, -0.01, w - 0.18, skyH, 0.02);
    m.blob(0x8fb6c4, 0, top, -0.01, w / 2 - 0.05, w / 2 - 0.05, 0.012);
    m.slab(0xe4c58c, 0, 0.12, -0.0, w - 0.18, 0.05, 0.022);
    m.slab(0x2f5368, 0, -0.2, -0.01, w - 0.18, hh - skyH - 0.18, 0.02);
    for (let i = 0; i < 6; i++)
      m.slab(tone(0x4e7d92, 0.15, i), -0.3 + i * 0.12, -0.05 - (i % 3) * 0.1, 0.002, 0.14, 0.012, 0.01);
    m.blob(0xf6e7bd, 0.2, 0.34, 0.004, 0.06, 0.05, 0.008);
    for (let i = 0; i < 5; i++) m.blob(0xf2dfb0, -0.2 + i * 0.1, 0.2 - (i % 2) * 0.05, 0.004, 0.012, 0.01, 0.006);
    // cross mullions: a vertical bar and two horizontals
    m.slab(frame, 0, 0.0, 0.03, 0.035, hh - 0.2, 0.08);
    m.slab(frame, 0, 0.12, 0.03, w - 0.16, 0.035, 0.08);
    m.slab(frame, 0, -0.18, 0.03, w - 0.16, 0.035, 0.08);
    // rounded sill that steps out toward the room, worn brass catch and a hinge
    m.slab(P.oakLight, 0, -hh / 2 - 0.015, 0.02, w + 0.12, 0.04, 0.2);
    m.slab(P.oak, 0, -hh / 2 - 0.045, 0.02, w + 0.04, 0.03, 0.18);
    m.blob(P.brass, 0.22, 0.0, 0.085, 0.028, 0.034, 0.014);
    m.limb(P.brassBright, [-0.06, -0.01, 0.1], [0.1, -0.01, 0.1], 0.01, 0.01, 5);
    for (const y of [0.35, -0.38]) m.slab(P.iron, -w / 2 + 0.05, y, 0.1, 0.07, 0.04, 0.012);
    // on the sill: a stub of candle in a saucer, a shell and a pot of sea thrift
    m.lathe(
      P.cream,
      [
        [0.001, 0],
        [0.05, 0],
        [0.065, 0.01],
        [0.001, 0.015],
      ],
      -0.26,
      -hh / 2 + 0.005,
      0.04,
      { seg: 10 },
    );
    m.lathe(
      P.berryDark,
      [
        [0.001, 0],
        [0.025, 0],
        [0.025, 0.07],
        [0.001, 0.07],
      ],
      -0.26,
      -hh / 2 + 0.015,
      0.04,
      { seg: 8 },
    );
    m.blob(0xffcb76, -0.26, -hh / 2 + 0.1, 0.04, 0.013, 0.025, 0.013, undefined, true);
    m.blob(0xe7d5c4, 0.05, -hh / 2 + 0.03, 0.05, 0.04, 0.025, 0.03, [0, 0.3, 0.1]);
    for (let i = 0; i < 4; i++) m.hoop(0xd4bfa7, 0.05, -hh / 2 + 0.035, 0.05, 0.012 + i * 0.008, 0.004, [0, 0.3, 0], 8);
    m.lathe(
      P.clay,
      [
        [0.001, 0],
        [0.04, 0],
        [0.055, 0.1],
        [0.06, 0.12],
        [0.001, 0.12],
      ],
      0.3,
      -hh / 2 + 0.005,
      0.04,
      { seg: 10 },
    );
    m.tuft(P.sage, 0.3, -hh / 2 + 0.12, 0.04, 10, 0.1, 0.8, 4, P.moss, 0.02);
    m.blob(0xd78a8e, 0.3, -hh / 2 + 0.25, 0.04, 0.03, 0.025, 0.03);
    if (c.winter) m.puff(0xeff1f6, 0, -hh / 2 + 0.002, -0.07, w + 0.06, 0.02, 0.1);
  },
};
