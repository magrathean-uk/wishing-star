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

function travellingHat(head: MeshBuilder) {
  // A soft brim, folded down at the sides and turned up over the eyes.
  const brim = (u: number, v: number): V3 => {
    const a = 2 * Math.PI * u,
      wave = Math.cos(2 * a + 0.35);
    const r = 0.161 + v * (0.129 + 0.007 * Math.sin(3 * a));
    const lift = 0.032 * wave + 0.009 * Math.cos(3 * a) + 0.021 * Math.cos(a);
    return [r * Math.sin(a) - 0.008, 0.344 - 0.059 * v + v * v * lift, 0.89 * r * Math.cos(a) - 0.01];
  };
  panel(head, 48, 6, 0xd23826, (u, v) => brim(u, 1 - v), true);
  panel(
    head,
    48,
    4,
    0x99211c,
    (u, v) => {
      const [x, y, z] = brim(u, v);
      return [x, y - 0.009, z];
    },
    true,
  );
  panel(
    head,
    48,
    2,
    0xe34126,
    (u, v) => {
      const [x, y, z] = brim(u, 1);
      return [x, y - 0.009 + 0.009 * v, z];
    },
    true,
  );
  profile(
    head,
    [
      [0.321, 0.188, 0.174],
      [0.349, 0.191, 0.173],
      [0.371, 0.18, 0.164, -0.005],
      [0.45, 0.166, 0.151, -0.012],
      [0.488, 0.155, 0.143, -0.01],
      [0.505, 0.136, 0.127, -0.006],
      [0.507, 0.087, 0.079],
      [0.496, 0, 0],
    ],
    0xc93222,
    0.94,
    30,
  );
  profile(
    head,
    [
      [0.339, 0.192, 0.176],
      [0.344, 0.195, 0.178],
      [0.352, 0.192, 0.175],
    ],
    0xa9221c,
    1,
    30,
  );
}

// Keep the eye colours and lashes on the face when viewed side-on.
function gabbyEye(head: MeshBuilder, eyes: MeshBuilder, lids: MeshBuilder, s: number) {
  const x = s * 0.085,
    y = 0.19;
  const surface = (u: number, v: number) =>
    Math.max(
      0.17 * Math.sqrt(Math.max(0, 1 - (u / 0.2) ** 2 - ((v - 0.19) / 0.22) ** 2)),
      0.055 + 0.13 * Math.sqrt(Math.max(0, 1 - (u / 0.17) ** 2 - ((v - 0.19) / 0.18) ** 2)),
    );
  const spot = (cx: number, cy: number, w: number, h: number, lift: number, col: number, seg = 20) => {
    panel(
      eyes,
      seg,
      seg === 20 ? 4 : 2,
      col,
      (u, v) => {
        const a = u * 2 * Math.PI,
          px = cx + w * v * Math.sin(a),
          py = cy + h * v * Math.cos(a);
        const bulge = 0.009 * Math.max(0, 1 - ((px - x) / 0.049) ** 2 - ((py - y) / 0.051) ** 2);
        return [px, py, surface(px, py) + bulge + lift];
      },
      true,
    );
  };
  spot(x, y, 0.043, 0.048, 0.002, WHITE);
  const cx = x - s * 0.005;
  spot(cx, y - 0.003, 0.032, 0.039, 0.004, 0x773e24);
  spot(cx, y - 0.001, 0.024, 0.032, 0.006, 0x291b21);
  spot(cx - 0.009, y + 0.013, 0.008, 0.009, 0.008, WHITE, 10);
  spot(cx + 0.009, y - 0.014, 0.003, 0.003, 0.008, 0xffe9ca, 8);
  const stroke = (b: MeshBuilder, w: number, y0: number, dy: number, colour: number) => {
    const path: V3[] = [],
      size: number[] = [];
    for (let i = -6; i <= 6; i++) {
      const t = i / 6,
        px = x + w * t,
        py = y0 + dy * (1 - t * t);
      path.push([px, py, surface(px, py) + 0.0035]);
      size.push(0.002 + 0.0035 * (1 - t * t));
    }
    b.sweep(path, size, colour, 6);
  };
  stroke(head, 0.041, 0.246, 0.013, 0x4b2923);
  stroke(lids, 0.034, 0.196, -0.015, 0x382228);
}

