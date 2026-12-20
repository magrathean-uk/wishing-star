// Hand-made toys: ride-on train, alphabet blocks, tin robot, tin rocket, drum, sailing boat, star rocket.
import { star } from '../decoration.ts';
import { C, jitter, Kit, type V3 } from './kit.ts';

function wheel(m: Kit, x: number, y: number, z: number, r: number, hex: number, hub = C.brass): void {
  m.cyl(hex, x, y, z, r, r, 0.05, { rot: [Math.PI / 2, 0, 0], seg: 16 });
  m.cyl(0x2b2523, x, y, z + (z > 0 ? 0.027 : -0.027), r * 0.7, r * 0.7, 0.012, { rot: [Math.PI / 2, 0, 0], seg: 12 });
  m.cyl(hub, x, y, z + (z > 0 ? 0.034 : -0.034), r * 0.3, r * 0.3, 0.014, { rot: [Math.PI / 2, 0, 0], seg: 10 });
}

/** Ride-on wooden-and-tin train along x: engine at +x, open carriage behind it. Seats at x 0.55 and -0.28. */
export function toyTrain(variant: number): Kit {
  const m = new Kit();
  const livery = variant % 2 ? C.teal : C.berry;
  const liveryDeep = variant % 2 ? C.tealDeep : C.berryDeep;
  // chassis rails
  m.rbox(0x34302d, 0.0, 0.14, 0, 1.96, 0.07, 0.34, 0.02, { seg: 1 });
  // engine: cab floor, boiler, dome, funnel, lamp
  m.rbox(livery, 0.5, 0.2, 0, 0.5, 0.08, 0.46, 0.025, { seg: 1, c2: liveryDeep, axis: '-y' });
  m.cyl(livery, 0.82, 0.37, 0, 0.19, 0.19, 0.38, { rot: [0, 0, Math.PI / 2], seg: 18, c2: liveryDeep, axis: '-y' });
  m.loop(C.brass, 0.7, 0.37, 0, 0.19, 0.016, { rot: [0, Math.PI / 2, 0], seg: 18 });
  m.loop(C.brass, 0.93, 0.37, 0, 0.19, 0.016, { rot: [0, Math.PI / 2, 0], seg: 18 });
  m.blob(C.brass, 0.995, 0.37, 0, 0.012, 0.17, 0.17, { seg: 14, ao: 0.08 });
  m.blob(0xffdd96, 1.01, 0.37, 0, 0.012, 0.07, 0.07, { seg: 10, ao: 0 });
  m.cyl(C.coal, 0.92, 0.6, 0, 0.055, 0.075, 0.2, { seg: 12 });
  m.loop(C.brass, 0.92, 0.7, 0, 0.07, 0.014, { seg: 12 });
  m.blob(C.brass, 0.75, 0.56, 0, 0.06, 0.055, 0.06, { seg: 12 });
  m.blob(0xffe0a0, 1.02, 0.43, 0, 0.032, 0.032, 0.032, { seg: 8, ao: 0 });
  // cow-catcher
  m.prism(
    C.steelDark,
    [
      [0, 0],
      [0.1, 0.0],
      [0, 0.17],
    ],
    0.34,
    0.98,
    0.06,
    0,
    {},
  );
  // cab: bench seat for the rider at x 0.55, low back and side rails
  m.rbox(0xa0643a, 0.45, 0.31, 0, 0.22, 0.05, 0.4, 0.02, { seg: 1 });
  m.rbox(livery, 0.34, 0.5, 0, 0.05, 0.36, 0.44, 0.02, { seg: 1 });
  for (const s of [-1, 1])
    m.rbox(livery, 0.5, 0.34, s * 0.23, 0.48, 0.22, 0.04, 0.015, { seg: 1, c2: liveryDeep, axis: '-y' });
  for (const s of [-1, 1]) m.rbox(C.brass, 0.5, 0.455, s * 0.23, 0.5, 0.015, 0.05, 0.005, { seg: 1 });
  // carriage: bench seat at x -0.28
  m.rbox(C.pine, -0.5, 0.22, 0, 0.9, 0.05, 0.46, 0.02, { seg: 1 });
  for (const s of [-1, 1]) {
    m.rbox(C.pine, -0.5, 0.34, s * 0.23, 0.9, 0.2, 0.04, 0.015, { seg: 1, c2: 0x3f7556, axis: '-y' });
    m.rbox(C.brass, -0.5, 0.445, s * 0.23, 0.92, 0.015, 0.05, 0.005, { seg: 1 });
  }
  m.rbox(C.pine, -0.94, 0.34, 0, 0.04, 0.2, 0.46, 0.015, { seg: 1 });
  m.rbox(0xa0643a, -0.28, 0.31, 0, 0.28, 0.05, 0.4, 0.02, { seg: 1 });
  m.rbox(0xa0643a, -0.43, 0.42, 0, 0.04, 0.22, 0.4, 0.02, { seg: 1 });
  m.rbox(C.mustard, -0.67, 0.28, 0, 0.18, 0.2, 0.38, 0.03, { seg: 1, c2: 0xf3cf6c, axis: 'y' });
  // coupling and wheels
  m.beam(C.steelDark, [0.04, 0.15, 0], [-0.07, 0.15, 0], 0.045, 0.03);
  m.loop(C.brass, 0.0, 0.14, 0, 0.04, 0.01, { rot: [Math.PI / 2, 0, 0], seg: 8 });
  for (const s of [-1, 1] as const) {
    for (const x of [0.38, 0.76]) wheel(m, x, 0.115, s * 0.2, x > 0.5 ? 0.115 : 0.12, livery);
    for (const x of [-0.82, -0.2]) wheel(m, x, 0.115, s * 0.2, 0.115, C.pine);
    m.beam(C.brass, [0.38, 0.115, s * 0.235], [0.76, 0.125, s * 0.235], 0.014, 0.012);
  }
  // pennant on the funnel
  m.beam(C.brass, [0.92, 0.7, 0], [0.92, 0.9, 0], 0.012, 0.012);
  m.prism(
    C.mustard,
    [
      [0, 0],
      [0.14, 0.04],
      [0, 0.08],
    ],
    0.008,
    0.92,
    0.82,
    0,
    { rot: [0, Math.PI / 2, 0] },
  );
  return m;
}

