import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getBitmap: vi.fn(), queueUpload: vi.fn(), bytes: { hd: 0 } }));
vi.mock('../src/game/assets.ts', () => ({
  art: { bytes: mocks.bytes },
  BASE: '/assets/',
  frameFor: (_scene: unknown, name: string) => ({ key: 'ui-0', frame: name }),
  getBitmap: mocks.getBitmap,
  queueUpload: mocks.queueUpload,
}));

import { HdBackdrop } from '../src/game/hdBackdrop.ts';
import { installAssetTier } from '../src/game/assetTier.ts';

function setup(height = 2160) {
  const textures = new Map<string, unknown>();
  const scene = {
    sys: { game: { canvas: { height } } },
    textures: {
      exists: (key: string) => textures.has(key),
      addImage: (key: string, bitmap: unknown) => textures.set(key, bitmap),
      remove: (key: string) => textures.delete(key),
    },
  };
  const image = {
    texture: { key: 'ui-0' },
    frame: { name: 'bd_title' },
    setTexture(key: string, frame?: string) {
      this.texture.key = key;
      this.frame.name = frame ?? '__BASE';
      return this;
    },
    setDisplaySize: vi.fn().mockReturnThis(),
  };
  const game = scene.sys.game as typeof scene.sys.game & { events: { once: () => void } };
  game.events = { once: () => undefined };
  const tier = installAssetTier(game as never);
  tier.applied(3840, height);
  if (height >= 1800) {
    tier.advance(150);
    tier.advance(150);
  }
  return { scene, image, textures, tier, backdrop: new HdBackdrop(scene as never, image as never) };
}

async function settle() {
  await Promise.resolve();
  while (mocks.queueUpload.mock.calls.length) mocks.queueUpload.mock.calls.shift()![0]();
}

beforeEach(() => {
  mocks.getBitmap.mockReset();
  mocks.queueUpload.mockReset();
  mocks.bytes.hd = 0;
});

describe('high-density backdrops', () => {
  it('leaves the ordinary atlas alone on a smaller display', async () => {
    const { backdrop, image } = setup(1080);
    backdrop.show('bd_title', 1920, 1080);
    await settle();
    expect(mocks.getBitmap).not.toHaveBeenCalled();
    expect(image.texture.key).toBe('ui-0');
  });

  it('loads once on 4K and drops its texture when the scene closes or size falls', async () => {
    const bitmap = { width: 3840, height: 2160, close: vi.fn() };
    mocks.getBitmap.mockResolvedValue(bitmap);
    const { backdrop, image, scene, textures, tier } = setup();
    backdrop.show('bd_title', 1920, 1080);
    expect(image.texture.key).toBe('ui-0');
    await settle();
    expect(image.texture.key).toContain('hd_backdrop_');
    expect(mocks.bytes.hd).toBe(3840 * 2160 * 4);
    backdrop.show('bd_title', 1920, 1080);
    expect(mocks.getBitmap).toHaveBeenCalledTimes(1);
    scene.sys.game.canvas.height = 1080;
    tier.applied(1920, 1080);
    backdrop.show('bd_title', 1920, 1080);
    expect(image.texture.key).toBe('ui-0');
    expect(textures.size).toBe(0);
    expect(mocks.bytes.hd).toBe(0);
    expect(bitmap.close).toHaveBeenCalledOnce();
    backdrop.destroy();
  });

  it('unloads a previous scene before showing another and closes queued images after shutdown', async () => {
    const first = { width: 3840, height: 2160, close: vi.fn() };
    const second = { width: 3840, height: 2160, close: vi.fn() };
    mocks.getBitmap.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const { backdrop, image, textures } = setup();
    backdrop.show('bd_party', 1280, 720);
    await settle();
    backdrop.show('bd_boom', 1280, 720);
    expect(first.close).toHaveBeenCalledOnce();
    expect(textures.size).toBe(0);
    expect(image.frame.name).toBe('bd_boom');
    await Promise.resolve();
    backdrop.destroy();
    await settle();
    expect(second.close).toHaveBeenCalledOnce();
    expect(textures.size).toBe(0);
    expect(mocks.bytes.hd).toBe(0);
  });

  it('closes stale and incorrectly sized images and keeps the current atlas frame', async () => {
    let finish!: (bitmap: unknown) => void;
    mocks.getBitmap.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    mocks.getBitmap.mockResolvedValueOnce({ width: 1, height: 1, close: vi.fn() });
    const { backdrop, image, textures } = setup();
    backdrop.show('bd_party', 1280, 720);
    backdrop.show('bd_boom', 1280, 720);
    const stale = { width: 3840, height: 2160, close: vi.fn() };
    finish(stale);
    await settle();
    expect(stale.close).toHaveBeenCalledOnce();
    expect(image.frame.name).toBe('bd_boom');
    expect(textures.size).toBe(0);
    expect(mocks.bytes.hd).toBe(0);
    backdrop.destroy();
  });

  it('keeps the original picture if the renderer cannot allocate the larger texture', async () => {
    const bitmap = { width: 3840, height: 2160, close: vi.fn() };
    mocks.getBitmap.mockResolvedValue(bitmap);
    const { backdrop, image, scene } = setup();
    scene.textures.addImage = () => {
      throw new Error('texture allocation failed');
    };
    backdrop.show('bd_title', 1920, 1080);
    await settle();
    expect(image.texture.key).toBe('ui-0');
    expect(bitmap.close).toHaveBeenCalledOnce();
    expect(mocks.bytes.hd).toBe(0);
    backdrop.destroy();
  });
});
