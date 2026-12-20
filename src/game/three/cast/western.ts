// Brims and stitched clothing from the two western turnarounds.
import type { MeshBuilder, V3 } from './kit.ts';

const straw = 0xf7bd2a,
  cream = 0xfff4ce,
  amber = 0xaf501a;
export function westernHat(b: MeshBuilder, s: number, red: boolean) {
  const point = (x: number, y: number, z: number): V3 => [s * x, s * y, s * z];
  const felt = red ? 0xda3027 : 0x91481e,
    dark = red ? 0x971820 : 0x53280e;
  const rim = red ? 0xffd18b : 0xbf6528;
  const seam = red ? 0xffecc0 : 0x642b0f;
  const start = b.pos.length;
  // A single curved sheet with rolled edges on top and bottom.
  const profile: [number, number][] = [
    [0.118, 0.292],
    [0.207, 0.289],
    [0.245, 0.288],
    [0.257, 0.296],
    [0.249, 0.307],
    [0.217, 0.31],
    [0.149, 0.312],
    [0.14, 0.323],
    [0.129, 0.387],
    [0.113, 0.409],
    [0.089, 0.418],
    [0.051, 0.408],
    [0, 0.402],
  ];
  b.lathe(
    point(0, 0, 0),
    profile.map(([r, y]) => [r * s, y * s]),
    felt,
    { seg: 32, scl: [1, 1, 0.793], mot: 0.031 },
  );
  b.lathe(
    point(0, 0, 0),
    [
      [0.146 * s, 0.313 * s],
      [0.144 * s, 0.329 * s],
      [0.139 * s, 0.34 * s],
    ],
    red ? cream : dark,
    { seg: 26, scl: [1, 1, 0.795] },
  );
  b.ring(point(0, 0.297, 0), 0.253 * s, 0.005 * s, rim, { seg: 40, rot: [Math.PI * 0.5, 0, 0], scl: [1, 0.796, 1] });
  for (let i = 0; i < 38; i++) {
    const a = (i * Math.PI) / 19;
    b.limb(
      point(0.235 * Math.cos(a), 0.307, 0.186 * Math.sin(a)),
      point(0.256 * Math.cos(a + 0.048), 0.29, 0.204 * Math.sin(a + 0.048)),
      s * 0.0027,
      s * 0.0026,
      seam,
      { seg: 4, caps: false },
    );
  }
  // Bend the rim up along the sides. Transform its normals by the inverse
  // transpose of the bend so the velvet catches light all round the crown.
  for (let i = start; i < b.pos.length; i += 3) {
    const x = b.pos[i] / s,
      z = b.pos[i + 2] / s;
    const curve = red ? 9.4 : 11.8;
    const tilt = red ? -0.091 : 0.063;
    b.pos[i + 1] += s * (tilt * x + curve * x ** 4 - 0.456 * z * z);
    const ny = b.nor[i + 1];
    const nx = b.nor[i] - (tilt + 4 * curve * x ** 3) * ny,
      nz = b.nor[i + 2] + 0.912 * z * ny;
    const len = Math.hypot(nx, ny, nz) || 1;
    b.nor[i] = nx / len;
    b.nor[i + 1] = ny / len;
    b.nor[i + 2] = nz / len;
  }
}
export function westernHair(b: MeshBuilder, s: number, red: boolean) {
  const p = (x: number, y: number, z: number): V3 => [s * x, s * y, s * z];
  const hair = red ? 0xb6321c : 0x562818,
    gloss = red ? 0xef5425 : 0x75391f;
  b.ell(p(0, 0.216, -0.051), p(0.159, 0.124, 0.102), hair, { seg: 15 });
  b.ell(p(0, 0.269, 0.004), p(0.151, 0.061, 0.111), hair, { seg: 14 });
  for (const side of [-1, 1]) {
    b.ell(p(0.124 * side, 0.217, 0.019), p(0.035, 0.071, 0.065), hair, { seg: 10, rot: [0, 0, -0.22 * side] });
    b.ell(p(0.143 * side, 0.19, -0.009), p(0.021, 0.041, 0.046), gloss, { seg: 9 });
    if (red) {
      for (let j = 0; j < 4; j++) {
        const root = p(side * (0.011 + j * 0.031), 0.273 + j * 0.009, 0.078 - j * 0.021);
        const tip = p(side * (0.105 + j * 0.014), 0.185 - j * 0.008, 0.085 - j * 0.025);
        const bow = p(side * 0.016, 0.005, 0.015);
        b.lock(root, tip, (0.048 - j * 0.004) * s, bow, j % 2 ? hair : gloss, { seg: 8 });
      }
    }
  }
  if (!red) {
    for (let j = 0; j < 5; j++) {
      const x = (j - 2) * 0.046;
      const y = 0.238 + Math.sin(1.58 * j) * 0.006;
      b.ell(p(x, y, 0.053), p(0.048, 0.038, 0.049), hair, { seg: 8, rot: [0, 0, -0.32] });
      b.lock(
        p(x - 0.011, y + 0.022, 0.082),
        p(x + 0.037, y - 0.036, 0.084 - Math.abs(x) * 0.184),
        0.029 * s,
        p(0.008, 0.005, 0.016),
        j % 2 ? hair : gloss,
        { seg: 7 },
      );
    }
  } else {
    // Tuck the plait round the ear and back into the centre parting.
    for (let j = 0; j < 7; j++) {
      const a = (j * Math.PI) / 3.5;
      b.tube(
        [p(0.033 * Math.cos(a), 0.268, -0.114), p(0.108 * Math.cos(a), 0.172, -0.124), p(0.107, 0.156, -0.09)],
        [0.028 * s, 0.033 * s, 0.017 * s],
        j % 2 ? hair : gloss,
        { seg: 6 },
      );
    }
  }
}
export function westernShirt(t: MeshBuilder, s: number, red: boolean) {
  const p = (x: number, y: number, z: number): V3 => [s * x, s * y, s * z];
  const ink = 0x2c1d19;
  const cotton = red ? 0xfffaec : straw;
  // Rounded side seams and a flat front for the buttons and sash.
  t.box(p(0, 0.135, 0), p(0.213, 0.241, 0.172), 0.047 * s, cotton, { mot: 0.014, seg: 3 });
  if (red) {
    for (const d of [-1, 1]) {
      t.box(p(0, 0.219, d * 0.075), p(0.251, 0.069, 0.051), 0.019 * s, straw, { mot: 0.015 });
      for (let i = 0; i < 6; i++) {
        const x = i * 0.036 - 0.09;
        t.tube(
          [p(x - 0.019, 0.213, d * 0.102), p(x, 0.195, d * 0.105), p(x + 0.019, 0.213, d * 0.102)],
          [0.0038 * s, 0.0046 * s, 0.0038 * s],
          amber,
          { seg: 4 },
        );
      }
      for (const side of [-1, 1]) t.ell(p(side * 0.075, 0.186, d * 0.092), p(0.041, 0.016, 0.009), straw, { seg: 9 });
    }
    for (const side of [-1, 1]) {
      t.blade(p(0.071 * side, 0.272, 0.062), p(0.024 * side, 0.203, 0.12), 0.04 * s, 0.012 * s, cream, { seg: 7 });
      t.tube(
        [p(0.011 * side, 0.206, 0.106), p(0.007 * side, 0.164, 0.091), p(0.01 * side, 0.056, 0.088)],
        [0.002 * s, 0.002 * s, 0.002 * s],
        amber,
        { seg: 5 },
      );
    }
    for (const y of [0.084, 0.13, 0.17]) {
      t.ell(p(0, y, 0.092), p(0.011, 0.011, 0.006), amber, { seg: 7 });
      t.ell(p(0, y, 0.096), p(0.008, 0.008, 0.005), cream, { seg: 7 });
    }
  } else {
    for (const side of [-1, 1]) {
      t.tube(
        [
          p(side * 0.081, 0.064, 0.106),
          p(side * 0.041, 0.083, 0.106),
          p(side * 0.038, 0.213, 0.11),
          p(side * 0.068, 0.251, 0.093),
        ],
        [0.004 * s, 0.004 * s, 0.004 * s, 0.004 * s],
        ink,
        { seg: 5 },
      );
    }
    for (const y of [0.089, 0.136, 0.181]) t.ell(p(0, y, 0.103), p(0.009, 0.009, 0.007), cream, { seg: 7 });
    t.star(p(-0.077, 0.186, 0.12), 0.042 * s, 0.008 * s, 0xa4641b, { points: 6 });
    t.star(p(-0.077, 0.186, 0.125), 0.036 * s, 0.008 * s, 0xffda53, { points: 6 });
    t.ell(p(-0.077, 0.186, 0.131), p(0.011, 0.011, 0.005), amber, { seg: 7 });
  }
}
export function westernBelt(b: MeshBuilder, s: number, red: boolean) {
  const p = (x: number, y: number, z: number): V3 => [s * x, s * y, s * z];
  b.box(p(0, 0.049, 0), p(0.262, 0.058, 0.189), 0.018 * s, 0x693316);
  for (const side of [-1, 1]) {
    b.box(p(0.084 * side, 0.052, 0.092), p(0.016, 0.066, 0.012), 0.003 * s, 0x844822);
    b.ell(p(0.064 * side, 0.049, 0.097), p(0.004, 0.004, 0.005), straw, { seg: 6 });
  }
  b.ell(p(0, 0.05, 0.105), p(0.059, 0.042, 0.011), 0xa66020, { seg: 13 });
  b.ell(p(0, 0.05, 0.111), p(0.054, 0.034, 0.013), red ? 0xd6dcea : 0xf3b42e, { seg: 14 });
  b.star(p(0, 0.051, 0.126), 0.027 * s, 0.006 * s, red ? 0x7886a1 : 0xffe592);
}