/** Hand-stacked alphabet blocks (pyramid plus loose ones), letters raised on three faces. */
export function alphabetBlocks(winter: boolean): Kit {
  const m = new Kit();
  const faces = [C.berry, C.mustard, C.teal, C.pine, C.sky, C.coral, C.plum, C.lime];
  const letters = 'ABCDEFGKLMOSTWXYZ';
  const sz = 0.36;
  const block = (i: number, x: number, y: number, z: number, rot: number, s = sz): void => {
    const hex = faces[i % faces.length]!;
    const b = new Kit();
    b.rbox(hex, 0, 0, 0, s, s, s, 0.035, { seg: 2, grain: 0.08, seed: i, hi: 0.1, ao: 0.14 });
    const ch = letters[(i * 5 + 1) % letters.length]!;
    const ink = hex === C.mustard || hex === C.lime || hex === C.coral || hex === C.sky ? 0x3a2418 : 0xfaf0d2;
    b.letter(ch, ink, 'z', 0, 0, s / 2 + 0.002, s * 0.6, 0.012);
    b.letter(letters[(i * 3 + 4) % letters.length]!, ink, 'x', s / 2 + 0.002, 0, 0, s * 0.6, 0.012);
    b.letter(letters[(i * 7 + 2) % letters.length]!, ink, 'y', 0, s / 2 + 0.002, 0, s * 0.6, 0.012);
    b.position.set(x, y + s / 2, z);
    b.rotation.y = rot;
    m.add(b);
  };
  block(0, -0.4, 0, -0.1, 0.12);
  block(1, 0.0, 0, -0.14, -0.08);
  block(2, 0.4, 0, -0.08, 0.2);
  block(3, -0.2, sz, -0.12, -0.15);
  block(4, 0.2, sz, -0.12, 0.1);
  block(5, 0.0, sz * 2, -0.12, 0.28);
  // loose blocks and a wooden ring-and-peg toy leaning by the stack
  block(6, -0.55, 0, 0.5, -0.4);
  block(7, 0.52, 0, 0.55, 0.5);
  block(8, 0.16, 0, 0.62, 0.9, 0.3);
  // wooden arch block and a cylinder
  m.prism(
    C.sand,
    [
      [-0.2, 0],
      [0.2, 0],
      [0.2, 0.14],
      [0.12, 0.17],
      [0, 0.2],
      [-0.12, 0.17],
      [-0.2, 0.14],
    ],
    0.22,
    -0.6,
    0.0,
    0.12,
    { rot: [0, 0.4, 0] },
    [
      [
        [-0.07, 0],
        [0.07, 0],
        [0.07, 0.08],
        [0, 0.12],
        [-0.07, 0.08],
      ],
    ],
  );
  m.cyl(C.coral, -0.1, 0.15, 0.62, 0.12, 0.12, 0.3, { seg: 14, grain: 0.08, c2: 0xf2a08e, axis: 'y' });
  m.loop(C.cream, -0.1, 0.3, 0.62, 0.12, 0.01, { seg: 14 });
  if (winter) m.snow(0, sz * 3 + 0.01, -0.12, 0.17, 0.03, 0.17);
  return m;
}

