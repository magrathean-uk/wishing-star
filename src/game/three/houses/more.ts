// Outback house, greenhouse and the treehouse.
import { span, pole } from './joinery.ts';
import type { V3 } from './kit.ts';
import { type Ctx, doorX } from './common.ts';
import { FL } from './gable.ts';
import { hex, mottle, mul, rng } from './kit.ts';
import { lantern, doorAt, flowerBed, hangLantern, P, snowLump, windowAt, wing, boards } from './parts.ts';

export function heelerHouse(c: Ctx): void {
  const { k, w, h, v, winter } = c;
  const wallC = [hex(0xffe6b4), hex(0xffedc6), hex(0xffdfb1)][v];
  const roofB = [hex(0xd74630), hex(0xc13b24), hex(0xe45432)][v];
  const roofA = mul(roofB, 0.64);
  const dX = doorX('heeler_house', w);
  const seed = 400 + v * 5;
  const L = w - 0.5;
  const dkY = 0.62;
  const zv = h / 2 - 0.6; // veranda front edge
  const zw = zv - 0.72; // house wall
  const zb = -h / 2 + 0.3;
  const S = zw - zb;
  const zc = (zw + zb) / 2;
  const wallH = 2.2;
  const rise = 1.0;
  // stumps and lattice skirt
  const lat = hex(0x6a5a46);
  for (let i = 0; i <= 5; i++) {
    const x = -L / 2 + 0.1 + (i * (L - 0.2)) / 5;
    k.cyl(x, 0, zv - 0.12, 0.07, 0.065, dkY, 6, mottle(P.timberGrey, seed + i, 0.1, 5, 0.2));
  }
  k.box(-L / 2, 0.08, zv - 0.14, L / 2, dkY - 0.04, zv - 0.1, mul(lat, 0.7), lat, 8);
  for (let i = 0; i < 18; i++)
    k.box(
      -L / 2 + 0.05 + i * ((L - 0.1) / 17) - 0.012,
      0.1,
      zv - 0.1,
      -L / 2 + 0.05 + i * ((L - 0.1) / 17) + 0.012,
      dkY - 0.06,
      zv - 0.085,
      hex(0xb7a58a),
      hex(0xb7a58a),
      8,
    );
  k.box(-L / 2, 0.08, zb, -L / 2 + 0.02, dkY - 0.04, zv - 0.1, mul(lat, 0.7), lat, 8);
  k.box(L / 2 - 0.02, 0.08, zb, L / 2, dkY - 0.04, zv - 0.1, mul(lat, 0.7), lat, 8);
  // deck
  k.box(
    -L / 2,
    dkY - 0.06,
    zb,
    L / 2,
    dkY,
    zv,
    mottle(P.timberLight, seed, 0.1, 3, 0),
    mottle(mul(P.timberLight, 1.1), seed + 2, 0.1, 5, 0),
    8,
  );
  // weatherboard walls
  wing(
    k,
    {
      x: 0,
      z: zc,
      y0: dkY,
      len: L - 0.5,
      span: S,
      wallH,
      rise,
      wall: { fn: boards(wallC, seed), kind: 'board', frame: false },
      roof: { kind: 'slate', base: roofB, alt: roofA, tw: 0.15, th: 0.78, snow: c.snow },
      seed,
      trim: P.linen,
      over: 0.3,
      rake: 0.2,
      bays: 4,
      gableWindow: { seed, trim: P.linen, arch: true, mull: 'bars', snow: winter },
    },
    (inf) => {
      k.at(0, 0, S / 2, 0, () => {
        for (const bx of [-2.046, -1.361, 0.552, 1.784])
          windowAt(k, bx, dkY + 1.072, 0.494, 0.9, {
            seed: seed + bx,
            trim: P.linen,
            shutter: hex(0xfceace),
            mull: 'grid',
            snow: winter,
            curtain: hex(0xe88d4d),
          });
        doorAt(k, dX, dkY, 0.92, {
          seed,
          col: hex(0x96522a),
          trim: P.linen,
          arch: false,
          steps: 0,
          glassTop: true,
          snow: winter,
          h: 1.62,
        });
      });
      for (const sx of [-1, 1])
        k.at(sx * ((L - 0.5) / 2), 0, 0, (sx * Math.PI) / 2, () =>
          windowAt(k, 0, dkY + 1.0, 0.7, 0.9, {
            seed: seed + 9,
            trim: P.linen,
            shutter: hex(0xfceace),
            mull: 'grid',
            snow: winter,
          }),
        );
      k.at(0, 0, -S / 2, Math.PI, () => {
        for (let i = 0; i < 4; i++)
          windowAt(k, inf.bayX(i), dkY + 1.0, 0.7, 0.9, {
            seed: seed + 11 + i,
            trim: P.linen,
            mull: 'grid',
            snow: winter,
          });
      });
    },
  );
  // veranda: shed roof, posts, rails
  const vy = dkY + wallH - 0.05;
  const vdz = zv + 0.12 - (zw - 0.02);
  const vdy = 0.35;
  const vl = Math.hypot(vdy, vdz);
  k.tileRoof({
    O: [-L / 2 - 0.1, vy - vdy, zv + 0.12],
    U: [1, 0, 0],
    V: [0, vdy / vl, -vdz / vl],
    lu: L + 0.2,
    lv: vl,
    kind: 'slate',
    base: roofB,
    alt: roofA,
    tw: 0.15,
    th: 0.78,
    seed: seed + 5,
    snow: c.snow,
  });
  const posts = [-L / 2 + 0.09, -1.9, dX - 0.59, dX + 0.59, 0.95, 1.8, L / 2 - 0.09];
  const railTop = vy - vdy;
  const trim = hex(0xffefd1);
  const zF = zv + 0.17;
  for (const [i, x] of posts.entries()) {
    k.cbox(x, (dkY + railTop) / 2, zv - 0.07, 0.086, railTop - dkY, 0.09, trim);
    k.cbox(x, railTop - 0.055, zv - 0.07, 0.147, 0.147, 0.14, trim);
    for (const d of [-1, 1]) {
      if ((!i && d === -1) || (i === posts.length - 1 && d === 1)) continue;
      span(k, [x, railTop - 0.32, zv - 0.07], [x + d * 0.29, railTop - 0.03, zv - 0.07], 0.047, trim);
    }
  }
  // Raised entrance over the veranda. Its ridge follows the real door and stairs.
  const foot = railTop + 0.055,
    peak = foot + 0.44;
  k.extrude(
    [
      [dX - 0.72, foot],
      [dX + 0.72, foot],
      [dX, peak],
    ],
    zw + 0.14,
    zF - 0.04,
    mul(trim, 0.7),
  );
  for (const d of [-1, 1]) {
    const x = dX + d * 0.72;
    span(k, [x, foot, zF], [dX, peak, zF], 0.079, trim, 0.086);
    k.at(
      dX + d * 0.36,
      (peak + foot) / 2 + 0.025,
      zF - 0.52,
      0,
      () => k.cbox(0, 0, 0, 0.913, 0.072, 1.01, roofA, roofB, 0),
      0,
      -d * Math.atan2(0.44, 0.72),
    );
    span(k, [dX + d * 0.6, 0.04, zv + 0.53], [dX + d * 0.6, 0.98, zv + 0.53], 0.087, trim);
    span(k, [dX + d * 0.6, 0.94, zv + 0.53], [dX + d * 0.6, 1.52, zv - 0.066], 0.087, trim);
  }
  k.cbox(dX, foot, zF, 1.48, 0.05, 0.075, trim);
  for (let i = -5; i <= 5; i++) {
    const ht = 0.44 * (1 - Math.abs(i) / 6);
    k.cbox(dX + i * 0.12, foot + ht / 2, zF - 0.018, 0.044, ht, 0.045, trim);
  }
  pole(k, [dX, peak - 0.14, zF], [dX, peak + 0.19, zF], 0.04, 0.023, trim);
  for (const d of [-1, 1]) k.at(dX + d * 0.53, 0, zw, 0, () => hangLantern(k, 0, dkY + 1.54, 0, 0.17, 0.68));
  // balustrade rails, broken for the stairs
  const gap0 = dX - 0.55;
  const gap1 = dX + 0.55;
  for (const [a, b] of [
    [-L / 2 + 0.1, gap0],
    [gap1, L / 2 - 0.1],
  ] as const) {
    k.box(a, dkY + 0.85, zv - 0.09, b, dkY + 0.9, zv - 0.04, P.linen, P.linen, 8);
    k.box(a, dkY + 0.12, zv - 0.09, b, dkY + 0.16, zv - 0.04, P.linen, P.linen, 8);
    const n = Math.round((b - a) / 0.14);
    for (let i = 0; i <= n; i++)
      k.box(
        a + (i * (b - a)) / n - 0.012,
        dkY + 0.16,
        zv - 0.075,
        a + (i * (b - a)) / n + 0.012,
        dkY + 0.85,
        zv - 0.055,
        P.linen,
        P.linen,
        8,
      );
  }
  // stairs down at the door
  for (let i = 0; i < 3; i++)
    // each lower step is a hair wider so the steps never share a side plane; backs rest on the deck, unseen
    k.box(
      dX - 0.5 - i * 0.012,
      0,
      zv - 0.1,
      dX + 0.5 + i * 0.012,
      dkY - (i + 1) * 0.2 + 0.2 - 0.0,
      zv + 0.12 + i * 0.16 + 0.0,
      mottle(P.timberLight, seed + i, 0.1, 4, 0),
      mul(P.timberLight, 1.15),
      8 | 32,
    );
  flowerBed(k, -L / 2 + 0.6, zv + 0.35, 1.0, seed + 3, FL[v % 3]);
  flowerBed(k, L / 2 - 0.7, zv + 0.33, 1.12, seed + 6, FL[(v + 1) % 3]);
}

