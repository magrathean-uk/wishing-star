// Stage portraits are in the same drawing units as the costumes. The chin
// rests on the neck pivot. Paint the expression on the curved surface so it
// stays attached through a blink, a turn or a close-up from the front row.
import { Color } from 'three';
import { lipJoint, marking, section, type Surface } from '../cast/features.ts';
import { MeshBuilder, TAU, type V3 } from '../cast/kit.ts';
import { panel, piece, type Ring } from '../cast/pattern.ts';
import type { Song } from '../../../core/concert.ts';
import { hairstyle } from './hairstyle.ts';

export type Singer = Song['lead'];
export const pearl = 0xfff7fe,
  aqua = 0x80e9fc,
  gold = 0xfabe5a;
const ink = 0x231328,
  brow = 0x54213c;

function skinForm(id: Singer, b: MeshBuilder, skin: number): Surface {
  const soft = id === 'zoey' ? 1.049 : id === 'mira' ? 0.909 : 1;
  const rows: Ring[] = [
    [-1, 0, 0, 0, 30],
    [1, 10, 17, 0, 29],
    [6, 20 * soft, 30, 0, 24],
    [12, 30 * soft, 40, 0, 18],
    [19, 40 * soft, 49, 0, 14],
    [25, 46 * soft, 56, 0, 11],
    [31, 51 * soft, 60, 0, 10],
    [35, 54 * soft, 63, 0, 8],
    [39, 57 * soft, 66, 0, 6],
    [45, 61 * soft, 69, 0, 4],
    [49, 64 * soft, 71, 0, 3],
    [53, 66 * soft, 73, 0, 2],
    [57, 68 * soft, 74, 0, 1],
    [62, 70 * soft, 75.5],
    [68, 71 * (0.46 + soft * 0.54), 76],
    [75, 72 * (0.6 + soft * 0.4), 77],
    [83, 72 * (0.75 + soft * 0.25), 77],
    [95, 73, 78],
    [110, 73, 78],
    [126, 70, 75],
    [141, 64, 68],
    [156, 54, 58],
    [168, 40, 45],
    [176, 25, 28],
    [180, 12, 14],
    [181, 0, 0],
  ];
  const shape = (x: number, y: number) => {
    const eye = Math.abs(x) - 31;
    return (
      8.1 * Math.exp(-((x / 8) ** 2 + ((y - 52) / 6) ** 2)) +
      6.6 * Math.exp(-((x / 7) ** 2 + ((y - 64) / 16) ** 2)) +
      3.4 * Math.exp(-(((Math.abs(x) - 8) / 5) ** 2 + ((y - 50) / 4) ** 2)) +
      2.3 * Math.exp(-(((eye - 9) / 20) ** 2 + ((y - 60) / 16) ** 2)) -
      3.4 * Math.exp(-((eye / 19) ** 2 + ((y - 85) / 12) ** 2)) +
      2.5 * Math.exp(-((x / 17) ** 2 + ((y - 31) / 8) ** 2))
    );
  };
  const start = b.pos.length;
  panel(
    b,
    54,
    rows.length - 1,
    skin,
    (u, v) => {
      const j = v * (rows.length - 1),
        k = Math.min(rows.length - 2, Math.floor(j));
      const y = rows[k]![0] * (1 - (j - k)) + rows[k + 1]![0] * (j - k);
      const r = section(rows, y),
        a = TAU * u - 0.65 * Math.sin(TAU * u),
        c = Math.cos(a),
        x = r.rx * Math.sin(a);
      return [x, y, r.z + r.rz * c + (c > 0 ? shape(x, y) : 0)];
    },
    true,
  );
  const blush = new Color(0xe75c78).toArray(),
    mauve = new Color(0x9d426c).toArray();
  for (let i = start; i < b.pos.length; i += 3) {
    if (b.pos[i + 2]! < 24) continue;
    const x = Math.abs(b.pos[i]!),
      y = b.pos[i + 1]!;
    const cheek =
      0.365 * Math.exp(-(((x - 46) / 19) ** 2 + ((y - 60) / 11) ** 2)) +
      0.24 * Math.exp(-((x / 12) ** 2 + ((y - 52) / 6.5) ** 2));
    const makeup = 0.44 * Math.exp(-(((x - 36) / 21) ** 2 + ((y - 94) / 9) ** 2));
    for (let j = 0; j < 3; j++)
      b.col[i + j] = b.col[i + j]! * (1 - cheek - makeup) + blush[j]! * cheek + mauve[j]! * makeup;
  }
  return (x, y) => {
    const r = section(rows, y);
    return r.z + r.rz * Math.sqrt(Math.max(0, 1 - (x / r.rx) ** 2)) + shape(x, y);
  };
}

