/** Phaser 4 types these points as Vector2, but still reads only x and y. Plain points save a class instance each. */
declare namespace Phaser.GameObjects {
  interface Graphics {
    fillPoints(
      points: readonly { x: number; y: number }[],
      closeShape?: boolean,
      closePath?: boolean,
      endIndex?: number,
    ): this;
    strokePoints(
      points: readonly { x: number; y: number }[],
      closeShape?: boolean,
      closePath?: boolean,
      endIndex?: number,
    ): this;
  }
}
