import { marking, ovalSurface } from './features.ts';
import { gabbyParts } from './gabby.ts';
import { travellingBear } from './traveller.ts';
import { dollhouseFace } from './dollhouse.ts';
import { panel, profile } from './pattern.ts';
import { MeshBuilder, type V3 } from './kit.ts';
import type { BipedParts, ChainDef, Dims, Part } from './biped.ts';
import { heightFor } from './roster.ts';

const IDS = new Set([
  'hello_kitty',
  'mimmy',
  'kuromi',
  'baku',
  'gabby',
  'pandy',
  'cakey',
  'mercat',
  'dj_catnip',
  'kitty_fairy',
  'paddington',
  'bob',
  'kevin',
  'stuart',
  'minion_d',
  'minion_e',
]);
const WHITE = 0xfff9f5,
  BLACK = 0x211b22,
  PINK = 0xf22f82,
  BLUE = 0x1761b3,
  YELLOW = 0xffd42a;

const hoodFace = ovalSurface(0.145, 0.23, 0.155, 0.115, 0.085);
function jesterHood(b: MeshBuilder) {
  // Join the pale face to the hood along one scalloped seam. Two
  // intersecting ellipsoids leave a ragged edge around the forehead.
  const seam = (u: number) => {
    const a = 2 * Math.PI * u - 0.45 * Math.sin(u * Math.PI * 2),
      f = Math.cos(a);
    const r = 0.982 - Math.max(0, f) * (0.135 + 0.197 * Math.exp(-21 * Math.sin(a) ** 2));
    return [0.23 * r * Math.sin(a), 0.145 + 0.155 * r * f] as const;
  };
  panel(
    b,
    48,
    11,
    WHITE,
    (u, v) => {
      const [x, y] = seam(u),
        px = x * v,
        py = 0.145 + (y - 0.145) * v;
      return [px, py, hoodFace(px, py)];
    },
    true,
  );
  panel(
    b,
    48,
    17,
    0x302c32,
    (u, v) => {
      const [x, y] = seam(u);
      const dx = x / 0.28,
        dy = (y - 0.19) / 0.22,
        r = Math.hypot(dx, dy);
      const angle = Math.asin(r),
        t = angle + (Math.PI - angle) * v;
      const lift = hoodFace(x, y) - 0.17 * Math.cos(angle);
      return [
        (0.28 * dx * Math.sin(t)) / r,
        0.19 + (0.22 * dy * Math.sin(t)) / r,
        0.17 * Math.cos(t) + lift * Math.max(0, 1 - v * 6) ** 2,
      ];
    },
    true,
  );
}

// Keep the eye colours and lashes on the face when viewed side-on.
function storyEyes(id: string, eyes: MeshBuilder, lids: MeshBuilder) {
  const kitty = id === 'hello_kitty' || id === 'mimmy',
    hood = id === 'kuromi';
  const surface = (x: number, y: number) =>
    hood ? hoodFace(x, y) : 0.17 * Math.sqrt(Math.max(0, 1 - (x / 0.28) ** 2 - ((y - 0.19) / 0.22) ** 2));
  for (const side of [-1, 1]) {
    const x = side * (kitty ? 0.119 : 0.09),
      y = kitty ? 0.158 : hood ? 0.153 : 0.19;
    const mark = (ox: number, oy: number, rx: number, ry: number, rise: number, c: number, seg = 16) => {
      panel(
        eyes,
        seg,
        3,
        c,
        (u, v) => {
          const a = u * 2 * Math.PI,
            px = x + ox + rx * v * Math.sin(a),
            py = y + oy + ry * v * Math.cos(a);
          return [px, py, surface(px, py) + rise + 0.0025 * (1 - v * v)];
        },
        true,
      );
    };
    mark(0, 0, hood ? 0.023 : 0.018, kitty ? 0.027 : 0.029, 0.003, BLACK);
    if (hood) {
      // The upper eyelash and arched brow bend around the white hood inset.
      const arc: V3[] = [];
      for (let k = 0; k <= 8; k++) {
        const px = side * (0.055 + k * 0.011),
          py = 0.16 + k * 0.0055;
        arc.push([px, py, surface(px, py) + 0.004]);
      }
      eyes.sweep(arc, [0.002, 0.007, 0.008, 0.009, 0.01, 0.009, 0.008, 0.006, 0.001], BLACK, 7);
      for (let i = 0; i < 3; i++) {
        const x0 = 0.104 + i * 0.01,
          y0 = 0.184 + 0.004 * i;
        eyes.limb(
          [side * x0, y0, surface(x0, y0) + 0.005],
          [side * (x0 + 0.009), y0 + 0.015, surface(x0 + 0.009, y0 + 0.015)],
          0.004,
          0.002,
          BLACK,
          { seg: 5 },
        );
      }
    }
    const w = kitty ? 0.019 : 0.028;
    const lash: V3[] = [];
    for (let i = -4; i <= 4; i++) {
      const px = x + (w * i) / 4,
        py = y - 0.005 + 0.0006 * i * i;
      lash.push([px, py, surface(px, py) + 0.004]);
    }
    lids.sweep(lash, [0.002, 0.003, 0.004, 0.004, 0.004, 0.004, 0.004, 0.003, 0.002], BLACK, 6);
  }
}

