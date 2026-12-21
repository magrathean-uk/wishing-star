// The locomotive, the open excursion coach, the wheel set and the rod bar, each baked to one geometry.
// Local frame: origin on the rail top, +Z the front of the vehicle, +X to its right, Y up. Gauge is 0.42.
import type * as T from 'three';
import { Parts } from './kit.ts';

export const GAUGE = 0.42;
/** coupled driving wheels (radius, axle heights) and where the axles lie along the engine */
export const DRIVER_R = 0.2;
export const PONY_R = 0.11;
export const COACH_R = 0.1;
export const DRIVER_Z = [-0.22, 0.16] as const;
export const PONY_Z = 0.42;
export const CRANK = 0.075;
export const CON_ROD = 0.3;
export const CYL_Z = 0.56;
export const ENGINE_REF = DRIVER_Z;
export const COACH_AXLE = 0.26;
export const COACH_FLOOR = 0.3;
/** x of the connecting and coupling rods */
export const ROD_X = 0.262;
export const COUPLING_X = 0.29;

const BURG = 0x7b2230;
const BURG_D = 0x55161f;
const BURG_L = 0x8f2c3a;
const CREAM = 0xd9c48f;
const GILT = 0xc9a24a;
const BRASS = 0xb58a3a;
const BRASS_D = 0x8a6628;
const VERD = 0x4f8c78;
const BLACK = 0x262220;
const SOOT = 0x2f2926;
const STEEL = 0x7d8388;
const STEEL_D = 0x4c5156;
const TIMBER = 0x4a3426;
const TIMBER_L = 0x6a4a30;
const GLASS = 0xffc562;
const FIRE = 0xff8a30;

/** Gilt star: a six-armed asterisk in the plane facing +X (side = 1) or -X (side = -1). */
function star(p: Parts, x: number, y: number, z: number, r: number): void {
  for (let i = 0; i < 3; i++) p.box(GILT, 0.012, 0.012, r * 2, x, y, z, { rx: (i * Math.PI) / 3, jit: 0 });
  p.box(GILT, 0.014, 0.03, 0.03, x, y, z, { jit: 0 });
}

