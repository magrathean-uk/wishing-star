import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { areaPages, readAreaCatalog, readAssetVariants, type AreaCatalog } from '../src/game/assetCatalog.ts';
import { AssetQueue } from '../src/game/assetQueue.ts';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/game/hdAtlas.ts', () => ({ syncHd: () => undefined, hdForget: () => undefined }));

const {
  art,
  frameFor,
  worldFrame,
  setWorldCohort,
  loadAtlas,
  prepareAreaPages,
  pumpUploads,
  unloadAtlas,
  loadAssetVariants,
} = await import('../src/game/assets.ts');

const catalogue: AreaCatalog = {
  version: 1,
  directory: 'atlas/area',
  persistent: { items: ['items-0'], ui: ['ui-0'] },
  opening: ['cottage'],
  dynamicOwner: 'dynamic',
  pages: {
    shared: { owners: ['cottage', 'cafe'], bytes: 100, sha256: 'x' },
  },
  owners: { cottage: ['shared'], cafe: ['shared'] },
  frames: { chair: { page: 'shared', sourcePage: 'objects-0', sourceFrame: 'chair' } },
};

function fixture() {
  const held = new Map<string, { bmp: ImageBitmap }>();
  const textures = {
    exists: (key: string) => held.has(key),
    addAtlas: (key: string, bmp: ImageBitmap) => held.set(key, { bmp }),
    get: (key: string) => ({ getSourceImage: () => held.get(key)!.bmp }),
    remove: (key: string) => held.delete(key),
  };
  let onDestroy: (() => void) | undefined;
  const game = {
    canvas: { height: 1080 },
    loop: { time: 0 },
    textures,
    events: {
      once: (_event: string, fn: () => void) => {
        onDestroy = fn;
      },
    },
  };
  return {
    scene: { sys: { game, renderer: null }, textures } as unknown as Phaser.Scene,
    held,
    destroy: () => onDestroy?.(),
  };
}

async function flush() {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}

