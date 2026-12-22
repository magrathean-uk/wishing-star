import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
import {
  art,
  isLoaded,
  loadIndexes,
  prefetchPortrait,
  pumpUploads,
  unloadAtlas,
  wantChar,
  wantPortrait,
} from '../src/game/assets.ts';

const settle = async (options?: { allowPrefetch: boolean }) => {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    pumpUploads(options);
  }
};
let now = 1000;

beforeEach(() => {
  now = 1000;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup() {
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const pages = new Set<string>();
  const requests: string[] = [];
  const net = { online: false };
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url);
    if (!net.online) throw new Error('offline');
    return {
      ok: true,
      blob: async () => ({}),
      json: async () => ({ meta: { size: { w: 1, h: 1 }, scale: '1' }, frames: {} }),
    };
  });
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  const scene = {
    sys: { game: { canvas: { height: 1080 } } },
    time: { now: 0 },
    textures: {
      exists: (key: string) => pages.has(key),
      addAtlas: (key: string) => pages.add(key),
      get: () => ({ frames: {}, source: [], has: () => true, getSourceImage: () => ({ width: 1, height: 1 }) }),
      remove: (key: string) => pages.delete(key),
    },
  } as never;
  return { scene, net, requests };
}

describe('pages that fail to load', () => {
  it('leaves a character page alone after a failure, longer each time, and still brings it in later', async () => {
    const { scene, net, requests } = setup();
    art.chars = { groups: { walker: ['walker-0'] }, sets: { walker: { group: 'walker' } as never } };
    const frames = async (n: number) => {
      for (let i = 0; i < n; i++) {
        wantChar(scene, 'walker');
        await settle();
      }
    };
    await frames(5);
    expect(requests).toHaveLength(1);
    now += 5000;
    await frames(5);
    expect(requests).toHaveLength(2);
    now += 5000;
    await frames(5);
    expect(requests).toHaveLength(2);
    now += 5000;
    net.online = true;
    await frames(2);
    expect(wantChar(scene, 'walker')).toBe(true);
  });

  it('asks for a failed portrait again once the wait is over', async () => {
    const { scene, requests } = setup();
    art.portraits = { sets: { walker: { page: 'walker_portrait-0' } as never } };
    for (let i = 0; i < 5; i++) {
      expect(wantPortrait(scene, 'walker')).toBeNull();
      await settle();
    }
    expect(requests).toHaveLength(1);
    now += 5000;
    wantPortrait(scene, 'walker');
    await settle();
    expect(requests).toHaveLength(2);
  });

  it('starts from the first wait again once a warm-up has brought a failed portrait in', async () => {
    const { scene, net, requests } = setup();
    const page = 'warmed_portrait-0';
    art.portraits = { sets: { warmed: { page } as never } };
    const ask = async () => {
      requests.length = 0;
      wantPortrait(scene, 'warmed');
      await settle();
      return requests.length;
    };
    expect(await ask()).toBe(1);
    now += 5000;
    net.online = true;
    const warmUp = prefetchPortrait(scene, 'warmed');
    await settle({ allowPrefetch: true });
    await warmUp.promise;
    expect(isLoaded(page)).toBe(true);
    unloadAtlas(scene, page, 'other');
    net.online = false;
    expect(await ask()).toBe(1);
    now += 4999;
    expect(await ask()).toBe(0);
    now += 1;
    expect(await ask()).toBe(1);
  });
});

describe('index files at start-up', () => {
  const optional = ['portraits/index.json', 'icons/index.json', 'icons/faces/index.json', 'icons/journal/index.json'];
  /**
   * Every index answers with an empty one, except that the named file fails its first `failures` requests: dropped,
   * or answered with `status`.
   */
  async function start(file: string, failures: number, status?: number) {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const requests: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      const path = url.split('assets/')[1]!;
      requests.push(path);
      if (path === file && requests.filter((p) => p === file).length <= failures) {
        if (status) return { ok: false, status };
        throw new Error('dropped');
      }
      if (path === 'ground/index.json')
        return { ok: true, json: async () => ({ chunk: 1024, areas: { painted: { cw: 1, ch: 1, sets: [] } } }) };
      return { ok: true, json: async () => ({ groups: {}, sets: {}, names: [] }) };
    });
    art.ground = { chunk: 1024, areas: {} };
    const result = loadIndexes();
    await vi.runAllTimersAsync();
    return { ok: await result, requests, warn, asked: requests.filter((p) => p === file).length };
  }

  it('reads each index once when all is well', async () => {
    const { ok, requests } = await start('', 0);
    expect(ok).toBe(true);
    expect(new Set(requests).size).toBe(requests.length);
  });

  it('keeps the painted ground after one dropped request', async () => {
    const { ok, warn } = await start('ground/index.json', 1);
    expect(ok).toBe(true);
    expect(art.ground.areas.painted).toBeDefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(['chars/index.json', 'atlas/index.json', 'ground/index.json'])('reports a missing %s', async (file) => {
    const { ok, warn } = await start(file, 99);
    expect(ok).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(file));
  });

  it.each(optional)('starts without %s, and names it in the console', async (file) => {
    const { ok, warn } = await start(file, 99);
    expect(ok).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(file));
  });

  it.each(optional)('does not ask again for %s when the server has none', async (file) => {
    const { ok, asked } = await start(file, 99, 404);
    expect(ok).toBe(true);
    expect(asked).toBe(1);
  });

  it.each(optional)('asks again for %s after a server error', async (file) => {
    const { ok, asked, warn } = await start(file, 1, 503);
    expect(ok).toBe(true);
    expect(asked).toBe(2);
    expect(warn).not.toHaveBeenCalled();
  });

  it('still asks again for an index the game needs after a 404', async () => {
    const { ok, asked } = await start('ground/index.json', 1, 404);
    expect(ok).toBe(true);
    expect(asked).toBe(2);
  });
});
