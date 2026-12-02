// Package 73b (I5, D79): the Apple Cafe serves. Space at its counter opens the shop screen the stalls use (the stall
// `cafe_counter`); sitting at one of its tables with something from that counter in the bag, when her hearts are not
// full, she eats it there. R: Eat is not changed: this is only the table.
import { promised, take } from './bag.ts';
import { count } from './cond.ts';
import type { Game } from './types.ts';

export const CAFE_STALL = 'cafe_counter';
export const CAFE_SEAT = 'cafe_seat';

/** At a cafe table, restore as many missing hearts as possible and save dearer food for when it is needed. */
export function cafeSit(g: Game, x: number, y: number): boolean {
  const s = g.s;
  const missing = s.maxHp - s.hp;
  if (missing <= 0) return false;
  let best = '';
  let heal = 0;
  let price = Infinity;
  for (const row of g.c.stalls[CAFE_STALL]?.sells ?? []) {
    const h = Math.min(missing, g.c.items[row.item]?.heal ?? 0);
    if (h > 0 && (h > heal || (h === heal && row.price < price)) && count(g, row.item) > promised(g, row.item, 'all')) {
      best = row.item;
      heal = h;
      price = row.price;
    }
  }
  if (!best) return false;
  take(g, best, 1);
  s.hp += heal;
  g.ev.push({ t: 'sfx', id: 'eat' });
  g.ev.push({ t: 'sfx', id: 'chime' });
  g.ev.push({ t: 'fx', id: 'heart', x, y });
  g.ev.push({ t: 'act', kind: 'eat', id: best });
  return true;
}
