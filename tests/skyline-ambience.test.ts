import { describe, expect, it } from 'vitest';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createSkyline } from '../src/game/world/ambience/skyline.ts';

type Drawing = { frame: string; x: number; y: number; alpha: number; rotation: number; depth: number };
function fixture() {
  const frames: Drawing[] = [];
  let capacity = 0;
  let warmed = 0;
  const pool = {
    warm: () => warmed++,
    take(frame: string) {
      const item: Drawing = { frame, x: 0, y: 0, alpha: 0, rotation: 0, depth: 0 };
      frames.push(item);
      const image = {
        setPosition: (x: number, y: number) => {
          item.x = x;
          item.y = y;
          return image;
        },
        setDepth: (depth: number) => {
          item.depth = depth;
          return image;
        },
        setAlpha: (alpha: number) => {
          item.alpha = alpha;
          return image;
        },
        setRotation: (rotation: number) => {
          item.rotation = rotation;
          return image;
        },
        setScale: () => image,
        setTint: () => image,
        setBlendMode: () => image,
      };
      return image;
    },
  };
  const services = {
    pool: (count: number) => {
      capacity = count;
      return pool;
    },
  } as unknown as AmbientServices;
  const context = {
    camera: { worldView: { left: 0, top: 0, width: 960, height: 540 } },
    dt: 0.1,
    tier: 'full',
    density: 1,
    level: 0,
    wind: 0,
    indoor: false,
    dark: false,
    stage: false,
    xmas: false,
  } as unknown as AmbientContext;
  const skyline = createSkyline(services);
  skyline.enter!(context.game);
  const draw = () => {
    frames.length = 0;
    skyline.update!(context);
    return frames.map((item) => ({ ...item }));
  };
  return { context, draw, capacity, warmed };
}

describe('skyline ambience', () => {
  it('uses a fixed pool and suppresses every shadow in inaccessible settings', () => {
    const { context, draw, capacity, warmed } = fixture();
    expect(capacity).toBe(9);
    expect(warmed).toBe(1);
    expect(draw()).toHaveLength(3);
    for (const key of ['indoor', 'dark', 'stage', 'xmas'] as const) {
      context[key] = true;
      expect(draw()).toHaveLength(0);
      context[key] = false;
    }
    context.level = 0.04;
    expect(draw()).toHaveLength(0);
    context.level = 0;
    context.tier = 'still';
    expect(draw()).toHaveLength(0);
  });

  it('keeps cloud positions fixed when paused and reduces density with the governor', () => {
    const { context, draw } = fixture();
    const before = draw();
    context.dt = 0;
    expect(draw()).toEqual(before);
    context.density = 0.5;
    expect(draw()).toHaveLength(2);
  });

  it('draws a bounded, moving flock after 35 seconds and keeps it fixed when paused', () => {
    const { context, draw, capacity } = fixture();
    for (let i = 0; i < 350; i++) draw();
    const first = draw();
    expect(first).toHaveLength(capacity);
    expect(first.filter((item) => item.frame === 'streak')).toHaveLength(6);
    expect(first.every((item) => item.depth < 0)).toBe(true);
    const next = draw();
    expect(next[3]!.x).toBeGreaterThan(first[3]!.x);
    context.dt = 0;
    expect(draw()).toEqual(next);
  });
});
