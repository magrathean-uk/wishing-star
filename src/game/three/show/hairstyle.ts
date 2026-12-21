import type { ChainDef } from '../cast/biped.ts';
import { MeshBuilder, TAU, type V3 } from '../cast/kit.ts';
import { panel, piece } from '../cast/pattern.ts';
import type { Singer } from './portrait.ts';

const violet = 0x7652be,
  lavender = 0xb28bf7,
  orchid = 0x593399;
const cherry = 0xb21b58,
  rose = 0xed5883,
  berry = 0x791039;
const midnight = 0x201b32,
  jet = 0x100e20,
  gloss = 0x453655;
const gold = 0xf4b653;

// Gather the hair over the brow, behind the ears and down to the nape.
// An open fringe has a parting. The blunt fringe has a lower hairline.
function cap(b: MeshBuilder, id: Singer) {
  const colour = id === 'mira' ? cherry : id === 'zoey' ? midnight : violet;
  const trim = id === 'mira' ? rose : id === 'zoey' ? gloss : lavender;
  const track = (angle: number, v: number, offset = 0): V3 => {
    const c = Math.cos(angle);
    const front = id === 'mira' ? 0.57 + 0.19 * Math.exp(-((1 - c) ** 2) * 72) : id === 'zoey' ? 0.31 : 0.55;
    const a = Math.asin(Math.min(0.9, Math.max(-0.84, front - 1.34 * (1 - c)))) * (1 - v) + (v * Math.PI) / 2;
    return [
      (80 + offset) * Math.cos(a) * Math.sin(angle),
      102 + (90 + offset) * Math.sin(a),
      -4 + (89 + offset) * Math.cos(a) * c,
    ];
  };
  panel(b, 38, 10, colour, (u, v) => track(TAU * u, v), true);
  panel(b, 38, 2, colour, (u, v) => track(TAU * u, 0, -14 * (1 - v)), true);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.52) * Math.PI) / 9;
      const path: V3[] = [];
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        path.push(track(d * (a + 0.096 * Math.sin(Math.PI * t)), t, 0));
      }
      b.sweep(path, [1.85, 5.19, 4.62, 3.7, 2.25, 0.27], colour, 6);
      if (i % 2 === 0)
        b.sweep(
          path.map(([x, y, z], k) => [x * 1.043, y + (k > 0 ? 3 : 0), z * 1.052]),
          [0.3, 1.4, 1.92, 0.92, 0.51, 0.1],
          trim,
          4,
        );
    }
  }
}
function buns(head: MeshBuilder) {
  for (const d of [-1, 1]) {
    head.ell([d * 71, 74, -53], [33, 32, 37], jet, { seg: 13 });
    for (let j = 0; j < 4; j++) {
      head.ell(
        [d * (72 + j), 55 + j * 12, -53],
        [24 + 6 * Math.sin(j * 0.95), 15, 30 + 4 * Math.sin(j)],
        j % 2 ? midnight : jet,
        { seg: 10, rot: [-0.14, d * 0.29, d * 0.26] },
      );
    }
    head.sweep(
      [
        [d * 61, 133, 45],
        [d * 72, 106, 33],
        [d * 70, 72, 28],
        [d * 78, 40, 29],
        [d * 72, 26, 34],
      ],
      [10, 11, 5.1, 3.22, 0.1],
      midnight,
      8,
    );
    head.sweep(
      [
        [d * 62, 145, 45],
        [d * 69, 104, 47],
        [d * 70, 62, 29],
      ],
      [0.3, 2, 0.1],
      gloss,
      5,
    );
  }
  for (let i = -5; i <= 5; i++) {
    const x = i * 10.1;
    const length = 119 + ((i + 7) % 3) * 1.89 + (0.09 * x * x) / 20;
    const z = 85 - 0.008 * x * x;
    head.sweep(
      [
        [x * 0.46, 179, 34],
        [x * 0.76, 162, z - 14],
        [x * 0.95, 134, z],
        [x, length, z - 1],
        [x, length - 1, z - 7],
      ],
      [5, 11, 8.54, 5.28, 0.12],
      i % 2 === 0 ? midnight : jet,
      7,
    );
    if (i % 2 === 0)
      head.sweep(
        [
          [x * 0.74, 165, z - 6],
          [x * 0.95, 139, z + 8],
          [x, length, z + 4],
        ],
        [0.6, 1.34, 0.2],
        gloss,
        4,
      );
  }
}

