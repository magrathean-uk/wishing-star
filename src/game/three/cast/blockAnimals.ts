// The six animals use the pixel proportions of their own turnarounds.
// Build directly in drawing units, then scale every joint to its game height.
import { MeshBuilder, hash32, type V3 } from './kit.ts';
import { heightFor } from './roster.ts';
import type { QuadParts } from './beasts.ts';

const coats = {
  // body width, height, length, leg length, head width, lift from spine, ears above head
  cat: { measure: [8, 7, 12, 5, 9, 4, 2.6], fur: 0xea7520, dark: 0xa7440e, light: 0xff9838 },
  wolf: { measure: [8, 8, 13, 6, 9, 5, 3.2], fur: 0x8b878d, dark: 0x595460, light: 0xbbbac4 },
  pig: { measure: [10, 9, 13, 5, 10, 3.5, 1.6], fur: 0xf87fa4, dark: 0xd4507a, light: 0xff98bb },
  llama: { measure: [10, 9, 14, 8, 7, 11, 3.2], fur: 0xf0ddba, dark: 0xc3a888, light: 0xffedca },
  sheep: { measure: [12, 10, 14, 5.8, 8, 5.3, 1.4], fur: 0xf4f2f2, dark: 0xc1bdc7, light: 0xe1dfe4 },
  cow: { measure: [11, 10, 17, 6.5, 10, 5.5, 2.1], fur: 0xf8eee3, dark: 0x773a25, light: 0xa95a3b },
} as const;
type Animal = keyof typeof coats;
type Draw = (x: number, y: number, z: number, w: number, h: number, d: number, colour: number) => void;
const ink = 0x201921,
  white = 0xfff9ee,
  pink = 0xf6afa7,
  sides = [-1, 1];

