import { describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { CoinRun, impactMs, swingPush } from '../src/game/world/cues.ts';
import { modelFor } from '../src/game/three/scenery.ts';
import { bake } from '../src/game/three/sculpt.ts';

describe('Original world feedback in both views', () => {
  it('sounds one climb per step even with duplicate coin sounds or several toasts', () => {
    const coins = new CoinRun();
    const sound = { sfx: vi.fn(), arp: vi.fn() };
    const coin = { t: 'sfx', id: 'coin' } as const;
    const item = { t: 'toast', kind: 'item', text: '', item: 'emerald' } as const;
    coins.collect(coin);
    coins.collect(coin);
    coins.collect({ ...item, n: 8 });
    coins.collect({ ...item, item: 'ticket', n: 2 });
    coins.flush(sound);
    expect(sound.arp).toHaveBeenCalledExactlyOnceWith('coin', [0, 2, 4, 7, 9], 0.065, 0.8);
    expect(sound.sfx).not.toHaveBeenCalled();
    coins.collect(item);
    coins.flush(sound);
    coins.collect(coin);
    coins.flush(sound);
    coins.collect({ ...item, item: 'arrow', n: 99 });
    coins.flush(sound);
    expect(sound.sfx.mock.calls).toEqual([['coin'], ['coin']]);
    coins.collect({ ...item, n: 1_000 });
    coins.flush(sound);
    expect(sound.arp).toHaveBeenLastCalledWith('coin', [0, 2, 4, 7, 9, 12, 14, 16], 0.065, 0.8);
  });
  it('keeps the four original impact timings and the two notes of a push', () => {
    const g = newGame(content, { hero: 'bluey', seed: 553 });
    expect(impactMs(g, { t: 'sfx', id: 'ouch' })).toBe(34);
    expect(impactMs(g, { t: 'fx', id: 'hitmob', x: 0, y: 0 })).toBe(50);
    expect(impactMs(g, { t: 'reward', kind: 'shard', id: 'sun' })).toBe(70);
    for (const id of ['creeper_king', 'spider_jockey', 'zombie', 'cow']) {
      expect(impactMs(g, { t: 'reward', kind: 'sticker', id: 'mob_' + id })).toBe(
        content.mobs[id]?.role === 'boss' ? 90 : 0,
      );
    }
    const sound = { sfx: vi.fn() };
    swingPush(sound, 'push2');
    expect(sound.sfx.mock.calls).toEqual([
      ['windup', 0.7, 0, 1.3],
      ['whoosh', 0.6, 0, 0.9 + 0.24],
    ]);
  });
  it('pins the right miniature kit to each sign in the island data', () => {
    const signs = content.areas.island!.objects.filter((o) => o.type === 'gear_board');
    expect(signs.length).toBe(4);
    for (const o of signs) {
      const board = modelFor(o.type, 2, 1, 0, o.id === 'gear_mine', false, o.d)!;
      const ids = o.d!.split(',');
      expect(board.children.filter((c) => c.name).map((c) => c.name)).toEqual(ids);
      const baked = bake(board);
      expect(baked.boundingBox!.max.y).toBeLessThan(2.1);
      expect(baked.boundingBox!.min.y).toBeGreaterThan(-0.01);
      expect(baked.boundingBox!.max.z).toBeLessThan(0.6);
      baked.dispose();
    }
  });
});