function expression(id: Singer, skin: Surface, b: MeshBuilder, eyes: MeshBuilder, lids: MeshBuilder, s: number) {
  const zoey = id === 'zoey',
    mira = id === 'mira';
  const dot = { seg: 7, mot: 0, ao: 0.05 };
  for (const d of [-1, 1]) {
    const centre = 32,
      y0 = 83,
      w = mira ? 19 : 20.9,
      h = mira ? 9.74 : zoey ? 12.7 : 10.85;
    const x0 = d * centre;
    const angle = mira ? 3.35 : zoey ? 0.52 : 1.56;
    const surface = (x: number, y: number) => {
      const u = (d * x - centre) / w,
        v = (y - y0 - angle * u) / h;
      return skin(x, y) + 1.13 + 4.2 * Math.max(0, 1 - u * u - v * v * 0.86);
    };
    // Almond outline with a lifted outer corner, cropped iris and two glints.
    const line = (u: number) => y0 + angle * u;
    const roof = (u: number) => line(u) + h * Math.max(0, 1 - u * u) ** 0.72;
    const edge = (u: number) => line(u) - 0.84 * h * Math.max(0, 1 - u * u) ** 0.79;
    panel(eyes, 21, 8, pearl, (u, v) => {
      const k = (u * 2 - 1) * d,
        x = x0 + w * k * d,
        y = edge(k) * (1 - v) + roof(k) * v;
      return [x, y, surface(x, y)];
    });
    const iris = x0 - d * 1.6;
    const oval = (r: number, colour: number, z: number) => {
      panel(eyes, 14, 6, colour, (u, v) => {
        const width = (u * 2 - 1) * r,
          x = iris + width,
          R = Math.sqrt(Math.max(0, r * r - width * width));
        const k = ((x - x0) * d) / w;
        const y = (1 - v) * Math.max(edge(k) + 0.27, y0 + 2.1 - R) + v * Math.min(roof(k) - 0.27, y0 + 2.1 + R);
        return [x, y, surface(x, y) + z];
      });
    };
    oval(h * 0.965, ink, 0.53);
    oval(h * 0.862, zoey ? 0x6a3740 : mira ? 0x7b303f : 0x583356, 1.01);
    oval(h * 0.626, 0x1e1223, 1.53);
    const gloss = (x: number, y: number, r: number) =>
      eyes.ell([x, y, surface(x, y) + 1.86], [r, r, 0.98], 0xfffeff, dot);
    gloss(iris - 3.5, y0 + 5.6, 2.41);
    gloss(iris + 3.9, y0 - 2.1, 1.1);
    const ribbon = (
      dst: MeshBuilder,
      colour: number,
      ends: number[],
      curve: (u: number) => number,
      depth: Surface,
      thickness: (u: number) => number,
    ) => {
      panel(dst, 21, 2, colour, (u, v) => {
        const k = d < 0 ? 1 - u : u;
        const x = d * (ends[0]! * (1 - k) + ends[1]! * k),
          y = curve(k) + v * thickness(k);
        return [x, y, depth(x, y)];
      });
    };
    ribbon(
      eyes,
      ink,
      [centre - w, centre + w + 7],
      (u) => (u < 0.858 ? roof(u / 0.429 - 1) - 1 : line(1) + 38 * (u - 0.858) - 1),
      (x, y) => surface(x, y) + 1.16,
      (u) => 0.6 + 4.17 * Math.sin(Math.PI * u ** 1.92) ** 0.63,
    );
    ribbon(
      lids,
      ink,
      [centre - w, centre + w + 4],
      (u) => y0 + 5.1 * (u - 0.5) - 6 * Math.sin(u * Math.PI),
      (x, y) => skin(x, y) + 1.26,
      (u) => 0.34 + 3.1 * Math.sin(Math.PI * u),
    );
    ribbon(
      b,
      id === 'zoey' ? 0x3e2030 : brow,
      [11, mira ? 57 : 54],
      (u) => 106 + (mira ? 4 : 3) * Math.sin(u * Math.PI) - (zoey ? 6 : mira ? 1 : 3) * u,
      (x, y) => skin(x, y) + 1.31,
      (u) => (mira ? 4.5 : 6.3) * (1 - u ** 2.7) * Math.min(1, 0.28 + u * 12),
    );
    if (zoey)
      for (const [x, y] of [
        [42, 65],
        [49, 67],
        [53, 61],
        [36, 62],
      ])
        marking(b, skin, 0xffdec9, d * x!, y!, 1.1, 1, 0.93, 7);
    marking(b, skin, 0xb36165, d * 6.6, 49.5, 2.1, 1.0, 1.21, 9);
  }
  const lipY = 32,
    lip = lipJoint(skin, lipY, 3, s);
  const mouth = new MeshBuilder();
  const lipWidth = zoey ? 18 : mira ? 19 : 21;
  function paint(dst: MeshBuilder, c: number, z: number, top: (u: number) => number, low: (u: number) => number) {
    panel(dst, 24, 4, c, (u, v) => {
      const t = u * 2 - 1,
        x = lipWidth * t,
        y = lipY + 3.95 * t * t + v * top(t) + (1 - v) * low(t);
      const bevel = Math.min(1, (1 - t * t) * 8, v * 7, (1 - v) * 7);
      return [x, y, skin(x, y) + z * bevel - 0.23 * (1 - bevel)];
    });
  }
  paint(
    mouth,
    0xb52b58,
    1.44,
    (u) => (4.72 + 1.27 * Math.sin(Math.PI * Math.abs(u) * 1.7)) * (1 - u * u),
    (u) => -2.87 * (1 - u * u),
  );
  paint(
    mouth,
    0xeb627d,
    1.56,
    (u) => 1.33 * (1 - u * u),
    (u) => -5.6 * (1 - u * u),
  );
  paint(
    mouth,
    0x70203b,
    2.01,
    (u) => 1.4 * (1 - u * u),
    (u) => -2.71 * (1 - u * u),
  );
  paint(
    mouth,
    0xfff3e9,
    2.49,
    (u) => 1.08 * (1 - u * u),
    (u) => -0.37 * (1 - u * u),
  );
  return {
    mouth: lip.part(mouth, id + '.smile'),
    mouthAt: lip.at,
    speech: { tilt: lip.tilt, rest: 0.86, open: 1.54, stretch: 0.32 },
  };
}

