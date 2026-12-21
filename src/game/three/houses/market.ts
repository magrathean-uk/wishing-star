import type { Ctx } from './common.ts';
import { pole, span } from './joinery.ts';
import { type V3, hex, mul } from './kit.ts';
import { lantern, P, snowLump } from './parts.ts';

const nut = hex(0x8f4d27),
  oak = hex(0xbb7240),
  honey = hex(0xe59d5d),
  cream = hex(0xffedd1),
  plum = hex(0x4f294e);
type Stall = 'stall' | 'market_awning' | 'night_stall';

function counter({ k, v, h, w, winter }: Ctx, kind: Stall): void {
  const night = kind === 'night_stall',
    empty = kind === 'market_awning';
  const wood = night ? hex(0x613c45) : oak,
    light = night ? hex(0xb48579) : honey,
    dark = night ? hex(0x402737) : nut;
  const cloth = night ? [hex(0x542a61), hex(0xaf59b3)] : [empty ? hex(0xeb4c45) : hex(0x789140), cream];
  const side = w / 2 - 0.214,
    front = h / 2 - 0.326,
    back = -front;
  k.with('timber', () => {
    for (const x of [-side, side]) {
      for (const z of [front, back]) {
        k.cbox(x, 1.128, z, 0.141, 2.256, 0.151, wood, light, 0);
        k.cbox(x, 0.166, z, 0.207, 0.299, 0.206, dark, wood);
        k.cbox(x, 0.292, z, 0.217, 0.065, 0.219, light);
        k.cbox(x, 1.99, z, 0.185, 0.111, 0.185, dark, light);
        span(k, [x, 1.56, z], [x - Math.sign(x) * 0.444, 2.014, z], 0.085, wood);
        span(k, [x, 0.387, z], [x - Math.sign(x) * 0.433, 0.816, z], 0.095, wood);
      }
      span(k, [x, 2.106, front + 0.147], [x, 2.512, back - 0.151], 0.137, wood);
      span(k, [x, 2.229, back], [x, 2.479, back], 0.14, wood);
    }
    for (const z of [front, back]) k.cbox(0, 2.074, z, 2 * side + 0.123, 0.126, 0.122, wood, light, 0);
    k.cbox(0, 2.452, back, 2 * side + 0.13, 0.096, 0.122, wood, light, 0);
    if (!empty) {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 12; i++) {
          k.cbox((i - 5.5) * 0.2, 0.461, s * (front - 0.091), 0.193, 0.752, 0.045, mul(wood, 0.83 + (i % 3) * 0.076));
        }
        k.cbox(0, 0.124, s * (front - 0.038), side * 2, 0.121, 0.084, dark, light, 0);
        for (const x of [-0.61, 0.61]) {
          span(k, [x - 0.586, 0.155, s * (front - 0.017)], [x, 0.719, s * (front - 0.017)], 0.101, light);
          span(k, [x + 0.586, 0.155, s * (front - 0.017)], [x, 0.719, s * (front - 0.017)], 0.101, wood);
        }
        for (let i = 0; i < 5; i++)
          k.cbox(s * (side - 0.092), 0.446, (i - 2) * 0.213, 0.09, 0.731, 0.205, wood, light, 0);
      }
    }
    for (let j = 0; j < 6; j++) {
      k.cbox(0, 0.803, (j - 2.5) * 0.251, side * 2 + 0.112, 0.14, 0.242, wood, mul(light, 1 - 0.065 * (j % 3)), 0);
    }
    k.cbox(0, 0.764, front + 0.131, side * 2 + 0.215, 0.147, 0.103, wood, light, 0);
  });
  const n = 7,
    width = (2 * side + 0.181) / n;
  // Slack between the rails and the slight dip across the span are visible from above.
  const top = (x: number, t: number): V3 => [
    x,
    2.45 - 0.387 * t - 0.138 * Math.sin(t * Math.PI) - 0.096 * (1 - (x / side) ** 2),
    back - 0.166 + t * (front - back + 0.337),
  ];
  for (let i = 0; i < n; i++) {
    const x = (i - n * 0.5) * width,
      c = cloth[i % 2];
    for (let j = 0; j < 5; j++) {
      const u = j / 5,
        t = (j + 1) / 5;
      const a = top(x, u),
        b = top(x, t),
        q = top(x + width, t),
        d = top(x + width, u);
      // The shared cloth material already draws both sides. Coplanar
      // reverse faces flicker as the camera moves over the market.
      k.quad(a, b, q, d, c);
    }
    const corner = top(x, 1),
      next = top(x + width, 1);
    const hem = (j: number): V3 => {
      const a = (Math.PI * j) / 9,
        t = 0.5 - 0.5 * Math.cos(a);
      return [x + width * t, corner[1] + (next[1] - corner[1]) * t - 0.094 - Math.sin(a) * 0.142, corner[2]];
    };
    for (let j = 0; j < 9; j++) {
      const p = hem(j),
        q = hem(j + 1);
      const r: V3 = [p[0], corner[1] + ((p[0] - x) / width) * (next[1] - corner[1]), p[2]];
      const s: V3 = [q[0], corner[1] + ((q[0] - x) / width) * (next[1] - corner[1]), q[2]];
      k.quad(p, q, s, r, c);
    }
    if (winter && (i + v) % 3 === 1) {
      const [u, height, z] = top(x + width * 0.53, 0.2);
      snowLump(k, u, height + 0.01, z, 0.211, 0.066, 0.147, i);
    }
  }
  if (night)
    for (const x of [-side, side]) {
      pole(k, [x, 1.744, front + 0.155], [x, 2.074, front + 0.155], 0.021, 0.022, P.brassDark);
      lantern(k, x, 1.234, front + 0.155, 1.908, hex(0xffc34b));
    }
}

