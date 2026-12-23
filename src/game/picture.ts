// Phaser 4 keeps the first row of a texture at the bottom and lets WebGL turn each picture over during the upload.
// WebGL ignores that wish for an ImageBitmap, so a bitmap has to be turned over while it is decoded.

let forCanvas = false;
const turned = new WeakSet<object>();

/** The Canvas renderer, used when WebGL is off, draws bitmaps as they are. Call before the first picture is decoded. */
export function picturesForCanvas(on: boolean): void {
  forCanvas = on;
}

/** Decode a picture for a Phaser texture. */
export async function decodePicture(blob: Blob): Promise<ImageBitmap> {
  if (forCanvas) return createImageBitmap(blob);
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
  turned.add(bitmap);
  return bitmap;
}

/** drawImage for the picture behind a texture: a part of it, counted from its top left, the right way up. */
export function drawPicture(
  context: CanvasRenderingContext2D,
  image: CanvasImageSource & { height: number },
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  if (!turned.has(image)) {
    context.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }
  context.save();
  context.translate(0, 2 * dy + dh);
  context.scale(1, -1);
  context.drawImage(image, sx, image.height - sy - sh, sw, sh, dx, dy, dw, dh);
  context.restore();
}
