import type Phaser from 'phaser';
import { afterEach, describe, expect, it, vi } from 'vitest';

const pages = vi.hoisted(() => ({ online: false, loaded: new Set<string>(), asked: [] as string[] }));

vi.mock('../src/game/assets.ts', () => {
  const figure = { tall: 2, w: 100, h: 100, footY: 90, px: 100, clips: { idle: { down: ['idle'] } } };
  return {
    art: {
      chars: { sets: { small: { group: 'small', ...figure }, large: { group: 'large', ...figure } } },
      portraits: { sets: {}, menu: { small: { page: 'small_menu-0', ...figure } } },
    },
    charPage: (_scene: unknown, id: string) => id,
    pinChar: (id: string) => id,
    unpinChar: () => undefined,
    wantChar: () => true,
    wantPortrait: () => null,
    pinPortrait: () => undefined,
    unpinPortrait: () => undefined,
    syncPortraitDensity: () => undefined,
    isLoaded: (page: string) => pages.loaded.has(page),
    unloadAtlas: (_scene: unknown, page: string) => pages.loaded.delete(page),
    loadAtlas: (_s: unknown, page: string, _d: string, _k: string, done?: () => void, failed?: () => void) => {
      pages.asked.push(page);
      if (!pages.online) return failed?.();
      pages.loaded.add(page);
      done?.();
    },
  };
});

const { Puppet } = await import('../src/game/puppet.ts');

/** A sheet of 200 logical pixels. The frame is its lower right quarter, with a head 40 wide near the top. */
function sheet(scale: number) {
  return {
    width: 200 * scale,
    solid: (x: number, y: number) => {
      const inside = x >= 130 * scale && x < 170 * scale && y >= 110 * scale && y < 130 * scale;
      return inside ? 255 : 0;
    },
  };
}

class Picture {
  x = 0;
  y = 0;
  scaleX = 1;
  scaleY = 1;
  angle = 0;
  depth = 0;
  visible = true;
  flipX = false;
  originX = 0.5;
  originY = 0.5;
  width = 100;
  height = 100;
  texture = { key: '' };
  frame = this.cut('', '');
  private cut(key: string, name: string) {
    return {
      name,
      texture: { key },
      source: { width: 200, image: sheet(key === 'large' ? 2 : 1) },
      cutX: 100,
      cutY: 100,
      cutWidth: 100,
      cutHeight: 100,
      realWidth: 100,
      realHeight: 100,
      x: 0,
      y: 0,
    };
  }
  setTexture(key: string, name = '') {
    this.texture = { key };
    this.frame = this.cut(key, name);
    return this;
  }
  setOrigin(x: number, y: number) {
    this.originX = x;
    this.originY = y;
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
  setVisible(visible: boolean) {
    this.visible = visible;
    return this;
  }
  setAngle(angle: number) {
    this.angle = angle;
    return this;
  }
  setAlpha() {
    return this;
  }
  setDepth() {
    return this;
  }
  setFlipX() {
    return this;
  }
  setCrop() {
    return this;
  }
  setTint() {
    return this;
  }
  setTintMode() {
    return this;
  }
  clearTint() {
    return this;
  }
  setScrollFactor() {
    return this;
  }
  destroy() {}
}

function setup() {
  const pictures: Picture[] = [];
  const add = () => {
    const picture = new Picture();
    pictures.push(picture);
    return picture;
  };
  const scene = { g: {}, textures: { exists: () => true }, add: { image: add, sprite: add } };
  return { scene: scene as unknown as Phaser.Scene, pictures };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('classic character art', () => {
  it('puts the helmet in the same place on the ordinary and the 2x sheet', () => {
    let pixels = new Uint8ClampedArray();
    const context = {
      canvas: { width: 0, height: 0 },
      clearRect() {},
      drawImage(img: ReturnType<typeof sheet>, sx: number, sy: number, sw: number, sh: number, ...to: number[]) {
        const [, , w, h] = to as [number, number, number, number];
        pixels = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++)
            pixels[(y * w + x) * 4 + 3] = img.solid(sx + ((x + 0.5) * sw) / w, sy + ((y + 0.5) * sh) / h);
      },
      getImageData: () => ({ data: pixels }),
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    const helmet = (id: string) => {
      const { scene, pictures } = setup();
      const puppet = new Puppet(scene, id, 2);
      puppet.setPos(100, 200);
      puppet.update(0.2);
      puppet.setHat({ key: 'hat' });
      puppet.setPos(100, 200);
      puppet.update(0.02);
      const { visible, x, y, scaleX } = pictures[2]!;
      return { visible, x, y, scaleX };
    };
    const small = helmet('small');
    expect(small.visible).toBe(true);
    expect(helmet('large')).toEqual(small);
  });

  it('asks for a failed menu figure again after a wait, not on every frame', () => {
    let now = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { scene } = setup();
    const puppet = new Puppet(scene, 'small', 2, true, 'menu');
    const frames = () => {
      for (let i = 0; i < 5; i++) puppet.update(0.02);
    };
    frames();
    expect(pages.asked).toHaveLength(1);
    expect(puppet.sprite.texture.key).toBe('small');
    now += 5000;
    frames();
    expect(pages.asked).toHaveLength(2);
    now += 5000;
    frames();
    expect(pages.asked).toHaveLength(2);
    now += 5000;
    pages.online = true;
    frames();
    expect(pages.asked).toHaveLength(3);
    expect(puppet.sprite.texture.key).toBe('small_menu-0');
    puppet.destroy();
  });
});
