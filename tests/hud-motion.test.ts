import { describe, expect, it } from 'vitest';
import { DAY_LEN } from '../src/core/cond.ts';
import { createHudMotion, hotbarHop } from '../src/game/ui/juice/hudMotion.ts';

function fixture() {
  const heart = {
    visible: true,
    scale: 1,
    tint: 0xffffff,
    setScale(value: number) {
      this.scale = value;
      return this;
    },
    setTint(value: number) {
      this.tint = value;
      return this;
    },
    clearTint() {
      this.tint = 0xffffff;
      return this;
    },
  };
  const hand = {
    visible: true,
    rotation: 0,
    setRotation(value: number) {
      this.rotation = value;
      return this;
    },
  };
  const frame = {
    game: { s: { hp: 2, time: 0 } },
    hearts: [heart],
    dial: { visible: true },
    hand,
    reduced: false,
    dt: 0.1,
  };
  const module = createHudMotion({} as never);
  const update = () => {
    // The UI draws the base hand position before each update.
    hand.rotation = 0;
    module.update!(frame as never);
  };
  return { frame, heart, hand, module, update };
}

describe('HUD motion', () => {
  it('hops four pixels and returns to the resting position', () => {
    expect(hotbarHop(0, false)).toBe(0);
    expect(hotbarHop(0.1, false)).toBeCloseTo(4);
    expect(hotbarHop(0.2, false)).toBe(0);
    expect(hotbarHop(0.1, true)).toBe(0);
  });

  it('gently beats the last heart, holds while paused and restores after healing', () => {
    const f = fixture();
    f.update();
    expect(f.heart.scale).toBeGreaterThan(1);
    expect(f.heart.scale).toBeLessThanOrEqual(1.035);
    const pausedScale = f.heart.scale;
    f.frame.dt = 0;
    f.update();
    expect(f.heart.scale).toBe(pausedScale);
    f.frame.game.s.hp = 4;
    f.update();
    expect(f.heart.scale).toBe(1);
    expect(f.heart.tint).toBe(0xffffff);
  });

  it('keeps a steady warm heart with reduced motion', () => {
    const f = fixture();
    f.frame.reduced = true;
    f.update();
    expect(f.heart.scale).toBe(1);
    expect(f.heart.tint).toBe(0xffefc8);
    f.module.destroy!();
    expect(f.heart.tint).toBe(0xffffff);
  });

  it('adds a short clock overshoot at one hour and skips large time jumps', () => {
    const f = fixture();
    f.update();
    f.frame.game.s.time = DAY_LEN / 24;
    f.frame.dt = 0.03;
    f.update();
    expect(f.hand.rotation).toBeGreaterThan(0);
    f.frame.game.s.time = DAY_LEN / 2;
    f.frame.dt = 0.3;
    f.update();
    expect(f.hand.rotation).toBe(0);
    f.frame.game.s.time += DAY_LEN / 24;
    f.frame.reduced = true;
    f.update();
    expect(f.hand.rotation).toBe(0);
  });
});
