import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createCave } from '../src/game/world/ambience/cave.ts';

function fixture() {
  const frames: { frame: string; x: number; y: number; alpha: number; tint: number }[] = [];
  const ripple = vi.fn();
  let warmCount = 0;
  const pool = {
    warm: () => warmCount++,
    take(frame: string) {
      const item = { frame, x: 0, y: 0, alpha: 0, tint: 0 };
      frames.push(item);
      const image = {
        setTexture: () => image,
        setPosition: (x: number, y: number) => {
          item.x = x;
          item.y = y;
          return image;
        },
        setScale: () => image,
        setAlpha: (alpha: number) => {
          item.alpha = alpha;
          return image;
        },
        setTint: (tint: number) => {
          item.tint = tint;
          return image;
        },
        setBlendMode: () => image,
        setDepth: () => image,
      };
      return image;
    },
  };
  const services = { pool: () => pool, fx: { play: ripple } } as unknown as AmbientServices;
  const objects = [
    { id: 'crystal-a', type: 'crystal', x: 4, y: 1 },
    { id: 'iron-a', type: 'iron_rock', x: 8, y: 1 },
  ];
  const game = {
    s: { area: 'mine', taken: {}, nodes: {} },
    c: {
      areas: {
        mine: {
          dark: true,
          w: 12,
          h: 5,
          terrain: ['rrrrrrrrrrrr', 'tttttttttttt', 'tttttttttttt', 'tttttttttttt', 'rrrrrrrrrrrr'],
          objects,
        },
        home: { dark: false, terrain: [], objects: [] },
      },
      objects: { crystal: { id: 'crystal' }, iron_rock: { id: 'iron_rock', node: { hits: 4 } } },
    },
  } as unknown as Game;
  const context = {
    game,
    camera: { worldView: { left: -500, right: 1600, top: -500, bottom: 1000 } },
    dt: 0.1,
    tier: 'full',
    density: 1,
    heroX: 32,
    heroY: 260,
    dark: true,
    stage: false,
  } as unknown as AmbientContext;
  const cave = createCave(services);
  const draw = () => {
    frames.length = 0;
    cave.update!(context);
    return frames.map((frame) => ({ ...frame }));
  };
  cave.enter!(game);
  return { cave, game, context, draw, frames, ripple, warmCount };
}

describe('cave ambience', () => {
  it('uses cached mapped crystals, respects liveness and keeps its sprite budget', () => {
    const { game, draw, frames, warmCount } = fixture();
    expect(warmCount).toBe(1);
    expect(draw().some((item) => item.frame === 'soft' && item.x === 288)).toBe(true);
    expect(frames.length).toBeLessThanOrEqual(21);
    game.s.taken['crystal-a'] = 1;
    expect(draw().some((item) => item.frame === 'soft' && item.x === 288)).toBe(false);
  });

  it('holds all moving poses while paused and shows only static crystals in reduced motion', () => {
    const { context, draw, ripple } = fixture();
    const before = draw();
    context.dt = 0;
    expect(draw()).toEqual(before);
    expect(ripple).not.toHaveBeenCalled();
    context.tier = 'still';
    const still = draw();
    expect(still).toHaveLength(1);
    expect(still[0]).toMatchObject({ frame: 'soft', alpha: 0.25 });
    context.dt = 0.1;
    for (let i = 0; i < 50; i++) expect(draw()).toEqual(still);
    expect(ripple).not.toHaveBeenCalled();
  });

  it('keeps drips sparse and avoids the hero when the frame budget is lower', () => {
    const { context, draw, ripple } = fixture();
    context.density = 0.5;
    for (let i = 0; i < 80; i++) {
      const images = draw();
      expect(images.length).toBeLessThanOrEqual(12);
      for (const image of images) {
        if (image.tint === 0xb8caff || image.tint === 0xffefbf) continue;
        expect((image.x - context.heroX) ** 2 + (image.y - context.heroY) ** 2).toBeGreaterThanOrEqual(192 ** 2);
      }
    }
    expect(ripple.mock.calls.length).toBeGreaterThan(0);
    expect(ripple.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('does not draw in a stage or after leaving the dark area', () => {
    const { cave, game, context, draw } = fixture();
    context.stage = true;
    expect(draw()).toEqual([]);
    context.stage = false;
    context.dark = false;
    game.s.area = 'home';
    cave.enter!(game);
    expect(draw()).toEqual([]);
  });
});
