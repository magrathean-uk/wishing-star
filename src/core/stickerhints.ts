import type { Game } from './types.ts';

/** A region containing one still-unfound member of these two collectable sets. */
export function stickerSetHint(g: Game, set: string): string {
  const prefix = set === 'set_joeys' ? 'joey_' : set === 'set_longdogs' ? 'longdog_' : '';
  if (!prefix) return '';
  for (const area of Object.values(g.c.areas)) {
    for (const object of area.objects) {
      const id = object.d?.match(new RegExp(`sticker\\.(${prefix}\\d+):`))?.[1];
      if (!id || g.s.stickers[id]) continue;
      if (area.id !== 'island') return `Look in ${area.name}.`;
      const code = area.region[object.y]?.charAt(object.x);
      const region = Object.values(g.c.regions).find((r) => r.code === code);
      if (region) return `Look around ${region.name}.`;
    }
  }
  if (set === 'set_joeys' && [1, 2, 3].some((i) => !g.s.stickers[`joey_${i}`])) return "Help Mama Koala's joeys.";
  return '';
}
