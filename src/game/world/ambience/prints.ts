import type { Dir, Game } from '../../../core/types.ts';
import type { AmbientModule, AmbientServices } from './director.ts';

interface Footprint {
  x: number;
  y: number;
  direction: Dir;
  colour: number;
  age: number;
  life: number;
}

const GROUND = -600;
const PAIRS = 16;
const SURFACES: Record<string, { life: number; colour: number }> = {
  step_snow: { life: 6, colour: 0xaebdcb },
  step_sand: { life: 3, colour: 0x987b55 },
  step_mud: { life: 4, colour: 0x705845 },
};

/** Foot contacts leave a fixed pool of small, world-anchored ground marks. */
export function createPrints(services: AmbientServices): AmbientModule {
  const pool = services.pool(PAIRS * 2);
  const prints: Footprint[] = Array.from({ length: PAIRS }, () => ({
    x: 0,
    y: 0,
    direction: 'down',
    colour: 0,
    age: 0,
    life: 0,
  }));
  let next = 0;

  function enter(): void {
    for (const print of prints) print.life = 0;
    next = 0;
  }

  function step(x: number, y: number, surface: string, direction: Dir, game: Game): void {
    const style = SURFACES[surface];
    if (!style || game.rt.paused || (surface === 'step_snow' && game.c.areas[game.s.area]?.indoor)) return;
    pool.warm();
    const print = prints[next]!;
    next = (next + 1) % PAIRS;
    print.x = x;
    print.y = y;
    print.direction = direction;
    print.colour = style.colour;
    print.age = 0;
    print.life = style.life;
  }

  return {
    enter,
    step,
    update(context) {
      const limit = context.tier === 'full' ? PAIRS : PAIRS / 2;
      let drawn = 0;
      for (let index = 0; index < PAIRS; index++) {
        const print = prints[(next - 1 - index + PAIRS) % PAIRS]!;
        if (print.life === 0) continue;
        print.age += Math.max(0, context.dt);
        const life = print.life;
        if (print.age >= life) {
          print.life = 0;
          continue;
        }
        if (context.stage || drawn >= limit) continue;
        const horizontal = print.direction === 'left' || print.direction === 'right';
        const alpha = 0.28 * Math.min(1, (life - print.age) / 1.2);
        for (const side of [-1, 1]) {
          const image = pool.take('dot');
          if (!image) return;
          image
            .setTexture('ambient-atlas', 'dot')
            .setPosition(print.x + (horizontal ? 0 : side * 5), print.y + (horizontal ? side * 4 : 0))
            .setScale(horizontal ? 0.42 : 0.26, horizontal ? 0.22 : 0.35)
            .setAlpha(alpha)
            .setTint(print.colour)
            .setBlendMode(0)
            .setDepth(GROUND);
        }
        drawn++;
      }
    },
  };
}
