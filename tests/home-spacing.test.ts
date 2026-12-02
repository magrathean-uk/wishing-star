// Package 88 (G's play-test, 28 Nov 2026): round her home things were bunched up (the game posts' rings touching, mum
// between them, the claw machine, prize counter and log home jammed together, a friend under the seed stall). Every
// thing to use, every building spot and every place someone stands near home keeps a free tile from the others.
import { describe, expect, it } from 'vitest';
import type { AreaDef } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

/** Home, Toy Box Corner, the square and Granny's Garden. */
const BOX = { x0: 55, x1: 98, y0: 60, y1: 80 };
/** Pairs that sit together on purpose: the roof chest by its ladder, the mailbox on the cottage, and so on. */
const TOGETHER = new Set([
  'school|chest_school_roof',
  'chest_school_roof|site:school_ladder',
  'school|site:school_ladder',
  'school|@teacher',
  'cottage|mailbox',
  'noticeboard|square_lanterns',
  'bounty_board|note_toybox',
]);

interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  big: boolean;
}

function things(): Box[] {
  const isl = content.areas.island as AreaDef & { places: Record<string, { x: number; y: number }> };
  const inBox = (x: number, y: number) => x >= BOX.x0 && x <= BOX.x1 && y >= BOX.y0 && y <= BOX.y1;
  const out: Box[] = [];
  for (const o of isl.objects) {
    const t = content.objects[o.type]!;
    const big = (t.w ?? 1) > 1 || (t.h ?? 1) > 1;
    if (!inBox(o.x, o.y) || (!t.interact && !big) || (t.node && !t.interact)) continue;
    out.push({ id: o.id ?? o.type, x: o.x, y: o.y, w: t.w ?? 1, h: t.h ?? 1, big: big && !t.interact });
  }
  for (const s of isl.sites)
    if (inBox(s.rect.x, s.rect.y) && !out.some((b) => b.x === s.rect.x && b.y === s.rect.y))
      out.push({ id: 'site:' + s.id, ...s.rect, big: false });
  const seen = new Set<string>();
  for (const c of Object.values(content.chars))
    for (const sp of c.spots) {
      const p = isl.places[sp.at];
      if (!p || seen.has(sp.at) || !inBox(p.x, p.y)) continue;
      seen.add(sp.at);
      out.push({ id: '@' + sp.at, x: p.x, y: p.y, w: 1, h: 1, big: false });
    }
  return out;
}
/** Free tiles between two boxes (0 when they touch, below 0 when they overlap). */
const gap = (a: Box, b: Box) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));

describe('room to move round her home', () => {
  it('every thing to use and every place someone stands keeps a free tile from the others', () => {
    const all = things();
    const tight: string[] = [];
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]!;
        const b = all[j]!;
        if ((a.big && b.big) || TOGETHER.has(`${a.id}|${b.id}`) || TOGETHER.has(`${b.id}|${a.id}`)) continue;
        if (gap(a, b) < 1) tight.push(`${a.id} (${a.x},${a.y}) and ${b.id} (${b.x},${b.y})`);
      }
    expect(tight).toEqual([]);
  });

  it('the two game posts by her home are far enough apart that their rings never touch', () => {
    const posts = content.areas.island!.objects.filter((o) => o.id === 'home_hide_post' || o.id === 'home_keepy_post');
    expect(posts.length).toBe(2);
    expect(Math.abs(posts[0]!.x - posts[1]!.x) + Math.abs(posts[0]!.y - posts[1]!.y)).toBeGreaterThanOrEqual(4);
  });
});