export function marketAwning(c: Ctx): void {
  counter(c, 'market_awning');
}

export function stall(c: Ctx): void {
  counter(c, 'stall');
  const { k } = c;
  const gold = hex(0xefaa39),
    red = hex(0xcd3920);
  // A folded cloth, cheese, scored loaf and a basket of apples.
  k.cbox(-0.461, 0.891, 0.344, 0.765, 0.024, 1.029, cream);
  k.cbox(-0.461, 0.638, 0.865, 0.767, 0.526, 0.022, cream);
  for (const x of [-0.789, -0.141]) k.cbox(x, 0.622, 0.881, 0.033, 0.481, 0.018, hex(0x88a143));
  k.cbox(-0.466, 0.429, 0.879, 0.731, 0.035, 0.023, hex(0x88a143));
  k.at(-0.939, 0.879, 0.319, 0.288, () => {
    k.cyl(0, 0, 0, 0.244, 0.238, 0.268, 12, gold);
    k.cyl(0, 0.263, 0, 0.237, 0.232, 0.018, 12, hex(0xffda64));
    for (let i = 0; i < 6; i++)
      k.blob(
        0.093 * Math.cos(i * 1.87),
        0.282,
        0.156 * Math.sin(i * 1.721),
        0.032,
        0.007,
        0.034,
        hex(0xc98923),
        6,
        3,
        0.049,
      );
  });
  k.at(-0.412, 1.043, 0.487, 0.361, () => {
    k.blob(0, 0, 0, 0.348, 0.18, 0.215, hex(0xbd6024), 12, 7, 0.038);
    for (let j = -1; j <= 1; j++)
      k.at(
        j * 0.142,
        0.122,
        0.031,
        0.166,
        () => k.blob(0, 0, 0, 0.031, 0.062, 0.151, hex(0xffc172), 8, 4, 0),
        0,
        -j * 0.278,
      );
  });
  for (const [x, z] of [
    [0.293, 0.334],
    [-0.6, -0.297],
    [0.756, -0.268],
  ]) {
    const r = x < 0 ? 0.381 : 0.299;
    k.cyl(x, 0.883, z, r * 0.669, r, 0.249, 11, oak);
    for (let i = 0; i <= 3; i++) {
      const a = r * (0.719 + i * 0.104);
      k.cyl(x, 0.893 + i * 0.074, z, a, a + 0.005, 0.03, 11, honey);
    }
    for (let i = 0; i < 10; i++) {
      const d = i < 7 ? r * 0.677 : r * 0.29,
        a = i * 2.497;
      const xx = x + Math.cos(a) * d,
        zz = z + Math.sin(a) * d,
        y = i < 7 ? 1.158 : 1.29;
      k.blob(xx, y, zz, 0.108, 0.111, 0.113, x < 0 ? gold : mul(red, 1 + 0.081 * (i % 4)), 8, 5, 0.065, i);
      k.cyl(xx, y + 0.074, zz, 0.012, 0.009, 0.087, 5, nut);
      k.leaf(xx, y + 0.122, zz, 0.096, a, 0.25, hex(0x759237));
    }
  }
  for (const x of [0.761, 1.024]) {
    k.cyl(x, 0.875, 0.528, 0.114, 0.13, 0.218, 10, x > 0.8 ? gold : hex(0xa23229));
    k.cyl(x, 1.092, 0.528, 0.109, 0.112, 0.059, 10, cream);
    k.cyl(x, 1.11, 0.528, 0.125, 0.118, 0.023, 10, nut);
  }
  for (let i = 0; i < 7; i++) {
    const y = 1.968 - i * 0.105;
    k.leaf(-1.281, y, 0.763, 0.267, i % 2 ? -0.79 : 0.75, -0.898, i % 2 ? hex(0x6d8632) : hex(0x95a632), 0.581);
  }
}

