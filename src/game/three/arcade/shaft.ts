import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { Sculpture, vary } from '../sculpt.ts';
import { star } from '../decoration.ts';

const oak = 0x844e31,
  rail = 0x525362,
  iron = 0x37323c,
  light = 0xbdc7cc,
  bronze = 0xa56938,
  gold = 0xf1bb6b;
export const ties = 8.4;
export const width = 2.514;
export const gauge = 0.603;
const edge = 4.694;
const sides = [-1, 1];
export const length = ties / 9;
export function track() {
  // One sleeper and the two steel runners above it. Adjacent sleepers
  // meet on a common section plane across all three tracks.
  const ties = length;
  const m = new Sculpture();
  const floor = m.box(0x68514a, 0, -0.582, -ties * 0.5, 12.927, 0.455, ties + 0.012);
  floor.material = floor.material.clone();
  floor.material.name = 'quarried-granite';
  for (const i of [-1, 0, 1]) {
    const x = width * i;
    const j = 2;
    {
      const z = -ties * 0.5;
      m.box(vary(oak, i, j, 0.215), x, -0.248, z, 2.042, 0.203, 0.32).rotation.y = hash2(i, j, 47) * 0.036 - 0.018;
      for (const d of sides) {
        m.box(iron, x + gauge * d, -0.123, z, 0.244, 0.05, 0.244);
        m.post(bronze, x + (gauge + 0.096) * d, -0.098, z, 0.034, 0.072);
      }
    }
    for (const s of sides) {
      const xx = x + gauge * s;
      m.box(iron, xx, -0.115, -ties * 0.5, 0.186, 0.052, ties + 0.006);
      m.box(rail, xx, -0.063, -ties * 0.5, 0.089, 0.098, ties + 0.008);
      m.box(light, xx, -0.019, -ties * 0.5, 0.154, 0.039, ties + 0.009);
      m.box(0xeee1c3, xx + 0.055, -0.001, -ties * 0.5, 0.025, 0.007, ties + 0.009);
    }
  }
  return m;
}

