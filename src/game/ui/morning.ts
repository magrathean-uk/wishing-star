import type { Game } from '../../core/types.ts';

/** The visitor's own greeting, when it describes the present on this morning's card. */
export function visitGreeting(g: Game, who: string, gift?: string, n = 1): string {
  const authored = g.c.chars[who]?.visit;
  const visit = g.s.visit;
  if (!gift || !g.c.items[gift] || !authored || g.s.flags['visited:' + who] !== g.s.day) return '';
  if (visit?.who !== who || visit.gift !== gift || visit.n !== n) return '';
  if (authored.gift !== gift || (authored.n ?? 1) !== n) return '';
  return authored.line;
}
