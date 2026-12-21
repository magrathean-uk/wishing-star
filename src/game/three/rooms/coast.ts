import * as T from 'three';
import { Sculpture, vary } from '../sculpt.ts';
import { makePlant } from '../flora.ts';
import { painting, runner, sconce, star } from '../decoration.ts';
import type { Finish } from './finishes.ts';
import { creeper } from './glasshouse.ts';

const navy = 0x162e41,
  ochre = 0xc78538,
  gold = 0xedba62,
  cream = 0xffefbc,
  signal = 0xc33c28;
const turn = Math.PI * 2;

function disc(p: Sculpture, c: number, x: number, y: number, z: number, r: number, depth: number): void {
  p.post(c, x, y, z, r, depth).rotation.x = Math.PI / 2;
}

function wheel(p: Sculpture, y: number): void {
  const z = 0.223;
  for (let k = 0; k < 8; k++) {
    const angle = (turn * k) / 8;
    const x = Math.sin(angle),
      h = Math.cos(angle);
    p.between(0x79381e, [0, y, z], [x * 0.538, y + h * 0.538, z], 0.026);
    p.orb(0xa55623, x * 0.482, y + h * 0.482, z, 0.046, 0.104, 0.046).rotation.z = -angle;
    p.orb(ochre, x * 0.391, y + h * 0.391, z + 0.018, 0.043);
  }
  p.ring(0x7f3e21, 0, y, z, 0.38);
  p.ring(0xab652d, 0, y, z + 0.024, 0.359);
  disc(p, navy, 0, y, z, 0.137, 0.125);
  disc(p, gold, 0, y, z + 0.066, 0.104, 0.032);
  disc(p, 0x8f4e1f, 0, y, z + 0.08, 0.041, 0.037);
}

function sailingShip(p: Sculpture): void {
  const y = 1.384,
    z = 0.249;
  p.box(navy, 0, y - 0.174, z, 0.951, 0.083, 0.334);
  p.box(gold, 0, y - 0.123, z, 0.944, 0.028, 0.335);
  p.soft(0x743423, 0, y, z, 0.681, 0.168, 0.173);
  for (const s of [-1, 1]) {
    p.soft(0x743423, s * 0.313, y + 0.031, z, 0.242, 0.138, 0.17).rotation.z = s * 0.367;
    p.between(cream, [s * 0.391, y + 0.14, z], [0, y + 0.539, z], 0.011);
  }
  p.post(ochre, 0, y + 0.412, z, 0.019, 0.738);
  p.box(signal, 0.091, y + 0.743, z, 0.189, 0.084, 0.019);
  // A pair of cambered sails on the little model brig.
  for (let n = 0; n < 8; n++) {
    const w = 0.304 - n * 0.033;
    for (const side of [-1, 1])
      p.box(
        side < 0 ? cream : 0xf8d594,
        side * (0.018 + w * 0.5),
        y + 0.158 + n * 0.068,
        z + 0.078 * Math.sin(n * 0.45),
        w,
        0.078,
        0.025,
      );
  }
  for (let n = -2; n <= 2; n++) p.orb(gold, n * 0.108, y + 0.003, z + 0.088, 0.021);
}

function anchor(p: Sculpture, y: number): void {
  const z = 0.249;
  p.ring(navy, 0, y + 0.373, z, 0.095);
  p.post(navy, 0, y + 0.018, z, 0.043, 0.61);
  p.box(ochre, 0, y + 0.186, z, 0.536, 0.059, 0.063);
  for (const s of [-1, 1]) {
    p.between(navy, [0, y - 0.29, z], [s * 0.262, y - 0.193, z], 0.035);
    p.between(navy, [s * 0.262, y - 0.193, z], [s * 0.368, y - 0.044, z], 0.036);
    p.point(navy, s * 0.368, y - 0.044, z, 0.106, 0.188).rotation.z = -s * 0.341;
  }
}

function lifebuoy(p: Sculpture, y: number): void {
  const z = 0.204;
  p.ring(0x9d7640, 0, y, z - 0.043, 0.427);
  p.ring(cream, 0, y, z, 0.343);
  p.ring(cream, 0, y, z + 0.034, 0.329);
  p.ring(cream, 0, y, z, 0.293);
  for (let n = 0; n < 24; n++) {
    const x = Math.sin((turn * n) / 24),
      h = Math.cos((turn * n) / 24);
    const dx = Math.sin((turn * (n + 1)) / 24),
      dh = Math.cos((turn * (n + 1)) / 24);
    if (n % 6 < 3) {
      p.between(signal, [x * 0.321, y + h * 0.321, z + 0.013], [dx * 0.321, y + dh * 0.321, z + 0.013], 0.076);
      p.orb(signal, x * 0.321, y + h * 0.321, z + 0.013, 0.074);
    }
    if (n % 6 === 1) p.between(ochre, [x * 0.377, y + h * 0.377, z], [x * 0.432, y + h * 0.432, z - 0.027], 0.021);
  }
}

