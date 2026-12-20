import { test } from '../../core/cond.ts';
import type { AreaDef, Game, Rect } from '../../core/types.ts';
import { star } from './decoration.ts';
import { Sculpture } from './sculpt.ts';

/** Small marker stakes, flags and a plaited line round an unfinished build.
 * The site remains traversable. No new obstacle is added to the grid. */
export function outline(w: number, h: number): Sculpture {
  const m = new Sculpture();
  const X = w * 0.5 - 0.105,
    Z = h * 0.5 - 0.105;
  const blue = 0x418ea2,
    cream = 0xffdb98;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = X * sx,
        z = Z * sz;
      m.post(0x643f2b, x, 0.19, z, 0.036, 0.43);
      m.post(cream, x, 0.348, z, 0.038, 0.056);
      m.post(blue, x, 0.409, z, 0.046, 0.047);
      if (sx === 1) {
        for (let i = 0; i < 8; i++)
          m.box(
            i % 2 ? cream : blue,
            x,
            0.142 + 0.074 * ((i - 3.5) / 3.5) ** 2,
            ((i - 3.5) * Z) / 4,
            0.03,
            0.052,
            Z / 4 + 0.004,
            true,
          );
      }
      if (sz === 1) {
        for (let i = 0; i < 8; i++)
          m.box(
            i % 2 ? blue : cream,
            ((i - 3.5) * X) / 4,
            0.142 + 0.074 * ((i - 3.5) / 3.5) ** 2,
            z,
            X / 4 + 0.004,
            0.052,
            0.03,
            true,
          );
      }
    }
  m.post(0x855638, -X, 0.589, -Z, 0.039, 1.155);
  m.orb(cream, -X, 1.16, -Z, 0.068);
  m.box(blue, -X + 0.244, 0.953, -Z, 0.467, 0.323, 0.026);
  const emblem = star(cream, 0.122, 5, true);
  emblem.position.set(-X + 0.215, 0.962, -Z + 0.022);
  m.add(emblem);
  return m;
}
function covered(g: Game, a: AreaDef, r: Rect): boolean {
  const x = Math.floor(r.x + r.w / 2),
    z = Math.floor(r.y + r.h / 2);
  const live = g.rt.live[a.id];
  return a.objects.some((o, i) => {
    if (o.x > x || o.y > z || (live && !live[i])) return false;
    const d = g.c.objects[o.type];
    return !!d && !d.flat && x < o.x + (d.w ?? 1) && z < o.y + (d.h ?? 1);
  });
}

export function markSites(
  g: Game,
  a: AreaDef,
  cx: number,
  cz: number,
  r: number,
  place: (x: number, z: number, w: number, h: number) => void,
): void {
  for (const site of a.sites) {
    if (g.s.flags[site.flag] || !test(g, site.if)) continue;
    const { x, y, w, h } = site.rect;
    const u = x + w / 2,
      v = y + h / 2;
    if (Math.abs(u - cx) > r + w / 2 || Math.abs(v - cz) > r + h / 2) continue;
    // Missing bridge planks already show the exact gap in the crossing.
    if (a.barriers.some((b) => b.flag === site.flag && b.art === 'broken_bridge') || covered(g, a, site.rect)) continue;
    place(u, v, w, h);
  }
}
