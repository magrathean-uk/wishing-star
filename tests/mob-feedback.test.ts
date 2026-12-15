import { describe, expect, it, vi } from 'vitest';
import type { Ev, Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';

const settings = vi.hoisted(() => ({ reduced: false }));
vi.stubGlobal('window', { matchMedia: () => ({ matches: settings.reduced }) });
const { createMobs } = await import('../src/game/world/juice/mobs.ts');

function fixture() {
  settings.reduced = false;
  const drawn: { frame: string; x: number; y: number; scale: number; alpha: number }[] = [];
  const bump = vi.fn();
  const actor = vi.fn(() => ({ bump }));
  const game = {
    s: { area: 'island' },
    rt: { mobs: [{ k: 7, x: 4.05, y: 5, area: 'island', hurtT: 0.2 }] },
    ev: [] as Ev[],
  } as unknown as Game;
  const pool = {
    warm: vi.fn(),
    take: (frame: string) => {
      const state = { frame, x: 0, y: 0, scale: 0, alpha: 0 };
      drawn.push(state);
      const image = {
        setPosition(x: number, y: number) {
          state.x = x;
          state.y = y;
          return this;
        },
        setScale(value: number) {
          state.scale = value;
          return this;
        },
        setAlpha(value: number) {
          state.alpha = value;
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
  const module = createMobs({ pool: () => pool, actor } as unknown as AmbientServices);
  module.enter!(game);
  const hit: Ev = { t: 'fx', id: 'hitmob', x: 4, y: 5, n: 1 };
  const puff: Ev = { t: 'fx', id: 'puff', x: 4, y: 5 };
  const draw = (dt = 0.1, tier: AmbientContext['tier'] = 'full', stage = false) => {
    drawn.length = 0;
    module.update!({ dt, tier, stage } as AmbientContext);
    return [...drawn];
  };
  return { module, game, hit, puff, actor, bump, pool, draw };
}

describe('mob feedback', () => {
  it('squashes the hurt mob and draws a bounded hit ring and circling stars', () => {
    const f = fixture();
    f.module.event!(f.hit, f.game);
    expect(f.actor).toHaveBeenCalledWith(7);
    expect(f.bump).toHaveBeenCalledWith(0.16);
    expect(f.pool.warm).toHaveBeenCalledOnce();
    const drawn = f.draw();
    expect(drawn.map((d) => d.frame)).toEqual(['ring', 'star', 'star', 'star']);
    expect(drawn[0]).toMatchObject({ x: 256, y: 285 });
    const beforePause = f.draw(0);
    expect(f.draw(0)).toEqual(beforePause);
    for (let i = 0; i < 6; i++) f.draw();
    expect(f.draw()).toEqual([]);
  });

  it('uses a cloud and rising sparkles only for a defeat in the same rules batch', () => {
    const f = fixture();
    f.game.ev = [f.hit, f.puff, { t: 'act', kind: 'defeat', id: 'mob' }];
    f.module.event!(f.hit, f.game);
    f.module.event!(f.puff, f.game);
    expect(f.draw().map((d) => d.frame)).toEqual(['soft', 'star', 'star', 'star', 'star']);
    f.module.enter!(f.game);
    f.game.ev = [f.hit, f.puff];
    f.module.event!(f.hit, f.game);
    f.module.event!(f.puff, f.game);
    expect(f.draw()[0]?.frame).toBe('ring');
    f.module.enter!(f.game);
    f.module.event!(f.puff, f.game);
    expect(f.draw()).toEqual([]);
  });

  it('respects reduced motion, stage and area changes', () => {
    const f = fixture();
    settings.reduced = true;
    f.module.event!(f.hit, f.game);
    expect(f.bump).toHaveBeenCalledWith(0.06);
    expect(f.draw(0, 'still')).toHaveLength(0);
    expect(f.draw(0, 'full', true)).toHaveLength(0);
    f.module.enter!(f.game);
    expect(f.draw()).toHaveLength(0);
  });

  it('caps simultaneous accents and never bumps an unrelated mob', () => {
    const f = fixture();
    for (let i = 0; i < 8; i++) f.module.event!({ ...f.hit, x: 20 + i } as Ev, f.game);
    expect(f.actor).not.toHaveBeenCalled();
    expect(f.draw()).toHaveLength(16);
  });
});
