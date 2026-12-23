import { afterEach, expect, it, vi } from 'vitest';
import { decodePicture, drawPicture, picturesForCanvas } from '../src/game/picture.ts';

afterEach(() => {
  picturesForCanvas(false);
  vi.unstubAllGlobals();
});

function stage() {
  const decode = vi.fn(async (_blob: Blob, _options?: ImageBitmapOptions) => ({ width: 100, height: 200 }));
  vi.stubGlobal('createImageBitmap', decode);
  const calls: [string, ...unknown[]][] = [];
  const context = new Proxy(
    {},
    {
      get:
        (_, name: string) =>
        (...args: unknown[]) =>
          calls.push([name, ...args]),
    },
  );
  return { decode, calls, context: context as CanvasRenderingContext2D };
}

it('decodes pictures bottom row first for WebGL and draws them the right way up on a 2D canvas', async () => {
  const { decode, calls, context } = stage();
  const picture = await decodePicture(new Blob());
  expect(decode.mock.calls[0]![1]).toEqual({ imageOrientation: 'flipY' });
  drawPicture(context, picture, 10, 30, 40, 50, 5, 7, 80, 90);
  expect(calls).toEqual([
    ['save'],
    // The box from 7 to 97 is mirrored onto itself.
    ['translate', 0, 104],
    ['scale', 1, -1],
    // Rows 30 to 80 from the top are rows 120 to 170 of the turned bitmap.
    ['drawImage', picture, 10, 120, 40, 50, 5, 7, 80, 90],
    ['restore'],
  ]);
});

it('leaves pictures as they are for the Canvas renderer, and any picture that was not turned', async () => {
  const { decode, calls, context } = stage();
  picturesForCanvas(true);
  const picture = await decodePicture(new Blob());
  expect(decode.mock.calls[0]![1]).toBeUndefined();
  drawPicture(context, picture, 10, 30, 40, 50, 5, 7, 80, 90);
  expect(calls).toEqual([['drawImage', picture, 10, 30, 40, 50, 5, 7, 80, 90]]);
});
