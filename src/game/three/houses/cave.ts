// The island entrances keep the two original door tiles clear at their foot.
import type { Ctx } from './common.ts';
import { pole, span } from './joinery.ts';
import { type C, type Kit, type V3, hex, mottle, mul, rng } from './kit.ts';
import { lantern, snowLump } from './parts.ts';

export function mineMouth({ k, h, winter, v }: Ctx, detail: string): void {
  const lit = detail === 'lit',
    rn = rng(1071 + v * 33);
  const wood = hex(0x955223),
    cut = hex(0xd48d45),
    band = hex(0x4c4341);
  const rock = [0x827260, 0x957c64, 0xa49177, 0x72625d, 0x706869].map((c) => hex(c));
  const edge = h / 2 - 0.075,
    front = edge - 0.55;
  const deep = hex(0x23212e);
  // A real recess behind the portal, carried back to the dark end of the track.
  k.with('stone', () => {
    k.cbox(0, 0.042, 0, 2.89, 0.084, h - 0.115, rock[3], rock[1]);
    k.cbox(0, 1.429, -1.248, 2.811, 2.834, 0.252, deep);
    k.cbox(0, 2.368, -0.137, 2.576, 0.471, 2.38, rock[3], rock[2], 0);
    for (const s of [-1, 1]) {
      k.cbox(s * 1.361, 1.28, -0.117, 0.589, 2.48, 2.137, rock[4], rock[0]);
      for (let z = 0; z < 3; z++)
        for (let row = 0; row < 4; row++) {
          const x = 1.462 + rn() * 0.047;
          k.blob(
            x * s,
            0.422 + row * 0.673,
            -0.817 + z * 0.85,
            0.448,
            0.43,
            0.54,
            mottle(rock[(z + row + v) % 5], row + v, 0.36, 5, 0.29),
            7,
            5,
            0.145,
            z + row,
          );
        }
      for (let i = 0; i < 14; i++) {
        const t = i / 13,
          px = s * (1.267 + rn() * 0.221),
          pz = t * 2.113 - 0.984;
        k.blob(px, 2.416 + rn() * 0.193, pz, 0.364, 0.444, 0.29, rock[(i + 1) % 5], 6, 4, 0.147, i);
      }
    }
    for (let iz = 0; iz < 3; iz++)
      for (let j = 0; j < 5; j++) {
        const xx = (j - 2) * 0.536,
          zz = (iz - 1) * 0.838,
          yy = 2.642 + (1 - Math.abs(xx)) * 0.383 + rn() * 0.208;
        k.blob(xx, yy, zz, 0.51, 0.592, 0.568, mottle(rock[(j + iz) % 5], j, 0.32, 7, 0.081), 7, 5, 0.18, j + iz);
        if (winter && iz < 2) snowLump(k, xx, yy + 0.477, zz, 0.437, 0.123, 0.422, j + iz);
      }
    // Rubble under the barrel and beside the rails.
    for (let i = 0; i < 59; i++) {
      const safe = i % 2 ? 1 : -1,
        r = 0.042 + rn() * 0.137;
      k.blob(
        safe * (0.674 + rn() * 1.096),
        r * 0.738,
        0.911 + rn() * 0.354,
        r,
        r * 0.723,
        r * 0.937,
        rock[i % 5],
        6,
        4,
        0.147,
        i,
      );
    }
  });
  k.with('timber', () => {
    for (let row = 0; row < 3; row++) {
      const z = front - row * 0.922,
        x = 1.073 - row * 0.174,
        y = 2.255 - row * 0.229;
      const colour = mul(wood, 1 - 0.293 * row),
        rim = mul(cut, 1 - 0.325 * row);
      k.cbox(0, y, z, x * 2 + 0.41, 0.205, 0.248, colour, rim, 0);
      for (const s of [-1, 1]) {
        k.cbox(s * x, y / 2, z, 0.188, y, 0.19, colour, rim, 0);
        span(k, [s * x, y - 0.638, z + 0.029], [s * (x - 0.59), y - 0.075, z + 0.029], 0.151, rim);
        for (const b of [0.167, y - 0.361, y + 0.005]) {
          k.cbox(s * x, b, z, 0.217, 0.059, 0.225, band);
          pole(k, [s * x, b, z + 0.11], [s * x, b, z + 0.149], 0.027, 0.022, rim);
        }
      }
      if (row === 2) k.cbox(0, y * 0.5, z - 0.109, x * 2, y, 0.075, deep);
    }
    for (let i = 0; i < 10; i++)
      k.cbox(
        0.085,
        0.102,
        edge - 0.075 - 0.265 * i,
        1.228,
        0.077,
        0.113,
        i % 2 ? wood : hex(0x74432a),
        i % 2 ? cut : wood,
      );
  });
  k.with('brass', () => {
    for (const s of [-1, 1]) {
      k.cbox(0.085 + s * 0.387, 0.135, 0.143, 0.055, 0.078, 2.663, band, hex(0xc8bcb2));
      for (let j = 0; j < 7; j++)
        k.cyl(0.085 + s * 0.446, 0.139, edge - 0.075 - 0.265 * j, 0.024, 0.023, 0.024, 6, band);
    }
  });
  // A little laden ore truck tucked off the main line.
  k.at(-0.584, 0.157, 0.468, 0.148, () => {
    for (const x of [-0.324, 0.324])
      for (const z of [-0.254, 0.254]) {
        pole(k, [x * 0.836, 0.116, z], [x * 1.167, 0.116, z], 0.129, 0.129, band, 10);
        pole(k, [x, 0.116, z], [x * 1.198, 0.116, z], 0.062, 0.062, cut, 8);
      }
    for (let j = 0; j < 4; j++) {
      const d = 0.607 + 0.061 * j,
        y = 0.257 + 0.117 * j;
      k.cbox(0, y, 0, d, 0.11, d * 0.931, j % 2 ? wood : hex(0xba6b2e), cut, 0);
    }
    for (const s of [-1, 1]) {
      k.cbox(s * 0.238, 0.446, 0.348, 0.062, 0.455, 0.071, band);
      for (const t of [-1, 1]) k.blob(s * 0.238, 0.451 + t * 0.164, 0.391, 0.022, 0.022, 0.018, cut, 6, 3, 0);
    }
    for (let i = 0; i < 21; i++)
      k.blob(
        (rn() - 0.5) * 0.61,
        0.675 + rn() * 0.142,
        (rn() - 0.5) * 0.565,
        0.121,
        0.104,
        0.125,
        i % 5 ? hex(0x6a8091) : hex(0xa7d0dd),
        6,
        4,
        0.19,
        i,
      );
  });
  k.at(-1.459, 0, 1.109, 0, () => {
    k.lathe(
      [
        [0.195, 0.009],
        [0.244, 0.309],
        [0.191, 0.594],
      ],
      12,
      wood,
      true,
      true,
    );
    for (const y of [0.085, 0.486]) k.cyl(0, y, 0, 0.224, 0.224, 0.046, 12, band);
    k.cyl(0, 0.577, 0, 0.197, 0.197, 0.022, 12, cut);
  });
  for (const [x, y, z] of [
    [0.743, 1.557, 0.91],
    [-0.541, 1.371, -0.101],
  ]) {
    pole(k, [x, y + 0.36, z], [x, y + 0.684, z], 0.018, 0.018, band);
    if (lit) lantern(k, x, y, z, 1.39);
    else {
      k.cyl(x, y, z, 0.086, 0.084, 0.236, 8, band);
      k.cyl(x, y + 0.236, z, 0.112, 0.019, 0.135, 8, wood);
    }
  }
}

