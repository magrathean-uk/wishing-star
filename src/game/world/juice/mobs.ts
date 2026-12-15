import type { Game, Mob } from '../../../core/types.ts';
import type { AmbientModule, AmbientServices } from '../ambience/director.ts';

const TILE = 64;
const MAX_EFFECTS = 4;
const EFFECT_LIFETIME = 0.55;

interface HitEffect {
  x: number;
  y: number;
  age: number;
  defeated: boolean;
}

/** Short, pooled accents for a mob's hit and defeat. */
export function createMobs(services: AmbientServices): AmbientModule {
  const pool = services.pool(MAX_EFFECTS * 5);
  const hits: HitEffect[] = Array.from({ length: MAX_EFFECTS }, () => ({ x: 0, y: 0, age: -1, defeated: false }));
  let next = 0;

  function findHitMob(game: Game, x: number, y: number): Mob | undefined {
    let found: Mob | undefined;
    let best = 0.25 ** 2;
    for (const mob of game.rt.mobs) {
      if (mob.area !== game.s.area || mob.hurtT <= 0) continue;
      const distance = (mob.x - x) ** 2 + (mob.y - y) ** 2;
      if (distance < best) {
        found = mob;
        best = distance;
      }
    }
    return found;
  }

  return {
    enter() {
      pool.warm();
      for (const hit of hits) hit.age = -1;
    },
    event(event, game) {
      if (event.t !== 'fx') return;
      if (event.id === 'hitmob') {
        const mob = findHitMob(game, event.x, event.y);
        const reduced =
          typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (mob) services.actor(mob.k)?.bump(reduced ? 0.06 : 0.16);

        const hit = hits[next]!;
        next = (next + 1) % hits.length;
        hit.x = event.x;
        hit.y = event.y;
        hit.age = 0;
        hit.defeated = false;
      } else if (event.id === 'puff') {
        // A generic puff also appears when guests leave or furniture is removed. A defeat supplies
        // both a hit at this exact position and a defeat action in the same rules event batch.
        const defeated = game.ev.some((item) => item.t === 'act' && item.kind === 'defeat');
        if (!defeated) return;
        for (const hit of hits) {
          if (hit.age === 0 && hit.x === event.x && hit.y === event.y) {
            hit.defeated = true;
            break;
          }
        }
      }
    },
    update(context) {
      const dt = Math.max(0, Math.min(context.dt, 0.1));
      for (const hit of hits) {
        if (hit.age < 0) continue;
        hit.age += dt;
        if (hit.age >= EFFECT_LIFETIME) {
          hit.age = -1;
          continue;
        }
        if (context.stage || context.tier === 'still') continue;
        const progress = hit.age / EFFECT_LIFETIME;
        const x = hit.x * TILE;
        const y = hit.y * TILE;
        const alpha = 0.55 * (1 - progress);
        const ring = pool.take(hit.defeated ? 'soft' : 'ring');
        if (ring)
          ring
            .setPosition(x, y - 35)
            .setScale(hit.defeated ? 1.2 + progress : 0.65 + progress * 0.95)
            .setAlpha(hit.defeated ? alpha * 0.6 : alpha)
            .setTint(hit.defeated ? 0xf5f0e7 : 0xffe9ab)
            .setBlendMode(0)
            .setDepth(y + 1);
        const count = hit.defeated ? 4 : 3;
        for (let i = 0; i < count; i++) {
          const star = pool.take('star');
          if (!star) break;
          const angle = (i * Math.PI * 2) / count + progress * Math.PI;
          const radius = hit.defeated ? 15 + progress * 20 : 25;
          star
            .setPosition(
              x + Math.cos(angle) * radius,
              y - 55 + Math.sin(angle) * 11 - (hit.defeated ? progress * 35 : 0),
            )
            .setScale(0.3)
            .setAlpha(alpha)
            .setTint(i % 2 ? 0xffffff : 0xffe9ab)
            .setBlendMode(0)
            .setDepth(y + 2);
        }
      }
    },
  };
}
