// Large item icons (tools/art/icons.ts): which texture an icon shows, when the 256 px file is fetched, and that
// repeated setIcon calls on every redraw never swap the picture back and forth.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/game/assetTier.ts', () => ({
  assetTierFor: (game: FakeGame) => game.tier,
}));

const assets = await import('../src/game/assets.ts');
const { art, icon2Waiters, loadIndexes, pumpUploads, wantIcon2 } = assets;
const { icon, iconTarget, setIcon } = await import('../src/game/ui/kit.ts');

const fetched: string[] = [];
const missing = new Set<string>(['fig', 'date', 'nut', 'face_missing']);
/** names whose fetch waits until release(name) */
const held = new Map<string, () => void>();
const holding = new Set<string>();
const release = (name: string) => {
  holding.delete(name);
  held.get(name)?.();
  held.delete(name);
};
let holdManifest = false;
let finishManifest: (() => void) | undefined;
const fetcher = async (url: string) => {
  fetched.push(url);
  if (url.endsWith('/icons/dense/index.json')) {
    if (holdManifest)
      await new Promise<void>((resolve) => {
        finishManifest = resolve;
      });
    return { ok: true, json: async () => ({ px: 384, names: ['apple', 'pear'] }) };
  }
  const name = /icons\/(?:(?:faces|dense|journal)\/)?(\w+)\.webp/.exec(url)?.[1] ?? '';
  if (holding.has(name)) await new Promise<void>((r) => held.set(name, r));
  const dense = url.includes('/icons/dense/');
  const journal = url.includes('/icons/journal/');
  return { ok: !missing.has(name), blob: async () => ({ name, dense, journal }) };
};
vi.stubGlobal('fetch', fetcher);
let closed = 0;
vi.stubGlobal('createImageBitmap', async (blob: { name: string; dense: boolean; journal: boolean }) => {
  if (blob.name === 'face_corrupt') throw new Error('undecodable image');
  return {
    width:
      blob.name === 'face_wrong' || (blob.dense && blob.name === 'pear')
        ? 1
        : blob.dense || blob.journal || blob.name.startsWith('face_')
          ? 384
          : 256,
    height:
      blob.name === 'face_wrong' || (blob.dense && blob.name === 'pear')
        ? 1
        : blob.dense || blob.journal || blob.name.startsWith('face_')
          ? 384
          : 256,
    close() {
      closed++;
    },
  };
});

