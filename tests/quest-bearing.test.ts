import { expect, it } from 'vitest';
import { edgeBearing } from '../src/game/ui/bearing.ts';

it('points directly at the projected destination around every side of the screen', () => {
  for (let i = 0; i < 360; i++) {
    const angle = (i * Math.PI) / 180;
    const p = { x: 960 + 3500 * Math.cos(angle), y: 540 + 3500 * Math.sin(angle) };
    const edge = edgeBearing(p, 1920, 1080);
    expect(Math.sin(edge.angle)).toBeCloseTo(Math.sin(angle), 7);
    expect(Math.cos(edge.angle)).toBeCloseTo(Math.cos(angle), 7);
    expect(edge.x).toBeGreaterThan(69.99);
    expect(edge.x).toBeLessThan(1850.01);
    expect(edge.y).toBeGreaterThan(279.99);
    expect(edge.y).toBeLessThan(861.01);
    // The drawn arrow tip, its base and the goal all lie on the same ray.
    expect((p.x - edge.x) * Math.sin(edge.angle) - (p.y - edge.y) * Math.cos(edge.angle)).toBeCloseTo(0, 7);
  }
});

it('moves smoothly past a tile boundary without swinging towards the next turn', () => {
  const a = edgeBearing({ x: 2150, y: 200 }, 1920, 1080);
  const b = edgeBearing({ x: 2149, y: 201 }, 1920, 1080);
  expect(Math.abs(a.angle - b.angle)).toBeLessThan(0.002);
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1);
});
