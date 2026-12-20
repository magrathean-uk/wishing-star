// The little things tucked into each room for her to find. Each has one bright focal point.
import { hash2 } from '../../../core/cond.ts';
import { baguette, boule, plait } from './bakery.ts';
import { star } from '../decoration.ts';
import { basket, bookStack } from './nook.ts';
import { Craft, type Maker, P, tone, type V3 } from './kit.ts';

function egg(m: Craft, x: number, y: number, z: number, s: number, col: number, yaw: number, speckle = true): void {
  m.blob(col, x, y + s * 0.95, z, s * 0.78, s * 1.0, s * 0.78, [0, yaw, 0], false, 1);
  m.blob(tone(col, 0.03, 3), x, y + s * 1.38, z, s * 0.6, s * 0.7, s * 0.6, [0, yaw, 0], false, 1);
  m.blob(0xffffff, x - s * 0.28, y + s * 1.2, z + s * 0.5, s * 0.1, s * 0.2, s * 0.07, [0, yaw, 0.3]);
  if (speckle) {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.7 + yaw;
      const h = 0.4 + hash2(i, 3, 1) * 1.1;
      const rr = s * 0.74 * Math.sqrt(Math.max(0.05, 1 - ((h - 1.0) / 1.2) ** 2));
      m.blob(
        tone(0x6b4a30, 0.2, i),
        x + Math.sin(a) * rr,
        y + h * s,
        z + Math.cos(a) * rr,
        s * 0.07,
        s * 0.05,
        s * 0.05,
      );
    }
  }
}

function berry(m: Craft, x: number, y: number, z: number, r: number): void {
  m.blob(P.berry, x, y, z, r, r, r);
  m.blob(0xffb0a0, x - r * 0.3, y + r * 0.3, z + r * 0.4, r * 0.25, r * 0.2, r * 0.15);
}

function holly(m: Craft, x: number, y: number, z: number, s: number, yaw: number): void {
  for (let i = 0; i < 3; i++) {
    const a = yaw + (i - 1) * 1.1;
    m.leaf(i === 1 ? P.deepPine : P.pineGreen, x, y, z, 0.15 * s, 0.1 * s, [0.35, a, 0]);
  }
  berry(m, x + Math.sin(yaw) * 0.015, y + 0.016 * s, z + Math.cos(yaw) * 0.015, 0.022 * s);
  berry(m, x - Math.sin(yaw) * 0.02, y + 0.012 * s, z + Math.cos(yaw) * 0.02 + 0.01, 0.019 * s);
  berry(m, x + 0.012 * s, y + 0.028 * s, z - 0.01, 0.02 * s);
}

function bow(m: Craft, x: number, y: number, z: number, s: number, col: number, yaw = 0): void {
  for (const k of [-1, 1]) {
    m.puff(
      col,
      x + Math.cos(yaw) * k * 0.055 * s,
      y + 0.012 * s,
      z - Math.sin(yaw) * k * 0.055 * s,
      0.09 * s,
      0.03 * s,
      0.05 * s,
      [0, yaw, k * 0.35],
    );
    m.limb(
      tone(col, 0.2, 2),
      [x, y, z],
      [x + Math.cos(yaw) * k * 0.09 * s, y - 0.04 * s, z - Math.sin(yaw) * k * 0.09 * s + 0.05 * s],
      0.012 * s,
      0.006 * s,
      5,
    );
  }
  m.blob(tone(col, 0.1, 5), x, y + 0.01 * s, z, 0.026 * s, 0.022 * s, 0.026 * s);
}

