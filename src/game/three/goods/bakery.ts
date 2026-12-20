// Scale is local to each little model. The card and island both fit the
// baked shape, including handles, leaves and the lattice on the apple pie.
import { star } from '../decoration.ts';
import { Sculpture } from '../sculpt.ts';

const cream = 0xffe9ba,
  sugar = 0xfff4e9,
  cocoa = 0x622918,
  crust = 0xbc5524,
  honey = 0xf1aa50,
  jam = 0xd42e37;
const full = Math.PI * 2;

function plate(m: Sculpture, r: number): void {
  m.curve(
    0xf3f1df,
    0,
    0,
    0,
    [
      0,
      0,
      r * 0.68,
      0,
      r * 0.74,
      0.02,
      r * 0.94,
      0.04,
      r,
      0.09,
      r * 0.98,
      0.105,
      r * 0.9,
      0.08,
      r * 0.68,
      0.05,
      0,
      0.05,
    ],
    30,
  );
  m.curve(0x318193, 0, 0, 0, [r * 0.9, 0.081, r * 0.94, 0.094, r * 0.95, 0.09], 30);
}
function glaze(m: Sculpture, c: number, h: number, r: number): void {
  m.curve(c, 0, h, 0, [0, 0, r * 0.86, 0, r, -0.035, r, 0.008, r * 0.96, 0.052, r * 0.81, 0.069, 0, 0.073], 32);
  for (let i = 0; i < 14; i++) {
    const a = (full * i) / 14;
    const d = 0.042 + (i % 3) * 0.021;
    m.orb(c, Math.cos(a) * (r - 0.012), h - 0.011, Math.sin(a) * (r - 0.012), 0.047, d, 0.047);
  }
}

