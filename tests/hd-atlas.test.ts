import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';

// The HD sprite set re-points listed frames of resident 1x atlas pages at a 2x picture of the same logical size, only on
// big WebGL drawing buffers; smaller buffers never even ask for the index.
vi.mock('phaser', () => ({
  default: {
    Textures: {
      TextureSource: class {
        width: number;
        height: number;
        image: unknown;
        destroyed = false;
        constructor(_tex: unknown, image: unknown, w: number, h: number) {
          this.image = image;
          this.width = w;
          this.height = h;
        }
        destroy() {
          this.destroyed = true;
        }
      },
    },
  },
}));

vi.mock('../src/game/assetTier.ts', () => {
  const snapshots = new WeakMap<object, { height: number; ready: boolean; generation: number }>();
  return {
    assetTierFor(game: { canvas: { height: number; tierReady?: boolean } }) {
      const height = game.canvas.height;
      const ready = height > 0 && game.canvas.tierReady !== false;
      const previous = snapshots.get(game);
      const generation = !previous
        ? 1
        : previous.height === height && previous.ready === ready
          ? previous.generation
          : previous.generation + 1;
      snapshots.set(game, { height, ready, generation });
      return {
        tier: height >= 1800 ? 'hd' : height >= 1440 ? 'ground' : 'base',
        ready,
        width: height * 2,
        height,
        generation,
      };
    },
  };
});

const { art, loadAtlas, pumpUploads, uploadsWaiting, unloadAtlas } = await import('../src/game/assets.ts');
const { HD_RETRY_MS, hdNever, resetHd, syncHd } = await import('../src/game/hdAtlas.ts');
const { readFileSync } = await import('node:fs');

const PAGE = 'objects-3';
const IMG = 'objects-3@2-0.webp';
const requested: string[] = [];
let missing = new Set<string>();
let index: unknown;

interface FakeFrame {
  name: string;
  source: unknown;
  sourceIndex: number;
  cutX: number;
  cutY: number;
  cutWidth: number;
  cutHeight: number;
  setCutPosition(x: number, y: number): void;
}
function frame(tex: { source: unknown[] }, name: string, x: number, y: number, w: number, h: number): FakeFrame {
  return {
    name,
    source: tex.source[0],
    sourceIndex: 0,
    cutX: x,
    cutY: y,
    cutWidth: w,
    cutHeight: h,
    setCutPosition(nx: number, ny: number) {
      this.cutX = nx;
      this.cutY = ny;
    },
  };
}

let current: Phaser.Scene | null = null;
/** the game clock (game.loop.time) */
const clock = { time: 0 };
function fakeScene(canvas: { height: number }, gl = true) {
  const textures = new Map<string, any>();
  const scene = {
    sys: { game: { canvas, loop: clock }, renderer: gl ? { gl: {} } : null, settings: { key: 'World' } },
    cameras: { main: { zoom: 1.25, worldView: { left: 0, right: 500, top: 0, bottom: 500 } } },
    children: { list: [] as any[] },
    time: { now: 0 },
    textures: {
      exists: (k: string) => textures.has(k),
      get: (k: string) => textures.get(k),
      addAtlas: (k: string, bmp: { width: number; height: number }) => {
        const tex: any = {
          key: k,
          manager: {},
          source: [{ width: bmp.width, height: bmp.height, image: bmp }],
          frames: {},
        };
        tex.frames.tree_oak = frame(tex, 'tree_oak', 10, 20, 100, 200);
        tex.frames.tree_pine = frame(tex, 'tree_pine', 200, 20, 80, 160);
        tex.frames.toy_train = frame(tex, 'toy_train', 400, 0, 60, 30);
        tex.frames.rail = frame(tex, 'rail', 500, 0, 96, 96);
        tex.getSourceImage = () => bmp;
        textures.set(k, tex);
        return tex;
      },
      remove: (k: string) => {
        const t = textures.get(k);
        if (t) {
          for (const s of t.source) s.destroy?.();
          t.manager = null;
        }
        textures.delete(k);
      },
    },
  };
  current = scene as unknown as Phaser.Scene;
  return { scene: current, textures };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 0));
    while (uploadsWaiting()) pumpUploads();
  }
}

async function loadPage(scene: Phaser.Scene): Promise<any> {
  loadAtlas(scene, PAGE, 'atlas', 'other');
  await settle();
  return scene.textures.get(PAGE);
}

const hdRequests = () => requested.filter((u) => u.includes('/hd/'));