export const make: Record<string, Maker> = {
  find_box(m, c) {
    const col = [0x2f6a68, P.berry, 0x3d5f78, P.pineGreen][c.variant % 4]!;
    // painted toy chest on bun feet: arched lid, brass corners, a gold star and a ribbon
    for (const x of [-0.24, 0.24]) for (const z of [-0.14, 0.14]) m.blob(P.oakDark, x, 0.035, z, 0.04, 0.035, 0.04);
    m.slab(tone(col, 0.04, 1), 0, 0.2, 0, 0.62, 0.28, 0.4);
    m.slab(P.oakDark, 0, 0.07, 0, 0.64, 0.04, 0.42);
    // arched lid: half-cylinder of three planks
    m.limb(tone(col, 0.05, 2), [-0.31, 0.34, 0], [0.31, 0.34, 0], 0.19, 0.19, 14);
    const lid = m.slab(tone(col, 0.05, 3), 0, 0.2, 0, 0.64, 0.2, 0.42);
    lid.position.y = 0.26;
    for (const s of [-1, 1]) {
      m.slab(P.brass, s * 0.31, 0.2, 0.0, 0.025, 0.28, 0.42);
      for (const z of [-0.2, 0.2]) m.blob(P.brass, s * 0.318, 0.12, z, 0.018, 0.018, 0.018);
      m.hoop(P.brass, s * 0.325, 0.34, 0.0, 0.19, 0.012, [0, Math.PI / 2, 0], 14);
    }
    m.slab(P.brass, 0, 0.3, 0.2, 0.07, 0.08, 0.02);
    m.blob(P.iron, 0, 0.29, 0.212, 0.012, 0.016, 0.006);
    // gold star on the lid front, painted bunting and dots along the side
    const st = star(P.brassBright, 0.1, 5, true);
    st.position.set(0, 0.2, 0.208);
    st.rotation.z = 0.0;
    m.add(st);
    for (let i = 0; i < 5; i++)
      m.blob([P.cream, P.mustard, P.berry][i % 3]!, -0.2 + i * 0.1, 0.075 + (i % 2) * 0.0, 0.211, 0.017, 0.017, 0.007);
    // ribbon over the top, tied in a bow; a teddy's ear and paw peek out of the lid gap
    m.slab(P.berry, 0, 0.45, 0.0, 0.07, 0.01, 0.43, [0, 0, 0]).position.y = 0.45;
    bow(m, 0, 0.465, 0.0, 1.2, P.berry);
    m.blob(0xb8864f, 0.2, 0.37, -0.1, 0.07, 0.05, 0.05, [0, 0, 0.3]);
    m.blob(0xb8864f, 0.19, 0.4, -0.03, 0.03, 0.03, 0.02);
    m.blob(0x8a5d38, 0.19, 0.4, -0.03, 0.014, 0.014, 0.01);
  },

  find_tools(m, c) {
    void c;
    // carpenter's open tote of oak with a carry bar, tools standing proud, a tray of nails
    m.slab(P.oak, 0, 0.1, 0.0, 0.64, 0.18, 0.3);
    m.slab(tone(P.oakDark, 0.05, 1), 0, 0.06, 0.0, 0.66, 0.1, 0.32);
    for (let i = 0; i < 4; i++) m.slab(tone(P.oakLight, 0.1, i), 0, 0.205, -0.115 + i * 0.077, 0.62, 0.025, 0.07);
    m.slab(P.oakDark, -0.31, 0.2, 0.0, 0.025, 0.12, 0.3);
    m.slab(P.oakDark, 0.31, 0.2, 0.0, 0.025, 0.12, 0.3);
    m.limb(P.oakLight, [-0.31, 0.26, 0.0], [0.31, 0.26, 0.0], 0.026, 0.026, 8);
    for (const s of [-1, 1]) m.slab(P.iron, s * 0.31, 0.12, 0.155, 0.04, 0.2, 0.01);
    m.studs(P.brass, [-0.28, 0.17, 0.165], [0.28, 0.17, 0.165], 5, 0.011);
    // hammer: turned handle, heavy iron head, claw
    m.limb(P.oakLight, [-0.12, 0.2, 0.05], [0.0, 0.52, 0.02], 0.02, 0.016, 8);
    m.slab(P.iron, -0.01, 0.55, 0.02, 0.15, 0.06, 0.06, [0, 0, 0.12]);
    m.limb(P.ironWarm, [0.06, 0.55, 0.02], [0.14, 0.5, 0.02], 0.02, 0.006, 6);
    m.blob(0x9aa0a3, -0.09, 0.552, 0.02, 0.026, 0.026, 0.026);
    m.slab(P.brass, -0.05, 0.34, 0.035, 0.04, 0.03, 0.04, [0, 0, 0.3]);
    // saw handle, screwdriver, spanner, chisels in a row
    m.slab(0x8d9296, 0.17, 0.4, -0.05, 0.14, 0.3, 0.01, [0, 0, -0.35]);
    m.slab(P.oak, 0.1, 0.53, -0.05, 0.05, 0.1, 0.03, [0, 0, -0.35]);
    m.limb(P.berry, [0.1, 0.2, 0.08], [0.2, 0.46, 0.1], 0.022, 0.02, 7);
    m.limb(0x9aa0a3, [0.2, 0.46, 0.1], [0.23, 0.56, 0.1], 0.006, 0.005, 5);
    m.hoop(0x9aa0a3, -0.2, 0.46, -0.05, 0.04, 0.012, [0, 0, 0], 10);
    m.limb(0x9aa0a3, [-0.2, 0.38, -0.05], [-0.22, 0.2, -0.05], 0.012, 0.012, 6);
    for (let i = 0; i < 3; i++) {
      m.limb(tone(P.mustard, 0.1, i), [-0.25 + i * 0.05, 0.2, 0.1], [-0.26 + i * 0.05, 0.42, 0.1], 0.016, 0.012, 7);
      m.limb(0xb3b9bb, [-0.26 + i * 0.05, 0.42, 0.1], [-0.27 + i * 0.05, 0.5, 0.1], 0.008, 0.004, 5);
    }
    // pencil, folding rule and a spill of nails on the lid edge
    m.limb(0xd9a441, [-0.05, 0.215, 0.12], [0.2, 0.215, 0.12], 0.008, 0.008, 6);
    m.point(0xe3c79a, 0.215, 0.215, 0.12, 0.008, 0.025).rotation.z = -Math.PI / 2;
    m.slab(P.pine, 0.0, 0.22, -0.1, 0.28, 0.01, 0.03);
    for (let i = 0; i < 6; i++) m.box(0x777e82, 0.0 - 0.08 + i * 0.046, 0.231, -0.1, 0.002, 0.002, 0.03);
    for (let i = 0; i < 7; i++)
      m.limb(
        0x8a8f92,
        [0.22 + hash2(i, 1, 1) * 0.1, 0.014, 0.28 + hash2(i, 2, 1) * 0.06],
        [0.23 + hash2(i, 1, 1) * 0.1 + 0.03, 0.014, 0.28 + hash2(i, 2, 1) * 0.06 + 0.01],
        0.004,
        0.004,
        4,
      );
  },

  find_parcel(m, c) {
    const paper = [0xa8794d, 0xb08a58, 0x9c6e48, 0xa8794d][c.variant % 4]!;
    // brown-paper parcel: folded ends, crossed string, wax seal, stamps and a luggage tag
    m.slab(paper, 0, 0.17, 0, 0.58, 0.34, 0.4);
    m.slab(tone(paper, 0.08, 2), 0, 0.345, 0.0, 0.57, 0.012, 0.39, [0, 0, 0]);
    for (const s of [-1, 1]) {
      m.slab(tone(paper, 0.1, 3 + s), s * 0.295, 0.17, 0.0, 0.01, 0.31, 0.33);
      m.slab(tone(paper, 0.14, 5 + s), s * 0.3, 0.17, 0.0, 0.012, 0.22, 0.22, [0, 0, 0]);
    }
    for (let i = 0; i < 3; i++) m.box(tone(paper, 0.1, i), 0.0, 0.347, -0.17 + i * 0.17, 0.5, 0.006, 0.004);
    // string cross
    m.slab(0xe5d3a4, -0.08, 0.17, 0.0, 0.016, 0.352, 0.402);
    m.slab(0xe5d3a4, 0.0, 0.357, 0.0, 0.5, 0.012, 0.016);
    for (const k of [-1, 1]) m.slab(0xe5d3a4, 0.1 + k * 0.0, 0.17, 0.202, 0.016, 0.32, 0.004);
    // bow with trailing ends, and a sprig of holly
    bow(m, -0.08, 0.375, 0.0, 1.4, 0xe8dcb8, 0.3);
    holly(m, 0.02, 0.37, 0.07, 1.1, 0.8);
    // wax seal with a star in it
    m.puff(P.berryDark, 0.15, 0.225, 0.212, 0.1, 0.1, 0.03);
    m.blob(P.berry, 0.15, 0.225, 0.226, 0.035, 0.035, 0.01);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m.box(
        P.berryDark,
        0.15 + Math.sin(a) * 0.015,
        0.225 + Math.cos(a) * 0.015,
        0.232,
        0.008,
        0.026,
        0.004,
      ).rotation.z = -a;
    }
    // stamps and postmark, tag on twine
    for (let i = 0; i < 2; i++) {
      m.slab(i ? 0xd6b36a : P.pineGreen, -0.1 + i * 0.07, 0.3, 0.205, 0.055, 0.065, 0.006, [0, 0, 0]);
      m.box(P.cream, -0.1 + i * 0.07, 0.3, 0.209, 0.04, 0.05, 0.002);
    }
    m.hoop(0x4a3b34, 0.0, 0.26, 0.207, 0.04, 0.004, [0, 0, 0], 12);
    m.slab(P.cream, -0.27, 0.16, 0.14, 0.01, 0.14, 0.1, [0.1, 0, 0]).rotation.z = 0.05;
    m.tube(
      0xe5d3a4,
      [
        [-0.23, 0.32, 0.03],
        [-0.3, 0.25, 0.1],
        [-0.28, 0.2, 0.12],
      ],
      0.004,
      { seg: 8, radial: 3 },
    );
    for (let i = 0; i < 3; i++) m.box(0x4a3b34, -0.289, 0.19 + i * 0.03, 0.14, 0.002, 0.004, 0.06);
  },

  find_books(m, c) {
    // four books bound with a leather strap, topped by a gilt-edged volume with a ribbon marker
    const top = bookStack(m, 0, 0.0, 0.0, 0.5, 0.36, 4, 5 + c.variant);
    for (const x of [-0.12, 0.12]) m.slab(0x6a3e2c, x, top / 2, 0.0, 0.026, top + 0.012, 0.4);
    m.slab(0x6a3e2c, 0, top + 0.006, 0.0, 0.26, 0.012, 0.028);
    m.slab(P.brass, 0.0, top / 2, 0.2, 0.05, 0.05, 0.01);
    // open book on top: spread pages with ink lines, ribbon and a pressed leaf
    const oy = top + 0.012;
    m.slab(0x5a2f32, 0, oy + 0.01, 0.0, 0.5, 0.02, 0.36);
    for (const s of [-1, 1]) {
      m.puff(P.cream, s * 0.122, oy + 0.035, 0.0, 0.23, 0.028, 0.33, [0, 0, s * -0.1]);
      for (let i = 0; i < 6; i++)
        m.box(0x6a5b4a, s * 0.122, oy + 0.052, -0.12 + i * 0.045, 0.17, 0.002, 0.006).rotation.z = s * -0.1;
    }
    m.puff(P.cream, 0, oy + 0.03, 0.0, 0.03, 0.03, 0.33);
    m.tube(
      P.berry,
      [
        [0.0, oy + 0.05, 0.1],
        [0.04, oy + 0.04, 0.2],
        [0.08, oy + 0.02, 0.28],
      ],
      0.007,
      { seg: 8, radial: 3 },
    );
    m.leaf(P.mustard, -0.1, oy + 0.056, 0.0, 0.08, 0.05, [0, 0.6, 0]);
    // spectacles and a golden key: the shining focal point
    m.hoop(P.brassBright, -0.07, oy + 0.062, 0.12, 0.03, 0.004, [Math.PI / 2, 0, 0], 12);
    m.hoop(P.brassBright, 0.0, oy + 0.062, 0.12, 0.03, 0.004, [Math.PI / 2, 0, 0], 12);
    m.hoop(P.glass, -0.07, oy + 0.058, 0.12, 0.022, 0.003, [Math.PI / 2, 0, 0], 10);
    m.limb(P.brassBright, [-0.04, oy + 0.062, 0.12], [-0.03, oy + 0.062, 0.12], 0.004, 0.004, 4);
    m.hoop(P.brassBright, 0.17, oy + 0.052, 0.07, 0.03, 0.007, [Math.PI / 2, 0, 0], 10, true);
    m.limb(P.brassBright, [0.2, oy + 0.052, 0.07], [0.34, oy + 0.052, 0.07], 0.007, 0.007, 6, true);
    for (const x of [0.3, 0.33]) m.box(P.brassBright, x, oy + 0.052, 0.085, 0.015, 0.01, 0.03, true);
  },

  find_cake(m, _c) {
    // footed cake stand with a cream-iced fruit cake, holly, berries and one lit candle
    m.lathe(
      P.cream,
      [
        [0.001, 0.0],
        [0.17, 0.0],
        [0.19, 0.01],
        [0.06, 0.04],
        [0.04, 0.18],
        [0.05, 0.2],
        [0.3, 0.24],
        [0.32, 0.25],
        [0.3, 0.26],
        [0.001, 0.26],
      ],
      0,
      0,
      0,
      { seg: 18, shade: [0.85, 1.08] },
    );
    m.hoop(P.berry, 0, 0.255, 0, 0.3, 0.008, undefined, 20);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      m.blob(P.cream, Math.sin(a) * 0.31, 0.24, Math.cos(a) * 0.31, 0.012, 0.012, 0.012);
    }
    m.lathe(
      0x6a3b28,
      [
        [0.001, 0.26],
        [0.25, 0.26],
        [0.26, 0.28],
        [0.26, 0.4],
        [0.001, 0.4],
      ],
      0,
      0,
      0,
      { seg: 20, shade: [0.8, 1.1] },
    );
    m.lathe(
      0xf3ecde,
      [
        [0.001, 0.385],
        [0.2, 0.385],
        [0.25, 0.36],
        [0.245, 0.3],
        [0.25, 0.26],
        [0.26, 0.28],
        [0.255, 0.3],
        [0.27, 0.35],
        [0.265, 0.39],
        [0.2, 0.415],
        [0.001, 0.415],
      ],
      0,
      0,
      0,
      { seg: 20, shade: [0.9, 1.08] },
    );
    // icing drips round the shoulder
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const len = 0.04 + hash2(i, 1, 1) * 0.08;
      m.blob(0xf6f0e4, Math.sin(a) * 0.268, 0.36 - len / 2, Math.cos(a) * 0.268, 0.024, len / 2 + 0.01, 0.024);
    }
    // sugared holly wreath
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.leaf(i % 2 ? P.pineGreen : P.deepPine, Math.sin(a) * 0.08, 0.41, Math.cos(a) * 0.08, 0.14, 0.09, [0.12, a, 0]);
    }
    for (let i = 0; i < 7; i++) berry(m, Math.sin(i * 0.9) * 0.15, 0.42, Math.cos(i * 0.9) * 0.15, 0.022);
    for (let i = 0; i < 8; i++)
      m.blob(0xffffff, Math.sin(i * 2.1) * 0.18, 0.42, Math.cos(i * 2.1) * 0.18, 0.008, 0.005, 0.008);
    // candle in a holder, with its tiny warm flame as the focal point
    m.col(P.brass, 0, 0.41, 0.0, 0.03, 0.025, 0.03, 8);
    m.col(P.cream, 0, 0.44, 0.0, 0.02, 0.02, 0.14, 8);
    m.blob(0xffcf78, 0, 0.62, 0, 0.018, 0.04, 0.018, undefined, true);
    m.blob(0xfff4c8, 0, 0.61, 0, 0.008, 0.022, 0.008, undefined, true);
    // a cut slice leaning on the plate, a cake knife
    m.slab(0x6a3b28, 0.17, 0.3, 0.38 - 0.1, 0.12, 0.1, 0.08, [0.0, 0.5, 0.0]);
    m.slab(0xf3ecde, 0.17, 0.36, 0.28, 0.12, 0.03, 0.08, [0.0, 0.5, 0.0]);
    m.slab(0xe5d8bc, 0.12, 0.263, 0.37, 0.025, 0.006, 0.17, [0, 0.3, 0]);
    m.slab(P.oak, 0.1, 0.268, 0.48, 0.03, 0.02, 0.07, [0, 0.3, 0]);
    // raisins and crumbs
    for (let i = 0; i < 6; i++)
      m.blob(0x3a2018, -0.2 + i * 0.07, 0.265, 0.2 + hash2(i, 1, 1) * 0.12, 0.012, 0.007, 0.01);
  },

  find_cookies(m, c) {
    const tin = [P.pineGreen, P.berry, 0x2f4559, P.pineGreen][c.variant % 4]!;
    // round biscuit tin with a hand-painted village and a gold rim; lid propped against it
    m.lathe(
      tin,
      [
        [0.001, 0],
        [0.26, 0],
        [0.275, 0.02],
        [0.275, 0.22],
        [0.285, 0.23],
        [0.285, 0.26],
        [0.265, 0.27],
        [0.255, 0.25],
        [0.255, 0.24],
        [0.001, 0.12],
      ],
      0,
      0,
      0,
      { seg: 20, shade: [0.7, 1.1] },
    );
    m.hoop(P.brassBright, 0, 0.265, 0, 0.275, 0.012, undefined, 22);
    m.hoop(P.brassBright, 0, 0.03, 0, 0.272, 0.01, undefined, 22);
    // snowy village frieze: houses, trees and a golden moon around the side
    for (let i = 0; i < 7; i++) {
      const a = 0.2 + i * 0.35 - 1.0;
      const r = 0.279;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (i % 3 === 2) {
        m.point(P.deepPine, x, 0.13, z, 0.03, 0.09).rotation.y = a;
        m.blob(P.snow, x, 0.17, z + 0.002, 0.012, 0.012, 0.01);
      } else {
        m.slab(i % 2 ? P.cream : 0xd9b87a, x, 0.095, z, 0.055, 0.05, 0.01, [0, a, 0]);
        m.slab(P.berry, x, 0.13, z, 0.07, 0.025, 0.012, [0, a, 0]).rotation.z = 0;
        m.blob(0xffcb76, x, 0.09, z + 0.005, 0.009, 0.012, 0.005, [0, a, 0], true);
      }
    }
    m.blob(P.brassBright, Math.sin(-0.5) * 0.28, 0.2, Math.cos(-0.5) * 0.28, 0.02, 0.02, 0.006);
    // heaped gingerbread: stars, rounds and hearts with icing, stacked above the rim
    const col = [0xb8743a, 0xc4823f, 0xa86230];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const rr = 0.14 + (i % 2) * 0.03;
      const st = star(col[i % 3]!, 0.075 + (i % 3) * 0.005, 5);
      st.position.set(Math.sin(a) * rr, 0.24 + (i % 3) * 0.02, Math.cos(a) * rr);
      st.rotation.set(-Math.PI / 2 + Math.sin(i) * 0.3, 0, a * 2);
      m.add(st);
      m.blob(P.cream, Math.sin(a) * rr, 0.272 + (i % 3) * 0.02, Math.cos(a) * rr, 0.015, 0.006, 0.015);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      m.blob(
        tone(0xc88d4a, 0.1, i),
        Math.sin(a) * 0.07,
        0.3 + (i % 2) * 0.02,
        Math.cos(a) * 0.07,
        0.065,
        0.018,
        0.065,
        [Math.sin(i) * 0.2, 0, Math.cos(i) * 0.2],
      );
      m.blob(P.cream, Math.sin(a) * 0.07, 0.32 + (i % 2) * 0.02, Math.cos(a) * 0.07, 0.04, 0.005, 0.04);
      m.blob(P.berry, Math.sin(a) * 0.07, 0.326 + (i % 2) * 0.02, Math.cos(a) * 0.07, 0.012, 0.007, 0.012);
    }
    const topStar = star(P.brassBright, 0.07, 5, true);
    topStar.position.set(0, 0.35, 0.02);
    topStar.rotation.set(-Math.PI / 2 + 0.2, 0, 0.3);
    m.add(topStar);
    // lid hinged ajar on the tin's back rim, its gold-edged wreath turned to the room
    const hinge = new Craft();
    hinge.position.set(0, 0.27, -0.26);
    hinge.rotation.x = -0.55;
    m.add(hinge);
    hinge.lathe(
      tin,
      [
        [0.001, 0.02],
        [0.29, 0.0],
        [0.3, 0.04],
        [0.29, 0.06],
        [0.001, 0.07],
      ],
      0,
      0,
      0.28,
      { seg: 18, shade: [0.8, 1.1] },
    );
    hinge.hoop(P.brassBright, 0, 0.065, 0.28, 0.27, 0.01, undefined, 18);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      hinge.leaf(i % 2 ? P.pineGreen : P.deepPine, Math.sin(a) * 0.12, 0.07, 0.28 + Math.cos(a) * 0.12, 0.1, 0.06, [
        -0.1,
        a,
        0,
      ]);
    }
    hinge.blob(P.berry, 0, 0.08, 0.28, 0.025);
    // crumbs
    for (let i = 0; i < 6; i++)
      m.blob(tone(0xc4823f, 0.2, i), -0.3 + i * 0.12, 0.01, 0.35 + hash2(i, 1, 1) * 0.1, 0.012, 0.008, 0.01);
  },

  find_bread(m, c) {
    m.scale.setScalar(0.8);
    m.position.x = -0.08;
    // a plaited festive loaf on a worn board with a wheat sheaf and bread knife
    m.slab(P.oakLight, 0, 0.025, 0, 0.7, 0.05, 0.42);
    m.slab(tone(P.oak, 0.08, 2), 0, 0.01, 0, 0.72, 0.02, 0.44);
    m.blob(P.oakLight, -0.36, 0.025, 0, 0.05, 0.025, 0.21);
    m.hoop(P.oakDark, 0.28, 0.03, 0.12, 0.025, 0.007, [0, 0, 0], 10);
    m.puff(P.linen, 0.0, 0.052, 0.0, 0.62, 0.012, 0.34, [0, 0.05, 0]);
    for (let i = 0; i < 4; i++) m.box(P.berry, -0.25 + i * 0.16, 0.06, 0.0, 0.02, 0.003, 0.34);
    plait(m, 0.0, 0.06, 0.0, 0.56, 0.12, c.variant + 3);
    // glossy glaze, scattered seeds and a berry-red ribbon band
    for (let i = 0; i < 14; i++)
      m.blob(
        0xf1e6c4,
        -0.22 + hash2(i, 1, 1) * 0.44,
        0.115 + hash2(i, 2, 1) * 0.02,
        -0.04 + hash2(i, 3, 1) * 0.08,
        0.008,
        0.004,
        0.005,
        [0, i, 0],
      );
    m.puff(P.berry, 0.0, 0.1, 0.0, 0.055, 0.1, 0.17, [0, 0.0, 0]);
    bow(m, 0, 0.16, 0.0, 1.1, P.berry, 0.1);
    // wheat sheaf bound with twine
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.1;
      m.tube(
        P.hay,
        [
          [0.28 + a * 0.1, 0.06, -0.12 - 0.03 * i * 0.2],
          [0.3 + a * 0.5, 0.2, -0.13],
          [0.3 + a * 1.2, 0.34, -0.12],
        ],
        0.005,
        { seg: 6, radial: 3 },
      );
      for (let k = 0; k < 4; k++)
        m.blob(tone(P.hay, 0.12, i, k), 0.3 + a * 1.25, 0.35 + k * 0.022, -0.12, 0.013, 0.025, 0.01, [0, 0, a * 0.5]);
    }
    m.hoop(P.rope, 0.285, 0.16, -0.12, 0.028, 0.006, undefined, 8);
    // bread knife with a long serrated blade, plus a pat of butter
    m.slab(0x9aa0a3, -0.2, 0.062, 0.2, 0.3, 0.008, 0.03, [0, 0.12, 0]);
    for (let i = 0; i < 10; i++) m.box(0x9aa0a3, -0.32 + i * 0.026, 0.058, 0.205 - i * 0.003, 0.012, 0.01, 0.008);
    m.slab(P.oak, 0.02, 0.068, 0.17, 0.1, 0.03, 0.035, [0, 0.12, 0]);
    m.slab(0xf0d16a, 0.2, 0.07, 0.1, 0.07, 0.025, 0.05, [0, 0.3, 0]);
    for (let i = 0; i < 4; i++) m.blob(P.crust, -0.1 + i * 0.07, 0.065, -0.2 - 0.0, 0.01, 0.005, 0.01);
    void baguette;
    void boule;
  },

  find_eggs(m, c) {
    // a wicker nest-basket lined with straw: three speckled eggs and one pale blue, a downy feather
    const rad = basket(m, 0, 0, 0, 0.26, 0.34, 0.15, 0xa98350, 18);
    void rad;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + hash2(i, 1, 1);
      const r = 0.12 + hash2(i, 2, 1) * 0.2;
      const y = 0.11 + hash2(i, 3, 1) * 0.05;
      const p: V3 = [Math.sin(a) * r, y, Math.cos(a) * r];
      m.limb(
        tone(P.hay, 0.15, i),
        p,
        [p[0] + Math.cos(a + i) * 0.13, p[1] + 0.02, p[2] + Math.sin(a + i) * 0.13],
        0.004,
        0.003,
        3,
      );
    }
    m.puff(tone(P.hay, 0.08, 4), 0, 0.115, 0, 0.5, 0.05, 0.5);
    const eggs: [number, number, number, number, number][] = [
      [-0.07, 0.115, 0.07, 0xe7d3ae, 0.4],
      [0.09, 0.115, 0.06, 0xd9b48b, 1.4],
      [0.0, 0.118, -0.1, 0xefe5cc, 2.2],
      [0.02, 0.2, 0.01, [0x9cc8c8, 0xc2d9c0, 0x9cc8c8, 0xa8c4d6][c.variant % 4]!, 0.9],
    ];
    eggs.forEach(([x, y, z, col, yaw], i) => egg(m, x, y, z, i === 3 ? 0.062 : 0.058, col, yaw, i !== 3));
    // lightly glowing golden egg: the little treasure at the heart of the nest
    m.blob(P.brassBright, 0.14, 0.145, -0.07, 0.036, 0.05, 0.036, [0, 0, 0.4], true);
    m.blob(0xfff0b8, 0.125, 0.16, -0.055, 0.008, 0.014, 0.008);
    // feather and loose straw on the floor
    m.leaf(P.cream, 0.32, 0.015, 0.34, 0.2, 0.05, [0.0, 0.6, 0]);
    m.limb(0xcdbf9a, [0.3, 0.014, 0.3], [0.4, 0.014, 0.5], 0.004, 0.003, 4);
    for (let i = 0; i < 5; i++)
      m.limb(
        tone(P.hay, 0.15, i),
        [-0.3 + i * 0.06, 0.008, 0.4 + hash2(i, 1, 1) * 0.08],
        [-0.2 + i * 0.06, 0.008, 0.45 + hash2(i, 2, 1) * 0.1],
        0.004,
        0.003,
        3,
      );
    // tiny hand-painted tag
    m.slab(P.cream, -0.28, 0.2, 0.2, 0.05, 0.06, 0.005, [0, 0.9, 0.2]);
    void bookStack;
  },
};
