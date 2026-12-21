import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { parseTool, toolGeo } from './cast/tools.ts';
import { helmet, cuirass } from './equipment.ts';
import { dinghy } from './boat.ts';
import { flowerBox, star } from './decoration.ts';
import { plankTable, teacup } from './furniture.ts';
import { Sculpture, vary } from './sculpt.ts';

const timber = 0x815237,
  walnut = 0x613520,
  dark = 0x382121,
  wood = 0xa67140,
  metal = 0x354044;
const leaf = 0x35694a,
  teal = 0x1c5f66,
  berry = 0xa92a35,
  ink = 0x263247,
  gold = 0xd89743,
  honey = 0xffd581;
const chalk = 0xe4cea0,
  snow = 0xe6efff,
  rope = 0xddac6e,
  iron = 0x30343a;
const sides = [-1, 1];

function badge(m: Sculpture, x: number, y: number, z: number, r: number, colour = gold): void {
  m.post(dark, x, y, z, r, 0.054).rotation.x = 1.57;
  m.ring(colour, x, y, z + 0.038, r);
  const mark = star(colour, r * 0.89);
  mark.position.set(x, y, z + 0.036);
  m.add(mark);
}
// The original map puts two pictures 0.82 tiles apart. Mount miniature
// copies of the same equipment the player wears, including its material.
function pinGear(board: Sculpture, inscription: string): void {
  if (!inscription) return;
  const items = inscription.split(',');
  items.forEach((id, i) => {
    const x = (i - (items.length - 1) / 2) * 0.82;
    const mount = new T.Group();
    mount.name = id;
    mount.position.set(x, 1.15, 0.108);
    const tool = parseTool(id);
    if (tool) {
      const { matte, metal, glow } = toolGeo(tool);
      const paint = new T.MeshStandardMaterial({ vertexColors: true });
      mount.add(new T.Mesh(matte, paint), new T.Mesh(metal, paint));
      if (glow) mount.add(new T.Mesh(glow, new T.MeshBasicMaterial({ vertexColors: true })));
      mount.rotation.z = -0.649;
      mount.position.x -= 0.17;
      mount.position.y -= 0.213;
      mount.scale.setScalar(0.808);
    } else {
      const hat = id.endsWith('_helmet');
      const piece = hat ? helmet(id) : cuirass(id, null);
      piece.position.set(0, -0.202, 0);
      piece.rotation.x = hat ? -0.16 : -0.07;
      mount.scale.set(hat ? 1.4 : 1.13, hat ? 1.49 : 1.38, 0.55);
      mount.position.z = 0.195;
      mount.add(piece);
    }
    board.soft(0x293849, x, 1.155, 0.031, 0.747, 0.892, 0.045);
    for (const side of sides) board.orb(gold, x + side * 0.304, 1.526, 0.057, 0.027);
    board.add(mount);
  });
}

