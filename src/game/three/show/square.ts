// A temporary stage on the snowy square. Geometry is grouped by shape
// and finish, including all the bulbs and needles of the Christmas tree.
import * as T from 'three';
import { TAU } from './dance.ts';

type Shape = 'box' | 'pole' | 'ball' | 'distant' | 'fir' | 'star' | 'ring';
type Stamp = { matrix: T.Matrix4; tint: T.Color };
const gold = 0xffc05d,
  white = 0xfff3d9,
  blue = 0x56eaff,
  pink = 0xff648c,
  violet = 0xcc75ff;
const colours = [gold, pink, white, blue, gold, violet] as const;
function geometry(shape: Shape) {
  switch (shape) {
    case 'ball':
      return new T.SphereGeometry(0.5, 8, 5);
    case 'pole':
      return new T.CylinderGeometry(0.5, 0.5, 1, 40);
    case 'fir':
      return needles(45, 3);
    case 'distant':
      return needles(27, 2);
    case 'ring':
      return new T.TorusGeometry(0.5, 0.009, 6, 72);
    case 'box':
      return new T.BoxGeometry(1, 1, 1);
    case 'star': {
      const star = new T.Shape();
      for (let i = 0; i <= 10; i++) {
        const a = (i * TAU) / 10,
          radius = i % 2 ? 0.245 : 0.5;
        const x = Math.sin(a) * radius,
          y = Math.cos(a) * radius;
        if (i) star.lineTo(x, y);
        else star.moveTo(x, y);
      }
      return new T.ExtrudeGeometry(star, { depth: 0.095, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 1 });
    }
  }
}