// Patterns turn round the corners of the body. The centre seam of a back,
// the cuffs of the legs and the side panels all remain visible from above.
function coat(id: Animal, put: Draw) {
  const {
    measure: [w, h, d],
    fur,
    dark,
    light,
  } = coats[id];
  const x = w / 2,
    y = h / 2,
    z = d / 2;
  put(0, 0, 0, w, h, d, fur);
  for (const sign of sides) {
    const side = (a: number, b: number, l: number, t: number, c: number, level = 0) =>
      put(sign * (x + 0.04 + 0.045 * level), b, a, 0.14 + 0.09 * level, t, l, c);
    if (id === 'cat') {
      for (const a of [-4, 0, 4]) {
        side(a, 1.84, 1.95, 3.4, dark);
        side(a + 0.56, -0.18, 1.05, 1, dark);
      }
      side(-0.35, -2.7, 10, 1.5, light);
      side(-3.5, -1.37, 3, 1, dark);
      put(sign * 1.43, 0, z + 0.07, 1.45, 3.5, 0.21, white);
      put(sign * 2.5, -1, -z - 0.06, 2, 1.7, 0.18, dark);
      continue;
    }
    if (id === 'wolf') {
      side(-3, 1, 4, 2, dark);
      side(-1, 2.45, 4, 1.5, dark);
      side(3.3, 0.55, 2.6, 3.4, light);
      side(0.75, -2.9, 11.4, 2.2, light);
      side(-4.6, -1.7, 2.2, 1.85, light);
      put(sign * 2, 2, -z - 0.05, 1.9, 2, 0.16, dark);
      continue;
    }
    if (id === 'sheep') {
      // Stagger the silhouette of the fleece instead of printing squares on a box.
      for (let i = 0; i < 5; i++) {
        const a = -5.35 + i * 2.68;
        const dy = (i % 2) * 0.72;
        put(sign * (x - 0.44), 1.8 - dy, a, 2.1, 4.3, 2.64, i % 2 ? light : fur);
        put(sign * (x - 0.26), -2.1 + dy, a + 0.33, 1.5, 3.4, 2.63, i % 2 ? fur : light);
        put(sign * (x - 2.55), y - 0.44 + dy * 0.4, a + 0.08, 4.6, 2.2, 2.69, i === 1 || i === 4 ? light : fur);
        side(a + 0.28, 1.35 * sign + dy, 1.45, 1.58, i % 2 ? dark : white, 7);
      }
      put(0, 1.2, sign * z, 10.5, 5.9, 1.12, light);
      put(2.45, -1.66, sign * z, 3.8, 4, 1.6, fur);
      put(-1.52, 0.8, sign * z, 2.8, 3.3, 1.52, fur);
      continue;
    }
    if (id === 'cow') {
      for (const [a, b, l, t] of [
        [-5, 2.55, 6.6, 4.8],
        [-4, -0.79, 4.25, 2],
        [3.45, -1.55, 5, 4],
        [6, 1.9, 4, 3.4],
        [-0.45, 3.5, 2.3, 2.9],
      ] as const)
        side(a, b, l, t, dark);
      put(sign * 3.85, 1.64, -z - 0.09, 3.1, 6.54, 0.25, dark);
      put(sign * 2.92, 0.3, z + 0.09, 2.65, 3, 0.22, dark);
      put(sign * 2.36, -3.25, -z - 0.08, 2.3, 2.4, 0.25, dark);
      continue;
    }
    if (id === 'llama') {
      const navy = 0x1b4381,
        blue = 0x2559a2;
      side(3.6, 0.23, 2.5, 3, dark);
      side(-5.85, -1.6, 1.9, 2, dark);
      side(-1, 0, 9.03, 8, navy);
      side(-1, 0.24, 8, 6.85, white, 1);
      side(-1, 0.68, 6.4, 5.3, blue, 2);
      for (const a of [-4.05, -2.02, 0, 2.02]) side(a, -3.9, 1.08, 1.28, white, 2);
      for (const [a, b] of [
        [0, 1.6],
        [1, 0],
        [-1, 0],
        [0, -1.6],
      ] as const)
        side(a - 1, b + 0.62, 1.05, 1, white, 3);
      side(-1, 0.62, 1.1, 1.95, white, 4);
      continue;
    }
    for (const [a, b] of [
      [-4, -1],
      [-0.45, 1.4],
      [3.75, -0.26],
    ] as const)
      side(a, b, 2.3, 1.63, dark);
    side(-4, 3.64, 4.2, 1.7, light);
    put(sign * 3, -1.45, -z - 0.04, 1.98, 1.45, 0.18, dark);
  }
  if (id === 'cat') {
    for (const a of [-4, 0, 4]) put(0, y + 0.042, a, w, 0.15, 1.95, dark);
    put(0, -0.61, z + 0.12, 2, 3.14, 0.28, white);
  } else if (id === 'cow') {
    put(-0.74, y + 0.07, -4.7, w - 1.5, 0.24, 6.3, dark);
    put(2.86, y + 0.09, 5.8, 5, 0.25, 4.86, dark);
    put(-3.7, y + 0.12, 1.2, 3.4, 0.28, 3.7, dark);
    put(0, -y - 0.5, -3.55, 5, 1.8, 5.8, 0xed9891);
    for (const s of sides) for (const a of [-5.5, -1.6]) put(s * 1.8, -y - 1.75, a, 1, 1.1, 1, 0xc67068);
  } else if (id === 'llama') {
    put(0, y, -1, w + 0.18, 0.68, 9.03, 0x1b4381);
    for (const s of sides) put(0, y + 0.38, -1 + s * 3.36, w + 0.22, 0.14, 0.84, white);
  } else if (id === 'wolf') {
    put(0, 0, z, 5.3, 7, 1.12, white);
    put(0, -3.44, z, 3.5, 1.16, 1.17, white);
    put(0, y + 0.09, -1, w - 0.65, 0.25, 4.1, dark);
  } else if (id === 'pig') {
    put(0, y + 0.08, 1.56, 4, 0.2, 2.32, light);
    put(2.45, y + 0.1, -3.6, 2, 0.25, 2, dark);
  }
}

