import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import type { AreaDef } from '../src/core/types.ts';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/game/world/waterSurface.ts', () => ({
  WaterSurface: class {
    setArea() {}
    setVisible() {}
    update() {}
    destroy() {}
  },
}));

const { art, pumpUploads, uploadsWaiting } = await import('../src/game/assets.ts');
const { Ground, groundBounds } = await import('../src/game/world/ground.ts');
const { installAssetTier } = await import('../src/game/assetTier.ts');

function sceneFixture() {
  const textures = new Map<string, { width: number; height: number; close: () => void }>();
  const game = { canvas: { height: 1080 }, events: { once() {} } };
  const scene = {
    sys: { game, renderer: null },
    events: { once() {} },
    textures: {
      exists: (key: string) => textures.has(key),
      addImage: (key: string, bitmap: { width: number; height: number; close: () => void }) =>
        textures.set(key, bitmap),
      get: (key: string) => ({ getSourceImage: () => textures.get(key), source: [] }),
      remove: (key: string) => textures.delete(key),
    },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const image = {
          texture: { key },
          setOrigin: () => image,
          setDepth: () => image,
          setDisplaySize: () => image,
          setTexture: (next: string) => {
            image.texture.key = next;
            return image;
          },
          destroy() {},
        };
        return image;
      },
      rectangle: () => ({ setOrigin: () => ({ setDepth: () => ({ destroy() {} }) }) }),
    },
  };
  return { scene: scene as unknown as Phaser.Scene, game, textures };
}

const source = { id: 'island', w: 32, h: 32, indoor: false } as AreaDef;
const destination = { id: 'room', w: 8, h: 8, indoor: true } as AreaDef;
const camera = { worldView: { x: 0, y: 0, right: 512, bottom: 512 } } as Phaser.Cameras.Scene2D.Camera;

async function tick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  art.bytes.ground = 0;
  art.ground = {
    chunk: 512,
    hdChunk: 1024,
    areas: {
      island: { cw: 4, ch: 4, sets: ['n', 's'] },
      room: { cw: 1, ch: 1, sets: ['n', 's'] },
    },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({ ok: true, blob: async () => url })),
  );
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 512, height: 512, close: vi.fn() })),
  );
});

