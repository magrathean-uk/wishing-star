// Adult silhouettes for the family and townsfolk. A continuous fitted coat
// overlaps the waist joint. Decorative seams stay attached as the spine bends.
import { MeshBuilder, shade, mix, type V3 } from './kit.ts';
import type { Look } from './people.ts';
import type { Dims, Part } from './biped.ts';

const brass = 0xe7b85e,
  cream = 0xf4dbad,
  thread = 0xfbeac9,
  bronze = 0xa76a39,
  leather = 0x674131;
const sides = [-1, 1];
function part(m: MeshBuilder, s: number, key: string): Part {
  const matte = m.build('village.' + key);
  matte.scale(s, s, s);
  return { matte };
}

export function fitAdult(L: Look, d: Dims, s: number): void {
  const calf = 0.313 * (L.long ?? 1);
  d.L1 = calf * s;
  d.L2 = calf * s;
  d.hipY = (2 * calf + 0.079) * s;
  d.legX = 0.092 * s;
  d.waistY = 0.137 * s;
  d.shX = 0.181 * s * (L.w ?? 1);
  d.shY = 0.284 * s;
  d.neckY = 0.389 * s;
  d.arm1 = 0.258 * s;
  d.arm2 = 0.226 * s;
  d.ankle = 0.079 * s;
}

/** Fit the brim above the brows and over the fringe. */
function millinery(h: MeshBuilder, L: Look): boolean {
  const hat = L.hat;
  if (!hat || hat === 'none') return true;
  const tint = L.hatCol ?? L.top;
  const dark = shade(tint, 0.68),
    light = shade(tint, 1.3);
  const down: V3 = [Math.PI / 2, 0, 0];
  if (hat === 'beanie' || hat === 'cap' || hat === 'brim') {
    const knit = hat === 'beanie';
    const base = knit ? 0.227 : 0.258;
    const profile: [number, number][] =
      hat === 'brim'
        ? [
            [0, 0.02],
            [0.161, 0.003],
            [0.174, 0.008],
            [0.158, 0.119],
            [0.148, 0.13],
            [0.09, 0.14],
            [0.021, 0.128],
            [0, 0.131],
          ]
        : [
            [0, 0.015],
            [0.174, 0.006],
            [0.187, 0.037],
            [0.169, 0.089],
            [0.13, 0.125],
            [0.079, 0.148],
            [0.044, 0.15],
            [0, 0.163],
          ];
    h.lathe([0, base, -0.004], profile, tint, { seg: 24 });
    if (knit) {
      h.ell([0, 0.389, -0.022], [0.047, 0.043, 0.049], L.top2 ?? light, { seg: 11, mot: 0.18 });
      h.lathe(
        [0, base, -0.004],
        [
          [0, 0],
          [0.18, 0],
          [0.193, 0.015],
          [0.193, 0.052],
          [0.184, 0.058],
          [0, 0.058],
        ],
        light,
        { seg: 28 },
      );
      for (let i = 0; i < 44; i++) {
        const a = (Math.PI * i) / 22;
        h.ell([Math.sin(a) * 0.191, base + 0.029, Math.cos(a) * 0.191 - 0.004], [0.004, 0.023, 0.004], tint, {
          seg: 5,
          ao: 0.02,
        });
      }
    } else if (hat === 'cap') {
      h.ell([0, base + 0.005, 0.138], [0.156, 0.012, 0.125], dark, { seg: 22 });
      h.ell([0, base + 0.013, 0.134], [0.154, 0.011, 0.125], tint, { seg: 22 });
      h.ring([0, base + 0.017, -0.004], 0.181, 0.006, light, { rot: down, seg: 22 });
    } else {
      h.ell([0, base - 0.004, -0.005], [0.263, 0.014, 0.25], light, { seg: 26 });
      h.ring([0, base - 0.003, -0.004], 0.251, 0.008, dark, { rot: down, seg: 26 });
      h.cyl([0, base + 0.035, -0.004], 0.172, 0.18, 0.041, dark, { seg: 26 });
    }
    h.star([-0.052, base + 0.058, 0.175], 0.022, 0.007, brass, { rot: [-0.24, -0.24, 0.15] });
  } else if (hat === 'hood' || hat === 'bonnet') {
    const bonnet = hat === 'bonnet';
    const edge = bonnet ? light : (L.top2 ?? brass);
    h.ell([0, 0.187, -0.073], [0.202, 0.218, 0.195], tint, { seg: 22, mot: 0.099 });
    h.ring([0, 0.187, 0.045], 0.178, 0.038, tint, { seg: 28, rot: [-0.21, 0, 0], scl: [1, 1.085, 1] });
    h.ring([0, 0.184, 0.084], 0.176, 0.007, edge, { seg: 28, rot: [-0.21, 0, 0], scl: [1, 1.077, 1] });
    for (const side of sides) {
      h.sweep(
        [
          [side * 0.184, 0.173, 0.07],
          [side * 0.177, 0.093, 0.046],
          [side * 0.163, 0.017, 0.03],
          [side * 0.128, -0.031, 0.02],
        ],
        [0.032, 0.036, 0.032, 0.016],
        tint,
      );
      if (bonnet) h.ell([side * 0.185, 0.11, 0.092], [0.026, 0.022, 0.018], brass, { seg: 8 });
    }
  } else return false;
  return true;
}