// The diamond pattern follows the tapered shell. A small overlap hides the
// join when the lower tail bends, then the paired fins follow a beat later.
function seaTail(hips: MeshBuilder, height: number, part: (b: MeshBuilder, name: string) => Part): ChainDef {
  const taper = new MeshBuilder(),
    fins = new MeshBuilder();
  const teal = 0x4f43a1;
  const top = profile(
    hips,
    [
      [-0.158, 0.065, 0.058],
      [-0.125, 0.091, 0.078],
      [-0.052, 0.137, 0.116],
      [0.01, 0.15, 0.13],
      [0.071, 0.129, 0.111],
      [0.119, 0.062, 0.056],
      [0.13, 0, 0],
    ],
    teal,
    1,
    20,
  );
  const lower = profile(
    taper,
    [
      [-0.122, 0.012, 0.013],
      [-0.099, 0.029, 0.026],
      [-0.049, 0.054, 0.048],
      [-0.012, 0.073, 0.063],
      [0.009, 0.073, 0.059],
      [0.027, 0.046, 0.041],
    ],
    teal,
    1,
    20,
  );
  const joint = 0.136;
  for (let row = 0; row < 8; row++) {
    const upper = row < 5;
    const mid = -(0.005 + row * 0.031) + (upper ? 0 : joint);
    const surface = upper ? top : lower;
    for (let k = 0; k < 10; k++) {
      const angle = ((k + (row % 2) * 0.5) * Math.PI * 2) / 10;
      panel(upper ? hips : taper, 4, 2, [0x35c9be, 0xb679d3, 0x73e9e5, 0x8560c8][(k + 3 * row) % 4]!, (u, v) => {
        const t = 2 * v - 1;
        return surface(mid + t * 0.014, angle + (2 * u - 1) * (0.25 - 0.22 * Math.abs(t)), 0.003);
      });
    }
  }
  for (const side of [-1, 1]) {
    fins.blade([0, 0.004, 0], [side * 0.146, -0.077, 0.005], 0.051, 0.024, 0x8548af, { seg: 12 });
    fins.blade([side * 0.021, -0.014, 0.013], [side * 0.114, -0.064, 0.023], 0.014, 0.006, 0xd688da, { seg: 9 });
  }
  fins.sweep(
    [
      [0, 0.015, 0],
      [0, -0.019, 0],
      [0, -0.052, 0],
      [0, -0.098, 0],
    ],
    [0.025, 0.023, 0.012, 0.002],
    PINK,
    10,
  );
  return {
    name: 'fluke',
    parent: 'hips',
    at: [0, -joint * height, 0],
    segs: [
      { part: part(taper, 'taper'), len: 0.113 * height },
      { part: part(fins, 'fins'), len: 0.098 * height },
    ],
    base: [0.05, 0],
    sway: 0.122,
    stream: 0.16,
    wind: 0,
    freq: 4.3,
    phase: 0.21,
    axis: 0,
    side: 1,
  };
}

