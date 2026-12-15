import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createPrints } from '../src/game/world/ambience/prints.ts';

function fixture() {
  const marks: { x: number; y: number; alpha: number; depth: number }[] = [];
  const image = {
    setTexture() {
      return this;
    },
    setPosition(x: number, y: number) {
      marks.push({ x, y, alpha: 0, depth: 0 });
      return this;
    },
    setScale() {
      return this;
    },
    setAlpha(alpha: number) {
      marks[marks.length - 1]!.alpha = alpha;
      return this;
    },
    setTint() {
      return this;
    },
    setBlendMode() {
      return this;
    },
    setDepth(depth: number) {
      marks[marks.length - 1]!.depth = depth;
      return this;
    },
  };
  const pool = { warm: vi.fn(), take: vi.fn(() => image) };
  const module = createPrints({ pool: () => pool } as unknown as AmbientServices);
  const game = {
    rt: { paused: false },
    s: { area: 'home' },
    c: { areas: { home: { indoor: false } } },
  } as unknown as Game;
  const context = { dt: 0, stage: false, tier: 'full' } as AmbientContext;
  function update(dt: number, tier: AmbientContext['tier'] = 'full') {
    marks.length = 0;
    context.dt = dt;
    context.tier = tier;
    module.update!(context);
    return [...marks];
  }
  return { module, game, pool, update };
}

describe('footprints', () => {
  it('uses the foot-contact surface and world position, with directional pairs', () => {
    const { module, game, pool, update } = fixture();
    module.step!(100, 200, 'step_stone', 'down', game);
    expect(update(0)).toHaveLength(0);
    module.step!(100, 200, 'step_snow', 'down', game);
    expect(pool.warm).toHaveBeenCalledOnce();
    expect(update(0)).toMatchObject([
      { x: 95, y: 200, depth: -600 },
      { x: 105, y: 200, depth: -600 },
    ]);
    module.step!(300, 400, 'step_mud', 'right', game);
    expect(update(0).slice(0, 2)).toMatchObject([
      { x: 300, y: 396 },
      { x: 300, y: 404 },
    ]);
  });

  it('expires by elapsed time, freezes while paused and clears on area entry', () => {
    const { module, game, update } = fixture();
    module.step!(0, 0, 'step_sand', 'down', game);
    const first = update(0)[0]!.alpha;
    expect(update(0)[0]!.alpha).toBe(first);
    expect(update(2.5)[0]!.alpha).toBeLessThan(first);
    expect(update(0.5)).toHaveLength(0);
    module.step!(0, 0, 'step_snow', 'down', game);
    module.enter!(game);
    expect(update(0)).toHaveLength(0);
    game.rt.paused = true;
    module.step!(0, 0, 'step_mud', 'down', game);
    expect(update(0)).toHaveLength(0);
  });

  it('bounds the pool and shows fewer footprints with reduced motion', () => {
    const { module, game, update } = fixture();
    for (let i = 0; i < 20; i++) module.step!(i, 0, 'step_sand', 'down', game);
    expect(update(0)).toHaveLength(32);
    expect(update(0, 'still')).toHaveLength(16);
    expect(update(3, 'still')).toHaveLength(0);
  });
});
