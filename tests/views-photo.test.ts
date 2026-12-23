import { afterEach, expect, it, vi } from 'vitest';
import type { Game } from '../src/core/types.ts';
import type { Stage } from '../src/game/three/stage.ts';

vi.mock('../src/game/puppet.ts', () => ({ prefersLessMotion: () => false }));
vi.mock('../src/game/input.ts', () => ({ touchState: { shown: false } }));
vi.mock('../src/game/three/terrain.ts', () => ({
  Surfaces: { preload: () => new Promise(() => undefined) },
}));
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    domElement: Element;
    shadowMap = {};
    info = {};
    extensions = { has: () => false };
    constructor() {
      this.domElement = page.scene;
    }
    getContext() {
      return { isContextLost: () => false };
    }
    setSize(width: number, height: number) {
      Object.assign(this.domElement, { width, height });
    }
  },
}));

class Element extends EventTarget {
  width = 300;
  height = 150;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  parentElement?: Element;
  parts = new Map<string, Element>();
  setAttribute() {}
  appendChild() {}
  focus() {}
  remove() {}
  querySelector(name: string) {
    if (!this.parts.has(name)) this.parts.set(name, new Element());
    return this.parts.get(name)!;
  }
  getBoundingClientRect() {
    return { x: 0, y: 0, width: 1920, height: 1080 };
  }
}
const page = { scene: new Element() };
class SilentObserver {
  observe() {}
  disconnect() {}
}

afterEach(() => vi.unstubAllGlobals());

it('draws an open photo again after the frame budget resizes the scene, until it closes', async () => {
  const doc = Object.assign(new EventTarget(), {
    documentElement: new Element(),
    body: new Element(),
    createElement: () => new Element(),
    querySelector: () => page.scene,
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { clearTimeout, setTimeout }));
  vi.stubGlobal('navigator', { maxTouchPoints: 0, hardwareConcurrency: 8 });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('ResizeObserver', SilentObserver);
  const { Screen } = await import('../src/game/three/screen.ts');
  const { PhotoMode } = await import('../src/game/three/photo.ts');
  const hud = new Element();
  hud.parentElement = new Element();
  const screen = new Screen(hud as unknown as HTMLCanvasElement);
  expect(page.scene.width).toBe(1920);

  const still = vi.fn();
  const world = { frame: () => ({ x: 0, y: 0, z: 0, width: 20, yaw: 0, pitch: 45 }), still };
  const photo = new PhotoMode(world as unknown as Stage, {} as Game, hud as unknown as HTMLCanvasElement, () => {});
  photo.update(0.016);
  photo.update(0.016);
  expect(still).toHaveBeenCalledTimes(1);

  screen.adjust(-1);
  expect(page.scene.width).toBe(1600);
  photo.update(0.016);
  photo.update(0.016);
  expect(still).toHaveBeenCalledTimes(2);

  photo.dispose();
  screen.adjust(1);
  photo.update(0.016);
  expect(still).toHaveBeenCalledTimes(2);
});
