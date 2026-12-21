import { type Ctx, doorX } from './common.ts';
import { type C, type Kit, hex, mottle } from './kit.ts';
import { P, plaster, wing } from './parts.ts';

const ivory = hex(0xffedcf),
  mauve = hex(0x91387e),
  plum = hex(0x6d347b),
  iris = hex(0x433464),
  lilac = hex(0xb456be),
  rose = hex(0xf26caf),
  petal = hex(0xffb0d2);
const sides = [-1, 1];

function arch(k: Kit, w: number, base: number, spring: number, z: number, col: C): void {
  const points: [number, number][] = [
    [-w, base],
    [w, base],
  ];
  for (let i = 0; i <= 10; i++) {
    const a = (i * Math.PI) / 10;
    points.push([w * Math.cos(a), spring + w * Math.sin(a)]);
  }
  k.extrude(points, z - 0.052, z, col, 1);
}

function pane(k: Kit, winter: boolean, small = false): void {
  arch(k, 0.442, -0.423, 0.057, 0.038, mauve);
  arch(k, 0.394, -0.373, 0.057, 0.076, ivory);
  arch(k, 0.338, -0.314, 0.051, 0.107, iris);
  k.cbox(0, 0.028, 0.122, 0.038, 0.717, 0.049, ivory);
  k.cbox(0, 0.017, 0.123, 0.698, 0.046, 0.048, ivory);
  for (const s of sides) {
    k.cbox(s * 0.494, -0.132, 0.072, 0.134, 0.52, 0.079, lilac);
    for (let j = 0; j < 4; j++) k.cbox(s * 0.497, -0.278 + j * 0.098, 0.119, 0.103, 0.043, 0.036, rose);
    k.with('glow', () =>
      k.tri([s * 0.313, 0.104, 0.139], [s * 0.178, 0.281, 0.139], [s * 0.092, 0.052, 0.139], hex(0x839de8)),
    );
    k.blob(s * 0.252, -0.234, 0.134, 0.079, 0.216, 0.05, petal, 7, 3, 0);
  }
  k.cbox(0, -0.39, 0.116, 0.928, 0.102, 0.2, ivory);
  k.cbox(0, -0.431, 0.096, 0.747, 0.071, 0.146, mauve);
  if (small) return;
  k.cbox(0, -0.352, 0.192, 0.604, 0.176, 0.186, mauve);
  for (let i = -2; i <= 2; i++) {
    k.blob(0.131 * i, -0.25 + 0.023 * (i % 2), 0.202, 0.089, 0.091, 0.084, i % 2 ? rose : ivory, 6, 3, 0);
  }
  if (winter) k.blob(0, -0.229, 0.244, 0.392, 0.085, 0.098, P.snow, 10, 4, 0.07);
}
function ear(k: Kit, s: number, winter: boolean): void {
  // Rounded ear edges rise through the two slopes at the ridge.
  const edge = [
    [-0.652, 0],
    [-0.447, 0.574],
    [-0.177, 0.956],
    [0.246, 1.302],
    [0.361, 1.289],
    [0.479, 1.133],
    [0.612, 0.671],
    [0.642, 0],
  ];
  k.at(1.473 * s, 4.654, -0.133, s * 0.181, () => {
    const pts = edge.map(([x, y]) => [s * x!, y!] as const);
    if (s === 1) pts.reverse();
    k.extrude(pts, -0.203, 0.231, mottle(plum, 32, 0.147));
    k.extrude(
      pts.map(([x, y]) => [x * 0.749, y * 0.838 + 0.052]),
      0.219,
      0.244,
      rose,
    );
    k.extrude(
      pts.map(([x, y]) => [x * 0.561, y * 0.681 + 0.097]),
      0.233,
      0.264,
      petal,
    );
    if (winter) k.blob(-s * 0.061, 0.793, 0.226, 0.226, 0.061, 0.105, P.snow, 8, 4, 0.085);
  });
}

