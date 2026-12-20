// Block-world animals and creepers, built as solid geometry on the shared rigs.
import { MeshBuilder } from './kit.ts';
import { buildQuad, buildBlob, buildBird, buildSpider, type QuadSpecies } from './beasts.ts';
import type { BipedParts } from './biped.ts';
import { specFor } from './roster.ts';
import { buildLookParts } from './people.ts';

type V = [number, number, number];
function part(name: string, draw: (b: MeshBuilder) => void) {
  const b = new MeshBuilder();
  draw(b);
  return { matte: b.tris ? b.build(`block.${name}`) : null };
}
function box(b: MeshBuilder, p: V, d: V, c: number): void {
  b.box(p, d, 0, c, { mot: 0, ao: 0 });
}
function replace<
  T extends {
    matte?: { dispose(): void } | null;
    metal?: { dispose(): void } | null;
    glow?: { dispose(): void } | null;
  },
>(old: T, next: T): T {
  old.matte?.dispose();
  old.metal?.dispose();
  old.glow?.dispose();
  return next;
}
// Thin geometric tiles, kept on the surface so the pattern follows every angle.
function tiles(b: MeshBuilder, c: V, d: V, colour: number, seed: number, density = 3): void {
  const cell = Math.min(d[0], d[1], d[2]) / 5;
  const choices = [0, 1, 2, 3, 4, 5];
  for (const side of [-1, 1]) {
    for (const i of choices)
      for (const j of choices) {
        const hash = (i * 19 + j * 43 + seed * 17 + side * 11) % 17;
        if ((hash + 17) % 17 >= density) continue;
        const u = (i - 2.5) / 6,
          v = (j - 2.5) / 6;
        box(b, [c[0] + side * (d[0] / 2 + 0.002), c[1] + v * d[1], c[2] + u * d[2]], [0.004, cell, cell], colour);
        box(b, [c[0] + u * d[0], c[1] + v * d[1], c[2] + side * (d[2] / 2 + 0.002)], [cell, cell, 0.004], colour);
        box(b, [c[0] + u * d[0], c[1] + side * (d[1] / 2 + 0.002), c[2] + v * d[2]], [cell, 0.004, cell], colour);
      }
  }
}
export function blockParts(id: string): BipedParts | null {
  const ids = [
    'skeleton',
    'jockey_archer',
    'zombie',
    'enderman',
    'golem',
    'snow_golem',
    'villager_1',
    'villager_2',
    'villager_3',
    'villager_trader',
    'wandering_trader',
    'trader',
  ];
  if (!ids.includes(id)) return null;
  const spec = specFor(id === 'trader' ? 'villager_1' : id === 'villager_trader' ? 'villager_2' : id, 'biped', false);
  if (spec.fam !== 'biped') return null;
  const p = buildLookParts(spec.look),
    D = p.dims,
    H = D.height;
  const villager = id.startsWith('villager') || id === 'wandering_trader' || id === 'trader';
  const trader = id === 'wandering_trader';
  const farmer = id === 'villager_2' || id === 'villager_trader';
  const skull = id === 'skeleton' || id === 'jockey_archer';
  const snow = id === 'snow_golem';
  if (villager || skull) {
    // Folded tunics reach the ankles. Keep the knee low enough that a step
    // still clears the hem and leave a little boot visible below it.
    D.ankle = (villager ? 0.054 : 0.066) * H;
    D.L1 = D.L2 = (villager ? 0.113 : 0.168) * H;
    D.hipY = D.L1 + D.L2 + D.ankle;
    D.waistY = (villager ? 0.115 : 0.071) * H;
    D.neckY = (villager ? 0.302 : 0.25) * H;
    D.shY = D.neckY - 0.041 * H;
    D.arm1 = (villager ? 0.151 : 0.154) * H;
    D.arm2 = (villager ? 0.122 : 0.151) * H;
  }
  if (snow) {
    D.shY -= 0.014 * H;
    D.L1 *= 0.5;
    D.L2 *= 0.5;
    D.hipY = D.L1 + D.L2 + D.ankle;
  }
  if (id === 'zombie') {
    D.L1 = D.L2 = 0.159 * H;
    D.hipY = D.L1 + D.L2 + D.ankle;
    D.neckY = 0.289 * H;
    D.shY = D.neckY - 0.045 * H;
    D.arm1 = D.arm2 = 0.169 * H;
  }
  const skin = skull
    ? 0xc6c4bf
    : id === 'zombie'
      ? 0x638e47
      : id === 'enderman'
        ? 0x211c27
        : id === 'golem'
          ? 0xc1b7ac
          : snow
            ? 0xdd7d13
            : 0xba795f;
  const shirt = skull
    ? 0xc6c4bf
    : id === 'zombie'
      ? 0x109498
      : id === 'enderman'
        ? 0x211c27
        : id === 'golem'
          ? 0xc6bdb0
          : snow
            ? 0xebeff4
            : trader
              ? 0x213d80
              : 0x67463e;
  const trousers = id === 'zombie' ? 0x352d7c : villager ? 0x5a423c : shirt;
  const w =
      H * (id === 'enderman' ? 0.11 : id === 'golem' ? 0.25 : snow ? 0.25 : villager ? 0.286 : skull ? 0.242 : 0.219),
    depth = w * 0.75;
  p.hips = replace(
    p.hips,
    part(`${id}.hips`, (b) => {
      if (!villager) box(b, [0, 0, 0], [w, D.waistY * 2, depth], trousers);
      if (skull) {
        for (const side of [-1, 1])
          box(b, [side * w * 0.243, -D.waistY * 0.29, depth * 0.515], [w * 0.336, D.waistY * 0.617, 0.014], 0x625955);
        box(b, [0, D.waistY * 0.645, depth * 0.516], [w * 0.945, D.waistY * 0.21, 0.013], 0xaaa19d);
      }
      if (snow) {
        const h = D.hipY + D.waistY;
        box(b, [0, (D.waistY - D.hipY) / 2, 0], [w, h, depth], shirt);
        tiles(b, [0, (D.waistY - D.hipY) / 2, 0], [w, h, depth], 0xd4e0ec, 12, 2);
        box(b, [0, -D.hipY * 0.48, depth / 2 + 0.006], [H * 0.035, H * 0.035, 0.01], 0x292323);
        box(b, [0, -D.hipY * 0.05, depth / 2 + 0.005], [w * 0.95, H * 0.013, 0.01], 0xc5d4e1);
      }
      if (villager) {
        const low = -D.L1 * 1.22,
          high = D.waistY * 1.03;
        const h = high - low,
          centre = (low + high) / 2;
        const robe = trader ? 0x263b7c : 0x67453e;
        box(b, [0, centre, 0], [w * 1.012, h, depth], robe);
        tiles(b, [0, centre, 0], [w * 1.012, h, depth], trader ? 0x142c67 : 0x714b40, 13, 4);
        box(b, [0, centre, depth * 0.511], [w * (trader ? 0.32 : 0.056), h, 0.01], trader ? 0xa72a20 : 0x4e312c);
        if (trader) {
          for (const side of [-1, 1]) {
            box(b, [side * w * 0.062, centre, depth * 0.518], [w * 0.032, h, 0.013], 0xf7b737);
            box(b, [side * w * 0.331, low + 0.055 * H, depth * 0.515], [w * 0.34, 0.039 * H, 0.013], 0x982719);
            for (const seam of [0.24, 0.422])
              box(b, [side * w * seam, low + 0.067 * H, depth * 0.523], [w * 0.063, 0.044 * H, 0.013], 0xf1bb3b);
          }
          box(b, [0, low + 0.022 * H, 0], [w * 1.032, 0.022 * H, depth * 1.04], 0xeaa431);
        }
        if (farmer) {
          box(b, [0, centre + 0.018 * H, depth * 0.52], [w * 0.749, h * 0.913, 0.022], 0xe3dcc9);
          box(b, [0, centre + 0.027 * H, depth * 0.55], [w * 0.416, h * 0.369, 0.016], 0xbfb3a1);
        }
      }
    }),
  );
  p.torso = replace(
    p.torso,
    part(`${id}.torso`, (b) => {
      if (!skull) box(b, [0, D.neckY / 2, 0], [w, D.neckY, depth], shirt);
      if (villager) tiles(b, [0, D.neckY / 2, 0], [w, D.neckY, depth], trader ? 0x29478f : 0x704941, 8, 4);
      if (id === 'zombie' || snow || id === 'golem')
        tiles(
          b,
          [0, D.neckY / 2, 0],
          [w, D.neckY, depth],
          id === 'zombie' ? 0x087b80 : snow ? 0xc9d7e7 : 0xaaa095,
          4,
          4,
        );
      if (villager) {
        box(b, [0, D.neckY * 0.28, depth / 2 + 0.004], [w * 0.95, D.neckY * 0.08, 0.008], trader ? 0x9e3723 : 0x4b302d);
        box(b, [0, D.neckY * 0.55, depth / 2 + 0.004], [w * 0.08, D.neckY * 0.8, 0.008], trader ? 0xdf9f22 : 0x533731);
        for (const side of [-1, 1])
          box(b, [side * w * 0.5, D.neckY * 0.52, 0], [0.008, D.neckY * 0.06, depth], trader ? 0xa93624 : 0x573a35);
        if (farmer) {
          box(b, [0, D.neckY * 0.23, depth / 2 + 0.012], [w * 0.7, D.neckY * 0.46, 0.015], 0xe0d8c4);
          box(b, [0, D.neckY * 0.25, depth / 2 + 0.022], [w * 0.43, D.neckY * 0.26, 0.01], 0xb9ad9a);
        }
        if (trader) {
          box(b, [0, D.neckY * 0.12, depth / 2 + 0.01], [w * 0.8, D.neckY * 0.1, 0.01], 0xe4af33);
          for (const side of [-1, 1])
            box(b, [side * w * 0.33, D.neckY * 0.13, depth / 2 + 0.019], [w * 0.08, D.neckY * 0.055, 0.01], 0xb42b26);
        }
      }
      if (id === 'enderman') {
        box(b, [0, D.neckY * 0.03, depth * 0.72], [w * 0.9, w * 0.75, w * 0.75], 0x765035);
        box(b, [0, D.neckY * 0.03 + w * 0.38, depth * 0.72], [w * 0.92, w * 0.16, w * 0.77], 0x4c943b);
        for (const d of [-1, 1])
          box(b, [d * w * 0.3, D.neckY * 0.03, w * 0.75 + depth * 0.72], [w * 0.13, w * 0.12, 0.01], 0x523720);
      }
      if (skull) {
        box(b, [0, D.neckY * 0.5, -depth * 0.29], [w * 0.203, D.neckY, depth * 0.325], 0x97928a);
        box(b, [0, D.neckY * 0.68, depth * 0.384], [w * 0.171, D.neckY * 0.52, depth * 0.215], 0xb3ada5);
        for (let i = 0; i < 3; i++) {
          const y = D.neckY * (0.36 + i * 0.241);
          for (const sign of [-1, 1]) {
            box(b, [0, y, sign * depth * 0.368], [w, 0.031 * H, depth * 0.257], skin);
            box(b, [sign * w * 0.404, y, 0], [w * 0.183, 0.031 * H, depth * 0.695], 0xb1aba4);
          }
        }
      }
      if (snow)
        for (const y of [0.48]) box(b, [0, D.neckY * y, depth / 2 + 0.004], [H * 0.035, H * 0.035, 0.01], 0x292323);
      if (trader)
        for (const s of [-1, 1])
          box(b, [s * w * 0.32, D.neckY / 2, depth / 2 + 0.005], [H * 0.018, D.neckY, 0.01], 0xe2a92c);
      if (id === 'golem')
        for (let i = 0; i < 5; i++)
          box(
            b,
            [w * (-0.36 + i * 0.16), D.neckY * (0.13 + i * 0.16), depth / 2 + 0.005],
            [H * 0.025, H * 0.07, 0.01],
            0x6f913f,
          );
    }),
  );
  const headW = H * (id === 'enderman' ? 0.16 : villager ? 0.278 : skull ? 0.286 : 0.259),
    headH = H * (villager ? 0.326 : skull ? 0.281 : 0.245),
    headD = headW * 0.86;
  p.head = replace(
    p.head,
    part(`${id}.head`, (b) => {
      box(b, [0, headH / 2, 0], [headW, headH, headD], skin);
      if (id === 'zombie' || snow || skull || id === 'golem')
        tiles(
          b,
          [0, headH / 2, 0],
          [headW, headH, headD],
          id === 'zombie' ? 0x507a3a : snow ? 0xb95e0d : skull ? 0xada9a5 : 0xa99a90,
          9,
          3,
        );
      if (villager) {
        box(b, [0, headH * 0.641, headD / 2 + 0.006], [headW * 0.808, headH * 0.106, 0.01], 0x48302a);
        tiles(b, [0, headH / 2, 0], [headW, headH, headD], 0xae6c58, 8, 3);
        for (const d of [-1, 1])
          box(b, [d * headW * 0.498, headH * 0.38, 0], [0.01, headH * 0.12, headD * 0.14], 0x9e614f);
      }
      if (snow) {
        for (const d of [-1, 1])
          box(b, [d * headW * 0.3, headH * 0.26, headD / 2 + 0.007], [headW * 0.12, headH * 0.09, 0.01], 0x241913);
        box(b, [0, headH * 0.18, headD / 2 + 0.007], [headW * 0.5, headH * 0.09, 0.01], 0x241913);
      }
      if (villager || id === 'golem')
        box(
          b,
          [0, headH * 0.291, headD * 0.63],
          [headW * 0.222, headH * 0.433, headD * 0.28],
          villager ? 0xa25e4c : 0x9d8b81,
        );
      if (skull) {
        box(b, [0, headH * 0.28, headD / 2 + 0.006], [headW * 0.14, headH * 0.12, 0.01], 0x4b4545);
        for (const d of [-1, 0, 1])
          box(b, [d * headW * 0.11, headH * 0.12, headD / 2 + 0.006], [headW * 0.05, headH * 0.11, 0.01], 0x514b4a);
      }
      if (snow) box(b, [0, headH * 1.04, 0], [headW * 0.15, headH * 0.16, headW * 0.15], 0x684121);
      if (farmer) {
        box(b, [0, headH * 1.02, 0], [headW * 1.45, headH * 0.1, headD * 1.3], 0xd9b25f);
        box(b, [0, headH * 1.13, 0], [headW * 0.9, headH * 0.18, headD * 0.9], 0xc89a49);
      }
      if (trader) {
        for (const s of [-1, 1])
          box(b, [s * headW * 0.46, headH * 0.5, 0], [headW * 0.13, headH, headD * 1.1], 0x233b7c);
        box(b, [0, headH * 0.96, 0], [headW, headH * 0.16, headD * 1.1], 0x233b7c);
        box(b, [0, headH * 0.499, -headD * 0.52], [headW, headH, headD * 0.145], 0x213580);
        box(b, [0, headH * 0.806, headD * 0.54], [headW * 0.844, headH * 0.164, headD * 0.089], 0x852b28);
        box(b, [0, headH * 0.872, headD * 0.579], [headW * 0.948, headH * 0.077, headD * 0.061], 0xf5b52d);
        for (const d of [-1, 1])
          box(
            b,
            [headW * d * 0.447, headH * 0.439, headD * 0.578],
            [headW * 0.057, headH * 0.859, headD * 0.068],
            0xefa932,
          );
      }
    }),
  );
  p.eyeAt = [0, 0, 0];
  p.mouthAt = [0, 0, 0];
  p.browAt = [0, 0, 0];
  p.eyes?.matte?.dispose();
  p.eyes?.glow?.dispose();
  p.eyes = part(`${id}.eyes`, (b) => {
    for (const side of [-1, 1]) {
      if (villager) {
        box(b, [side * headW * 0.242, headH * 0.522, headD * 0.519], [headW * 0.262, headH * 0.12, 0.012], 0xfff8ef);
        box(b, [side * headW * 0.182, headH * 0.522, headD * 0.537], [headW * 0.121, headH * 0.129, 0.012], 0x207331);
        box(b, [side * headW * 0.171, headH * 0.549, headD * 0.548], [headW * 0.089, headH * 0.065, 0.01], 0x183514);
      } else {
        box(
          b,
          [side * headW * 0.238, headH * 0.531, headD / 2 + 0.008],
          [headW * (skull ? 0.249 : 0.2), headH * (skull ? 0.203 : 0.16), 0.012],
          id === 'enderman' ? 0xc47cee : id === 'golem' ? 0x8f211a : 0x211c1c,
        );
      }
    }
  });
  if (p.lids)
    p.lids = replace(
      p.lids,
      part(`${id}.lids`, (b) => {
        for (const s of [-1, 1])
          box(b, [s * headW * 0.25, headH * 0.57, headD / 2 + 0.006], [headW * 0.2, headH * 0.05, 0.01], skin);
      }),
    );
  if (p.mouth)
    p.mouth = replace(
      p.mouth,
      part(`${id}.mouth`, (b) => {
        if (!villager) box(b, [0, headH * 0.23, headD / 2 + 0.006], [headW * 0.35, headH * 0.08, 0.01], 0x282023);
      }),
    );
  if (p.brows) {
    p.brows.matte?.dispose();
    p.brows = null;
  }
  const armW =
      H *
      (id === 'enderman' ? 0.035 : id === 'golem' ? 0.105 : snow ? 0.025 : villager ? 0.097 : skull ? 0.062 : 0.075),
    legW =
      H *
      (id === 'enderman' ? 0.035 : snow ? 0.125 : id === 'golem' ? 0.105 : villager ? 0.115 : skull ? 0.071 : 0.089);
  D.shX = (w + armW) / 2;
  D.legX = villager ? legW * 0.527 : snow ? legW / 2 : Math.min(D.legX, w / 2 - legW / 2);
  const limb = (name: string, length: number, width: number, colour: number) =>
    part(`${id}.${name}`, (b) => box(b, [0, -length / 2, 0], [width, length + 0.005, width], colour));
  for (const key of ['uArmL', 'uArmR', 'fArmL', 'fArmR', 'thighL', 'thighR', 'shinL', 'shinR'] as const) {
    p[key].matte?.dispose();
    p[key].metal?.dispose();
    p[key].glow?.dispose();
  }
  p.uArmL = p.uArmR = limb('upperarm', D.arm1, armW, snow ? 0x79502c : id === 'zombie' ? skin : shirt);
  p.fArmL = p.fArmR = limb('forearm', D.arm2, armW, id === 'zombie' ? skin : snow ? 0x79502c : shirt);
  if (snow) {
    p.fArmL.matte?.dispose();
    p.fArmL = p.fArmR = part('snow.branch', (b) => {
      box(b, [0, -D.arm2 * 0.5, 0], [armW, D.arm2, armW], 0x79502c);
      for (const d of [-1, 1])
        b.box([d * armW * 0.7, -D.arm2 * 0.85, 0], [armW * 0.55, D.arm2 * 0.3, armW * 0.55], 0, 0x79502c, {
          rot: [0, 0, d * 0.6],
          mot: 0,
          ao: 0,
        });
    });
  }
  if (id === 'golem') {
    p.fArmL = part('golem.flowerarm', (b) => {
      box(b, [0, -D.arm2 / 2, 0], [armW, D.arm2 + 0.005, armW], shirt);
      for (let i = 0; i < 4; i++)
        box(
          b,
          [(i - 1.5) * armW * 0.16, -D.arm2 * (0.25 + i * 0.13), armW / 2 + 0.006],
          [armW * 0.17, D.arm2 * 0.17, 0.012],
          0x71934b,
        );
      box(b, [0, -D.arm2 * 0.78, armW * 0.74], [armW * 0.09, D.arm2 * 0.38, 0.025], 0x54823c);
      box(b, [0, -D.arm2 * 0.55, armW * 0.75], [armW * 0.31, armW * 0.28, 0.035], 0xca3231);
      box(b, [0, -D.arm2 * 0.55, armW * 0.78], [armW * 0.1, armW * 0.1, 0.01], 0xe5a932);
    });
  }
  if (villager && !trader) {
    p.uArmL.matte?.dispose();
    p.fArmL.matte?.dispose();
    p.uArmL = p.uArmR = part(`${id}.sleeve`, (b) => {
      box(b, [0, -D.arm1 * 0.39, 0], [armW, D.arm1 * 1.248, armW], 0x5a3a33);
      box(b, [0, -D.arm1 * 0.83, 0], [armW * 1.025, D.arm1 * 0.161, armW * 1.016], 0x51312b);
    });
    p.fArmL = p.fArmR = limb('forearm', D.arm2, armW, 0x593730);
  }
  if (trader) {
    p.uArmL.matte?.dispose();
    p.fArmL.matte?.dispose();
    const folded = (side: number) =>
      part(`${id}.folded`, (b) => {
        box(b, [0, -D.arm1 * 0.22, depth * 0.25], [armW, D.arm1 * 0.48, armW], shirt);
        box(b, [-side * w * 0.33, -D.arm1 * 0.52, depth * 0.65], [w * 0.761, armW * 1.18, armW], shirt);
        box(b, [-side * w * 0.48, -D.arm1 * 0.46, depth * 0.66], [armW * 0.75, armW * 0.75, armW * 0.9], skin);
      });
    p.uArmL = folded(1);
    p.uArmR = folded(-1);
    p.fArmL = p.fArmR = part(`${id}.empty`, () => {});
  }

  p.thighL = p.thighR = limb('thigh', D.L1, legW, trousers);
  p.shinL = p.shinR = limb('shin', D.L2, legW, trousers);
  if (id === 'zombie' || id === 'golem') {
    p.thighL.matte?.dispose();
    p.shinL.matte?.dispose();
    const markedLeg = (name: string, length: number) =>
      part(`${id}.${name}`, (b) => {
        box(b, [0, -length / 2, 0], [legW, length, legW], trousers);
        tiles(b, [0, -length / 2, 0], [legW, length, legW], id === 'zombie' ? 0x282168 : 0x77964e, 6, 2);
      });
    p.thighL = p.thighR = markedLeg('thigh', D.L1);
    p.shinL = p.shinR = markedLeg('shin', D.L2);
  }
  if (snow) {
    p.thighL.matte?.dispose();
    p.shinL.matte?.dispose();
    p.thighL = p.thighR = part('snow.hiddenleg', () => {});
    p.shinL = p.shinR = part('snow.hiddenshin', () => {});
  }
  for (const foot of [p.footL, p.footR]) {
    foot?.matte?.dispose();
    foot?.metal?.dispose();
  }
  p.footL = p.footR = part(`${id}.foot`, (b) =>
    box(b, [0, -D.ankle / 2, legW * 0.1], [legW, D.ankle, legW * 1.2], villager ? 0x716463 : trousers),
  );
  if (snow) {
    p.footL?.matte?.dispose();
    p.footL = p.footR = null;
  }
  for (const ch of p.chains)
    for (const seg of ch.segs) {
      seg.part.matte?.dispose();
      seg.part.metal?.dispose();
      seg.part.glow?.dispose();
    }
  p.chains = [];
  p.headScale = 1;
  p.armOut = snow ? 0.32 : villager && !trader ? 0.079 : 0;
  p.hunch = 0;
  p.armFwd = id === 'zombie' ? 1.39 : 0;
  return p;
}
export function blockQuad(id: string): ReturnType<typeof buildQuad> | null {
  if (!['cat', 'wolf', 'pig', 'sheep', 'llama', 'cow'].includes(id)) return null;
  const spec = specFor(id, 'quad', false);
  if (spec.fam !== 'quad') return null;
  const L = spec.look,
    p = buildQuad(L),
    sp = id as QuadSpecies;
  const oldLeg = p.u + p.l,
    legScale = sp === 'llama' ? 0.82 : 0.72;
  p.u *= legScale;
  p.l *= legScale;
  p.bodyY -= oldLeg * (1 - legScale);
  const { r, len } = L,
    u = p.u,
    l = p.l;
  const coat =
    sp === 'cat'
      ? 0xe47b21
      : sp === 'wolf'
        ? 0x77767a
        : sp === 'pig'
          ? 0xef83a0
          : sp === 'sheep'
            ? 0xe8e5e7
            : sp === 'cow'
              ? 0xf1e6db
              : 0xe5d2ae;
  const dark =
    sp === 'cat'
      ? 0xa94710
      : sp === 'wolf'
        ? 0x4b494d
        : sp === 'pig'
          ? 0xca5779
          : sp === 'sheep'
            ? 0xc8c4cb
            : sp === 'cow'
              ? 0x703926
              : 0xc5ae89;
  const hr = r * (sp === 'cow' ? 0.78 : sp === 'llama' ? 0.55 : sp === 'cat' ? 0.8 : 0.7);
  p.body = replace(
    p.body,
    part(`${id}.body`, (b) => {
      box(b, [0, 0, 0], [r * 1.8, r * 1.55, len * 0.95], coat);
      tiles(b, [0, 0, 0], [r * 1.8, r * 1.55, len * 0.95], dark, 3, sp === 'sheep' ? 3 : 2);
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++) {
          const z = len * (-0.33 + i * 0.16),
            y = r * ((i % 3) * 0.35 - 0.3);
          box(b, [s * (r * 0.9 + 0.002), y, z], [0.008, r * 0.25, len * 0.13], dark);
        }
      if (sp === 'cat')
        for (const side of [-1, 1])
          for (const z of [-0.28, 0, 0.28]) {
            box(b, [side * r * 0.907, r * 0.42, z * len], [0.009, r * 0.37, len * 0.08], dark);
            box(b, [side * r * 0.907, r * 0.17, (z + 0.04) * len], [0.009, r * 0.16, len * 0.12], dark);
          }
      if (sp === 'cow')
        for (const side of [-1, 1])
          for (const [z, y] of [
            [-0.24, 0.17],
            [0.17, -0.12],
            [0.29, 0.26],
          ]) {
            box(b, [side * r * 0.907, y * r, z * len], [0.009, r * 0.43, len * 0.23], dark);
            box(b, [side * r * 0.909, (y - 0.13) * r, (z + 0.1) * len], [0.01, r * 0.22, len * 0.18], dark);
          }
      if (sp === 'llama')
        for (const s of [-1, 1]) {
          box(b, [s * r * 0.91, 0.03, 0], [0.012, r * 0.82, len * 0.54], 0x21599b);
          box(b, [s * r * 0.93, 0.03, 0], [0.014, r * 0.57, len * 0.37], 0xe8e5d4);
          box(b, [s * r * 0.95, 0.03, 0], [0.016, r * 0.37, len * 0.23], 0x214d8e);
          for (const y of [-0.09, 0.09])
            for (const z of [-0.07, 0.07])
              box(b, [s * r * 0.97, y * r, z * len], [0.01, r * 0.075, len * 0.045], 0xf2e9d3);
          for (const z of [-0.19, -0.09, 0.01, 0.11, 0.21])
            box(b, [s * r * 0.94, -r * 0.44, z * len], [0.014, r * 0.12, len * 0.04], 0x245895);
        }
    }),
  );
  p.neck = replace(
    p.neck,
    part(`${id}.neck`, (b) => {
      const nH = Math.max(0.08, p.neckVec[1] + 0.1),
        nD = Math.max(0.08, p.neckVec[2] + 0.1);
      box(b, [0, p.neckVec[1] / 2, p.neckVec[2] / 2], [r * 0.85, nH, nD], coat);
      if (sp === 'wolf')
        box(b, [0, p.neckVec[1] * 0.45, p.neckVec[2] * 0.45], [r * 0.91, nH * 0.28, nD * 1.04], 0xc5262e);
    }),
  );
  p.head = replace(
    p.head,
    part(`${id}.head`, (b) => {
      box(b, [0, 0, 0.03], [hr * 2, hr * 1.8, hr * 1.7], coat);
      if (sp === 'sheep') box(b, [0, -hr * 0.183, hr * 0.84 + 0.029], [hr * 1.69, hr * 1.12, 0.011], 0xd8ab91);
      if (sp === 'cow')
        for (const d of [-1, 1]) box(b, [d * hr * 0.905, hr * 0.819, 0.027], [hr * 0.337, hr * 0.47, hr * 0.64], dark);
      if (sp === 'cat' || sp === 'wolf')
        for (const d of [-1, 1]) {
          box(b, [d * hr * 0.5, hr * 0.62, 0.03 + hr * 0.86], [hr * 0.23, hr * 0.33, 0.01], dark);
          box(b, [d * hr * 0.78, hr * 0.43, 0.03 + hr * 0.86], [hr * 0.2, hr * 0.18, 0.01], dark);
        }
      if (sp === 'sheep') box(b, [0, hr * 0.58, 0.03 + hr * 0.86], [hr * 1.85, hr * 0.5, 0.012], 0xf5f3f3);
      if (sp === 'cow')
        for (const d of [-1, 1]) box(b, [d * hr * 0.7, hr * 1.02, 0], [hr * 0.17, hr * 0.45, hr * 0.18], 0xe6d4ae);
      if (sp === 'cow')
        for (const d of [-1, 1])
          box(b, [d * hr * 0.87, hr * 0.38, 0.03 + hr * 0.86], [hr * 0.25, hr * 0.5, 0.012], dark);
      const muzzle =
        sp === 'pig'
          ? 0xe99bae
          : sp === 'cow'
            ? 0xe9aaa0
            : sp === 'sheep'
              ? 0xe9b59b
              : sp === 'cat'
                ? 0xf7dfcb
                : sp === 'wolf'
                  ? 0xd5d3d1
                  : 0xd4b28f;
      box(b, [0, -hr * 0.35, hr * 1.02], [hr * 1.15, hr * 0.65, hr * 0.55], muzzle);
      if (sp === 'pig' || sp === 'cow' || sp === 'llama')
        for (const s of [-1, 1])
          box(
            b,
            [s * hr * 0.24, -hr * 0.32, hr * 1.31],
            [hr * 0.16, hr * 0.15, 0.008],
            sp === 'pig' ? 0x9b4962 : 0x342326,
          );
      if (sp === 'wolf') box(b, [0, -hr * 0.76, 0.03 + hr * 0.86], [hr * 1.75, hr * 0.2, 0.012], 0xc5262e);
      if (sp === 'cat') box(b, [0, -hr * 0.25, hr * 1.32], [hr * 0.24, hr * 0.14, 0.015], 0xd66d76);
      if (sp === 'sheep') box(b, [0, -hr * 0.31, hr * 1.32], [hr * 0.28, hr * 0.15, 0.012], 0xc77570);
      if (sp === 'wolf') box(b, [0, -hr * 0.2, hr * 1.32], [hr * 0.35, hr * 0.22, 0.015], 0x201c1d);
    }),
  );
  p.eyes = replace(
    p.eyes,
    part(`${id}.eyes`, (b) => {
      for (const s of [-1, 1]) {
        box(b, [s * hr * 0.53, hr * 0.2, hr * 0.85 + 0.034], [hr * 0.38, hr * 0.36, 0.012], 0xf5f1e8);
        box(
          b,
          [s * hr * 0.53, hr * 0.2, hr * 0.85 + 0.043],
          [hr * 0.18, hr * 0.25, 0.014],
          sp === 'cat' ? 0x3c9a39 : 0x211819,
        );
      }
    }),
  );
  p.lids = replace(
    p.lids,
    part(`${id}.lids`, (b) => {
      for (const s of [-1, 1])
        box(b, [s * hr * 0.53, hr * 0.2, hr * 0.85 + 0.043], [hr * 0.38, hr * 0.12, 0.014], dark);
    }),
  );
  p.earAt = [hr * 0.7, hr * 0.8, -0.01];
  for (const side of ['earL', 'earR'] as const)
    p[side] = replace(
      p[side],
      part(`${id}.${side}`, (b) => {
        box(b, [0, hr * 0.25, 0], [hr * 0.38, hr * 0.65, hr * 0.3], coat);
        box(b, [0, hr * 0.25, hr * 0.16], [hr * 0.18, hr * 0.38, 0.01], sp === 'pig' || sp === 'cat' ? 0xd97580 : dark);
      }),
    );
  const leg = (upper: boolean) =>
    part(`${id}.leg`, (b) => {
      const h = upper ? u : l,
        w = r * (sp === 'llama' ? 0.33 : 0.4);
      box(
        b,
        [0, -h / 2, 0],
        [w, h + 0.01, w],
        upper ? coat : sp === 'pig' ? coat : sp === 'cat' || sp === 'wolf' ? 0xdad5cf : 0x785748,
      );
      if (!upper)
        box(
          b,
          [0, -h + 0.025, 0.005],
          [w * 1.03, 0.05, w * 1.03],
          sp === 'pig' ? dark : sp === 'cat' || sp === 'wolf' ? 0xf1e9dc : 0x4d3832,
        );
    });
  // Shared geometry is referenced by both sides and by the front/back legs.
  for (const key of ['upF', 'loF', 'upB', 'loB', 'upFR', 'loFR', 'upBR', 'loBR'] as const) p[key].matte?.dispose();
  const upper = leg(true),
    lower = leg(false);
  p.upF = p.upFR = p.upB = p.upBR = upper;
  p.loF = p.loFR = p.loB = p.loBR = lower;
  p.tail.forEach((x) => x.matte?.dispose());
  p.tailAt = [0, 0.433 * r, -len * 0.448];
  p.tail = [
    part(`${id}.tail`, (b) => {
      if (sp === 'cat' || sp === 'wolf') {
        box(b, [0, r * 0.042, -r * 0.252], [r * 0.31, r * 0.321, r * 0.714], coat);
        box(b, [0, r * 0.42, -r * 0.48], [r * 0.3, r * 0.88, r * 0.3], coat);
        box(b, [0, r * 0.84, -r * 0.48], [r * 0.31, r * 0.17, r * 0.31], sp === 'cat' ? 0xf6e5cd : 0xe1e1df);
        if (sp === 'cat') box(b, [0, r * 0.62, -r * 0.48], [r * 0.32, r * 0.16, r * 0.32], dark);
      } else if (sp === 'pig') {
        box(b, [0, -r * 0.12, 0], [r * 0.15, r * 0.25, r * 0.15], coat);
        box(b, [r * 0.12, -r * 0.23, 0], [r * 0.25, r * 0.12, r * 0.15], coat);
        box(b, [r * 0.22, -r * 0.12, 0], [r * 0.12, r * 0.22, r * 0.15], coat);
        box(b, [r * 0.15, -r * 0.04, 0], [r * 0.14, r * 0.12, r * 0.15], dark);
      } else box(b, [0, -r * 0.48, 0], [r * 0.3, r * 0.95, r * 0.3], coat);
    }),
  ];
  return p;
}
export function blockBlob(id: string): ReturnType<typeof buildBlob> | null {
  if (!['creeper', 'mini_creeper', 'creeper_king'].includes(id)) return null;
  const spec = specFor(id, 'blob', false);
  if (spec.fam !== 'blob') return null;
  const p = buildBlob(spec.look),
    H = spec.look.H,
    king = id === 'creeper_king';
  p.body = replace(
    p.body,
    part(`${id}.body`, (b) => {
      box(b, [0, H * 0.39, 0], [H * 0.26, H * 0.57, H * 0.25], 0x52a52e);
      box(b, [0, H * 0.79, 0], [H * 0.39, H * 0.3, H * 0.34], 0x5caf30);
      tiles(b, [0, H * 0.79, 0], [H * 0.39, H * 0.3, H * 0.34], 0x3c8c25, 7, 4);
      tiles(b, [0, H * 0.39, 0], [H * 0.26, H * 0.57, H * 0.25], 0x70bc36, 3, 3);
      for (const s of [-1, 1])
        for (let i = 0; i < 8; i++) {
          const y = H * (0.16 + i * 0.08),
            z = H * (((i % 3) - 1) * 0.067);
          box(b, [s * H * 0.131, y, z], [H * 0.004, H * 0.055, H * 0.06], i % 2 ? 0x378324 : 0x78c43d);
          box(b, [z, y, H * 0.126], [H * 0.06, H * 0.05, H * 0.004], i % 2 ? 0x398527 : 0x79c842);
        }
      if (king) {
        // Stepped velvet cape, ermine trim, clasp and the King's worried brows.
        const px = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) =>
          box(b, [x * H, y * H, z * H], [w * H, h * H, d * H], c);
        const cream = 0xfff4df;
        for (let i = 0; i < 7; i++) {
          const y = 0.56 - i * 0.073,
            z = -0.148 - i * 0.027,
            width = 0.373 + i * 0.018;
          px(0, y, z, width, 0.085, 0.042, 0xa8192c);
          for (const s of [-1, 1]) px(s * width * 0.5, y, z, 0.033, 0.091, 0.048, cream);
        }
        px(0, 0.089, -0.311, 0.523, 0.035, 0.051, cream);
        px(0, 0.613, 0, 0.375, 0.061, 0.296, 0x9b1923);
        px(0, 0.588, 0, 0.376, 0.029, 0.307, cream);
        px(0, 0.602, 0.168, 0.116, 0.102, 0.043, 0xebae1f);
        px(0, 0.602, 0.195, 0.054, 0.049, 0.016, 0xb52720);
        for (const s of [-1, 1]) {
          px(s * 0.066, 0.891, 0.177, 0.054, 0.026, 0.019, 0x1a3113);
          px(s * 0.103, 0.879, 0.177, 0.052, 0.025, 0.019, 0x1a3113);
        }
      }
    }),
  );
  p.eyes = replace(
    p.eyes,
    part(`${id}.face`, (b) => {
      for (const s of [-1, 1]) box(b, [s * H * 0.09, H * 0.82, H * 0.174], [H * 0.07, H * 0.065, 0.01], 0x10240b);
      box(b, [0, H * 0.745, H * 0.175], [H * 0.07, H * 0.075, 0.01], 0x10240b);
      for (const s of [-1, 1]) box(b, [s * H * 0.052, H * 0.71, H * 0.175], [H * 0.045, H * 0.06, 0.01], 0x10240b);
    }),
  );
  p.lids = replace(
    p.lids,
    part(`${id}.lids`, (b) => {
      for (const s of [-1, 1]) box(b, [s * H * 0.09, H * 0.82, H * 0.175], [H * 0.07, H * 0.025, 0.01], 0x10240b);
    }),
  );
  p.feet = replace(
    p.feet,
    part(`${id}.feet`, (b) => box(b, [0, -H * 0.055, 0], [H * 0.12, H * 0.11, H * 0.13], 0x39872a)),
  );
  p.footAt = [
    [-H * 0.09, H * 0.11, H * 0.08],
    [H * 0.09, H * 0.11, H * 0.08],
    [-H * 0.09, H * 0.11, -H * 0.08],
    [H * 0.09, H * 0.11, -H * 0.08],
  ];
  p.top = replace(
    p.top,
    part(`${id}.top`, (b) => {
      if (king) {
        box(b, [0, H * 0.1, 0], [H * 0.289, H * 0.071, H * 0.268], 0xe6ac19);
        for (const s of [-1, 1]) box(b, [s * H * 0.113, H * 0.151, 0], [H * 0.06, H * 0.068, H * 0.267], 0xf5be32);
        box(b, [0, H * 0.161, 0], [H * 0.056, H * 0.098, H * 0.27], 0xffcf30);
        for (const x of [-0.096, 0.096]) box(b, [x * H, H * 0.108, H * 0.14], [H * 0.043, H * 0.039, 0.011], 0xd63626);
      }
    }),
  );
  p.topAt = [0, H * 0.866, 0];
  p.squashY = 0.1;
  return p;
}
export function blockBird(id: string): ReturnType<typeof buildBird> | null {
  if (id !== 'chicken') return null;
  const spec = specFor(id, 'bird', false);
  if (spec.fam !== 'bird') return null;
  const p = buildBird(spec.look),
    s = spec.look.size;
  p.body = replace(
    p.body,
    part('chicken.body', (b) => box(b, [0, 0, 0], [0.34 * s, 0.36 * s, 0.4 * s], 0xe6e4e8)),
  );
  p.neck = replace(
    p.neck,
    part('chicken.neck', (b) => box(b, [0, p.headAt[1] / 2, 0], [0.2 * s, p.headAt[1] + 0.03, 0.2 * s], 0xe6e4e8)),
  );
  p.head = replace(
    p.head,
    part('chicken.head', (b) => {
      box(b, [0, 0, 0], [0.28 * s, 0.28 * s, 0.27 * s], 0xf0edf0);
      box(b, [0, -0.045 * s, 0.18 * s], [0.17 * s, 0.07 * s, 0.12 * s], 0xe9a514);
      box(b, [0, 0.17 * s, 0], [0.09 * s, 0.09 * s, 0.12 * s], 0xc92b28);
      box(b, [0, -0.13 * s, 0.14 * s], [0.07 * s, 0.12 * s, 0.06 * s], 0xc92b28);
    }),
  );
  p.eyes = replace(
    p.eyes,
    part('chicken.eyes', (b) => {
      for (const d of [-1, 1]) box(b, [d * 0.08 * s, 0.035 * s, 0.138 * s], [0.05 * s, 0.06 * s, 0.01], 0x211d21);
    }),
  );
  p.lids = replace(
    p.lids,
    part('chicken.lids', (b) => {
      for (const d of [-1, 1]) box(b, [d * 0.08 * s, 0.035 * s, 0.139 * s], [0.05 * s, 0.015 * s, 0.01], 0x211d21);
    }),
  );
  p.beakLow = replace(
    p.beakLow,
    part('chicken.beak', (b) => box(b, [0, -0.08 * s, 0.18 * s], [0.14 * s, 0.04 * s, 0.11 * s], 0xe9a514)),
  );
  for (const k of ['wingL', 'wingR'] as const)
    p[k] = replace(
      p[k],
      part('chicken.wing', (b) => box(b, [0, -0.08 * s, 0], [0.09 * s, 0.25 * s, 0.25 * s], 0xd3d1d7)),
    );
  p.tail = replace(
    p.tail,
    part('chicken.tail', (b) => box(b, [0, 0.03 * s, -0.04 * s], [0.22 * s, 0.16 * s, 0.12 * s], 0xd5d3d7)),
  );
  p.legL.matte?.dispose();
  p.legR.matte?.dispose();
  p.legL = p.legR = part('chicken.leg', (b) => {
    box(b, [0, -p.legLen / 2, 0], [0.045 * s, p.legLen, 0.045 * s], 0xe2a110);
    box(b, [0, -p.legLen, 0.035 * s], [0.1 * s, 0.035 * s, 0.13 * s], 0xe2a110);
  });
  return p;
}
export function blockSpider(id: string): ReturnType<typeof buildSpider> | null {
  if (id !== 'spider' && id !== 'spider_jockey') return null;
  const rider = id === 'spider_jockey';
  const spec = specFor('spider', 'spider', false);
  if (spec.fam !== 'spider') return null;
  const p = buildSpider(spec.look),
    s = p.H / 0.7;
  p.thorax = replace(
    p.thorax,
    part('spider.thorax', (b) => {
      box(b, [0, 0, 0.04 * s], [0.42 * s, 0.29 * s, 0.46 * s], 0x403136);
      for (const x of [-0.13, -0.045, 0.045, 0.13])
        box(b, [x * s, 0.04 * s, 0.276 * s], [0.055 * s, 0.055 * s, 0.01], 0xde2728);
      for (const x of [-0.08, 0.08]) box(b, [x * s, -0.045 * s, 0.277 * s], [0.055 * s, 0.055 * s, 0.01], 0xe43a35);
    }),
  );
  p.abdomen = replace(
    p.abdomen,
    part('spider.abdomen', (b) => {
      box(b, [0, 0, 0], [0.46 * s, 0.34 * s, 0.56 * s], 0x392d31);
      if (rider) {
        const bone = 0xc7c4c0,
          black = 0x302b2b;
        box(b, [0, 0.43 * s, 0], [0.18 * s, 0.37 * s, 0.13 * s], bone);
        box(b, [0, 0.72 * s, 0], [0.24 * s, 0.24 * s, 0.2 * s], bone);
        for (const d of [-1, 1]) {
          box(b, [d * 0.055 * s, 0.74 * s, 0.104 * s], [0.045 * s, 0.045 * s, 0.01], black);
          box(b, [d * 0.14 * s, 0.43 * s, 0.02 * s], [0.08 * s, 0.31 * s, 0.08 * s], bone);
          box(b, [d * 0.14 * s, 0.19 * s, 0.07 * s], [0.08 * s, 0.12 * s, 0.23 * s], bone);
        }
        for (let i = 0; i < 3; i++) box(b, [0, (0.36 + i * 0.07) * s, 0.071 * s], [0.13 * s, 0.024 * s, 0.01], black);
        box(b, [0.183 * s, 0.428 * s, 0.058 * s], [0.145 * s, 0.063 * s, 0.152 * s], bone);
        box(b, [0.211 * s, 0.432 * s, 0.117 * s], [0.075 * s, 0.069 * s, 0.071 * s], bone);
        box(b, [0.124 * s, 0.436 * s, 0.1 * s], [0.012 * s, 0.436 * s, 0.012 * s], 0xb49876);
        box(b, [0, 0.687 * s, 0.105 * s], [0.031 * s, 0.026 * s, 0.012 * s], black);
        box(b, [0, 0.654 * s, 0.105 * s], [0.112 * s, 0.017 * s, 0.012 * s], black);
        box(b, [0.22 * s, 0.44 * s, 0.1 * s], [0.04 * s, 0.43 * s, 0.04 * s], 0x75451f);
        box(b, [0.18 * s, 0.65 * s, 0.1 * s], [0.11 * s, 0.04 * s, 0.04 * s], 0x75451f);
        box(b, [0.18 * s, 0.23 * s, 0.1 * s], [0.11 * s, 0.04 * s, 0.04 * s], 0x75451f);
      }

      for (const d of [-1, 1])
        for (let i = 0; i < 3; i++)
          box(b, [d * 0.232 * s, (0.07 - i * 0.07) * s, (-0.17 + i * 0.15) * s], [0.01, 0.065 * s, 0.11 * s], 0x514045);
    }),
  );
  p.fangs = replace(
    p.fangs,
    part('spider.fangs', (b) => {
      for (const d of [-1, 1]) box(b, [d * 0.05 * s, -0.05 * s, 0], [0.045 * s, 0.1 * s, 0.06 * s], 0x292023);
    }),
  );
  for (let i = 0; i < p.legs.length; i++)
    p.legs[i] = replace(
      p.legs[i]!,
      part('spider.leg', (b) => {
        box(b, [0.16 * s, 0.07 * s, 0], [0.32 * s, 0.11 * s, 0.11 * s], 0x49383c);
        box(b, [0.32 * s, -0.09 * s, 0], [0.11 * s, 0.36 * s, 0.11 * s], 0x392d31);
        box(b, [0.37 * s, -0.27 * s, 0], [0.17 * s, 0.08 * s, 0.12 * s], 0x392d31);
      }),
    );
  // The leg pivot sits .02 below the body and the foot sole another .31 down.
  p.bodyY = 0.331 * s;
  return p;
}
