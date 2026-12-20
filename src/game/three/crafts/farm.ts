// The farmer's house and the windmill: tools, churn, bucket, seed and grain sacks, the mill stones.
import { hash2 } from '../../../core/cond.ts';
import { sack } from './bakery.ts';
import { Craft, type Maker, P, tone, type V3 } from './kit.ts';

const BURLAP = 0xb39a6c;
const STEEL = 0x8f979a;

function wheatEar(m: Craft, x: number, y: number, z: number, h: number, lean: number, seed: number): void {
  const top: V3 = [x + lean, y + h, z];
  m.tube(P.hay, [[x, y, z], [x + lean * 0.3, y + h * 0.5, z], top], 0.004, { seg: 6, radial: 3 });
  for (let i = 0; i < 6; i++) {
    for (const s of [-1, 1]) {
      m.blob(tone(P.hay, 0.1, i, seed), top[0] + s * 0.009, top[1] - i * 0.017 + 0.03, top[2], 0.008, 0.016, 0.007, [
        0,
        0,
        s * 0.3,
      ]);
    }
  }
  m.limb(P.hay, top, [top[0] + lean * 0.3, top[1] + 0.07, top[2]], 0.002, 0.001, 3);
}

function grainSpill(m: Craft, x: number, y: number, z: number, r: number, col: number, n: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    const a = hash2(i, seed, 1) * 6.28;
    const d = Math.sqrt(hash2(i, seed, 2)) * r;
    m.blob(tone(col, 0.2, i, seed), x + Math.sin(a) * d, y + 0.006, z + Math.cos(a) * d, 0.011, 0.007, 0.007, [
      0,
      a,
      0,
    ]);
  }
}

