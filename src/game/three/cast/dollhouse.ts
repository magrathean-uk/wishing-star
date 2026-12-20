// Curve the face markings around the head so they stay attached in side
// views. All details share the head, eye or blink mesh of the existing rig.
import type { MeshBuilder, V3 } from './kit.ts';
import { panel } from './pattern.ts';

const milk = 0xfffbf6,
  ink = 0x251b32,
  rose = 0xe85490;
const sweets = [0xff79aa, 0xffd656, 0x51d3f8, 0xbb92f7];

export function dollhouseFace(id: string, head: MeshBuilder, eyes: MeshBuilder, lids: MeshBuilder, mouth: MeshBuilder) {
  const paws = id === 'pandy',
    cake = id === 'cakey',
    fairy = id === 'kitty_fairy',
    dj = id === 'dj_catnip',
    sea = id === 'mercat';
  const colour = sea ? 0x81eddf : dj ? 0xbb90e5 : fairy ? 0xffabd1 : milk;
  const w = cake ? 0.31 : paws ? 0.266 : dj ? 0.236 : 0.247,
    h = cake ? 0.205 : paws ? 0.24 : 0.218;
  const z = paws ? 0.207 : 0.192,
    cy = 0.184;
  const taper = dj ? 0.015 : cake ? 0.26 : paws ? 0.16 : 0.087;
  const radius = (n: number) => Math.sqrt(Math.max(0.00001, 1 - n * n)) * (1 - taper * n);
  const depth = (x: number, y: number) => z * Math.sqrt(Math.max(0.001, radius((y - cy) / h) ** 2 - (x / w) ** 2));
  panel(
    head,
    32,
    19,
    colour,
    (u, v) => {
      const a = u * Math.PI * 2,
        n = Math.sin((v - 0.5) * 3.138),
        r = radius(n);
      return [Math.sin(a) * r * w, cy + n * h, Math.cos(a) * r * z];
    },
    true,
  );

  for (const side of [-1, 1]) {
    // Soft triangular ears, with the pink inset sewn to the front.
    const outside = paws && side > 0 ? ink : dj ? 0xea256c : colour;
    const x = w * 0.618 * side;
    const tip = cy + h + (paws ? 0.066 : fairy ? 0.079 : 0.038);
    for (const inset of [false, true]) {
      const base = cy + h * (inset ? 0.59 : 0.47);
      const front = inset ? 0.065 : 0.006;
      const r = inset ? 0.049 : 0.088;
      head.sweep(
        [
          [x, base, front],
          [x + side * 0.011, base + 0.037, front + 0.003],
          [x + side * 0.038, tip - 0.035, front - 0.003],
          [x + side * 0.041, tip - (inset ? 0.025 : 0), front - 0.012],
        ],
        [r, r * 0.91, r * 0.42, 0.004],
        inset ? (sea ? 0x37b8c6 : dj ? 0xc71b69 : 0xf6a1bc) : outside,
        12,
      );
    }
  }
  const ry = cake ? 0.035 : sea ? 0.064 : dj ? 0.039 : fairy ? 0.043 : 0.056;
  const rx = ry * (sea ? 1 : 0.87);
  for (const side of [-1, 1]) {
    const cx = side * w * (cake ? 0.59 : dj ? 0.456 : 0.482),
      y = cy + (cake ? 0.005 : 0.002);
    const dome = (x: number, j: number) => 0.012 * Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((j - y) / ry) ** 2);
    function spot(b: MeshBuilder, x: number, j: number, dx: number, dy: number, lift: number, c: number) {
      panel(
        b,
        18,
        4,
        c,
        (u, t) => {
          const a = u * Math.PI * 2;
          const xx = x + Math.sin(a) * dx * t,
            yy = j + Math.cos(a) * dy * t;
          return [xx, yy, depth(xx, yy) + lift + (b === eyes ? dome(xx, yy) : 0)];
        },
        true,
      );
    }
    const tint = sea ? 0x305b9b : dj ? 0x78a643 : fairy ? 0x266f64 : 0x37243b;
    if (paws) spot(head, cx, y, 0.077, 0.089, 0.004, 0x2a2230);
    if (!paws && !dj) spot(head, cx + side * 0.023, y - ry - 0.018, 0.035, 0.017, 0.003, cake ? 0xff91ac : 0xfa98bc);
    const lift = paws ? 0.008 : 0.004;
    spot(eyes, cx, y, rx + 0.005, ry + 0.006, lift, milk);
    spot(eyes, cx, y + 0.002, rx, ry, lift + 0.003, tint);
    spot(eyes, cx - side * 0.003, y + 0.006, rx * 0.874, ry * 0.89, lift + 0.006, 0x151225);
    spot(eyes, cx - 0.009, y + ry * 0.466, rx * 0.267, ry * 0.248, lift + 0.009, 0xffffff);
    spot(eyes, cx + 0.012, y - ry * 0.39, 0.0045, 0.0045, lift + 0.011, 0xfffbfb);
    // A hidden eye and its closed lid both follow the same facial curve.
    const blink: V3[] = [];
    for (let k = -3; k <= 3; k++) {
      const x = cx + k * rx * 0.3,
        j = y - 0.009 + k * k * 0.002;
      blink.push([x, j, depth(x, j) + lift + 0.004]);
    }
    lids.sweep(blink, [0.001, 0.003, 0.004, 0.005, 0.004, 0.003, 0.001], paws ? milk : ink, 6);
    if (sea || fairy || cake) {
      for (let i = 0; i < 2; i++) {
        const x = cx + side * rx * (0.74 + 0.12 * i),
          j = y + ry * (0.64 - i * 0.29);
        const tip = x + side * (0.015 + i * 0.006);
        eyes.sweep(
          [
            [x, j, depth(x, j) + lift + 0.006],
            [x + side * 0.01, j + 0.008, depth(x, j) + lift + 0.004],
            [tip, j + 0.021 - i * 0.005, depth(x, j) + lift],
          ],
          [0.0038, 0.0031, 0.0006],
          ink,
          6,
        );
      }
    }
    if (paws || cake)
      for (let k = -1; k <= 1; k++) {
        const x = w * 0.86 * side,
          j = cy - 0.047 + k * 0.032;
        head.sweep(
          [
            [x, j, depth(x, j) - 0.007],
            [x + side * 0.056, j + 0.009 * k, depth(x, j) - 0.019],
            [x + side * 0.103, j + 0.023 * k, depth(x, j) - 0.023],
          ],
          cake ? [0.005, 0.007, 0.004] : [0.003, 0.0027, 0.0012],
          cake ? sweets[k + 1]! : ink,
          6,
        );
      }
  }
  const nose = cy - (sea ? 0.048 : 0.053);
  head.ell([0, nose, depth(0, nose) + 0.004], [dj ? 0.015 : 0.022, 0.014, 0.012], paws || dj ? 0x382238 : rose, {
    seg: 12,
  });
  head.ell([-0.006, nose + 0.004, depth(0, nose) + 0.015], [0.004, 0.003, 0.002], milk, { seg: 6 });
  // Match the open smile to the mouth pivot. The rig adds the jaw motion.
  const span = dj ? 0.114 : cake ? 0.058 : 0.047;
  const line: V3[] = [];
  for (let i = -10; i <= 10; i++) {
    const a = i / 10;
    const x = span * a,
      y = 0.096 + 0.026 * a * a - 0.017 * Math.sin(Math.PI * Math.abs(a));
    line.push([x, y, depth(x, 0.07 + 0.72 * (y - 0.07)) + 0.008]);
  }
  mouth.sweep(
    line,
    line.map((_, i) => (i === 0 || i === 20 ? 0.0015 : 0.0041)),
    ink,
    6,
  );
  if (cake || paws || sea) {
    mouth.ell([0, 0.071, depth(0, 0.07) + 0.003], [0.031, 0.033, 0.013], 0x6e243c, { seg: 14 });
    mouth.ell([0, 0.055, depth(0, 0.07) + 0.014], [0.019, 0.014, 0.004], 0xff8da6, { seg: 11 });
  }

  if (cake) {
    // A soft swirl with sprinkles resting on the icing.
    const path: V3[] = [],
      sizes: number[] = [];
    for (let i = 0; i <= 46; i++) {
      const t = i / 46,
        a = (t * 4.4 - 0.5) * Math.PI,
        r = 0.159 * (1 - t);
      path.push([r * Math.cos(a), 0.324 + 0.162 * t + 0.034 * t ** 8, 0.006 + r * Math.sin(a) * 0.77]);
      sizes.push(0.067 * (1 - 0.5 * t) * (1 - t ** 9) + 0.002);
    }
    head.sweep(path, sizes, 0xff83b5, 10);
    for (let i = 1; i < 43; i += 3) {
      const [x, y, b] = path[i]!,
        a = Math.atan2(b, x),
        r = sizes[i]!;
      head.ell(
        [x + Math.cos(a) * r * 0.82, y + r * 0.54, b + Math.sin(a) * r * 0.82],
        [0.021, 0.007, 0.007],
        sweets[i % 4]!,
        { seg: 8, rot: [0, -a + 1.57, i % 2 ? 0.62 : -0.62] },
      );
    }
  } else if (fairy) {
    for (const side of [-1, 1]) {
      head.sweep(
        [
          [side * 0.044, 0.36, 0],
          [side * 0.056, 0.43, 0],
          [side * 0.079, 0.483, 0],
          [side * 0.117, 0.503, 0],
        ],
        [0.006, 0.005, 0.004, 0.004],
        0x88ac42,
        7,
      );
      head.ell([side * 0.117, 0.503, 0], [0.022, 0.025, 0.022], milk, { seg: 10 });
    }
  } else if (dj) {
    // The hood's rim and drawstrings frame the face, including its sides.
    head.ell([0, cy, -0.041], [0.279, 0.257, 0.214], 0xeb236b, { seg: 23 });
    const rim: V3[] = [];
    for (let i = 0; i <= 36; i++) {
      const a = (Math.PI * 2 * i) / 36;
      rim.push([0.218 * Math.sin(a), cy + 0.201 * Math.cos(a), 0.06]);
    }
    head.sweep(
      rim,
      rim.map(() => 0.024),
      0xfe468f,
      8,
    );
    for (let i = -2; i <= 2; i++)
      head.ell([0.059 * i, 0.366 - 0.009 * i * i, 0.09], [0.039, 0.043, 0.027], 0x954fbb, { seg: 10 });
  } else if (sea) {
    // Scalloped fringe and short, swept-back locks on the star side.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = s * (0.137 + 0.024 * i);
        head.sweep(
          [
            [x * 0.87, 0.35, -0.078],
            [x, 0.22, -0.099],
            [x * 1.13, 0.031, -0.086],
            [x * 1.21, -0.065, -0.108],
            [x * 1.01, -0.135, -0.144],
          ],
          [0.062, 0.074, 0.063, 0.042, 0.004],
          i === 1 ? 0x297cb6 : 0xbb419e,
          10,
        );
      }
    }
    for (let j = 0; j < 4; j++) {
      for (let i = -3 + j; i <= 3; i++) {
        const x = 0.038 * i + 0.013 * j,
          y = 0.39 - 0.029 * j - 0.38 * x * x;
        head.ell([x, y, depth(x, y)], [0.035, 0.034, 0.023], [0x355baa, 0x269ea9, 0x694ba5][(i + j + 3) % 3]!, {
          seg: 10,
          rot: [-0.78, 0.24 * i, -0.17],
        });
      }
    }
    head.star([-0.117, 0.338, 0.142], 0.077, 0.016, 0xfc4fa4);
    head.ell([-0.117, 0.338, 0.163], [0.015, 0.015, 0.009], 0xffbd72, { seg: 9 });
  }
}