export function storyParts(id: string): BipedParts | null {
  if (!IDS.has(id)) return null;
  const H = heightFor(id, 'biped');
  if (id === 'gabby') return gabbyParts(H);
  if (id === 'paddington') return travellingBear(H);
  const width =
    id === 'bob'
      ? 1.424
      : id === 'kevin'
        ? 0.954
        : id === 'minion_e'
          ? 1.454
          : id === 'stuart'
            ? 1.21
            : id === 'minion_d'
              ? 1.15
              : id === 'baku'
                ? 1.126
                : 1;
  const minion = ['bob', 'kevin', 'stuart', 'minion_d', 'minion_e'].includes(id);
  const kitty = id === 'hello_kitty' || id === 'mimmy';
  const girl = id === 'mercat' || id === 'dj_catnip' || id === 'kitty_fairy';
  const panda = id === 'pandy';
  const kuromi = id === 'kuromi';
  const baku = id === 'baku';
  const cake = id === 'cakey';
  const skin = minion
    ? YELLOW
    : baku
      ? 0xba72ca
      : girl
        ? id === 'kitty_fairy'
          ? 0xf68ec1
          : id === 'mercat'
            ? 0x42d9d4
            : 0xb969d0
        : WHITE;
  const shirt = kitty
    ? id === 'mimmy'
      ? PINK
      : 0xef2637
    : minion
      ? YELLOW
      : id === 'dj_catnip'
        ? PINK
        : id === 'kitty_fairy'
          ? 0x75bb48
          : panda
            ? BLACK
            : skin;
  const trousers = kitty
    ? id === 'mimmy'
      ? PINK
      : BLUE
    : minion
      ? BLUE
      : panda
        ? BLACK
        : id === 'dj_catnip'
          ? 0x472a67
          : skin;
  const dollCat = panda || cake || girl;
  const short = kitty || kuromi || baku || panda || cake || minion || id === 'kitty_fairy';
  const slender = id === 'dj_catnip';
  const bodyWidth = id === 'dj_catnip' ? 0.849 : kuromi ? 0.683 : kitty ? 0.859 : panda ? 0.866 : 1;
  const hip = cake ? 0.141 : short ? 0.19 : 0.35,
    l1 = cake ? 0.039 : short ? 0.065 : 0.14,
    l2 = cake ? 0.039 : short ? 0.065 : 0.14,
    ankle = hip - l1 - l2;
  const waist = short ? 0.05 : 0.07,
    neck = cake ? 0.205 : id === 'kevin' ? 0.39 : id === 'bob' ? 0.243 : id === 'minion_e' ? 0.237 : short ? 0.3 : 0.28;
  const single = id === 'stuart';
  const goggle = single ? 0.135 : id === 'bob' ? 0.125 : id === 'minion_e' ? 0.127 : id === 'kevin' ? 0.098 : 0.109;
  const spacing = single ? 0 : goggle / width;
  const dims: Dims = {
    hipY: hip * H,
    L1: l1 * H,
    L2: l2 * H,
    ankle: ankle * H,
    legX: 0.09 * H * width * bodyWidth,
    shX: (cake ? 0.229 : short ? 0.22 : 0.16) * H * width * bodyWidth,
    waistY: waist * H,
    shY: (cake ? 0.149 : id === 'kevin' ? 0.28 : id === 'bob' ? 0.225 : short ? 0.2 : 0.19) * H,
    neckY: neck * H,
    arm1: 0.11 * H,
    arm2: 0.1 * H,
    eyeY: 0.18 * H,
    mouthY: 0.1 * H,
    faceZ: 0.18 * H,
    topY: (kuromi || cake || id === 'kitty_fairy' ? 0.56 : minion ? 0.53 : kitty ? 0.47 : 0.46) * H,
    height: H,
  };
  const headScale = kitty ? 1.23 : kuromi ? 1.25 : panda || cake ? 1.15 : 1;
  const eyeY = minion ? 0.22 : kitty ? 0.158 : kuromi ? 0.153 : baku ? 0.19 : 0.186;
  const lipY = dollCat ? 0.087 : 0.07;
  let slope = { tilt: kuromi ? 0.385 : 0, z: minion ? 0.176 : hoodFace(0, lipY) };

  const part = (b: MeshBuilder, name: string): Part => {
    const g = b.build(`storybook.${id}.${name}`);
    if (name === 'eyes' || name === 'lids') g.translate(0, -eyeY, 0);
    if (name === 'mouth') {
      g.translate(0, -lipY, -slope.z);
      g.rotateX(-slope.tilt);
    }
    const faceWidth =
      (kitty || kuromi) && ['head', 'eyes', 'lids', 'mouth', 'brows'].includes(name) ? 1.12 / headScale : 1;
    const body = name === 'hips' || name === 'torso';
    const hasLimb = /^(?:thigh|shin|foot|arm|fore|upper)/.test(name);
    const factor = body ? bodyWidth : hasLimb ? bodyWidth * 0.74 + 0.26 : 1;
    g.scale(H * width * faceWidth * factor, H, H * (0.37 + 0.63 * factor));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return { matte: g };
  };
  const hips = new MeshBuilder(),
    torso = new MeshBuilder(),
    head = new MeshBuilder(),
    eyes = new MeshBuilder(),
    lids = new MeshBuilder(),
    mouth = new MeshBuilder();
  const chains: ChainDef[] = [];
  if (id === 'mercat') chains.push(seaTail(hips, H, part));
  else if (slender || minion || kitty || kuromi || panda) {
    const waistWidth = minion ? 0.204 : slender ? 0.147 : 0.201;
    const rise = minion ? 0.185 : 0.136;
    profile(
      hips,
      [
        [-(minion ? 0.084 : 0.071), 0, 0],
        [-0.059, waistWidth * 0.721, rise * 0.625],
        [-0.022, waistWidth * 0.962, rise * 0.936],
        [0.017, waistWidth, rise],
        [0.064, waistWidth * 0.996, rise * 0.977],
        [0.084, waistWidth * 0.943, rise * 0.917],
        [0.086, 0, 0],
      ],
      panda ? BLACK : trousers,
      0.857,
      22,
    );
    if (kuromi) torso.ell([0, 0.051, -0.131], [0.042, 0.036, 0.035], WHITE);
  } else if (!cake)
    hips.ell(
      [0, 0, 0],
      [id === 'kitty_fairy' ? 0.17 : short ? 0.21 : 0.15, id === 'kitty_fairy' ? 0.07 : 0.13, 0.13],
      id === 'kitty_fairy' ? 0x68aa43 : trousers,
      {
        seg: 16,
      },
    );
  if (!cake && !minion && !baku) torso.ell([0, 0.12, 0], [short ? 0.22 : 0.15, 0.19, 0.135], shirt, { seg: 18 });
  if (minion) {
    // Fit the denim to the curved body, including the seam and the straps over the shoulders.
    // Carry one smooth surface from the jeans to the crown, even during a nod.
    const dome = id === 'bob' ? 0.2 : 0.25;
    const suit = profile(
      torso,
      [
        [-0.047, 0.178, 0.158],
        [-0.006, 0.205, 0.176],
        [neck + 0.19, 0.205, 0.176],
        ...Array.from({ length: 10 }, (_v, i): [number, number, number] => {
          const a = ((i + 1) * Math.PI) / 20;
          return [neck + 0.19 + dome * Math.sin(a), 0.205 * Math.cos(a), 0.176 * Math.cos(a)];
        }),
      ],
      YELLOW,
      1,
      32,
    );
    const band = (y: number, h: number, colour: number, r: number) =>
      panel(torso, 32, 2, colour, (u, v) => suit(y + h * v, u * Math.PI * 2, r), true);
    band(-0.043, 0.089, BLUE, 0.009);
    band(0.034, 0.012, 0x134c8c, 0.012);
    for (const angle of [0, Math.PI]) {
      panel(torso, 14, 5, BLUE, (u, v) => suit(0.042 + 0.114 * v, angle + (u - 0.5) * 1.427, 0.01));
      for (const d of [-1, 1]) {
        panel(torso, 4, 14, BLUE, (u, v) =>
          suit(0.128 + 0.108 * v, angle + d * (0.574 + v * 1.07) + (u - 0.5) * 0.191, 0.0145),
        );
        torso.ell(suit(0.132, angle + d * 0.571, 0.021), [0.015, 0.016, 0.014], 0xffc54c, { seg: 9 });
      }
    }
    panel(torso, 12, 6, 0x13519b, (u, v) =>
      suit(0.068 + 0.059 * v - Math.cos((u - 0.5) * Math.PI) * 0.014 * (1 - v), (u - 0.5) * 0.562, 0.016),
    );
    torso.limb([-0.053, 0.124, 0.191], [0.053, 0.124, 0.191], 0.0026, 0.0026, 0x6491bb, { seg: 5 });
  }
  if (id === 'mimmy') hips.cyl([0, 0.035, 0], 0.15, 0.23, 0.23, PINK, { seg: 18, scl: [1, 1, 0.8] });
  if (baku) torso.ell([0, 0.16, 0.03], [0.24, 0.26, 0.15], 0xba72ca, { seg: 18 });
  if (baku) torso.ell([0, 0.06, 0.181], [0.16, 0.13, 0.025], 0xe3afe7, { seg: 14 });
  if (id === 'hello_kitty') {
    torso.box([0, 0.07, 0.13], [0.29, 0.16, 0.03], 0.02, BLUE);
    for (const s of [-1, 1]) {
      torso.limb([s * 0.15, 0.23, 0.07], [s * 0.11, 0.12, 0.145], 0.025, 0.025, BLUE, {
        seg: 6,
      });
      torso.ell([s * 0.11, 0.12, 0.16], [0.018, 0.018, 0.01], YELLOW, { seg: 8 });
    }
    torso.cyl([0, 0.019, 0], 0.21, 0.203, 0.071, BLUE, { scl: [1, 1, 0.7], seg: 22 });
    for (const side of [-1, 1])
      torso.limb([side * 0.15, 0.24, -0.08], [side * 0.11, 0.02, -0.13], 0.024, 0.024, BLUE, { seg: 7 });
  }
  if (id === 'mimmy') {
    for (const side of [-1, 1]) {
      torso.ell([side * 0.047, 0.245, 0.11], [0.055, 0.035, 0.022], WHITE, { rot: [0, 0, side * 0.22], seg: 10 });
      torso.ell([side * 0.18, 0.21, 0], [0.065, 0.065, 0.06], 0xf65b97, { seg: 10 });
    }
  }
  if (panda) {
    const tail = [
      [0.14, 0, -0.1],
      [0.22, 0.01, -0.12],
      [0.28, 0.06, -0.12],
      [0.32, 0.12, -0.12],
      [0.33, 0.18, -0.12],
      [0.32, 0.23, -0.12],
    ] as const;
    for (let i = 0; i < tail.length - 1; i++)
      hips.limb(tail[i]!, tail[i + 1]!, 0.042 - i * 0.004, 0.038 - i * 0.004, i % 2 ? WHITE : BLACK, { seg: 9 });
    torso.ell([0, 0.12, 0.105], [0.17, 0.16, 0.05], WHITE, { seg: 16 });
    torso.box([0, 0.1, -0.14], [0.25, 0.23, 0.1], 0.04, PINK);
  }
  if (cake) {
    // Pleats wrap all the way around the cupcake, including underneath the arms.
    panel(
      torso,
      72,
      4,
      0x20cae4,
      (u, v) => {
        const a = 2 * Math.PI * u,
          radius = 0.163 + 0.053 * v + 0.008 * Math.cos(18 * a);
        return [Math.sin(a) * radius, -0.057 + v * 0.22, 0.89 * Math.cos(a) * radius];
      },
      true,
    );
    hips.ell([0, -0.01, 0], [0.161, 0.038, 0.145], 0x20cae4, { seg: 18 });
    torso.ell([0, 0.156, 0], [0.219, 0.072, 0.195], WHITE, { seg: 20 });
    for (let i = 0; i < 14; i++) {
      const a = (2 * Math.PI * i) / 14;
      torso.ell([0.191 * Math.sin(a), 0.155, 0.17 * Math.cos(a)], [0.046, 0.039, 0.046], i % 2 ? 0xff89b9 : 0xffbcd8, {
        seg: 9,
      });
    }
  }
  if (dollCat) slope = dollhouseFace(id, head, eyes, lids, mouth);
  else if (kuromi) jesterHood(head);
  else if (!minion) head.ell([0, 0.19, 0], [short ? 0.28 : 0.2, 0.22, 0.17], skin, { seg: 24 });
  if (kitty)
    for (const s of [-1, 1]) {
      profile(
        head,
        [
          [0.252, 0.106, 0.088, s * 0.156],
          [0.301, 0.097, 0.079, s * 0.163],
          [0.376, 0.077, 0.064, s * 0.18],
          [0.403, 0.05, 0.049, s * 0.201],
          [0.415, 0.026, 0.031, s * 0.211],
          [0.417, 0, 0, s * 0.214],
        ],
        skin,
        1,
        18,
      );
    }
  if (baku)
    for (const s of [-1, 1]) {
      head.ell([s * 0.18, 0.35, -0.01], [0.09, 0.1, 0.06], skin, { seg: 12 });
      head.ell([s * 0.18, 0.35, 0.04], [0.055, 0.06, 0.025], 0xe4a2e4, { seg: 10 });
    }
  if (kuromi) {
    for (const s of [-1, 1]) {
      const ear = profile(
        head,
        [
          [0.265, 0.037, 0.034, s * 0.181],
          [0.301, 0.09, 0.057, s * 0.199],
          [0.334, 0.106, 0.06, s * 0.195],
          [0.411, 0.102, 0.056, s * 0.209],
          [0.481, 0.048, 0.039, s * 0.26],
          [0.511, 0.012, 0.012, s * 0.303],
        ],
        0x26202a,
        0.784,
        16,
      );
      const inset = [0.309, 0.334, 0.411, 0.481, 0.487];
      panel(head, 12, 4, 0x413842, (u, v) => {
        const row = 4 * v,
          i = Math.min(3, Math.floor(row));
        const y = inset[i]! + (row - i) * (inset[i + 1]! - inset[i]!);
        return ear(y, (2 * u - 1) * (0.88 - 0.28 * v ** 4), 0.0024);
      });
      head.ell([s * 0.304, 0.518, 0], [0.034, 0.034, 0.034], 0x302c32, { seg: 12 });
    }
    head.ell([0, 0.335, 0.127], [0.069, 0.05, 0.024], 0xf68dbb, { seg: 20 });
    head.box([0, 0.294, 0.151], [0.055, 0.025, 0.02], 0.006, 0xf68dbb);
    for (const s of [-1, 1]) {
      head.ell([s * 0.023, 0.332, 0.149], [0.009, 0.014, 0.005], BLACK, { seg: 10 });
      head.ell([s * 0.014, 0.294, 0.161], [0.004, 0.006, 0.003], 0xa84170, { seg: 6 });
    }
    torso.ell([0, 0.241, 0], [0.272, 0.045, 0.171], 0x302c32, { seg: 18 });
    for (const d of [-1, 1]) {
      torso.blade([d * 0.019, 0.237, 0.133], [d * 0.14, 0.167, 0.131], 0.086, 0.015, 0x302c32, { seg: 12 });
      torso.ell([d * 0.132, 0.168, 0.132], [0.029, 0.024, 0.024], 0xff9cbb);
    }
  }
  if (kitty) {
    const mirror = id === 'mimmy' ? -1 : 1;
    const bow = id === 'mimmy' ? YELLOW : 0xf12d3b;
    const fold = id === 'mimmy' ? 0xd99508 : 0xa71833;
    for (const s of [-1, 1]) {
      head.ell([mirror * (0.176 + 0.061 * s), 0.35 - 0.032 * s, 0.125], [0.051, 0.069, 0.034], bow, {
        rot: [0, 0, mirror * -0.49],
        seg: 12,
      });
      head.ell([mirror * (0.176 + 0.039 * s), 0.35 - 0.021 * s, 0.153], [0.025, 0.017, 0.008], fold, {
        rot: [0, 0, mirror * -0.49],
        seg: 8,
      });
    }
    head.ell([mirror * 0.176, 0.35, 0.163], [0.042, 0.042, 0.025], fold, { seg: 14 });
    head.ell([mirror * 0.176, 0.35, 0.172], [0.037, 0.037, 0.023], bow, { seg: 14 });
  }
  if (minion) {
    head.ell([0, 0.21, 0], [0.222, 0.054, 0.19], id === 'minion_d' || id === 'minion_e' ? 0x183d69 : BLACK, {
      seg: 16,
    });
    const count = id === 'stuart' ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const x = (i === 0 ? -1 : 1) * spacing,
        r = goggle;
      const edge = id === 'minion_d' || id === 'minion_e' ? 0x1c497c : 0x353136;
      // The band and goggle sockets stay put during a blink.
      head.ell([x, 0.224, 0.159], [(r * 1.067) / width, r * 1.067, 0.055], edge, { seg: 18 });
      head.ell([x, 0.224, 0.186], [r / width, r, 0.043], id === 'minion_e' ? 0x3668a2 : 0xb5b1aa, { seg: 20 });
      head.ell([x, 0.224, 0.205], [(r * 0.846) / width, r * 0.846, 0.028], 0x535060, { seg: 16 });
      eyes.ell([x, 0.224, 0.221], [(r * 0.777) / width, r * 0.777, 0.026], WHITE, { seg: 17 });
      eyes.ell(
        [x, 0.224, 0.245],
        [(r * 0.348) / width, r * 0.348, 0.012],
        id === 'bob' && i === 1 ? 0x69a760 : 0x744734,
        { seg: 14 },
      );
      eyes.ell([x, 0.224, 0.255], [(r * 0.254) / width, r * 0.254, 0.008], BLACK, { seg: 14 });
      eyes.ell([x - (r * 0.11) / width, 0.224 + r * 0.147, 0.262], [0.008 / width, 0.008, 0.005], WHITE, { seg: 8 });
      for (const d of [-1, 1])
        head.ell([x + (d * r * 0.639) / width, 0.224 + r * 0.664, 0.209], [0.009 / width, 0.009, 0.007], 0xfbfae1, {
          seg: 8,
        });
    }
    if (id === 'stuart') {
      head.ell([0, 0.39, -0.02], [0.19, 0.052, 0.14], 0x2c211a, { seg: 14 });
      head.blade([-0.17, 0.4, 0.07], [0.12, 0.46, 0.05], 0.06, 0.055, 0x3b291e, { seg: 10 });
      head.blade([-0.13, 0.4, 0.12], [0.16, 0.38, 0.1], 0.037, 0.025, 0x39271c, { seg: 9 });
    } else if (id === 'minion_d') {
      head.ell([0, 0.41, -0.03], [0.2, 0.1, 0.15], 0x52321f, { seg: 16 });
      head.blade([-0.17, 0.39, 0.1], [0.15, 0.45, 0.08], 0.075, 0.045, 0x77492b, { seg: 10 });
      head.blade([-0.16, 0.43, 0.01], [0.11, 0.5, -0.03], 0.075, 0.045, 0x674028, { seg: 10 });
      head.blade([-0.15, 0.42, -0.08], [0.16, 0.43, -0.1], 0.065, 0.035, 0x70452a, { seg: 10 });
      for (const side of [-1, 1]) head.ell([side * 0.17, 0.37, -0.03], [0.06, 0.09, 0.09], 0x593824, { seg: 10 });
    } else if (id === 'minion_e') {
      head.ell([0, 0.394, -0.019], [0.196, 0.074, 0.151], 0x59351e, { seg: 14 });
      for (const d of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          const y = 0.336 + j * 0.047;
          head.sweep(
            [
              [d * 0.119, y - 0.037, 0.011],
              [d * 0.19, y, 0.008],
              [d * (0.252 - j * 0.014), y + 0.015, 0],
            ],
            [0.043, 0.034, 0.001],
            0x543322,
            9,
          );
        }
      }
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 0.052;
        head.cone([x, 0.441, 0], 0.046, 0.15 + (i % 3) * 0.026, 0x51341f, { rot: [0, 0, (i - 3) * -0.15], seg: 6 });
        if (i > 0 && i < 6)
          for (const z of [-0.075, 0.075])
            head.cone([x * 0.8, 0.41, z], 0.035, 0.1, 0x624024, { rot: [z * 2, 0, (i - 3) * -0.1], seg: 6 });
      }
    } else
      for (const side of [-1, 0, 1]) {
        const start = id === 'bob' ? 0.378 : 0.423;
        head.sweep(
          [
            [0, start, 0],
            [side * 0.016, start + 0.038, 0],
            [side * 0.039, start + 0.065, -0.01],
            [side * 0.071, start + 0.072, -0.02],
          ],
          [0.009, 0.007, 0.005, 0.002],
          BLACK,
          7,
        );
      }
  } else if (!dollCat) {
    storyEyes(id, eyes, lids);
    if (kitty)
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          head.limb([s * 0.22, 0.113 + i * 0.044, 0.071], [s * 0.339, 0.083 + i * 0.067, 0.077], 0.005, 0.004, BLACK, {
            seg: 4,
          });
    head.ell(
      [0, kuromi ? 0.112 : 0.125, kuromi ? 0.196 : girl ? 0.178 : 0.166],
      [
        kitty ? 0.022 : girl ? 0.012 : kuromi ? 0.019 : 0.032,
        kuromi || girl ? 0.012 : 0.016,
        kitty || kuromi ? 0.009 : 0.018,
      ],
      kitty ? YELLOW : kuromi ? 0xed82a4 : BLACK,
      { seg: 10 },
    );
    if (baku) head.limb([0, 0.13, 0.17], [0, -0.035, 0.21], 0.065, 0.05, 0xd998de, { seg: 12 });
  }
  // Closed eye geometry occupies the same pivot as the open eyes. The rig swaps
  // these meshes at the midpoint of each blink, preserving the goggle and patch.
  const lidCount = minion ? (single ? 1 : 2) : 0;
  for (let i = 0; i < lidCount; i++) {
    const x = (i === 0 ? -1 : 1) * spacing,
      y = 0.22;
    lids.ell([x, y, 0.223], [(goggle * 0.791) / width, goggle * 0.791, 0.024], 0xf9cd33, { seg: 12 });
    const line = BLACK,
      w = 0.05 / width,
      surface = 0.251;
    lids.tube(
      [
        [x - w, y + 0.008, surface],
        [x - w * 0.5, y - 0.006, surface + 0.004],
        [x, y - 0.01, surface + 0.005],
        [x + w * 0.5, y - 0.006, surface + 0.004],
        [x + w, y + 0.008, surface],
      ],
      [0.002, 0.004, 0.004, 0.004, 0.002],
      line,
      { seg: 5, ao: 0 },
    );
  }
  if (minion) {
    // The overalls, cheeks and scalp form a single cylinder. Follow its
    // curvature across even the widest smile and keep the goggles clear.
    const face = (x: number) => 0.176 * Math.sqrt(1 - (x / 0.205) ** 2);
    if (id === 'bob' || single) {
      const path: V3[] = [];
      for (let i = -5; i <= 5; i++) {
        const t = i / 5,
          x = t * 0.066;
        path.push([x, 0.041 + 0.024 * t * t + (single ? 0.009 * t : 0), face(x) + 0.0026]);
      }
      mouth.sweep(path, [0.002, 0.005, 0.005, 0.002], 0x633424, 6);
    } else {
      const wide = id === 'minion_d' ? 0.095 : id === 'kevin' ? 0.086 : 0.069;
      const tall = id === 'kevin' ? 0.068 : id === 'minion_d' ? 0.043 : 0.034;
      const mz = id === 'kevin' ? 0.044 : 0.053;
      marking(mouth, face, 0x492324, 0, mz, wide, tall, 0.0031, 24);
      marking(
        mouth,
        face,
        WHITE,
        0,
        mz + tall * 0.36,
        wide * 0.736,
        tall * (id === 'minion_d' ? 0.383 : 0.181),
        0.0055,
        20,
      );
      marking(mouth, face, 0xf27985, 0, mz - tall * 0.43, wide * 0.42, tall * 0.303, 0.0055);
      if (id === 'minion_d')
        for (const x of [-0.025, 0, 0.025])
          mouth.sweep(
            [
              [x, mz + 0.003, face(x) + 0.0065],
              [x, mz + 0.025, face(x) + 0.0065],
            ],
            [0.00125, 0.00125],
            0x8b7770,
            4,
          );
    }
  } else if (kuromi) {
    const line: V3[] = [];
    for (let i = -4; i <= 4; i++) {
      const t = i / 4,
        x = t * 0.041,
        y = 0.056 + 0.024 * t * t;
      line.push([x, y, hoodFace(x, y) + 0.0022]);
    }
    mouth.sweep(line, [0.002, 0.0046, 0.0048, 0.0046, 0.002], 0x5e3034, 6);
  }
  if (id === 'kitty_fairy')
    for (const s of [-1, 1])
      torso.ell([s * 0.24, 0.18, -0.12], [0.2, 0.13, 0.025], 0xff9fd5, { rot: [0, 0, s * 0.45], seg: 12 });
  if (baku)
    for (const s of [-1, 1]) {
      torso.blade([s * 0.2, 0.16, -0.08], [s * 0.37, 0.25, -0.08], 0.065, 0.03, 0xe0a5ed, { seg: 9 });
      torso.blade([s * 0.23, 0.17, -0.075], [s * 0.36, 0.16, -0.075], 0.052, 0.025, 0xe5b5ef, { seg: 9 });
      torso.blade([s * 0.22, 0.15, -0.07], [s * 0.32, 0.09, -0.07], 0.043, 0.022, 0xdba4e8, { seg: 8 });
    }
  // Character-specific tailoring, painted as geometry so every angle reads.

  if (id === 'dj_catnip') {
    hips.sweep(
      [
        [0.13, 0, -0.1],
        [0.27, 0.04, -0.12],
        [0.33, 0.17, -0.12],
        [0.31, 0.3, -0.11],
        [0.36, 0.37, -0.1],
        [0.41, 0.36, -0.1],
      ],
      [0.034, 0.033, 0.029, 0.026, 0.023, 0.018],
      0xb969d0,
      8,
    );
    hips.tube(
      [
        [0.14, 0, -0.13],
        [0.27, 0.04, -0.15],
        [0.33, 0.17, -0.15],
        [0.31, 0.3, -0.14],
        [0.36, 0.37, -0.13],
      ],
      [0.009, 0.009, 0.008, 0.007, 0.004],
      0xe3a4e9,
      { seg: 6 },
    );
  }
  if (id === 'dj_catnip') {
    torso.box([0, 0.12, 0.135], [0.15, 0.2, 0.025], 0.025, 0xf84b9d);
    torso.limb([0, 0.22, 0.152], [0, 0.025, 0.152], 0.006, 0.006, 0xf8c0de, { seg: 5 });
    for (const side of [-1, 1]) {
      torso.box([side * 0.1, 0.07, 0.12], [0.075, 0.065, 0.035], 0.012, 0xf773b4);
      torso.limb([side * 0.036, 0.246, 0.158], [side * 0.049, 0.152, 0.164], 0.005, 0.004, 0xffb3d5, { seg: 7 });
      torso.ell([side * 0.049, 0.152, 0.164], [0.011, 0.015, 0.011], 0xef8db6, { seg: 7 });
    }
  }
  if (id === 'kitty_fairy') {
    hips.cyl([0, -0.005, 0], 0.17, 0.21, 0.13, 0x64aa42, { seg: 14, scl: [1, 1, 0.75] });
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      torso.ell([Math.cos(a) * 0.021, 0.18 + Math.sin(a) * 0.021, 0.134], [0.016, 0.016, 0.008], 0xffeafa, { seg: 7 });
    }
    torso.ell([0, 0.18, 0.145], [0.012, 0.012, 0.006], 0xf4d83d, { seg: 7 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        hips.blade(
          [side * (0.03 + i * 0.045), 0.04, 0.12],
          [side * (0.08 + i * 0.055), -0.08, 0.11],
          0.045,
          0.014,
          i === 1 ? 0xb2db69 : 0x86c653,
          { seg: 7 },
        );
      torso.blade([side * 0.03, 0.1, 0.14], [side * 0.14, -0.02, 0.12], 0.045, 0.015, 0xa5d86d, { seg: 7 });
      torso.ell([side * 0.24, 0.06, -0.11], [0.13, 0.06, 0.02], 0xffb2dc, { rot: [0, 0, -side * 0.35], seg: 12 });
      torso.tube(
        [
          [side * 0.15, 0.15, -0.09],
          [side * 0.25, 0.2, -0.09],
          [side * 0.34, 0.25, -0.09],
        ],
        [0.003, 0.004, 0.002],
        0xe66caa,
        { seg: 5 },
      );
      torso.tube(
        [
          [side * 0.17, 0.13, -0.09],
          [side * 0.27, 0.13, -0.09],
          [side * 0.37, 0.15, -0.09],
        ],
        [0.003, 0.004, 0.002],
        0xe66caa,
        { seg: 5 },
      );
      torso.tube(
        [
          [side * 0.17, 0.09, -0.085],
          [side * 0.25, 0.07, -0.085],
          [side * 0.32, 0.04, -0.085],
        ],
        [0.003, 0.004, 0.002],
        0xe66caa,
        { seg: 5 },
      );
      head.limb([side * 0.1, 0.4, 0], [side * 0.13, 0.51, 0], 0.006, 0.004, 0x548e42, { seg: 5 });
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5;
        head.ell([side * 0.13 + Math.cos(a) * 0.023, 0.51 + Math.sin(a) * 0.023, 0], [0.016, 0.016, 0.012], 0xffaed2, {
          seg: 7,
        });
      }
      head.ell([side * 0.13, 0.51, 0.012], [0.012, 0.012, 0.009], YELLOW, { seg: 7 });
      head.blade([side * 0.11, 0.44, 0], [side * 0.16, 0.46, 0], 0.015, 0.008, 0x70ad4a, { seg: 6 });
    }
  }
  if (panda) {
    torso.box([0, 0.11, -0.195], [0.2, 0.15, 0.03], 0.025, 0xe92780);
    torso.box([0, 0.1, -0.214], [0.08, 0.06, 0.015], 0.008, 0x922050);
    for (const side of [-1, 1]) {
      torso.limb([side * 0.13, 0.25, -0.06], [side * 0.16, 0.06, -0.08], 0.018, 0.018, PINK, { seg: 6 });
    }
  }
  if (id === 'mercat') {
    for (const side of [-1, 1]) {
      torso.limb([side * 0.1, 0.2, 0.11], [side * 0.13, 0.28, 0.06], 0.009, 0.009, 0xf873bc, { seg: 6 });
      torso.ell([side * 0.08, 0.16, 0.13], [0.05, 0.04, 0.012], 0x8ff2e2, { seg: 10 });
      torso.star([side * 0.08, 0.16, 0.145], 0.022, 0.005, 0xf873bc, { points: 4 });
      head.ell([side * 0.18, 0.02, 0.03], [0.018, 0.023, 0.012], 0xfed765, { seg: 8 });
    }
    torso.ell([0, 0.19, 0.136], [0.018, 0.018, 0.028], 0xffde6a, { seg: 9 });
    torso.star([0, 0.19, 0.163], 0.025, 0.008, 0xffdf60);
  }
  if (kuromi) {
    hips.tube(
      [
        [0.11, 0, -0.08],
        [0.23, -0.01, -0.12],
        [0.29, 0.07, -0.13],
      ],
      [0.018, 0.014, 0.008],
      0x302c32,
      { seg: 6 },
    );
    hips.cone([0.3, 0.08, -0.13], 0.04, 0.08, 0x302c32, { rot: [0, 0, -0.6], seg: 6 });
    for (const side of [-1, 1]) {
      torso.ell([side * 0.21, 0.16, -0.07], [0.028, 0.028, 0.022], 0xee8fb5, { seg: 8 });
    }
  }
  if (baku) {
    for (const side of [-1, 1]) {
      head.ell([side * 0.15, 0.11, 0.135], [0.042, 0.028, 0.012], 0xf197d9, { seg: 10 });
      for (let i = 0; i < 3; i++)
        torso.ell([side * (0.22 + i * 0.025), 0.17 + i * 0.018, -0.1], [0.04, 0.035, 0.022], 0xe0a5ed, { seg: 8 });
    }
    head.ell([0, -0.035, 0.25], [0.035, 0.035, 0.02], 0xe2a8e6, { seg: 10 });
    for (const side of [-1, 1]) head.ell([side * 0.015, -0.035, 0.268], [0.005, 0.008, 0.004], 0x6e356d, { seg: 6 });
  }
  if (minion) {
    for (const side of [-1, 1]) {
      head.ell([side * 0.205, 0.22, 0], [0.022, 0.032, 0.03], 0x7b858b, { seg: 8 });
    }
  }
  const arms = (s: number) => {
    const u = new MeshBuilder(),
      f = new MeshBuilder();
    const ac = panda ? BLACK : shirt,
      hand = panda || (minion && id !== 'minion_e') ? BLACK : skin;
    u.limb([-s * (short ? 0.038 : 0.028), 0.003, 0], [s * 0.006, -0.11, 0], 0.055, 0.045, ac, { seg: 10 });
    f.limb([0, 0, 0], [s * 0.015, -0.08, 0], 0.045, 0.04, id === 'kitty_fairy' ? skin : ac, { seg: 10 });
    f.ell([s * 0.015, -0.1, 0], [0.05, 0.05, 0.05], hand, { seg: 10 });
    if ((minion && id !== 'minion_e') || panda) {
      for (let i = -1; i <= 1; i++) f.ell([i * 0.022, -0.125, 0.026], [0.018, 0.024, 0.02], BLACK, { seg: 7 });
      f.ell([-s * 0.036, -0.085, 0.015], [0.022, 0.028, 0.025], BLACK, { seg: 8 });
    }
    if (girl) f.ell([-s * 0.025, -0.09, 0.025], [0.017, 0.025, 0.02], hand, { rot: [0, 0, s * 0.45], seg: 8 });
    return [part(u, `arm${s}`), part(f, `hand${s}`)] as const;
  };
  const legs = (s: number) => {
    const t = new MeshBuilder(),
      sh = new MeshBuilder(),
      ft = new MeshBuilder();
    if (id !== 'mercat') {
      t.limb([0, 0, 0], [0, -l1, 0], 0.06, 0.055, trousers, { seg: 10 });
      sh.limb([0, 0, 0], [0, -l2, 0], 0.055, 0.05, trousers, { seg: 10 });
      if (id === 'dj_catnip') {
        for (const [i, colour] of [0x44bae4, 0xffef68, 0xf053aa].entries())
          sh.cyl([0, -l2 * 0.48 - i * 0.018, 0], 0.058, 0.058, 0.018, colour, { seg: 12 });
      }
      ft.ell(
        [0, -ankle / 2, 0.035],
        [0.07, ankle / 2, 0.1],
        panda || (minion && id !== 'minion_e') ? BLACK : girl ? 0xf13981 : skin,
        { seg: 12 },
      );
      if (baku)
        for (const x of [-0.035, 0, 0.035])
          ft.ell([x, -ankle * 0.45, 0.12], [0.012, 0.012, 0.014], 0xf4d5ed, { seg: 7 });
      if ((minion && id !== 'minion_e') || panda)
        ft.ell([0, -ankle * 0.88, 0.035], [0.068, ankle * 0.12, 0.09], 0x18151a, { seg: 12 });
      if (id === 'dj_catnip') {
        ft.box([0, -ankle * 0.78, 0.05], [0.14, ankle * 0.35, 0.17], 0.01, WHITE);
        for (const z of [0.03, 0.055, 0.08])
          ft.limb([-0.035, -ankle * 0.22, z], [0.035, -ankle * 0.22, z], 0.004, 0.004, WHITE, { seg: 4 });
      }
    }
    return id === 'mercat'
      ? ([{}, {}, null] as const)
      : ([part(t, `thigh${s}`), part(sh, `shin${s}`), part(ft, `foot${s}`)] as const);
  };
  const [uArmL, fArmL] = arms(1),
    [uArmR, fArmR] = arms(-1),
    [thighL, shinL, footL] = legs(1),
    [thighR, shinR, footR] = legs(-1);
  return {
    dims,
    hips: part(hips, 'hips'),
    torso: part(torso, 'torso'),
    head: part(head, 'head'),
    eyes: part(eyes, 'eyes'),
    lids: part(lids, 'lids'),
    mouth: kitty || baku ? null : part(mouth, 'mouth'),
    speech: { tilt: slope.tilt, rest: minion ? 0.75 : 0.89, open: minion ? 1.22 : 1.11, stretch: 0.24 },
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
    chains,
    eyeAt: [0, eyeY * H, 0],
    mouthAt: [0, lipY * H, slope.z * H],
    browAt: [0, 0, 0],
    gait: 1.8,
    stride: 0.8,
    energy: 1,
    headScale,
    singleBody: minion,
    wideWave: !minion,
    armFwd: 0,
    hunch: 0,
    seed: 0.3,
    hq: true,
    armOut: minion ? 0.264 : 0.195,
    tools: true,
  };
}