function storyEyes(id: string, head: MeshBuilder, eyes: MeshBuilder, lids: MeshBuilder) {
  if (id === 'gabby') {
    for (const side of [-1, 1]) gabbyEye(head, eyes, lids, side);
    return;
  }
  const kitty = id === 'hello_kitty' || id === 'mimmy',
    hood = id === 'kuromi',
    bear = id === 'paddington';
  const surface = (x: number, y: number) =>
    hood
      ? 0.085 + 0.115 * Math.sqrt(Math.max(0, 1 - (x / 0.23) ** 2 - ((y - 0.145) / 0.155) ** 2))
      : 0.17 * Math.sqrt(Math.max(0, 1 - (x / (bear ? 0.2 : 0.28)) ** 2 - ((y - 0.19) / 0.22) ** 2));
  for (const side of [-1, 1]) {
    const x = side * (kitty ? 0.119 : bear ? 0.077 : 0.09),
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
    if (bear) {
      mark(0, 0, 0.025, 0.029, 0.002, 0xf5d8a3);
      mark(0, 0, 0.021, 0.026, 0.005, 0x331f17);
      mark(-0.005, 0.009, 0.006, 0.006, 0.009, WHITE, 8);
    } else {
      mark(0, 0, hood ? 0.023 : 0.018, kitty ? 0.027 : 0.029, 0.003, BLACK);
    }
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
              : id === 'paddington'
                ? 1.126
                : id === 'baku'
                  ? 1.126
                  : 1;
  const minion = ['bob', 'kevin', 'stuart', 'minion_d', 'minion_e'].includes(id);
  const kitty = id === 'hello_kitty' || id === 'mimmy';
  const girl = id === 'gabby' || id === 'mercat' || id === 'dj_catnip' || id === 'kitty_fairy';
  const bear = id === 'paddington';
  const panda = id === 'pandy';
  const kuromi = id === 'kuromi';
  const baku = id === 'baku';
  const cake = id === 'cakey';
  const skin = minion
    ? YELLOW
    : bear
      ? 0xb97831
      : baku
        ? 0xba72ca
        : girl
          ? id === 'gabby'
            ? 0xd89063
            : id === 'kitty_fairy'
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
      : bear
        ? 0x174b80
        : id === 'gabby'
          ? PINK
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
      : bear
        ? 0xb97831
        : panda
          ? BLACK
          : id === 'gabby'
            ? 0x2461a1
            : id === 'dj_catnip'
              ? 0x472a67
              : skin;
  const dollCat = panda || cake || (girl && id !== 'gabby');
  const short = kitty || kuromi || baku || panda || cake || minion || id === 'kitty_fairy';
  const slender = id === 'gabby' || id === 'dj_catnip';
  const bodyWidth =
    id === 'gabby' ? 0.76 : id === 'dj_catnip' ? 0.849 : kuromi ? 0.683 : kitty ? 0.859 : panda ? 0.866 : 1;
  const hip = cake ? 0.141 : short ? 0.19 : bear ? 0.26 : id === 'gabby' ? 0.39 : 0.35,
    l1 = cake ? 0.039 : short ? 0.065 : bear ? 0.095 : id === 'gabby' ? 0.16 : 0.14,
    l2 = cake ? 0.039 : short ? 0.065 : bear ? 0.095 : id === 'gabby' ? 0.16 : 0.14,
    ankle = hip - l1 - l2;
  const waist = short ? 0.05 : 0.07,
    neck = cake
      ? 0.205
      : id === 'kevin'
        ? 0.39
        : id === 'bob'
          ? 0.243
          : id === 'minion_e'
            ? 0.237
            : short
              ? 0.3
              : id === 'gabby'
                ? 0.26
                : 0.28;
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
    topY:
      (kuromi || cake || id === 'kitty_fairy'
        ? 0.56
        : bear || minion
          ? 0.53
          : id === 'gabby'
            ? 0.5
            : kitty
              ? 0.47
              : 0.46) * H,
    height: H,
  };
  const headScale = kitty ? 1.23 : kuromi ? 1.25 : panda || cake ? 1.15 : 1;
  const part = (b: MeshBuilder, name: string): Part => {
    const g = b.build(`storybook.${id}.${name}`);
    if (name === 'eyes' || name === 'lids') g.translate(0, -0.2, 0);
    if (name === 'mouth') {
      g.translate(0, -0.07, 0);
      g.scale(minion && id !== 'minion_d' ? 1.32 : 1, minion ? (single ? 1.21 : 2.19) : 1.8, 1);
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
      bear ? 0x174b80 : id === 'kitty_fairy' ? 0x68aa43 : trousers,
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
  if (bear) {
    hips.cyl([0, -0.045, 0], 0.16, 0.19, 0.2, 0x174b80, { seg: 16, scl: [1, 1, 0.82] });
    torso.ell([0, 0.16, -0.1], [0.15, 0.1, 0.07], 0x123a67);
    torso.ell([0, 0.24, 0.02], [0.17, 0.045, 0.13], 0x225c8b, { seg: 16 });
    for (const side of [-1, 1]) {
      hips.box([side * 0.09, -0.045, 0.14], [0.085, 0.1, 0.02], 0.012, 0x205a8d);
      hips.box([side * 0.09, 0.005, 0.153], [0.09, 0.03, 0.015], 0.008, 0x2b6d9e);
      hips.ell([side * 0.09, -0.005, 0.164], [0.008, 0.008, 0.006], 0xd9b679, { seg: 6 });
      for (let i = 0; i < 5; i++) {
        const y = -0.085 + i * 0.018;
        hips.limb([side * 0.05, y, 0.155], [side * 0.05, y + 0.009, 0.155], 0.0015, 0.0015, 0x8cb4cd, { seg: 4 });
        hips.limb([side * 0.13, y, 0.14], [side * 0.13, y + 0.009, 0.14], 0.0015, 0.0015, 0x8cb4cd, { seg: 4 });
      }
    }
    hips.limb([0, -0.12, 0.158], [0, 0.06, 0.13], 0.004, 0.004, 0x15375b, { seg: 5 });
    // Three wooden toggles fasten the coat. A cord holds the luggage tag.
    for (const y of [0.026, 0.096, 0.166]) {
      const z = 0.143 - 0.005 * ((y - 0.11) / 0.1) ** 2;
      for (const side of [-1, 1]) {
        torso.ell([0.078 * side, y, z - 0.017], [0.026, 0.022, 0.009], 0x723c24, { rot: [0, side * 0.4, 0], seg: 9 });
        torso.limb([0.07 * side, y, z - 0.011], [0.012 * side, y, z + 0.007], 0.006, 0.005, 0x613420, { seg: 6 });
      }
      torso.limb([-0.013, y - 0.026, z + 0.008], [-0.002, y + 0.025, z + 0.011], 0.012, 0.014, 0xf6c785, { seg: 10 });
      torso.limb([-0.014, y, z + 0.01], [0.024, y, z + 0.008], 0.005, 0.005, 0x834828, { seg: 6 });
    }
    torso.limb([-0.012, 0.242, 0.124], [0.078, 0.164, 0.154], 0.003, 0.003, 0xe5c992, { seg: 5 });
    torso.box([0.082, 0.125, 0.16], [0.078, 0.097, 0.014], 0.008, 0xf9dfac, { rot: [0, 0, 0.14] });
    torso.ell([0.078, 0.164, 0.17], [0.008, 0.008, 0.004], 0xa1673f, { seg: 7 });
    for (const y of [0.107, 0.118, 0.129])
      torso.limb([0.058, y, 0.169], [0.105, y + 0.006, 0.169], 0.001, 0.001, 0xad7a4e, { seg: 4 });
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
  if (id === 'gabby') {
    torso.box([0, 0.13, 0.13], [0.08, 0.2, 0.018], 0.01, 0xfff6ea);
    for (let y = 0.06; y < 0.23; y += 0.045) torso.box([0, y, 0.145], [0.08, 0.018, 0.01], 0, 0x333245);
  }
  if (dollCat) dollhouseFace(id, head, eyes, lids, mouth);
  else if (!minion) head.ell([0, 0.19, 0], [short ? 0.28 : 0.2, 0.22, 0.17], kuromi ? 0x302c32 : skin, { seg: 20 });
  if (kuromi) head.ell([0, 0.145, 0.085], [0.23, 0.155, 0.115], WHITE, { seg: 18 });
  if (id === 'gabby') {
    head.ell([0, 0.19, 0.055], [0.17, 0.18, 0.13], skin, { seg: 20 });
    head.ell([0, 0.208, -0.073], [0.217, 0.239, 0.171], 0x50281f, { seg: 20 });
    // Loose waves form one continuous hairline, including behind the ears.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 7) * 1.89 - 0.44,
          x = s * 0.207 * Math.cos(a),
          z = -0.031 - 0.166 * Math.sin(a);
        const path: V3[] = [],
          size: number[] = [];
        for (let j = 0; j <= 22; j++) {
          const t = j / 22,
            curl = 14.7 * t + i * 0.51;
          path.push([
            x * (0.51 + 0.53 * Math.min(1, t * 4)) + 0.021 * Math.cos(curl),
            0.403 - 0.582 * t + 0.018 * Math.sin(i + t * 3),
            z + 0.017 * Math.sin(curl) - t * 0.06,
          ]);
          size.push(0.048 * (1 + 0.24 * Math.sin(7.62 * t)) * (1 - 0.91 * t ** 15));
        }
        head.sweep(path, size, [0x583125, 0x5d3120, 0x693823, 0x4c271a][i % 4]!, 8);
      }
      head.sweep(
        [
          [0.041, 0.402, 0.073],
          [s * 0.087, 0.376, 0.095],
          [s * 0.155, 0.336, 0.085],
          [s * 0.183, 0.261, 0.084],
          [s * 0.2, 0.216, 0.058],
        ],
        [0.038, 0.049, 0.039, 0.032, 0.025],
        0x66361e,
        10,
      );
      head.ell([s * 0.18, 0.175, 0.053], [0.033, 0.043, 0.036], skin, { seg: 12 });
    }
  }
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
  if (bear)
    for (const side of [-1, 1]) {
      head.ell([side * 0.163, 0.252, -0.008], [0.063, 0.063, 0.043], skin, { seg: 14 });
      head.ell([side * 0.163, 0.253, 0.018], [0.038, 0.034, 0.029], 0x995125, { seg: 10 });
    }
  if (baku)
    for (const s of [-1, 1]) {
      head.ell([s * 0.18, 0.35, -0.01], [0.09, 0.1, 0.06], skin, { seg: 12 });
      head.ell([s * 0.18, 0.35, 0.04], [0.055, 0.06, 0.025], 0xe4a2e4, { seg: 10 });
    }
  if (kuromi) {
    for (const s of [-1, 1]) {
      head.cone([s * 0.2, 0.41, 0], 0.09, 0.25, 0x302c32, { seg: 8, rot: [0, 0, -s * 0.38] });
      head.ell([s * 0.25, 0.52, 0], [0.034, 0.034, 0.034], 0x302c32);
    }
    head.ell([0, 0.332, 0.128], [0.061, 0.048, 0.024], 0xf68dbb);
    head.box([0, 0.294, 0.151], [0.055, 0.025, 0.02], 0.006, 0xf68dbb);
    for (const s of [-1, 1]) {
      head.ell([s * 0.023, 0.332, 0.15], [0.009, 0.012, 0.005], BLACK);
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
  if (bear) {
    travellingHat(head);
    head.ell([0, 0.11, 0.16], [0.11, 0.075, 0.08], 0xe2a65c);
    for (const side of [-1, 1]) {
      head.ell([side * 0.085, 0.09, 0.18], [0.05, 0.04, 0.04], 0xd9974a, { seg: 10 });
      head.limb([side * 0.16, 0.08, 0.12], [side * 0.19, 0.065, 0.1], 0.005, 0.002, 0xe7bd82, { seg: 5 });
      head.ell([side * 0.078, 0.234, 0.148], [0.034, 0.011, 0.008], 0x8b5424, {
        rot: [-0.18, side * 0.38, side * 0.13],
        seg: 10,
      });
    }
    head.ell([-0.01, 0.13, 0.254], [0.008, 0.006, 0.004], 0xf7e7cf, { seg: 7 });
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const x = side * (0.13 + i * 0.008),
          y = 0.12 + i * 0.047;
        const z = 0.17 * Math.sqrt(Math.max(0, 1 - (x / 0.2) ** 2 - ((y - 0.19) / 0.22) ** 2)) + 0.004;
        head.limb([x, y, z], [x + side * 0.012, y + 0.012, z - 0.008], 0.0025, 0.0008, 0xe1a663, { seg: 4 });
      }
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
    storyEyes(id, head, eyes, lids);
    if (kitty)
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          head.limb([s * 0.22, 0.113 + i * 0.044, 0.071], [s * 0.339, 0.083 + i * 0.067, 0.077], 0.005, 0.004, BLACK, {
            seg: 4,
          });
    head.ell(
      [0, kuromi ? 0.112 : 0.125, bear ? 0.235 : kuromi ? 0.196 : girl ? 0.178 : 0.166],
      [
        kitty ? 0.022 : girl ? 0.012 : kuromi ? 0.019 : 0.032,
        kuromi || girl ? 0.012 : 0.016,
        kitty || kuromi ? 0.009 : 0.018,
      ],
      kitty ? YELLOW : kuromi ? 0xed82a4 : girl && id === 'gabby' ? 0xaf765f : BLACK,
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
  if (!kitty && !dollCat) {
    const mz = bear ? 0.228 : kuromi ? 0.185 : minion ? 0.18 : 0.15;
    if (minion && id !== 'bob' && id !== 'stuart') {
      const wide = id === 'minion_d' ? 0.1 : id === 'kevin' ? 0.07 : 0.057;
      mouth.ell([0, 0.075, mz], [wide, id === 'kevin' ? 0.085 : id === 'minion_d' ? 0.05 : 0.033, 0.012], 0x492324, {
        seg: 14,
      });
      mouth.ell(
        [0, id === 'kevin' ? 0.105 : 0.088, mz + 0.01],
        [wide * 0.75, id === 'minion_d' ? 0.024 : 0.009, 0.004],
        WHITE,
        { seg: 12 },
      );
      mouth.ell(
        [0, id === 'kevin' ? 0.043 : 0.057, mz + 0.01],
        [0.028, id === 'kevin' ? 0.025 : 0.01, 0.004],
        0xf27985,
        { seg: 10 },
      );
      if (id === 'minion_d')
        for (const x of [-0.025, 0, 0.025])
          mouth.limb([x, 0.079, mz + 0.015], [x, 0.096, mz + 0.015], 0.0015, 0.0015, 0x8b7770, { seg: 4 });
    } else if (minion) {
      // Keep the single goggle clear of Stuart's crooked smile.
      const h = single ? 0.046 : 0.053;
      mouth.sweep(
        [
          [-0.052, h + 0.01, 0.17],
          [-0.028, h - 0.006, 0.176],
          [0, h - 0.01, 0.18],
          [0.029, h - 0.004, 0.176],
          [0.056, h + (single ? 0.024 : 0.01), 0.169],
        ],
        [0.003, 0.005, 0.005, 0.005, 0.003],
        0x633424,
        7,
      );
    } else if (id === 'gabby') {
      mouth.sweep(
        [
          [-0.049, 0.084, 0.164],
          [-0.031, 0.074, 0.157],
          [0, 0.07, 0.155],
          [0.031, 0.074, 0.157],
          [0.049, 0.084, 0.164],
        ],
        [0.002, 0.004, 0.0045, 0.004, 0.002],
        0x5e3034,
        7,
      );
    } else {
      mouth.tube(
        [
          [-0.04, 0.079, mz],
          [-0.025, 0.061, mz + 0.006],
          [0, 0.055, mz + 0.009],
          [0.025, 0.061, mz + 0.006],
          [0.04, 0.079, mz],
        ],
        [0.003, 0.004, 0.004, 0.004, 0.003],
        0x5e3034,
        { seg: 5, ao: 0 },
      );
    }
  }
  if (id === 'gabby')
    for (const s of [-1, 1]) {
      head.cone([s * 0.14, 0.405, 0.07], 0.075, 0.16, s < 0 ? WHITE : 0x201b26, { seg: 9, rot: [0, 0, -s * 0.3] });
      head.cone([s * 0.14, 0.412, 0.124], 0.047, 0.1, 0xff82b4, { seg: 8, rot: [0, 0, -s * 0.3] });
    }
  if (id === 'kitty_fairy') {
    for (const x of [-0.14, -0.07, 0, 0.07, 0.14]) {
      const y = 0.36 + 0.025 * Math.cos(x * 12);
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5;
        head.ell([x + Math.cos(a) * 0.019, y + Math.sin(a) * 0.019, 0.13], [0.014, 0.014, 0.009], 0xffc3dd, { seg: 6 });
      }
      head.ell([x, y, 0.142], [0.01, 0.01, 0.008], YELLOW, { seg: 6 });
    }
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

  if (id === 'gabby') {
    // A pink open jacket over a striped top and the cat-ear headband.
    for (const side of [-1, 1]) {
      torso.box([side * 0.084, 0.13, 0.125], [0.095, 0.22, 0.035], 0.018, 0xe92d77);
      torso.box([side * 0.085, 0.075, 0.148], [0.065, 0.055, 0.012], 0.008, 0xf35498);
      torso.limb([side * 0.055, 0.095, 0.156], [side * 0.115, 0.095, 0.156], 0.0025, 0.0025, 0xffa6c6, { seg: 4 });
      torso.limb([side * 0.045, 0.22, 0.15], [side * 0.045, 0.025, 0.15], 0.006, 0.006, 0xff90bb, { seg: 6 });
      head.tube(
        [
          [side * 0.06, 0.39, 0.12],
          [side * 0.14, 0.4, 0.1],
          [side * 0.2, 0.34, 0.07],
        ],
        [0.012, 0.012, 0.01],
        WHITE,
        { seg: 6 },
      );
      for (let i = 0; i < 3; i++) {
        const y = 0.22 - i * 0.085;
        head.sweep(
          [
            [side * 0.18, y + 0.05, 0.02],
            [side * 0.21, y + 0.01, 0.01],
            [side * 0.2, y - 0.04, 0],
          ],
          [0.002, 0.004, 0.001],
          0xa46442,
          6,
        );
        head.blade([side * 0.17, y + 0.04, -0.12], [side * 0.2, y - 0.09, -0.14], 0.04, 0.035, 0x824c30, { seg: 7 });
      }
    }
  }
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
    if (bear || id === 'gabby') f.cyl([0, -0.075, 0], 0.046, 0.046, 0.025, bear ? 0x2c6898 : 0xff81b4, { seg: 10 });
    f.ell([s * 0.015, -0.1, 0], [0.05, 0.05, 0.05], hand, { seg: 10 });
    if ((minion && id !== 'minion_e') || panda) {
      for (let i = -1; i <= 1; i++) f.ell([i * 0.022, -0.125, 0.026], [0.018, 0.024, 0.02], BLACK, { seg: 7 });
      f.ell([-s * 0.036, -0.085, 0.015], [0.022, 0.028, 0.025], BLACK, { seg: 8 });
    }
    if (girl || bear) f.ell([-s * 0.025, -0.09, 0.025], [0.017, 0.025, 0.02], hand, { rot: [0, 0, s * 0.45], seg: 8 });
    if (bear && s === -1) {
      f.limb([0, -0.13, 0], [0, -0.17, 0], 0.012, 0.012, 0xa76b30, { seg: 6 });
      f.box([0, -0.23, 0], [0.161, 0.13, 0.091], 0.012, 0x9e5c25);
      f.box([0, -0.23, 0.046], [0.146, 0.113, 0.008], 0.006, 0xbd7b39);
      for (const x of [-0.046, 0.046]) {
        f.box([x, -0.23, 0], [0.013, 0.133, 0.103], 0.003, 0x71391c);
        f.box([x, -0.219, 0.055], [0.022, 0.018, 0.007], 0.003, 0xe3ac44);
        for (const y of [-0.28, -0.179]) f.ell([x * 1.42, y, 0.042], [0.015, 0.015, 0.015], 0x754020, { seg: 7 });
      }
    }
    return [part(u, `arm${s}`), part(f, `hand${s}`)] as const;
  };
  const legs = (s: number) => {
    const t = new MeshBuilder(),
      sh = new MeshBuilder(),
      ft = new MeshBuilder();
    if (id !== 'mercat') {
      t.limb([0, 0, 0], [0, -l1, 0], 0.06, 0.055, trousers, { seg: 10 });
      sh.limb([0, 0, 0], [0, -l2, 0], 0.055, 0.05, trousers, { seg: 10 });
      if (id === 'gabby') {
        sh.ell([0, -l2 * 0.35, 0.05], [0.035, 0.04, 0.012], 0x5e8cc1, { seg: 8 });
        if (s > 0) {
          sh.ell([-0.009, -l2 * 0.48, 0.062], [0.011, 0.011, 0.006], PINK, { seg: 6 });
          sh.ell([0.009, -l2 * 0.48, 0.062], [0.011, 0.011, 0.006], PINK, { seg: 6 });
          sh.cone([0, -l2 * 0.55, 0.062], 0.014, 0.027, PINK, { rot: [0, 0, Math.PI], seg: 5 });
        }
        sh.cyl([0, -l2 + 0.01, 0], 0.055, 0.055, 0.055, 0xef3c82, { seg: 10 });
        sh.cyl([0, -l2 + 0.031, 0], 0.056, 0.056, 0.009, WHITE, { seg: 10 });
      }
      if (id === 'dj_catnip') {
        for (const [i, colour] of [0x44bae4, 0xffef68, 0xf053aa].entries())
          sh.cyl([0, -l2 * 0.48 - i * 0.018, 0], 0.058, 0.058, 0.018, colour, { seg: 12 });
      }
      ft.ell(
        [0, -ankle / 2, 0.035],
        [0.07, ankle / 2, 0.1],
        panda || (minion && id !== 'minion_e') ? BLACK : bear ? 0xc33925 : girl ? 0xf13981 : skin,
        { seg: 12 },
      );
      if (baku)
        for (const x of [-0.035, 0, 0.035])
          ft.ell([x, -ankle * 0.45, 0.12], [0.012, 0.012, 0.014], 0xf4d5ed, { seg: 7 });
      if ((minion && id !== 'minion_e') || panda)
        ft.ell([0, -ankle * 0.88, 0.035], [0.068, ankle * 0.12, 0.09], 0x18151a, { seg: 12 });
      if (bear) {
        sh.cyl([0, -l2 + 0.024, 0], 0.065, 0.062, 0.093, 0xb22f22, { seg: 16 });
        sh.cyl([0, -l2 + 0.069, 0], 0.068, 0.069, 0.017, 0xe03d2c, { seg: 16 });
        ft.ell([0, -ankle * 0.36, 0.036], [0.071, 0.049, 0.107], 0xd03c28, { seg: 16 });
        ft.cyl([0, -ankle * 0.9, 0.036], 0.072, 0.072, 0.014, 0x68291d, { seg: 16, scl: [1, 1, 1.54] });
      }
      if (id === 'gabby' || id === 'dj_catnip') {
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
    mouth: kitty ? null : part(mouth, 'mouth'),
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
    eyeAt: [0, 0.2 * H, 0],
    mouthAt: [0, 0.07 * H, 0],
    browAt: [0, 0, 0],
    gait: 1.8,
    stride: 0.8,
    energy: 1,
    headScale,
    singleBody: minion,
    wideWave: !minion,
    holdR: bear ? [0, 0, 0.08, 0.37] : undefined,
    armFwd: 0,
    hunch: 0,
    seed: 0.3,
    hq: true,
    armOut: minion ? 0.264 : 0.195,
    tools: true,
  };
}