function board(m: Sculpture, id: string, w: number, winter: boolean, inscription: string): void {
  const half = w / 2 - 0.145;
  for (const s of sides) {
    m.post(walnut, s * (half - 0.091), 0.876, 0, 0.084, 1.758);
    for (const y of [0.051, 0.327, 0.617]) m.post(metal, s * (half - 0.091), y, 0, 0.098, 0.07);
  }
  for (let i = 0; i < 8; i++)
    m.box(vary(timber, i, 7), half * ((i + 0.5) / 4 - 1), 1.171, -0.044, half / 4 - 0.01, 1.029, 0.121);
  for (const s of sides) {
    m.box(walnut, 0, 1.145 + s * 0.523, 0, half * 2 + 0.13, 0.094, 0.209);
    m.box(wood, s * half, 1.156, 0, 0.078, 1.085, 0.215);
    m.orb(brassTint, s * half, 0.654, 0.104, 0.033);
    const z = s * 0.157;
    const tile = m.box(id === 'bounty_board' ? berry : teal, 0, 1.789, z, 2 * half + 0.259, 0.098, 0.379);
    tile.rotation.x = s * 0.379;
    if (winter) m.soft(snow, 0, 1.847, z, 2 * half + 0.266, 0.079, 0.382).rotation.x = s * 0.379;
  }
  m.post(walnut, 0, 1.881, 0, 0.072, 2 * half + 0.273).rotation.z = 1.57;
  if (id === 'fish_board') {
    m.box(ink, 0, 1.138, 0.058, half * 1.814, 0.836, 0.041);
    for (let i = -1; i <= 1; i++) {
      const z = 0.146,
        y = 1.144 + i * 0.219;
      const col = i === 0 ? 0x7dbec6 : i < 0 ? 0xee8962 : chalk;
      m.orb(col, -0.101, y, z, 0.36, 0.087, 0.032);
      for (const s of sides) m.orb(col, -0.483, y + s * 0.047, z, 0.109, 0.041, 0.024).rotation.z = -s * 0.45;
      m.orb(iron, 0.132, y + 0.006, z + 0.026, 0.021);
      m.box(gold, 0.472, y, z, 0.28, 0.03, 0.023);
    }
  } else if (id === 'gear_board') {
    pinGear(m, inscription);
  } else {
    const wanted = id === 'bounty_board';
    for (let i = 0; i < 5; i++) {
      const x = i < 3 ? (i - 1) * half * 0.579 : (i - 3.5) * half * 0.61;
      const y = i < 3 ? 1.335 : 0.941;
      const sheet = new Sculpture();
      sheet.box(i % 2 ? 0xdfb873 : chalk, 0, 0, 0, 0.382, 0.459, 0.025);
      sheet.post(berry, 0, 0.19, 0.024, 0.027, 0.029).rotation.x = 1.57;
      if (wanted) {
        sheet.orb(walnut, 0, 0.02, 0.019, 0.106, 0.109, 0.017);
        for (const s of sides) sheet.orb(chalk, s * 0.04, 0.029, 0.032, 0.022);
      } else {
        sheet.box(i % 2 ? berry : teal, -0.068, 0.091, 0.022, 0.144, 0.044, 0.019);
        for (let j = 0; j < 3; j++)
          sheet.box(walnut, 0, 0.026 - j * 0.043, 0.023, j === 2 ? 0.176 : 0.264, 0.013, 0.014);
      }
      sheet.box(timber, 0, -0.128, 0.016, 0.225, 0.025, 0.019);
      sheet.position.set(x, y, 0.106 + i * 0.013);
      sheet.rotation.z = 0.252 * Math.cos(i * 8.56);
      m.add(sheet);
    }
  }
  badge(m, 0, 1.764, 0.202, 0.146, honey);
}

