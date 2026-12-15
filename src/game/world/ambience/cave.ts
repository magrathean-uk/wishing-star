import { objLive, TERRAIN } from '../../../core/grid.ts';
import type { Game, MapObj } from '../../../core/types.ts';
import type { AmbientContext, AmbientModule, AmbientServices } from './director.ts';

interface Anchor {
  x: number;
  y: number;
  object?: MapObj;
}
interface Drip {
  x: number;
  y: number;
  age: number;
}

const TILE = 64;
const CLEAR_RADIUS = TILE * 3;
const ORES = new Set(['iron_rock', 'gold_rock', 'diamond_rock']);

function visible(context: AmbientContext, x: number, y: number): boolean {
  const view = context.camera.worldView;
  return x >= view.left - 40 && x <= view.right + 40 && y >= view.top - 40 && y <= view.bottom + 40;
}
function clear(context: AmbientContext, x: number, y: number): boolean {
  return (x - context.heroX) ** 2 + (y - context.heroY) ** 2 >= CLEAR_RADIUS ** 2;
}

/** A small, bounded field of light and movement in dark rooms. */
export function createCave(services: AmbientServices): AmbientModule {
  // Twelve motes, three drops or rings, and six crystal glows or ore glints.
  const pool = services.pool(21);
  const walls: Anchor[] = [];
  const crystals: Anchor[] = [];
  const ores: Anchor[] = [];
  const drips: Drip[] = Array.from({ length: 3 }, () => ({ x: 0, y: 0, age: -1 }));
  let clock = 0;
  let nextDrip = 2;
  let dripIndex = 0;
  let wallIndex = 0;

  function enter(game: Game): void {
    walls.length = 0;
    crystals.length = 0;
    ores.length = 0;
    clock = 0;
    nextDrip = 2;
    dripIndex = 0;
    wallIndex = 0;
    for (const drip of drips) drip.age = -1;
    const area = game.c.areas[game.s.area];
    if (!area?.dark) return;
    for (let y = 1; y < area.h; y++) {
      for (let x = 0; x < area.w; x++) {
        const here = TERRAIN[area.terrain[y]?.charAt(x) ?? ''];
        const above = area.terrain[y - 1]?.charAt(x);
        if (here?.walk && (above === 'r' || above === 'v' || above === 'c'))
          walls.push({ x: (x + 0.5) * TILE, y: (y + 0.4) * TILE });
      }
    }
    for (const object of area.objects) {
      const type = game.c.objects[object.type];
      if (!type) continue;
      const name = type.art ?? type.id;
      if (name === 'crystal') {
        crystals.push({ x: (object.x + (type.w ?? 1) / 2) * TILE, y: (object.y + 0.5) * TILE, object });
      } else if (ORES.has(object.type)) {
        ores.push({ x: (object.x + (type.w ?? 1) / 2) * TILE, y: (object.y + 0.35) * TILE, object });
      }
    }
    pool.warm();
  }

  return {
    enter,
    update(context) {
      if (!context.dark || context.stage) return;
      const { game, tier, heroX, heroY } = context;
      const dt = Math.max(0, Math.min(context.dt, 0.1));
      clock += dt;

      let accents = 0;
      for (let i = 0; i < crystals.length && accents < 6; i++) {
        const anchor = crystals[i]!;
        if (!visible(context, anchor.x, anchor.y) || (anchor.object && !objLive(game, anchor.object))) continue;
        const image = pool.take('soft');
        if (!image) break;
        image
          .setTexture('ambient-atlas', 'soft')
          .setPosition(anchor.x, anchor.y)
          .setScale(2.3)
          .setAlpha(tier === 'still' ? 0.25 : 0.25 + 0.06 * (1 + Math.sin((clock * Math.PI) / 2 + i)))
          .setTint(0xb8caff)
          .setBlendMode(1)
          .setDepth(90110);
        accents++;
      }
      if (tier === 'still') return;

      const count = Math.ceil(12 * context.density);
      for (let i = 0; i < count; i++) {
        const angle = (i * Math.PI * 2) / 12 + clock * 0.045;
        const radius = 198 + 10 * Math.sin(clock * 0.2 + i * 1.7);
        const x = heroX + Math.cos(angle) * radius;
        const y = heroY - 50 + Math.sin(angle) * radius;
        if (!visible(context, x, y) || !clear(context, x, y)) continue;
        const image = pool.take('dot');
        if (!image) break;
        image
          .setTexture('ambient-atlas', 'dot')
          .setPosition(x, y)
          .setScale(0.12)
          .setAlpha(0.18 + 0.08 * Math.sin(clock * 0.7 + i))
          .setTint(0xffe2a0)
          .setBlendMode(0)
          .setDepth(90105);
      }

      if (dt > 0 && clock >= nextDrip) {
        nextDrip = clock + 2.5 + (dripIndex % 3) * 0.5;
        for (let i = 0; i < walls.length; i++) {
          const wall = walls[(wallIndex + i) % walls.length]!;
          if (!visible(context, wall.x, wall.y) || !clear(context, wall.x, wall.y)) continue;
          const drip = drips[dripIndex % drips.length]!;
          drip.x = wall.x;
          drip.y = wall.y;
          drip.age = 0;
          dripIndex++;
          wallIndex = (wallIndex + i + 7) % walls.length;
          break;
        }
      }
      for (const drip of drips) {
        if (drip.age < 0) continue;
        drip.age += dt;
        if (drip.age >= 0.6) {
          drip.age = -1;
          // The shared FX ring is already pooled and lives for 0.6 s. Starts are at least 2.5 s apart.
          if (dt > 0 && visible(context, drip.x, drip.y) && clear(context, drip.x, drip.y))
            services.fx.play('ripple', drip.x / TILE, drip.y / TILE);
          continue;
        }
        if (!visible(context, drip.x, drip.y) || !clear(context, drip.x, drip.y)) continue;
        const image = pool.take('dot');
        if (!image) break;
        image
          .setTexture('ambient-atlas', 'dot')
          .setPosition(drip.x, drip.y - 42 + drip.age * 70)
          .setScale(0.11, 0.2)
          .setAlpha(0.5)
          .setTint(0xc6e9ff)
          .setBlendMode(0)
          .setDepth(90105);
      }

      for (let i = 0; i < ores.length && accents < 6; i++) {
        const anchor = ores[i]!;
        if (
          !visible(context, anchor.x, anchor.y) ||
          !clear(context, anchor.x, anchor.y) ||
          (anchor.object && !objLive(game, anchor.object))
        )
          continue;
        const phase = (clock + i * 1.41) % 6.5;
        if (phase >= 0.5) continue;
        const image = pool.take('dot');
        if (!image) break;
        image
          .setTexture('ambient-atlas', 'dot')
          .setPosition(anchor.x, anchor.y)
          .setScale(0.12)
          .setAlpha(0.35 * Math.sin((phase / 0.5) * Math.PI))
          .setTint(0xffefbf)
          .setBlendMode(1)
          .setDepth(90110);
        accents++;
      }
    },
  };
}