interface Fake {
  texture: { key: string };
  frame: { name: string };
  width: number;
  height: number;
  scale: number;
  swaps: number;
  active: boolean;
  visible: boolean;
  scene: unknown;
  parentContainer: null;
  setTexture(key: string, frame?: string): Fake;
  setScale(s: number): Fake;
  setDisplaySize(w: number, h: number): Fake;
  setScrollFactor(): Fake;
}
let atEnd: (() => void)[] = [];
interface FakeGame {
  tier: { ready: boolean; tier: 'base' | 'ground' | 'hd'; generation: number };
  textures: {
    exists(key: string): boolean;
    get(key: string): Fake['texture'];
    addImage(key: string): void;
    remove(key: string): void;
  };
  events: { once(ev: string, fn: () => void): void };
  loop: { time: number };
  destroy(): void;
}
function mkGame(): FakeGame {
  const textures = new Map(['items-0', 'ui-2'].map((key) => [key, { key }]));
  const missingTexture = { key: '__MISSING' };
  const onDestroy: (() => void)[] = [];
  return {
    tier: { ready: true, tier: 'base', generation: 1 },
    textures: {
      exists: (key) => textures.has(key),
      get: (key) => textures.get(key) ?? missingTexture,
      addImage: (key) => textures.set(key, { key }),
      remove: (key) => textures.delete(key),
    },
    events: { once: (_ev, fn) => onDestroy.push(fn) },
    loop: { time: 0 },
    destroy() {
      for (const fn of onDestroy.splice(0)) fn();
    },
  };
}
function mkScene(game: FakeGame) {
  const scene = {
    sys: { game: game as FakeGame | null },
    textures: game.textures,
    events: { once: (_ev: string, fn: () => void) => atEnd.push(fn) },
    add: {
      image(_x: number, _y: number, key: string, frame?: string): Fake {
        const img: Fake = {
          texture: { key: '' },
          frame: { name: '' },
          width: 0,
          height: 0,
          scale: 1,
          swaps: -1,
          active: true,
          visible: true,
          scene,
          parentContainer: null,
          setTexture(k, f) {
            this.texture = game.textures.get(k);
            this.frame = { name: f ?? '__BASE' };
            this.width = this.height = k.startsWith('icon2:face_') ? 384 : k.startsWith('icon2:') ? 256 : 96;
            this.swaps++;
            return this;
          },
          setScale(s) {
            this.scale = s;
            return this;
          },
          setDisplaySize(w, h) {
            this.width = w;
            this.height = h;
            return this;
          },
          setScrollFactor() {
            return this;
          },
        };
        return img.setTexture(key, frame);
      },
    },
  };
  return scene;
}
type Sc = Parameters<typeof icon>[0];
const game = mkGame();
const sc = mkScene(game) as unknown as Sc;
const make = (name: string, size: number, s: Sc = sc) => icon(s, name, 0, 0, size) as unknown as Fake;
const set = (img: Fake, name: string, size: number, s: Sc = sc) => setIcon(s, img as never, name, size);
const count = (name: string) => fetched.filter((u) => u.endsWith(`icons/${name}.webp`)).length;
/** End the frame: run the end-of-frame asks, let the fetches settle, then upload everything waiting. */
async function frame(): Promise<void> {
  const fns = atEnd;
  atEnd = [];
  for (const fn of fns) fn();
  await settle();
  for (let i = 0; i < 20; i++) pumpUploads();
}
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.stubGlobal('fetch', fetcher);
  holdManifest = false;
  finishManifest = undefined;
  const names = ['apple', 'pear', 'plum', 'fig', 'kiwi', 'lime', 'date', 'nut', 'figa', 'oak'];
  for (const n of [...names, 'stick']) art.where[n] = 'items-0';
  art.icons2 = new Set(names);
  art.iconsDense = new Set();
  art.iconsJournal = {};
  art.iconsJournalLogical = {};
  art.faces2 = new Set(['face_good', 'face_missing', 'face_wrong', 'face_corrupt', 'face_late', 'face_next']);
  art.facePx = 384;
  for (const name of art.faces2) art.where[name] = 'ui-2';
});

