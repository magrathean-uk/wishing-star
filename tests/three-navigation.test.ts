import { describe, expect, it, vi } from 'vitest';
import { Repeater, takeDirection } from '../src/game/input.ts';

vi.mock('phaser', () => ({ default: { Input: { Keyboard: { KeyCodes: {} } } } }));

describe('Menu direction taps between 3D frames', () => {
  it('reads released arrows or WASD once, leaving other keys untouched', () => {
    const keys = new Set(['ArrowUp', 'KeyW', 'KeyD', 'Space']);
    const vertical = new Repeater(),
      horizontal = new Repeater();
    expect(vertical.step(0, 0.01, takeDirection(keys, 'y'))).toBe(-1);
    expect(horizontal.step(0, 0.01, takeDirection(keys, 'x'))).toBe(1);
    expect(vertical.step(0, 0.01, takeDirection(keys, 'y'))).toBe(0);
    expect([...keys]).toEqual(['Space']);
  });
  it('counts a fresh tap when the previous release was between frames', () => {
    const row = new Repeater();
    expect(row.step(-1, 0.016, -1)).toBe(-1);
    expect(row.step(-1, 0.016, -1)).toBe(-1);
    expect(row.step(-1, 0.24)).toBe(0);
    expect(row.step(-1, 0.07)).toBe(-1);
    expect(row.step(0, 0.016)).toBe(0);
    expect(row.step(0, 0.016, -1)).toBe(-1);
    expect(row.step(0, 0.016, -1)).toBe(-1);
  });
  it('cancels opposed taps and preserves the hold delay with no edge', () => {
    const row = new Repeater();
    const keys = new Set(['ArrowDown', 'KeyW', 'ArrowLeft', 'KeyD']);
    expect(takeDirection(keys, 'y')).toBe(0);
    expect(takeDirection(keys, 'x')).toBe(0);
    expect(keys.size).toBe(0);
    expect(row.step(1, 0.05)).toBe(1);
    expect(row.step(1, 0.28)).toBe(0);
    expect(row.step(1, 0.03)).toBe(1);
    expect(row.step(1, 0.04)).toBe(0);
    expect(row.step(1, 0.08)).toBe(1);
  });
});
