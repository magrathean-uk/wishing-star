import * as T from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { Keepsakes, Portraits } from '../src/game/three/portraits.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';

/** Keeps the pixels that were put on it, so a taken picture can be told from an empty one. */
class Canvas {
  width = 0;
  height = 0;
  pixels?: Uint8ClampedArray;
  getContext() {
    return {
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (picture: { data: Uint8ClampedArray }) => {
        this.pixels = picture.data;
      },
    };
  }
}

function studio() {
  const gl = { lost: false, reading: () => {} };
  const domElement = new EventTarget();
  const renderer = {
    domElement,
    capabilities: { maxSamples: 4 },
    getContext: () => ({ isContextLost: () => gl.lost }),
    getRenderTarget: () => null,
    setRenderTarget: () => undefined,
    render: () => undefined,
    readRenderTargetPixels: (...args: unknown[]) => {
      (args[5] as Uint8Array).fill(200);
      gl.reading();
    },
  };
  const texture = new T.Texture();
  const paint = new ScenicPaint(texture, texture, texture);
  return { gl, domElement, photos: new Portraits(renderer as unknown as T.WebGLRenderer, paint) };
}
const pixels = (canvas: unknown) => (canvas as Canvas | undefined)?.pixels?.[0];
const game = () => newGame(content, { seed: 5, hero: 'ellie', xmas: false });

beforeEach(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
afterEach(() => vi.unstubAllGlobals());

it('hangs no blank picture while the graphics context is lost, and takes it once the context is back', () => {
  const g = game();
  const { gl, photos } = studio();
  const wall = new Keepsakes(new T.MeshStandardMaterial());
  const print = () => ((wall.root.children[0] as T.Mesh).material as T.MeshBasicMaterial).map?.image as unknown;

  gl.lost = true;
  wall.update(g, photos);
  expect(print()).toBeUndefined();
  // the album still gets something to draw
  const blank = photos.capture(g, 'cottage', ['ellie', 'mum']);
  expect([blank.width, blank.height, pixels(blank)]).toEqual([1080, 540, undefined]);

  gl.lost = false;
  wall.update(g, photos);
  expect(pixels(print())).toBe(200);
  expect(photos.capture(g, 'cottage', ['ellie', 'mum'])).toBe(print());
  wall.dispose();
});

it('drops a picture when the context went and came back while it was being read', () => {
  const g = game();
  const { gl, domElement, photos } = studio();
  gl.reading = () => domElement.dispatchEvent(new Event('webglcontextlost'));
  expect(photos.picture(g, 'cottage', ['ellie', 'mum'])).toBeUndefined();

  gl.reading = () => {};
  expect(pixels(photos.picture(g, 'cottage', ['ellie', 'mum']))).toBe(200);
});