/** Three loose wooden toy blocks: a lettered cube, an arch and a ring on a peg. */
export function toyBlock(): Kit {
  const m = new Kit();
  const s = 0.34;
  const cube = new Kit();
  cube.rbox(C.berry, 0, 0, 0, s, s, s, 0.04, { seg: 1, grain: 0.08, c2: 0xd8505a, axis: 'y' });
  cube.letter('A', 0xfaf0d2, 'z', 0, 0, s / 2 + 0.002, s * 0.62, 0.012);
  cube.letter('B', 0xfaf0d2, 'x', s / 2 + 0.002, 0, 0, s * 0.62, 0.012);
  cube.letter('C', 0xfaf0d2, 'y', 0, s / 2 + 0.002, 0, s * 0.62, 0.012);
  cube.position.set(-0.08, s / 2, -0.05);
  cube.rotation.y = 0.3;
  m.add(cube);
  const cube2 = new Kit();
  cube2.rbox(C.mustard, 0, 0, 0, 0.28, 0.28, 0.28, 0.035, { seg: 1, grain: 0.08, c2: 0xf3cf6c, axis: 'y' });
  cube2.letter('S', 0x3a2418, 'z', 0, 0, 0.142, 0.18, 0.012);
  cube2.letter('T', 0x3a2418, 'y', 0, 0.142, 0, 0.18, 0.012);
  cube2.position.set(0.0, s + 0.14, -0.06);
  cube2.rotation.y = -0.4;
  m.add(cube2);
  m.prism(
    C.teal,
    [
      [-0.17, 0],
      [0.17, 0],
      [0.17, 0.12],
      [0.1, 0.16],
      [0, 0.18],
      [-0.1, 0.16],
      [-0.17, 0.12],
    ],
    0.2,
    0.28,
    0.0,
    0.1,
    { rot: [0, -0.5, 0], c2: C.tealDeep, axis: '-y' },
    [
      [
        [-0.06, 0],
        [0.06, 0],
        [0.06, 0.07],
        [0, 0.11],
        [-0.06, 0.07],
      ],
    ],
  );
  m.cyl(C.pine, -0.3, 0.1, 0.22, 0.09, 0.09, 0.2, { seg: 12, grain: 0.08 });
  m.loop(C.cream, -0.3, 0.2, 0.22, 0.09, 0.01, { seg: 12 });
  m.blob(C.coral, 0.1, 0.07, 0.3, 0.07, 0.07, 0.07, { seg: 10, hi: 0.2 });
  return m;
}

function rivet(m: Kit, x: number, y: number, z: number, r = 0.012): void {
  m.blob(C.brass, x, y, z, r, r, r * 0.7, { seg: 6, ao: 0, grain: 0, hi: 0.2 });
}