export function* portrait(id: Singer, skin: number, s: number) {
  const head = new MeshBuilder(),
    eyes = new MeshBuilder(),
    lids = new MeshBuilder();
  const surface = skinForm(id, head, skin);
  yield;
  const mouth = expression(id, surface, head, eyes, lids, s);
  for (const d of [-1, 1]) {
    const at: V3 = [d * 73, 63, 1];
    head.ell(at, [10.1, 16, 7.4], skin, { seg: 10, rot: [0.17, 0, -0.27 * d] });
    head.ell([d * 76, 63, 6], [5.5, 9, 2.2], 0xd5777c, { seg: 8 });
    head.ell([d * 72, 51, 7], [3.5, 3.8, 3.5], gold, { seg: 8 });
    if (id === 'zoey') head.ring([d * 73, 34, 7], 16, 1.89, gold, { rot: [0, d * 0.72, 0], seg: 18 });
    else {
      head.ring([d * 78, 73, 1], 7.69, 1.54, gold, { rot: [0.77, 0, 0] });
      if (id === 'rumi') {
        head.sweep(
          [
            [d * 72, 51, 7],
            [d * 75, 32, 7],
            [d * 75, 8, 7],
          ],
          [1.4, 1.75, 0.2],
          gold,
          5,
        );
        head.ell([d * 74, 34, 7], [2.13, 4, 2.2], aqua, { seg: 6 });
      } else head.ell([d * 78, 78, 7], [3, 4, 3], aqua, { seg: 7 });
    }
  }
  // Earset microphones keep both hands free for the cases and choreography.
  head.sweep(
    [
      [74, 60, 3],
      [72, 51, 22],
      [63, 42, 34],
      [46, 34, 51],
      [29, 32, 65],
    ],
    [1.73, 1.13, 1, 1, 1],
    0x582948,
    6,
  );
  head.ell([28, 32, 66], [4.25, 3.32, 3.27], 0x391832, { seg: 8 });
  yield;
  const chains = hairstyle(id, head, s);
  yield;
  return {
    ...mouth,
    chains,
    head: piece(head, id + '.stageHead', s),
    eyes: piece(eyes, id + '.eyes', s, [0, 83, 0]),
    lids: piece(lids, id + '.blink', s, [0, 83, 0]),
    eyeAt: [0, 83 * s, 0] as V3,
    brows: null,
    browAt: [0, 0, 0] as V3,
  };
}