function torch(m: Sculpture, x: number, y: number, z: number, s = 1) {
  m.post(iron, x, y, z, 0.186 * s, 0.617 * s);
  m.post(0xffc35a, x, y, z, 0.197 * s, 0.419 * s);
  m.orb(0xffdc82, x, y, z, 0.204 * s, 0.247 * s, 0.204 * s, true);
  m.orb(0xfff2b3, x, y, z, 0.21 * s, 0.192 * s, 0.21 * s, true);
  m.point(bronze, x, y + 0.372 * s, z, 0.299 * s, 0.21 * s);
  for (let j = 0; j < 6; j++)
    m.post(iron, x + 0.209 * Math.cos(j * 1.047) * s, y, z + 0.209 * Math.sin(j * 1.047) * s, 0.016 * s, 0.439 * s);
  for (const sign of sides) m.post(bronze, x, y + sign * 0.267 * s, z, 0.264 * s, 0.101 * s);
  m.ring(bronze, x, y + 0.538 * s, z, 0.107 * s);
}
export function truss() {
  const timber = new Sculpture(),
    metal = new Sculpture();
  for (const side of sides) {
    const x = edge * side;
    timber.box(oak, x, 2.731, 0, 0.489, 6.681, 0.611);
    timber.box(0x6c432c, x, 2.458, -ties * 0.5, 0.238, 0.328, ties);
    timber.box(0x673b28, x, 0.496, -ties * 0.5, 0.245, 0.28, ties);
    timber.between(0x71402e, [x, 2.324, -ties + 0.174], [x, 0.649, -0.184], 0.181, true);
    timber.between(oak, [x, 3.274, 0], [x * 0.547, 5.406, 0], 0.339, true);
    timber.box(0x5c341f, x, 5.04, 0, 0.779, 0.851, 0.751);
    for (const y of [0.12, 1.48, 3.375, 4.912]) {
      metal.box(iron, x, y, 0, 0.554, 0.209, 0.646);
      for (const s of sides) metal.orb(gold, x + 0.16 * s, y, 0.347, 0.053, 0.053, 0.029);
    }
    metal.between(iron, [x, 3.427, 0.226], [x - 0.595 * side, 3.427, 0.311], 0.04);
    metal.post(iron, x - 0.485 * side, 3.263, 0.321, 0.024, 0.419);
    torch(metal, x - 0.485 * side, 2.592, 0.321, 1.048);
  }
  const crown = new Sculpture();
  crown.box(oak, 0, 5.502, 0, 10.29, 0.664, 0.724);
  crown.box(0x4a3225, 0, 5.745, -ties * 0.5, 0.271, 0.293, ties);
  for (const x of [-3.925, -2.316, -0.298, 0.298, 2.316, 3.925]) {
    crown.box(iron, x, 5.504, 0, 0.245, 0.721, 0.748);
    for (const y of [5.296, 5.691]) crown.orb(0xbaa083, x, y, 0.38, 0.048, 0.048, 0.025);
  }
  for (let j = 0; j < 15; j++) {
    const x = (j - 7) * 0.611;
    const y = 5.129 - 0.412 * (1 - (x / 4.28) ** 2);
    const nx = x + 0.611;
    if (j !== 14) crown.between(0x292328, [x, y, 0.18], [nx, 5.129 - 0.412 * (1 - (nx / 4.28) ** 2), 0.18], 0.019);
    if (j % 3 === 1) {
      crown.post(iron, x, y - 0.043, 0.18, 0.056, 0.101);
      crown.orb(0xffc988, x, y - 0.132, 0.18, 0.072, 0.087, 0.072, true);
    }
  }
  return { timber, metal, crown };
}
function crystal(m: Sculpture, x: number, z: number, shade: number, s: number, lean: number) {
  const geo = new T.CylinderGeometry(0.168 * s, 0.195 * s, 1.18 * s, 5, 1, false);
  geo.translate(0, 0.59 * s, 0);
  const part = new T.Mesh(geo, new T.MeshStandardMaterial({ color: shade, emissive: shade, emissiveIntensity: 0.171 }));
  part.position.set(x, -0.36, z);
  m.add(part);
  part.rotation.z = lean;
  const high = m.point(
    shade,
    x - Math.sin(lean) * 1.39 * s,
    -0.36 + Math.cos(lean) * 1.39 * s,
    z,
    0.193 * s,
    0.462 * s,
  );
  high.rotation.z = lean;
  const facet = m.point(
    shade,
    x - Math.sin(lean) * 1.41 * s,
    -0.36 + Math.cos(lean) * 1.41 * s,
    z + 0.027 * s,
    0.176 * s,
    0.421 * s,
  );
  facet.material = new T.MeshStandardMaterial({ color: shade, emissive: shade, emissiveIntensity: 0.672 });
  facet.rotation.z = lean;
}
export function seam(seed: number) {
  const ridge = new Sculpture(),
    crystals = new Sculpture();
  const walls = [0x423944, 0x574450, 0x454457, 0x505166, 0x5d5251];
  const jewels = [0x29c2ca, 0x719dff, 0xbf6be6, 0xffb03e];

  for (let i = 0; i < 162; i++) {
    const x = hash2(i, seed, 15) * 9.35 - 4.675,
      z = -hash2(i, seed, 9) * ties;
    const v = hash2(i, seed, 53);
    ridge
      .box(vary(walls[i % 5]!, i, seed, 0.41), x, -0.367, z, 0.062 + v * 0.224, 0.048 + v * 0.174, 0.129 + v * 0.15)
      .rotation.set(v, 0.852 * v, 0.161);
  }
  for (const side of sides) {
    ridge.box(0x413e4a, side * 7.21, 3.152, -ties * 0.5, 1.81, 8.81, ties + 0.04);
    for (let i = 0; i < 30; i++) {
      const f = hash2(i, seed, 812),
        u = hash2(i, seed, 12);
      const x = (5.72 + 0.641 * u) * side;
      const z = -(i % 5) * 1.762 - 0.541;
      const y = Math.floor(i / 5) * 1.386 - 0.218;
      const c = vary(walls[(i + seed) % 5]!, i, seed, 0.351);
      ridge
        .soft(c, x, y, z, 1.183 + u * 0.812, 1.502 + f, 1.866 + u)
        .rotation.set(0.34 * f, 0.074 + f * 0.426, (u - 0.5) * 0.522);
      if (i < 5) ridge.orb(c, (4.727 + u * 0.687) * side, -0.416, z, 0.662 + f * 0.724, 0.42 + u * 1.39, 0.746 + u);
    }
    const n = side < 0 ? 3 : 5;
    const colour = jewels[(seed + n) % jewels.length]!;
    for (let i = 0; i < n; i++) {
      const f = hash2(i, seed, 891);
      crystal(
        crystals,
        side * (4.257 + 0.33 * f),
        -2 - (i + 0.5) * 0.569,
        colour,
        0.861 + 1.031 * f,
        0.232 * Math.sin(i * 2.61) * side,
      );
    }
    for (let i = 0; i < 10; i++) {
      const v = hash2(i, seed, 6);
      ridge.point(
        walls[i % 5]!,
        side * (2.186 + v * 3.684),
        6.669,
        -0.773 * i,
        0.266 + v * 0.488,
        1.798 + 0.936 * hash2(i, seed, 19),
      ).rotation.x = Math.PI;
    }
  }
  ridge.box(0x352f38, 0, 7.581, -ties * 0.5, 15, 2.218, ties + 0.01);
  return { ridge, crystals };
}
export function wagon() {
  const wood = new Sculpture(),
    trim = new Sculpture();
  wood.box(0x6a3926, 0, 0.414, 0, 1.454, 0.171, 1.659);
  trim.box(iron, 0, 0.313, 0, 1.456, 0.092, 1.678);
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      const y = 0.521 + j * 0.184;
      wood.box(vary(0x975835, s, j, 0.117), 0, y, s * (0.801 + j * 0.022), 1.486 + 0.033 * j, 0.172, 0.119).rotation.x =
        0.113 * s;
      wood.box(vary(oak, j, s, 0.146), s * (0.721 + j * 0.016), y, 0, 0.094, 0.166, 1.608 + 0.055 * j).rotation.z =
        -s * 0.088;
    }
    trim.box(rail, s * 0.803, 1.182, 0, 0.124, 0.109, 1.981);
    trim.box(rail, 0, 1.182, 0.914 * s, 1.746, 0.109, 0.146);
    trim.box(0xd89955, 0, 1.247, 0.913 * s, 1.731, 0.026, 0.157);
    trim.box(light, 0, 0.449, 0.872 * s, 1.52, 0.112, 0.088);
    for (const d of sides) {
      trim.box(iron, s * 0.641, 0.793, d * 0.902, 0.119, 0.702, 0.064).rotation.x = d * 0.122;
      trim.box(rail, s * 0.811, 0.776, d * 0.754, 0.072, 0.79, 0.129).rotation.z = -s * 0.111;
      for (const y of [0.546, 0.974])
        trim.orb(gold, s * 0.641, y, d * (0.932 + (y - 0.786) * 0.139), 0.041, 0.041, 0.029);
      trim.post(iron, 0, 0.242, s * 0.553, 0.064, 1.599).rotation.z = Math.PI / 2;
    }
  }
  trim.orb(bronze, 0, 0.801, 0.966, 0.223, 0.223, 0.027);
  trim.orb(0x22232e, 0, 0.801, 1.001, 0.189, 0.189, 0.024);
  const badge = star(gold, 0.153, 5, true);
  badge.position.set(0, 0.801, 1.028);
  trim.add(badge);
  trim.between(iron, [0.786, 1.246, -0.597], [0.786, 2.053, -0.597], 0.023);
  trim.between(iron, [0.786, 2.053, -0.597], [1.035, 2.053, -0.597], 0.021);
  const lamp = new Sculpture();
  torch(lamp, 1.023, 1.64, -0.597, 0.668);
  return { wood, trim, lamp };
}
export function wheel() {
  const m = new Sculpture();
  for (const [c, x, r, h] of [
    [iron, 0, 0.254, 0.169],
    [rail, 0.088, 0.226, 0.037],
    [bronze, 0.115, 0.084, 0.047],
    [light, 0.142, 0.041, 0.031],
  ] as const) {
    m.post(c, x, 0, 0, r, h).rotation.z = Math.PI / 2;
  }
  for (let j = 0; j < 5; j++) {
    m.box(iron, 0.117, 0, 0, 0.041, 0.032, 0.373).rotation.x = j * 1.257;
    m.orb(gold, 0.121, 0.171 * Math.cos(j * 1.257), 0.171 * Math.sin(j * 1.257), 0.024);
  }
  return m;
}
export function prize(kind: number) {
  const m = new Sculpture();
  if (kind === 1) {
    // A cut emerald with a broad table, a bevel and a pointed pavilion.
    const colours = [0x00a873, 0x48ffd2, 0x29cf86, 0x82fddb, 0x00cfa2, 0xbdfffa, 0x15dcaf, 0x68ffbe];
    const p = (j: number, r: number, y: number) => [r * Math.cos(0.785398 * j), y, r * Math.sin(0.785398 * j)];
    const face = (a: number[], b: number[], c: number[], color: number, shine: number) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c], 3));
      g.computeVertexNormals();
      m.add(new T.Mesh(g, new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: shine })));
    };
    for (let j = 0; j < 8; j++) {
      const a = p(j, 0.437, 0.072),
        b = p(j + 1, 0.437, 0.072),
        c = p(j, 0.276, 0.313),
        d = p(j + 1, 0.276, 0.313);
      face(b, a, [0, -0.427, 0], colours[(j * 2) % 8]!, j % 2 ? 0.71 : 0.26);
      face(a, b, c, colours[(j + 2) % 8]!, 0.873);
      face(c, b, d, colours[(j + 5) % 8]!, 0.59);
      face(d, c, [0, 0.313, 0], 0x9efff5, 1);
    }
    for (let j = -1; j <= 1; j += 2) {
      const glint = star(0xb4ffea, 0.09, 4, true);
      glint.position.set(j * 0.411, j * 0.233, 0.194);
      m.add(glint);
    }
  } else if (kind === 2) {
    torch(m, 0, 0, 0, 1.34);
    const badge = star(0xfff0a2, 0.127, 5, true);
    badge.position.set(0, 0.012, 0.297);
    m.add(badge);
  } else {
    m.soft(0x54404a, 0, 0.399, 0, 1.215, 0.829, 0.882).rotation.set(0, 0.21, 0.106);
    m.orb(0x714943, -0.341, 0.536, -0.021, 0.564, 0.479, 0.594);
    m.orb(0x65515a, 0.312, 0.816, 0.071, 0.546, 0.547, 0.579);
    for (let j = -1; j <= 1; j++) m.orb(0x635154, j * 0.581, 0.22, 0.317, 0.286, 0.315, 0.29);
    for (const s of sides) m.soft(0xff583b, 0, 0.737, 0.676, 0.101, 0.716, 0.045, true).rotation.z = s * 0.797;
  }
  return m;
}
export function finishArch() {
  const m = new Sculpture();
  for (const s of sides) {
    m.post(0x944032, s * 3.968, 2.218, 0, 0.147, 4.799);
    for (let j = 0; j < 8; j++) m.post(ivory, s * 3.968, 0.245 + j * 0.556, 0, 0.154, 0.249);
    m.orb(gold, s * 3.968, 4.632, 0, 0.258, 0.259, 0.258, true);
  }
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 3; j++)
      m.box((i + j) % 2 ? ivory : 0x1a2533, (i - 9.5) * 0.395, 3.493 + j * 0.381, 0, 0.397, 0.382, 0.071);
  const emblem = star(0xffcb58, 0.725, 5, true);
  emblem.position.set(0, 3.967, 0.19);
  m.add(emblem);
  return m;
}
const ivory = 0xfff8de;