export function features(L: Look, s: number, finish: (h: MeshBuilder) => void) {
  const h = new MeshBuilder(),
    brows = new MeshBuilder(),
    eyes = new MeshBuilder(),
    lids = new MeshBuilder(),
    mouth = new MeshBuilder();
  const hair = L.hairCol ?? 0x563119,
    shadow = shade(hair, 0.79),
    gold = shade(hair, 1.32),
    skin = L.skin;
  const elegant = L.hair === 'long' || L.hair === 'bun' || L.hair === 'bob';
  const elderly = L.glasses || L.hair === 'bald';
  const chin = L.beard ? 0.104 : 0.089;
  h.lathe(
    [0, 0, 0.006],
    [
      [0, 0],
      [0.043, 0.008],
      [chin, 0.037],
      [0.123, 0.081],
      [0.14, 0.136],
      [0.139, 0.197],
      [0.116, 0.249],
      [0.071, 0.277],
      [0, 0.298],
    ],
    skin,
    { seg: 26, ao: 0.105, mot: 0.012 },
  );
  for (let j = 0; j < h.pos.length; j += 3) {
    const x = h.pos[j]!,
      y = h.pos[j + 1]!,
      z = h.pos[j + 2]!;
    h.pos[j + 2] = z + 0.056 * Math.max(0, 1 - y / 0.15) ** 1.65 + 0.009;
    if (z < 0) continue;
    const blush = Math.exp(-(((Math.abs(x) - 0.075) / 0.038) ** 2 + ((y - 0.091) / 0.027) ** 2));
    h.col[j + 1] *= 1 - 0.28 * blush;
    h.col[j + 2] *= 1 - 0.154 * blush;
  }
  const flesh = shade(skin, 0.875);
  h.cyl([0, -0.014, -0.004], 0.051, 0.058, 0.073, flesh, { seg: 10 });
  h.ell([0, 0.11, 0.151], [elderly ? 0.023 : 0.017, 0.013, 0.015], mix(skin, 0xdc8365, 0.25), { seg: 10 });
  h.ell([0, 0.124, 0.146], [0.011, 0.021, 0.013], skin, { seg: 9 });
  const light = 0xfff5e6,
    iris = L.eye ?? 0x583629;
  for (const side of sides) {
    h.ell([0.133 * side, 0.121, -0.007], [0.021, 0.032, 0.023], flesh, { seg: 8 });
    if (elegant) h.ell([0.142 * side, 0.088, 0], [0.011, 0.016, 0.013], brass, { seg: 7, ao: 0 });
    const ex = 0.054 * side;
    const v = { seg: 11, ao: 0.0, mot: 0 };
    eyes.ell([ex, 0, 0.144], [0.0315, 0.033, 0.01], light, v);
    eyes.ell([ex - side * 0.003, 0, 0.15], [0.024, 0.029, 0.009], iris, v);
    eyes.ell([ex - side * 0.004, 0, 0.157], [0.015, 0.021, 0.006], 0x211613, v);
    eyes.ell([ex - 0.008, 0.01, 0.163], [0.006, 0.006, 0.003], 0xffffff, v);
    eyes.tube(
      [
        [ex - side * 0.03, 0.007, 0.151],
        [ex - side * 0.012, 0.03, 0.152],
        [ex + 0.008 * side, 0.032, 0.15],
        [ex + 0.027 * side, 0.015, 0.144],
        [ex + 0.033 * side, 0.004, 0.14],
      ],
      [0.002, 0.003, 0.004, 0.004, 0.002],
      0x3a271e,
      { seg: 5 },
    );
    if (elegant) {
      for (let j = 0; j < 3; j++)
        eyes.limb(
          [ex + (0.02 + 0.003 * j) * side, 0.021 - 0.006 * j, 0.145],
          [ex + (0.029 + 0.006 * j) * side, 0.032 - 0.007 * j, 0.149],
          0.003,
          0.0004,
          0x3a2119,
          { seg: 4, caps: false },
        );
    }
    brows.tube(
      [
        [0.021 * side, 0.009, 0.151],
        [0.046 * side, 0.015, 0.149],
        [0.069 * side, 0.012, 0.132],
        [0.095 * side, -0.001, 0.107],
      ],
      [0.003, 0.0055, 0.0045, 0.001],
      shadow,
      { seg: 5 },
    );
    lids.tube(
      [
        [ex - 0.026, 0.002, 0.147],
        [ex, 0.011, 0.159],
        [ex + 0.026, 0.002, 0.145],
      ],
      [0.003, 0.005, 0.003],
      shade(shadow, 0.51),
      { seg: 6 },
    );
    if (L.glasses) {
      h.ring([ex, 0.148, 0.174], 0.043, 0.0037, bronze, { seg: 18 });
      h.limb([ex + 0.042 * side, 0.15, 0.175], [0.146 * side, 0.148, -0.014], 0.003, 0.004, bronze, { seg: 5 });
    }
  }
  if (L.glasses) h.limb([-0.011, 0.151, 0.174], [0.011, 0.151, 0.174], 0.004, 0.004, bronze, { seg: 4 });
  mouth.ell([0, 0.002, 0.149], [0.026, 0.012, 0.005], 0x562d27, { seg: 10, ao: 0 });
  mouth.tube(
    [
      [-0.037, 0.023, 0.146],
      [-0.021, -0.001, 0.148],
      [0, -0.005, 0.153],
      [0.021, -0.001, 0.148],
      [0.037, 0.023, 0.146],
    ],
    [0.0025, 0.005, 0.006, 0.005, 0.0025],
    elegant ? 0xad493b : 0x9b5239,
    { seg: 6 },
  );
  if (L.beard) {
    const grey = mix(L.beard, cream, 0.042);
    h.ell([0, 0.027, 0.084], [0.105, elderly ? 0.078 : 0.052, 0.049], L.beard, { seg: 16 });
    for (let i = -8; i <= 8; i++) {
      const f = i / 8,
        x = f * 0.118,
        z = 0.117 - 0.046 * f * f,
        y = 0.036 + 0.056 * f * f;
      const length = (elderly ? 0.096 : 0.067) + Math.sin(i * 3.71) * 0.007;
      h.sweep(
        [
          [x, y + 0.008, z - 0.008],
          [x * 0.978, y - length * 0.43, z + 0.016],
          [x * 0.834, y - length * 0.79, z + 0.014],
          [x * 0.786, y - length, z + 0.013],
        ],
        [0.019, 0.021, 0.012, 0.0015],
        i % 3 ? L.beard : grey,
        7,
      );
    }
    for (const side of sides)
      h.lock([0.007 * side, 0.09, 0.154], [side * 0.062, 0.067, 0.13], 0.014, [0.01 * side, 0.008, 0.009], grey, {
        seg: 7,
      });
  }
  const hairdo = L.hair ?? 'short';
  const long = hairdo === 'long' || hairdo === 'bob';
  if (hairdo !== 'bald' && hairdo !== 'none') {
    h.ell([0, 0.195, -0.036], [0.159, 0.134, 0.15], hair, { seg: 18, mot: 0.104 });
    h.ell([0, 0.236, 0.018], [0.145, 0.087, 0.131], shadow, { seg: 18, mot: 0.096 });
    const underHat = L.hat && ['cap', 'beanie', 'brim', 'bonnet', 'hood'].includes(L.hat);
    for (let i = 0; i < 13; i++) {
      const f = i / 12 - 0.5,
        length = long ? 0.289 + 0.042 * Math.cos(i * 2.514) : 0.178;
      const a = f * 3.344;
      const x = 0.139 * Math.sin(a),
        z = -0.149 * Math.cos(a) - 0.014;
      h.sweep(
        [
          [0.066 * Math.sin(a), 0.281, -0.043],
          [x * 0.916, 0.24, z * 0.87],
          [x, 0.165, z],
          [x * 1.052, 0.129 - length * 0.44, z - 0.003],
          [x * (long ? 1.16 : 0.868), 0.174 - length, z - 0.012],
          [x * (long ? 1.086 : 0.849), 0.146 - length, z + 0.024],
        ],
        [0.035, 0.045, 0.039, 0.031, long ? 0.019 : 0.007, 0.001],
        i % 3 === 0 ? gold : i % 3 === 1 ? hair : shadow,
        8,
      );
    }
    // Parted locks frame the cheek. Ends taper below the shoulders.
    for (const side of sides) {
      const count = side === 1 ? 6 : 4;
      for (let i = 0; i < count; i++) {
        const f = i / count;
        const y = (underHat ? 0.289 : 0.328) - (underHat ? 0.038 : 0.06) * f;
        const tip = hairdo === 'curly' || hairdo === 'wild' ? 0.209 : long ? 0.104 - f * 0.104 : 0.192 + 0.018 * f;
        h.sweep(
          [
            [-0.045 + f * 0.011, y - 0.018, 0.075 + f * 0.042],
            [side * 0.026, y + 0.006, 0.092 + 0.049 * f],
            [side * 0.072, y - 0.003, 0.112 + 0.034 * f],
            [side * 0.108, y - 0.041, 0.102 + 0.023 * f],
            [side * 0.134, 0.188 + 0.047 * (1 - f), 0.062],
            [side * (0.149 + 0.007 * f), tip, 0.021 + 0.046 * f],
          ],
          [0.018, 0.022, 0.026, 0.024, 0.018, 0.002],
          i % 2 ? hair : i % 4 ? gold : shadow,
          9,
        );
      }
      if (long) {
        h.sweep(
          [
            [side * 0.135, 0.18, 0.045],
            [side * 0.15, 0.092, 0.043],
            [side * 0.169, 0.033, 0.048],
            [side * 0.139, -0.027, 0.077],
            [side * 0.142, -0.084, 0.128],
          ],
          [0.035, 0.037, 0.036, 0.022, 0.003],
          hair,
          10,
        );
      }
    }
    if (!underHat && (hairdo === 'bun' || hairdo === 'pony')) {
      h.ell([0, 0.31, -0.106], [0.093, 0.073, 0.087], hair, { seg: 13, mot: 0.15 });
      h.ring([0, 0.299, -0.112], 0.082, 0.008, brass, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    }
    if (!underHat && (hairdo === 'curly' || hairdo === 'wild'))
      for (let i = 0; i < 16; i++) {
        h.ell(
          [Math.cos(i * 2.36) * 0.135, 0.244 + 0.029 * Math.cos(i * 3.56), Math.sin(i * 2.36) * 0.124],
          [0.045, 0.056, 0.044],
          i % 2 ? gold : hair,
          { seg: 8 },
        );
      }
  } else if (hairdo === 'bald')
    for (const side of sides) h.ell([side * 0.137, 0.131, -0.042], [0.021, 0.066, 0.078], hair, { seg: 9 });
  if (!millinery(h, L)) finish(h);
  return {
    head: part(h, s, 'face'),
    eyes: part(eyes, s, 'eyes'),
    mouth: part(mouth, s, 'mouth'),
    brows: part(brows, s, 'brows'),
    lids: part(lids, s, 'lids'),
    eyeAt: [0, 0.148 * s, 0] as V3,
    mouthAt: [0, 0.065 * s, 0] as V3,
    browAt: [0, 0.191 * s, 0] as V3,
  };
}

export function clothes(L: Look, s: number, d: Dims) {
  const top = L.top,
    inner = L.top2 ?? cream,
    edge = shade(top, 0.621),
    tape = shade(top, 1.41);
  const wool = L.outfit === 'sweater';
  const skirt = L.outfit === 'dress' || L.outfit === 'robe' || L.outfit === 'apron';
  const apron = L.outfit === 'apron';
  const torso = new MeshBuilder(),
    hips = new MeshBuilder();
  const broad = L.w ?? 1;
  const band = (m: MeshBuilder, y: number, r: number, height: number, c: number, depth = 0.748) => {
    m.cyl([0, y, 0], r, r + 0.002, height, c, { seg: 22, scl: [broad, 1, depth], mot: 0.065 });
  };
  // Smooth shoulder line, overlap the lower pattern under the sash.
  torso.lathe(
    [0, 0, 0],
    [
      [0, -0.102],
      [0.129, -0.087],
      [0.174, -0.044],
      [0.17, 0.012],
      [0.171, 0.076],
      [0.183, 0.181],
      [0.185, 0.239],
      [0.199, 0.282],
      [0.168, 0.317],
      [0.092, 0.354],
      [0, 0.36],
    ],
    top,
    { seg: 24, scl: [broad, 1, 0.729], mot: 0.057 },
  );
  torso.cyl([0, 0.348, -0.01], 0.051, 0.071, 0.106, L.skin, { seg: 12 });
  hips.lathe(
    [0, 0, 0],
    [
      [0, -0.089],
      [0.142, -0.058],
      [0.17, 0.011],
      [0.169, 0.166],
      [0, 0.182],
    ],
    L.bottom,
    { scl: [broad, 1, 0.729], seg: 18 },
  );
  if (!wool) {
    const end = skirt ? (L.outfit === 'robe' ? -0.51 : -0.281) : -0.128;
    const hem = skirt ? 0.269 : 0.202;
    hips.lathe(
      [0, 0, 0],
      [
        [0, end],
        [hem, end],
        [hem + 0.006, end + 0.037],
        [0.193, 0.018],
        [0.179, 0.093],
        [0.177, 0.177],
        [0, 0.181],
      ],
      top,
      { scl: [broad, 1, 0.768], seg: 24, mot: 0.069 },
    );
    band(hips, end + 0.025, hem + 0.006, 0.034, inner, 0.771);
    band(hips, end + 0.053, hem, 0.008, brass, 0.773);
    for (const side of sides) {
      const x = side * 0.111 * broad;
      hips.box([x, -0.006, 0.123], [0.086, 0.069, 0.022], 0.011, edge, { rot: [0, side * 0.508, -side * 0.069] });
      hips.box([x, 0.034, 0.129], [0.096, 0.019, 0.022], 0.007, tape, { rot: [0, side * 0.504, -side * 0.066] });
      hips.ell([x, 0.018, 0.144], [0.01, 0.01, 0.007], brass, { seg: 6 });
    }
    if (apron) {
      hips.box([0, -0.063, 0.173], [0.291, 0.354, 0.037], 0.026, thread, { rot: [-0.164, 0, 0] });
      torso.box([0, 0.129, 0.119], [0.184, 0.31, 0.031], 0.014, cream);
    }
  } else {
    band(hips, 0.08, 0.179, 0.184, top);
    band(hips, -0.008, 0.183, 0.049, edge);
    band(hips, 0.029, 0.184, 0.014, tape);
  }
  band(hips, 0.151, 0.188, wool ? 0.035 : 0.051, skirt ? inner : wool ? edge : leather);
  if (!wool) {
    hips.box([0, 0.148, 0.148], [0.065, 0.045, 0.018], 0.009, brass);
    hips.box([0, 0.148, 0.156], [0.044, 0.029, 0.011], 0.004, leather);
    torso.box([0, 0.144, 0.131], [0.027, 0.279, 0.016], 0.007, edge, { rot: [0.074, 0, 0] });
    for (let j = 0; j < 4; j++)
      torso.ell([0, 0.044 + j * 0.057, 0.139 + j * 0.002], [0.011, 0.011, 0.009], brass, { seg: 7, ao: 0.088 });
    for (const side of sides) {
      torso.tube(
        [
          [0, 0.199, 0.14],
          [side * 0.051, 0.232, 0.131],
          [side * 0.11, 0.292, 0.106],
          [side * 0.144, 0.32, 0.042],
        ],
        [0.012, 0.021, 0.03, 0.019],
        inner,
        { seg: 7 },
      );
      torso.tube(
        [
          [side * 0.021, 0.184, 0.133],
          [side * 0.082, 0.225, 0.126],
          [side * 0.132, 0.285, 0.104],
        ],
        [0.009, 0.014, 0.018],
        tape,
        { seg: 7 },
      );
    }
    torso.star([0.086, 0.241, 0.149], 0.026, 0.006, brass, { rot: [0, 0.26, -0.26] });
  } else {
    // Stranded knitting runs all the way round the chest.
    for (const y of [0.122, 0.207]) band(torso, y, 0.184, 0.014, inner);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      torso.box([0.1845 * broad * Math.sin(a), 0.165, 0.1362 * Math.cos(a)], [0.033, 0.033, 0.011], 0.002, inner, {
        rot: [0, a, Math.PI / 4],
      });
    }
    for (let i = 0; i < 6; i++)
      torso.ell([(i - 2.5) * 0.041, 0.259, 0.137 - 0.004 * (i - 2.5) ** 2], [0.011, 0.009, 0.007], tape, { seg: 5 });
  }
  const scarf = L.scarf ?? (wool ? mix(inner, top, 0.62) : inner);
  for (let i = 0; i < 3; i++)
    torso.ring([0, 0.316 + i * 0.017, 0.017], 0.112 - i * 0.01, 0.022, i < 2 ? scarf : shade(scarf, 0.83), {
      scl: [1.06, 1, 0.999],
      rot: [Math.PI / 2, 0, 0.106],
      seg: 18,
    });
  if (L.pack !== undefined) {
    torso.box([0, 0.168, -0.171], [0.295, 0.302, 0.12], 0.036, L.pack, { mot: 0.12 });
    for (const side of sides)
      torso.tube(
        [
          [side * 0.104, 0.106, -0.161],
          [side * 0.128, 0.327, -0.096],
          [side * 0.129, 0.331, 0.034],
          [side * 0.134, 0.031, 0.088],
        ],
        [0.021, 0.019, 0.019, 0.016],
        leather,
        { seg: 7 },
      );
  }
  if (L.cape || L.hat === 'crown') torso.star([0, 0.171, 0.151], 0.069, 0.007, brass);
  const limb = (side: number) => {
    const u = new MeshBuilder(),
      f = new MeshBuilder(),
      t = new MeshBuilder(),
      k = new MeshBuilder(),
      boot = new MeshBuilder();
    const arm = d.arm1 / s,
      fore = d.arm2 / s,
      thigh = d.L1 / s,
      shin = d.L2 / s;
    const trousers = L.bottom,
      hide = L.shoe ?? leather;
    u.limb([0, 0.004, 0], [0, -arm, 0], 0.073, 0.057, top, { seg: 12 });
    u.ell([0, -0.035, 0], [0.079, 0.094, 0.077], top, { seg: 12 });
    u.cyl([0, -0.081, 0], 0.072, 0.069, 0.019, wool ? inner : tape, { seg: 12 });
    u.ell([0, -arm + 0.021, -0.033], [0.052, 0.076, 0.034], edge, { seg: 8 });
    f.limb([0, 0, 0], [0, -fore + 0.06, 0], 0.057, 0.049, top, { seg: 11 });
    f.cyl([0, -fore + 0.043, 0], 0.053, 0.058, 0.059, edge, { seg: 12 });
    f.cyl([0, -fore + 0.063, 0], 0.055, 0.057, 0.012, inner, { seg: 12 });
    f.ell([side * 0.054, -fore + 0.035, 0], [0.009, 0.011, 0.01], brass, { seg: 6 });
    f.ell([0, -fore - 0.023, 0], [0.047, 0.063, 0.046], L.skin, { seg: 11 });
    f.ell([-side * 0.024, -fore - 0.015, 0.039], [0.022, 0.035, 0.019], L.skin, {
      seg: 8,
      rot: [0.185, 0, side * 0.417],
    });
    t.limb([0, 0.034, -0.005], [0, -thigh, 0], 0.081, 0.069, trousers, { seg: 11 });
    t.cyl([0, -thigh + 0.031, 0], 0.074, 0.073, 0.026, shade(trousers, 1.2), { seg: 12 });
    k.limb([0, 0.008, 0], [0, -shin, 0], 0.068, 0.05, trousers, { seg: 12 });
    k.cyl([0, -shin * 0.69, 0], 0.074, 0.059, shin * 0.664, hide, { seg: 12 });
    for (const y of [0.364, 0.496, 0.91])
      k.cyl([0, -shin * y, 0], 0.079 - y * 0.011, 0.08 - y * 0.014, 0.018, shade(hide, 0.71), { seg: 12 });
    k.box([side * 0.072, -shin * 0.431, 0.027], [0.011, 0.035, 0.039], 0.006, bronze);
    boot.ell([0, -0.008, 0.046], [0.072, 0.069, 0.115], hide, { seg: 12 });
    boot.box([0, -0.057, 0.041], [0.145, 0.04, 0.223], 0.019, 0x35231e);
    for (let i = 0; i < 3; i++)
      boot.limb(
        [-0.039, 0.051 - i * 0.006, 0.061 + i * 0.022],
        [0.039, 0.051 - i * 0.006, 0.061 + i * 0.022],
        0.005,
        0.005,
        shade(hide, 1.64),
        { seg: 5, caps: false },
      );
    return {
      u: part(u, s, 'arm'),
      f: part(f, s, 'sleeve'),
      t: part(t, s, 'trousers'),
      k: part(k, s, 'boot'),
      foot: part(boot, s, 'toe'),
    };
  };
  const left = limb(1),
    right = limb(-1);
  return {
    hips: part(hips, s, 'coat'),
    torso: part(torso, s, 'jacket'),
    uL: left.u,
    uR: right.u,
    fL: left.f,
    fR: right.f,
    tL: left.t,
    tR: right.t,
    sL: left.k,
    sR: right.k,
    ftL: left.foot,
    ftR: right.foot,
  };
}