export function buildEngine(winter: boolean): T.BufferGeometry {
  const p = new Parts(11);
  // frame, footplate and valance
  p.box(BLACK, 0.64, 0.07, 1.5, 0, 0.44, 0, { jit: 0.02 });
  for (const s of [-1, 1]) {
    p.box(BURG_D, 0.02, 0.05, 1.5, s * 0.32, 0.4, 0);
    p.box(GILT, 0.012, 0.012, 1.46, s * 0.322, 0.418, 0, { jit: 0 });
    p.box(BLACK, 0.04, 0.12, 1.2, s * 0.23, 0.34, -0.02, { jit: 0.02 });
  }
  // buffer beams, buffers and hooks
  for (const z of [0.735, -0.735]) {
    const sg = Math.sign(z);
    p.box(BURG, 0.7, 0.1, 0.045, 0, 0.4, z);
    p.box(GILT, 0.66, 0.012, 0.048, 0, 0.44, z, { jit: 0 });
    for (const s of [-1, 1]) {
      p.cyl(STEEL_D, 0.03, 0.034, 0.04, s * 0.2, 0.4, z + sg * 0.04, 'z');
      p.cyl(BRASS, 0.04, 0.04, 0.012, s * 0.2, 0.4, z + sg * 0.062, 'z');
    }
    p.box(STEEL_D, 0.05, 0.16, 0.05, 0, 0.28, z + sg * 0.02);
    p.box(STEEL_D, 0.04, 0.03, 0.08, 0, 0.2, z + sg * 0.05);
  }
  // boiler (burgundy lagging) with aged brass bands, smokebox and door
  p.cyl(BURG_L, 0.21, 0.21, 0.78, 0, 0.7, 0.13, 'z', undefined, 18);
  for (const z of [-0.2, 0.22, 0.46]) p.cyl(BRASS, 0.216, 0.216, 0.022, 0, 0.7, z, 'z', { jit: 0.03 }, 18);
  p.cyl(SOOT, 0.215, 0.215, 0.2, 0, 0.7, 0.61, 'z', undefined, 18);
  p.cyl(STEEL_D, 0.19, 0.19, 0.02, 0, 0.7, 0.71, 'z', undefined, 18);
  p.torus(BRASS, 0.185, 0.012, 0, 0.7, 0.722, 'z', undefined, 18);
  p.ball(BRASS, 0.03, 0.03, 0.025, 0, 0.7, 0.735);
  p.box(STEEL_D, 0.36, 0.014, 0.01, 0, 0.78, 0.72);
  p.box(STEEL_D, 0.36, 0.014, 0.01, 0, 0.62, 0.72);
  // saddle tank over the boiler, gilded bands, filler and the wishing star
  p.cyl(BURG, 0.275, 0.275, 0.52, 0, 0.76, 0.04, 'z', undefined, 20);
  for (const z of [-0.2, 0.28]) p.cyl(CREAM, 0.279, 0.279, 0.014, 0, 0.76, z, 'z', { jit: 0.02 }, 20);
  for (const z of [-0.16, 0.24]) p.cyl(GILT, 0.279, 0.279, 0.007, 0, 0.76, z, 'z', { jit: 0 }, 20);
  p.cyl(VERD, 0.055, 0.06, 0.03, 0.0, 1.04, 0.08, 'y', undefined, 10);
  p.cyl(BRASS, 0.03, 0.03, 0.02, 0.0, 1.065, 0.08, 'y', undefined, 8);
  for (const s of [-1, 1]) {
    star(p, s * 0.28, 0.82, 0.18, 0.05);
    // nameplate: brass plate with engraved strokes
    p.box(BRASS_D, 0.012, 0.075, 0.2, s * 0.279, 0.7, -0.07);
    for (let i = 0; i < 4; i++)
      p.box(BLACK, 0.014, 0.01, 0.03 + (i % 2) * 0.02, s * 0.281, 0.7, -0.14 + i * 0.06, { jit: 0 });
    // handrail along the boiler
    p.rod(BRASS, s * 0.235, 0.94, 0.3, s * 0.235, 0.94, 0.66, 0.009);
    for (const z of [0.32, 0.66]) p.rod(BRASS, s * 0.235, 0.94, z, s * 0.2, 0.86, z, 0.009);
  }
  // dome, safety valves, chimney and whistle
  p.cyl(BRASS_D, 0.09, 0.09, 0.02, 0, 0.915, 0.4, 'y', undefined, 14);
  p.ball(VERD, 0.075, 0.095, 0.075, 0, 0.97, 0.4, undefined, 14);
  p.ball(BRASS, 0.025, 0.03, 0.025, 0, 1.065, 0.4);
  p.cyl(BRASS, 0.016, 0.02, 0.06, 0.0, 0.94, 0.52, 'y');
  p.ball(BRASS, 0.026, 0.03, 0.026, 0, 0.98, 0.52);
  p.lathe(
    BLACK,
    [
      [0.001, 0],
      [0.065, 0],
      [0.056, 0.06],
      [0.046, 0.16],
      [0.05, 0.22],
      [0.082, 0.285],
      [0.09, 0.31],
      [0.08, 0.318],
      [0.05, 0.28],
    ],
    0,
    0.9,
    0.62,
    'y',
    undefined,
    14,
  );
  p.torus(VERD, 0.088, 0.011, 0, 1.208, 0.62, 'y', undefined, 14);
  p.cyl(BRASS, 0.012, 0.016, 0.1, 0.12, 1.1, -0.2, 'y');
  p.ball(BRASS, 0.022, 0.026, 0.022, 0.12, 1.155, -0.2);
  // headlamp
  p.box(BRASS_D, 0.1, 0.11, 0.09, 0, 0.56, 0.78);
  p.box(GLASS, 0.07, 0.07, 0.012, 0, 0.565, 0.828, { glow: 1.2, jit: 0 });
  p.box(BLACK, 0.11, 0.012, 0.1, 0, 0.62, 0.78);
  // cylinders and steam chests
  for (const s of [-1, 1]) {
    p.cyl(STEEL, 0.058, 0.058, 0.15, s * ROD_X, 0.2, CYL_Z + 0.075, 'z', undefined, 10);
    p.cyl(VERD, 0.064, 0.064, 0.024, s * ROD_X, 0.2, CYL_Z + 0.15, 'z', { jit: 0.04 }, 10);
    p.cyl(BRASS, 0.064, 0.064, 0.016, s * ROD_X, 0.2, CYL_Z + 0.005, 'z', undefined, 10);
    p.box(STEEL_D, 0.03, 0.02, 0.2, s * ROD_X, 0.26, 0.46);
    // guide bars and the little valve link over them
    p.box(STEEL_D, 0.03, 0.02, 0.2, s * ROD_X, 0.14, 0.46);
    p.rod(STEEL, s * 0.285, 0.36, 0.05, s * 0.285, 0.3, 0.38, 0.008);
    p.rod(BRASS_D, s * 0.285, 0.33, 0.05, s * 0.285, 0.33, 0.52, 0.007);
    // sand box and a step
    p.box(BURG_D, 0.06, 0.07, 0.16, s * 0.28, 0.5, 0.22);
    p.box(STEEL_D, 0.1, 0.02, 0.12, s * 0.28, 0.3, -0.54);
  }
  // cab: floor already there. Walls, window frames lit from inside, arched roof, firebox glow behind the crew
  for (const s of [-1, 1]) {
    p.box(BURG, 0.026, 0.3, 0.5, s * 0.285, 0.62, -0.5);
    p.box(GILT, 0.03, 0.012, 0.5, s * 0.286, 0.78, -0.5, { jit: 0 });
    p.box(BURG_D, 0.03, 0.05, 0.5, s * 0.285, 1.08, -0.5);
    for (const z of [-0.745, -0.255]) p.box(BURG_D, 0.034, 0.3, 0.03, s * 0.285, 0.93, z);
    p.box(GLASS, 0.012, 0.22, 0.4, s * 0.28, 0.93, -0.5, { glow: 0.7, jit: 0 });
    p.box(BURG_D, 0.02, 0.22, 0.016, s * 0.285, 0.93, -0.5);
    p.box(BURG_D, 0.02, 0.016, 0.4, s * 0.285, 0.93, -0.5);
  }
  p.box(BURG_D, 0.56, 0.5, 0.03, 0, 0.7, -0.265);
  p.box(STEEL_D, 0.2, 0.16, 0.02, 0, 0.6, -0.285);
  p.box(FIRE, 0.12, 0.09, 0.012, 0, 0.6, -0.3, { glow: 1.1, jit: 0 });
  p.torus(BRASS, 0.04, 0.008, 0.16, 0.85, -0.285, 'z');
  p.box(GLASS, 0.05, 0.05, 0.01, 0.16, 0.85, -0.282, { glow: 0.6, jit: 0 });
  p.arc(BURG, 0.31, 0.58, Math.PI / 2, Math.PI, 0, 1.1, -0.5, 'z', undefined, 18).scale.y = 0.32;
  p.cyl(BRASS_D, 0.012, 0.012, 0.58, 0, 1.2, -0.5, 'z');
  for (const s of [-1, 1])
    for (const z of [-0.74, -0.26]) p.cyl(BRASS_D, 0.014, 0.014, 0.6, s * 0.28, 0.78, z, 'y', undefined, 6);
  if (winter) {
    p.ball(0xdfe6ea, 0.14, 0.012, 0.2, 0, 1.2, -0.5, { jit: 0.02 });
  }
  return p.bake();
}