function post(m: Sculpture, id: string, winter: boolean): void {
  m.post(0x656059, 0, 0.094, 0, 0.148, 0.188, true);
  m.post(walnut, 0, 0.859, 0, 0.071, 1.578, true);
  for (const y of [0.222, 0.61, 1.41]) m.post(metal, 0, y, 0, 0.081, 0.067);
  m.orb(gold, 0, 1.663, 0, 0.082);
  if (id === 'game_post') {
    m.box(ink, 0, 1.17, 0.117, 0.519, 0.484, 0.088).rotation.z = 0.785;
    m.box(gold, 0, 1.17, 0.17, 0.453, 0.453, 0.035).rotation.z = 0.785;
    badge(m, 0, 1.177, 0.19, 0.222, honey);
    m.box(berry, 0.163, 1.63, 0, 0.357, 0.218, 0.044);
    return;
  }
  if (id !== 'signpost') {
    m.box(walnut, 0, 1.084, 0.068, 0.977, 0.561, 0.118);
    m.box(wood, 0, 1.094, 0.129, 0.891, 0.474, 0.038);
    for (let j = 0; j < 3; j++) m.box(chalk, 0.108, 1.198 - j * 0.103, 0.154, j === 2 ? 0.276 : 0.382, 0.034, 0.027);
    badge(m, -0.264, 1.084, 0.134, 0.129, honey);
    if (winter) m.soft(snow, 0, 1.384, 0.069, 1.032, 0.087, 0.168);
    return;
  }
  for (const s of sides) {
    const y = 1.099 + s * 0.198;
    const side = new Sculpture();
    const r = new T.Shape();
    r.moveTo(-0.392, -0.145);
    r.lineTo(0.371, -0.145);
    r.lineTo(0.531, 0);
    r.lineTo(0.371, 0.145);
    r.lineTo(-0.392, 0.145);
    r.closePath();
    const geo = new T.ExtrudeGeometry(r, { depth: 0.088, bevelThickness: 0.016, bevelSize: 0.014, bevelSegments: 1 });
    side.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color: s === 1 ? teal : 0x82342c })));
    side.box(honey, 0.118, 0, 0.111, 0.357, 0.041, 0.017);
    for (const a of sides) side.box(honey, 0.29, a * 0.04, 0.111, 0.177, 0.038, 0.018).rotation.z = -a * 0.554;
    side.orb(brassTint, -0.243, 0, 0.11, 0.041, 0.041, 0.019);
    if (winter) side.soft(snow, 0, 0.168, 0.046, 0.826, 0.059, 0.127);
    side.scale.x = s;
    side.position.set(s * 0.166, y, 0.06);
    side.rotation.y = s * 0.179;
    side.rotation.z = s * 0.061;
    m.add(side);
  }
  badge(m, 0, 1.633, 0.102, 0.134, honey);
}
const brassTint = 0xb28044;

function mailbox(m: Sculpture, winter: boolean): void {
  m.post(walnut, 0, 0.47, 0, 0.098, 0.94);
  m.post(metal, 0, 0.154, 0, 0.127, 0.298, true);
  for (const y of [0.328, 0.791]) m.post(gold, 0, y, 0, 0.124, 0.052);
  m.box(wood, 0, 0.885, 0, 0.596, 0.112, 0.763);
  m.arch(berry, 0, 0.935, 0, 0.55, 0.542, 0.691);
  m.arch(walnut, 0, 0.948, 0.35, 0.512, 0.517, 0.061);
  m.arch(0xb43731, 0, 0.969, 0.386, 0.456, 0.471, 0.034);
  m.box(dark, 0, 1.267, 0.411, 0.338, 0.043, 0.02);
  m.box(gold, 0, 1.304, 0.422, 0.387, 0.044, 0.064);
  m.box(chalk, 0, 1.125, 0.411, 0.276, 0.161, 0.023);
  for (const s of sides) m.box(wood, s * 0.064, 1.15, 0.431, 0.176, 0.012, 0.015).rotation.z = 0.56 * s;
  m.orb(berry, 0, 1.104, 0.435, 0.026, 0.026, 0.021);
  m.post(metal, 0.309, 1.39, -0.068, 0.024, 0.49);
  m.box(berry, 0.309, 1.561, 0.038, 0.058, 0.153, 0.209);
  m.orb(gold, 0.313, 1.149, -0.057, 0.061);
  if (winter) m.soft(snow, 0, 1.466, -0.03, 0.399, 0.093, 0.741);
}

function gifts(m: Sculpture, w: number, d: number, distant: boolean): void {
  for (let i = 0; i < 11; i++) {
    const upper = i >= 8;
    const h = upper ? 0.31 : 0.411 + (i % 3) * 0.072;
    const s = upper ? 0.371 : 0.552;
    const x = upper ? (i - 9) * 0.59 : ((i % 4) - 1.5) * w * 0.232;
    const z = upper ? -0.292 : (Math.floor(i / 4) - 0.5) * d * 0.364;
    const col = [berry, teal, 0x467545, 0xd28031, 0x426080][(i * 13) % 5]!;
    const ribbon = i % 2 ? honey : 0xe9e2be;
    const p = new Sculpture();
    p.constrained = distant;
    if (distant) p.box(col, 0, h / 2, 0, s, h, s);
    else p.soft(col, 0, h / 2, 0, s, h, s);
    p.box(vary(col, i, 45), 0, h - 0.036, 0, s + 0.041, 0.094, s + 0.041);
    p.box(ribbon, 0, h / 2, 0, 0.082, h + 0.051, s + 0.053);
    p.box(ribbon, 0, h / 2, 0, s + 0.053, h + 0.056, 0.088);
    for (const side of sides) {
      const bow = p.ring(ribbon, side * 0.071, h + 0.071, 0, 0.057);
      bow.scale.x *= 1.51;
      bow.rotation.z = side * 0.579;
    }
    p.orb(ribbon, 0, h + 0.071, 0, 0.042);
    p.position.set(x, upper ? 0.419 + (i - 8) * 0.072 : 0.028, z);
    p.rotation.y = Math.sin(i * 13.76) * 0.23;
    m.add(p);
  }
}

