import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';
import { createQuest } from '../src/game/world/juice/quest.ts';
import { createRewardUi } from '../src/game/ui/juice/rewardUi.ts';
import type { UiFrame, UiJuiceServices } from '../src/game/ui/juice/director.ts';

function game(): Game {
  return {
    c: { quests: { main: { kind: 'main', name: 'A main quest' }, side: { kind: 'side', name: 'A small quest' } } },
    s: { x: 4, y: 5, area: 'home', maxHp: 4, emeralds: 1 },
  } as unknown as Game;
}

function image() {
  const state = { visible: false, x: 0, y: 0, depth: 0, alpha: 1, displayWidth: 40, displayHeight: 40 };
  return Object.assign(state, {
    setVisible(value: boolean) {
      state.visible = value;
      return state;
    },
    setPosition(x: number, y: number) {
      state.x = x;
      state.y = y;
      return state;
    },
    setDepth(value: number) {
      state.depth = value;
      return state;
    },
    setAlpha(value: number) {
      state.alpha = value;
      return state;
    },
    setTint() {
      return state;
    },
    setBlendMode() {
      return state;
    },
    setScale() {
      return state;
    },
    setScrollFactor() {
      return state;
    },
    setDisplaySize() {
      return state;
    },
    setRotation() {
      return state;
    },
    destroy: vi.fn(),
  });
}

describe('main quest world rewards', () => {
  it('adds a ring and bounded motes for a main quest, and respects the effect tier', () => {
    const sprites = Array.from({ length: 16 }, () => image());
    let used = 0;
    const mark = vi.fn();
    const pool = { warm: vi.fn(), take: () => sprites[used++] };
    const effect = createQuest({ pool: () => pool, fx: { mark } } as unknown as AmbientServices);
    const g = game();
    const context = { game: g, dt: 0.1, tier: 'full', stage: false, density: 1 } as AmbientContext;
    effect.enter?.(g);
    effect.event?.({ t: 'reward', kind: 'quest', id: 'side' }, g);
    effect.update?.(context);
    expect(mark).not.toHaveBeenCalled();
    effect.event?.({ t: 'reward', kind: 'quest', id: 'main' }, g);
    effect.update?.(context);
    expect(mark).toHaveBeenCalledWith('fx_ring', 256, 320, 16, 180, 0.8, 0xffdf78, 0.48);
    expect(used).toBe(16);
    effect.enter?.(g);
    effect.event?.({ t: 'reward', kind: 'quest', id: 'main' }, g);
    used = 0;
    effect.update?.({ ...context, tier: 'still' });
    expect(mark).toHaveBeenCalledTimes(1);
    expect(used).toBe(0);
  });

  it('waits while paused and discards a reward when the area changes', () => {
    const mark = vi.fn();
    const effect = createQuest({
      pool: () => ({ warm() {}, take: () => null }),
      fx: { mark },
    } as unknown as AmbientServices);
    const g = game();
    const context = { game: g, dt: 0, tier: 'full', stage: false, density: 1 } as AmbientContext;
    effect.enter?.(g);
    effect.event?.({ t: 'reward', kind: 'quest', id: 'main' }, g);
    effect.update?.(context);
    expect(mark).not.toHaveBeenCalled();
    g.s.area = 'other';
    effect.update?.({ ...context, dt: 0.1 });
    expect(mark).not.toHaveBeenCalled();
  });
});

describe('reward UI', () => {
  it('shows main quest rays, heart shimmer and a timed count, with reduced motion', () => {
    const images = [image(), image()];
    const add = vi.fn().mockReturnValueOnce(images[0]).mockReturnValueOnce(images[1]);
    const effect = createRewardUi({ scene: { add: { image: add } } } as unknown as UiJuiceServices);
    const g = game();
    const setText = vi.fn();
    const hearts = [image(), image()];
    hearts[1]!.visible = true;
    const frame = { game: g, dt: 0.1, reduced: false, hearts, gemText: { setText } } as unknown as UiFrame;
    const box = { active: true, visible: true, x: 600, y: 120, depth: 45, alpha: 1 };
    effect.update?.(frame);
    effect.event?.({ t: 'reward', kind: 'quest', id: 'side' }, g);
    effect.banner?.({ kind: 'banner', head: 'Quest done!', sub: 'A small quest', color: 0 }, box as never, 500, 120);
    effect.update?.(frame);
    expect(images[0]!.visible).toBe(false);
    effect.event?.({ t: 'reward', kind: 'quest', id: 'main' }, g);
    effect.banner?.({ kind: 'banner', head: 'Quest done!', sub: 'A main quest', color: 0 }, box as never, 500, 120);
    effect.event?.({ t: 'reward', kind: 'heart', id: 'heart4' }, g);
    g.s.emeralds = 11;
    effect.update?.(frame);
    expect(images[0]!.visible).toBe(true);
    expect(images[1]!.visible).toBe(true);
    expect(setText).toHaveBeenLastCalledWith('3');
    effect.update?.({ ...frame, reduced: true });
    expect(images[1]!.visible).toBe(false);
    expect(images[0]!.alpha).toBeLessThan(0.1);
    g.s.emeralds = 15;
    setText.mockClear();
    effect.update?.({ ...frame, reduced: true });
    expect(setText).not.toHaveBeenCalled();
    effect.destroy?.();
    expect(images[0]!.destroy).toHaveBeenCalledOnce();
    expect(images[1]!.destroy).toHaveBeenCalledOnce();
  });
});
