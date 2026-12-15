import { readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));

import {
  art,
  loadTitleArt,
  loadUiFrame,
  loadItems,
  loadWorldCutouts,
  pumpUploads,
  uiPage,
} from '../src/game/assets.ts';

import { TITLE_CAST_PAGE } from '../src/game/stageArt.ts';

const folder = new URL('../public/assets/', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, folder), 'utf8'));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function drain(done: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !done(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    pumpUploads();
  }
  expect(done()).toBe(true);
}

describe('title and world art loading', () => {
  it('opens with the real title painting and animated cast, then loads only the requested story and interface pages', async () => {
    art.atlas = read('atlas/index.json');
    art.chars = read('chars/index.json');
    const fetched: string[] = [];
    type Metadata = { meta: { size: { w: number; h: number } }; frames: Record<string, unknown> };
    const pages = new Map<string, Metadata>();
    vi.stubGlobal('fetch', async (url: string) => {
      const path = url.split('/assets/')[1]!;
      fetched.push(path);
      const metadata = read(path.replace(/\.webp$/, '.json')) as Metadata;
      return { ok: true, blob: async () => metadata, json: async () => metadata };
    });
    vi.stubGlobal('createImageBitmap', async (page: Metadata) => ({
      width: page.meta.size.w,
      height: page.meta.size.h,
      close() {},
    }));
    const textures = {
      exists: (key: string) => pages.has(key),
      addAtlas: (key: string, _bmp: unknown, data: Metadata) => pages.set(key, data),
      get: (key: string) => ({
        has: (name: string) => name in pages.get(key)!.frames,
        getFrameNames: () => Object.keys(pages.get(key)!.frames),
      }),
    };
    const scene = { sys: { game: {} }, textures } as never;
    async function ready(request: Promise<boolean>) {
      let result: boolean | undefined;
      void request.then((ok) => {
        result = ok;
      });
      await drain(() => result !== undefined);
      expect(result).toBe(true);
    }
    await ready(loadTitleArt(scene));
    const title = uiPage('bd_title')!;
    expect([...pages.keys()].sort()).toEqual([title, TITLE_CAST_PAGE].sort());
    expect(Object.keys(pages.get(title)!.frames)).toEqual(['bd_title']);
    expect(fetched.reduce((n, path) => n + statSync(new URL(path, folder)).size, 0)).toBeLessThan(1_000_000);
    for (const name of ['bd_party', 'bd_boom', 'bd_creep', 'face_creeper_king']) {
      fetched.length = 0;
      await ready(loadUiFrame(scene, name));
      const page = uiPage(name)!;
      expect(fetched).toEqual([`atlas/${page}.json`, `atlas/${page}.webp`]);
      expect(Object.keys(pages.get(page)!.frames)).toEqual([name]);
    }
    fetched.length = 0;
    await ready(loadItems(scene));
    expect(fetched.filter((p) => p.endsWith('.webp'))).toEqual(art.atlas.items.map((p) => `atlas/${p}.webp`));
  });

  it('backs off missing UI art and retries once the connection recovers', async () => {
    art.atlas = read('atlas/index.json');
    let now = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const calls = vi.fn(async () => ({ ok: false }));
    vi.stubGlobal('fetch', calls);
    const pages = new Map<string, any>();
    const scene = {
      sys: { game: {} },
      textures: {
        exists: (key: string) => pages.has(key),
        addAtlas: (key: string, _bmp: unknown, data: any) => pages.set(key, data),
        get: (key: string) => ({
          has: (name: string) => name in pages.get(key).frames,
          getFrameNames: () => Object.keys(pages.get(key).frames),
        }),
      },
    } as never;
    expect(await Promise.all([loadUiFrame(scene, 'bd_creep'), loadUiFrame(scene, 'bd_creep')])).toEqual([false, false]);
    expect(calls).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 20; i++) expect(await loadUiFrame(scene, 'bd_creep')).toBe(false);
    expect(calls).toHaveBeenCalledTimes(2);
    now += 5001;
    vi.stubGlobal('fetch', async (url: string) => {
      const path = url.split('/assets/')[1]!;
      const metadata = read(path.replace(/\.webp$/, '.json'));
      return { ok: true, blob: async () => metadata, json: async () => metadata };
    });
    vi.stubGlobal('createImageBitmap', async (page: any) => ({
      width: page.meta.size.w,
      height: page.meta.size.h,
      close() {},
    }));
    let recovered: boolean | undefined;
    void loadUiFrame(scene, 'bd_creep').then((ok) => {
      recovered = ok;
    });
    await drain(() => recovered !== undefined);
    expect(recovered).toBe(true);
  });

  it('joins concurrent cutout loads and fetches only the active season', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return { ok: true, blob: async () => ({}) };
    });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
    const loaded = new Set<string>();
    const scene = {
      sys: { game: {} },
      textures: {
        exists: (key: string) => loaded.has(key),
        addImage: (key: string) => loaded.add(key),
      },
    } as never;
    let first: boolean | undefined;
    let second: boolean | undefined;
    void loadWorldCutouts(scene, true).then((ok) => {
      first = ok;
    });
    void loadWorldCutouts(scene, true).then((ok) => {
      second = ok;
    });
    await drain(() => first !== undefined && second !== undefined);
    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
    const seasonal = urls.filter((url) => url.includes('/buildings/') || url.includes('_crown.webp'));
    expect(seasonal.length).toBe(10);
    expect(seasonal.every((url) => url.includes('_snow'))).toBe(true);
  });
});
