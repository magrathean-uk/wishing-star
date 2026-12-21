import { type MeshBuilder, TAU, type V3 } from './kit.ts';
import { panel, piece, type Ring } from './pattern.ts';

/** Depth of the front skin at a point in the local drawing. */
export type Surface = (x: number, y: number) => number;

export function section(rings: Ring[], y: number) {
  let i = 1;
  while (i < rings.length - 1 && rings[i]![0] < y) i++;
  const a = rings[i - 1]!,
    b = rings[i]!;
  const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  const mix = (k: number) => (a[k] ?? 0) * (1 - t) + (b[k] ?? 0) * t;
  return { rx: mix(1), rz: mix(2), z: mix(4) };
}

export function ovalSurface(midY: number, w: number, h: number, depth: number, z = 0): Surface {
  return (x, y) => z + depth * Math.sqrt(Math.max(0, 1 - (x / w) ** 2 - ((y - midY) / h) ** 2));
}

/** Inverse of profile() for an unshifted, left/right symmetric head. */
export function profileSurface(rings: Ring[], round: number): Surface {
  return (x, y) => {
    const { rx, rz, z } = section(rings, y);
    return z + rz * Math.max(0, 1 - Math.abs(x / rx) ** (2 / round)) ** (round / 2);
  };
}

/** Draw on the actual muzzle in head coordinates. Centre both speech
 * meshes on its tangent so opening the jaw doesn't pull the lip away. */
export function lipJoint(skin: Surface, y: number, step: number, scale: number) {
  const z = skin(0, y);
  const tilt = Math.atan((skin(0, y + step) - skin(0, y - step)) / (2 * step));
  return {
    tilt,
    at: [0, y * scale, z * scale] as V3,
    part(b: MeshBuilder, name: string) {
      const p = piece(b, name, scale, [0, y, z]);
      p.matte!.rotateX(-tilt);
      return p;
    },
  };
}

/** A painted oval with its own curved surface, including at the outer edge. */
export function marking(
  b: MeshBuilder,
  skin: Surface,
  colour: number,
  x: number,
  y: number,
  w: number,
  h: number,
  offset: number,
  steps = 16,
) {
  panel(
    b,
    steps,
    steps > 12 ? 4 : 2,
    colour,
    (u, v) => {
      const px = x + w * v * Math.sin(u * TAU),
        py = y + h * v * Math.cos(u * TAU);
      return [px, py, skin(px, py) + offset];
    },
    true,
  );
}

// Work from the pupil outwards. Adjacent rings share the same boundary
// on the bulge, including the join to the head. No floating eyeballs in
// profile and no extra materials or textures per expression.
export function roundEye(
  eyes: MeshBuilder,
  lids: MeshBuilder,
  skin: Surface,
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    iris?: number;
    rim?: number;
    bulge?: number;
    lashes?: boolean;
    dot?: boolean;
    ink?: number;
    bright?: boolean;
    lid?: number;
    pupil?: number;
    closedSkin?: Surface;
  } = {},
) {
  const { iris, rim, bulge = 0.38, lashes = false, dot = false, ink = 0x291d1a, bright = false, lid = ink } = options;
  const surface: Surface = (px, py) =>
    skin(px, py) + w * (bulge * (1 - ((px - x) / w) ** 2 - ((py - y) / h) ** 2) + 0.022);
  const band = (from: number, to: number, paint: number, steps: number) => {
    panel(
      eyes,
      20,
      steps,
      paint,
      (u, v) => {
        const r = from + v * (to - from);
        const px = x + w * Math.sin(u * TAU) * r,
          py = y + h * Math.cos(u * TAU) * r;
        return [px, py, surface(px, py)];
      },
      true,
    );
  };
  const pupil = options.pupil ?? (dot ? 1 : bright ? 0.77 : iris ? 0.415 : 0.595);
  const border = bright ? 0.9 : 0.69;
  band(0, pupil, ink, 3);
  if (!dot) {
    if (iris) band(pupil, border, iris, 2);
    band(iris ? border : pupil, rim ? 0.84 : 1, 0xfff9ed, 2);
    if (rim) band(0.84, 1, rim, 1);
  }
  if (bright) {
    marking(eyes, surface, 0xffffff, x - w * 0.218, y + h * 0.397, w * 0.229, h * 0.212, w * 0.046, 12);
    marking(eyes, surface, 0xfff9ef, x + w * 0.3, y - h * 0.36, w * 0.099, h * 0.091, w * 0.046, 8);
  } else marking(eyes, surface, 0xffffff, x - w * 0.163, y + h * 0.217, w * 0.146, h * 0.143, w * 0.047, 10);
  // A painted lid is small enough to sit directly on the brow bone.
  const line: V3[] = [];
  for (let i = -3; i <= 3; i++) {
    const t = i / 3,
      px = x + 0.83 * w * t,
      py = y + h * (0.26 * t * t - 0.16);
    line.push([px, py, (options.closedSkin ?? skin)(px, py) + w * 0.04]);
  }
  lids.sweep(line, [0.043 * w, 0.102 * w, 0.112 * w, 0.102 * w, 0.043 * w], lid, 5);
  if (lashes)
    for (const d of [-1, 1]) {
      const a = x + d * w * 0.5,
        c = x + d * w * 0.81,
        f = y + h * 0.84,
        g = y + h * 1.17;
      eyes.sweep(
        [
          [a, f, surface(a, f)],
          [c, g, skin(c, g) + 0.076 * w],
        ],
        [w * 0.113, w * 0.028],
        ink,
        5,
      );
    }
}