describe('large item icons', () => {
  it('rebinds an icon when an atlas is loaded again under the same key', () => {
    const fresh = mkGame();
    const scene = mkScene(fresh) as unknown as Sc;
    const img = make('apple', 60, scene);
    const retired = img.texture;
    fresh.textures.remove('items-0');
    fresh.textures.addImage('items-0');
    set(img, 'apple', 60, scene);
    expect(img.texture).not.toBe(retired);
    expect(img.texture).toBe(fresh.textures.get('items-0'));
    expect(img.frame.name).toBe('apple');
    fresh.destroy();
  });

  it('keeps dense metadata and pictures off the 1080p path', async () => {
    const fresh = mkGame();
    const scene = mkScene(fresh) as unknown as Sc;
    const indexStart = fetched.length;
    await loadIndexes();
    expect(fetched.slice(indexStart).some((url) => url.endsWith('/icons/dense/index.json'))).toBe(false);
    art.icons2.add('apple');
    art.iconsDense = new Set(['apple']);
    const img = make('apple', 150, scene);
    await frame();
    expect(img.texture.key).toBe('icon2:apple');
    expect(fetched.slice(indexStart).some((url) => url.includes('/icons/dense/'))).toBe(false);
    expect(fetched.slice(indexStart).some((url) => url.endsWith('/icons/apple.webp'))).toBe(true);
    fresh.destroy();
    fetched.length = 0;
  });

  it('does not start a dense picture after the applied tier drops during manifest loading', async () => {
    const fresh = mkGame();
    fresh.tier = { ready: true, tier: 'hd', generation: 2 };
    const scene = mkScene(fresh) as unknown as Sc;
    holdManifest = true;
    const img = make('apple', 150, scene);
    await frame();
    expect(fetched.some((url) => url.endsWith('/icons/dense/index.json'))).toBe(true);
    fresh.tier = { ready: true, tier: 'base', generation: 3 };
    finishManifest?.();
    await frame();
    await frame();
    expect(fetched.some((url) => url.endsWith('/icons/dense/apple.webp'))).toBe(false);
    expect(fetched.some((url) => url.endsWith('/icons/apple.webp'))).toBe(true);
    expect(img.texture.key).toBe('icon2:apple');
    fresh.destroy();
    fetched.length = 0;
  });

  it('replaces a decoded dense picture with the base picture if the tier drops before upload', async () => {
    const fresh = mkGame();
    fresh.tier = { ready: true, tier: 'hd', generation: 2 };
    const scene = mkScene(fresh) as unknown as Sc;
    const img = make('apple', 150, scene);
    const requests = atEnd;
    atEnd = [];
    for (const request of requests) request();
    await settle();
    expect(fetched.some((url) => url.endsWith('/icons/dense/apple.webp'))).toBe(true);
    const before = closed;
    fresh.tier = { ready: true, tier: 'base', generation: 3 };
    pumpUploads();
    await frame();
    await frame();
    expect(closed).toBeGreaterThan(before);
    expect(fetched.some((url) => url.endsWith('/icons/apple.webp'))).toBe(true);
    expect(img.texture.key).toBe('icon2:apple');
    fresh.destroy();
    fetched.length = 0;
  });

  it('loads a dense visible item and falls back to the original when its dense image has the wrong size', async () => {
    const fresh = mkGame();
    fresh.tier = { ready: true, tier: 'hd', generation: 2 };
    const scene = mkScene(fresh) as unknown as Sc;
    art.iconsDense = new Set(['apple', 'pear']);
    const apple = make('apple', 150, scene);
    const pear = make('pear', 150, scene);
    await frame();
    expect(apple.texture.key).toBe('icon2:apple');
    expect(pear.texture.key).toBe('icon2:pear');
    expect(fetched.some((url) => url.endsWith('/icons/dense/apple.webp'))).toBe(true);
    expect(fetched.some((url) => url.endsWith('/icons/apple.webp'))).toBe(false);
    expect(fetched.some((url) => url.endsWith('/icons/dense/pear.webp'))).toBe(true);
    expect(fetched.some((url) => url.endsWith('/icons/pear.webp'))).toBe(true);
    fresh.destroy();
    fetched.length = 0;
  });

  it('loads a large Journal object only when it is visible', async () => {
    const fresh = mkGame();
    const scene = mkScene(fresh) as unknown as Sc;
    art.where.joey = 'objects-4';
    fresh.textures.addImage('objects-4');
    art.iconsJournal = { joey: [384, 384] };
    art.iconsJournalLogical = { joey: [52, 50] };
    const img = make('joey', 240, scene);
    img.visible = false;
    await frame();
    expect(fetched.some((url) => url.endsWith('/icons/journal/joey.webp'))).toBe(false);
    img.visible = true;
    set(img, 'joey', 240, scene);
    await frame();
    expect(img.texture.key).toBe('icon2:joey');
    expect(img.width).toBeCloseTo(240);
    expect(img.height).toBeCloseTo((240 * 50) / 52);
    expect(fetched.some((url) => url.endsWith('/icons/journal/joey.webp'))).toBe(true);
    fresh.destroy();
    fetched.length = 0;
  });

  it('small draws (hotbar, bag) use the atlas frame and fetch nothing', async () => {
    const img = make('apple', 60);
    set(img, 'apple', 76);
    await frame();
    expect(fetched).toEqual([]);
    expect(img.texture.key).toBe('items-0');
    expect(iconTarget(sc, 'apple', 120)).toEqual({ key: 'items-0', frame: 'apple' });
  });

  it('a draw over 120 px fetches its file once and swaps it in, fitted to the same size', async () => {
    const img = make('apple', 240);
    expect(img.texture.key).toBe('items-0');
    set(img, 'apple', 240);
    await frame();
    expect(count('apple')).toBe(1);
    expect(img.texture.key).toBe('icon2:apple');
    expect(img.scale).toBeCloseTo(240 / 256);
    expect(img.swaps).toBe(1);
  });

  it('repeated setIcon calls keep the large picture: no flip back to the atlas frame', async () => {
    const img = make('apple', 240);
    expect(img.texture.key).toBe('icon2:apple');
    for (let i = 0; i < 10; i++) {
      set(img, 'apple', 240);
      await frame();
    }
    expect(img.swaps).toBe(0);
    expect(img.scale).toBeCloseTo(240 / 256);
    // the same item drawn small again goes back to the atlas frame, and its scale follows the 96 px canvas
    set(img, 'apple', 60);
    expect(img.texture.key).toBe('items-0');
    expect(img.scale).toBeCloseTo(60 / 96);
    expect(count('apple')).toBe(1);
  });

  it('a hidden image asks for nothing', async () => {
    const img = make('pear', 240);
    img.visible = false;
    await frame();
    expect(fetched.some((u) => u.includes('pear'))).toBe(false);
  });

  it('a redraw every frame while the file loads keeps one waiter for the image', async () => {
    holding.add('kiwi');
    const img = make('kiwi', 240);
    for (let i = 0; i < 10; i++) {
      set(img, 'kiwi', 240);
      await frame();
    }
    expect(icon2Waiters('kiwi')).toBe(1);
    expect(count('kiwi')).toBe(1);
    release('kiwi');
    await frame();
    expect(img.texture.key).toBe('icon2:kiwi');
    expect(icon2Waiters('kiwi')).toBe(0);
  });

  it('a file that lands after the image moved on to another large item is not swapped in', async () => {
    holding.add('plum');
    const img = make('plum', 240);
    await frame();
    expect(icon2Waiters('plum')).toBe(1);
    set(img, 'pear', 240);
    // the old waiter goes as soon as the image moves on
    expect(icon2Waiters('plum')).toBe(0);
    release('plum');
    await frame();
    await frame();
    expect(count('plum')).toBe(1);
    expect(img.texture.key).toBe('icon2:pear');
    // atlas plum, atlas pear, large pear: the plum file never showed
    expect(img.swaps).toBe(2);
  });

  it('a destroyed scene that asked first does not stop the file reaching the live ones', async () => {
    holding.add('lime');
    const dead = mkScene(game);
    const live = mkScene(game);
    const a = make('lime', 240, dead as unknown as Sc);
    const b = make('lime', 240, live as unknown as Sc);
    await frame();
    a.active = false;
    dead.sys.game = null;
    release('lime');
    await frame();
    expect(a.texture.key).toBe('items-0');
    expect(b.texture.key).toBe('icon2:lime');
    // the word card asks with no image of its own
    const seen: string[] = [];
    expect(wantIcon2(live as unknown as Sc, 'lime', (k) => seen.push(k))).toBe('icon2:lime');
  });

  it('a texture already there closes the spare bitmap', async () => {
    holding.add('oak');
    expect(wantIcon2(sc, 'oak')).toBeNull();
    release('oak');
    await settle();
    game.textures.addImage('icon2:oak');
    const before = closed;
    const bytes = art.bytes.other;
    for (let i = 0; i < 20; i++) pumpUploads();
    expect(closed).toBe(before + 1);
    expect(art.bytes.other).toBe(bytes);
    expect(wantIcon2(sc, 'oak')).toBe('icon2:oak');
  });

  it('a destroyed game leaves nothing behind: a second game loads its own icons', async () => {
    const g1 = mkGame();
    const s1 = mkScene(g1) as unknown as Sc;
    const img = make('figa', 240, s1);
    await frame();
    expect(img.texture.key).toBe('icon2:figa');
    const bytes = art.bytes.other - 256 * 256 * 4;
    holding.add('apple');
    make('apple', 240, s1);
    const ask = atEnd;
    atEnd = [];
    for (const fn of ask) fn();
    g1.destroy();
    expect(art.bytes.other).toBe(bytes);
    // the upload that was in flight closes its bitmap and adds nothing
    const before = closed;
    release('apple');
    await settle();
    for (let i = 0; i < 20; i++) pumpUploads();
    expect(closed).toBe(before + 1);
    const g2 = mkGame();
    const s2 = mkScene(g2) as unknown as Sc;
    const again = make('figa', 240, s2);
    await frame();
    expect(count('figa')).toBe(2);
    expect(again.texture.key).toBe('icon2:figa');
  });

  it('a missing file leaves the atlas frame, then is asked for again after 30 s, three times in all', async () => {
    const g = mkGame();
    const s = mkScene(g) as unknown as Sc;
    const img = make('fig', 240, s);
    await frame();
    set(img, 'fig', 240, s);
    await frame();
    expect(count('fig')).toBe(1);
    expect(img.texture.key).toBe('items-0');
    g.loop.time = 29_000;
    set(img, 'fig', 240, s);
    await frame();
    expect(count('fig')).toBe(1);
    for (let i = 1; i <= 4; i++) {
      g.loop.time += 31_000;
      set(img, 'fig', 240, s);
      await frame();
    }
    expect(count('fig')).toBe(3);
    expect(img.texture.key).toBe('items-0');
  });

  it('a file that failed once loads on the retry', async () => {
    const g = mkGame();
    const s = mkScene(g) as unknown as Sc;
    const img = make('date', 240, s);
    await frame();
    expect(img.texture.key).toBe('items-0');
    missing.delete('date');
    g.loop.time = 30_000;
    set(img, 'date', 240, s);
    await frame();
    expect(count('date')).toBe(2);
    expect(img.texture.key).toBe('icon2:date');
  });
});