function plait(head: MeshBuilder, s: number): ChainDef {
  // Sweep up into a raised, rolled quiff, then weave three strands over
  // one another. Each section ends at the same phase as the following one.
  for (const d of [-1, 1]) {
    head.sweep(
      [
        [d * 10, 149, 62],
        [d * 17, 152, 70],
        [d * 27, 178, 55],
        [d * 29, 188, 2],
        [d * 18, 174, -51],
        [d * 7, 146, -87],
      ],
      [1.6, 8, 20, 21, 20, 10],
      violet,
      10,
    );
    head.sweep(
      [
        [d * 12, 149, 74],
        [d * 28, 192, 49],
        [d * 24, 205, 6],
        [d * 19, 180, -50],
      ],
      [1.68, 5.46, 3.95, 1],
      lavender,
      6,
    );
    for (let i = 0; i < 3; i++) {
      head.sweep(
        [
          [d * (72 - 4 * i), 83 + 15 * i, 18 + 6 * i],
          [d * (65 - 9 * i), 139 + 13 * i, 6 + 9 * i],
          [d * 34, 176, -47],
          [d * 7, 148, -89],
        ],
        [3, 10.8, 12, 2],
        i % 2 === 0 ? violet : orchid,
        8,
      );
    }
  }
  head.sweep(
    [
      [0, 141, 58],
      [0, 157, 71],
      [0, 182, 62],
      [0, 201, 21],
      [0, 186, -24],
      [0, 163, -77],
      [0, 136, -98],
    ],
    [0.23, 14, 26, 23, 24, 23, 20],
    violet,
    12,
  );
  head.sweep(
    [
      [-6, 151, 78],
      [-9, 193, 83],
      [2, 222, 22],
      [7, 207, -24],
      [9, 176, -61],
    ],
    [1, 4.65, 5.54, 4.42, 0.5],
    lavender,
    7,
  );
  head.ell([0, 133, -92], [26, 22, 27], orchid, { seg: 10 });
  head.cyl([0, 124, -97], 29, 27, 13, gold, { seg: 14 });
  const segs = [];
  for (let i = 0; i < 3; i++) {
    const hair = new MeshBuilder();
    const n = 188;
    const width = (t: number) => 1 - (0.67 * (i + t)) / 3;
    for (let j = 0; j < 3; j++) {
      const pts: V3[] = [],
        radii: number[] = [];
      for (let k = 0; k <= 12; k++) {
        const u = k / 12;
        const phi = TAU * (u + j / 3);
        pts.push([23 * Math.sin(phi) * width(u), -u * n, 12 * Math.sin(2 * phi) * width(u)]);
        radii.push(19 * width(u));
      }
      hair.sweep(pts, radii, [violet, 0x9664d9, orchid][j]!, 7);
    }
    if (i === 2) {
      hair.cyl([0, -n, 0], 13, 11, 16, gold, { seg: 10 });
      hair.sweep(
        [
          [0, -n, 0],
          [4, -n - 27, 0],
          [1, -n - 44, -5],
          [-8, -n - 58, -12],
        ],
        [7, 11, 5, 0.23],
        violet,
        8,
      );
    }
    segs.push({ part: piece(hair, 'rumi.braid' + i, s), len: n * s });
  }
  return {
    name: 'plait',
    parent: 'head',
    at: [0, 121 * s, -97 * s],
    segs,
    base: [0.096, 0.105],
    stream: 0.091,
    sway: 0.046,
    wind: 0.018,
    freq: 3.07,
    phase: 0.12,
    axis: 2,
    side: 1,
  };
}

function tails(head: MeshBuilder, d: number, s: number): ChainDef {
  head.sweep(
    [
      [d * 2, 159, 53],
      [d * 27, 154, 70],
      [d * 56, 127, 65],
      [d * 65, 76, 46],
      [d * 59, 37, 42],
      [d * 64, 7, 40],
    ],
    [4.2, 10.1, 8.5, 5.9, 3.42, 0.23],
    cherry,
    9,
  );
  head.sweep(
    [
      [d * 5, 164, 63],
      [d * 30, 162, 77],
      [d * 57, 125, 73],
      [d * 64, 86, 56],
    ],
    [0.33, 2.34, 1.83, 0.13],
    rose,
    6,
  );
  head.ell([d * 57, 155, -48], [23, 21, 24], berry, { seg: 10 });
  head.sweep(
    [
      [d * 52, 147, -49],
      [d * 70, 163, -56],
      [d * 86, 151, -69],
      [d * 88, 120, -84],
    ],
    [12, 22, 21, 15],
    cherry,
    10,
  );
  head.cyl([d * 83, 136, -78], 21, 24, 9, gold, { seg: 12, rot: [-0.72, 0, d * 0.15] });
  const hair = new MeshBuilder();
  for (let j = 0; j < 4; j++) {
    const x = d * (j - 1.5) * 18;
    const points: V3[] = [
      [x * 0.2, 8, 0],
      [x * 0.67, -52, -17],
      [x - d * 17, -145, -17],
      [x * 1.23 - d * 24, -263, -23],
      [x * 1.36 - d * 17, -356, -29],
      [x + d * 15, -422 + j * 14, -44],
      [x * 0.71 + d * 42, -446 + j * 11, -72],
    ];
    hair.sweep(points, [12, 21, 21, 20, 20, 12, 0.6], j % 2 ? cherry : berry, 9);
    if (j > 0)
      hair.sweep(
        points.map(([x, y, z]) => [x, y, z + 18]),
        [0.5, 2.6, 3.6, 2.86, 3.22, 0.5, 0.12],
        rose,
        5,
      );
  }
  return {
    name: d > 0 ? 'tailL' : 'tailR',
    parent: 'head',
    at: [d * 84 * s, 130 * s, -82 * s],
    segs: [{ part: piece(hair, 'mira.locks', s), len: 436 * s }],
    base: [0.13, 0.037 * d],
    stream: 0.19,
    sway: 0.08,
    wind: 0.034,
    freq: 3.4,
    phase: 1.1 * d,
    axis: 2,
    side: d,
  };
}

export function hairstyle(id: Singer, head: MeshBuilder, s: number): ChainDef[] {
  cap(head, id);
  if (id === 'zoey') {
    buns(head);
    return [];
  }
  if (id === 'mira') return [-1, 1].map((d) => tails(head, d, s));
  return [plait(head, s)];
}