function star(k: Kit, x: number, y: number, z: number, r: number, colour: C): void {
  const pt = (i: number): V3 => {
    const a = (i * Math.PI) / 5;
    const d = (i % 2 ? 0.485 : 1) * r;
    return [x + d * Math.sin(a), y + d * Math.cos(a), z];
  };
  for (let j = 0; j < 10; j++) k.poly([[x, y, z + 0.027], pt(j + 1), pt(j)], [colour, mul(colour, 0.88), colour]);
}

export function hallGate({ k, h, w, v, winter }: Ctx, detail: string): void {
  const front = h * 0.5 - 0.239,
    back = -h * 0.5 + 0.157,
    half = w / 2 - 0.088;
  const rn = rng(983 + v);
  const open = detail === 'open',
    stars = open ? 6 : Number(detail);
  const shades = [0x534c62, 0x484455, 0x655a6c, 0x534e65, 0x413c51].map((h) => hex(h));
  const dark = hex(0x272336),
    rim = hex(0x887586),
    wall = hex(0x353143);
  // A bevel cut around each block catches the low evening sun.
  const block = (x: number, y: number, z: number, width: number, height: number, depth: number, shade: C) => {
    k.cbox(x, y, z, width - 0.019, height - 0.022, depth, shade, mul(shade, 1.32), 0);
    k.cbox(x, y, z + depth / 2, width - 0.073, height - 0.069, 0.024, mul(shade, 0.93), mul(shade, 1.193));
  };
  const stone = () => mottle(shades[Math.floor(rn() * 5)], Math.floor(99 * rn()), 0.151, 6, 0.12);
  const colour = () => shades[Math.trunc(rn() * 5)];
  k.with('stone', () => {
    k.cbox(0, 0.067, 0, w - 0.094, 0.134, h - 0.197, wall, shades[0]);
    k.cbox(0, 1.614, back + 0.117, w - 0.226, 3.167, 0.218, hex(0x17142e));
    for (const s of [-1, 1]) {
      k.cbox(s * (half - 0.263), 1.584, 0, 0.506, 3.145, front - back - 0.315, stone(), rim, 0);
      for (let j = 0; j < 8; j++) {
        for (let i = 0; i < 4; i++)
          block(s * (half - 0.258), 0.211 + 0.404 * j, back + 0.337 + 0.656 * i, 0.571, 0.401, 0.648, colour());
        block(s * (half - 0.217), 0.217 + 0.401 * j, front - 0.148, 0.467, 0.393, 0.568, colour());
      }
      for (const y of [0.187, 3.224]) block(s * 1.659, y, front - 0.138, 0.687, 0.381, 0.67, shades[0]);
      block(s * 1.659, 3.591, front - 0.194, 0.438, 0.366, 0.479, shades[2]);
      if (winter) snowLump(k, s * 1.659, 3.781, front - 0.19, 0.249, 0.075, 0.298, v);
    }
    // Stone lintel and crenellations across the entire span.
    k.cbox(0, 2.967, 0, 2.897, 0.662, front - back - 0.319, wall, shades[0], 0);
    for (let i = -2; i <= 2; i++) {
      block(i * 0.573, 2.853, front - 0.218, 0.575, 0.344, 0.292, colour());
      if (i % 2 === 0) {
        block(i * 0.563, 3.446, front - 0.188, 0.355, 0.414, 0.431, shades[2]);
        if (winter) snowLump(k, i * 0.563, 3.645, front - 0.195, 0.209, 0.06, 0.212, v);
      }
    }
    for (let i = -3; i <= 3; i++) block(i * 0.408, 3.161, front - 0.149, 0.416, 0.326, 0.392, shades[(i + 4) % 3]);
    for (const s of [-1, 1]) {
      span(k, [s * 1.334, 2.155, front - 0.09], [s * 0.795, 2.733, front - 0.09], 0.202, shades[2], 0.182);
      k.cbox(s * 1.297, 1.176, front - 0.109, 0.151, 2.281, 0.206, shades[2]);
    }
    // The sliding gate rises after the original socket interaction.
    if (!open) {
      k.cbox(0, 1.422, front - 0.698, 2.811, 2.721, 0.158, dark, wall);
      for (let j = 0; j < 8; j++) {
        const cut = j % 2 ? 4 : 5;
        for (let i = 0; i < cut; i++) {
          const width = 2.804 / cut;
          block((i - (cut - 1) / 2) * width, 0.27 + j * 0.317, front - 0.544, width, 0.31, 0.136, mul(colour(), 0.55));
        }
      }
    } else {
      for (let i = 0; i < 7; i++)
        k.cbox(0, 0.112, front - 0.242 - i * 0.322, 2.404, 0.087, 0.306, shades[3], mul(shades[0], 1 - i * 0.11));
    }
  });
  const y = open ? 2.89 : 1.39,
    z = front - (open ? 0.05 : 0.416);
  k.cbox(0, y, z - 0.034, 2.318, 0.399, 0.084, dark, wall);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.379;
    star(k, x, y, z + 0.018, 0.178, hex(0x181828));
    if (i < stars) k.with('glow', () => star(k, x, y, z + 0.049, 0.137, hex(0xffcf47)));
    else star(k, x, y, z + 0.049, 0.132, hex(0xd9ebf3));
  }
  if (open) {
    for (const s of [-1, 1])
      for (const z of [0.649, -0.311]) {
        k.cbox(s * 1.183, 1.591, z, 0.384, 0.074, 0.152, rim);
        k.with('glow', () => k.blob(s * 1.071, 1.737, z, 0.085, 0.164, 0.072, hex(0x92c4fa), 6, 4, 0.077));
      }
  }
}