describe('large face stickers', () => {
  it('rebinds a small static portrait after loading, and ignores the face the card used to show', async () => {
    const g = mkGame();
    const scene = mkScene(g) as unknown as Sc;
    const original = art.atlas.frames.ui;
    art.atlas.frames.ui = { face_a: [96, 96], face_b: [96, 96] };
    const finish = new Map<string, () => void>();
    const load = vi.spyOn(assets, 'loadUiFrame').mockImplementation(
      (_scene, name) =>
        new Promise<boolean>((resolve) => {
          finish.set(name, () => {
            const page = assets.uiPage(name)!;
            g.textures.addImage(page);
            art.where[name] = page;
            resolve(true);
          });
        }),
    );
    try {
      const img = make('face_a', 36, scene);
      await frame();
      set(img, 'face_b', 36, scene);
      await frame();
      finish.get('face_b')!();
      await frame();
      expect(img.frame.name).toBe('face_b');
      finish.get('face_a')!();
      await frame();
      expect(img.frame.name).toBe('face_b');
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      load.mockRestore();
      if (original) art.atlas.frames.ui = original;
      else delete art.atlas.frames.ui;
      delete art.where.face_a;
      delete art.where.face_b;
    }
  });

  it('loads an on-screen card from the face directory and fits the original square', async () => {
    const g = mkGame();
    const scene = mkScene(g) as unknown as Sc;
    const img = make('face_good', 150, scene);
    expect(img.texture.key).toBe('ui-2');
    await frame();
    expect(fetched.some((url) => url.endsWith('/icons/faces/face_good.webp'))).toBe(true);
    expect(img.texture.key).toBe('icon2:face_good');
    expect(img.scale).toBeCloseTo(150 / 384);
    set(img, 'face_good', 80, scene);
    expect(img.texture.key).toBe('ui-2');
  });

  it('keeps the original when a face is absent or has the wrong dimensions', async () => {
    const g = mkGame();
    const scene = mkScene(g) as unknown as Sc;
    const absent = make('face_missing', 150, scene);
    const bad = make('face_wrong', 150, scene);
    const corrupt = make('face_corrupt', 150, scene);
    const before = closed;
    await frame();
    expect(absent.texture.key).toBe('ui-2');
    expect(bad.texture.key).toBe('ui-2');
    expect(corrupt.texture.key).toBe('ui-2');
    expect(closed).toBe(before + 1);
  });

  it('does not put a delayed face onto a card that has changed character', async () => {
    const g = mkGame();
    const scene = mkScene(g) as unknown as Sc;
    holding.add('face_late');
    const img = make('face_late', 150, scene);
    await frame();
    set(img, 'face_next', 150, scene);
    release('face_late');
    await frame();
    await frame();
    expect(img.texture.key).toBe('icon2:face_next');
  });

  it('ignores a malformed face manifest during startup', async () => {
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: url.endsWith('/icons/faces/index.json'),
      json: async () => ({ px: 1, names: 'invalid' }),
    }));
    await loadIndexes();
    expect(art.faces2.size).toBe(0);
    expect(art.facePx).toBe(0);
  });
});