describe('atlas service', () => {
  it('draws object-only procedural art from resident cohorts and preserves shared item precedence', () => {
    const { scene, held } = fixture();
    const originalWhere = art.where;
    const originalObjects = art.objWhere;
    const originalAtlas = art.atlas;
    const bitmap = { width: 8, height: 8, close() {} } as unknown as ImageBitmap;
    held.set('shared', { bmp: bitmap });
    held.set('item-page', { bmp: bitmap });
    art.where = { chair: 'objects-0', chest: 'item-page' };
    art.objWhere = { chair: 'objects-0', chest: 'objects-0' };
    art.atlas = {
      ...originalAtlas,
      frames: { ...originalAtlas.frames, items: { chest: [8, 8] }, ui: {} },
    };
    setWorldCohort({
      ...catalogue,
      frames: {
        chair: { page: 'shared', sourcePage: 'objects-0', sourceFrame: 'chair' },
        chest: { page: 'shared', sourcePage: 'objects-0', sourceFrame: 'chest' },
      },
    });
    try {
      expect(frameFor(scene, 'chair', 8, 8)).toEqual({ key: 'shared', frame: 'chair' });
      expect(frameFor(scene, 'chest', 8, 8)).toEqual({ key: 'item-page', frame: 'chest' });
      expect(worldFrame(scene, 'chest', 8, 8)).toEqual({ key: 'shared', frame: 'chest' });
      held.set('objects-0', { bmp: bitmap });
      expect(frameFor(scene, 'chair', 8, 8)).toEqual({ key: 'objects-0', frame: 'chair' });
      setWorldCohort(null);
      expect(worldFrame(scene, 'chair', 8, 8)).toEqual({ key: 'objects-0', frame: 'chair' });
    } finally {
      setWorldCohort(null);
      art.where = originalWhere;
      art.objWhere = originalObjects;
      art.atlas = originalAtlas;
    }
  });

  it('validates area lookup and rejects unsafe variant paths', () => {
    expect(readAreaCatalog(catalogue)).toEqual(catalogue);
    expect(areaPages(catalogue, ['cottage', 'cafe'])).toEqual(['shared']);
    expect(readAreaCatalog({ ...catalogue, owners: { cottage: ['missing'] } })).toBeNull();
    expect(
      readAssetVariants({
        variants: { 'atlas/x.webp': 'variants/x.avif', 'atlas/y.webp': '../outside.avif' },
      }),
    ).toEqual({ 'atlas/x.webp': 'variants/x.avif' });
  });

  it('joins every callback, uploads once, retries failed metadata and closes after removal', async () => {
    const { scene, held } = fixture();
    const close = vi.fn();
    const decoded = vi.fn(async () => ({ width: 8, height: 8, close }));
    vi.stubGlobal('createImageBitmap', decoded);
    let fail = true;
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('.json'))
        return { ok: !fail, json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }) };
      return { ok: true, blob: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetcher);
    const failure = vi.fn();
    loadAtlas(scene, 'join-test', 'atlas', 'other', undefined, failure);
    await flush();
    expect(failure).toHaveBeenCalledOnce();
    fail = false;
    const a = vi.fn();
    const b = vi.fn();
    loadAtlas(scene, 'join-test', 'atlas', 'other', a);
    loadAtlas(scene, 'join-test', 'atlas', 'other', b);
    await flush();
    pumpUploads();
    await flush();
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
    expect(decoded).toHaveBeenCalledOnce();
    expect(held.has('join-test')).toBe(true);
    unloadAtlas(scene, 'join-test', 'other');
    expect(close).toHaveBeenCalledOnce();
    expect(held.size).toBe(0);
  });

  it('recovers one interrupted fetch per visible area file, including promoted metadata', async () => {
    const { scene, held } = fixture();
    const attempts = new Map<string, number>();
    vi.stubGlobal('fetch', async (url: string) => {
      const n = (attempts.get(url) ?? 0) + 1;
      attempts.set(url, n);
      if (n === 1) {
        if (url.endsWith('.json')) throw new Error('lost connection');
        return { ok: false, status: 503 };
      }
      return {
        ok: true,
        json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }),
        blob: async () => ({}),
      };
    });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 8, height: 8, close() {} }));
    const warming = prepareAreaPages(scene, catalogue, ['cottage']);
    const visible = prepareAreaPages(scene, catalogue, ['cottage'], 'visible');
    warming.release();
    await flush();
    pumpUploads();
    expect(await visible.ready).toBe(true);
    expect([...attempts.values()]).toEqual([2, 2]);
    expect(held.size).toBe(1);
    visible.release();
    expect(held.size).toBe(0);
  });

  it('does not retry a cancelled, missing or purely speculative area page', async () => {
    const { scene } = fixture();
    const fetchPage = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchPage);
    const warming = prepareAreaPages(scene, catalogue, ['cottage']);
    expect(await warming.ready).toBe(false);
    warming.release();
    const cancelled = prepareAreaPages(scene, catalogue, ['cottage'], 'visible');
    cancelled.release();
    expect(await cancelled.ready).toBe(false);
    fetchPage.mockResolvedValue({ ok: false, status: 404 });
    const missing = prepareAreaPages(scene, catalogue, ['cottage'], 'visible');
    expect(await missing.ready).toBe(false);
    missing.release();
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('names the originals only for a lost page, and lets the other pages finish', async () => {
    const { scene, held } = fixture();
    const frame = (page: string, sourcePage: string) => ({ page, sourcePage, sourceFrame: 'x' });
    const areas: AreaCatalog = {
      ...catalogue,
      owners: { cottage: ['lost-page', 'slow-page'] },
      frames: {
        chair: frame('lost-page', 'objects-0'),
        lamp: frame('slow-page', 'objects-1'),
        boat: frame('elsewhere', 'objects-2'),
      },
    };
    let arrive!: () => void;
    const arrived = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('lost-page')) return { ok: false, status: 404 };
      if (url.endsWith('.webp')) await arrived;
      return {
        ok: true,
        json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }),
        blob: async () => ({}),
      };
    });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 8, height: 8, close() {} }));
    const set = prepareAreaPages(scene, areas, ['cottage'], 'visible');
    expect(set.originals?.()).toEqual([]);
    const settled = vi.fn();
    void set.ready.then(settled);
    await flush();
    expect(set.originals?.()).toEqual(['objects-0', 'objects-1']);
    expect(settled).not.toHaveBeenCalled();
    arrive();
    await flush();
    pumpUploads();
    expect(await set.ready).toBe(false);
    expect([...held.keys()]).toEqual(['slow-page']);
    set.release();
    expect(held.size).toBe(0);
  });

  it('retains shared area pages until the last owner releases and suppresses speculative uploads', async () => {
    const { scene, held } = fixture();
    const close = vi.fn();
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }),
      blob: async () => ({}),
    }));
    vi.stubGlobal('createImageBitmap', async () => ({ width: 8, height: 8, close }));
    const first = prepareAreaPages(scene, catalogue, ['cottage']);
    const second = prepareAreaPages(scene, catalogue, ['cafe']);
    await flush();
    pumpUploads({ allowPrefetch: false });
    expect(held.size).toBe(0);
    pumpUploads({ allowPrefetch: true });
    expect(await first.ready).toBe(true);
    expect(await second.ready).toBe(true);
    first.release();
    expect(held.size).toBe(1);
    second.release();
    expect(held.size).toBe(0);
    expect(close).toHaveBeenCalledOnce();
  });

  it('closes a late decode after its last area owner cancels', async () => {
    const { scene, held } = fixture();
    const close = vi.fn();
    let finish!: (value: { width: number; height: number; close: typeof close }) => void;
    const image = new Promise<{ width: number; height: number; close: typeof close }>((resolve) => {
      finish = resolve;
    });
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }),
      blob: async () => ({}),
    }));
    vi.stubGlobal('createImageBitmap', () => image);
    const pending = prepareAreaPages(scene, catalogue, ['cottage']);
    await flush();
    pending.release();
    expect(await pending.ready).toBe(false);
    finish({ width: 8, height: 8, close });
    await flush();
    pumpUploads({ allowPrefetch: true });
    expect(close).toHaveBeenCalledOnce();
    expect(held.size).toBe(0);
  });

  it('releases resident images when the game is destroyed', async () => {
    const { scene, held, destroy } = fixture();
    const close = vi.fn();
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }),
      blob: async () => ({}),
    }));
    vi.stubGlobal('createImageBitmap', async () => ({ width: 8, height: 8, close }));
    const ready = vi.fn();
    loadAtlas(scene, 'destroy-test', 'atlas', 'other', ready);
    await flush();
    pumpUploads();
    await flush();
    expect(ready).toHaveBeenCalledOnce();
    destroy();
    expect(held.size).toBe(0);
    expect(close).toHaveBeenCalledOnce();
  });

  it('promotes a prefetch joined by visible demand', async () => {
    const { scene, held } = fixture();
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }),
      blob: async () => ({}),
    }));
    vi.stubGlobal('createImageBitmap', async () => ({ width: 8, height: 8, close() {} }));
    const pending = prepareAreaPages(scene, catalogue, ['cottage']);
    await flush();
    const done = vi.fn();
    loadAtlas(scene, 'shared', 'atlas/area', 'other', done);
    pumpUploads({ allowPrefetch: false });
    await flush();
    expect(await pending.ready).toBe(true);
    expect(done).toHaveBeenCalledOnce();
    expect(held.size).toBe(1);
    pending.release();
  });

  it('falls back to WebP when AVIF decode has wrong dimensions', async () => {
    const { scene } = fixture();
    const close = vi.fn();
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('variants/index.json'))
        return { ok: true, json: async () => ({ variants: { 'atlas/fallback.webp': 'variants/fallback.avif' } }) };
      if (url.endsWith('.json'))
        return { ok: true, json: async () => ({ meta: { size: { w: 8, h: 8 } }, frames: {} }) };
      return { ok: true, blob: async () => ({ url }) };
    });
    vi.stubGlobal('fetch', fetcher);
    vi.stubGlobal('createImageBitmap', async (blob: { url: string }) => ({
      width: blob.url.endsWith('.avif') ? 1 : 8,
      height: 8,
      close,
    }));
    await loadAssetVariants();
    const done = vi.fn();
    loadAtlas(scene, 'fallback', 'atlas', 'other', done);
    await flush();
    pumpUploads();
    await flush();
    expect(done).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls.some(([url]) => url.endsWith('variants/fallback.avif'))).toBe(true);
    expect(fetcher.mock.calls.some(([url]) => url.endsWith('atlas/fallback.webp'))).toBe(true);
    expect(close).toHaveBeenCalledOnce();
    unloadAtlas(scene, 'fallback', 'other');
  });

  it('keeps speculation when a demand fits and limits speculative upload size', async () => {
    const queue = new AssetQueue<{ size: number }, void>(2, 100, 30);
    const make = (key: string, priority: 'visible' | 'prefetch') => ({
      key,
      priority,
      reservedBytes: 20,
      decode: async () => ({ size: 20 }),
      bytes: (bitmap: { size: number }) => bitmap.size,
      upload: () => {},
      dispose: () => {},
    });
    const speculative = queue.request(make('speculative', 'prefetch'));
    const demand = queue.request(make('demand', 'visible'));
    await flush();
    expect(queue.pump({ allowPrefetch: false })?.key).toBe('demand');
    await demand.promise;
    expect(queue.pump({ maxBytes: 10 })).toBeNull();
    expect(queue.pump({ allowPrefetch: true, maxBytes: 20 })?.key).toBe('speculative');
    await speculative.promise;
  });

  it('accounts texture bytes correctly', () => {
    expect(art.bytes.other).toBe(0);
  });
});