export function buildCoach(winter: boolean): T.BufferGeometry {
  const p = new Parts(23);
  const F = COACH_FLOOR;
  // underframe, floor boards and headstocks
  for (const s of [-1, 1]) p.box(BLACK, 0.045, 0.1, 1.24, s * 0.3, 0.19, 0, { jit: 0.02 });
  p.box(TIMBER, 0.8, 0.06, 1.24, 0, F - 0.03, 0);
  for (let i = 0; i < 8; i++) p.box(TIMBER_L, 0.76, 0.004, 0.13, 0, F + 0.001, -0.54 + i * 0.155, { jit: 0.09 });
  for (const z of [0.6, -0.6]) {
    const sg = Math.sign(z);
    p.box(BURG_D, 0.82, 0.12, 0.04, 0, 0.23, z);
    for (const s of [-1, 1]) {
      p.cyl(STEEL, 0.03, 0.034, 0.04, s * 0.26, 0.25, z + sg * 0.04, 'z');
      p.cyl(BRASS, 0.036, 0.036, 0.012, s * 0.26, 0.25, z + sg * 0.065, 'z');
    }
    // drawbar
    p.box(STEEL_D, 0.04, 0.03, 0.08, 0, 0.2, z + sg * 0.05);
  }
  // axle guards
  for (const z of [-COACH_AXLE, COACH_AXLE]) for (const s of [-1, 1]) p.box(BLACK, 0.03, 0.07, 0.07, s * 0.26, 0.15, z);
  // side panels: burgundy below the beading, a wide doorway in the middle with a step
  for (const s of [-1, 1]) {
    for (const z of [-0.37, 0.37]) {
      p.box(BURG, 0.04, 0.32, 0.46, s * 0.38, F + 0.16, z);
      p.box(GILT, 0.044, 0.012, 0.46, s * 0.381, F + 0.2, z, { jit: 0 });
      p.box(CREAM, 0.046, 0.012, 0.46, s * 0.382, F + 0.3, z, { jit: 0.03 });
      p.box(BURG_L, 0.016, 0.2, 0.3, s * 0.4, F + 0.15, z);
    }
    p.box(TIMBER, 0.04, 0.05, 0.3, s * 0.38, F + 0.3, 0, { jit: 0.03 });
    p.box(TIMBER, 0.1, 0.02, 0.28, s * 0.43, 0.2, 0);
    p.box(TIMBER_L, 0.1, 0.012, 0.28, s * 0.43, 0.211, 0);
    // stanchions with brass caps, rails and festoon lights
    for (const z of [-0.6, 0.6]) {
      p.box(TIMBER, 0.04, 0.5, 0.04, s * 0.38, F + 0.56, z);
      p.ball(BRASS, 0.03, 0.026, 0.03, s * 0.38, F + 0.83, z);
    }
    p.rod(BRASS_D, s * 0.38, F + 0.78, -0.6, s * 0.38, F + 0.78, 0.6, 0.011);
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7;
      const z = -0.6 + 1.2 * t;
      p.ball(GLASS, 0.02, 0.026, 0.02, s * 0.38, F + 0.74 - 0.03 * Math.sin(Math.PI * t), z, { glow: 1, jit: 0 }, 6);
    }
    // grab rail at the doorway
    for (const z of [-0.2, 0.2]) p.rod(BRASS, s * 0.385, F + 0.3, z, s * 0.385, F + 0.62, z, 0.009);
  }
  for (const z of [-0.6, 0.6]) {
    p.rod(BRASS_D, -0.38, F + 0.78, z, 0.38, F + 0.78, z, 0.011);
    p.box(BURG, 0.76, 0.26, 0.036, 0, F + 0.13, z);
    p.box(CREAM, 0.76, 0.012, 0.04, 0, F + 0.26, z, { jit: 0.03 });
  }
  // bench at the back with a padded seat and rail, a neat stack of parcels and a lantern at the front
  p.box(TIMBER, 0.66, 0.2, 0.2, 0, F + 0.1, -0.44);
  p.box(0x5c2c22, 0.66, 0.05, 0.22, 0, F + 0.22, -0.44, { jit: 0.06 });
  p.box(0x5c2c22, 0.66, 0.2, 0.05, 0, F + 0.4, -0.54, { rx: -0.12, jit: 0.06 });
  p.box(0xa98458, 0.2, 0.12, 0.16, -0.18, F + 0.06, 0.45, { ry: 0.2 });
  p.box(0xa98458, 0.16, 0.1, 0.14, -0.15, F + 0.17, 0.46, { ry: -0.15 });
  p.box(BURG_L, 0.205, 0.016, 0.03, -0.18, F + 0.126, 0.45, { ry: 0.2, jit: 0 });
  p.box(0x2e5a44, 0.14, 0.1, 0.12, 0.2, F + 0.05, 0.47, { ry: -0.3 });
  p.box(GILT, 0.01, 0.1, 0.125, 0.2, F + 0.053, 0.47, { ry: -0.3, jit: 0 });
  p.box(BRASS_D, 0.06, 0.012, 0.06, 0.28, F + 0.006, 0.3);
  p.box(GLASS, 0.04, 0.06, 0.04, 0.28, F + 0.04, 0.3, { glow: 0.9, jit: 0 });
  if (winter) {
    for (const s of [-1, 1]) {
      p.box(0xe8eef2, 0.03, 0.012, 0.44, s * 0.38, F + 0.326, -0.37, { jit: 0.02 });
      p.box(0xe8eef2, 0.03, 0.012, 0.44, s * 0.38, F + 0.326, 0.37, { jit: 0.02 });
    }
  }
  return p.bake();
}