function bench(m: Sculpture, w: number, winter: boolean): void {
  for (const s of sides) {
    const x = s * (w / 2 - 0.345);
    m.between(metal, [x, 0.012, -0.241], [x, 0.43, 0.248], 0.045);
    m.between(metal, [x, 0.012, 0.241], [x, 0.43, -0.248], 0.045);
    m.between(metal, [x, 0.433, -0.227], [x, 1.028, -0.334], 0.044);
    m.box(iron, x, 0.392, 0, 0.098, 0.085, 0.688);
    m.ring(metal, x, 0.531, 0.062, 0.184).rotation.y = 1.57;
  }
  for (let i = 0; i < 4; i++) {
    m.box(vary(timber, i, 47), 0, 0.467, (i - 1.5) * 0.162, w - 0.172, 0.069, 0.144);
    if (i > 0)
      m.box(vary(timber, i, 56), 0, 0.476 + i * 0.16, -0.219 - i * 0.031, w - 0.172, 0.133, 0.067).rotation.x = -0.153;
  }
  if (winter) {
    m.soft(snow, 0, 0.524, 0, w - 0.198, 0.047, 0.563);
    m.soft(snow, 0, 1.03, -0.32, w - 0.161, 0.048, 0.097);
  }
}
function roof(m: Sculpture, x: number, y: number, z: number, w: number, d: number, winter: boolean): void {
  for (const s of sides) {
    const roof = new Sculpture();
    roof.position.set(x + s * w * 0.25, y, z);
    roof.rotation.z = -s * 0.512;
    roof.box(walnut, 0, 0, 0, w * 0.588, 0.09, d);
    const n = Math.ceil(d / 0.241);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < 4; i++) {
        roof.box(
          vary(0x92442f, i + 11 * j, 63, 0.37),
          s * w * (i - 1.5) * 0.14,
          0.071 + (3 - i) * 0.017,
          d * ((j + 0.5) / n - 0.5),
          w * 0.148,
          0.046,
          d / n - 0.006,
        );
      }
    if (winter) roof.soft(snow, 0, 0.139, 0, w * 0.572, 0.087, d - 0.048);
    m.add(roof);
  }
  m.box(walnut, x, y + w * 0.142, z, 0.177, 0.152, d + 0.075);
}
function well(m: Sculpture, winter: boolean): void {
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 13; i++) {
      const a = ((i + j * 0.5) * Math.PI * 2) / 13;
      m.box(
        vary(j === 3 ? 0x988e79 : 0x767772, i, 60 + j, 0.422),
        Math.sin(a) * 0.659,
        0.091 + j * 0.174,
        Math.cos(a) * 0.659,
        0.311,
        0.168,
        j === 3 ? 0.324 : 0.267,
      ).rotation.y = a;
    }
  }
  m.post(0x275564, 0, 0.241, 0, 0.567, 0.047);
  for (const s of sides) {
    m.post(walnut, s * 0.683, 1.104, 0, 0.079, 1.944);
    m.between(timber, [s * 0.683, 1.701, 0], [s * 0.401, 2.131, 0], 0.059, true);
  }
  m.post(wood, 0, 1.374, 0, 0.064, 1.764).rotation.z = 1.57;
  for (let j = -3; j <= 3; j++) m.ring(rope, j * 0.05, 1.373, 0, 0.106).rotation.y = 1.57;
  m.box(metal, 0.902, 1.284, 0, 0.047, 0.266, 0.071);
  m.post(wood, 0.963, 1.171, 0, 0.034, 0.158).rotation.z = 1.57;
  m.post(rope, 0, 1.159, 0.043, 0.012, 0.455);
  m.ring(iron, 0, 0.849, 0.043, 0.135);
  m.post(timber, 0, 0.731, 0.043, 0.162, 0.231);
  for (const y of [0.646, 0.826]) m.post(iron, 0, y, 0.043, 0.168, 0.026);
  m.post(dark, 0, 0.851, 0.043, 0.131, 0.014);
  roof(m, 0, 2.079, 0, 1.912, 1.472, winter);
  badge(m, 0, 2.165, 0.749, 0.141);
}
function prize(m: Sculpture, x: number, y: number, z: number, c: number): void {
  m.box(walnut, x, y + 0.046, z, 0.273, 0.093, 0.234);
  m.box(c, x, y + 0.051, z + 0.119, 0.176, 0.045, 0.014);
  m.curve(
    c,
    x,
    y + 0.081,
    z,
    [
      0.105, 0, 0.094, 0.036, 0.031, 0.079, 0.032, 0.15, 0.111, 0.197, 0.14, 0.263, 0.152, 0.389, 0.126, 0.39, 0.102,
      0.249,
    ],
    12,
  );
  for (const s of sides) m.ring(c, x + s * 0.142, y + 0.356, z, 0.071);
}
export function trophy(m: Sculpture): void {
  prize(m, 0, 0, 0, gold);
}
function display(m: Sculpture, id: string, w: number): void {
  const cups = id === 'cup_shelf';
  plankTable(m, w - 0.195, 0.759);
  if (cups) {
    for (const s of sides) m.box(walnut, s * 1.251, 1.118, -0.031, 0.078, 0.764, 0.632);
    m.box(teal, 0, 1.123, -0.291, 2.511, 0.709, 0.091);
    m.box(wood, 0, 1.463, 0, w - 0.22, 0.093, 0.692);
  }
  if (cups || id === 'prize_counter') {
    for (let i = -2; i <= 2; i++) {
      prize(m, i * 0.48, 0.773, 0.077, i === 0 ? gold : Math.abs(i) === 1 ? 0xb4bbb9 : 0xac7753);
      if (cups) prize(m, i * 0.48, 1.513, 0.022, i % 2 ? 0x979d9d : gold);
    }
  } else {
    flowerBox(m, -0.643, 0.891, 0, 1.134, 6);
    teacup(m, 0.136, 0.772, 0.161, chalk);
    m.box(berry, 0.772, 0.824, 0.104, 0.625, 0.093, 0.386);
    m.box(chalk, 0.704, 0.881, 0.121, 0.597, 0.061, 0.317).rotation.y = 0.32;
    m.ring(gold, 0.773, 0.919, 0.103, 0.129).rotation.x = 1.57;
    m.between(walnut, [0.877, 0.922, 0.133], [1.109, 0.936, 0.213], 0.02);
  }
}

