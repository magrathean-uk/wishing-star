// Seamless rounded profiles for the cast. Work in drawing units, then centre a
// piece on its joint. A second skin can follow a portion of the same surface,
// so markings bend round a character's flanks with the right foreshortening.
import { Color, Vector3 } from 'three';
import type { MeshBuilder, V3 } from './kit.ts';
import type { Part } from './biped.ts';

export type Ring = [y: number, width: number, depth: number, cx?: number, cz?: number];
const tau = 2 * Math.PI;
const power = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

export function piece(b: MeshBuilder, label: string, scale: number, at: V3 = [0, 0, 0]): Part {
  const geo = b.build(label);
  geo.translate(-at[0], -at[1], -at[2]);
  geo.scale(scale, scale, scale);
  return { matte: geo };
}

export function panel(
  b: MeshBuilder,
  n: number,
  m: number,
  colour: number,
  point: (u: number, v: number) => V3,
  wrap = false,
) {
  const start = b.pos.length / 3,
    width = wrap ? n : n + 1,
    rgb = new Color(colour);
  const a = new Vector3(),
    z = new Vector3(),
    t = new Vector3();
  for (let j = 0; j <= m; j++)
    for (let i = 0; i < width; i++) {
      const u = i / n,
        v = j / m;
      const p = point(u, v);
      b.pos.push(...p);
      const du = 0.3 / n,
        dv = 0.3 / m;
      const vy = Math.min(1 - 0.001, Math.max(0.001, v));
      a.set(...point(wrap ? u + du : Math.min(1, u + du), vy)).sub(
        t.set(...point(wrap ? u - du : Math.max(0, u - du), vy)),
      );
      z.set(...point(u, Math.min(1, v + dv))).sub(t.set(...point(u, Math.max(0, v - dv))));
      a.cross(z).normalize();
      b.nor.push(a.x, a.y, a.z);
      const shade = 0.915 + 0.085 * a.y;
      b.col.push(rgb.r * shade, rgb.g * shade, rgb.b * shade);
      if (j < m && i < n) {
        const k = start + j * width + i,
          l = start + j * width + ((i + 1) % width);
        b.idx.push(k, l, k + width, l, l + width, k + width);
      }
    }
}

export function profile(b: MeshBuilder, rings: Ring[], colour: number, round = 0.74, steps = 24) {
  function surface(row: number, t: number, extra = 0): V3 {
    const p = Math.min(rings.length - 1, Math.max(0, row));
    const k = Math.min(Math.floor(p), rings.length - 2);
    const interpolate = (axis: number) => (rings[k][axis] ?? 0) * (1 - (p - k)) + (rings[k + 1][axis] ?? 0) * (p - k);
    return [
      interpolate(3) + (interpolate(1) + extra) * power(Math.sin(t), round),
      interpolate(0),
      interpolate(4) + (interpolate(2) + extra) * power(Math.cos(t), round),
    ];
  }
  const count = rings.length - 1;
  panel(b, steps, count, colour, (u, v) => surface(v * count, u * tau), true);
  return (y: number, angle: number, relief = 0.45): V3 => {
    let i = 0;
    while (i < count - 1 && rings[i + 1][0] < y) i++;
    const row = i + (y - rings[i][0]) / Math.max(0.0001, rings[i + 1][0] - rings[i][0]);
    return surface(row, angle, relief);
  };
}

export function patch(
  b: MeshBuilder,
  surface: ReturnType<typeof profile>,
  colour: number,
  mid: number,
  wide: number,
  y: number,
  h: number,
  roundness = 0.8,
  raise = 0.46,
) {
  // Use equal latitude strips to keep the two rounded ends smooth.
  panel(b, 12, 12, colour, (u, v) => {
    const lat = (v - 0.5) * Math.PI;
    return surface(
      y + h * power(Math.sin(lat), roundness),
      mid + wide * (u * 2 - 1) * power(Math.cos(lat), roundness),
      raise,
    );
  });
}