export const make: Record<string, Maker> = {
  tool_rack(m, c) {
    const W = 1.8;
    // standing frame of two posts, top rail with a little pent roof and a low tool shelf
    for (const s of [-1, 1]) {
      m.slab(tone(P.oakDark, 0.1, s), s * (W / 2 - 0.06), 0.72, -0.05, 0.12, 1.44, 0.12);
      m.slab(P.oakDark, s * (W / 2 - 0.06), 0.03, 0.12, 0.12, 0.06, 0.42);
      m.slab(P.oakDark, s * (W / 2 - 0.06), 0.03, -0.22, 0.12, 0.06, 0.2);
    }
    m.slab(P.oak, 0, 1.36, -0.05, W, 0.12, 0.1);
    m.slab(P.oakLight, 0, 1.47, -0.02, W + 0.12, 0.04, 0.3, [-0.18, 0, 0]);
    m.slab(P.oak, 0, 0.82, -0.05, W - 0.1, 0.1, 0.09);
    m.boards(P.pine, 0, 0.6, -0.1, W - 0.12, 0.02, 0.12, 2, 12);
    for (let i = 0; i < 9; i++)
      m.limb(P.oakDark, [-0.78 + i * 0.195, 1.36, -0.0], [-0.78 + i * 0.195, 1.36, 0.09], 0.016, 0.014, 6).rotation.x +=
        0;
    // the pegs
    const pegs: number[] = [];
    for (let i = 0; i < 8; i++) {
      const x = -0.76 + i * 0.217;
      pegs.push(x);
      m.limb(P.oakLight, [x, 1.26, 0.0], [x, 1.26, 0.13], 0.017, 0.014, 6);
      m.blob(P.oakLight, x, 1.26, 0.135, 0.021, 0.021, 0.015);
    }
    const steel = (i: number) => tone(STEEL, 0.1, i);
    const haft = (i: number) => tone(P.oakLight, 0.1, i);
    // 1. spade
    const hang = (x: number, top: number, bot: number) => {
      m.limb(haft(Math.round(x * 9)), [x, top, 0.12], [x, bot, 0.12], 0.021, 0.019, 7);
    };
    hang(pegs[0]!, 1.3, 0.35);
    m.slab(steel(1), pegs[0]!, 0.25, 0.125, 0.19, 0.28, 0.018);
    m.slab(P.oak, pegs[0]!, 1.31, 0.12, 0.1, 0.04, 0.04);
    // 2. garden fork
    hang(pegs[1]!, 1.3, 0.55);
    m.slab(steel(2), pegs[1]!, 0.52, 0.125, 0.16, 0.05, 0.02);
    for (let i = 0; i < 4; i++)
      m.limb(
        steel(3),
        [pegs[1]! - 0.065 + i * 0.043, 0.5, 0.125],
        [pegs[1]! - 0.065 + i * 0.043, 0.19, 0.125],
        0.012,
        0.005,
        5,
      );
    // 3. rake
    hang(pegs[2]!, 1.3, 0.42);
    m.slab(P.oakDark, pegs[2]!, 0.4, 0.125, 0.38, 0.032, 0.03);
    for (let i = 0; i < 9; i++)
      m.limb(
        steel(i),
        [pegs[2]! - 0.17 + i * 0.0425, 0.4, 0.14],
        [pegs[2]! - 0.17 + i * 0.0425, 0.3, 0.14],
        0.007,
        0.003,
        4,
      );
    // 4. scythe with its curved blade and grip
    m.tube(
      P.oak,
      [
        [pegs[3]!, 1.3, 0.12],
        [pegs[3]! + 0.02, 0.9, 0.13],
        [pegs[3]! - 0.02, 0.5, 0.14],
        [pegs[3]!, 0.25, 0.14],
      ],
      0.02,
      { seg: 16, radial: 6 },
    );
    m.tube(
      steel(4),
      [
        [pegs[3]! + 0.0, 1.26, 0.12],
        [pegs[3]! + 0.2, 1.34, 0.12],
        [pegs[3]! + 0.42, 1.2, 0.12],
        [pegs[3]! + 0.5, 0.98, 0.12],
      ],
      0.014,
      { seg: 14, radial: 4 },
    );
    m.limb(P.oak, [pegs[3]! - 0.1, 0.9, 0.13], [pegs[3]! - 0.02, 0.88, 0.14], 0.014, 0.014, 5);
    // 5. hand saw
    m.slab(steel(5), pegs[4]!, 0.98, 0.14, 0.05, 0.5, 0.008);
    for (let i = 0; i < 14; i++) m.box(steel(6), pegs[4]! + 0.03, 0.78 + i * 0.033, 0.14, 0.012, 0.01, 0.008);
    m.slab(P.oak, pegs[4]!, 1.28, 0.14, 0.055, 0.14, 0.028);
    // 6. hammer and tongs on pegs lower down, 7. coiled rope, 8. gardener's basket on a strap
    m.limb(P.oakLight, [pegs[5]!, 1.26, 0.14], [pegs[5]!, 0.98, 0.14], 0.016, 0.014, 6);
    m.slab(P.iron, pegs[5]!, 1.0 + 0.0, 0.14, 0.12, 0.05, 0.05);
    m.tube(
      P.ironWarm,
      [
        [pegs[5]! + 0.06, 1.26, 0.14],
        [pegs[5]! + 0.05, 1.0, 0.15],
        [pegs[5]! + 0.07, 0.8, 0.14],
      ],
      0.009,
      { seg: 8, radial: 4 },
    );
    for (let i = 0; i < 6; i++)
      m.hoop(
        tone(P.rope, 0.1, i),
        pegs[6]!,
        1.15 - i * 0.012,
        0.15,
        0.11 - (i % 3) * 0.008,
        0.012,
        [0, 0, 0],
        14,
        false,
        4,
      );
    m.tube(
      P.rope,
      [
        [pegs[6]! + 0.08, 1.14, 0.15],
        [pegs[6]! + 0.12, 1.0, 0.16],
        [pegs[6]! + 0.1, 0.92, 0.16],
      ],
      0.011,
      { seg: 8, radial: 4 },
    );
    m.tube(
      P.leaf,
      [
        [pegs[7]! - 0.1, 1.26, 0.13],
        [pegs[7]! - 0.14, 1.0, 0.15],
        [pegs[7]! - 0.0, 0.88, 0.18],
        [pegs[7]! + 0.12, 1.0, 0.15],
        [pegs[7]! + 0.09, 1.26, 0.13],
      ],
      0.007,
      { seg: 14, radial: 3 },
    );
    m.lathe(
      0xb98c55,
      [
        [0.001, 0],
        [0.12, 0],
        [0.18, 0.12],
        [0.001, 0.12],
      ],
      pegs[7]!,
      0.72,
      0.18,
      { seg: 10, rot: [0, 0, 0] },
    );
    // lower shelf: seed tins, twine and trowels, a boot-scraper beside
    m.slab(P.walnut, 0, 0.32, 0.03, W - 0.2, 0.04, 0.3);
    for (const s of [-1, 1]) m.slab(P.oakDark, s * (W / 2 - 0.2), 0.16, 0.03, 0.06, 0.32, 0.26);
    for (let i = 0; i < 3; i++) {
      m.lathe(
        [P.berry, P.pineGreen, P.mustard][i]!,
        [
          [0.001, 0],
          [0.07, 0],
          [0.075, 0.1],
          [0.07, 0.115],
          [0.001, 0.115],
        ],
        -0.55 + i * 0.17,
        0.34,
        0.05,
        { seg: 10 },
      );
      m.slab(P.cream, -0.55 + i * 0.17, 0.4, 0.12, 0.07, 0.04, 0.005);
    }
    m.lathe(
      P.rope,
      [
        [0.001, 0],
        [0.06, 0],
        [0.06, 0.08],
        [0.001, 0.08],
      ],
      0.2,
      0.34,
      0.04,
      { seg: 10 },
    );
    for (let i = 0; i < 3; i++) {
      m.slab(P.oak, 0.5 + i * 0.12, 0.36, 0.06, 0.03, 0.02, 0.13, [0, 0.1 * i, 0]);
      m.slab(steel(i + 9), 0.5 + i * 0.12, 0.355, 0.14, 0.045, 0.01, 0.09, [0, 0.1 * i, 0]);
    }
    m.slab(P.stoneDark, 0.0, 0.03, 0.4, 0.5, 0.05, 0.18);
    // a grubby glove over the top rail
    m.puff(P.pineGreen, 0.7, 1.4, 0.08, 0.1, 0.1, 0.04, [0, 0, 0.2]);
    if (c.variant % 2) m.puff(P.berry, -0.6, 1.4, 0.08, 0.1, 0.1, 0.04, [0, 0, -0.1]);
  },

  milk_churn(m, c) {
    const zinc = [0xa3acaf, 0x9ea8a8, 0xb0a99a, 0xa3acaf][c.variant % 4]!;
    // the classic tapering churn: foot ring, bulging neck, domed lid with a wooden knob
    m.lathe(
      zinc,
      [
        [0.001, 0.02],
        [0.2, 0.02],
        [0.22, 0.05],
        [0.235, 0.12],
        [0.215, 0.5],
        [0.185, 0.6],
        [0.195, 0.66],
        [0.165, 0.7],
        [0.145, 0.74],
        [0.15, 0.76],
        [0.001, 0.76],
      ],
      0,
      0,
      0,
      { seg: 18, shade: [0.72, 1.12] },
    );
    m.hoop(0x6c7478, 0, 0.12, 0, 0.237, 0.014, undefined, 20, false, 5);
    m.hoop(0x6c7478, 0, 0.32, 0, 0.226, 0.01, undefined, 20, false, 5);
    m.hoop(0x6c7478, 0, 0.56, 0, 0.2, 0.012, undefined, 20, false, 5);
    m.hoop(0x6c7478, 0, 0.7, 0, 0.17, 0.012, undefined, 20, false, 5);
    m.lathe(
      tone(zinc, 0.05, 2),
      [
        [0.16, 0.755],
        [0.17, 0.79],
        [0.12, 0.84],
        [0.06, 0.86],
        [0.04, 0.86],
        [0.001, 0.86],
      ],
      0,
      0,
      0,
      { seg: 16, shade: [0.85, 1.15] },
    );
    m.hoop(0x6c7478, 0, 0.78, 0, 0.17, 0.012, undefined, 20, false, 5);
    m.lathe(
      P.oak,
      [
        [0.001, 0.855],
        [0.04, 0.855],
        [0.035, 0.89],
        [0.045, 0.92],
        [0.02, 0.95],
        [0.001, 0.95],
      ],
      0,
      0,
      0,
      { seg: 10 },
    );
    // riveted loop handles at the shoulders
    for (const s of [-1, 1]) {
      m.tube(
        STEEL,
        [
          [s * 0.19, 0.62, 0.0],
          [s * 0.3, 0.64, 0.0],
          [s * 0.31, 0.5, 0.0],
          [s * 0.21, 0.44, 0.0],
        ],
        0.016,
        { seg: 12, radial: 5 },
      );
      m.studs(0x5d6568, [s * 0.2, 0.6, 0.03], [s * 0.2, 0.46, 0.03], 3, 0.012);
    }
    // painted farm band with a number plate and a splash of milk
    m.hoop(P.berry, 0, 0.42, 0, 0.222, 0.018, undefined, 20, false, 5);
    m.slab(P.cream, 0, 0.42, 0.228, 0.14, 0.1, 0.012, [-0.05, 0, 0]);
    for (let i = 0; i < 3; i++) m.box(P.berryDark, -0.03 + i * 0.03, 0.42, 0.236, 0.016, 0.06, 0.005);
    m.blob(0xe6dfcd, 0.0, 0.008, 0.33, 0.09, 0.005, 0.06, [0, 0.4, 0]);
    m.blob(0xf6f1e4, 0.2, 0.55, 0.05, 0.02, 0.1, 0.012, [0, 0.4, 0.1]);
    // rusty dents and a ladle hung on the lid
    m.blob(0x8f9496, -0.1, 0.35, 0.21, 0.05, 0.06, 0.01);
    m.tube(
      STEEL,
      [
        [0.1, 0.86, 0.1],
        [0.2, 0.86, 0.12],
        [0.25, 0.82, 0.12],
      ],
      0.009,
      { seg: 8, radial: 4 },
    );
    m.lathe(
      STEEL,
      [
        [0.001, 0],
        [0.045, 0.01],
        [0.05, 0.04],
        [0.001, 0.045],
      ],
      0.25,
      0.77,
      0.12,
      { seg: 8 },
    );
    if (c.winter) m.puff(P.snow, 0, 0.9, 0, 0.14, 0.015, 0.14);
  },

  farm_bucket(m, c) {
    const zinc = 0x9aa4a6;
    m.scale.setScalar(0.94);
    // tapered galvanised pail with seam, rolled rim, ribbed band and a bail on wooden grip
    m.lathe(
      zinc,
      [
        [0.001, 0.0],
        [0.17, 0.0],
        [0.185, 0.02],
        [0.24, 0.38],
        [0.255, 0.4],
        [0.25, 0.425],
        [0.235, 0.41],
        [0.23, 0.38],
        [0.17, 0.04],
        [0.001, 0.04],
      ],
      0,
      0,
      0,
      { seg: 18, shade: [0.65, 1.1] },
    );
    m.hoop(0x6f777a, 0, 0.02, 0, 0.18, 0.016, undefined, 18, false, 5);
    m.hoop(0x6f777a, 0, 0.2, 0, 0.21, 0.008, undefined, 18, false, 5);
    m.hoop(0x6f777a, 0, 0.225, 0, 0.215, 0.008, undefined, 18, false, 5);
    m.hoop(0x6f777a, 0, 0.41, 0, 0.245, 0.014, undefined, 18, false, 5);
    m.limb(0x7e8689, [0.205, 0.04, 0.0], [0.245, 0.4, 0.0], 0.01, 0.01, 5);
    // water at the brim; frozen with feathered cracks in winter
    if (c.winter) {
      m.lathe(
        0xd5e6ec,
        [
          [0.001, 0.36],
          [0.225, 0.36],
          [0.226, 0.37],
          [0.001, 0.372],
        ],
        0,
        0,
        0,
        { seg: 16 },
      );
      for (let i = 0; i < 5; i++) m.box(0xf5fafb, 0, 0.375, 0, 0.2, 0.002, 0.008).rotation.y = i * 0.62;
    } else {
      m.lathe(
        0x5f8794,
        [
          [0.001, 0.35],
          [0.225, 0.35],
          [0.226, 0.36],
          [0.001, 0.362],
        ],
        0,
        0,
        0,
        { seg: 16 },
      );
      m.hoop(0x9cc4cc, 0, 0.363, 0, 0.1, 0.004, undefined, 16);
      m.hoop(0x9cc4cc, 0, 0.363, 0, 0.16, 0.003, undefined, 16);
      m.leaf(P.leaf, -0.09, 0.364, 0.06, 0.07, 0.05, [0, 1, 0]);
    }
    const grip = [P.oak, P.oakDark][c.variant % 2]!;
    m.tube(
      0x6f777a,
      [
        [-0.25, 0.4, 0.0],
        [-0.24, 0.55, 0.0],
        [-0.1, 0.72, 0.0],
        [0.1, 0.72, 0.0],
        [0.24, 0.55, 0.0],
        [0.25, 0.4, 0.0],
      ],
      0.0085,
      { seg: 24, radial: 4 },
    );
    m.limb(grip, [-0.075, 0.718, 0], [0.075, 0.718, 0], 0.02, 0.02, 7);
    m.blob(0x6f777a, -0.25, 0.4, 0.0, 0.018);
    m.blob(0x6f777a, 0.25, 0.4, 0.0, 0.018);
    // splashes on the ground and a scooped dent
    m.blob(0x6f939b, 0.3, 0.004, 0.26, 0.06, 0.003, 0.04, [0, 0.4, 0]);
    m.blob(0x7e8689, -0.14, 0.2, 0.19, 0.045, 0.05, 0.012, [0, -0.7, 0]);
    // a hand-written number stencilled on the side
    m.box(P.berryDark, 0.0, 0.24, 0.223, 0.03, 0.09, 0.006).rotation.set(-0.15, 0, 0);
    m.box(P.berryDark, 0.04, 0.27, 0.224, 0.05, 0.02, 0.005).rotation.set(-0.15, 0, 0);
  },

  seed_sacks(m, c) {
    m.scale.setScalar(0.84);
    const tags = [P.berry, P.pineGreen, P.mustard, 0x3d5f78];
    sack(m, -0.2, 0, -0.12, 0.95, BURLAP, 4, tags[c.variant % 4]!, 0.5);
    sack(m, 0.22, 0, -0.14, 0.8, tone(0xa38d62, 0.06, 2), 8, tags[(c.variant + 1) % 4]!, -0.3);
    // third sack lies open, mouth rolled down to show golden seed heaped inside
    m.lathe(
      tone(BURLAP, 0.05, 3),
      [
        [0.001, 0],
        [0.2, 0],
        [0.28, 0.05],
        [0.3, 0.14],
        [0.26, 0.24],
        [0.22, 0.27],
        [0.19, 0.25],
        [0.001, 0.23],
      ],
      0.0,
      0.0,
      0.3,
      { seg: 14, shade: [0.66, 1.08] },
    );
    m.hoop(tone(BURLAP, 0.1, 6), 0.0, 0.26, 0.3, 0.24, 0.032, undefined, 14, false, 5);
    m.blob(0xd5a940, 0.0, 0.26, 0.3, 0.2, 0.06, 0.2);
    grainSpill(m, 0.0, 0.3, 0.3, 0.18, 0xe0b650, 7, 2);
    m.blob(tone(0x8a6a3b, 0.2, 1), 0.0, 0.285, 0.32, 0.12, 0.03, 0.1);
    for (let i = 0; i < 6; i++)
      m.blob(
        tone(i % 2 ? 0xc08a3b : 0xe0b650, 0.2, i),
        -0.1 + hash2(i, 1, 1) * 0.2,
        0.31,
        0.22 + hash2(i, 2, 1) * 0.2,
        0.012,
        0.008,
        0.008,
      );
    // spilled seed on the floor and a wooden scoop with a hand-turned handle
    grainSpill(m, 0.28, 0.0, 0.52, 0.13, 0xd5a940, 9, 4);
    m.slab(P.oakLight, 0.1, 0.33, 0.48, 0.09, 0.04, 0.12, [0.2, 0.3, 0.0]);
    m.limb(P.oakLight, [0.1, 0.34, 0.54], [0.18, 0.4, 0.68], 0.014, 0.011, 6);
    // labels sewn on and a seed packet pinned to the nearest sack
    m.slab(P.cream, 0.28, 0.35, 0.065, 0.1, 0.07, 0.006, [0, 0.2, 0]);
    m.slab(P.cream, 0.4, 0.04, 0.52, 0.09, 0.006, 0.065, [0, 0.7, 0]);
  },

  mill_sack(m, c) {
    m.scale.setScalar(0.94);
    // two grain sacks stacked on a pallet: the lower one bulging, the upper slumped; a sheaf leans behind
    for (let i = 0; i < 3; i++) m.slab(tone(P.oak, 0.12, i), 0, 0.045, -0.2 + i * 0.2, 0.84, 0.05, 0.16);
    for (const x of [-0.32, 0, 0.32]) m.slab(P.oakDark, x, 0.015, 0, 0.08, 0.03, 0.74);
    sack(m, -0.12, 0.07, 0.12, 1.0, tone(0xb8a070, 0.05, 1), 3, P.pineGreen, 0.35);
    sack(m, 0.2, 0.07, -0.08, 0.85, tone(0xbba576, 0.05, 3), 6, [P.berry, P.mustard][c.variant % 2]!, 0.6);
    // wheat sheaf bound with twine, tag tied to the neck
    for (let i = 0; i < 5; i++) {
      const lean = (i - 2) * 0.03;
      wheatEar(m, -0.42 + (i - 2) * 0.014, 0.07, -0.25, 0.7 + (i % 3) * 0.05, lean + 0.04, i);
    }
    m.hoop(P.rope, -0.42, 0.4, -0.25, 0.055, 0.01, undefined, 10);
    m.slab(P.cream, 0.3, 0.52, 0.1, 0.08, 0.06, 0.006, [0.1, 0.4, 0.2]);
    // bale hook hanging on the nearest sack
    m.tube(
      STEEL,
      [
        [0.42, 0.3, 0.15],
        [0.46, 0.28, 0.15],
        [0.47, 0.2, 0.15],
        [0.42, 0.17, 0.15],
      ],
      0.01,
      { seg: 10, radial: 4 },
    );
    m.limb(P.oak, [0.4, 0.31, 0.15], [0.3, 0.33, 0.15], 0.02, 0.02, 6);
    grainSpill(m, 0.0, 0.0, 0.42, 0.12, 0xd5a940, 8, 9);
    for (const x of [-0.2, 0.3]) m.blob(P.flour, x, 0.015, 0.4, 0.05, 0.006, 0.03, [0, x * 4, 0]);
  },

  mill_stones(m, c) {
    // the wooden vat (tun) round the stones, iron hooped, its staves tapering slightly
    const vatR = 0.72;
    m.lathe(
      P.stoneDark,
      [
        [0.001, 0],
        [vatR + 0.05, 0],
        [vatR + 0.05, 0.06],
        [0.001, 0.06],
      ],
      0,
      0,
      0,
      { seg: 20, shade: [0.7, 1] },
    );
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      m.slab(tone(P.oak, 0.12, i), Math.sin(a) * (vatR + 0.005), 0.31, Math.cos(a) * (vatR + 0.005), 0.18, 0.5, 0.04, [
        0,
        a,
        0,
      ]);
    }
    for (const y of [0.1, 0.32, 0.52]) m.hoop(P.iron, 0, y, 0, vatR + 0.035, 0.016, undefined, 28);
    m.hoop(P.oakDark, 0, 0.56, 0, vatR + 0.01, 0.03, undefined, 28, false, 6);
    // bed stone and the runner on top: granite lathe with a furrowed face (harp pattern)
    m.lathe(
      0x7b7a76,
      [
        [0.001, 0.2],
        [0.62, 0.2],
        [0.64, 0.24],
        [0.64, 0.36],
        [0.001, 0.36],
      ],
      0,
      0,
      0,
      { seg: 24, shade: [0.7, 1.0] },
    );
    m.lathe(
      0x9a9a94,
      [
        [0.001, 0.37],
        [0.6, 0.37],
        [0.62, 0.4],
        [0.62, 0.52],
        [0.6, 0.555],
        [0.001, 0.555],
      ],
      0,
      0,
      0,
      { seg: 24, shade: [0.75, 1.08] },
    );
    m.hoop(P.iron, 0, 0.47, 0, 0.625, 0.014, undefined, 28);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (let k = 0; k < 4; k++) {
        const r0 = 0.12 + k * 0.12;
        const sweep = 0.22;
        const x0 = Math.sin(a + sweep * (r0 / 0.56)) * r0;
        const z0 = Math.cos(a + sweep * (r0 / 0.56)) * r0;
        m.box(tone(0x62625e, 0.1, i * 4 + k), x0, 0.553, z0, 0.022, 0.006, 0.13).rotation.y =
          a + sweep * (r0 / 0.56) + 0.3;
      }
      m.slab(tone(0xaaa9a2, 0.1, i), Math.sin(a + 0.2) * 0.5, 0.552, Math.cos(a + 0.2) * 0.5, 0.1, 0.004, 0.16, [
        0,
        a + 0.2,
        0,
      ]);
    }
    // centre eye with the iron rynd and a pile of grain; flour spilling from the spout
    m.hoop(P.iron, 0, 0.56, 0, 0.1, 0.02, undefined, 14);
    m.limb(P.iron, [0, 0.55, 0], [0, 1.55, 0], 0.03, 0.022, 8);
    m.blob(0xd5a940, 0, 0.57, 0, 0.09, 0.03, 0.09);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      m.limb(P.iron, [0, 0.58, 0], [Math.sin(a) * 0.35, 0.58, Math.cos(a) * 0.35], 0.016, 0.014, 5);
    }
    // wooden spout at the front, a hooped sack beneath
    m.slab(P.oak, 0, 0.34, vatR + 0.1, 0.26, 0.14, 0.3, [0.3, 0, 0]);
    m.slab(P.oakDark, 0, 0.33, vatR + 0.24, 0.2, 0.04, 0.12, [0.3, 0, 0]);
    m.blob(P.flour, 0, 0.22, vatR + 0.3, 0.04, 0.12, 0.03);
    m.puff(P.flour, 0, 0.01, vatR + 0.3, 0.3, 0.02, 0.2);
    // hopper on a four-legged frame, with the shoe and damsel that shake the grain down
    const hop = new Craft();
    hop.scale.set(0.78, 1, 0.78);
    hop.position.z = 0.005;
    m.add(hop);
    for (const x of [-0.5, 0.5])
      for (const z of [-0.55, -0.2]) hop.slab(tone(P.oakDark, 0.1, x * 4, z), x, 0.95, z * 1.1 - 0.35, 0.08, 1.9, 0.08);
    for (const y of [0.9, 1.45]) {
      hop.slab(P.oak, 0, y, -0.6, 1.08, 0.06, 0.06);
      hop.slab(P.oak, 0, y, -0.9, 1.08, 0.06, 0.06);
      for (const x of [-0.5, 0.5]) hop.slab(P.oak, x, y, -0.75, 0.06, 0.06, 0.36);
    }
    const hy = 1.6;
    for (const [dx, dz, ry, rx] of [
      [0, 0.27, 0, -0.5],
      [0, -0.27, 0, 0.5],
      [0.27, 0, 0, 0],
      [-0.27, 0, 0, 0],
    ] as [number, number, number, number][]) {
      const s = hop.slab(
        tone(P.pine, 0.1, dx + dz),
        dx * 1.2,
        hy,
        -0.75 + dz * 1.2,
        dx ? 0.03 : 0.74,
        0.62,
        dz ? 0.03 : 0.74,
      );
      s.rotation.set(rx * (dz ? 1 : 0), ry, dx ? (dx > 0 ? 0.5 : -0.5) : 0);
    }
    hop.slab(P.oakDark, 0, 1.95, -0.75, 0.8, 0.05, 0.8);
    hop.slab(P.pine, 0, 2.02, -0.75, 0.74, 0.12, 0.74);
    hop.slab(0x5b4a37, 0, 2.08, -0.75, 0.64, 0.02, 0.64);
    for (let i = 0; i < 12; i++)
      hop.blob(
        tone(0xd5a940, 0.2, i),
        -0.2 + hash2(i, 1, 1) * 0.4,
        2.1,
        -0.95 + hash2(i, 2, 1) * 0.4,
        0.04,
        0.018,
        0.03,
      );
    // shoe trough angled over the eye
    m.tube(
      P.oak,
      [
        [0, 1.45, -0.55],
        [0, 1.2, -0.4],
        [0, 0.95, -0.2],
        [0, 0.7, 0.0],
      ],
      0.05,
      { seg: 14, radial: 5 },
    );
    m.limb(P.iron, [0, 1.18, -0.4], [0.0, 1.55, -0.1], 0.008, 0.008, 4);
    // brass dial of the mill's governor and a lantern hook
    m.hoop(P.brass, 0.62, 1.6, -0.4, 0.05, 0.008, [0, Math.PI / 2, 0], 12);
    // dusting of flour over the vat edge and stray grain
    for (let i = 0; i < 10; i++)
      m.blob(tone(P.flour, 0.05, i), Math.sin(i * 2.2) * 0.62, 0.585, Math.cos(i * 2.2) * 0.62, 0.07, 0.006, 0.04, [
        0,
        i * 2.2,
        0,
      ]);
    grainSpill(m, -0.6, 0.0, 0.7, 0.2, 0xd5a940, 8, c.variant);
  },
};
