// The little white duck in the game's turnaround sheet. Keep the webbed
// feet, folded wings, bill, crest and cheeks separate for the bird rig.
import type { buildBird } from './beasts.ts';
import { MeshBuilder, type V3, hash32 } from './kit.ts';
import { piece } from './pattern.ts';

export function duckParts(): ReturnType<typeof buildBird> {
  const scale = 0.00905;
  const white = 0xfffdf9,
    pearl = 0xe1e4ec,
    cream = 0xfff8e9;
  const orange = 0xff9719,
    honey = 0xffbb24,
    black = 0x2b1722,
    rust = 0xaf4423;
  const fine = { seg: 14, ao: 0.084, mot: 0.012 };
  const at = (x: number, y: number, z: number): V3 => [x * scale, y * scale, z * scale];
  const make = (id: string, draw: (m: MeshBuilder) => void) => {
    const m = new MeshBuilder();
    draw(m);
    return piece(m, 'duck.' + id, scale);
  };
  const wing = (side: number) =>
    make('wing', (b) => {
      b.ell([0, -2, -3], [4.25, 7.3, 11.4], pearl, { ...fine, rot: [0.22, 0, 0] });
      for (let i = 0; i < 3; i++) {
        const y = 2.68 - i * 3.94;
        b.sweep(
          [
            [1.01 * side, y, -0.18],
            [2.11 * side, y - 0.32, -5.91],
            [1.71 * side, y + 1.21, -10.36],
            [1.87 * side, y + 4.91, -15.61 + i * 0.92],
          ],
          [3.51, 3.76, 2.94, 0.15],
          i === 2 ? 0xf4eff4 : white,
          9,
        );
      }
      b.ell([2.2 * side, -0.19, 0.94], [3.71, 5.39, 6.88], white, fine);
    });
  const leg = make('foot', (b) => {
    b.limb([0, 2, 0], [0, -11.69, 0], 1.87, 1.62, orange, fine);
    b.ell([0, -12.37, 1.89], [5.02, 1.56, 5.53], orange, fine);
    for (const d of [-1, 0, 1]) {
      b.limb([0, -12.19, -0.51], [3.91 * d, -12.81, 7.68 - 1.47 * Math.abs(d)], 1.98, 1.1, orange, fine);
      b.ell([3.9 * d, -12.67, 7.61 - 1.47 * Math.abs(d)], [1.38, 1.29, 1.76], honey, fine);
    }
  });
  return {
    body: make('body', (b) => {
      b.ell([0, 0, 0], [13.09, 14.62, 16.9], white, { ...fine, seg: 18 });
      b.ell([0, -1.91, 6.82], [11.52, 12.37, 11.02], cream, fine);
    }),
    neck: make('neck', (b) => {
      b.limb([0, -3.19, 0], [0, 12.01, 2.71], 9.83, 7.65, white, fine);
    }),
    head: make('head', (b) => {
      b.ell([0, 0.61, 0], [16.32, 16.89, 15.62], white, { ...fine, seg: 21 });
      b.ell([0, -4.21, 2.91], [17.46, 11.69, 13.74], white, { ...fine, seg: 18 });
      for (const d of [-1, 1]) {
        b.ell([d * 12.33, -4.56, 5.81], [6.61, 4.01, 6.11], white, fine);
        b.ell([d * 11.45, -4.46, 11.05], [4.19, 3.31, 1.31], cream, { ...fine, rot: [0, d * 0.44, 0] });
        b.sweep(
          [
            [d * 4.19, 9.11, 12.29],
            [d * 6.09, 10.14, 10.92],
            [d * 8.69, 9.41, 9.94],
          ],
          [0.34, 0.64, 0.12],
          black,
          7,
        );
      }
      for (const i of [-1, 0, 1])
        b.sweep(
          [
            [i * 3.1, 13.61, 0.39],
            [i * 3.4, 17.23, -1.21],
            [i * 3.6 + 3.6, 22.28, -4.12],
            [i * 3.68 + 7.8, 24.1 - i * 1.05, -4.41],
          ],
          [3.38, 3.21, 1.66, 0.1],
          white,
          10,
        );
      b.ell([0, -4.04, 17.43], [7.32, 2.99, 6.57], orange, fine);
      b.ell([0, -3.96, 20.33], [7.28, 1.85, 4.39], honey, fine);
      for (const d of [-1, 1]) b.ell([2.21 * d, -1.48, 18.77], [0.73, 0.36, 1.23], rust, fine);
      b.ell([0, -5.78, 18.57], [6.41, 1.21, 5.72], rust, fine);
    }),
    eyes: make('eyes', (b) => {
      for (const d of [-1, 1]) {
        b.ell([6.66 * d, 2.22, 14.19], [2.91, 5.21, 1.77], black, { ...fine, rot: [0, d * 0.39, 0] });
        b.ell([6.35 * d - 0.45, 4.74, 15.49], [0.79, 1.19, 0.73], white, fine);
      }
    }),
    lids: make('blink', (b) => {
      for (const d of [-1, 1])
        b.sweep(
          [
            [4.05 * d, 1.23, 15.24],
            [6.66 * d, 0.05, 14.96],
            [9.26 * d, 1.47, 13.13],
          ],
          [0.47, 0.82, 0.43],
          black,
          7,
        );
    }),
    beakLow: make('bill', (b) => {
      b.ell([0, -0.45, 5.31], [6.44, 4.77, 6.79], orange, fine);
      b.ell([0, 1.71, 5.85], [4.73, 1.61, 5.62], 0xff7560, fine);
    }),
    wingL: wing(1),
    wingR: wing(-1),
    legL: leg,
    legR: leg,
    tail: make('tail', (b) => {
      for (const d of [-1, 0, 1])
        b.sweep(
          [
            [d * 2, 0, 0],
            [d * 3.01, 0.72, -4.7],
            [d * 4.21, 3.84, -9.75],
            [d * 4.62, 7.42, -11.57],
          ],
          [4.71, 4.23, 2.62, 0.23],
          d === 0 ? white : pearl,
          9,
        );
    }),
    legY: 14 * scale,
    legLen: 14 * scale,
    bodyY: 27.27 * scale,
    hipX: 6.58 * scale,
    neckAt: at(0, 9.44, 6.14),
    headAt: at(0, 15.17, 3.94),
    beakAt: at(0, -5.65, 13.85),
    wingAt: at(11.64, 2.47, 0),
    tailAt: at(0, 0.95, -12.18),
    seed: (hash32('duck') % 1000) / 1000,
    height: 76 * scale,
  };
}