function booth(m: Sculpture, winter: boolean): void {
  plankTable(m, 2.682, 1.16);
  for (const s of sides) m.box(walnut, s * 1.224, 1.141, -0.182, 0.096, 2.299, 0.104);
  for (let j = 0; j < 10; j++) {
    const x = (j - 4.5) * 0.289,
      c = j % 2 ? 0xffdd80 : leaf;
    m.box(c, x, 2.127, 0, 0.289, 0.065, 1.86).rotation.x = 0.18;
    m.box(c, x, 1.868, 0.904, 0.284, 0.242, 0.059);
    m.orb(c, x, 1.753, 0.915, 0.144, 0.086, 0.034);
    m.box(vary(wood, j, 11), x, 0.389, 0.542, 0.283, 0.708, 0.055);
    if (winter) m.soft(snow, x, 2.185, -0.214, 0.288, 0.084, 1.32).rotation.x = 0.18;
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.435;
    m.box(timber, x, 0.882, 0, 0.421, 0.129, 0.791);
    for (let j = -2; j <= 2; j++) {
      m.orb(j % 2 ? 0xe9ab22 : 0xffd154, x + j * 0.064, 1.004, 0, 0.061, 0.072, 0.225).rotation.z = j * 0.118;
      m.orb(walnut, x + j * 0.064, 1.053, 0.209, 0.034);
    }
  }
  badge(m, 0, 0.433, 0.581, 0.234);
}