/** One axle: a pair of spoked wheels (radius 1 in Y/Z, 'gauge' half-width 1 in X) with crank pins on the outer faces. */
export function buildWheelset(): T.BufferGeometry {
  const p = new Parts(31);
  const w = 0.17;
  p.cyl(STEEL_D, 0.1, 0.1, 2.2, 0, 0, 0, 'x', { jit: 0.02 }, 8);
  for (const s of [-1, 1]) {
    const ring: [number, number][] = [
      [0.86, -w / 2],
      [1, -w / 2],
      [1, w / 2],
      [0.86, w / 2],
      [0.86, -w / 2],
    ];
    p.lathe(STEEL, ring, s, 0, 0, 'x', { jit: 0.03 }, 22);
    p.cyl(STEEL_D, 1.1, 1.1, 0.05, s - s * 0.1, 0, 0, 'x', { jit: 0.02 }, 22);
    p.cyl(BLACK, 0.86, 0.86, 0.04, s, 0, 0, 'x', { jit: 0.02 }, 16);
    for (let i = 0; i < 4; i++) p.box(BLACK, 0.07, 1.74, 0.11, s, 0, 0, { rx: (i * Math.PI) / 4, jit: 0.02 });
    p.cyl(BRASS_D, 0.26, 0.26, 0.2, s + s * 0.04, 0, 0, 'x', undefined, 10);
    // counterweight opposite the pin; the left wheel's pin leads the right one by a quarter turn
    const a = s > 0 ? 0 : Math.PI / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    p.cyl(BRASS, 0.2, 0.2, 0.25, s * 1.3, 0.375 * ca, 0.375 * sa, 'x', undefined, 8);
    p.cyl(BLACK, 0.3, 0.3, 0.08, s - s * 0.02, -0.5 * ca, -0.5 * sa, 'x', { jit: 0.02 }, 8);
  }
  return p.bake();
}

/** A bar along +Z from 0 to 1, cross-section 1x1 centred on the axis, for scaled rods and links. */
export function buildBar(): T.BufferGeometry {
  const p = new Parts(41);
  p.box(STEEL, 1, 1, 1, 0, 0, 0.5, { jit: 0 });
  p.box(0xaeb3b7, 0.96, 0.3, 0.98, 0, 0.36, 0.5, { jit: 0 });
  return p.bake();
}

/** steam puff: a rough ball */
export const PUFF = 0xf3f1ec;
