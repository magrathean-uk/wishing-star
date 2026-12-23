import { expect, it } from 'vitest';
import type Phaser from 'phaser';
import { fillTint, isFilled, softTint } from '../src/game/tint.ts';
import { phaserSource } from './phaserSource.ts';

it('ends a flat fill when the picture is tinted again', () => {
  // Phaser's own tint, whose setTint keeps the mode it finds.
  const image = { ...phaserSource('gameobjects/components/Tint.js') } as Phaser.GameObjects.Image;
  expect(fillTint(image, 0xffffff)).toBe(image);
  expect(isFilled(image)).toBe(true);
  expect(softTint(image, 0xffcc88)).toBe(image);
  expect(isFilled(image)).toBe(false);
  expect(image.tintTopLeft).toBe(0xffcc88);
  softTint(image, 1, 2, 3, 4);
  expect([image.tintTopLeft, image.tintTopRight, image.tintBottomLeft, image.tintBottomRight]).toEqual([1, 2, 3, 4]);
});