export function bakery(id: string): Sculpture | null {
  const m = new Sculpture();
  switch (id) {
    case 'bread':
      m.orb(crust, 0, 0.166, 0, 0.56, 0.197, 0.247);
      m.orb(0xe88839, 0, 0.214, 0, 0.54, 0.182, 0.238);
      for (const i of [-2, -1, 0, 1, 2]) {
        const slice = m.orb(0xffcd80, 0.16 * i, 0.372 - 0.016 * i * i, 0, 0.048, 0.032, 0.141);
        slice.rotation.set(0.02, -0.42, -0.09 * i);
      }
      for (let i = 0; i < 14; i++) {
        const x = 0.46 * Math.sin(i * 2.1);
        m.orb(cream, x, 0.314 - 0.33 * x * x, 0.177 - 0.32 * x * x, 0.017, 0.011, 0.01).rotation.z = i;
      }
      break;
    case 'cookie':
      for (let i = 0; i < 3; i++) {
        const x = i === 1 ? 0.072 : -0.04,
          h = 0.064 + 0.105 * i;
        m.curve(
          i === 1 ? crust : 0xc86c2e,
          x,
          h,
          0,
          [0, -0.062, 0.31, -0.062, 0.374, -0.039, 0.39, 0.013, 0.361, 0.049, 0.308, 0.065, 0, 0.078],
          18,
        );
        for (let k = 0; k < 13; k++) {
          const r = 0.07 + 0.021 * k,
            a = i + k * 2.398;
          m.orb(
            k % 4 === 0 ? 0xffcb73 : cocoa,
            x + Math.sin(a) * r,
            h + 0.069 - 0.036 * r,
            Math.cos(a) * r,
            0.043,
            0.023,
            0.038,
          );
        }
      }
      m.rotation.x = 0.35;
      break;
    case 'apple_pie':
      plate(m, 0.58);
      m.curve(crust, 0, 0, 0, [0, 0.05, 0.34, 0.05, 0.43, 0.196, 0.41, 0.231, 0, 0.241], 32);
      m.orb(0xbd4223, 0, 0.23, 0, 0.397, 0.067, 0.397);
      for (const s of [-1, 1]) {
        for (let j = -2; j <= 2; j++) {
          const z = 0.137 * j,
            len = 2 * Math.sqrt(0.155 - z * z);
          m.soft(honey, s < 0 ? z : 0, 0.286 + s * 0.014, s > 0 ? z : 0, s > 0 ? len : 0.07, 0.047, s < 0 ? len : 0.07);
        }
      }
      for (let i = 0; i < 24; i++) {
        const a = (i * full) / 24;
        m.orb(honey, 0.405 * Math.sin(a), 0.238, 0.405 * Math.cos(a), 0.079, 0.063, 0.066);
      }
      break;
    case 'cake':
    case 'carrot_cake': {
      const carrot = id === 'carrot_cake';
      plate(m, 0.57);
      m.post(carrot ? 0xaf5023 : 0xeab16b, 0, 0.28, 0, 0.405, 0.422);
      m.post(carrot ? cream : jam, 0, 0.272, 0, 0.41, 0.045);
      m.post(sugar, 0, 0.311, 0, 0.407, 0.044);
      glaze(m, carrot ? cream : sugar, 0.49, 0.411);
      for (let i = 0; i < 8; i++) {
        const a = (full * i) / 8,
          x = 0.293 * Math.cos(a),
          z = 0.293 * Math.sin(a);
        m.orb(sugar, x, 0.563, z, 0.076, 0.043, 0.076);
        m.orb(carrot ? 0xf67526 : jam, x, 0.604, z, 0.053, 0.065, 0.053);
        m.orb(0x508243, x + 0.019, 0.671, z, 0.047, 0.012, 0.016).rotation.z = 0.48;
      }
      if (!carrot) {
        m.post(0x60bad7, 0, 0.685, 0, 0.037, 0.266);
        m.orb(0xffb238, 0, 0.879, 0, 0.04, 0.079, 0.04, true);
      }
      break;
    }
    case 'milk':
    case 'hot_chocolate': {
      const milk = id === 'milk';
      if (milk) {
        m.curve(
          0xddebef,
          0,
          0,
          0,
          [0, 0, 0.21, 0, 0.25, 0.06, 0.25, 0.58, 0.24, 0.65, 0.14, 0.79, 0.14, 0.9, 0, 0.9],
          22,
        );
        m.post(0xac3938, 0, 0.9, 0, 0.16, 0.084);
        m.post(0x467ba2, 0, 0.35, 0, 0.254, 0.289);
        m.orb(cream, 0, 0.362, 0.25, 0.118, 0.109, 0.017);
        m.orb(0x6da9cb, 0, 0.333, 0.268, 0.046, 0.044, 0.014);
        m.point(0x6da9cb, 0, 0.385, 0.268, 0.042, 0.096);
      } else {
        plate(m, 0.48);
        m.curve(
          0x22647a,
          0,
          0,
          0,
          [0, 0.04, 0.216, 0.04, 0.269, 0.114, 0.3, 0.517, 0.299, 0.55, 0.266, 0.556, 0.262, 0.496, 0, 0.466],
          28,
        );
        m.curve(honey, 0, 0, 0, [0.302, 0.495, 0.302, 0.539, 0.288, 0.561, 0.271, 0.56], 28);
        m.post(cocoa, 0, 0.499, 0, 0.268, 0.014);
        m.ring(0x285f6e, 0.31, 0.309, 0, 0.168).scale.set(0.171, 0.19, 0.36);
        for (let i = 0; i < 5; i++) {
          const x = 0.136 * Math.sin(i * 2.39),
            z = 0.123 * Math.cos(i * 2.39);
          m.soft(sugar, x, 0.52, z, 0.092, 0.08, 0.092).rotation.set(0.28, i, 0);
        }
        m.add(star(cream, 0.119).translateY(0.294).translateZ(0.282));
      }
      break;
    }
    case 'marmalade':
      m.curve(0xe47217, 0, 0, 0, [0, 0, 0.27, 0, 0.306, 0.048, 0.304, 0.47, 0.255, 0.522, 0.26, 0.59, 0, 0.59], 20);
      m.post(0xeabb6f, 0, 0.605, 0, 0.294, 0.105);
      m.post(0xd74738, 0, 0.644, 0, 0.297, 0.031);
      m.post(cream, 0, 0.277, 0, 0.307, 0.257);
      m.orb(0xff7725, 0, 0.266, 0.308, 0.085, 0.085, 0.01);
      m.orb(0x619448, 0.046, 0.342, 0.314, 0.071, 0.023, 0.016).rotation.z = 0.54;
      for (let i = 0; i < 18; i++)
        m.orb(
          0xffd492,
          0.295 * Math.sin((i * full) / 18),
          0.606,
          0.295 * Math.cos((i * full) / 18),
          0.011,
          0.029,
          0.011,
        );
      break;
    case 'sugar':
      plate(m, 0.46);
      for (let i = 0; i < 5; i++)
        m.soft(
          i % 2 ? sugar : 0xffefd8,
          i === 4 ? 0 : i % 2 ? 0.121 : -0.121,
          i === 4 ? 0.394 : 0.166,
          i === 4 ? 0 : i < 2 ? 0.12 : -0.12,
          0.232,
          0.231,
          0.235,
        ).rotation.y = i === 4 ? 0.32 : 0;
      break;
    default:
      return null;
  }
  return m;
}