beforeEach(() => {
  resetHd();
  clock.time = 0;
  requested.length = 0;
  missing = new Set();
  art.bytes.other = 0;
  art.bytes.hd = 0;
  index = {
    k: 2,
    minLines: 1800,
    pages: {
      [PAGE]: [
        {
          img: IMG,
          persistent: true,
          w: 300,
          h: 250,
          frames: {
            tree_oak: [2, 2, 100, 200],
            // a stale entry: the 1x pine is 80 x 160
            tree_pine: [110, 2, 81, 160],
            toy_train: [200, 2, 60, 30],
            rail: [2, 210, 96, 96],
          },
        },
      ],
    },
  };
  vi.stubGlobal('fetch', async (url: string) => {
    requested.push(url);
    const ok = !missing.has(url) && (!url.endsWith('hd/index.json') || !!index);
    return {
      ok,
      blob: async () => url,
      json: async () => (url.endsWith('hd/index.json') ? index : { meta: { size: { w: 1024, h: 1024 } }, frames: {} }),
    };
  });
  vi.stubGlobal('createImageBitmap', async (url: string) => ({
    width: url.includes('@2-') ? 600 : 1024,
    height: url.includes('@2-') ? 500 : 1024,
    close() {},
  }));
});

// assets.ts remembers loaded pages for the session: each test lets its page go
afterEach(() => {
  if (current) unloadAtlas(current, PAGE, 'other');
  current = null;
});

