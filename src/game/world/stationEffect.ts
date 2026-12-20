import type { Ev, Game } from '../../core/types.ts';

/** Identify a used chest or the nearest station for an actual successful craft. */
export function stationEffectTarget(
  game: Game,
  event: Ev,
): { map?: number; placed?: number; kind: 'chest' | 'table' | 'furnace' } | null {
  const area = game.c.areas[game.s.area];
  if (!area) return null;
  if (event.t === 'open' && event.ui === 'chest') {
    const placed = game.s.placed.find((item) => item.area === game.s.area && String(item.k) === event.arg);
    return placed ? { placed: placed.k, kind: 'chest' } : null;
  }
  if (event.t === 'fx' && event.id === 'sparkle') {
    const map = area.objects.findIndex(
      (object) =>
        game.c.objects[object.type]?.interact === 'chest' &&
        Math.abs(event.x - object.x - 0.5) < 0.01 &&
        Math.abs(event.y - object.y - 0.5) < 0.01,
    );
    return map < 0 ? null : { map, kind: 'chest' };
  }
  if (event.t !== 'sfx' || (event.id !== 'craft' && event.id !== 'smelt')) return null;
  const kind = event.id === 'smelt' ? 'furnace' : 'table';
  let nearest: { map?: number; placed?: number; kind: 'table' | 'furnace' } | null = null;
  let best = Infinity;
  area.objects.forEach((object, index) => {
    const def = game.c.objects[object.type];
    if (!game.rt.live[area.id]?.[index] || def?.interact !== kind) return;
    const dx = object.x + (def.w ?? 1) / 2 - game.s.x;
    const dy = object.y + (def.h ?? 1) / 2 - game.s.y;
    if (Math.abs(dx) >= 2.6 || Math.abs(dy) >= 2.6) return;
    const distance = dx * dx + dy * dy;
    if (distance < best) {
      best = distance;
      nearest = { map: index, kind };
    }
  });
  for (const item of game.s.placed) {
    if (item.area !== game.s.area || game.c.items[item.item]?.place?.use !== kind) continue;
    const dx = item.x + 0.5 - game.s.x;
    const dy = item.y + 0.5 - game.s.y;
    if (Math.abs(dx) >= 2.6 || Math.abs(dy) >= 2.6) continue;
    const distance = dx * dx + dy * dy;
    if (distance < best) {
      best = distance;
      nearest = { placed: item.k, kind };
    }
  }
  return nearest;
}