/** Three bays, three floors, a dormer and two ears on the purple roof. */
export function dollhouse(c: Ctx): void {
  const { k, w, winter, v } = c,
    dx = doorX('dollhouse', w);
  const pink = [hex(0xe986b4), hex(0xf28ec7), hex(0xeb8baf)][v]!;
  const wall = { fn: plaster(pink, v), kind: 'plaster' as const, frame: false };
  const roof = { base: hex(0x94459c), alt: lilac, tw: 0.438, th: 0.272, kind: 'scallop' as const, snow: c.snow };
  const face = 1.364;
  wing(k, {
    x: 0,
    z: face - 1.51,
    y0: 0.214,
    len: 4.416,
    span: 3.02,
    wallH: 3.921,
    rise: 1.132,
    trim: plum,
    seed: 201 + v,
    wall,
    roof,
    over: 0.188,
  });
  k.cbox(0, 0.12, face - 1.51, 4.59, 0.24, 3.185, plum);
  for (let i = 1; i <= 3; i++) {
    const y = 0.217 + i * 1.278;
    k.cbox(0, y, face - 1.51, 4.554, 0.121, 3.155, mauve);
    k.cbox(0, y + 0.046, face - 1.51, 4.591, 0.071, 3.187, ivory);
  }
  for (const s of sides)
    for (const front of sides) k.cyl(2.157 * s, 0.211, face - 1.51 + front * 1.47, 0.092, 0.092, 3.876, 8, ivory);
  for (const s of sides) {
    ear(k, s, winter);
    k.at(s * 2.209, 0, -0.16, (s * Math.PI) / 2, () => {
      for (let i = 0; i < 3; i++) k.at(0, 0.887 + 1.278 * i, 0, 0, () => pane(k, winter, true));
    });
  }
  for (let i = -1; i <= 1; i++)
    for (let j = 0; j < 3; j++) if (i || j) k.at(i * 1.36, 0.852 + j * 1.277, face, 0, () => pane(k, winter));
  wing(k, {
    x: 0,
    z: 0.993,
    y0: 3.885,
    len: 1.156,
    span: 1.353,
    rot90: true,
    wallH: 1.064,
    rise: 0.533,
    trim: ivory,
    seed: 25,
    wall,
    roof: { ...roof, tw: 0.31, th: 0.18 },
    rake: 0.079,
    over: 0.121,
  });
  k.at(0, 4.397, 1.575, 0, () => pane(k, winter, true));
  k.at(dx, 0, face, 0, () => {
    arch(k, 0.636, 0.103, 0.982, 0.137, plum);
    arch(k, 0.558, 0.134, 0.966, 0.175, ivory);
    arch(k, 0.452, 0.161, 0.98, 0.207, mauve);
    arch(k, 0.324, 0.713, 0.952, 0.239, iris);
    k.cbox(0, 1.02, 0.242, 0.679, 0.048, 0.032, petal);
    k.cbox(0, 0.759, 0.251, 0.051, 1.152, 0.032, petal);
    k.blob(0.279, 0.591, 0.28, 0.065, 0.064, 0.068, P.brass, 8, 4, 0);
    for (const s of sides) {
      k.cyl(s * 0.615, 0.199, 0.253, 0.079, 0.075, 1.185, 8, ivory);
      k.cbox(s * 0.615, 0.285, 0.249, 0.235, 0.238, 0.19, petal);
      k.at(
        s * 0.319,
        1.509,
        0.275,
        0,
        () => k.cbox(0, 0, 0, 0.91, 0.136, 0.545, winter ? P.snow : plum, undefined, 0),
        0,
        -s * 0.328,
      );
      k.blob(s * 0.195, 1.59, 0.534, 0.199, 0.135, 0.083, rose, 9, 5, 0);
    }
    k.blob(0, 1.594, 0.573, 0.13, 0.123, 0.092, petal, 9, 4, 0);
    k.cbox(0, 0.05, 0.315, 1.475, 0.1, 0.596, plum);
    k.cbox(0, 0.137, 0.275, 1.386, 0.099, 0.421, petal, winter ? P.snow : ivory);
  });
}
