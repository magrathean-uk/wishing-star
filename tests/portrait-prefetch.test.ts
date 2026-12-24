import type Phaser from 'phaser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PortraitPrefetch } from '../src/game/portraitPrefetch.ts';

const data = vi.hoisted(() => ({
  loaded: new Set<string>(),
  requests: [] as string[],
  pins: new Map<string, number>(),
  dense: [] as { page: string; visible: boolean }[],
}));
vi.mock('../src/game/assets.ts', () => {
  const sets = Object.fromEntries(
    ['rex', 'other'].map((id) => [
      id,
      {
        group: id,
        tall: 2,
        w: 100,
        h: 100,
        footY: 90,
        px: 100,
        clips: { idle: { down: [id + '/idle'] }, talk: { down: [id + '/talk1', id + '/talk2'] } },
      },
    ]),
  );
  return {
    art: {
      chars: { groups: {}, sets },
      portraits: {
        sets: Object.fromEntries(Object.entries(sets).map(([id, def]) => [id, { ...def, page: id + '-portrait' }])),
      },
    },
    charPage: () => 'world',
    pinChar: (id: string) => id,
    unpinChar: () => undefined,
    wantChar: () => true,
    wantPortrait: (_scene: unknown, id: string) => {
      data.requests.push(id);
      return data.loaded.has(id + '-portrait') ? id + '-portrait' : null;
    },
    pinPortrait: (page: string) => data.pins.set(page, (data.pins.get(page) ?? 0) + 1),
    unpinPortrait: (page: string) => data.pins.set(page, (data.pins.get(page) ?? 0) - 1),
    syncPortraitDensity: (_scene: unknown, page: string, _owner: unknown, visible: boolean) =>
      data.dense.push({ page, visible }),
    isLoaded: (page: string) => data.loaded.has(page),
    loadAtlas: () => undefined,
    unloadAtlas: () => undefined,
  };
});
const { Puppet } = await import('../src/game/puppet.ts');

class Picture {
  x = 0;
  y = 0;
  scaleX = 1;
  scaleY = 1;
  angle = 0;
  visible = true;
  texture = { key: '__DEFAULT' };
  frame = { name: '', texture: this.texture, realWidth: 100, realHeight: 100 };
  setTexture(key: string, name = '') {
    this.texture = { key };
    this.frame = { ...this.frame, name, texture: this.texture };
    return this;
  }
  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  setScale(x: number, y = x) {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }
  setAngle(a: number) {
    this.angle = a;
    return this;
  }
  setVisible(v: boolean) {
    this.visible = v;
    return this;
  }
}
for (const method of [
  'setOrigin',
  'setDepth',
  'setAlpha',
  'setFlipX',
  'setCrop',
  'setTint',
  'setTintMode',
  'clearTint',
  'setScrollFactor',
  'destroy',
]) {
  (Picture.prototype as unknown as Record<string, () => unknown>)[method] = function (this: unknown) {
    return this;
  };
}

const graphic = {
  fillStyle() {
    return this;
  },
  fillEllipse() {
    return this;
  },
  generateTexture() {
    return this;
  },
  destroy() {},
};
const scene = {
  sys: { game: { canvas: { height: 1080 } } },
  g: { s: { opts: {} } },
  textures: { exists: (key: string) => key === 'world' || key === 'fx_shadow' || data.loaded.has(key) },
  make: { graphics: () => graphic },
  add: { image: () => new Picture(), sprite: () => new Picture() },
} as unknown as Phaser.Scene;

afterEach(() => {
  data.loaded.clear();
  data.requests.length = 0;
  data.pins.clear();
  data.dense.length = 0;
  vi.restoreAllMocks();
});

describe('dialogue portrait lifecycle', () => {
  it('uses animated world art until loaded and releases hidden portrait ownership', () => {
    const p = new Puppet(scene, 'rex', 2, true, true);
    const talk = { who: 'rex', text: 'A long enough line', shown: 5 };
    p.playDialogue('idle', 'down', talk, 'rex');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('world');
    expect(p.sprite.frame.name).toContain('talk');
    data.loaded.add('rex-portrait');
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('rex-portrait');
    expect(data.pins.get('rex-portrait')).toBe(1);

    p.setVisible(false);
    expect(data.pins.get('rex-portrait')).toBe(0);
    expect(data.dense.at(-1)).toEqual({ page: 'rex-portrait', visible: false });
    const requests = data.requests.length;
    p.update(1 / 60);
    p.update(1 / 60);
    expect(data.requests).toHaveLength(requests);

    p.setVisible(true);
    p.update(1 / 60);
    expect(p.sprite.texture.key).toBe('rex-portrait');
    expect(data.pins.get('rex-portrait')).toBe(1);
    p.destroy();
    expect(data.pins.get('rex-portrait')).toBe(0);
  });

  it('does not hold the previous speaker after a replacement', () => {
    data.loaded.add('rex-portrait');
    data.loaded.add('other-portrait');
    const old = new Puppet(scene, 'rex', 2, true, true);
    old.update(1 / 60);
    old.destroy();
    const next = new Puppet(scene, 'other', 2, true, true);
    next.update(1 / 60);
    expect(data.pins.get('rex-portrait')).toBe(0);
    expect(data.pins.get('other-portrait')).toBe(1);
    next.destroy();
  });
});

describe('idle portrait hint', () => {
  it('keeps one request, cancels stale generations and does not restart completed hints', async () => {
    const pending = new Map<string, { resolve: () => void; cancel: ReturnType<typeof vi.fn> }>();
    const request = vi.fn((id: string) => {
      let resolve!: () => void;
      const promise = new Promise<void>((done) => {
        resolve = done;
      });
      const cancel = vi.fn();
      pending.set(id, { resolve, cancel });
      return { promise, cancel };
    });
    const hint = new PortraitPrefetch(request);
    hint.hint('rex', true);
    hint.hint('rex', true);
    expect(request).toHaveBeenCalledTimes(1);
    hint.hint('other', true);
    expect(pending.get('rex')!.cancel).toHaveBeenCalledOnce();
    pending.get('rex')!.resolve();
    await Promise.resolve();
    hint.hint('other', false);
    expect(pending.get('other')!.cancel).toHaveBeenCalledOnce();
    hint.hint('rex', true);
    pending.get('rex')!.resolve();
    await Promise.resolve();
    hint.hint('rex', true);
    expect(request).toHaveBeenCalledTimes(3);
    hint.cancel();
  });
});
