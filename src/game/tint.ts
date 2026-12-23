import type Phaser from 'phaser';

// The two values of Phaser.TintModes used here. As plain numbers they need no browser in the tests.
const MULTIPLY: Phaser.TintModes.MULTIPLY = 0;
const FILL: Phaser.TintModes.FILL = 1;

type Tinted = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/** Draw the whole shape in one flat colour: a silhouette, or the white flash of a hit. */
export function fillTint<T extends Tinted>(image: T, colour: number): T {
  image.setTint(colour).setTintMode(FILL);
  return image;
}

/** Tint the picture itself, evenly or by corner, and end a flat fill. Phaser's own setTint leaves the fill on since version 4. */
export function softTint<T extends Tinted>(image: T, ...colours: [number] | [number, number, number, number]): T {
  image.setTint(...colours).setTintMode(MULTIPLY);
  return image;
}

export function isFilled(image: Pick<Tinted, 'tintMode'>): boolean {
  return image.tintMode === FILL;
}
