import * as T from 'three';
import { bake, type ScenicPaint, Sculpture } from './sculpt.ts';

// Wing roots sit either side of the rib cage. Banking rotates the whole
// body, an upstroke folds the primaries back a little behind the shoulder.
function robin() {
  const m = new Sculpture();
  m.orb(0x745348, 0, 0, 0, 0.134, 0.132, 0.193);
  m.orb(0xf0daba, 0, -0.036, 0.035, 0.126, 0.112, 0.15);
  m.orb(0x66443a, 0, 0.091, 0.116, 0.132, 0.139, 0.132);
  m.orb(0xd8481c, 0, 0.015, 0.162, 0.122, 0.159, 0.105);
  m.orb(0xf48926, 0, -0.044, 0.152, 0.101, 0.095, 0.104);
  m.point(0x271c1c, 0, 0.096, 0.29, 0.031, 0.131).rotation.x = Math.PI * 0.53;
  m.orb(0x412e2a, 0, 0.034, -0.207, 0.063, 0.031, 0.141).rotation.x = 0.32;
  m.orb(0x512e26, 0, 0.051, -0.223, 0.047, 0.031, 0.152).rotation.x = 0.35;
  for (const side of [-1, 1]) {
    m.orb(0x130e14, side * 0.095, 0.129, 0.205, 0.024);
    m.orb(0xfffbe5, side * 0.108, 0.139, 0.219, 0.006);
    m.between(0x523a2a, [0.054 * side, -0.068, 0], [0.073 * side, -0.167, 0.043], 0.01);
    m.between(0x523a2a, [0.073 * side, -0.167, 0.043], [0.082 * side, -0.173, 0.103], 0.009);
  }
  return bake(m);
}

function feathers(side: number) {
  const m = new Sculpture();
  m.orb(0x7f604b, side * 0.096, 0.015, 0, 0.15, 0.041, 0.089);
  for (let i = 0; i < 7; i++) {
    const f = i / 6;
    const centre = side * (0.206 - 0.093 * f);
    const z = 0.099 - 0.225 * f;
    const plume = m.orb(i % 2 ? 0x4f3931 : 0x48302e, centre, 0.005, z, 0.182 - 0.062 * f, 0.016, 0.031);
    plume.rotation.y = side * (f * 0.58 - 0.15);
    m.orb(0xb89568, centre * 0.76, 0.032, z * 0.751, 0.037, 0.009, 0.018);
  }
  return bake(m);
}

function body() {
  const m = new Sculpture();
  m.orb(0x382533, 0, 0, 0, 0.027, 0.027, 0.116);
  m.orb(0x2a1724, 0, 0, 0.099, 0.029, 0.026, 0.032);
  for (const s of [-1, 1]) {
    m.between(0x392531, [0, 0.01, 0.107], [s * 0.056, 0.066, 0.167], 0.004);
    m.orb(0x261931, s * 0.056, 0.066, 0.167, 0.009);
  }
  return bake(m);
}
function paintedWing(side: number, c: number, d: number) {
  const m = new Sculpture();
  const squash = (col: number, x: number, y: number, z: number, w: number, h: number, a: number) => {
    const part = m.orb(col, side * x, y, z, w, 0.008, h);
    part.rotation.y = a * side;
  };
  const dark = 0x1d1921;
  squash(dark, 0.119, 0, 0.074, 0.15, 0.084, -0.46);
  squash(dark, 0.102, 0, -0.053, 0.112, 0.081, 0.62);
  for (const s of [1, -1]) {
    squash(c, 0.102, s * 0.006, 0.067, 0.112, 0.064, -0.46);
    squash(d, 0.095, s * 0.006, -0.041, 0.081, 0.061, 0.61);
    squash(0x241d23, 0.146, s * 0.012, -0.079, 0.026, 0.024, 0.3);
    squash(0xffefd9, 0.146, s * 0.017, -0.079, 0.012, 0.012, 0.3);
    for (let j = 0; j < 5; j++) {
      const a = (j / 4 - 0.5) * 1.88;
      squash(0xfff7e8, 0.12 + 0.131 * Math.cos(a), s * 0.004, 0.123 + Math.sin(a) * 0.071, 0.009, 0.009, 0.21);
    }
  }
  return bake(m);
}

export class Wings {
  readonly root = new T.Group();
  private readonly core: T.Mesh;
  private readonly left: T.Mesh;
  private readonly right: T.Mesh;
  private readonly bird: boolean;
  constructor(paint: ScenicPaint, colour?: [number, number]) {
    this.bird = !colour;
    this.root.name = colour ? 'Butterfly' : 'Robin';
    this.core = new T.Mesh(colour ? body() : robin(), paint.material);
    const side = (s: number) => {
      const geo = colour ? paintedWing(s, ...colour) : feathers(s);
      const wing = new T.Mesh(geo, paint.material);
      wing.position.set(s * (colour ? 0.013 : 0.093), colour ? 0.013 : 0.048, colour ? 0 : 0.016);
      return wing;
    };
    this.left = side(-1);
    this.right = side(1);
    for (const o of [this.core, this.left, this.right]) {
      o.castShadow = o.receiveShadow = true;
      o.customDepthMaterial = paint.depth;
      this.root.add(o);
    }
    this.root.visible = false;
  }
  fly(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, beat: number, fold = 0) {
    this.root.visible = true;
    this.root.position.set(x, y, z);
    this.root.rotation.set(pitch, yaw, roll, 'YXZ');
    const sweep = this.bird ? 0.163 + 0.21 * Math.cos(beat) : 0.085 * Math.cos(beat);
    const lift = this.bird ? 0.114 + 0.88 * Math.sin(beat) : 0.53 + 1.014 * Math.sin(beat);
    for (const wing of [this.left, this.right]) {
      const sign = wing === this.left ? -1 : 1;
      wing.rotation.set(
        -0.125 * Math.cos(beat) * (1 - fold),
        sign * T.MathUtils.lerp(sweep, 1.415, fold),
        sign * T.MathUtils.lerp(lift, -1.053, fold),
        'YZX',
      );
    }
  }
  dispose() {
    for (const o of [this.core, this.left, this.right]) o.geometry.dispose();
    this.root.clear();
  }
}
