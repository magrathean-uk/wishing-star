import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createWaterLife } from '../src/game/world/ambience/waterLife.ts';

function fixture() {
  const play = vi.fn();
  const draw: { x: number; y: number; alpha: number }[] = [];
  const pool = {
    warm: vi.fn(),
    take() {
      const point = { x: 0, y: 0, alpha: 0 };
      draw.push(point);
      const image = {
        setPosition(x: number, y: number) {
          point.x = x;
          point.y = y;
          return image;
        },
        setAlpha(alpha: number) {
          point.alpha = alpha;
          return image;
        },
        setScale: () => image,
        setTint: () => image,
        setBlendMode: () => image,
        setDepth: () => image,
      };
      return image;
    },
  };
  const services = { pool: () => pool, fx: { play } } as unknown as AmbientServices;
  const game = {
    c: {
      areas: {
        bay: {
          id: 'bay',
          w: 9,
          h: 9,
          terrain: [
            'WWWWWWWWW',
            'sssssssss',
            'ggggggggg',
            'ggggqgggg',
            'ggggggggg',
            'ggggggggg',
            'ggggggggg',
            'ggggggggg',
            'ggggggggg',
          ],
        },
      },
    },
    s: { area: 'bay' },
    rt: { paused: false },
  } as unknown as Game;
  const context = {
    game,
    camera: { worldView: { left: 0, top: 0, right: 576, bottom: 576 } },
    heroX: 4.5 * 64,
    heroY: 1.5 * 64,
    dt: 0.1,
    tier: 'full',
    density: 1,
    xmas: false,
    stage: false,
    indoor: false,
  } as unknown as AmbientContext;
  const water = createWaterLife(services);
  water.enter!(game);
  const update = (frames = 1) => {
    for (let i = 0; i < frames; i++) {
      draw.length = 0;
      water.update!(context);
    }
  };
  return { water, game, context, play, pool, draw, update };
}

describe('water life', () => {
  it('emits a bounded stepping ripple only next to water and no faster than every 0.6 seconds', () => {
    const f = fixture();
    f.update();
    const step = () => f.water.step!(4.5 * 64, 1.5 * 64, 'step_sand', 'right', f.game);
    step();
    step();
    expect(f.play).toHaveBeenCalledTimes(1);
    expect(f.play).toHaveBeenCalledWith('ripple', 4.5, 0.9);
    f.update(7);
    step();
    expect(f.play).toHaveBeenCalledTimes(2);
    f.water.step!(4.5 * 64, 7.5 * 64, 'step_grass', 'right', f.game);
    expect(f.play).toHaveBeenCalledTimes(2);
  });

  it('shows bounded visible sea foam, holds its pulse while paused and honours motion preferences', () => {
    const f = fixture();
    f.update();
    expect(f.pool.warm).toHaveBeenCalledOnce();
    expect(f.draw.length).toBeGreaterThan(0);
    expect(f.draw.length).toBeLessThanOrEqual(12);
    const first = f.draw.map((point) => ({ ...point }));
    f.context.dt = 0;
    f.update();
    expect(f.draw).toEqual(first);
    f.context.tier = 'still';
    f.update();
    f.water.step!(4.5 * 64, 1.5 * 64, 'step_sand', 'up', f.game);
    expect(f.draw).toHaveLength(0);
    expect(f.play).not.toHaveBeenCalled();
  });

  it('only creates sparse pond life at visible nearby water in full effects', () => {
    const f = fixture();
    f.context.heroY = 3.5 * 64;
    f.update(65);
    expect(f.play).toHaveBeenCalledTimes(1);
    expect(f.play).toHaveBeenCalledWith('fishjump', 4.5, 3.5);
    f.context.tier = 'still';
    f.update(200);
    expect(f.play).toHaveBeenCalledTimes(1);
    f.context.tier = 'full';
    f.context.stage = true;
    f.update(200);
    expect(f.play).toHaveBeenCalledTimes(1);
  });

  it('never emits when paused, outside the area or without an adjacent bank', () => {
    const f = fixture();
    f.update();
    f.game.rt.paused = true;
    f.water.step!(4.5 * 64, 1.5 * 64, 'step_sand', 'up', f.game);
    f.update(80);
    expect(f.draw).toHaveLength(0);
    expect(f.play).not.toHaveBeenCalled();
    f.game.rt.paused = false;
    f.game.s.area = 'elsewhere';
    f.update();
    f.water.step!(4.5 * 64, 1.5 * 64, 'step_sand', 'up', f.game);
    expect(f.play).not.toHaveBeenCalled();
  });
});