// Use one ten-unit face grid for the marks that move with the head.
// Looking, blinking and ear motion are independent of the coat pattern.
function face(id: Animal, put: Draw) {
  const { fur, dark, light } = coats[id];
  put(0, 0, 0, 10, 8.95, 8, fur);
  if (id === 'cat') {
    for (const s of sides) {
      put(s * 2.4, 3.16, 4, 1.15, 2.65, 0.32, dark);
      put(s * 2.4, 4.47, 0.08, 1.15, 0.27, 8.18, dark);
      put(s * 4.96, 0.5, 0.25, 0.36, 1.12, 3.8, dark);
      put(s * 4.96, -1, -1, 0.36, 1, 3, dark);
      put(s * 3.7, -2.7, 4.08, 2.58, 1.58, 0.38, white);
    }
    put(0, 2.93, 4, 1.3, 3.12, 0.35, dark);
    put(0, 4.48, 0.1, 1.3, 0.3, 8.14, dark);
    put(0, -2.25, 4.3, 6.7, 2.57, 2, white);
    put(0, -1.66, 5.31, 1.86, 1.27, 0.42, 0xe57e7c);
    put(0, -3.42, 5.32, 2, 0.35, 0.23, 0xb95d51);
  } else if (id === 'wolf') {
    for (const s of sides) {
      put(s * 4.7, -2.25, 2.4, 1.42, 3.14, 4.28, light);
      put(s * 3.6, -1.05, 4.26, 1.94, 4, 0.82, white);
      put(s * 3.12, 2.25, 4.07, 1.74, 1.39, 0.32, dark);
      put(s * 4.94, 1.15, -0.4, 0.26, 2.65, 2.8, dark);
    }
    put(0, 1.54, 4.11, 1.68, 3.83, 0.46, light);
    put(0, -2.24, 4.46, 7.7, 3.2, 1.44, white);
    put(0, -2.02, 5.93, 5.5, 2.42, 4.44, white);
    put(0, -1.11, 8.09, 2.62, 1.43, 0.7, ink);
    put(0, -3.2, 7.24, 4.43, 0.51, 2.13, ink);
    put(0, -3.83, 7.67, 2.27, 1.2, 1.28, 0xea646a);
    put(0, -4.65, 0, 9.31, 1.63, 8.86, 0xc82032);
  } else if (id === 'cow') {
    for (const s of sides) {
      put(s * 3.24, 0.65, 4.03, 3.49, 7.45, 0.39, dark);
      put(s * 4.96, 0.59, -0.15, 0.37, 7.68, 8.13, dark);
      put(s * 3.44, 4.46, 0, 2.9, 0.26, 8, dark);
      put(s * 3.22, 5.41, -1.55, 1.49, 2.33, 1.84, 0xf6e1b8);
      put(s * 4, -2.55, 4.16, 1.97, 1.62, 0.6, white);
    }
    put(0, 1.33, -4.1, 9.86, 5.71, 0.32, dark);
    put(0, -2.83, 4.52, 8, 3.74, 4, pink);
  } else if (id === 'pig') {
    put(0, -2.19, 4.95, 5.6, 3.81, 3.34, 0xff9db3);
    for (const s of sides) put(s * 4.94, 1.15, 0.24, 0.28, 1.74, 2.4, light);
  } else if (id === 'sheep') {
    put(0, -0.82, 3.99, 9.35, 6.87, 1.03, 0xe5b18c);
    put(0, -2.47, 4.7, 4.1, 2.13, 0.65, 0xfaad98);
    put(0, -2.22, 5.07, 2.34, 1, 0.19, 0xd67f72);
    put(0, 3.42, 0, 11.34, 3.25, 10.45, white);
    put(-0.36, 5.3, -0.05, 8.51, 1.55, 7.05, light);
    put(-3.09, 1.86, 4.73, 4.11, 1.1, 1.05, light);
    put(1.69, 2.24, 4.76, 5.32, 1.13, 1.09, fur);
    for (const s of sides) put(5 * s, 1.48, -2, 1.42, 2.8, 4.44, light);
  } else {
    put(-1.23, 3.25, 4.04, 1.78, 1.93, 0.26, light);
    put(0, -1.52, 5.03, 5.87, 4.98, 4.35, 0xe2c097);
    put(0, -0.36, 7.27, 3.77, 1.2, 0.43, 0x604335);
    put(0, -1.79, 7.27, 0.68, 1.97, 0.42, 0x604335);
    put(0, -2.65, 7.27, 3.65, 0.6, 0.41, 0x604335);
    for (const s of sides) put(s * 5, 0.2, -0.2, 0.36, 1.78, 3.05, dark);
  }
  if (id === 'pig' || id === 'cow') {
    const pig = id === 'pig';
    for (const s of sides)
      put(s * (pig ? 1.44 : 2.11), -2.35, pig ? 6.67 : 6.59, 1.09, 1.52, 0.24, pig ? 0xa34262 : 0x713831);
  }
}