/** A small painted seascape in the thick lip of the porthole. */
function porthole(p: Sculpture): void {
  const y = 1.721;
  disc(p, navy, 0, y, 0.084, 0.481, 0.16);
  disc(p, ochre, 0, y, 0.176, 0.457, 0.06);
  disc(p, 0x4895af, 0, y, 0.209, 0.366, 0.041);
  p.ring(gold, 0, y, 0.236, 0.406);
  p.ring(0x193c51, 0, y, 0.225, 0.339);
  for (let n = 0; n < 10; n++) {
    const a = (n * turn) / 10;
    p.orb(0x8d5128, 0.412 * Math.cos(a), y + 0.412 * Math.sin(a), 0.269, 0.027, 0.027, 0.014);
  }
  // Strips clipped to the radius keep the horizon level behind the rim.
  for (let n = -5; n <= 5; n++) {
    const u = n * 0.053;
    p.box(
      n < 0 ? 0x287394 : n === 0 ? 0xffd595 : 0x9ad1e1,
      0,
      y + u,
      0.237,
      2 * Math.sqrt(0.307 ** 2 - u * u),
      0.056,
      0.009,
    );
  }
  p.orb(0xffde79, 0.107, y + 0.113, 0.251, 0.073, 0.073, 0.013, true);
  for (let i = 0; i < 5; i++)
    p.box(0xffe4a2, 0.097 + 0.018 * Math.cos(i * 3), y - i * 0.049, 0.259, 0.099 - 0.009 * i, 0.014, 0.011);
  for (const s of [-1, 1]) p.between(navy, [-0.14, y + 0.103, 0.246], [-0.14 + s * 0.06, y + 0.157, 0.246], 0.011);
  p.box(ochre, -0.382, y, 0.256, 0.062, 0.146, 0.067);
}

export function towerPanel(p: Sculpture, id: string, i: number, j: number, north: boolean, h: number): void {
  if (h < 1.04) return;
  const lift = h - 0.812;
  const count = Math.ceil(lift / 0.23);
  for (let k = 0; k < count; k++)
    p.box(
      vary(0xf0ecdc, k + i, j, 0.103),
      0,
      0.812 + (lift * (k + 0.5)) / count,
      0.032,
      1.003,
      lift / count - 0.014,
      0.038,
    );
  if (h > 1.6) {
    p.box(signal, 0, h - 0.234, 0.083, 1.013, 0.106, 0.053);
    p.box(navy, 0, h - 0.117, 0.092, 1.013, 0.069, 0.111);
    p.box(gold, 0, 0.845, 0.086, 1.013, 0.022, 0.091);
  }
  if (!north) return;
  const lantern = id === 'lamp_in';
  if (j === 1) {
    if (lantern) {
      // Two arched windows on the map already have their own models.
      if (i === 5) {
        disc(p, navy, 0, 1.719, 0.121, 0.381, 0.088);
        p.ring(gold, 0, 1.719, 0.169, 0.379);
        const spark = star(gold, 0.284, 8);
        spark.position.set(0, 1.719, 0.18);
        p.add(spark);
      } else if (i === 3) anchor(p, 1.715);
    } else if (i === 5) {
      if (id === 'keeper_in') sailingShip(p);
      else wheel(p, 1.744);
    } else if (i === 4 || i === 6) porthole(p);
    else anchor(p, 1.756);
  } else if (j === 2) return;
  else if (i < 3 && id !== 'keeper_in') lifebuoy(p, 1.744);
  else if (id === 'keeper_in') p.add(painting(0, 1.714, 0.131, 0.961, 0.683, i > 4));
  else if (!lantern) porthole(p);
}

function pennants(p: Sculpture, left: number, right: number, top: number, z: number, drop: number): void {
  const n = Math.round((right - left) / 0.455);
  const colour = [signal, cream, 0x226c81, 0xe79831, 0x388472];
  const flags = new T.Shape();
  flags.moveTo(-0.16, 0);
  flags.lineTo(0, -0.347);
  flags.lineTo(0.16, 0);
  flags.closePath();
  const geo = new T.ExtrudeGeometry(flags, { depth: 0.019, bevelEnabled: false });
  const height = (u: number) => top - drop * Math.sin(u * Math.PI);
  for (let i = 0; i < n; i++) {
    const x = left + ((right - left) * i) / n,
      dx = (right - left) / n;
    const y = height(i / n),
      end = height((i + 1) / n);
    p.between(0xb5985a, [x, y, z], [x + dx, end, z], 0.013);
    const flag = new T.Mesh(geo, new T.MeshStandardMaterial({ color: colour[(i + 1) % colour.length] }));
    flag.position.set(x + 0.5 * dx, (y + end) / 2, z);
    flag.rotation.set(-0.227 - 0.118 * Math.sin(i * 3.6), 0.156 * Math.sin(i * 2.14), Math.atan2(end - y, dx));
    p.add(flag);
  }
}

