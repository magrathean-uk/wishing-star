import { describe, expect, it, vi } from 'vitest';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createWeather } from '../src/game/world/ambience/weather.ts';

function fixture() {
  const frames: { frame: string; x: number; y: number; depth: number; alpha: number }[] = [];
  const setWind = vi.fn();
  const pool = {
    warm: vi.fn(),
    take(frame: string) {
      const item = { frame, x: 0, y: 0, depth: 0, alpha: 0 };
      frames.push(item);
      const image = {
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
        setTint: () => image,
        setBlendMode: () => image,
        setDepth: (depth: number) => {
          item.depth = depth;
          return image;
        },
      };
      return image;
    },
  };
  const services = { pool: () => pool, sky: { setWind } } as unknown as AmbientServices;
  const context = {
    game: {
      s: { area: 'snow', xmas: true },
      c: { areas: { snow: { terrain: Array(20).fill('g'.repeat(20)) } } },
    },
    camera: { worldView: { left: 0, top: 0, width: 800, height: 600 } },
    dt: 0.1,
    tier: 'full',
    density: 1,
    wind: 0,
    heroX: 320,
    heroY: 320,
    xmas: true,
    indoor: false,
    dark: false,
    stage: false,
  } as unknown as AmbientContext;
  const weather = createWeather(services);
  weather.enter!(context.game);
  function draw() {
    frames.length = 0;
    weather.update!(context);
    return frames.map((frame) => ({ ...frame }));
  }
  return { weather, context, draw, pool, setWind };
}

describe('snow ambience', () => {
  it('draws a bounded foreground field and holds its pose when paused', () => {
    const { context, draw, pool } = fixture();
    expect(pool.warm).toHaveBeenCalledOnce();
    const first = draw();
    expect(first.filter((item) => item.depth === 90502)).toHaveLength(14);
    expect(first.length).toBeLessThanOrEqual(19);
    context.dt = 0;
    expect(draw()).toEqual(first);
    context.density = 0.5;
    expect(draw().filter((item) => item.depth === 90502)).toHaveLength(7);
  });

  it('suppresses effects indoors, in scenes and with reduced motion', () => {
    const { context, draw, setWind } = fixture();
    for (const change of ['indoor', 'dark', 'stage'] as const) {
      context[change] = true;
      expect(draw()).toEqual([]);
      expect(setWind).toHaveBeenLastCalledWith(0);
      context[change] = false;
    }
    context.tier = 'still';
    expect(draw()).toEqual([]);
    context.tier = 'full';
    context.xmas = false;
    expect(draw()).toEqual([]);
  });

  it('adds breath only after standing still and clears it when the player moves', () => {
    const { context, draw } = fixture();
    for (let i = 0; i < 25; i++) draw();
    expect(draw().some((item) => item.frame === 'soft' && item.depth !== 90502)).toBe(true);
    context.heroX += 2;
    expect(draw().some((item) => item.frame === 'soft' && item.depth !== 90502)).toBe(false);
  });

  it('keeps sparkles off water and shares a smooth gust with the existing snow', () => {
    const { context, draw, setWind } = fixture();
    const area = context.game.c.areas.snow!;
    area.terrain = Array(20).fill('w'.repeat(20));
    expect(draw().every((item) => item.frame !== 'flake')).toBe(true);
    for (let i = 0; i < 130; i++) draw();
    expect(setWind.mock.lastCall![0]).toBeGreaterThan(0);
  });
});