// Clear front and vents keep the planters visible. The shaded rear glass supplies a pale backdrop.
export function greenhouse({ k, w, h, v, winter }: Ctx): void {
  const rn = rng(872 + v * 19);
  const x = w / 2 - 0.18,
    front = h / 2 - 0.32,
    rear = -h / 2 + 0.18;
  const door = doorX('greenhouse', w);
  const sill = 0.59,
    eave = 2.05,
    ridge = 3.27;
  const frame = hex(0xffedcc),
    shadow = hex(0xb89873),
    highlights = hex(0xfffcf2);
  const frosted = hex(0xcbe9da),
    cool = hex(0x507d68);
  const leaf = [hex(0x5c842b), hex(0x9dae34), hex(0xd1d445), hex(0x497231)];
  const wood = mottle(hex(0xe9bc90), 89, 0.085, 5, 0.05);
  k.cbox(0, 0.065, (front + rear) * 0.5, x * 2, 0.13, front - rear, shadow, wood);
  for (const sx of [-1, 1]) {
    const edge = door + sx * 0.47,
      end = sx * x,
      dx = (end - edge) / 2,
      cx = edge + dx;
    k.cbox(cx, sill / 2, front - 0.027, 2 * Math.abs(dx), sill, 0.126, wood);
    const n = Math.ceil(Math.abs(dx) * 9);
    for (let i = 1; i < n; i++) k.cbox(edge + (i / n) * dx * 2, sill / 2, front + 0.04, 0.012, sill, 0.014, shadow);
    for (const y of [0.09, sill]) k.cbox(cx, y, front, 2 * Math.abs(dx) + 0.05, 0.095, 0.16, frame);
    k.cbox(end, sill / 2, (front + rear) / 2, 0.118, sill, front - rear, wood);
    k.cbox(end, sill, (front + rear) / 2, 0.15, 0.095, front - rear, frame);
    // End posts, transoms, the glazed gable, and the diagonal bracing above the door.
    for (const z of [rear, front]) {
      span(k, [end, eave, z], [0, ridge, z], 0.121, frame);
      k.cbox(end, eave / 2, z, 0.122, eave, 0.122, frame);
      k.cbox(end * 0.5, eave + 0.3, z, 0.085, 0.6, 0.087, frame);
      span(k, [0, eave, z], [sx * 0.77, eave + 0.69, z], 0.072, frame);
    }
    // The long roof runs away from the entrance. Open bays show the vines beneath.
    for (let i = 0; i <= 4; i++) {
      const z = rear + ((front - rear) * i) / 4;
      if (i !== 0 && i !== 4) {
        k.cbox(end, (sill + eave) * 0.5, z, 0.065, eave - sill, 0.07, frame);
        span(k, [end, eave, z], [0, ridge, z], 0.087, frame);
      }
      const a = 0.57;
      if (i === 0) continue;
      const z0 = z - (front - rear) / 4;
      if (i < 3)
        k.quad(
          [0, ridge - 0.05, z0],
          [0, ridge - 0.05, z],
          [end, eave - 0.05, z],
          [end, eave - 0.05, z0],
          [highlights, frosted, cool, cool],
        );
      k.quad(
        [end * 0.99, sill, z0],
        [end * 0.99, eave, z0],
        [end * 0.99, eave, z],
        [end * 0.99, sill, z],
        [cool, frosted, frosted, cool],
      );
      // Reflections along one edge of each light.
      for (const j of [0, 0.1]) {
        const p = (t: number, v: number): V3 => [end * t + 0.015 * sx, ridge - (ridge - eave) * t + 0.018, v];
        k.quad(
          p(a + j, z0 + 0.04),
          p(a + j + 0.055, z0 + 0.04),
          p(a + j - 0.14, z - 0.04),
          p(a + j - 0.195, z - 0.04),
          i % 3 ? frosted : highlights,
        );
      }
    }
    for (let i = sx < 0 ? 0 : 1; i <= 2; i++) {
      // the ridge purlin (i = 0) sits on the centre line: one side draws it, not both
      const t = i / 2,
        y = ridge + (eave - ridge) * t;
      k.cbox(end * t, y, (front + rear) / 2, 0.097, 0.095, front - rear + 0.18, frame, winter ? P.snow : frame, 0);
      if (winter && i)
        for (let j = 0; j < 3; j++)
          snowLump(k, end * t * 0.95, y + 0.07, rear + 0.34 + j * 0.8, 0.16, 0.08, 0.38, i + j);
    }
    // Front lights to either side of the glazed door.
    const divisions = Math.max(2, Math.round(Math.abs(dx) * 3.3));
    for (let i = 0; i < divisions; i++) {
      const xx = edge + (i * 2 * dx) / divisions;
      k.cbox(xx, eave / 2, front, 0.093, eave, 0.12, frame);
      k.cbox(xx, 0.112, front, 0.14, 0.2, 0.175, wood);
    }
    k.cbox(cx, 1.68, front, Math.abs(dx) * 2, 0.063, 0.074, frame);
  }
  k.cbox(0, eave, front, x * 2 + 0.1, 0.133, 0.147, frame);
  k.cbox(0, (ridge + eave) / 2, front, 0.114, ridge - eave, 0.102, frame);
  k.cbox(0, (ridge + eave) / 2, rear, 0.09, ridge - eave, 0.104, frame);
  k.cbox(0, sill / 2, rear, x * 2, sill, 0.14, wood);
  k.cbox(0, eave, rear, x * 2, 0.115, 0.13, frame);
  k.quad([-x, sill, rear], [x, sill, rear], [x, eave, rear], [-x, eave, rear], [cool, cool, frosted, frosted]);
  k.extrude(
    [
      [-x, eave],
      [x, eave],
      [0, ridge],
    ],
    rear - 0.025,
    rear + 0.024,
    frosted,
  );
  // Slatted door with clear panels. Keep the knob and step centred on the map entry.
  for (const sx of [-1, 1]) k.cbox(door + sx * 0.38, 1.075, front + 0.06, 0.077, 1.874, 0.095, shadow, frame);
  for (const y of [0.19, 0.55, 1.69, 1.952]) k.cbox(door, y, front + 0.055, 0.776, 0.079, 0.098, frame);
  k.cbox(door, 0.364, front + 0.019, 0.735, 0.342, 0.035, wood);
  k.cbox(door, 0.069, front + 0.082, 1, 0.135, 0.36, wood, frame);
  k.with('brass', () => k.blob(door + 0.355, 1.007, front + 0.161, 0.056, 0.056, 0.07, P.brass, 8, 4, 0));
  k.cbox(0, 0.47, rear + 0.55, 2 * x - 0.35, 0.08, 0.69, shadow);
  // Pots at two depths, warm tips on the new growth and small clusters of fruit.
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 8; i++) {
      const xx = (i - 3.5) * 0.409;
      if (row && Math.abs(xx - door) < 0.49) continue;
      const z = row ? front - 0.32 - rn() * 0.29 : rear + 0.56;
      const bottom = row ? 0.139 : 0.5,
        top = bottom + 0.324;
      k.cyl(xx, bottom, z, 0.112, 0.185, 0.311, 8, hex(0xc47045));
      k.cyl(xx, top - 0.065, z, 0.2, 0.2, 0.072, 8, hex(0xe99352));
      const ht = (row ? 0.82 : 1.1) + rn() * 0.44 + (1 - Math.abs(xx / x)) * 0.48;
      pole(k, [xx, top, z], [xx, top + ht, z], 0.028, 0.013, leaf[0], 5);
      for (let j = 0; j < 16; j++) {
        const t = j / 16;
        k.leaf(
          xx,
          top + ht * t,
          z,
          0.49 - t * 0.155 + rn() * 0.121,
          j * 2.4 + rn(),
          0.12 + t * 0.53,
          leaf[1 + ((i + j) % 3)],
          0.49,
        );
        if (j === 8 || j === 10)
          k.blob(
            xx + (j === 8 ? 0.09 : -0.09),
            top + ht * t,
            z + 0.157,
            0.083,
            0.092,
            0.084,
            i % 3 ? hex(0xffbb27) : hex(0xf1562f),
            6,
            4,
            0.08,
            j,
          );
      }
    }
  k.at(door + 0.59, 0, front, 0, () => hangLantern(k, 0, 1.912, 0, 0.172, 0.71));
}