/** Tin wind-up robot, about 0.75 high, with a key on his back and a rattly grille mouth. */
export function toyRobot(variant: number): Kit {
  const m = new Kit();
  const tin = variant % 2 ? C.berry : C.teal;
  const tinDeep = variant % 2 ? C.berryDeep : C.tealDeep;
  // legs and feet
  for (const s of [-1, 1]) {
    m.rbox(C.steel, s * 0.1, 0.12, 0, 0.1, 0.2, 0.12, 0.02, { seg: 1, c2: C.steelDark, axis: '-y' });
    m.rbox(C.mustard, s * 0.1, 0.035, 0.03, 0.15, 0.07, 0.2, 0.025, { seg: 1, c2: 0xf3cf6c, axis: 'y' });
    m.rbox(C.steelDark, s * 0.1, 0.002, 0.03, 0.13, 0.008, 0.18, 0.002, { seg: 1 });
  }
  // torso with chest panel
  m.rbox(tin, 0, 0.44, 0, 0.36, 0.34, 0.26, 0.035, { seg: 2, c2: tinDeep, axis: '-y', grain: 0.06 });
  m.rbox(C.cream, 0, 0.45, 0.133, 0.24, 0.2, 0.015, 0.01, { seg: 1, ao: 0.05 });
  for (let i = 0; i < 3; i++) {
    const x = -0.075 + i * 0.075;
    m.loop(C.brassDark, x, 0.5, 0.145, 0.026, 0.006, { rot: [0, 0, 0], seg: 10 });
    m.blob([C.berry, C.mustard, C.teal][i]!, x, 0.5, 0.141, 0.02, 0.02, 0.006, { seg: 8, ao: 0 });
    m.slab(0x2d2420, x, 0.5, 0.15, 0.003, 0.02, 0.003, { rot: [0, 0, i * 0.9] });
  }
  for (let i = 0; i < 4; i++) m.slab(C.steelDark, 0, 0.395 + i * 0.012, 0.142, 0.18, 0.005, 0.004);
  for (const [x, y] of [
    [-0.16, 0.6],
    [0.16, 0.6],
    [-0.16, 0.3],
    [0.16, 0.3],
  ] as const)
    rivet(m, x, y, 0.133);
  m.loop(C.brass, 0, 0.275, 0, 0.17, 0.014, { rot: [Math.PI / 2, 0, 0], seg: 16 });
  // neck, head, face
  m.cyl(C.steelDark, 0, 0.64, 0, 0.06, 0.06, 0.06, { seg: 10 });
  m.rbox(C.mustard, 0, 0.78, 0, 0.3, 0.24, 0.24, 0.045, { seg: 2, c2: 0xf3cf6c, axis: 'y', grain: 0.06 });
  for (const s of [-1, 1]) {
    m.cyl(0xfff0c8, s * 0.075, 0.8, 0.118, 0.04, 0.04, 0.02, { rot: [Math.PI / 2, 0, 0], seg: 14, ao: 0.04 });
    m.blob(0x1e2230, s * 0.075, 0.8, 0.13, 0.022, 0.022, 0.01, { seg: 8, ao: 0, grain: 0 });
    m.blob(0xffffff, s * 0.065, 0.81, 0.138, 0.007, 0.007, 0.005, { seg: 4, ao: 0, grain: 0 });
    m.loop(C.brassDark, s * 0.075, 0.8, 0.12, 0.042, 0.007, { rot: [0, 0, 0], seg: 12 });
    // ear dials
    m.cyl(C.steel, s * 0.17, 0.78, 0, 0.05, 0.05, 0.05, { rot: [0, 0, Math.PI / 2], seg: 10 });
    rivet(m, s * 0.2, 0.78, 0, 0.014);
  }
  for (let i = 0; i < 5; i++) m.slab(0x2d2420, -0.06 + i * 0.03, 0.725, 0.121, 0.014, 0.03, 0.006);
  m.rbox(C.steelDark, 0, 0.725, 0.119, 0.18, 0.045, 0.008, 0.003, { seg: 1 });
  // antenna with a lit-looking berry bulb
  m.tube(
    C.steelDark,
    [
      [0, 0.9, 0],
      [0.01, 0.97, 0],
      [-0.02, 1.02, 0.0],
    ],
    0.01,
    0.007,
    { rad: 5 },
  );
  m.blob(C.berry, -0.02, 1.05, 0, 0.032, 0.032, 0.032, { seg: 10, hi: 0.25 });
  // arms: shoulder disc, bent pipe arm, pincer hands
  for (const s of [-1, 1]) {
    m.cyl(C.steel, s * 0.22, 0.54, 0, 0.055, 0.055, 0.05, { rot: [0, 0, Math.PI / 2], seg: 12 });
    m.tube(
      C.steel,
      [
        [s * 0.24, 0.54, 0],
        [s * 0.3, 0.46, 0.02],
        [s * 0.32, 0.36, 0.08],
        [s * 0.3, 0.3, 0.15],
      ],
      0.032,
      0.03,
      { rad: 8, steps: 12, c2: C.steelDark, axis: '-y' },
    );
    m.rbox(C.mustard, s * 0.3, 0.26, 0.17, 0.05, 0.05, 0.05, 0.015, { seg: 1 });
    m.rbox(C.steelDark, s * 0.28, 0.23, 0.2, 0.015, 0.04, 0.05, 0.004, { seg: 1, rot: [0, 0.2 * s, 0] });
    m.rbox(C.steelDark, s * 0.32, 0.23, 0.2, 0.015, 0.04, 0.05, 0.004, { seg: 1, rot: [0, -0.2 * s, 0] });
  }
  // wind-up key on the back
  m.cyl(C.brassDark, 0, 0.46, -0.16, 0.012, 0.012, 0.07, { rot: [Math.PI / 2, 0, 0], seg: 6 });
  m.loop(C.brass, 0, 0.46, -0.22, 0.05, 0.01, { rot: [0, 0, 0], seg: 12 });
  m.rbox(C.brass, 0, 0.46, -0.2, 0.1, 0.014, 0.014, 0.004, { seg: 1 });
  return m;
}

