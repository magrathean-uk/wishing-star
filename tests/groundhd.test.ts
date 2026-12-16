import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import type { AreaDef } from '../src/core/types.ts';

// The dense ground set (2 texels per world px) is drawn only on the 1440 and 2160 drawing buffers; the 720 and 1080
// buffers keep the 1:1 chunks with the same requests, textures and memory.
vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/game/world/waterSurface.ts', () => ({
  WaterSurface: class {
    setArea() {}
    setVisible() {}
    update() {}
    snapshot() {
      return {};
    }
    destroy() {}
  },
}));

const { art, pumpUploads, uploadsWaiting } = await import('../src/game/assets.ts');
const { Ground, HD_RETRY_WAITS } = await import('../src/game/world/ground.ts');

const requested: string[] = [];
let missing = new Set<string>();

function fakeScene(canvas: { height: number }) {
  const tex = new Map<string, { width: number; height: number }>();
  const images: { texture: { key: string }; dw: number; destroyed: boolean }[] = [];
  const scene = {
    sys: { game: { canvas }, renderer: null },
    events: { once() {} },
    textures: {
      exists: (k: string) => tex.has(k),
      addImage: (k: string, bmp: { width: number; height: number }) => tex.set(k, bmp),
      get: (k: string) => ({ getSourceImage: () => tex.get(k), source: [] }),
      remove: (k: string) => tex.delete(k),
    },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const img = {
          texture: { key },
          dw: 0,
          destroyed: false,
          setOrigin: () => img,
          setDepth: () => img,
          setDisplaySize: (w: number) => {
            img.dw = w;
            return img;
          },
          setTexture: (k: string) => {
            img.texture = { key: k };
            return img;
          },
          destroy: () => {
            img.destroyed = true;
          },
        };
        images.push(img);
        return img;
      },
      rectangle: () => ({ setOrigin: () => ({ setDepth: () => ({}) }) }),
    },
  };
  return { scene: scene as unknown as Phaser.Scene, tex, images };
}

const area = { id: 'island', w: 40, h: 40, indoor: false, terrain: [] } as unknown as AreaDef;
const view = { x: 0, y: 0, right: 900, bottom: 600 };
const cam = { worldView: view } as unknown as Phaser.Cameras.Scene2D.Camera;

async function settle(g: InstanceType<typeof Ground>): Promise<void> {
  for (let i = 0; i < 40; i++) {
    g.update(cam, 0.016);
    await new Promise((r) => setTimeout(r, 0));
    while (uploadsWaiting()) pumpUploads();
  }
}

beforeEach(() => {
  Object.assign(view, { x: 0, y: 0, right: 900, bottom: 600 });
  requested.length = 0;
  missing = new Set();
  art.bytes.ground = 0;
  art.ground = {
    chunk: 512,
    hdChunk: 1024,
    areas: { island: { cw: 5, ch: 5, sets: ['n', 's'], hd: { n: 'island/n@2', s: 'island/s@2' } } },
  };
  vi.stubGlobal('fetch', async (url: string) => {
    requested.push(url);
    // A missing file waits for the HD retry timer. Server errors get an immediate retry.
    const ok = !missing.has(url);
    return { ok, status: ok ? 200 : 404, blob: async () => url };
  });
  vi.stubGlobal('createImageBitmap', async (url: string) =>
    url.includes('@2/') ? { width: 1024, height: 1024 } : { width: 512, height: 512 },
  );
});