export function nightStall(c: Ctx): void {
  counter(c, 'night_stall');
  const { k } = c;
  const violet = hex(0x934497),
    gold = hex(0xf2ad39);
  k.cbox(0, 0.895, 0.322, 1.617, 0.034, 1.06, violet);
  k.cbox(0, 0.777, 0.865, 1.617, 0.246, 0.021, violet);
  for (let i = 0; i < 6; i++) {
    const x = (i - 3) * 0.269;
    k.tri([x, 0.663, 0.866], [x + 0.135, 0.479 + (i % 2) * 0.056, 0.866], [x + 0.27, 0.663, 0.866], violet);
  }
  // An illuminated crystal, potion bottles, skull and a little ghost.
  k.cbox(-0.777, 0.956, 0.476, 0.593, 0.101, 0.446, plum, violet);
  k.cyl(-0.777, 1.002, 0.436, 0.222, 0.159, 0.128, 12, gold);
  k.with('glow', () => k.blob(-0.777, 1.323, 0.436, 0.216, 0.216, 0.216, hex(0xb165ed), 11, 7, 0));
  k.blob(-0.846, 1.407, 0.616, 0.039, 0.031, 0.021, cream, 6, 4, 0);
  for (const [x, z] of [
    [-0.233, 0.408],
    [0.319, -0.296],
    [-0.516, -0.223],
  ]) {
    k.blob(x, 1.088, z, 0.157, 0.167, 0.157, violet, 9, 5, 0.01);
    k.cyl(x, 1.193, z, 0.065, 0.064, 0.143, 9, hex(0xcdabe4));
    k.cyl(x, 1.301, z, 0.094, 0.073, 0.119, 9, oak);
  }
  for (const [x, y, r] of [
    [0.209, 1.097, 0.179],
    [0.784, 1.174, 0.213],
  ]) {
    k.blob(x, y, 0.47, r, r, r, cream, 9, 6, 0.032);
    k.cyl(x, 0.922, 0.47, r, r * 0.827, y - 0.941, 10, cream);
    for (const d of [-1, 1]) k.blob(x + d * 0.071, y + 0.019, 0.47 + r * 0.919, 0.038, 0.053, 0.032, plum, 7, 4, 0);
    if (x > 0.5)
      for (const d of [-1, 0, 1]) k.blob(x + d * 0.143, 0.952, 0.607, 0.083, 0.069, 0.056, cream, 7, 4, 0.07);
  }
  for (const x of [-0.58, 0, 0.58]) {
    const y = 1.577 + 0.07 * Math.cos(x * 5);
    k.cyl(x, y, 0.516, 0.009, 0.009, 0.492, 5, nut);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.256637;
      k.tri(
        [x + Math.cos(a) * 0.092, y - Math.sin(a) * 0.092, 0.516],
        [x + 0.151 * Math.sin(a), y + 0.151 * Math.cos(a), 0.516],
        [x - Math.cos(a) * 0.092, y + Math.sin(a) * 0.092, 0.516],
        gold,
      );
    }
  }
}

