import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getBitmap: vi.fn(), queueUpload: vi.fn(), bytes: { hd: 0 } }));
vi.mock('../src/game/assets.ts', () => ({
  art: { bytes: mocks.bytes },
  BASE: '/assets/',
  frameFor: (_scene: unknown, name: string) => ({ key: 'ui-0', frame: name }),
  getBitmap: mocks.getBitmap,
  queueUpload: mocks.queueUpload,
}));

import { installAssetTier } from '../src/game/assetTier.ts';
import { HdBackdrop } from '../src/game/hdBackdrop.ts';

function setup() {
  const game = { events: { once: vi.fn() } };
  const tier = installAssetTier(game as never);
  const pages = new Map<string, unknown>();
  const textures = {
    exists: (key: string) => pages.has(key),
    addImage: (key: string, image: unknown) => pages.set(key, image),
    remove: (key: string) => pages.delete(key),
  };
  function owner(key: string) {
    const scene = { sys: { game, settings: { key } }, textures };
    const image = {
      texture: { key: 'ui-0' },
      frame: { name: 'bd_title' },
      setTexture(texture: string, frame?: string) {
        this.texture.key = texture;
        this.frame.name = frame ?? '__BASE';
        return this;
      },
      setDisplaySize: vi.fn().mockReturnThis(),
    };
    return { image, view: new HdBackdrop(scene as never, image as never) };
  }
  return { owner, pages, tier };
}

async function settle() {
  await Promise.resolve();
  while (mocks.queueUpload.mock.calls.length) mocks.queueUpload.mock.calls.shift()![0]();
}

function promote(tier: ReturnType<typeof installAssetTier>) {
  tier.applied(3840, 2160);
  tier.advance(150);
  tier.advance(150);
}

beforeEach(() => {
  mocks.getBitmap.mockReset();
  mocks.queueUpload.mockReset();
  mocks.bytes.hd = 0;
});

describe('title backdrop handoff', () => {
  it('shares one resident picture across a title and hero-select scene change', async () => {
    const bitmap = { width: 3840, height: 2160, close: vi.fn() };
    mocks.getBitmap.mockResolvedValue(bitmap);
    const { owner, pages, tier } = setup();
    promote(tier);
    const title = owner('Title');
    title.view.show('bd_title', 1920, 1080);
    await settle();
    const key = title.image.texture.key;
    title.view.destroy();
    // Phaser starts the next scene synchronously while it drains the stop/start queue.
    const select = owner('HeroSelect');
    select.view.show('bd_title', 1920, 1080);
    await Promise.resolve();
    expect(select.image.texture.key).toBe(key);
    expect(mocks.getBitmap).toHaveBeenCalledTimes(1);
    expect(pages.size).toBe(1);
    expect(mocks.bytes.hd).toBe(3840 * 2160 * 4);
    select.view.destroy();
    await Promise.resolve();
    expect(pages.size).toBe(0);
    expect(mocks.bytes.hd).toBe(0);
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('shares a pending decode through the same transition and retires unused work', async () => {
    let finish!: (value: unknown) => void;
    mocks.getBitmap.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { owner, pages, tier } = setup();
    promote(tier);
    const title = owner('Title');
    title.view.show('bd_title', 1920, 1080);
    title.view.destroy();
    const select = owner('HeroSelect');
    select.view.show('bd_title', 1920, 1080);
    const bitmap = { width: 3840, height: 2160, close: vi.fn() };
    finish(bitmap);
    await settle();
    expect(select.image.texture.key).toContain('hd_backdrop_');
    expect(mocks.getBitmap).toHaveBeenCalledTimes(1);
    select.view.destroy();
    await Promise.resolve();
    expect(pages.size).toBe(0);
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('never requests the dense image below the applied tier and rejects a stale decode', async () => {
    let finish!: (value: unknown) => void;
    mocks.getBitmap.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { owner, pages, tier } = setup();
    const title = owner('Title');
    tier.applied(2560, 1440);
    tier.advance(150);
    tier.advance(150);
    title.view.show('bd_title', 1920, 1080);
    expect(mocks.getBitmap).not.toHaveBeenCalled();
    promote(tier);
    title.view.show('bd_title', 1920, 1080);
    tier.invalidate();
    const bitmap = { width: 3840, height: 2160, close: vi.fn() };
    finish(bitmap);
    await settle();
    expect(bitmap.close).toHaveBeenCalledOnce();
    expect(mocks.queueUpload).not.toHaveBeenCalled();
    expect(pages.size).toBe(0);
    title.view.destroy();
  });

  it('drops an unclaimed title image after the transition to the world', async () => {
    const bitmap = { width: 3840, height: 2160, close: vi.fn() };
    mocks.getBitmap.mockResolvedValue(bitmap);
    const { owner, pages, tier } = setup();
    promote(tier);
    const title = owner('Title');
    title.view.show('bd_title', 1920, 1080);
    await settle();
    title.view.destroy();
    await Promise.resolve();
    expect(pages.size).toBe(0);
    expect(bitmap.close).toHaveBeenCalledOnce();
  });
});
