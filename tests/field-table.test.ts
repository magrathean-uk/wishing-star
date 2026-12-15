import { describe, expect, it } from 'vitest';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createFields } from '../src/game/world/ambience/fields.ts';
import { fieldStyle } from '../src/game/world/ambience/fieldTable.ts';

function fixture() {
  const frames: { frame: string; x: number; y: number; alpha: number }[] = [];
  let capacity = 0;
  let warmCount = 0;
  const services = {
    pool(limit: number) {
      capacity = limit;
      return {
        warm: () => warmCount++,
        take(frame: string) {
          const item = { frame, x: 0, y: 0, alpha: 0 };
          frames.push(item);
          const image = {
            setPosition(x: number, y: number) {
              item.x = x;
              item.y = y;
              return image;
            },
            setDepth() {
              return image;
            },
            setBlendMode() {
              return image;
            },
            setTint() {
              return image;
            },
            setScale() {
              return image;
            },
            setAlpha(alpha: number) {
              item.alpha = alpha;
              return image;
            },
          };
          return image;
        },
      };
    },
  } as unknown as AmbientServices;
  const context = {
    game: { s: { area: 'outside' }, c: { areas: { outside: { terrain: Array(40).fill('W'.repeat(40)) } } } },
    camera: { worldView: { left: 0, right: 1280, top: 0, bottom: 720 } },
    dt: 0.016,
    tier: 'full',
    density: 1,
    wind: 0,
    region: 'H',
    level: 0,
    heroX: 640,
    heroY: 360,
    stage: false,
    indoor: false,
    dark: false,
    xmas: false,
  } as unknown as AmbientContext;
  const fields = createFields(services);
  fields.enter!(context.game);
  const draw = () => {
    frames.length = 0;
    fields.update!(context);
    return frames.map((item) => ({ ...item }));
  };
  return { context, draw, capacity, warmCount };
}

describe('region fields', () => {
  it('selects region and time styles and suppresses them for Christmas', () => {
    expect(fieldStyle('H', 0, false)?.kind).toBe('petal');
    expect(fieldStyle('F', 0.3, false)).toMatchObject({ kind: 'firefly', count: 16 });
    expect(fieldStyle('S', 0.3, false)).toMatchObject({ kind: 'sea', count: 5 });
    expect(fieldStyle('H', 0, true)).toBeUndefined();
    expect(fieldStyle('M', 0, false)).toBeUndefined();
  });
  it('uses a bounded pool, holds while paused and clears the hero area', () => {
    const { context, draw, capacity, warmCount } = fixture();
    expect(capacity).toBe(20);
    expect(warmCount).toBe(1);
    const before = draw();
    expect(before.length).toBeGreaterThan(0);
    expect(before.length).toBeLessThanOrEqual(capacity);
    context.dt = 0;
    expect(draw()).toEqual(before);
    for (const item of before) {
      expect((item.x - context.heroX) ** 2 + (item.y - context.heroY) ** 2).toBeGreaterThanOrEqual(190 ** 2);
      expect(item.alpha).toBeLessThanOrEqual(0.5);
    }
  });
  it('scales the field with the frame budget and honours reduced motion', () => {
    const { context, draw } = fixture();
    context.heroX = -500;
    context.heroY = -500;
    expect(draw()).toHaveLength(12);
    context.density = 0.5;
    expect(draw()).toHaveLength(6);
    context.tier = 'still';
    expect(draw()).toHaveLength(0);
    context.tier = 'full';
    for (const key of ['stage', 'indoor', 'dark', 'xmas'] as const) {
      context[key] = true;
      expect(draw()).toHaveLength(0);
      context[key] = false;
    }
  });
  it('only places sea sparkle on sea tiles', () => {
    const { context, draw } = fixture();
    context.region = 'S';
    context.heroX = -500;
    context.heroY = -500;
    expect(draw()).toHaveLength(10);
    context.game.c.areas.outside!.terrain = Array(40).fill('g'.repeat(40));
    expect(draw()).toHaveLength(0);
  });
});