export function makeTown(
  id: string,
  w: number,
  h: number,
  winter: boolean,
  inscription = '',
  distant = false,
): T.Group | null {
  const m = new Sculpture();
  switch (id) {
    case 'noticeboard':
    case 'gear_board':
    case 'bounty_board':
    case 'fish_board':
      board(m, id, w, winter, inscription);
      break;
    case 'signpost':
    case 'sign':
    case 'sign_item':
    case 'game_post':
      post(m, id === 'sign_item' ? 'sign' : id, winter);
      break;
    case 'present_pile':
      gifts(m, w, h, distant);
      break;
    case 'mailbox':
      mailbox(m, winter);
      break;
    case 'garden_bench':
    case 'bench':
      bench(m, w, winter);
      break;
    case 'well':
    case 'well_item':
      well(m, winter);
      break;
    case 'cup_shelf':
    case 'nature_table':
    case 'prize_counter':
      display(m, id, w);
      break;
    case 'banana_stand':
      booth(m, winter);
      break;
    case 'veranda':
      for (let i = -2; i <= 2; i++) m.box(vary(wood, i, 16), 0, 0.052, i * 0.198, w - 0.032, 0.122, 0.192);
      for (let i = 0; i <= 6; i++) {
        const x = (i - 3) * 0.94;
        if (i === 3) continue;
        m.post(chalk, x, 0.426, 0.442, 0.049, 0.861);
        m.orb(gold, x, 0.892, 0.442, 0.054);
        if (i < 6 && i !== 2) m.box(timber, x + 0.47, 0.753, 0.444, 0.954, 0.078, 0.082);
      }
      break;
    case 'boat':
    case 'boat_wreck': {
      const wreck = id === 'boat_wreck';
      const hull = dinghy();
      hull.rotation.y = 1.51;
      hull.scale.set(wreck ? 0.97 : 0.726, 0.914, 0.738);
      if (wreck) {
        hull.rotation.x = 0.372;
        hull.rotation.z = 0.247;
        hull.position.y = -0.066;
        m.between(timber, [-0.13, 0.041, 0], [0.62, 1.51, -0.19], 0.074);
        for (let j = 0; j < 6; j++)
          m.box(
            vary(timber, j, 7),
            j * 0.323 - 0.763,
            0.1 + hash2(j, 1) * 0.19,
            hash2(j, 3) - 0.5,
            0.118,
            0.044,
            0.908,
          ).rotation.set(j, -0.23 * j, 0.67);
      }
      m.add(hull);
      break;
    }
    case 'jetty_post':
      m.post(timber, 0, 0.393, 0, 0.167, 1.039);
      for (let i = 0; i < 4; i++) m.ring(rope, 0, 0.472 + i * 0.048, 0, 0.174).rotation.x = 1.571;
      m.post(winter ? snow : wood, 0, 0.893, 0, 0.175, 0.074);
      break;
    case 'photo_spot':
      m.post(wood, 0, 0.432, 0, 0.068, 0.852);
      m.soft(ink, 0, 1.081, 0, 0.787, 0.493, 0.145);
      m.box(ink, 0, 1.326, 0, 0.223, 0.122, 0.101);
      m.post(0x72b8c4, 0, 1.094, 0.081, 0.158, 0.061).rotation.x = 1.57;
      m.ring(gold, 0, 1.096, 0.118, 0.161);
      m.orb(chalk, 0.236, 1.226, 0.086, 0.042);
      break;
    default:
      return null;
  }
  return m;
}