describe('dense ground set', () => {
  it('the 1080 buffer asks for and holds only 1:1 chunks', async () => {
    const { scene, tex } = fakeScene({ height: 1080 });
    const g = new Ground(scene);
    g.setArea(area, false);
    await settle(g);
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.some((u) => u.includes('@2'))).toBe(false);
    expect([...tex.keys()].every((k) => !k.includes('@hd'))).toBe(true);
    expect(art.bytes.ground).toBe(tex.size * 512 * 512 * 4);
    g.destroy();
    expect(art.bytes.ground).toBe(0);
  });

  it('2160 draws dense chunks over the same world size, and a buffer change swaps the set with no leak', async () => {
    const canvas = { height: 2160 };
    const { scene, tex, images } = fakeScene(canvas);
    const g = new Ground(scene);
    g.setArea(area, false);
    await settle(g);
    const n = tex.size;
    expect([...tex.keys()].every((k) => k.includes('@hd'))).toBe(true);
    expect(images.filter((i) => !i.destroyed).every((i) => i.dw === 512)).toBe(true);
    expect(art.bytes.ground).toBe(n * 1024 * 1024 * 4);
    for (let trip = 0; trip < 2; trip++) {
      canvas.height = 1080;
      await settle(g);
      expect(tex.size).toBe(n);
      expect(art.bytes.ground).toBe(n * 512 * 512 * 4);
      canvas.height = 1440;
      await settle(g);
      expect(tex.size).toBe(n);
      expect(art.bytes.ground).toBe(n * 1024 * 1024 * 4);
    }
    // swaps reuse the ring's images: no new image per swap
    expect(images.filter((i) => !i.destroyed).length).toBe(n);
    g.destroy();
    expect(art.bytes.ground).toBe(0);
  });

  it('chunks kept just outside the ring let go of the set the buffer no longer wants', async () => {
    const canvas = { height: 2160 };
    const { scene, tex } = fakeScene(canvas);
    const g = new Ground(scene);
    g.setArea(area, false);
    await settle(g);
    // step a chunk right: column 0 is kept just outside the ring
    Object.assign(view, { x: 1024, right: 1924 });
    await settle(g);
    expect(tex.has('gr_island_n@hd_0_0')).toBe(true);
    canvas.height = 1080;
    await settle(g);
    expect([...tex.keys()].filter((k) => k.includes('@hd'))).toEqual([]);
    expect(art.bytes.ground).toBe(tex.size * 512 * 512 * 4);
    g.destroy();
    expect(art.bytes.ground).toBe(0);
  });

  it('a chunk that lands after the buffer changed tier is let go, and the set now wanted is loaded', async () => {
    const canvas = { height: 2160 };
    const { scene, tex } = fakeScene(canvas);
    const g = new Ground(scene);
    g.setArea(area, false);
    // the ring asks for dense chunks, then the buffer drops to 1080 while they are on their way
    g.update(cam, 0.016);
    expect(requested.some((u) => u.includes('@2/'))).toBe(true);
    canvas.height = 1080;
    await new Promise((r) => setTimeout(r, 0));
    while (uploadsWaiting()) pumpUploads();
    expect([...tex.keys()].filter((k) => k.includes('@hd'))).toEqual([]);
    expect(art.bytes.ground).toBe(0);
    await settle(g);
    expect(tex.size).toBeGreaterThan(0);
    expect([...tex.keys()].every((k) => !k.includes('@hd'))).toBe(true);
    expect(art.bytes.ground).toBe(tex.size * 512 * 512 * 4);
    g.destroy();
    expect(art.bytes.ground).toBe(0);
  });

  it('chunks still on their way when the ground is destroyed land on nothing', async () => {
    const { scene, tex, images } = fakeScene({ height: 2160 });
    const g = new Ground(scene);
    g.setArea(area, false);
    g.update(cam, 0.016);
    expect(requested.length).toBeGreaterThan(0);
    g.destroy();
    await new Promise((r) => setTimeout(r, 0));
    while (uploadsWaiting()) pumpUploads();
    expect(tex.size).toBe(0);
    expect(images.length).toBe(0);
    expect(art.bytes.ground).toBe(0);
  });

  it('a dense chunk that fails to load falls back to its 1:1 chunk', async () => {
    missing.add('/assets/ground/island/n@2/0_0.webp');
    const { scene, tex } = fakeScene({ height: 2160 });
    const g = new Ground(scene);
    g.setArea(area, false);
    await settle(g);
    expect(tex.has('gr_island_n_0_0')).toBe(true);
    expect(tex.has('gr_island_n@hd_0_0')).toBe(false);
    expect(tex.has('gr_island_n@hd_1_0')).toBe(true);
    g.destroy();
  });

  const DENSE_00 = '/assets/ground/island/n@2/0_0.webp';
  const asks = () => requested.filter((u) => u === DENSE_00).length;
  /** Let this many seconds of scene time pass in one tick, then let the ring settle. */
  async function wait(g: InstanceType<typeof Ground>, s: number): Promise<void> {
    g.update(cam, s);
    await settle(g);
  }

  it('a dense chunk that failed once loads on the retry: dense, bytes right, no texture left over', async () => {
    missing.add(DENSE_00);
    const { scene, tex, images } = fakeScene({ height: 2160 });
    const g = new Ground(scene);
    g.setArea(area, false);
    await settle(g);
    expect(tex.has('gr_island_n_0_0')).toBe(true);
    missing.clear();
    await wait(g, HD_RETRY_WAITS[0]);
    expect(asks()).toBe(2);
    expect(tex.has('gr_island_n@hd_0_0')).toBe(true);
    expect(tex.has('gr_island_n_0_0')).toBe(false);
    expect([...tex.keys()].every((k) => k.includes('@hd'))).toBe(true);
    expect(art.bytes.ground).toBe(tex.size * 1024 * 1024 * 4);
    expect(images.filter((i) => !i.destroyed).length).toBe(tex.size);
    g.destroy();
    expect(art.bytes.ground).toBe(0);
  });

  it('a dense chunk that always fails stops after the last retry and stays 1:1', async () => {
    missing.add(DENSE_00);
    const { scene, tex } = fakeScene({ height: 2160 });
    const g = new Ground(scene);
    g.setArea(area, false);
    await settle(g);
    for (const s of HD_RETRY_WAITS) await wait(g, s);
    expect(asks()).toBe(1 + HD_RETRY_WAITS.length);
    await wait(g, 3600);
    await wait(g, 3600);
    expect(asks()).toBe(1 + HD_RETRY_WAITS.length);
    expect(tex.has('gr_island_n_0_0')).toBe(true);
    expect(tex.has('gr_island_n@hd_0_0')).toBe(false);
    expect(art.bytes.ground).toBe((tex.size - 1) * 1024 * 1024 * 4 + 512 * 512 * 4);
    g.destroy();
    expect(art.bytes.ground).toBe(0);
  });

  it('a failed dense chunk is not asked for again before its wait is over', async () => {
    missing.add(DENSE_00);
    const { scene, tex } = fakeScene({ height: 2160 });
    const g = new Ground(scene);
    g.setArea(area, false);
    await settle(g);
    expect(asks()).toBe(1);
    await wait(g, HD_RETRY_WAITS[0] - 2);
    expect(asks()).toBe(1);
    expect(tex.has('gr_island_n_0_0')).toBe(true);
    await wait(g, 2);
    expect(asks()).toBe(2);
    // the second wait is longer than the first
    await wait(g, HD_RETRY_WAITS[1] - 2);
    expect(asks()).toBe(2);
    await wait(g, 2);
    expect(asks()).toBe(3);
    g.destroy();
  });
});
