// Cloth, coats, floppy ears and aprons from the island portrait sheets.
// The common 100-unit grid runs upwards from the soles. Every limb is
// cut at its pivot, so a swing or a hug keeps the sleeve around the elbow.
import type { BipedParts } from './biped.ts';
import { MeshBuilder as Brush, hash32, shade, type V3 } from './kit.ts';
import { profile, piece, panel } from './pattern.ts';
import { heightFor } from './roster.ts';

const ink = 0x282126,
  cream = 0xffe6c7,
  white = 0xfffbf6,
  gold = 0xffcd25,
  pink = 0xf45286;
const bingRed = 0xe7351a,
  lime = 0x65a928,
  plum = 0x9e42ab,
  lace = 0xe9a9d8;
const coats = {
  bing: ink,
  flop: 0xf5841f,
  pando: 0xfffdfa,
  coco: 0xfffdfa,
  sula: 0x9f8985,
  koala: 0x97909b,
  mama_koala: 0x9a8b98,
  joey: 0x9f93a1,
};
const fine = { seg: 14, ao: 0.085, mot: 0.016 },
  tiny = { seg: 9, ao: 0.05, mot: 0 };
function tuft(b: Brush, x: number, y: number, z: number, c: number, scale = 1) {
  for (const d of [-1, 0, 1]) {
    const q = d * scale;
    b.sweep(
      [
        [x + q * 2, y - 4 * scale, z],
        [x + q * 2.8, y - 0.5 * scale, z + scale],
        [x + q * 3.4 + 2 * scale, y + 3 * scale, z + scale],
        [x + q * 3.8 + 5 * scale, y + 2.77 * scale, z],
      ],
      [3.51 * scale, 2.77 * scale, 1.42 * scale, 0.12 * scale],
      c,
      9,
    );
  }
}
function bow(b: Brush, x: number, y: number, z: number, c: number) {
  for (const d of [-1, 1]) {
    b.ell([x + 4.02 * d, y - 1.32 * d, z], [3.94, 4.86, 2.52], c, { ...fine, rot: [0, 0, d < 0 ? 0.23 : -0.76] });
    b.ell([x + 3.54 * d, y - 1.16 * d, z + 1.08], [2.84, 2.19, 1.84], shade(c, 0.83), tiny);
  }
  b.ell([x, y, z + 2.09], [2.45, 2.88, 2.5], gold, fine);
}
function flower(b: Brush, x: number, y: number, z: number) {
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    b.ell([x + 3.21 * Math.cos(a), y + 3.21 * Math.sin(a), z], [2.06, 2.16, 1.29], gold, tiny);
  }
  b.ell([x, y, z + 0.76], [2.38, 2.38, 1.32], pink, tiny);
}