describe('ground streaming', () => {
  it('holds decoded speculative ground until an explicitly budgeted pump', async () => {
    const { scene, textures } = sceneFixture();
    const ground = new Ground(scene);
    const load = ground.preloadDestination({
      area: destination,
      x: 3,
      y: 3,
      snow: false,
      viewWidth: 400,
      viewHeight: 400,
    });
    await tick();
    pumpUploads();
    expect(textures.size).toBe(0);
    pumpUploads({ allowPrefetch: true, maxBytes: 1 });
    expect(textures.size).toBe(0);
    pumpUploads({ allowPrefetch: true, maxBytes: 1024 * 1024 });
    expect(await load.ready).toBe(true);
    expect(textures.has('gr_room_n_0_0')).toBe(true);
    load.release();
    expect(textures.size).toBe(0);
    ground.destroy();
  });

  it('retries a lost first request for a committed destination before showing its ground', async () => {
    const { scene, textures } = sceneFixture();
    const ground = new Ground(scene);
    vi.mocked(fetch).mockRejectedValueOnce(new Error('connection interrupted'));
    const load = ground.preloadDestination({
      area: destination,
      x: 3,
      y: 3,
      snow: false,
      viewWidth: 400,
      viewHeight: 400,
      demand: true,
    });
    await tick();
    pumpUploads();
    expect(await load.ready).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(textures.has('gr_room_n_0_0')).toBe(true);
    load.release();
    ground.destroy();
    expect(textures.size).toBe(0);
  });

  it('bounds the retry to one extra attempt and leaves speculative warming alone', async () => {
    const { scene } = sceneFixture();
    const ground = new Ground(scene);
    vi.mocked(fetch).mockRejectedValue(new Error('still offline'));
    const input = { area: destination, x: 3, y: 3, snow: false, viewWidth: 400, viewHeight: 400 };
    expect(await ground.preloadDestination(input).ready).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await ground.preloadDestination({ ...input, demand: true }).ready).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(3);
    ground.destroy();
  });

  it('promotes only a committed destination to bounded demand loading', async () => {
    const { scene } = sceneFixture();
    const replies: ((value: { ok: boolean }) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((resolve) => {
            replies.push(resolve);
          }),
      ),
    );
    const ground = new Ground(scene);
    const input = { area: source, x: 16, y: 16, snow: false, viewWidth: 1000, viewHeight: 1000 };
    const speculative = ground.preloadDestination(input);
    expect(replies.length).toBe(3);
    speculative.release();
    for (const resolve of replies.splice(0)) resolve({ ok: false });
    await tick();
    const demand = ground.preloadDestination({ ...input, demand: true });
    expect(replies.length).toBeGreaterThan(3);
    expect(replies.length).toBeLessThanOrEqual(16);
    demand.release();
    for (const resolve of replies.splice(0)) resolve({ ok: false });
    await tick();
    ground.destroy();
  });

  it('covers the 5 by 4 ring at the square without relaxing speculative or oversized requests', async () => {
    const { scene, textures } = sceneFixture();
    art.ground.areas.island = { cw: 20, ch: 15, sets: ['n', 's'] };
    const ground = new Ground(scene);
    const view = {
      area: { ...source, w: 160, h: 120 },
      x: 83.67,
      y: 64.06,
      snow: true,
      viewWidth: 1536,
      viewHeight: 864,
    };
    expect(await ground.preloadDestination(view).ready).toBe(false);
    expect(await ground.preloadDestination({ ...view, demand: true, viewWidth: 4096 }).ready).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    const committed = ground.preloadDestination({ ...view, demand: true });
    await tick();
    while (uploadsWaiting()) pumpUploads();
    expect(await committed.ready).toBe(true);
    expect(textures.size).toBe(20);
    expect(textures.has('gr_island_s_8_6')).toBe(true);
    expect(textures.has('gr_island_s_12_9')).toBe(true);
    committed.release();
    expect(textures.size).toBe(0);
    ground.destroy();
  });

  it('joins a demand to prefetch and keeps the adopted texture until its visible owner leaves', async () => {
    const { scene, textures } = sceneFixture();
    const ground = new Ground(scene);
    const load = ground.preloadDestination({ area: source, x: 3, y: 3, snow: false, viewWidth: 300, viewHeight: 300 });
    ground.setArea(source, false);
    ground.update(camera, 0.016);
    await tick();
    while (uploadsWaiting()) pumpUploads();
    expect(await load.ready).toBe(true);
    expect(
      (fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url]) => String(url).endsWith('/0_0.webp')),
    ).toHaveLength(1);
    load.release();
    expect(textures.has('gr_island_n_0_0')).toBe(true);
    ground.destroy();
    expect(textures.size).toBe(0);
  });

  it('closes late bitmap completions after cancellation', async () => {
    const { scene, textures } = sceneFixture();
    let finish!: (bitmap: { width: number; height: number; close: () => void }) => void;
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      ),
    );
    const ground = new Ground(scene);
    const load = ground.preloadDestination({
      area: destination,
      x: 3,
      y: 3,
      snow: true,
      viewWidth: 400,
      viewHeight: 400,
    });
    await tick();
    load.release();
    expect(await load.ready).toBe(false);
    const close = vi.fn();
    finish({ width: 512, height: 512, close });
    await tick();
    pumpUploads({ allowPrefetch: true });
    expect(close).toHaveBeenCalledOnce();
    expect(textures.size).toBe(0);
    ground.destroy();
  });

  it('cancels a pending preload when the applied tier changes', async () => {
    const { scene, game } = sceneFixture();
    const tier = installAssetTier(game as unknown as Phaser.Game);
    tier.applied(1920, 1080);
    const ground = new Ground(scene);
    const load = ground.preloadDestination({
      area: destination,
      x: 3,
      y: 3,
      snow: false,
      viewWidth: 400,
      viewHeight: 400,
    });
    tier.invalidate();
    ground.update(camera, 0.016);
    expect(await load.ready).toBe(false);
    ground.destroy();
  });

  it('keeps the outgoing area while warming and retires it after the new area takes ownership', async () => {
    const { scene, textures } = sceneFixture();
    const ground = new Ground(scene);
    ground.setArea(source, false);
    ground.update(camera, 0.016);
    await tick();
    while (uploadsWaiting()) pumpUploads();
    expect(textures.has('gr_island_n_0_0')).toBe(true);
    const load = ground.preloadDestination({
      area: destination,
      x: 3,
      y: 3,
      snow: false,
      viewWidth: 400,
      viewHeight: 400,
    });
    await tick();
    pumpUploads({ allowPrefetch: true, maxBytes: 1024 * 1024 });
    expect(await load.ready).toBe(true);
    expect(textures.has('gr_island_n_0_0')).toBe(true);
    ground.setArea(destination, false);
    ground.update(camera, 0.016);
    load.release();
    expect(textures.has('gr_room_n_0_0')).toBe(true);
    expect(textures.has('gr_island_n_0_0')).toBe(false);
    ground.destroy();
    expect(textures.size).toBe(0);
  });

  it('keeps up with a moving camera when the first visible ground request is interrupted', async () => {
    const { scene, textures } = sceneFixture();
    const ground = new Ground(scene);
    ground.setArea(destination, false);
    vi.mocked(fetch).mockRejectedValueOnce(new Error('connection interrupted'));
    ground.update(camera, 0.016);
    await tick();
    pumpUploads();
    expect(textures.has('gr_room_n_0_0')).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    ground.destroy();
  });

  it('backs off failed visible ground chunks and retries after recovery', async () => {
    const { scene, textures } = sceneFixture();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false })),
    );
    const ground = new Ground(scene);
    ground.setArea(source, false);
    ground.update(camera, 0.016);
    await tick();
    const first = (fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(first).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) ground.update(camera, 0.016);
    await tick();
    expect(fetch).toHaveBeenCalledTimes(first);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({ ok: true, blob: async () => url })),
    );
    ground.update(camera, 5);
    await tick();
    while (uploadsWaiting()) pumpUploads();
    expect(fetch).toHaveBeenCalled();
    expect(textures.has('gr_island_n_0_0')).toBe(true);
    ground.destroy();
  });

  it('uses an independently recovered preloaded chunk during the retry wait', async () => {
    const { scene, textures } = sceneFixture();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false })),
    );
    const ground = new Ground(scene);
    ground.setArea(source, false);
    ground.update(camera, 0.016);
    await tick();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({ ok: true, blob: async () => url })),
    );
    const load = ground.preloadDestination({ area: source, x: 3, y: 3, snow: false, viewWidth: 300, viewHeight: 300 });
    await tick();
    for (let i = 0; i < 16; i++) {
      pumpUploads({ allowPrefetch: true });
      await tick();
    }
    expect(await load.ready).toBe(true);
    ground.update(camera, 0.016);
    load.release();
    expect(textures.has('gr_island_n_0_0')).toBe(true);
    ground.destroy();
  });

  it('keeps the visible rectangle while extending in the direction of travel', () => {
    const view = { x: 310, y: 310, right: 810, bottom: 810 };
    const still = groundBounds(source, 512, view, 0, 0);
    const forward = groundBounds(source, 512, view, 40, 40);
    expect(forward.x0).toBe(still.x0);
    expect(forward.y0).toBe(still.y0);
    expect(forward.x1).toBeGreaterThan(still.x1);
    expect(forward.y1).toBeGreaterThan(still.y1);
    const back = groundBounds(source, 512, view, -40, -40);
    expect(back.x1).toBe(still.x1);
    expect(back.y1).toBe(still.y1);
  });
});