/** Back and side rails drop away to preserve the route off the platform. */
export function balcony(p: Sculpture, f: Finish, north: boolean, side: boolean, h: number): void {
  const y = north ? 0.95 : side ? Math.min(0.858, h) : 0.163;
  p.box(f.pine, 0, 0.072, 0, 1.016, 0.148, 0.179);
  if (y < 0.17) return;
  const end = side && y < 0.659;
  for (const s of [-1, 1]) {
    p.box(f.walnut, s * 0.466, y * 0.5, 0, 0.099, y + 0.08, 0.129);
    p.box(f.edge, s * 0.466, y * 0.92, 0, 0.117, 0.052, 0.154);
  }
  p.box(f.dark, 0, y, -0.017, 1.04, 0.066, 0.189);
  p.box(f.pine, 0, y + 0.048, -0.017, 1.042, 0.048, 0.199);
  if (end) return;
  for (const level of [0.39, 0.746]) {
    for (let n = 0; n < 4; n++) {
      const rope = (i: number): [number, number, number] => [
        i * 0.228 - 0.456,
        level * y - 0.109 * Math.sin(i * 0.785),
        0.06,
      ];
      p.between(0xdcb776, rope(n), rope(n + 1), 0.029);
    }
  }
}

export function deckDetails(p: Sculpture, id: string, w: number): void {
  const tree = id === 'tree_in';
  const pole = tree ? 0x5f3722 : navy;
  for (const x of [1.141, w - 1.141]) {
    p.post(pole, x, 1.375, 1.051, tree ? 0.162 : 0.092, 2.75, true);
    p.post(gold, x, 2.636, 1.051, 0.132, 0.074);
    p.orb(gold, x, 2.822, 1.051, 0.083, 0.142, 0.083);
    p.post(ochre, x, 0.932, 1.051, 0.171, 0.066);
    if (tree) {
      const sign = x < 2 ? 1 : -1;
      const branch: [number, number, number] = [x + sign * 0.571, 2.628, 1.11];
      p.between(pole, [x, 1.955, 1.05], branch, 0.101);
      for (let i = 0; i < 2; i++) {
        const canopy = makePlant('bush', 1, 1, (i + Math.floor(x)) % 5, false)!;
        canopy.position.set(branch[0] + (i - 0.5) * 0.765, 2.446 + i * 0.094, 1.036);
        canopy.scale.set(1.137, 1, 1.147);
        p.add(canopy);
      }
      creeper(p, 6, x + sign * 0.29, 2.78, 1.32, 1.12);
      creeper(p, 8, x + sign * 0.931, 2.7, 1.246, 0.648);
    } else sconce(p, x, 1.976, 1.098);
  }
  pennants(p, 1.141, w - 1.141, 2.671, 1.123, 0.38);
  if (tree) {
    const mat = runner(2.068, 1.325, 0x24605a);
    mat.position.set(4.524, 0, 3.069);
    p.add(mat);
  } else compass(p, w * 0.5, 3.239, 1.027);
}

/** Eight brass and ivory points set into a flat enamel disc. */
export function compass(model: Sculpture, x: number, z: number, r: number): void {
  const p = new Sculpture();
  const band = (c: number, rr: number, y: number) => {
    const m = new T.Mesh(new T.CylinderGeometry(rr, rr, 0.006, 64), new T.MeshStandardMaterial({ color: c }));
    m.position.y = y;
    p.add(m);
  };
  band(navy, 1, 0.005);
  band(ochre, 0.973, 0.01);
  band(navy, 0.941, 0.015);
  band(gold, 0.783, 0.02);
  band(0x315467, 0.76, 0.024);
  for (let i = 0; i < 48; i++) {
    const a = (i * turn) / 48;
    p.box(
      i % 6 ? gold : cream,
      Math.sin(a) * 0.867,
      0.024,
      -Math.cos(a) * 0.867,
      i % 6 ? 0.02 : 0.057,
      0.008,
      i % 6 ? 0.049 : 0.118,
    ).rotation.y = -a;
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * turn) / 8;
    for (const s of [-1, 1]) {
      const point = new T.Shape();
      point.moveTo(0, 0.024);
      point.lineTo(s * 0.128, 0.138);
      point.lineTo(0, i % 2 ? 0.512 : 0.74);
      point.closePath();
      const face = new T.Mesh(
        new T.ShapeGeometry(point),
        new T.MeshStandardMaterial({ color: s < 0 ? (i === 0 ? signal : gold) : cream }),
      );
      face.rotation.set(-Math.PI / 2, 0, -a, 'XYZ');
      face.position.y = i % 2 ? 0.031 : 0.029;
      p.add(face);
    }
  }
  band(gold, 0.132, 0.034);
  band(ochre, 0.083, 0.039);
  p.scale.set(r, 1, r);
  p.position.set(x, 0, z);
  model.add(p);
}
