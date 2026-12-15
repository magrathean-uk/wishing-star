import { describe, expect, it } from 'vitest';
import type { Ev, Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createMining } from '../src/game/world/juice/mining.ts';

function fixture() {
  const frames: { frame: string; x: number; y: number }[] = [];
  let warmed = 0;
  const pool = {
    warm: () => warmed++,
    take(frame: string) {
      const item = { frame, x: 0, y: 0 };
      frames.push(item);
      const image = {
        setPosition: (x: number, y: number) => {
          item.x = x;
          item.y = y;
          return image;
        },
        setScale: () => image,
        setAlpha: () => image,
        setTint: () => image,
        setBlendMode: () => image,
        setDepth: () => image,
      };
      return image;
    },
  };
  const game = {
    s: { area: 'mine', dir: 'right', flags: {}, taken: {}, nodes: {} },
    c: {
      areas: {
        mine: {
          objects: [
            { id: 'one', type: 'rock', x: 4, y: 5 },
            { id: 'two', type: 'oak', x: 2, y: 3 },
          ],
        },
        home: { objects: [] },
      },
      objects: {
        rock: { node: { tool: 'pick', hits: 4 }, w: 1, h: 1 },
        oak: { node: { tool: 'axe', hits: 3 }, w: 1, h: 1 },
      },
    },
  } as unknown as Game;
  const context = { game, dt: 0, tier: 'full', stage: false } as unknown as AmbientContext;
  const mining = createMining({ pool: () => pool } as unknown as AmbientServices);
  mining.enter!(game);
  const hit = (index: number, type: string) =>
    mining.event!({ t: 'fx', id: 'hit', x: 4.5, y: 5.5, n: index, item: type } as Ev, game);
  const draw = () => {
    frames.length = 0;
    mining.update!(context);
    return [...frames];
  };
  return {
    mining,
    game,
    context,
    hit,
    draw,
    get warmed() {
      return warmed;
    },
  };
}

describe('mining and chopping feedback', () => {
  it('shows real saved hit progress, advances cracks and removes them when a node is used', () => {
    const f = fixture();
    f.game.s.flags['hit:one'] = 1;
    f.hit(0, 'rock');
    expect(f.draw().map((item) => item.frame)).toEqual(['crack1', 'streak', 'streak', 'streak', 'streak']);
    f.game.s.flags['hit:one'] = 3;
    expect(f.draw()[0]?.frame).toBe('crack3');
    delete f.game.s.flags['hit:one'];
    f.game.s.nodes.one = 1;
    expect(f.draw().some((item) => item.frame.startsWith('crack'))).toBe(false);
  });

  it('restores a damaged rock and keeps information visible in reduced motion', () => {
    const f = fixture();
    f.game.s.flags['hit:one'] = 2;
    f.mining.enter!(f.game);
    f.context.tier = 'still';
    expect(f.draw().map((item) => item.frame)).toEqual(['crack2']);
    expect(f.warmed).toBeGreaterThan(0);
  });

  it('uses leaf particles for axes, honours reduced motion and expires the nudge', () => {
    const f = fixture();
    f.hit(1, 'oak');
    let out = { x: 0, y: 0 };
    f.mining.cameraNudge!(out, 0.016);
    expect(out).toEqual({ x: -3, y: 0 });
    expect(f.draw().map((item) => item.frame)).toEqual(['leaf', 'leaf', 'leaf']);
    f.context.tier = 'still';
    expect(f.draw()).toEqual([]);
    f.context.dt = 0.08;
    f.draw();
    f.mining.cameraNudge!((out = { x: 0, y: 0 }), 0.016);
    expect(out).toEqual({ x: 0, y: 0 });
  });

  it('ignores other hits and clears feedback on area changes', () => {
    const f = fixture();
    f.hit(0, 'wrong_type');
    expect(f.draw()).toHaveLength(0);
    f.hit(1, 'oak');
    f.game.s.area = 'home';
    expect(f.draw()).toHaveLength(0);
  });
});