function tail(id: Animal, put: Draw) {
  const { fur, dark, light } = coats[id];
  switch (id) {
    case 'cat':
      put(0, 0.36, -1.27, 2.45, 2.1, 4.2, fur);
      put(0, 3.9, -2.69, 2.63, 8.28, 2.6, fur);
      for (const a of [2.67, 6.14]) put(0, a, -2.69, 2.71, 1.31, 2.69, dark);
      put(0, 7.78, -2.69, 2.68, 2.19, 2.66, white);
      break;
    case 'wolf':
      put(0, 0.4, -1.62, 2.72, 2.76, 4.6, dark);
      put(0, 2.08, -3.49, 3.52, 4.43, 3.99, fur);
      put(0, 4.6, -4.06, 4.22, 3.84, 4.44, light);
      put(0, 6.44, -4.06, 3.12, 1.21, 3.5, white);
      put(0, 3.08, -5.98, 3.55, 2.23, 1.72, white);
      break;
    case 'cow':
      put(0, -3.43, -0.72, 1.36, 8.06, 1.62, dark);
      put(0, -8, -0.72, 2.38, 2.6, 2.48, 0x4d2318);
      break;
    case 'pig':
      put(0, 0, -1.3, 1.15, 1.18, 3.45, dark);
      put(0, 1.5, -2.75, 1.2, 3.8, 1.12, fur);
      put(-0.21, 3.12, -1.27, 1.32, 1.1, 2.21, fur);
      put(-0.44, 2.27, -0.44, 1.19, 1.68, 1.28, dark);
      put(-0.61, 1.48, -1, 1.24, 1.16, 1.52, dark);
      break;
    default:
      put(0, -0.79, -0.77, 2.42, 3.83, 3.02, light);
      put(0, -2.41, -0.77, 2.06, 2.13, 2.67, fur);
  }
}
export function blockQuad(name: string): QuadParts | null {
  if (!Object.hasOwn(coats, name)) return null;
  const id = name as Animal;
  const {
    measure: [w, h, d, leg, head, lift, earH],
    fur,
    dark,
    light,
  } = coats[id];
  const sheep = id === 'sheep',
    pig = id === 'pig',
    cow = id === 'cow',
    llama = id === 'llama',
    cat = id === 'cat',
    wolf = id === 'wolf';
  const H = heightFor(id, 'quad'),
    y = leg + h / 2,
    unit = H / (y + lift + head * 0.45 + earH);
  const k = head / 10;
  const pos = (x: number, y: number, z: number): V3 => [x * unit, y * unit, z * unit];
  function part(label: string, draw: (put: Draw) => void, scale = 1) {
    const b = new MeshBuilder(),
      f = unit * scale;
    draw((x, y, z, w, h, d, c) => {
      b.box([x * f, y * f, z * f], [w * f, h * f, d * f], 0, c, { mot: 0, ao: 0 });
    });
    return { matte: b.build('block.' + name + '.' + label) };
  }
  const neck = part('neck', (put) => {
    const width = llama ? 5.68 : head * 0.62;
    put(0, lift * 0.39, 0, width, lift + 0.8, width + 0.8, fur);
    if (llama) {
      for (const s of sides) {
        put(s * width * 0.5, 2.66, 1.15, 0.46, 2.86, 1.7, dark);
        put(s * width * 0.5, 7.31, -1.24, 0.46, 2.1, 2.3, light);
      }
      put(-1.44, 5.11, 3.26, 1.28, 2.16, 0.27, light);
    }
  });
  const eyeY = sheep ? 0.14 : cat ? 0.26 : llama ? 1.48 : 0.64;
  const eyeZ = sheep || wolf ? 4.62 : cow ? 4.31 : 4.11;
  const eyeX = pig ? 3.45 : cow ? 2.68 : llama ? 3.51 : 2.9;
  const eyes = part(
    'eyes',
    (put) => {
      for (const s of sides) {
        if (!llama) put(s * eyeX, eyeY, eyeZ, 2.65, 2.08, 0.29, white);
        put(
          s * (eyeX + (cat || sheep ? -0.46 : pig ? 0.42 : 0)),
          eyeY,
          eyeZ + 0.2,
          cat ? 1.74 : 1.63,
          2.12,
          0.29,
          cat ? 0x438a23 : ink,
        );
        if (cat) put(s * (eyeX - 0.68), eyeY, eyeZ + 0.34, 0.69, 2.02, 0.24, 0x183b15);
        if (wolf || cow) put(s * (eyeX - 0.24), eyeY + 0.48, eyeZ + 0.42, 0.55, 0.56, 0.21, white);
      }
    },
    k,
  );
  const lids = part(
    'lids',
    (put) => {
      for (const s of sides) put(s * eyeX, eyeY, eyeZ, 2.28, 0.53, 0.28, ink);
    },
    k,
  );
  const sideEars = sheep || cow;
  const ear = part(
    'ear',
    (put) => {
      const outer = cow ? dark : wolf ? 0x625e69 : sheep ? 0xc08c67 : fur;
      const inner = cow || llama ? 0xe68e82 : wolf ? white : sheep ? 0xebbd92 : pig ? 0xd35877 : 0xfc9b7c;
      const width = pig || cow ? 3.42 : wolf ? 2.79 : 2.58,
        length = sideEars ? 2.83 : earH / k + 1.06;
      put(0, 0, 0, width, length, 2.3, outer);
      put(0, -0.05, 1.15, width - 1.23, length - 0.98, 0.39, inner);
    },
    k,
  );
  const thick = w * (pig ? 0.38 : sheep ? 0.31 : cow ? 0.28 : 0.34);
  const upper = part('thigh', (put) => {
    put(0, -leg * 0.19, 0, thick, leg * 0.66, thick, sheep ? 0xbd896b : fur);
    if (cow || cat) put(0, -leg * 0.24, 0, thick + 0.085, leg * 0.22, thick + 0.09, dark);
    if (wolf) put(0, -leg * 0.44, 0, thick + 0.1, leg * 0.18, thick + 0.09, light);
  });
  const lower = part('paw', (put) => {
    const boot = cat || wolf ? white : pig ? dark : 0x543425;
    const sock = cat || wolf ? white : sheep ? 0xcf9879 : fur;
    put(0, -leg * 0.17, 0, thick, leg * 0.42, thick, sock);
    put(0, -leg * 0.41, 0.21, thick + 0.12, leg * 0.18, thick + 0.6, boot);
  });
  const back = llama ? d * 0.33 : d * 0.38;
  const headZ = llama ? d * 0.41 : d * 0.5 + head * 0.13;
  const rest = wolf || cat ? 0.06 : cow ? 0.2 : pig ? 0.04 : 0.45;
  const plume = part('tail', (put) => tail(id, put));
  if (pig) plume.matte.rotateY(-0.6);
  return {
    body: part('body', (put) => coat(id, put)),
    neck,
    head: part('head', (put) => face(id, put), k),
    eyes,
    lids,
    earL: ear,
    earR: ear,
    tail: [plume],
    tailLen: 0,
    tailPitch: rest,
    earAngle: sideEars ? 0.12 : 0.025,
    upF: upper,
    upB: upper,
    upFR: upper,
    upBR: upper,
    loF: lower,
    loB: lower,
    loFR: lower,
    loBR: lower,
    bodyY: y * unit,
    shX: (w - thick) * 0.483 * unit,
    shZ: back * unit,
    hipZ: -back * unit,
    u: leg * 0.5 * unit,
    l: leg * 0.5 * unit,
    neckAt: pos(0, 0, d * 0.39),
    neckVec: pos(0, lift, headZ - d * 0.39),
    eyeAt: pos(0, 0, 0),
    earAt: pos(
      (sideEars ? 5.92 : pig ? 4.57 : 3.47) * k,
      (sideEars ? (cow ? 2.18 : 0.15) : 4.02 + earH / (k * 2)) * k,
      cat ? 0.43 : -0.21,
    ),
    tailAt: pos(0, h * (cow ? 0.4 : 0.21), -d * 0.48),
    gait: cat ? 2.4 : llama || cow ? 1.5 : 2,
    height: H,
    energy: sheep || cow ? 0.8 : 1.1,
    seed: (hash32(id) % 1000) / 1000,
  };
}
