import type Phaser from 'phaser';

/** Generated artwork uses two physical texels per game unit while retaining its original frame size. */
export const GENERATED_DENSITY = 2;

// WebGL samples the full image through UVs. The Canvas renderer instead
// crops by logical frame coordinates, so a double-size source loses its
// right and bottom halves (visible on hearts, shadows and particles).
function densityFor(scene: Phaser.Scene, requested: number): number {
  const renderer = scene.sys?.renderer;
  return renderer && 'gameContext' in renderer ? 1 : requested;
}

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
    density = densityFor(scene, density);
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
  const density = densityFor(scene, GENERATED_DENSITY);
  canvas.width = Math.ceil(w * density);
  canvas.height = Math.ceil(h * density);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`Cannot draw generated texture ${key}`);
  context.scale(density, density);
  draw(context);
  return install(scene, key, canvas, w, h);
}