// Low oval pavilion, set back just enough to keep the two middle steps visible.
export function bandstand({ k, v, w, h, winter }: Ctx): void {
  const edge = w / 2 - 0.056,
    depth = h / 2 - 0.086,
    base = 0.296,
    eave = 1.708;
  k.with('timber', () => {
    k.cbox(0, 0.129, -0.098, 2 * edge - 0.324, 0.257, 1.447, nut, oak);
    for (let i = 0; i < 25; i++)
      k.cbox((i - 12) * 0.226, base - 0.041, -0.106, 0.219, 0.088, 1.543, oak, mul(honey, 0.836 + (i % 4) * 0.061));
    for (const j of [0, 1]) k.cbox(0, 0.064 + j * 0.095, 0.787 - j * 0.133, 1.63 - 0.135 * j, 0.121, 0.263, nut, honey);
    for (const z of [-0.676, 0.486]) {
      k.cbox(0, eave - 0.018, z, 5.246, 0.144, 0.106, nut, honey, 0);
      for (const x of [-2.463, -0.974, 0.974, 2.463]) {
        k.cyl(x, base, z, 0.063, 0.05, 1.432, 9, cream);
        for (const y of [0.302, 1.497]) {
          k.cbox(x, y + 0.073, z, 0.194, 0.158, 0.181, cream, honey, 0);
          k.cbox(x, y + 0.139, z, 0.237, 0.057, 0.197, honey, cream, 0);
        }
        for (const s of [-1, 1]) span(k, [x, 1.289, z], [x + s * 0.261, 1.625, z], 0.053, honey);
      }
    }
  });
  const roof = hex(0xc04f23),
    cap = hex(0xdf7836);
  const edgeAt = (a: number, r: number, y: number): V3 => [Math.cos(a) * edge * r, y, Math.sin(a) * depth * r - 0.047];
  const radius = [1, 0.864, 0.679, 0.473, 0.274, 0.087];
  const heights = [eave + 0.049, eave + 0.127, eave + 0.232, eave + 0.386, eave + 0.568, eave + 0.705];
  for (let i = 0; i < 5; i++) {
    const n = 30 - 4 * i;
    for (let j = 0; j < n; j++) {
      const a = (j * 2 * Math.PI) / n,
        b = ((j + 1) * 2 * Math.PI) / n;
      const r = radius[i],
        s = radius[i + 1],
        y = heights[i],
        t = heights[i + 1] + 0.057,
        m = (a + b) * 0.5;
      const p = edgeAt(a, r, y),
        q = edgeAt(b, r, y),
        middle = edgeAt(m, r, y - 0.036);
      const left = edgeAt(a, s, t),
        right = edgeAt(b, s, t),
        centre = edgeAt(m, s, t + 0.017);
      const col = mul((j + i) % 3 ? roof : cap, 0.914 + 0.054 * ((j + v) % 4));
      k.quad(p, left, centre, middle, col);
      k.quad(middle, centre, right, q, col);
      k.quad(q, right, left, p, nut);
      k.quad(p, middle, edgeAt(m, r - 0.025, y - 0.069), edgeAt(a, r - 0.022, y - 0.04), cap);
      k.quad(middle, q, edgeAt(b, r - 0.022, y - 0.04), edgeAt(m, r - 0.025, y - 0.069), cap);
      if (winter && (i > 1 || j % 5 === 2)) {
        k.quad(
          edgeAt(a, r - 0.016, y + 0.034),
          edgeAt(a, s, t + 0.03),
          edgeAt(b, s, t + 0.03),
          edgeAt(b, r - 0.016, y + 0.034),
          P.snow,
        );
      }
    }
  }
  for (let i = 0; i < 23; i++) {
    const a = (Math.PI * i) / 22,
      b = (Math.PI * (i + 1)) / 22;
    const point = (t: number): V3 => edgeAt(t, 0.932, 1.703 - 0.127 * Math.abs(Math.sin(t * 4)));
    span(k, point(a), point(b), 0.016, nut);
    k.with('glow', () => k.blob(...point(a), 0.044, 0.064, 0.045, hex(0xffc94d), 6, 4, 0.017));
  }
  k.cyl(0, 2.406, -0.047, 0.277, 0.073, 0.145, 14, cap);
  k.cyl(0, 2.521, -0.047, 0.046, 0.028, 0.454, 8, P.brass);
  k.blob(0, 2.995, -0.047, 0.074, 0.074, 0.074, P.brass, 8, 4, 0);
  const flag = (t: number, z: number): V3 => [
    t * 0.63,
    2.921 - z * 0.24 + Math.sin(t * 6.28) * 0.046 - t * 0.027,
    -0.046 + Math.sin(t * 5) * 0.121,
  ];
  for (let i = 0; i < 6; i++) {
    const a = i / 6,
      b = (i + 1) / 6;
    k.quad(flag(a, 1), flag(b, 1), flag(b, 0), flag(a, 0), hex(0xdd3428));
  }
}
