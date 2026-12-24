import { describe, expect, it } from 'vitest';
import { Stillness } from '../src/game/three/stillness.ts';

const FRAME = 1000 / 60;
/** Which of the next frames draw the world. */
const frames = (still: Stillness, menuOpen: boolean, n: number) =>
  Array.from({ length: n }, () => still.due(menuOpen, FRAME));

describe('the world behind an open menu', () => {
  it('is drawn in every frame of play', () => {
    expect(frames(new Stillness(), false, 60)).not.toContain(false);
  });
  it('is drawn as the menu opens and then four times a second', () => {
    const still = new Stillness();
    expect(frames(still, true, 4)).toEqual([true, true, true, false]);
    const drawn = frames(still, true, 300).filter(Boolean).length;
    expect(drawn).toBeGreaterThanOrEqual(18);
    expect(drawn).toBeLessThanOrEqual(21);
  });
  it('is drawn at once when its picture was lost or changed, and once', () => {
    const still = new Stillness();
    frames(still, true, 5);
    still.ask();
    expect(frames(still, true, 2)).toEqual([true, false]);
  });
  it('is drawn in the frame in which the menu closes, and settles again for the next menu', () => {
    const still = new Stillness();
    frames(still, true, 5);
    expect(frames(still, false, 1)).toEqual([true]);
    expect(frames(still, true, 4)).toEqual([true, true, true, false]);
  });
});
