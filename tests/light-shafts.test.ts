import { describe, expect, it } from 'vitest';
import type { Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createShafts } from '../src/game/world/ambience/shafts.ts';

function fixture() {
  const frames: { kind: string; x: number; y: number; alpha: number }[] = [];
  const pool = {
    warm() {},
    take(kind: string) {
      const frame = { kind, x: 0, y: 0, alpha: 0 };
      frames.push(frame);
      const image = {
        setPosition(x: number, y: number) {
          frame.x = x;
          frame.y = y;
          return this;
        },
        setAlpha(alpha: number) {
          frame.alpha = alpha;
          return this;
        },
        setScale() {
          return this;
        },
        setAngle() {
          return this;
        },
        setTint() {
          return this;
        },
        setBlendMode() {
          return this;
        },
        setDepth() {
          return this;
        },
      };
      return image;
    },
  };
  const module = createShafts({ pool: () => pool } as unknown as AmbientServices);
  const game = {
    s: { area: 'cafe_in', time: 0 },
    c: { areas: { cafe_in: { id: 'cafe_in', indoor: true, objects: [], doors: [] } }, objects: {} },
  } as unknown as Game;
  const context = {
    game,
    dt: 0.1,
    tier: 'full',
    density: 1,
    stage: false,
    indoor: true,
    camera: { worldView: { left: 0, right: 1200, top: 0, bottom: 600 } },
  } as unknown as AmbientContext;
  const draw = () => {
    frames.length = 0;
    module.update!(context);
    return [...frames];
  };
  return { module, game, context, draw };
}

describe('light shafts', () => {
  it('uses baked cafe windows, respects reduced and low effects, and disappears at night', () => {
    const { module, game, context, draw } = fixture();
    module.enter!(game);
    const full = draw();
    expect(full.filter((f) => f.kind === 'soft').map((f) => f.x)).toEqual([8.5 * 64, 12.5 * 64, 15.5 * 64]);
    expect(full.filter((f) => f.kind === 'dot')).toHaveLength(24);
    context.tier = 'still';
    expect(draw().map((f) => f.kind)).toEqual(['soft', 'soft', 'soft']);
    context.tier = 'full';
    game.s.time = 700;
    expect(draw()).toHaveLength(0);
  });

  it('reveals cottage shafts only as the matching extension walls open', () => {
    const { module, game, draw } = fixture();
    game.s.area = 'cottage';
    game.s.flags = {};
    game.c.areas.cottage = {
      id: 'cottage',
      indoor: true,
      objects: [],
      doors: [],
      barriers: [
        { flag: 'house1', rect: { x: 9, y: 1, w: 3, h: 8 } },
        { flag: 'house2', rect: { x: 12, y: 1, w: 4, h: 8 } },
      ],
    } as never;
    module.enter!(game);
    const shafts = () => draw().filter((frame) => frame.kind === 'soft');
    expect(shafts().map((frame) => frame.x)).toEqual([3.5 * 64]);
    expect(shafts()[0]!.alpha).toBeLessThan(0.3);
    game.s.flags.house1 = 1;
    expect(shafts().map((frame) => frame.x)).toEqual([3.5 * 64, 10.5 * 64]);
    game.s.flags.house2 = 1;
    expect(shafts().map((frame) => frame.x)).toEqual([3.5 * 64, 10.5 * 64, 14.2 * 64]);
  });

  it('holds motion while paused and suppresses effects during stage scenes', () => {
    const { module, game, context, draw } = fixture();
    module.enter!(game);
    context.dt = 0;
    expect(draw()).toEqual(draw());
    context.stage = true;
    expect(draw()).toHaveLength(0);
  });

  it('places no shafts in woodland, even in clearings beside trees (D224)', () => {
    const { module, game, context, draw } = fixture();
    game.s.area = 'forest';
    game.c.areas.forest = {
      id: 'forest',
      w: 6,
      h: 6,
      indoor: false,
      dark: false,
      terrain: Array(6).fill('gggggg'),
      region: Array(6).fill('FFFFFF'),
      objects: [{ id: 'tree', type: 'gum_tree', x: 2, y: 1 }],
      doors: [],
    } as never;
    game.c.objects.gum_tree = { w: 1, h: 1 } as never;
    context.indoor = false;
    module.enter!(game);
    expect(draw()).toHaveLength(0);
  });

  it('places one shaft at a cave exit and excludes links deeper underground', () => {
    const { module, game, context, draw } = fixture();
    context.indoor = false;
    game.s.area = 'mine1';
    game.c.areas.mine1 = {
      id: 'mine1',
      indoor: false,
      dark: true,
      objects: [],
      doors: [
        { x: 4, y: 1, to: 'island' },
        { x: 5, y: 1, to: 'island' },
        { x: 8, y: 5, to: 'mine2' },
      ],
    } as never;
    game.c.areas.island = { id: 'island', indoor: false, dark: false } as never;
    game.c.areas.mine2 = { id: 'mine2', indoor: false, dark: true } as never;
    module.enter!(game);
    expect(
      draw()
        .filter((f) => f.kind === 'shaft')
        .map((f) => f.x),
    ).toEqual([4.5 * 64]);
  });
});