export function neighbourParts(id: string): BipedParts | null {
  if (!Object.hasOwn(coats, id)) return null;
  const skin = coats[id as keyof typeof coats];
  const bing = id === 'bing',
    flop = id === 'flop',
    panda = id === 'pando',
    coco = id === 'coco',
    sula = id === 'sula';
  const rabbit = bing || coco,
    joey = id === 'joey',
    mum = id === 'mama_koala',
    koala = joey || mum || id === 'koala';
  const scale = heightFor(id, 'biped') / 100;
  const ankle = koala ? 4 : flop ? 3.15 : 6.14,
    hip = joey ? 15 : koala ? 17 : flop ? 11 : 21.1;
  const waist = hip + 3.83,
    neck = flop ? 45.8 : bing ? 47 : coco ? 50.7 : joey ? 41.1 : sula ? 50.64 : koala ? 51.9 : 51.71;
  const shoulder = neck - (flop ? 5.69 : bing ? 7.15 : 7.8),
    belly = waist + (neck - waist) * 0.367;
  const reach = shoulder - hip + (flop ? -7.61 : koala ? -4.76 : 1.17);
  const upper = reach * 0.494,
    fore = reach - upper;
  const thigh = (hip - ankle) * 0.501,
    shin = hip - ankle - thigh;
  const w = flop ? 15.51 : bing ? 14.79 : koala ? 16.07 : sula ? 16.96 : coco ? 13.81 : 16.88;
  const shX = flop ? 9.26 : sula ? 16.19 : koala ? 12.31 : bing ? 13.83 : w - 0.61;
  const legX = flop ? 6.11 : joey ? 6.21 : coco ? 6.25 : 8;
  const rad = flop ? 3.04 : koala ? 4.77 : bing ? 4.21 : 4.14;
  const part = (label: string, b: Brush, origin?: V3) => piece(b, id + '.' + label, scale, origin);
  const head = new Brush(),
    eyes = new Brush(),
    lids = new Brush(),
    mouth = new Brush(),
    voice = new Brush();
  const torso = new Brush(),
    hips = new Brush();
  const hw = flop ? 14.29 : bing ? 19.57 : coco ? 18.47 : joey ? 29.3 : koala ? 24.71 : sula ? 26.68 : 22.36;
  const hh = flop ? 13.56 : rabbit ? 15.13 : joey ? 26.03 : koala ? 21.91 : sula ? 21.63 : 20.7;
  const face = hw * 0.831,
    cy = hh - 1.29;
  const eyeY = cy + (rabbit ? 0.84 : 0),
    ex = flop ? 5.67 : koala ? hw * 0.448 : hw * 0.412;
  const eyeZ = face * Math.sqrt(1 - (ex / hw) ** 2);
  head.ell([0, cy, 0], [hw, hh, face], skin, { ...fine, seg: 26 });
  for (const d of [-1, 1]) {
    if (flop) {
      head.sweep(
        [
          [d * 6.2, 22, -1],
          [d * 6.69, 29, -1],
          [d * 9.31, 38, -2],
          [d * 12.52, 45, -2],
          [d * 15.48, 47.09, -2],
          [d * 16.83, 44.39, -1],
          [d * 16.71, 42, 0],
        ],
        [2.19, 2.87, 3.54, 3.9, 3.27, 2.33, 0.27],
        0x5d4034,
        13,
      );
    } else if (rabbit) {
      const rot = -d * (bing ? 0.463 : 0.321);
      const ex = d * (bing ? 12.93 : 10.69),
        ey = bing ? 37.18 : 35.62;
      const opt = { ...fine, seg: 18, rot: [-0.071, 0, rot] as V3 };
      head.ell([ex, ey, -2.89], [bing ? 6.34 : 6.83, bing ? 16.5 : 14.5, 4.36], skin, opt);
      if (bing) {
        const p = (x: number, y: number): V3 => [ex + d * x, ey + y, 1.29 - y * 0.071 - (x * x + y * y) * 0.0063];
        head.sweep(
          [p(-4.25, -8.13), p(-1.94, -2.06), p(-1.87, 1.17), p(-3.84, 1.83), p(-4.42, 0.12)],
          [0.76, 1.05, 1.28, 1.21, 0.56],
          0xefaa69,
          8,
        );
        head.sweep(
          [p(-1.96, -1.67), p(0.54, 3.21), p(1.24, 7.01), p(2.21, 9.56), p(4.83, 10.17), p(6.49, 8.89), p(6.12, 7.01)],
          [0.61, 1.05, 1.11, 1.31, 1.42, 1.55, 0.71],
          0xefaa69,
          8,
        );
      } else head.ell([ex, ey, 0.93], [3.92, 10.45, 0.97], 0xf8a7b9, opt);
    } else if (panda) {
      head.ell([d * 16.68, 34.11, -4], [8.59, 8.14, 5.51], ink, fine);
      head.ell([d * 16.59, 34.41, 0.07], [5.57, 5.28, 1.81], 0x393035, fine);
      head.ell([d * 9.34, 19.95, 13.42], [8.21, 9.88, 4.01], ink, { ...fine, rot: [0, d * 0.27, -d * 0.41] });
    } else {
      const ew = sula ? 14.59 : hw * 0.522,
        ec = sula ? 28.81 : hw * 0.987,
        ey = sula ? 19.71 : cy + 9.71;
      const ellipse = sula ? 18.84 : ew * 0.991;
      head.ell([d * ec, ey, -5.4], [ew, ellipse, 7.11], skin, { ...fine, seg: 17 });
      head.ell([d * ec, ey, -0.04], [ew * 0.797, ellipse * 0.783, 3.21], sula ? 0xf7b7bd : 0xf0e4dc, fine);
      if (koala)
        for (let j = 0; j <= 7; j++) {
          const a = Math.PI * (-0.39 + j * 0.164),
            x = Math.cos(a),
            y = Math.sin(a);
          head.ell([d * (ec + ew * x * 0.884), ey + ew * y * 0.921, -5.41], [ew * 0.265, ew * 0.246, 5.39], skin, tiny);
          head.ell(
            [d * (ec + ew * x * 0.638), ey + ew * y * 0.651, -0.51],
            [ew * 0.21, ew * 0.224, 2.91],
            0xf0e4dc,
            tiny,
          );
        }
    }
    const bead = flop || (koala && !joey && !mum);
    const large = sula || joey || coco;
    const ew = flop ? 1.13 : bead ? 2.75 : large ? 6.53 : 5.14,
      eh = flop ? 1.76 : bead ? 3.31 : large ? 7.21 : 5.69;
    const z = panda ? 17.43 : eyeZ;
    const opts = { ...fine, seg: 15, rot: [0, 0.327 * d, 0] as V3 };
    if (!bead) {
      eyes.ell([ex * d, 0, z - 0.11], [ew + 0.51, eh + 0.56, 3.09], ink, opts);
      eyes.ell([ex * d, 0, z + 0.43], [ew, eh, 3.24], white, opts);
    }
    const bw = bead ? ew : ew * 0.63,
      blackZ = z + (bead ? 0.52 : 3.21);
    eyes.ell([d * (ex - (bead ? 0 : 0.91)), -0.02, blackZ], [bw, bead ? eh : eh * 0.72, bead ? 1.38 : 1.86], ink, opts);
    eyes.ell(
      [d * (ex - (bead ? 0 : 0.91)) - 0.75, eh * 0.348, blackZ + (bead ? 1.13 : 1.37)],
      [bw * 0.309, bw * 0.379, 0.55],
      white,
      tiny,
    );
    if (coco || mum || sula) {
      for (let j = 0; j < 3; j++) {
        const a = 0.22 + j * 0.347;
        eyes.limb(
          [d * (ex + ew * Math.cos(a)), eh * Math.sin(a), z - 0.17],
          [d * (ex + (ew + 2.76) * Math.cos(a)), (eh + 2.4) * Math.sin(a), z - 0.08],
          0.54,
          0.25,
          ink,
          tiny,
        );
      }
    }
    lids.sweep(
      [
        [d * (ex - ew * 0.704), 0.15, z + 1.83],
        [d * ex, -eh * 0.221, z + 0.92],
        [d * (ex + ew * 0.697), 0.11, z - 0.38],
      ],
      [0.21, 0.62, 0.237],
      ink,
      8,
    );
    if (mum || sula || joey || coco) {
      const x = d * hw * 0.614;
      head.ell([x, cy - 5.73, face * 0.752], [hw * 0.148, hw * 0.104, 1.19], sula ? 0xef9294 : 0xf6b4b0, {
        ...fine,
        rot: [0.21, d * 0.611, 0],
      });
      head.sweep(
        [
          [d * (ex - 3.86), cy + eh + 2.74, z - 1.13],
          [d * ex, cy + eh + 3.73, z - 2.47],
          [d * (ex + 3.82), cy + eh + 2.58, z - 4.58],
        ],
        [0.23, 0.77, 0.17],
        ink,
        8,
      );
    }
  }
  if (!flop) tuft(head, 0, cy + hh - 0.5, -0.09, skin, koala ? 1.23 : 0.921);
  if (coco) bow(head, 10.51, 27.78, 6.61, plum);
  if (sula) bow(head, 7.51, 40.87, 5.81, pink);
  const muzz = flop ? 0 : sula ? 1 : koala ? 4.57 : 3.69;
  const jaw = cy - (sula ? 8.39 : flop ? 4.68 : koala ? 8.91 : 6.28);
  if (sula) {
    head.sweep(
      [
        [0, cy + 1, face - 5],
        [0, cy - 2, face + 3],
        [4, cy - 7, face + 8],
        [10, cy - 10, face + 10],
        [16, cy - 9, face + 10],
        [19, cy - 4, face + 9],
        [19, cy - 1, face + 7],
      ],
      [5.77, 5.68, 5.23, 4.63, 4.17, 3.61, 3.09],
      skin,
      15,
    );
    head.ell([19, cy - 1, face + 7], [3.54, 2.34, 3.4], skin, fine);
    for (const d of [-1, 1]) head.ell([19 + d * 1.46, cy + 0.92, face + 7], [0.71, 0.52, 0.68], ink, tiny);
  } else if (flop) head.ell([0, cy - 1.86, face], [1.13, 0.878, 0.56], 0x813912, tiny);
  else {
    head.ell([0, jaw + 2, face - 1.73], [hw * 0.38, hh * 0.354, muzz + 1.76], koala ? 0xebe1db : cream, {
      ...fine,
      seg: 18,
    });
    head.ell(
      [0, jaw + 5.11, face + muzz - 0.75],
      [koala ? 4.68 : 2.83, koala ? 6.15 : 1.96, koala ? 3.49 : 2.14],
      koala ? 0x40363d : ink,
      fine,
    );
    head.ell(
      [-1.18, jaw + 6.05, face + muzz + (koala ? 2.88 : 1.27)],
      [1.05, 0.52, 0.472],
      koala ? 0x78646e : 0xffaea2,
      tiny,
    );
  }
  const lipZ = face + muzz - (flop ? 0.61 : sula ? 1.86 : koala ? 0.34 : 0.52);
  const grin = joey,
    span = flop ? 3.13 : koala ? 4.6 : 4.34;
  if (grin) {
    mouth.ell([0, -1.34, 0], [span, 6.13, 1.05], ink, fine);
    mouth.ell([0, -4.75, 0.586], [span * 0.679, 2.79, 0.769], 0xef7b79, fine);
  } else {
    mouth.sweep(
      [
        [-span, 2.68, -0.99],
        [-span * 0.6, -1.36, -0.26],
        [0, -2.33, 0.13],
        [span * 0.6, -1.36, -0.26],
        [span, 2.68, -0.99],
      ],
      [0.283, 0.71, 0.916, 0.71, 0.283],
      ink,
      8,
    );
    voice.ell([0, -0.56, 0.4], [span * 0.753, 2.24, 0.53], ink, tiny);
    voice.ell([0, -1.49, 0.76], [span * 0.421, 1.36, 0.43], 0xee777e, tiny);
  }
  // Rounded cloth around the waist. The edge of each short sleeve
  // crosses the upper chest far enough to cover the shoulder during a wave.
  const cloth = bing ? bingRed : coco ? plum : sula ? pink : skin;
  if (flop) {
    profile(
      torso,
      [
        [5.6, 0.05, 0.05],
        [6.02, 8.21, 6.01],
        [7.38, 12.59, 8.47],
        [10.95, 14.91, 10.31],
        [15.21, 15.58, 11.29],
        [20.31, 15.09, 10.56],
        [27.5, 12.36, 9.34],
        [39.2, 6.71, 6.18],
        [45, 4.18, 4.64],
        [47, 0.05, 0.05],
      ],
      skin,
      0.973,
      26,
    );
  } else if (koala) {
    const centre = (hip + neck) * 0.5;
    torso.ell([0, centre, 0], [w, (neck - hip) * 0.58, 13.23], skin, { ...fine, seg: 22 });
    torso.ell([0, centre + 1.22, 9.51], [10.83, (neck - hip) * 0.387, 4.69], 0xeae0da, { ...fine, seg: 18 });
    torso.ell([0, hip + 6.41, -12.61], [4.78, 4.43, 4.83], skin, fine);
    if (mum) {
      torso.ell([0, neck - 4.19, 1.89], [16.9, 5.83, 14.36], 0x9ab946, fine);
      torso.blade([-10.91, neck - 5.24, 13.11], [0, neck - 14.19, 14.56], 10.47, 1.21, 0x8ca947, { seg: 9 });
      for (const d of [-1, 1]) {
        torso.ell([17.59, neck - 4.67 + d * 2.51, 2.99], [7.47, 2.39, 3.29], 0xa8c950, {
          ...fine,
          rot: [0.17, 0, d * 0.43],
        });
        torso.ell([d * 5.46, neck - 5.47, 15.62], [2.86, 1.25, 0.91], 0x577e30, {
          ...tiny,
          rot: [0, 0.12 * d, 0.76 * d],
        });
      }
    }
  } else {
    const base = bing ? 15.76 : sula || coco ? 18.72 : 20.33;
    const fabric = profile(
      torso,
      [
        [base, 0.1, 0.1],
        [base + 0.51, w * 0.796, 11.28],
        [base + 2.57, w * 0.993, 12.88],
        [belly, w, 13.01],
        [shoulder - 1.51, w * 0.893, 12.51],
        [shoulder + 2.13, w * 0.797, 11.11],
        [neck, w * 0.56, 8.68],
        [neck + 1.71, 0.01, 0.01],
      ],
      cloth,
      0.896,
      26,
    );
    if (panda) {
      profile(
        torso,
        [
          [hip - 2.77, 0.01, 0.01],
          [hip - 2.31, 13.04, 10.49],
          [hip - 1.38, 16.6, 12.91],
          [hip + 1.92, 17.75, 13.75],
          [hip + 8.25, 17.33, 13.73],
          [hip + 9.01, 15.91, 12.66],
        ],
        gold,
        0.817,
        24,
      );
      panel(torso, 26, 4, 0xe39d19, (u, v) => fabric(hip + 8.28 + v * 1.42, u * Math.PI * 2, 0.886), true);
      torso.cyl([0, neck - 0.57, 0], 11.71, 10.66, 2.96, cream, fine);
    }
    if (bing) {
      // Green T-shirt, striped yoke and the yellow button between two braces.
      panel(torso, 28, 8, lime, (u, v) => fabric(38.06 + v * 9.77, u * Math.PI * 2, 0.37), true);
      for (let j = 0; j < 2; j++)
        panel(torso, 28, 3, 0x317345, (u, v) => fabric(39.49 + j * 3.88 + v * 1.18, u * Math.PI * 2, 0.53), true);
      for (const d of [-1, 1]) {
        panel(torso, 5, 25, bingRed, (u, v) => fabric(34.07 + v * 13.04, d * 0.825 + 0.33 * (u - 0.5), 0.939), false);
        panel(
          torso,
          5,
          25,
          bingRed,
          (u, v) => fabric(34.07 + v * 13.04, Math.PI + d * 0.825 + 0.33 * (u - 0.5), 0.72),
          false,
        );
      }
      torso.ell([0, 38.36, 13.57], [3.63, 3.58, 1.18], 0x983118, fine);
      torso.ell([0, 38.43, 14.26], [3.21, 3.21, 1.28], gold, fine);
      for (const d of [-1, 1]) torso.ell([d * 0.87, 38.41, 15.41], [0.38, 0.46, 0.27], 0xb98213, tiny);
      torso.box([0, 29.47, 13.07], [15.27, 10.63, 2.11], 2.08, 0xac2819);
      torso.box([0, 29.76, 13.88], [13.66, 9.41, 2.24], 1.97, 0xef4424);
      torso.limb([-6.59, 33.31, 15.13], [6.59, 33.31, 15.13], 0.472, 0.448, 0xf9643b, tiny);
    }
    if (sula || coco) {
      const hem = coco ? 19.07 : 20.04,
        top = coco ? 32.45 : 34.61,
        skirt = coco ? 0xbb73c2 : gold;
      const n = 32,
        pw = coco ? 17.04 : 20.11;
      for (const [base, hue] of [
        [hem - 2.71, coco ? lace : pink],
        [hem, skirt],
      ] as const) {
        panel(
          torso,
          n,
          7,
          hue,
          (u, v) => {
            const a = u * Math.PI * 2,
              wave = Math.sin(a * 10),
              len = pw * (1 - v) + w * v + 0.587 * wave * (1 - v);
            return [Math.sin(a) * len, base + (top - base) * v + 0.697 * wave * (1 - v), Math.cos(a) * len * 0.89];
          },
          true,
        );
      }
      torso.cyl([0, top, 0], w * 0.99, w * 1.014, 2.641, coco ? 0x76308d : gold, {
        ...fine,
        seg: 24,
        scl: [1, 1, 0.978],
      });
      if (coco) flower(torso, 0, 39.17, 12.71);
      if (sula) {
        for (const d of [-1, 1])
          torso.ell([d * 5.07, neck - 3.11, 10.42], [5.83, 4.25, 2.33], gold, {
            ...fine,
            rot: [-0.052, d * 0.291, d * 0.24],
          });
        for (const y of [38.7, 42.71]) torso.ell([0, y, 13.03], [1.31, 1.41, 1.27], gold, tiny);
      }
    }
  }
  hips.ell([0, 3.58, 0], [w * 0.767, 6.44, 9.32], panda ? gold : cloth, fine);
  function arm(d: number) {
    const u = new Brush(),
      f = new Brush();
    const sleeve = bing ? lime : cloth,
      hand = panda ? ink : flop ? 0x5e4034 : skin;
    const short = bing || sula || panda;
    const fineArm = flop ? 3 : rad;
    const start = (flop ? 5.21 : koala ? 3.65 : 2.58) * -d;
    u.limb([start, 0.42, 0], [0, -upper, 0], fineArm * 0.98, fineArm * 0.926, hand, fine);
    if (short || coco) {
      u.limb([start, 0.19, 0], [0, -upper * (coco ? 0.66 : 0.48), 0], rad + 1.26, rad + 0.992, sleeve, fine);
      u.cyl([0, -upper * (coco ? 0.844 : 0.69), 0], rad + 1.07, rad + 1.33, 1.88, shade(sleeve, 0.84), fine);
    }
    f.limb([0, 0.28, 0], [0, -fore, 0], fineArm * 0.938, fineArm * 1.012, hand, fine);
    f.ell([0, -fore, 0], [fineArm * 1.124, fineArm * 1.236, fineArm * 1.092], hand, fine);
    if (!flop) {
      f.ell(
        [-d * fineArm * 0.692, -fore + 0.52, fineArm * 0.611],
        [fineArm * 0.626, fineArm * 0.764, fineArm * 0.615],
        hand,
        tiny,
      );
      for (const n of [-1, 0, 1])
        f.ell(
          [0.11, -fore - fineArm * 0.796 + Math.abs(n) * 0.41, n * fineArm * 0.63],
          [fineArm * 0.807, fineArm * 0.54, fineArm * 0.47],
          hand,
          tiny,
        );
    }
    return [part('sleeve', u), part('hand', f)];
  }
  function leg(d: number) {
    const a = new Brush(),
      b = new Brush(),
      f = new Brush();
    const plain = koala || flop,
      colour = bing ? bingRed : flop ? 0x5e4034 : panda ? ink : skin;
    const r = flop ? 3.39 : koala ? 6.42 : bing ? 6.89 : 4.01;
    a.limb([0, 0.4, 0], [0, -thigh, 0], r * 1.053, r, colour, fine);
    b.limb([0, 0, 0], [0, -shin, 0], r, r * 0.98, colour, { ...fine, caps: false });
    if (panda) {
      a.limb([0, 3.71, 0], [0, -thigh * 0.49, 0], 8.38, 8.11, gold, fine);
      a.cyl([0, -thigh * 0.76, 0], 8.57, 8.57, 4.13, gold, fine);
      a.cyl([0, -thigh * 0.76 + 1.74, 0], 8.66, 8.66, 0.61, 0xdd951c, fine);
    }
    if (coco) {
      for (const i of [0, 1, 2]) b.cyl([0, -shin * (0.096 + i * 0.431), 0], r * 1.089, r * 1.108, 1.83, 0xab5cba, fine);
    }
    if (bing) b.cyl([0, -shin + 1.26, 0], r * 1.076, r * 1.067, 2.14, 0xb72810, fine);
    if (plain) {
      f.ell([0, -0.136, 1.64], [r * 1.1, ankle - 0.132, r * 1.33], colour, fine);
      if (koala)
        for (const i of [-1, 0, 1])
          f.ell([i * 3.44, -1.41, 7.09 - Math.abs(i) * 0.631], [2.81, 2.47, 3.45], skin, tiny);
    } else {
      const c = coco ? plum : sula ? gold : ink;
      f.box([0, -4.26, 1.63], [13.9, 3.77, 18.8], 1.97, panda || coco ? white : shade(c, 0.633), fine);
      f.ell([0, -1.46, 1.73], [7.14, 4.47, 9.21], c, fine);
      f.cyl([0, 0.55, 0], 6.06, 6.72, 3.14, c, fine);
      if (!bing) f.ell([d * 3.28, 1.33, 3.21], [2.14, 1.79, 2.54], white, tiny);
    }
    return [part('thigh', a), part('shin', b), part('foot', f)];
  }
  const [uArmL, fArmL] = arm(1),
    [uArmR, fArmR] = arm(-1);
  const [thighL, shinL, footL] = leg(1),
    [thighR, shinR, footR] = leg(-1);
  return {
    dims: {
      height: scale * 100,
      hipY: hip * scale,
      waistY: (waist - hip) * scale,
      neckY: (neck - waist) * scale,
      shX: shX * scale,
      shY: (shoulder - waist) * scale,
      arm1: upper * scale,
      arm2: fore * scale,
      L1: thigh * scale,
      L2: shin * scale,
      ankle: ankle * scale,
      legX: legX * scale,
      eyeY: eyeY * scale,
      mouthY: jaw * scale,
      faceZ: face * scale,
      topY: (100 - neck) * scale,
    },
    hips: part('hips', hips),
    torso: part('torso', torso, [0, waist, 0]),
    head: part('head', head),
    eyes: part('eyes', eyes),
    lids: part('lids', lids),
    mouth: part('mouth', mouth),
    voice: grin ? undefined : part('speech', voice),
    brows: null,
    uArmL,
    fArmL,
    uArmR,
    fArmR,
    thighL,
    shinL,
    footL,
    thighR,
    shinR,
    footR,
    eyeAt: [0, eyeY * scale, 0],
    mouthAt: [0, jaw * scale, lipZ * scale],
    browAt: [0, (eyeY + 6.71) * scale, 0],
    gait: bing || joey ? 2.07 : 1.87,
    stride: 0.902,
    energy: mum ? 0.891 : 1.029,
    headScale: 1,
    armOut: flop ? 0.42 : koala ? 0.306 : 0.289,
    armFwd: 0,
    hunch: 0,
    seed: (hash32(id) % 1000) / 1000,
    hq: true,
    tools: true,
    chains: [],
  };
}