// Layered, scalloped boughs. Each ring comes to a point above the
// next snow pocket. Build one shared profile for every tree in the grove.
function needles(n: number, layers: number) {
  const verts: number[] = [],
    indices: number[] = [];
  for (let j = 0; j <= layers; j++) {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n,
        lobe = 0.5 + 0.5 * Math.cos(a * 9 + 0.32 * j),
        sprig = 0.5 + 0.5 * Math.sin(a * 19);
      const t = j / layers,
        r = 0.5 * (1 - t) * (0.823 + 0.15 * lobe + 0.056 * sprig);
      verts.push(r * Math.sin(a), t - 0.5 + (1 - t) * (0.096 - 0.176 * lobe - 0.045 * sprig), r * Math.cos(a));
      const k = n * j + i,
        m = n * j + ((i + 1) % n);
      if (j) indices.push(k - n, m - n, k, m - n, m, k);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export class Decor {
  private batches = new Map<Shape, [Stamp[], Stamp[]]>();
  private pose = new T.Object3D();
  add(
    type: Shape,
    tint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    light = 0,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
    let rows = this.batches.get(type);
    if (!rows) this.batches.set(type, (rows = [[], []]));
    const p = this.pose;
    p.position.set(x, y, z);
    p.scale.set(w, h, d);
    p.rotation.set(rx, ry, rz);
    p.updateMatrix();
    rows[light ? 1 : 0].push({ matrix: p.matrix.clone(), tint: new T.Color(tint).multiplyScalar(light || 1) });
  }
  build(scene: T.Object3D) {
    const mat = [
      new T.MeshPhongMaterial({ shininess: 22, specular: 0x33314e }),
      new T.MeshBasicMaterial({ toneMapped: false }),
    ];
    for (const [shape, rows] of this.batches) {
      const geo = geometry(shape);
      for (let j = 0; j < 2; j++) {
        const row = rows[j]!;
        if (!row.length) continue;
        const cloud = new T.InstancedMesh(geo, mat[j], row.length);
        cloud.name = 'square.' + shape + '.' + j;
        for (const [i, s] of row.entries()) {
          cloud.setMatrixAt(i, s.matrix);
          cloud.setColorAt(i, s.tint);
        }
        scene.add(cloud);
      }
    }
  }
}
function fir(d: Decor, x: number, z: number, h: number, main = false) {
  const trunk = -1.1;
  const shape = z < -7 ? 'distant' : 'fir';
  d.add('pole', 0x593550, x, trunk + h * 0.2, z, h * 0.09, h * 0.4, h * 0.09);
  for (let i = 0; i < 5; i++) {
    const w = (0.78 - i * 0.116) * h,
      y = trunk + (0.33 + i * 0.131) * h,
      len = (0.51 - i * 0.04) * h;
    d.add(shape, main ? 0x104448 : 0x0d1937, x, y, z, w, len, w);
    d.add(shape, main ? 0x356080 : 0x444d80, x, y + 0.086 * h, z, w * 0.815, len * 0.84, w * 0.815);
    if (!main) continue;
    const count = 44 - i * 6;
    for (let k = 0; k < count; k++) {
      const a = (k * TAU) / count + 0.59 * i;
      const r = w * 0.449,
        size = 0.08 + 0.015 * Math.sin(a * 13);
      if (Math.cos(a) < -0.3) continue;
      const yy = y - len * 0.44 + 0.066 * Math.cos(a * 5 + 1);
      d.add('ball', colours[(i + k) % 6]!, x + Math.sin(a) * r, yy, z + Math.cos(a) * r, size, size, size, 1.9);
      if (k % 2 === 0)
        d.add(
          'ball',
          colours[(i * 2 + k + 1) % 6]!,
          x + Math.sin(a + 0.17) * r,
          yy - 0.142,
          z + Math.cos(a + 0.17) * r,
          0.118,
        );
    }
  }
}

// The foil marquee and the soft edges of light are generated once.
export function texture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
export function haloMap() {
  return texture(128, 128, (ctx) => {
    const ramp = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    ramp.addColorStop(0, 'rgba(255,255,255,1)');
    ramp.addColorStop(0.23, 'rgba(255,255,255,.61)');
    ramp.addColorStop(0.62, 'rgba(255,255,255,.12)');
    ramp.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ramp;
    ctx.fillRect(0, 0, 128, 128);
  });
}
function marquee() {
  const map = texture(1024, 256, (c) => {
    c.translate(512, 131);
    c.transform(1, 0, -0.21, 1, 0, 0);
    c.lineJoin = 'round';
    c.font = '900 178px "Arial Black", Helvetica, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const text = 'HUNTR/X';
    c.shadowBlur = 13;
    c.shadowColor = '#d622ff';
    c.strokeStyle = '#ebbcff';
    c.lineWidth = 24;
    c.strokeText(text, 0, 9, 860);
    c.shadowBlur = 0;
    c.lineWidth = 18;
    c.strokeStyle = '#341653';
    c.strokeText(text, 0, 9, 860);
    c.lineWidth = 11;
    c.strokeText(text, 0, 0, 860);
    const foil = c.createLinearGradient(0, -84, 0, 76);
    foil.addColorStop(0, '#cefaff');
    foil.addColorStop(0.48, '#fffef4');
    foil.addColorStop(0.54, '#ffb7eb');
    foil.addColorStop(1, '#d0a4ff');
    c.fillStyle = foil;
    c.fillText(text, 0, 0, 860);
  });
  const sign = new T.Mesh(
    new T.PlaneGeometry(3.31, 0.828),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  // Keep the lettering in front of the translucent beams and confetti.
  sign.renderOrder = 1;
  sign.position.set(0, 2.78, -1.95);
  return sign;
}

export function decorate(scene: T.Scene) {
  const d = new Decor();
  // Snow, tree line and two banks of smaller firs framing the square.
  d.add('box', 0x545788, 0, -1.21, -4, 48, 0.3, 28);
  // Blue night snow catches warmer pools of light beneath the trees.
  for (let i = -8; i <= 8; i++) {
    const z = -7.32 + 0.67 * Math.cos(i * 4.11);
    d.add('ball', 0x444e8d, i * 1.4, -1.13, z, 5.16, 0.97 + 0.53 * Math.cos(i * 2.04), 4.1);
    d.add('ball', 0x707eb6, i * 1.5, -1.12, z + 1, 3.9, 0.64 + 0.27 * Math.cos(i * 1.31), 3.68);
    d.add('ball', 0x9baad5, i * 1.5 - 0.52, -1.14, z + 1.76, 2.4, 0.45 + 0.25 * Math.sin(i * 3.7), 2.51);
  }
  d.add('ball', 0x54438b, 0, -1.05, -5.4, 4.39, 0.73, 3.42);
  d.add('ball', 0x919be7, 0, -1.02, -5.41, 3.99, 0.77, 3.19);
  for (let i = 0; i < 23; i++) {
    const x = (i - 11) * 1.31;
    fir(d, x, -10.7 - 1.6 * Math.cos(i * 2), 4 + 2 * Math.sin(i * 7.3));
  }
  fir(d, 0, -5.88, 4.71, true);
  d.add('star', gold, 0, 4.03, -5.62, 0.635, 0.635, 0.635, 1.52);
  d.add('star', white, 0, 4.03, -5.51, 0.38, 0.38, 0.38, 1.18);
  for (const s of [-1, 1]) {
    fir(d, s * 5.14, -5, 4.41);
    fir(d, s * 6.08, -3.3, 3.17);
    fir(d, s * 5.1, -1.8, 2.74);
    for (let j = 0; j < 7; j++) {
      d.add(
        'ball',
        0x939de0,
        s * (4.9 + j * 0.23),
        -1.11,
        -1.13 - j * 0.81,
        2.26,
        0.65 + 0.39 * Math.sin(j * 2.21),
        1.87,
      );
    }
    // The little lit village behind the clearing.
    const x = s * 3.86,
      z = -7.96;
    d.add('box', 0x58334b, x, -0.06, z, 2.94, 1.92, 1.37);
    d.add('box', 0x452747, x, 0.75, z, 3.17, 0.36, 1.45);
    d.add('box', 0x9aabef, x, 0.92, z, 3.32, 0.21, 1.56);
    d.add('box', 0x593647, x + 0.84, 1.38, z, 0.33, 1.35, 0.44);
    d.add('box', 0xf1eaff, x + 0.84, 2.07, z, 0.449, 0.146, 0.55);
    for (const j of [-1, 1]) {
      d.add('box', 0x5c3451, x + j * 0.72, 1.48, z, 2.36, 0.24, 1.74, 0, -j * 0.71);
      d.add('box', 0xa9b8f9, x + j * 0.77, 1.65, z, 2.42, 0.196, 1.8, 0, -j * 0.71);
      for (const k of [-1, 1])
        for (const l of [-1, 1]) {
          d.add(
            'box',
            l > 0 ? 0xffce7e : 0xff934a,
            x + j * 0.73 + k * 0.164,
            0.07 + l * 0.23,
            z + 0.695,
            0.25,
            0.39,
            0.05,
            1.53,
          );
        }
    }
    d.add('box', 0x77566e, x, 1.12, z, 1.98, 0.93, 1.23);
    d.add('ball', gold, x, 1.3, z + 0.633, 0.38, 0.38, 0.09, 1.42);
    for (let j = 0; j < 11; j++)
      d.add('ball', j % 2 ? pink : gold, x - 1.42 + j * 0.284, 0.73, z + 0.81, 0.081, 0.101, 0.081, 1.74);
    // A group of parcels nestled in the snow at the foot of the tree.
    for (let j = 0; j < 5; j++) {
      const r = 0.32 + 0.16 * Math.sin(j * 1.59 + 0.12) + 0.097;
      const x = s * (0.34 + j * 0.41),
        z = -3.89 + 0.25 * Math.cos(j);
      const y = -0.96 + r * 0.5;
      d.add('box', [0xc32c6a, 0x198d9e, 0x8a3eb1][(j + (s > 0 ? 1 : 0)) % 3]!, x, y, z, r, r, r * 0.78);
      d.add('box', gold, x, y, z, 0.072, r + 0.02, r * 0.8);
      d.add('box', white, x, y + r * 0.13, z, r + 0.024, 0.049, r * 0.81);
      d.add('ball', gold, x, y + 0.51 * r, z, 0.184, 0.095, 0.098);
    }
    // Two suspended folds of fairy lights.
    for (let j = 0; j < 2; j++) {
      const n = 24,
        z = -4 - j;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const x = s * (1.21 + 5.15 * f);
        const y = 4.42 - 0.46 * j - 1.18 * Math.sin(f * Math.PI) - 0.38 * f;
        d.add(
          'box',
          0x334465,
          x,
          y,
          z,
          0.016,
          0.36,
          0.016,
          0,
          Math.PI / 2 + Math.atan2(-s * (1.18 * Math.PI * Math.cos(f * Math.PI) + 0.38), 5.15),
        );
        d.add('ball', j ? colours[i % 6]! : gold, x, y - 0.063, z, 0.078, 0.114, 0.078, 1.72);
      }
    }
  }
  d.build(scene);
  const platform = new T.Group(),
    sign = new T.Group(),
    rig = new T.Group();
  const pa = [new T.Group(), new T.Group()];
  for (const s of [-1, 1]) {
    const box = new Decor();
    // PA cabinets, cones and the small chrome caps over the drivers.
    for (let tier = 0; tier < 2; tier++) {
      const x = 0,
        y = 0.5 + 1.01 * tier;
      box.add('box', 0x1d1637, x, y, -0.16, 0.71, 0.998, 0.69);
      box.add('box', 0x090d2a, x, y, 0.2, 0.664, 0.94, 0.051);
      for (const cy of [-0.201, 0.251]) {
        const r = cy < 0 ? 0.475 : 0.25;
        box.add('pole', 0x464367, x, y + cy, 0.235, r, 0.074, r, 0, 0, Math.PI / 2);
        box.add('ring', cy < 0 ? blue : pink, x, y + cy, 0.284, r, r, r, 1.2);
        box.add('ball', 0x160e29, x, y + cy, 0.28, r * 0.56, r * 0.56, 0.091);
      }
      for (const i of [-1, 1])
        for (const j of [-1, 1]) box.add('ball', 0xc5b1df, x + i * 0.284, y + j * 0.42, 0.231, 0.04);
    }
    box.build(pa[s < 0 ? 0 : 1]!);
  }
  const beams = new Decor(),
    stars = new Decor();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const len = 0.81 + i * 0.43,
        x = s * (3.11 + i * 0.236);
      beams.add('box', 0x201741, x, len * 0.5, -1.53, 0.146, len, 0.163);
      beams.add('box', i % 2 ? blue : violet, x, len * 0.5, -1.43, 0.073, len - 0.097, 0.019, 1.14);
    }
    // Inset stars graduating towards the name at the top of the stage.
    for (let i = 0; i < 3; i++) {
      const size = 0.31 - i * 0.071;
      stars.add(
        'star',
        i === 0 ? gold : i === 1 ? pink : blue,
        s * (1.8 + 0.34 * i),
        2.78 - 0.12 * i,
        -2.05,
        size,
        size,
        size,
        1.52,
        s * (0.13 + i * 0.15),
      );
    }
  }
  stars.build(sign);
  beams.build(rig);
  const base = new Decor();
  // Round midnight lacquer stage, gold lip and two bright steps down to the snow.
  const disc = (colour: number, w: number, y: number, h: number, emission = 0) => {
    base.add('pole', colour, 0, y, -0.06, w, h, w * 0.459, emission);
  };
  disc(0x29204c, 8.64, -0.49, 0.94);
  disc(0x0d122b, 8.92, -0.92, 0.285);
  disc(0x75a6ff, 8.96, -0.82, 0.034, 1.12);
  disc(0x543570, 8.77, -0.67, 0.18);
  disc(0xff8cbe, 8.8, -0.61, 0.036, 1.42);
  disc(0x141438, 8.699, -0.29, 0.42);
  disc(0xef6dcb, 8.72, -0.16, 0.038, 1.14);
  disc(0x332c67, 8.78, -0.061, 0.105);
  disc(gold, 8.8, -0.06, 0.03, 1.5);
  disc(0x241849, 8.64, 0, 0.019);
  for (let j = 0; j < 3; j++) {
    const w = 8.35 - j * 0.18;
    base.add(
      'ring',
      j === 0 ? gold : 0x8f6baf,
      0,
      0.011,
      -0.06,
      w,
      w * 0.459,
      0.22,
      j === 0 ? 1.23 : 0,
      0,
      Math.PI / 2,
    );
  }
  for (let i = -12; i <= 12; i++) {
    const a = i * 0.102;
    base.add(
      'star',
      i % 3 === 0 ? white : gold,
      4.387 * Math.sin(a),
      -0.338,
      2.013 * Math.cos(a) - 0.06,
      0.124,
      0.124,
      0.124,
      1.22,
      0,
      0,
      a * 0.65,
    );
  }
  base.build(platform);
  sign.add(marquee());
  scene.add(platform, sign, rig, ...pa);
  return { platform, sign, rig, pa };
}