// A forked gum tree, open platform and working-side hoist. The ladder lands on the original door tile.
export function treehouse({ k, w, v, winter }: Ctx): void {
  const dx = doorX('treehouse', w);
  const rn = rng(631 + v * 13),
    trunk = hex(0xe9c395),
    amber = hex(0xae5629),
    pale = hex(0xffe0b4);
  const timber = hex(0xb06835),
    cut = hex(0xe4ab6c),
    rope = hex(0x78401e);
  const bark = mottle(trunk, 17, 0.38, 6, 0.32);
  function fork(a: V3, b: V3, r: number, end: number): void {
    pole(k, a, b, r, end, bark, 10);
    k.blob(...b, end * 1.01, end * 1.1, end * 1.01, bark, 8, 4, 0.03, 62);
    // Patches of cinnamon bark peeling in long strips.
    for (let i = 0; i < 9; i++) {
      const theta = i * 2.39,
        start = rn() * 0.65,
        stop = start + rn() * 0.18 + 0.136;
      const point = (t: number): V3 => {
        const radius = (r + (end - r) * t) * 0.953;
        return [
          a[0] + t * (b[0] - a[0]) + Math.cos(theta) * radius,
          a[1] + t * (b[1] - a[1]),
          a[2] + t * (b[2] - a[2]) + Math.sin(theta) * radius,
        ];
      };
      pole(k, point(start), point(stop), r * 0.143, r * 0.022, i % 3 ? amber : pale, 4);
    }
  }
  const t: V3 = [0.1, 1.21, -0.27],
    trunkFork: V3 = [0.255, 3.23, -0.32],
    left: V3 = [-1.46, 2.8, -0.21];
  fork([0.18, 0.064, -0.22], t, 0.609, 0.42);
  fork(t, trunkFork, 0.435, 0.311);
  fork(trunkFork, [-0.26, 4.68, -0.5], 0.33, 0.149);
  fork(trunkFork, [1.49, 4.24, -0.19], 0.219, 0.097);
  fork(trunkFork, [0.54, 4.39, 0.67], 0.167, 0.091);
  fork(t, [-1.22, 1.78, -0.34], 0.301, 0.162);
  fork([-1.22, 1.78, -0.34], left, 0.173, 0.122);
  fork(left, [-1.65, 3.99, -0.45], 0.149, 0.085);
  fork(left, [-1.025, 3.813, 0.36], 0.117, 0.064);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.897;
    pole(k, [0.16, 0.48, -0.24], [0.1 + Math.cos(a) * 0.985, 0.031, -0.24 + 0.93 * Math.sin(a)], 0.313, 0.045, bark);
  }
  const deck = 2.03;
  k.with('timber', () => {
    for (const x of [-1.55, -0.65, 0.75]) {
      k.cbox(x, deck - 0.153, -0.012, 0.127, 0.182, 2.421, timber, timber, 0);
      span(k, [0.1, 0.95, -0.23], [x, deck - 0.21, 0.917], 0.137, timber);
    }
    for (let i = 0; i < 13; i++) {
      k.cbox(
        -0.39,
        deck - 0.05,
        -1.13 + i * 0.184,
        2.978,
        0.105,
        0.177,
        i % 2 ? timber : amber,
        mul(cut, 0.86 + rn() * 0.23),
        0,
      );
    }
    const posts: [number, number][] = [];
    for (const [x, z, l, yaw] of [
      [-0.038, 1.076, 2.135, 0],
      [-0.404, -1.041, 2.878, 0],
      [-1.831, 0, 2.121, 1.571],
      [1.043, 0, 2.121, 1.571],
    ]) {
      k.at(x, deck, z, yaw, () => {
        for (const y of [0.315, 0.64]) k.cbox(0, y, 0, l, 0.086, 0.074, timber, cut, 0);
        for (let j = 0; j <= 3; j++) {
          const xx = -l / 2 + (j * l) / 3;
          // rails meeting at a corner share one post
          const wx = x + xx * Math.cos(yaw),
            wz = z - xx * Math.sin(yaw);
          if (posts.some(([px, pz]) => Math.hypot(px - wx, pz - wz) < 0.05)) continue;
          posts.push([wx, wz]);
          k.cbox(xx, 0.27, 0, 0.108, 0.98, 0.108, timber, cut, 0);
          k.cbox(xx, 0.728, 0, 0.134, 0.091, 0.134, amber, cut);
          for (const y of [0.298, 0.336, 0.644]) k.cbox(xx, y, 0, 0.131, 0.025, 0.131, rope);
        }
      });
    }
    for (const s of [-1, 1]) {
      const xx = dx + s * 0.231;
      span(k, [xx, 0.045, 1.89], [xx, deck + 0.168, 1.124], 0.087, timber);
    }
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.7) / 9,
        y = t * deck;
      k.cbox(dx, y, 1.945 - t * 0.724, 0.678, 0.071, 0.118, amber, cut, 0);
      for (const s of [-1, 1]) k.cbox(dx + s * 0.229, y, 1.945 - t * 0.724, 0.044, 0.091, 0.136, rope, rope, 0);
    }
  });
  // Pulley and stitched basket.
  span(k, [0.45, 3.42, 0.03], [1.719, 3.42, 0.72], 0.104, timber);
  span(k, [0.774, 2.673, 0.195], [1.397, 3.402, 0.549], 0.092, amber);
  pole(k, [1.64, 3.38, 0.602], [1.64, 3.38, 0.793], 0.136, 0.136, rope, 10);
  pole(k, [1.64, 3.38, 0.738], [1.64, 3.38, 0.813], 0.064, 0.064, P.brass);
  pole(k, [1.763, 3.38, 0.696], [1.763, 2.133, 0.696], 0.021, 0.021, rope, 5);
  for (const side of [-1, 1])
    for (const z of [0.426, 0.966])
      pole(k, [1.763, 2.133, 0.696], [1.647 + side * 0.246, 1.736, z], 0.019, 0.019, rope, 5);
  k.cbox(1.647, 1.391, 0.696, 0.453, 0.093, 0.453, rope, rope, 0);
  for (let i = 0; i < 6; i++) {
    const d = 0.239 + 0.008 * i;
    for (const side of [-1, 1]) {
      const y = 1.423 + 0.061 * i;
      k.cbox(1.647, y, 0.696 + d * side, d * 2, 0.054, 0.043, i % 2 ? cut : timber, cut, 0);
      k.cbox(1.647 + d * side, y, 0.696, 0.042, 0.054, d * 2, i % 2 ? cut : timber, cut, 0);
      for (const x of [1.44, 1.655, 1.854]) k.cbox(x, y, 0.696 + d * side, 0.027, 0.068, 0.054, amber);
    }
  }
  for (const [x, y] of [
    [-0.951, 3.264],
    [-0.321, 3.43],
  ]) {
    pole(k, [x, y + 0.36, 0.71], [x, 4.41, 0.71], 0.014, 0.014, rope);
    lantern(k, x, y, 0.71, 1.543, hex(0xffbf39));
  }
  // The two sleeping koalas in the fork of the tree are part of the landmark.
  for (const [x, y, z] of [
    [-1.519, 2.927, 0.022],
    [1.228, 4.112, -0.07],
  ]) {
    const grey = hex(0x9c8a81),
      cream = hex(0xffedd8);
    k.blob(x, y, z, 0.198, 0.273, 0.172, grey, 8, 4, 0.041);
    k.blob(x, y, z + 0.067, 0.147, 0.218, 0.138, cream, 8, 4, 0.01);
    k.blob(x, y + 0.231, z, 0.24, 0.197, 0.195, grey, 9, 5, 0.03);
    for (const s of [-1, 1]) {
      k.blob(x + s * 0.21, y + 0.29, z, 0.111, 0.121, 0.075, grey, 7, 4, 0.077);
      k.blob(x + s * 0.211, y + 0.29, z + 0.04, 0.083, 0.088, 0.049, cream, 7, 4, 0.045);
      k.blob(x + s * 0.167, y - 0.052, z + 0.088, 0.08, 0.091, 0.096, grey, 6, 4);
      k.blob(x + s * 0.095, y + 0.237, z + 0.181, 0.042, 0.014, 0.017, P.dark, 6, 3, 0);
    }
    k.blob(x, y + 0.193, z + 0.19, 0.057, 0.071, 0.045, P.dark, 8, 4, 0.02);
  }
  const foliage = [0x556830, 0x709238, 0x92a33e, 0xb3b24d, 0x476535].map((c) => hex(c));
  for (const [x, y, z, r] of [
    [-0.86, 4.72, -0.55, 0.937],
    [0.47, 4.86, -0.37, 0.974],
    [1.223, 4.663, -0.265, 0.603],
    [-1.28, 4.03, -0.25, 0.488],
    [-0.648, 4.434, 0.644, 0.767],
    [0.522, 4.518, 0.602, 0.717],
    [0.51, 4.561, -1.11, 0.674],
    [-1.07, 4.203, -1.05, 0.678],
  ]) {
    k.blob(x, y, z, r, r * 0.433, r, foliage[1], 9, 5, 0.096, v + 2);
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4,
        xx = x + Math.cos(a) * r * 0.686,
        zz = z + Math.sin(a) * r * 0.746,
        yy = y + r * (0.063 + rn() * 0.183);
      k.blob(xx, yy, zz, r * 0.339, r * 0.218, r * 0.319, foliage[(i + v) % 4], 7, 4, 0.19, i);
      for (let j = 0; j < 9; j++)
        k.leaf(
          xx,
          yy,
          zz,
          0.256 + rn() * 0.191,
          a + j * 0.631,
          -0.645 - rn() * 0.832,
          foliage[Math.trunc(rn() * 5)],
          0.232,
        );
    }
    if (winter) snowLump(k, x, y + r * 0.373, z, r * 0.741, 0.116, r * 0.812, v);
  }
}
