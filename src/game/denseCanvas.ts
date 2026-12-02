import type Phaser from 'phaser';

/** Generated artwork uses two physical texels per game unit while retaining its original frame size. */
export const GENERATED_DENSITY = 2;

function install(
  scene: Phaser.Scene,
  key: string,
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
): Phaser.Textures.Texture {
  const texture = scene.textures.create(key, canvas, w, h);
  if (!texture) throw new Error(`Cannot create generated texture ${key}`);
  texture.add('__BASE', 0, 0, 0, w, h);
  return texture;
}

/** Draw graphics at native density, with the same logical frame and UV extent as the original drawing. */
export function generatedGraphics(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (g: Phaser.GameObjects.Graphics) => void,
  density = GENERATED_DENSITY,
): void {
  if (scene.textures.exists(key)) return;
  const graphics = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(graphics);
  // Small headless logic tests supply no browser canvas or texture manager.
  if (typeof document === 'undefined' || !scene.textures.create || !graphics.setScale) {
    graphics.generateTexture(key, w, h);
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = w * density;
    canvas.height = h * density;
    graphics.setScale(density);
    graphics.generateTexture(canvas, canvas.width, canvas.height);
    install(scene, key, canvas, w, h);
  }
  graphics.destroy();
}

/** Draw a canvas at native density, keeping callers' coordinates in game units. */
export function generatedCanvas(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
): Phaser.Textures.Texture {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * GENERATED_DENSITY);
  canvas.height = Math.ceil(h * GENERATED_DENSITY);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`Cannot draw generated texture ${key}`);
  context.scale(GENERATED_DENSITY, GENERATED_DENSITY);
  draw(context);
  return install(scene, key, canvas, w, h);
}