/** Tin toy rocket on a tripod, rounded cone, porthole and star decal. */
export function toyRocket(variant: number): Kit {
  const m = new Kit();
  const fin = variant % 2 ? C.teal : C.berry;
  const cy = 0.35;
  m.lathe(
    0xf0e3c4,
    0,
    cy - 0.17,
    0,
    [
      [0.07, 0.0],
      [0.13, 0.05],
      [0.16, 0.2],
      [0.16, 0.4],
      [0.14, 0.52],
    ],
    { seg: 20, c2: 0xd8c298, axis: '-y' },
  );
  m.lathe(
    C.berry,
    0,
    cy + 0.35,
    0,
    [
      [0.14, 0],
      [0.12, 0.1],
      [0.08, 0.2],
      [0.04, 0.29],
      [0.0, 0.33],
    ],
    { seg: 20, c2: C.berryDeep, axis: '-y' },
  );
  m.loop(C.navy, 0, cy + 0.08, 0, 0.162, 0.03, { seg: 22 });
  m.loop(C.brass, 0, cy + 0.34, 0, 0.142, 0.012, { seg: 22 });
  m.loop(C.brass, 0, cy - 0.04, 0, 0.16, 0.01, { seg: 22 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const f = new Kit();
    f.prism(
      fin,
      [
        [0, 0.3],
        [0.2, 0.0],
        [0.2, -0.08],
        [0, -0.04],
      ],
      0.04,
      0,
      0,
      0,
      { c2: variant % 2 ? C.tealDeep : C.berryDeep, axis: '-y' },
    );
    f.position.set(Math.sin(a) * 0.14, cy - 0.14, Math.cos(a) * 0.14);
    f.rotation.y = a - Math.PI / 2;
    m.add(f);
  }
  // porthole and decal star
  m.loop(C.brass, 0, cy + 0.18, 0.157, 0.058, 0.014, { rot: [0.05, 0, 0], seg: 14 });
  m.cyl(0x9fd5e6, 0, cy + 0.18, 0.15, 0.052, 0.052, 0.02, { rot: [Math.PI / 2, 0, 0], seg: 12 });
  m.blob(0xe6f6fa, -0.02, cy + 0.2, 0.164, 0.014, 0.014, 0.004, { seg: 5, ao: 0, grain: 0 });
  const st = star(C.mustard, 0.04, 5, false);
  st.position.set(0, cy - 0.02, 0.16);
  m.add(st);
  m.lathe(
    C.steelDark,
    0,
    cy - 0.23,
    0,
    [
      [0.04, 0],
      [0.07, 0.04],
      [0.09, 0.07],
      [0.0, 0.07],
    ],
    { seg: 14 },
  );
  // tripod stand and base ring, with the flame left as a painted tin curl
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    m.beam(
      C.steelDark,
      [Math.sin(a) * 0.12, cy - 0.15, Math.cos(a) * 0.12],
      [Math.sin(a) * 0.26, 0.03, Math.cos(a) * 0.26],
      0.025,
      0.025,
    );
    m.blob(C.mustard, Math.sin(a) * 0.26, 0.02, Math.cos(a) * 0.26, 0.04, 0.02, 0.04, { seg: 7 });
  }
  m.tube(
    0xf0a02c,
    [
      [0, cy - 0.19, 0],
      [0.02, cy - 0.25, 0.01],
      [-0.01, cy - 0.3, 0.0],
    ],
    0.045,
    0.012,
    { rad: 6, ao: 0, grain: 0.1 },
  );
  return m;
}