describe('HD sprite set', () => {
  it('keeps a standalone crown ready for a short fall and restores its original frame on resize', async () => {
    const crown = 'crown-test';
    const image = 'crown-test@2-forestry.webp';
    (index as any).pages[crown] = [
      {
        img: image,
        w: 300,
        h: 250,
        persistent: true,
        frames: { __BASE: [0, 0, 300, 250] },
      },
    ];
    const canvas = { height: 2160, dataset: { displayResolution: '3840x2160' } };
    const { scene, textures } = fakeScene(canvas);
    const tex: any = { key: crown, manager: {}, source: [{ width: 300, height: 250 }], frames: {} };
    tex.frames.__BASE = frame(tex, '__BASE', 0, 0, 300, 250);
    textures.set(crown, tex);
    await sweepAt(scene, 1000);
    expect(tex.frames.__BASE.sourceIndex).toBe(1);
    expect([tex.frames.__BASE.cutWidth, tex.frames.__BASE.cutHeight]).toEqual([300, 250]);
    await sweepAt(scene, 2000);
    expect(tex.frames.__BASE.sourceIndex).toBe(1);
    canvas.height = 1080;
    canvas.dataset.displayResolution = '1920x1080';
    syncHd(scene, 1.25);
    expect(tex.frames.__BASE.sourceIndex).toBe(0);
    expect([tex.frames.__BASE.cutWidth, tex.frames.__BASE.cutHeight]).toEqual([300, 250]);
  });

  it('ignores a late Title sweep while World owns the visible optional sheet', async () => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 300,
      h: 250,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    (index as any).pages[PAGE].push(optional);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    (scene as any).children.list.push({
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    });
    (scene as any).sys.game.scene = { isActive: (key: string) => key === 'World', getScene: () => scene };
    await sweepAt(scene, 1000);
    expect(tex.frames.tree_pine.sourceIndex).toBe(2);
    const title = {
      ...(scene as any),
      sys: { ...(scene as any).sys, settings: { key: 'Title' } },
      children: { list: [] },
    } as Phaser.Scene;
    syncHd(title, 1);
    await settle();
    expect(tex.frames.tree_pine.sourceIndex).toBe(2);
    expect(requested.filter((url) => url.endsWith(optional.img))).toHaveLength(1);
  });

  it.each(['decoding', 'queued'])('reserves a cancelled 96 MiB sheet while %s', async (stage) => {
    const a = {
      img: 'objects-3@2-large-a.webp',
      w: 2048,
      h: 3072,
      optional: true,
      frames: { tree_pine: [0, 0, 80, 160] },
    };
    const b = { img: 'objects-3@2-large-b.webp', w: 2048, h: 3072, optional: true, frames: { extra: [0, 0, 80, 160] } };
    (index as any).pages[PAGE].push(a, b);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    tex.frames.extra = frame(tex, 'extra', 200, 20, 80, 160);
    const one = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    const two = { ...one, visible: false, frame: tex.frames.extra };
    (scene as any).children.list.push(one, two);
    const original = globalThis.createImageBitmap;
    let release!: (value: object) => void;
    vi.stubGlobal('createImageBitmap', (url: string) =>
      url.endsWith(a.img)
        ? new Promise((resolve) => {
            release = resolve;
          })
        : url.endsWith(b.img)
          ? Promise.resolve({ width: 4096, height: 6144, close() {} })
          : original(url as any),
    );
    syncHd(scene, 1.25);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const close = vi.fn();
    if (stage === 'queued') {
      release({ width: 4096, height: 6144, close });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(uploadsWaiting()).toBeGreaterThan(0);
    }
    one.visible = false;
    two.visible = true;
    syncHd(scene, 1.25);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(requested.filter((url) => url.endsWith(b.img))).toHaveLength(0);
    one.visible = true;
    syncHd(scene, 1.25);
    expect(requested.filter((url) => url.endsWith(a.img))).toHaveLength(1);
    one.visible = false;
    if (stage === 'decoding') release({ width: 4096, height: 6144, close });
    await settle();
    expect(close).toHaveBeenCalledOnce();
    await sweepAt(scene, 1000);
    expect(requested.filter((url) => url.endsWith(b.img))).toHaveLength(1);
    expect(tex.frames.extra.sourceIndex).toBe(2);
  });

  it.each(['missing', 'wrong size'])('lets a healthy 96 MiB sheet load while another is %s', async (failure) => {
    const a = {
      img: 'objects-3@2-large-a.webp',
      w: 2048,
      h: 3072,
      optional: true,
      frames: { tree_pine: [0, 0, 80, 160] },
    };
    const b = { img: 'objects-3@2-large-b.webp', w: 2048, h: 3072, optional: true, frames: { extra: [0, 0, 80, 160] } };
    (index as any).pages[PAGE].push(a, b);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    tex.frames.extra = frame(tex, 'extra', 200, 20, 80, 160);
    const child = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    (scene as any).children.list.push(child, { ...child, frame: tex.frames.extra });
    if (failure === 'missing') missing.add(`/assets/hd/${a.img}`);
    const original = globalThis.createImageBitmap;
    vi.stubGlobal('createImageBitmap', (url: string) =>
      url.endsWith(a.img)
        ? Promise.resolve({ width: 1, height: 1, close() {} })
        : url.endsWith(b.img)
          ? Promise.resolve({ width: 4096, height: 6144, close() {} })
          : original(url as any),
    );
    await sweepAt(scene, 1000, 2000);
    expect(requested.filter((url) => url.endsWith(a.img))).toHaveLength(1);
    expect(requested.filter((url) => url.endsWith(b.img))).toHaveLength(1);
    expect(tex.frames.extra.sourceIndex).toBe(2);
  });

  it.each(['resize', 'unload'])('keeps a cancelled request unique across %s', async (event) => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 300,
      h: 250,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    (index as any).pages[PAGE].push(optional);
    const canvas = { height: 2160, dataset: { displayResolution: '3840x2160' } };
    const { scene } = fakeScene(canvas);
    let tex = await loadPage(scene);
    const child = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    (scene as any).children.list.push(child);
    const original = globalThis.createImageBitmap;
    let release!: (value: object) => void;
    let calls = 0;
    vi.stubGlobal('createImageBitmap', (url: string) => {
      if (!url.endsWith(optional.img)) return original(url as any);
      calls++;
      return calls === 1
        ? new Promise((resolve) => {
            release = resolve;
          })
        : Promise.resolve({ width: 600, height: 500, close() {} });
    });
    syncHd(scene, 1.25);
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (event === 'resize') {
      canvas.height = 1080;
      canvas.dataset.displayResolution = '1920x1080';
      syncHd(scene, 1.25);
      canvas.height = 2160;
      canvas.dataset.displayResolution = '3840x2160';
    } else {
      unloadAtlas(scene, PAGE, 'other');
      tex = await loadPage(scene);
      child.frame = tex.frames.tree_pine;
    }
    await sweepAt(scene, 1000);
    expect(calls).toBe(1);
    const close = vi.fn();
    release({ width: 600, height: 500, close });
    await settle();
    expect(close).toHaveBeenCalledOnce();
    await sweepAt(scene, 2000);
    expect(calls).toBe(2);
    expect(tex.frames.tree_pine.sourceIndex).toBe(2);
  });
  it('loads an optional sheet for visible art and releases it when it leaves the camera', async () => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 300,
      h: 250,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    (index as any).pages[PAGE].push(optional);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    const child = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    expect(hdRequests()).not.toContain(`/assets/hd/${optional.img}`);
    (scene as any).children.list.push(child);
    await sweepAt(scene, 1000);
    expect(tex.frames.tree_pine.sourceIndex).toBe(2);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    expect(art.bytes.hd).toBe(2 * 600 * 500 * 4);
    child.visible = false;
    await sweepAt(scene, 2000);
    expect(tex.frames.tree_pine.sourceIndex).toBe(0);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    expect(tex.source).toHaveLength(2);
    expect(art.bytes.hd).toBe(600 * 500 * 4);
    child.visible = true;
    await sweepAt(scene, 3000);
    expect(tex.frames.tree_pine.sourceIndex).toBe(2);
  });

  it('keeps all loaded pages of a visible character group while its animation changes frames', async () => {
    const a = {
      img: 'cast-a@2-0.webp',
      w: 300,
      h: 250,
      optional: true,
      group: 'person',
      frames: { tree_oak: [2, 2, 100, 200] },
    };
    const b = {
      img: 'cast-b@2-0.webp',
      w: 300,
      h: 250,
      optional: true,
      group: 'person',
      frames: { tree_pine: [2, 2, 80, 160] },
    };
    (index as any).pages[PAGE] = [a, b];
    art.chars.groups = { person: [PAGE] };
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    const child = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_oak,
      getBounds: () => ({ left: 0, top: 0, right: 100, bottom: 100 }),
    };
    (scene as any).children.list.push(child);
    await sweepAt(scene, 1000);
    expect([tex.frames.tree_oak.sourceIndex, tex.frames.tree_pine.sourceIndex]).toEqual([1, 2]);
    expect(hdRequests().filter((url) => /cast-[ab]/.test(url))).toHaveLength(2);
    child.frame = tex.frames.tree_pine;
    await sweepAt(scene, 2000);
    expect([tex.frames.tree_oak.sourceIndex, tex.frames.tree_pine.sourceIndex]).toEqual([1, 2]);
    expect(hdRequests().filter((url) => /cast-[ab]/.test(url))).toHaveLength(2);
    child.visible = false;
    await sweepAt(scene, 3000);
    expect([tex.frames.tree_oak.sourceIndex, tex.frames.tree_pine.sourceIndex]).toEqual([0, 0]);
    art.chars.groups = {};
  });

  it('keeps the player group before visible and warming sheets when demand exceeds the budget', async () => {
    const sheet = (img: string, group: string, name: string) => ({
      img,
      w: 1600,
      h: 1600,
      optional: true,
      group,
      frames: { [name]: [2, 2, 80, 160] },
    });
    (index as any).pages[PAGE] = [
      sheet('cast-other@2-visible.webp', 'other', 'tree_oak'),
      sheet('cast-other@2-warm.webp', 'other', 'rail'),
      sheet('cast-hero@2-action.webp', 'hero', 'rail'),
      sheet('cast-hero@2-visible.webp', 'hero', 'tree_pine'),
    ];
    vi.stubGlobal('createImageBitmap', async (url: string) => ({
      width: url.includes('@2-') ? 3200 : 1024,
      height: url.includes('@2-') ? 3200 : 1024,
      close() {},
    }));
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    for (const name of ['tree_oak', 'tree_pine']) {
      (scene as any).children.list.push({
        active: true,
        visible: true,
        alpha: 1,
        frame: tex.frames[name],
        getBounds: () => ({ left: 0, top: 0, right: 100, bottom: 100 }),
      });
    }
    syncHd(scene, 1.25, 'hero');
    await settle();
    const requests = hdRequests();
    expect(requests).toContain('/assets/hd/cast-hero@2-action.webp');
    expect(requests).toContain('/assets/hd/cast-hero@2-visible.webp');
    expect(requests).toContain('/assets/hd/cast-other@2-visible.webp');
    expect(requests).not.toContain('/assets/hd/cast-other@2-warm.webp');
    expect(art.bytes.hd).toBeLessThanOrEqual(128 * 1024 * 1024);
  });

  it('does not attach an optional image that finishes after interest disappears', async () => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 300,
      h: 250,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    (index as any).pages[PAGE].push(optional);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    const child = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    (scene as any).children.list.push(child);
    let resolveBitmap!: (bitmap: object) => void;
    const original = globalThis.createImageBitmap;
    vi.stubGlobal('createImageBitmap', (url: string) =>
      url.endsWith(optional.img)
        ? new Promise((resolve) => {
            resolveBitmap = resolve;
          })
        : original(url as any),
    );
    syncHd(scene, 1.25);
    await new Promise((resolve) => setTimeout(resolve, 0));
    child.visible = false;
    syncHd(scene, 1.25);
    const close = vi.fn();
    resolveBitmap({ width: 600, height: 500, close });
    await settle();
    expect(close).toHaveBeenCalledOnce();
    expect(tex.frames.tree_pine.sourceIndex).toBe(0);
    expect(tex.source).toHaveLength(2);
  });

  it('keeps eager frame indices correct when an older optional source is evicted', async () => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 300,
      h: 250,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    (index as any).pages[PAGE].push(optional);
    missing.add(`/assets/hd/${IMG}`);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    const child = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    (scene as any).children.list.push(child);
    await sweepAt(scene, 1000);
    expect(tex.frames.tree_pine.sourceIndex).toBe(1);
    missing.clear();
    await sweepAt(scene, 30_000);
    expect(tex.frames.tree_oak.sourceIndex).toBe(2);
    child.visible = false;
    await sweepAt(scene, 31_000);
    expect(tex.frames.tree_pine.sourceIndex).toBe(0);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    expect(tex.frames.tree_oak.source).toBe(tex.source[1]);
  });

  it('defers optional sheets while the camera is parked and ignores unrelated objects', async () => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 300,
      h: 250,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    (index as any).pages[PAGE].push(optional);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    const bounds = vi.fn(() => ({ left: 10, right: 20, top: 10, bottom: 20 }));
    (scene as any).children.list.push(
      { active: true, visible: true, alpha: 1, frame: tex.frames.tree_oak, getBounds: bounds },
      {
        active: true,
        visible: true,
        alpha: 1,
        frame: tex.frames.tree_pine,
        getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
      },
    );
    syncHd(scene, 0.85);
    await settle();
    expect(hdRequests()).not.toContain(`/assets/hd/${optional.img}`);
    expect(bounds).not.toHaveBeenCalled();
    syncHd(scene, 1.25);
    await settle();
    expect(tex.frames.tree_pine.sourceIndex).toBe(2);
    syncHd(scene, 0.85);
    expect(tex.frames.tree_pine.sourceIndex).toBe(0);
    expect(tex.source).toHaveLength(2);
    expect(bounds).not.toHaveBeenCalled();
  });

  it('does not fetch an optional sheet larger than the resident budget', async () => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 8192,
      h: 8192,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    (index as any).pages[PAGE].push(optional);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    (scene as any).children.list.push({
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    });
    await sweepAt(scene, 1000);
    expect(hdRequests()).not.toContain(`/assets/hd/${optional.img}`);
    expect(tex.frames.tree_pine.sourceIndex).toBe(0);
  });
  it('waits for an applied stable tier before requesting metadata', async () => {
    const canvas = { height: 2160, tierReady: false };
    const { scene } = fakeScene(canvas);
    const tex = await loadPage(scene);
    expect(hdRequests()).toEqual([]);
    expect(tex.source).toHaveLength(1);
    canvas.tierReady = true;
    await sweepAt(scene, 1000);
    expect(hdRequests()).toContain('/assets/hd/index.json');
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
  });

  it('retires old sources after context loss and restoration between sweeps', async () => {
    const canvas = { height: 2160, tierReady: true };
    const { scene } = fakeScene(canvas);
    const tex = await loadPage(scene);
    const old = tex.source[1];
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    const { assetTierFor } = await import('../src/game/assetTier.ts');
    canvas.tierReady = false;
    assetTierFor(scene.sys.game);
    canvas.tierReady = true;
    await sweepAt(scene, 1000);
    expect(old.destroyed).toBe(true);
    expect(tex.source[1]).not.toBe(old);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    expect(art.bytes.hd).toBe(600 * 500 * 4);
  });

  it('requests a non-persistent world sheet only while a covered frame is visible', async () => {
    (index as any).pages[PAGE][0].persistent = false;
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    expect(hdRequests()).toEqual(['/assets/hd/index.json']);
    const oak = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_oak,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    (scene as any).children.list.push(oak);
    await sweepAt(scene, 1000);
    expect(hdRequests()).toContain(`/assets/hd/${IMG}`);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    oak.visible = false;
    await sweepAt(scene, 2000);
    expect(tex.frames.tree_oak.sourceIndex).toBe(0);
    expect(tex.source).toHaveLength(1);
  });

  it.each(['decoding', 'queued'])('drops a stale dense bitmap after a tier downgrade while %s', async (stage) => {
    const canvas = { height: 2160 };
    const { scene } = fakeScene(canvas);
    const realBitmap = globalThis.createImageBitmap;
    let release!: (bitmap: object) => void;
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', (url: string) =>
      url.endsWith(IMG)
        ? new Promise((resolve) => {
            release = resolve;
          })
        : realBitmap(url as any),
    );
    loadAtlas(scene, PAGE, 'atlas', 'other');
    for (let i = 0; i < 10 && !release; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      while (uploadsWaiting()) pumpUploads();
    }
    expect(release).toBeTypeOf('function');
    if (stage === 'queued') {
      release({ width: 600, height: 500, close });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(uploadsWaiting()).toBeGreaterThan(0);
    }
    canvas.height = 1080;
    syncHd(scene, 1.25);
    if (stage === 'decoding') release({ width: 600, height: 500, close });
    await settle();
    expect(close).toHaveBeenCalledOnce();
    expect((scene.textures.get(PAGE).frames as Record<string, FakeFrame>).tree_oak!.sourceIndex).toBe(0);
    expect(art.bytes.hd).toBe(0);
  });

  it('1080 and 1440 buffers make no HD request at all and keep every frame 1x', async () => {
    for (const height of [720, 1080, 1440]) {
      resetHd();
      const { scene } = fakeScene({ height });
      const tex = await loadPage(scene);
      syncHd(scene, 1.25);
      await settle();
      expect(hdRequests()).toEqual([]);
      expect(tex.source.length).toBe(1);
      expect(tex.frames.tree_oak.sourceIndex).toBe(0);
      unloadAtlas(scene, PAGE, 'other');
    }
    expect(art.bytes.hd).toBe(0);
  });

  it('the canvas renderer never asks', async () => {
    const { scene } = fakeScene({ height: 2160 }, false);
    await loadPage(scene);
    syncHd(scene, 1.25);
    await settle();
    expect(hdRequests()).toEqual([]);
  });

  it('at 2160 a page attaches: listed frames point at the HD source with the same cut size; a mismatch is skipped', async () => {
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    await settle();
    expect(hdRequests()).toEqual(['/assets/hd/index.json', `/assets/hd/${IMG}`]);
    expect(tex.source.length).toBe(2);
    expect(tex.source[1].width).toBe(300);
    expect(tex.source[1].height).toBe(250);
    const oak = tex.frames.tree_oak;
    expect([oak.sourceIndex, oak.source, oak.cutX, oak.cutY, oak.cutWidth, oak.cutHeight]).toEqual([
      1,
      tex.source[1],
      2,
      2,
      100,
      200,
    ]);
    // the pine's cut size differs from the index: it stays on the 1x page
    expect([tex.frames.tree_pine.sourceIndex, tex.frames.tree_pine.cutX]).toEqual([0, 200]);
    expect(art.bytes.hd).toBe(600 * 500 * 4);
    // a later sweep asks for nothing new
    syncHd(scene, 1.25);
    await settle();
    expect(hdRequests().length).toBe(2);
  });

  it('moves the train subframes with the toy through attachment, parking and resize', async () => {
    const canvas = { height: 2160, dataset: { displayResolution: '3840x2160' } };
    const { scene } = fakeScene(canvas);
    const tex = await loadPage(scene);
    await settle();
    const base = tex.frames.toy_train;
    tex.frames.train_engine = frame(tex, 'train_engine', base.cutX, base.cutY, 40, 30);
    tex.frames.train_car = frame(tex, 'train_car', base.cutX + 40, base.cutY, 20, 30);
    for (const child of [tex.frames.train_engine, tex.frames.train_car]) {
      child.source = base.source;
      child.sourceIndex = base.sourceIndex;
    }
    syncHd(scene, 0.85);
    expect([base.sourceIndex, tex.frames.train_engine.sourceIndex, tex.frames.train_car.sourceIndex]).toEqual([
      0, 0, 0,
    ]);
    expect([tex.frames.train_engine.cutX, tex.frames.train_car.cutX]).toEqual([400, 440]);
    syncHd(scene, 1.25);
    expect([base.sourceIndex, tex.frames.train_engine.sourceIndex, tex.frames.train_car.sourceIndex]).toEqual([
      1, 1, 1,
    ]);
    expect([tex.frames.train_engine.cutX, tex.frames.train_car.cutX]).toEqual([200, 240]);
    canvas.height = 1080;
    canvas.dataset.displayResolution = '1920x1080';
    syncHd(scene, 1.25);
    expect([base.sourceIndex, tex.frames.train_engine.sourceIndex, tex.frames.train_car.sourceIndex]).toEqual([
      0, 0, 0,
    ]);
    expect([tex.frames.train_engine.cutX, tex.frames.train_car.cutX]).toEqual([400, 440]);
  });

  it('reindexes train subframes when an earlier optional texture leaves the atlas', async () => {
    const optional = {
      img: 'objects-3@2-optional.webp',
      w: 300,
      h: 250,
      optional: true,
      frames: { tree_pine: [110, 2, 80, 160] },
    };
    const train = {
      img: 'objects-3@2-train.webp',
      w: 300,
      h: 250,
      persistent: true,
      frames: { toy_train: [200, 2, 60, 30] },
    };
    (index as any).pages[PAGE] = [optional, train];
    const { scene, textures } = fakeScene({ height: 2160 });
    const tex: any = { key: PAGE, manager: {}, source: [{ width: 1024, height: 1024 }], frames: {} };
    tex.frames.tree_pine = frame(tex, 'tree_pine', 200, 20, 80, 160);
    tex.frames.toy_train = frame(tex, 'toy_train', 400, 0, 60, 30);
    tex.frames.train_engine = frame(tex, 'train_engine', 400, 0, 40, 30);
    tex.frames.train_car = frame(tex, 'train_car', 440, 0, 20, 30);
    textures.set(PAGE, tex);
    const tree = {
      active: true,
      visible: true,
      alpha: 1,
      frame: tex.frames.tree_pine,
      getBounds: () => ({ left: 10, right: 20, top: 10, bottom: 20 }),
    };
    (scene as any).children.list.push(tree);
    const originalBitmap = globalThis.createImageBitmap;
    let releaseTrain!: (bitmap: object) => void;
    vi.stubGlobal('createImageBitmap', (url: string) =>
      url.endsWith(train.img)
        ? new Promise((resolve) => {
            releaseTrain = resolve;
          })
        : originalBitmap(url as any),
    );
    await sweepAt(scene, 1000, 2000);
    expect(tex.frames.tree_pine.sourceIndex).toBe(1);
    releaseTrain({ width: 600, height: 500, close() {} });
    await settle();
    expect([tex.frames.tree_pine.sourceIndex, tex.frames.toy_train.sourceIndex]).toEqual([1, 2]);
    expect([tex.frames.train_engine.sourceIndex, tex.frames.train_car.sourceIndex]).toEqual([2, 2]);
    tree.visible = false;
    await sweepAt(scene, 3000);
    expect(tex.source).toHaveLength(2);
    expect([
      tex.frames.toy_train.sourceIndex,
      tex.frames.train_engine.sourceIndex,
      tex.frames.train_car.sourceIndex,
    ]).toEqual([1, 1, 1]);
    expect(tex.frames.train_car.source).toBe(tex.source[1]);
    expect([tex.frames.train_engine.cutX, tex.frames.train_car.cutX]).toEqual([200, 240]);
  });

  it('a never-list frame is refused even when the index lists it', async () => {
    expect(hdNever('toy_train')).toBe(false);
    expect(hdNever('train_car')).toBe(true);
    expect(hdNever('rail')).toBe(false);
    expect(hdNever('rail_curve')).toBe(true);
    expect(hdNever('wind_grass_3')).toBe(true);
    expect(hdNever('wind_grass_07')).toBe(false);
    expect(hdNever('wind_grass_08')).toBe(false);
    expect(hdNever('wind_grass_09')).toBe(false);
    expect(hdNever('wind_grass_06')).toBe(true);
    expect(hdNever('wind_grass_10')).toBe(true);
    expect(hdNever('tree_oak')).toBe(false);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    await settle();
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    expect([tex.frames.toy_train.sourceIndex, tex.frames.toy_train.cutX]).toEqual([1, 200]);
    expect([tex.frames.rail.sourceIndex, tex.frames.rail.cutX, tex.frames.rail.cutY]).toEqual([1, 2, 210]);
  });

  // sweeps at the given game-clock times (ms)
  async function sweepAt(scene: Phaser.Scene, ...times: number[]): Promise<void> {
    for (const t of times) {
      clock.time = t;
      syncHd(scene, 1.25);
      await settle();
    }
  }

  it('a failed picture is tried again after 30 s and 2 minutes, then given up; the page stays 1x', async () => {
    expect(HD_RETRY_MS).toEqual([30_000, 120_000]);
    missing.add(`/assets/hd/${IMG}`);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    const asks = () => requested.filter((u) => u.endsWith(IMG)).length;
    await sweepAt(scene, 1000, 29_000);
    expect(asks()).toBe(1);
    await sweepAt(scene, 30_000, 31_000);
    expect(asks()).toBe(2);
    await sweepAt(scene, 149_000);
    expect(asks()).toBe(2);
    await sweepAt(scene, 150_000, 151_000, 3_600_000);
    expect(asks()).toBe(3);
    expect(tex.source.length).toBe(1);
    expect(tex.frames.tree_oak.sourceIndex).toBe(0);
    expect(art.bytes.hd).toBe(0);
  });

  it('a picture that fails once attaches on the retry', async () => {
    missing.add(`/assets/hd/${IMG}`);
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    expect(tex.frames.tree_oak.sourceIndex).toBe(0);
    missing.clear();
    await sweepAt(scene, 30_000);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    expect(art.bytes.hd).toBe(600 * 500 * 4);
  });

  it('no index means no set: the index is tried again after 30 s and 2 minutes, then nothing else', async () => {
    index = null;
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    await sweepAt(scene, 1000, 29_000);
    expect(hdRequests()).toEqual(['/assets/hd/index.json']);
    await sweepAt(scene, 30_000, 149_000);
    expect(hdRequests().length).toBe(2);
    await sweepAt(scene, 150_000, 151_000, 3_600_000);
    expect(hdRequests()).toEqual(Array(3).fill('/assets/hd/index.json'));
    expect(tex.source.length).toBe(1);
  });

  it('an index that fails once is found on the retry and the page attaches', async () => {
    const good = index;
    index = null;
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    expect(tex.source.length).toBe(1);
    index = good;
    await sweepAt(scene, 30_000);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
  });

  it('only the world scene parks or unparks: a sweep from Meet, Title or HeroSelect leaves the park state alone', async () => {
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    const sys = (scene as any).sys;
    const oak = () => tex.frames.tree_oak.sourceIndex;
    expect(oak()).toBe(1);
    for (const key of ['Meet', 'Title', 'HeroSelect']) {
      sys.settings.key = key;
      syncHd(scene, 0.85);
      expect(oak()).toBe(1);
    }
    sys.settings.key = 'World';
    syncHd(scene, 0.85);
    expect(oak()).toBe(0);
    sys.settings.key = 'Title';
    syncHd(scene, 1);
    syncHd(scene, 1.25);
    expect(oak()).toBe(0);
    sys.settings.key = 'World';
    syncHd(scene, 1.25);
    expect(oak()).toBe(1);
  });

  it('the packer and the texel tool hold the loader never-list word for word', () => {
    const names = ['rail', 'rail_curve', 'rail_fence', 'railing', 'toy_train', 'toy_trains', 'train_car', 'trainer'];
    names.push('wind_grass', 'wind_grass_3', 'wind_grass_06', 'wind_grass_07', 'wind_grass_08', 'wind_grass_09');
    names.push('wind_grass_10', 'wind_grassy', 'tree_oak', 'grass_tuft');
    const rule = (path: string): string => {
      const m = readFileSync(path, 'utf8').match(/const hdNever = \(n(?:: string)?\)(?:: boolean)? =>\s*([^;]+);/);
      if (!m?.[1]) throw new Error(`no hdNever in ${path}`);
      return m[1].replace(/\s+/g, ' ').trim();
    };
    const loader = rule('src/game/hdAtlas.ts');
    for (const path of ['tools/art/packHd.ts', 'tools/hd/texel.mjs']) {
      expect(rule(path)).toBe(loader);
      const f = new Function('n', `return ${rule(path)};`) as (n: string) => boolean;
      for (const n of names) expect([n, f(n)]).toEqual([n, hdNever(n)]);
    }
  });

  it('a drop below minLines detaches everything and restores after promotion', async () => {
    const canvas = { height: 2160, dataset: { displayResolution: '3840x2160' } };
    const { scene } = fakeScene(canvas);
    const tex = await loadPage(scene);
    await settle();
    const hd = tex.source[1];
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    canvas.height = 1440;
    syncHd(scene, 1.25);
    const oak = tex.frames.tree_oak;
    expect([oak.sourceIndex, oak.source, oak.cutX, oak.cutY]).toEqual([0, tex.source[0], 10, 20]);
    expect(tex.source.length).toBe(1);
    expect(hd.destroyed).toBe(true);
    expect(art.bytes.hd).toBe(0);
    // Return to a stable applied HD buffer and restore the dense page.
    canvas.height = 2160;
    syncHd(scene, 1.25);
    await settle();
    expect(tex.source.length).toBe(2);
    expect(hdRequests().length).toBe(3);
  });

  it('restores dense frames after a smaller window is enlarged again', async () => {
    const canvas = { height: 2160, dataset: { displayResolution: '3840x2160' } };
    const { scene } = fakeScene(canvas);
    const tex = await loadPage(scene);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);

    canvas.height = 1080;
    canvas.dataset.displayResolution = '1920x1080';
    await sweepAt(scene, 1000, 2000);
    expect(tex.frames.tree_oak.sourceIndex).toBe(0);
    expect(art.bytes.hd).toBe(0);

    canvas.height = 2160;
    canvas.dataset.displayResolution = '3840x2160';
    await sweepAt(scene, 3000);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
    expect(hdRequests()).toEqual(['/assets/hd/index.json', `/assets/hd/${IMG}`, `/assets/hd/${IMG}`]);
  });

  it('a boss zoom-out points the frames back at 1x without freeing, and they return when the zoom does', async () => {
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    await settle();
    syncHd(scene, 0.85);
    expect([tex.frames.tree_oak.sourceIndex, tex.frames.tree_oak.cutX]).toEqual([0, 10]);
    expect(tex.source.length).toBe(2);
    expect(art.bytes.hd).toBe(600 * 500 * 4);
    // a zoom drifting about the mark changes nothing: still parked at 1.12, back only above 1.15
    syncHd(scene, 1.12);
    expect(tex.frames.tree_oak.sourceIndex).toBe(0);
    syncHd(scene, 1.25);
    expect([tex.frames.tree_oak.sourceIndex, tex.frames.tree_oak.cutX]).toEqual([1, 2]);
    syncHd(scene, 1.08);
    expect(tex.frames.tree_oak.sourceIndex).toBe(1);
  });

  it('unloading the 1x page frees its HD picture and brings the HD bytes back to 0', async () => {
    const { scene } = fakeScene({ height: 2160 });
    const tex = await loadPage(scene);
    await settle();
    const hd = tex.source[1];
    expect(art.bytes.hd).toBe(600 * 500 * 4);
    unloadAtlas(scene, PAGE, 'other');
    expect(art.bytes.hd).toBe(0);
    expect(art.bytes.other).toBe(0);
    expect(hd.destroyed).toBe(true);
    // loaded again later: attaches again
    const again = await loadPage(scene);
    await settle();
    expect(again.frames.tree_oak.sourceIndex).toBe(1);
    expect(art.bytes.hd).toBe(600 * 500 * 4);
  });

  it('a picture that lands after its page was unloaded is dropped', async () => {
    const { scene } = fakeScene({ height: 2160 });
    loadAtlas(scene, PAGE, 'atlas', 'other');
    // the 1x page goes up, the HD fetch starts, then the page is swept before the HD picture lands
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 0));
      while (uploadsWaiting()) pumpUploads();
      if (requested.some((u) => u.endsWith(IMG))) break;
    }
    unloadAtlas(scene, PAGE, 'other');
    await settle();
    expect(art.bytes.hd).toBe(0);
  });
});
