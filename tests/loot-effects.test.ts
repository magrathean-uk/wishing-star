import { describe, expect, it } from 'vitest';
import type { Game } from '../src/core/types.ts';
import { items } from '../src/data/items.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createLoot } from '../src/game/world/juice/loot.ts';
import { LOOT_RARITY, lootRarity } from '../src/game/world/juice/lootRarity.ts';

function fixture() {
  const drawn: { frame: string; x: number; y: number; alpha: number; depth: number }[] = [];
  let warmed = 0;
  const pool = {
    warm() {
      warmed++;
    },
    take(frame: string) {
      if (drawn.length === 20) return null;
      const value = { frame, x: 0, y: 0, alpha: 0, depth: 0 };
      drawn.push(value);
      const image = {
        setTexture: () => image,
        setPosition: (x: number, y: number) => {
          value.x = x;
          value.y = y;
          return image;
        },
        setScale: () => image,
        setTint: () => image,
        setBlendMode: () => image,
        setAlpha: (alpha: number) => {
          value.alpha = alpha;
          return image;
        },
        setDepth: (depth: number) => {
          value.depth = depth;
          return image;
        },
      };
      return image;
    },
  };
  const services = { pool: () => pool } as unknown as AmbientServices;
  const game = {
    s: { area: 'mine', drops: [{ area: 'mine', id: 'diamond', x: 3, y: 2, n: 1 }] },
    c: { items },
  } as unknown as Game;
  const context = {
    game,
    camera: { worldView: { left: 0, right: 1000, top: 0, bottom: 1000 } },
    dt: 0.1,
    tier: 'full',
    stage: false,
  } as unknown as AmbientContext;
  const loot = createLoot(services);
  loot.enter!(game);
  const draw = () => {
    drawn.length = 0;
    loot.update!(context);
    return drawn.map((value) => ({ ...value }));
  };
  return {
    loot,
    game,
    context,
    draw,
    get warmed() {
      return warmed;
    },
  };
}

describe('loot effects', () => {
  it('uses known item ids and preserves the data fallback for story items', () => {
    for (const id of Object.keys(LOOT_RARITY)) expect(items[id], id).toBeDefined();
    expect(lootRarity('space_part', items.space_part)).toBe('quest');
    expect(lootRarity('stick', items.stick)).toBe('common');
  });

  it('only draws nearby drops in the current area and stays below its fixed pool', () => {
    const { game, draw, warmed } = fixture();
    expect(warmed).toBe(1);
    game.s.drops.push({ area: 'other', id: 'diamond', x: 2, y: 2, n: 1 });
    game.s.drops.push({ area: 'mine', id: 'diamond', x: 100, y: 100, n: 1 });
    for (let i = 0; i < 30; i++) game.s.drops.push({ area: 'mine', id: 'diamond', x: i % 8, y: 4, n: 1 });
    const frames = draw();
    expect(frames.filter((f) => f.frame === 'soft')).toHaveLength(10);
    expect(frames.length).toBeLessThanOrEqual(20);
    expect(frames.every((f) => f.x < 1000 && f.y < 1000)).toBe(true);
  });

  it('keeps glow static with reduced motion', () => {
    const { game, context, draw } = fixture();
    game.s.drops.push({ area: 'mine', id: 'gold_ore', x: 4, y: 2, n: 1 });
    context.tier = 'still';
    const still = draw();
    for (let i = 0; i < 30; i++) expect(draw()).toEqual(still);
    context.stage = true;
    expect(draw()).toEqual([]);
  });

  it('holds its pose while paused and joins a rare pickup with a short sparkle', () => {
    const { game, context, loot, draw } = fixture();
    context.dt = 0;
    expect(draw()).toEqual(draw());
    loot.event!({ t: 'fx', id: 'pickup', x: 3, y: 2, item: 'diamond' }, game);
    game.s.drops.length = 0;
    expect(draw()).toMatchObject([{ frame: 'dot', x: 192, y: 128 }]);
    context.dt = 0.1;
    for (let i = 0; i < 5; i++) draw();
    expect(draw()).toEqual([]);
  });
});