/** Big painted garden star rocket (1.7 high) on a timber launch pad, windows glowing. */
export function rocketItem(winter: boolean): Kit {
  const m = new Kit();
  const y0 = 0.22;
  m.cyl(C.oakDark, 0, 0.06, 0, 0.44, 0.46, 0.12, { seg: 20, grain: 0.1, c2: C.oak, axis: 'y' });
  for (let i = 0; i < 8; i++)
    m.rbox(woodDark(i), Math.cos(i * 0.785) * 0.41, 0.08, Math.sin(i * 0.785) * 0.41, 0.06, 0.16, 0.14, 0.01, {
      seg: 1,
      rot: [0, -i * 0.785, 0],
    });
  m.lathe(
    0xf0e3c4,
    0,
    y0,
    0,
    [
      [0.2, 0],
      [0.28, 0.06],
      [0.3, 0.3],
      [0.3, 0.7],
      [0.27, 0.95],
    ],
    { seg: 24, c2: 0xd8c298, axis: '-y' },
  );
  m.lathe(
    C.berry,
    0,
    y0 + 0.92,
    0,
    [
      [0.27, 0],
      [0.23, 0.12],
      [0.16, 0.3],
      [0.08, 0.46],
      [0.0, 0.54],
    ],
    { seg: 24, c2: C.berryDeep, axis: '-y' },
  );
  m.lathe(
    C.steelDark,
    0,
    y0 - 0.12,
    0,
    [
      [0.1, 0],
      [0.18, 0.1],
      [0.22, 0.13],
      [0.0, 0.13],
    ],
    { seg: 16 },
  );
  m.loop(C.navy, 0, y0 + 0.5, 0, 0.3, 0.07, { seg: 22 });
  m.loop(C.brass, 0, y0 + 0.58, 0, 0.3, 0.016, { seg: 22 });
  m.loop(C.brass, 0, y0 + 0.42, 0, 0.3, 0.016, { seg: 22 });
  m.loop(C.brass, 0, y0 + 0.93, 0, 0.27, 0.02, { seg: 22 });
  m.loop(C.brass, 0, y0 + 0.14, 0, 0.29, 0.015, { seg: 22 });
  // windows: warm lit panes in brass rings
  for (const [y, a] of [
    [y0 + 0.78, 0.0],
    [y0 + 0.78, 2.1],
    [y0 + 0.78, -2.1],
  ] as const) {
    const x = Math.sin(a) * 0.255;
    const z = Math.cos(a) * 0.255;
    m.loop(C.brass, x, y, z, 0.068, 0.017, { rot: [0, a, 0], seg: 14 });
    m.bulb(0xffd58a, x * 1.02, y, z * 1.02, 0.055);
  }
  // big golden star on the body
  const st = star(C.mustard, 0.14, 5, false);
  st.position.set(0, y0 + 0.28, 0.292);
  m.add(st);
  m.blob(C.brass, 0, y0 + 1.46, 0, 0.03, 0.03, 0.03, { seg: 8, hi: 0.3 });
  // three swept fins
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    const f = new Kit();
    f.prism(
      C.berry,
      [
        [0, 0.62],
        [0.34, 0.1],
        [0.34, -0.06],
        [0, -0.04],
      ],
      0.07,
      0,
      0,
      0,
      { c2: C.berryDeep, axis: '-y' },
    );
    f.position.set(Math.sin(a) * 0.27, y0 + 0.04, Math.cos(a) * 0.27);
    f.rotation.y = a - Math.PI / 2;
    m.add(f);
    m.blob(C.brass, Math.sin(a) * 0.5, y0 + 0.05, Math.cos(a) * 0.5, 0.04, 0.03, 0.04, { seg: 7 });
  }
  // rivets along the seam and a hanging brass bell cord
  for (let i = 0; i < 12; i++) rivetAround(m, i, y0 + 0.66);
  if (winter) {
    m.snow(0, y0 + 1.5, 0, 0.05, 0.04, 0.05);
    m.snow(0, y0 + 0.19, 0, 0.3, 0.04, 0.3);
    m.snow(0, 0.14, 0, 0.42, 0.03, 0.42);
  }
  return m;
}

