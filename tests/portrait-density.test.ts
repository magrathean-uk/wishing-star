import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';

vi.mock('phaser', () => ({
  default: {
    Textures: {
      TextureSource: class {
        texture: unknown;
        image: unknown;
        width: number;
        height: number;
        constructor(texture: unknown, image: unknown, width: number, height: number) {
          this.texture = texture;
          this.image = image;
          this.width = width;
          this.height = height;
        }
        destroy() {}
      },
    },
  },
}));
vi.mock('../src/game/assetTier.ts', () => ({
  assetTierFor: (game: { canvas: { height: number } }) => ({
    ready: true,
    tier: game.canvas.height >= 1800 ? 'hd' : 'base',
  }),
}));
const { art, loadAtlas, pinPortrait, unpinPortrait, syncPortraitDensity, pumpUploads, uploadsWaiting } = await import(
  '../src/game/assets.ts'
);

const PAGE = 'portrait-test';
let width = 400;
const held = new Map<string, () => void>();
let hold = false;
let closed = 0;
const requested: string[] = [];
vi.stubGlobal('fetch', async (url: string) => {
  requested.push(url);
  if (hold && url.includes('/dense/'))
    await new Promise<void>((resolve) => {
      held.set(url, resolve);
    });
  return { ok: true, json: async () => ({ meta: { size: { w: 200, h: 100 } }, frames: {} }), blob: async () => url };
});
vi.stubGlobal('createImageBitmap', async (url: string) => ({
  width: url.includes('/dense/') ? width : 200,
  height: url.includes('/dense/') ? 200 : 100,
  close: () => {
    closed++;
  },
}));

async function settle() {
  for (let i = 0; i < 4; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    while (uploadsWaiting()) pumpUploads();
  }
}
function makeScene() {
  const textures = new Map<string, any>();
  const canvas = { height: 1080 };
  const scene = {
    sys: { game: { canvas }, renderer: { gl: {} } },
    time: { now: 0 },
    textures: {
      exists: (key: string) => textures.has(key),
      get: (key: string) => textures.get(key),
      addAtlas: (key: string, bitmap: unknown) => {
        const texture: any = { manager: {}, source: [{ width: 200, height: 100, image: bitmap }], frames: {} };
        texture.frames.idle = {
          source: texture.source[0],
          sourceIndex: 0,
          cutX: 2,
          cutY: 3,
          setCutPosition(x: number, y: number) {
            this.cutX = x;
            this.cutY = y;
          },
        };
        texture.getSourceImage = () => bitmap;
        textures.set(key, texture);
      },
    },
  };
  return { scene: scene as unknown as Phaser.Scene, canvas, textures };
}
beforeEach(() => {
  width = 400;
  hold = false;
  held.clear();
  closed = 0;
  requested.length = 0;
});

describe('dense talk atlas', () => {
  it('keeps the atlas geometry, detaches on resize and rejects a late bitmap', async () => {
    const { scene, canvas, textures } = makeScene();
    art.portraitDense[PAGE] = { w: 200, h: 100 };
    loadAtlas(scene, PAGE, 'portraits', 'other');
    await settle();
    const texture = textures.get(PAGE);
    const frame = texture.frames.idle;
    const owner = {};
    pinPortrait(PAGE);
    syncPortraitDensity(scene, PAGE, owner, true);
    expect(requested.some((url) => url.includes('/dense/'))).toBe(false);
    canvas.height = 2160;
    syncPortraitDensity(scene, PAGE, owner, true);
    await settle();
    expect(frame.sourceIndex).toBe(1);
    expect([frame.cutX, frame.cutY]).toEqual([2, 3]);
    expect(frame.source.image.width).toBe(400);
    const secondOwner = {};
    syncPortraitDensity(scene, PAGE, secondOwner, true);
    syncPortraitDensity(scene, PAGE, owner, false);
    expect(frame.sourceIndex).toBe(1);
    syncPortraitDensity(scene, PAGE, owner, true);
    syncPortraitDensity(scene, PAGE, secondOwner, false);
    canvas.height = 1080;
    syncPortraitDensity(scene, PAGE, owner, true);
    expect(frame.sourceIndex).toBe(0);
    expect(texture.source).toHaveLength(1);
    expect(closed).toBe(1);
    canvas.height = 2160;
    hold = true;
    syncPortraitDensity(scene, PAGE, owner, true);
    await settle();
    canvas.height = 1080;
    syncPortraitDensity(scene, PAGE, owner, false);
    held.get(requested.find((url) => url.includes('/dense/'))!)?.();
    await settle();
    expect(frame.sourceIndex).toBe(0);
    expect(closed).toBe(2);
    canvas.height = 2160;
    hold = false;
    width = 399;
    syncPortraitDensity(scene, PAGE, owner, true);
    await settle();
    expect(frame.sourceIndex).toBe(0);
    expect(closed).toBe(3);
    unpinPortrait(PAGE);
  });

  it('retains a cancelled in-flight reservation until it actually settles', async () => {
    const { scene, canvas } = makeScene();
    const pages = ['limit-a', 'limit-b', 'limit-c', 'limit-d'];
    for (const page of pages) {
      art.portraitDense[page] = { w: 200, h: 100 };
      loadAtlas(scene, page, 'portraits', 'other');
    }
    await settle();
    canvas.height = 2160;
    hold = true;
    const owners = pages.map(() => ({}));
    for (const [i, page] of pages.entries()) {
      pinPortrait(page);
      syncPortraitDensity(scene, page, owners[i]!, true);
    }
    await settle();
    expect(held.size).toBe(3);
    syncPortraitDensity(scene, pages[0]!, owners[0]!, false);
    syncPortraitDensity(scene, pages[3]!, owners[3]!, true);
    expect(held.size).toBe(3);
    held.get(requested.find((url) => url.endsWith('/dense/limit-a.webp'))!)?.();
    await settle();
    syncPortraitDensity(scene, pages[3]!, owners[3]!, true);
    await settle();
    expect(requested.some((url) => url.endsWith('/dense/limit-d.webp'))).toBe(true);
    for (const [i, page] of pages.entries()) {
      syncPortraitDensity(scene, page, owners[i]!, false);
      unpinPortrait(page);
    }
    for (const release of held.values()) release();
    await settle();
  });

  it('loads six visible menu portraits and releases each on exit', async () => {
    const { scene, canvas, textures } = makeScene();
    const pages = ['menu-a', 'menu-b', 'menu-c', 'menu-d', 'menu-e', 'menu-f'];
    const owners = pages.map(() => ({}));
    for (const page of pages) {
      art.portraitDense[page] = { w: 200, h: 100 };
      loadAtlas(scene, page, 'portraits', 'other');
      pinPortrait(page);
    }
    await settle();
    canvas.height = 2160;
    for (const [i, page] of pages.entries()) syncPortraitDensity(scene, page, owners[i]!, true);
    await settle();
    for (const [i, page] of pages.entries()) syncPortraitDensity(scene, page, owners[i]!, true);
    await settle();
    for (const page of pages) expect(textures.get(page).frames.idle.sourceIndex).toBe(1);
    for (const [i, page] of pages.entries()) {
      syncPortraitDensity(scene, page, owners[i]!, false);
      expect(textures.get(page).frames.idle.sourceIndex).toBe(0);
      unpinPortrait(page);
    }
  });
});