function woodDark(i: number): number {
  return i % 2 ? C.oakDark : C.walnut;
}
function rivetAround(m: Kit, i: number, y: number): void {
  const a = (i / 12) * Math.PI * 2;
  m.blob(C.brass, Math.sin(a) * 0.298, y, Math.cos(a) * 0.298, 0.012, 0.012, 0.01, { seg: 5, ao: 0, grain: 0 });
}

/** Marching toy drum with rope tension cords, tied ribbon and two sticks across the head. */
export function toyDrum(variant: number): Kit {
  const m = new Kit();
  const shell = variant % 2 ? C.teal : C.berry;
  const shellDeep = variant % 2 ? C.tealDeep : C.berryDeep;
  const R = 0.23;
  m.lathe(
    shell,
    0,
    0.05,
    0,
    [
      [R - 0.01, 0],
      [R, 0.03],
      [R, 0.3],
      [R - 0.01, 0.33],
    ],
    { seg: 22, c2: shellDeep, axis: '-y' },
  );
  // pinstripe bands and gold diamonds
  m.loop(C.brass, 0, 0.12, 0, R + 0.002, 0.007, { seg: 22 });
  m.loop(C.brass, 0, 0.3, 0, R + 0.002, 0.007, { seg: 22 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const d = m.rbox(C.mustard, Math.sin(a) * (R + 0.004), 0.21, Math.cos(a) * (R + 0.004), 0.06, 0.06, 0.008, 0.002, {
      seg: 1,
      ao: 0.05,
    });
    d.rotation.set(0, a, Math.PI / 4);
  }
  // top and bottom hoops, heads
  m.loop(C.brass, 0, 0.385, 0, R + 0.005, 0.02, { seg: 22 });
  m.loop(C.brass, 0, 0.055, 0, R + 0.005, 0.02, { seg: 22 });
  m.cyl(0xf2e8cf, 0, 0.385, 0, R, R, 0.012, { seg: 22, c2: 0xe1d2ae, axis: 'y', grain: 0.07 });
  m.cyl(0xd9c9a4, 0, 0.345, 0, 0.002, R * 0.5, 0.0001, { seg: 4 });
  m.loop(C.steelDark, 0, 0.392, 0, R * 0.6, 0.003, { seg: 20, ao: 0 });
  // zig-zag cords and eyelets
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * Math.PI * 2;
    const a1 = ((i + 1) / 10) * Math.PI * 2;
    const r = R + 0.014;
    m.beam(
      0xe3c68c,
      [Math.sin(a0) * r, 0.385, Math.cos(a0) * r],
      [Math.sin(a1) * r, 0.065, Math.cos(a1) * r],
      0.016,
      0.014,
    );
    m.beam(
      0xd9b878,
      [Math.sin(a1) * r, 0.385, Math.cos(a1) * r],
      [Math.sin(a1 + 0.62) * r, 0.065, Math.cos(a1 + 0.62) * r],
      0.016,
      0.014,
    );
    m.blob(C.brassDark, Math.sin(a0) * (R + 0.02), 0.385, Math.cos(a0) * (R + 0.02), 0.013, 0.013, 0.013, {
      seg: 5,
      ao: 0,
    });
  }
  // sticks with wooden ball tips crossing on the head, and a sling ribbon
  for (const s of [-1, 1]) {
    m.limb(0xd7aa66, [-0.2 + s * 0.04, 0.42, -0.1 * s], [0.18 + s * 0.02, 0.42, 0.08 * s + 0.05], 0.011, 0.011, {
      seg: 6,
      grain: 0.06,
    });
    m.blob(0xe7bd78, 0.2 + s * 0.02, 0.42, 0.08 * s + 0.05, 0.027, 0.027, 0.027, { seg: 8 });
  }
  return m;
}

/** Wooden toy sailing boat on a little cradle. About 0.9 long along z (bow +z). */
export function toyBoat(variant: number): Kit {
  const m = new Kit();
  const hullA = variant % 2 ? C.teal : C.berry;
  const hy = 0.17;
  m.sheet(
    (u, v) => {
      const L = 0.84;
      const z = -0.4 + u * L;
      const taper = u > 0.62 ? Math.max(0, 1 - ((u - 0.62) / 0.38) ** 1.8) : 1;
      const bw = (0.2 + 0.02 * Math.sin(u * 3)) * Math.max(0.03, taper);
      const sheer = 0.19 + 0.08 * u * u - 0.02 * Math.sin(u * 3.14);
      const a = v * Math.PI;
      const depth = 0.17 * (0.6 + 0.4 * Math.sin(u * 2.8)) * (u > 0.85 ? 1 - (u - 0.85) * 4 : 1);
      return [-Math.cos(a) * bw, hy + sheer - Math.sin(a) * Math.max(0.02, depth) - 0.17, z];
    },
    20,
    10,
    (_u, v) => {
      const d = Math.sin(v * Math.PI);
      return d < 0.2 ? C.cream : d < 0.34 ? C.navy : d < 0.9 ? hullA : 0x5a3a28;
    },
    0.014,
    0xc9985c,
  );
  // deck planks, mast, sail, flag
  for (let i = 0; i < 4; i++)
    m.rbox(i % 2 ? 0xd4a465 : 0xc08850, 0, hy - 0.1, -0.16 + i * 0.1, 0.36, 0.02, 0.095, 0.006, {
      seg: 1,
      grain: 0.08,
    });
  m.rbox(0xb88150, 0, hy - 0.04, -0.28, 0.24, 0.1, 0.14, 0.015, { seg: 1 });
  m.rbox(C.brass, 0, hy + 0.012, -0.34, 0.1, 0.012, 0.025, 0.004, { seg: 1 });
  m.cyl(0xa0643a, 0, hy + 0.27, 0.0, 0.014, 0.018, 0.6, { seg: 8, grain: 0.06 });
  m.beam(0xa0643a, [0, hy + 0.16, -0.16], [0, hy + 0.18, 0.12], 0.016, 0.016);
  m.sheet(
    (u, v) => {
      const bulge = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9) * 0.07;
      return [bulge + 0.01, hy + 0.17 + v * 0.5, -0.16 + u * 0.28 * (1 - v * 0.8)];
    },
    8,
    8,
    (_u, v) => (Math.floor(v * 5) % 2 && v > 0.4 ? C.cream : 0xf6ead0),
    0.006,
    0xe3d3aa,
  );
  m.sheet(
    (u, v) => [0.0 + Math.sin(u * 2.2) * 0.02, hy + 0.17 + v * 0.36, 0.06 + u * 0.26 * (1 - v * 0.9) + 0.02],
    6,
    6,
    (u) => (u > 0.5 ? C.mustard : C.cream),
    0.006,
    0xe3d3aa,
  );
  m.prism(
    C.berry,
    [
      [0, 0],
      [0.16, 0.04],
      [0, 0.08],
    ],
    0.008,
    0.0,
    hy + 0.58,
    0.0,
    { rot: [0, Math.PI / 2, 0] },
  );
  m.blob(C.brass, 0, hy + 0.58, 0, 0.018, 0.018, 0.018, { seg: 6 });
  // bow rope, rudder, porthole studs
  m.tube(
    0xc9a96a,
    [
      [0.0, hy + 0.6, 0.0],
      [0.0, hy + 0.36, 0.2],
      [0.0, hy + 0.2, 0.4],
    ],
    0.005,
    0.005,
    { rad: 4, caps: false },
  );
  m.rbox(0x7a4a2a, 0, hy - 0.08, -0.47, 0.02, 0.18, 0.1, 0.006, { seg: 1 });
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      m.loop(C.brass, s * 0.158, hy + 0.0, -0.18 + i * 0.16, 0.025, 0.008, { rot: [0, Math.PI / 2, 0], seg: 8 });
  // cradle
  for (const z of [-0.22, 0.2]) {
    m.prism(
      0xa0643a,
      [
        [-0.17, 0],
        [0.17, 0],
        [0.12, 0.1],
        [0.07, 0.14],
        [-0.07, 0.14],
        [-0.12, 0.1],
      ],
      0.04,
      0.0,
      0,
      z,
      { ao: 0.25 },
    );
  }
  m.beam(0x7a4a2a, [-0.14, 0.01, -0.28], [-0.14, 0.01, 0.26], 0.025, 0.02);
  m.beam(0x7a4a2a, [0.14, 0.01, -0.28], [0.14, 0.01, 0.26], 0.025, 0.02);
  return m;
}

export type { V3 };
export { jitter };
