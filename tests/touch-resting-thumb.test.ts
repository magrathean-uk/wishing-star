// An iPad is held with the hands: a thumb resting on the left edge must not take the walking stick.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

const state = vi.hoisted(() => ({
  touch: { device: true, shown: true, lowerCompass: false, rowBottom: 0 },
  words: [] as { s: string; y: number }[],
  rects: [] as [number, number, number, number][],
}));
vi.mock('phaser', () => {
  class Graphics {
    clear() {
      return this;
    }
  }
  return { default: { GameObjects: { Graphics, Text: class {}, Container: class {} } } };
});
vi.mock('../src/game/viewMode.ts', async (original) => ({
  ...(await original<typeof import('../src/game/viewMode.ts')>()),
  threeView: true,
}));
vi.mock('zzfx', () => ({ ZZFX: { buildSamples: () => new Float32Array([0]), sampleRate: 8000 } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: { wake: () => undefined } }));
vi.mock('../src/game/input.ts', () => ({ touchState: state.touch }));
vi.mock('../src/game/ui/kit.ts', () => {
  const words = (_s: unknown, _x: number, y: number, s: string) => {
    const t: any = { s, y, text: s };
    state.words.push(t);
    t.setOrigin = t.setVisible = t.setColor = () => t;
    t.setY = (v: number) => {
      t.y = v;
      return t;
    };
    t.setText = (v: string) => {
      t.s = t.text = v;
      return t;
    };
    return t;
  };
  return {
    drawn: { on: false, boxes: new WeakMap() },
    W: 1920,
    H: 1080,
    INK: '',
    SOFT: '',
    panel: vi.fn(),
    text: words,
    title: words,
  };
});
vi.mock('../src/game/ui/menus/map.ts', () => ({ MapMenu: class {} }));
vi.mock('../src/game/ui/menus/pause.ts', () => ({ PauseMenu: class {} }));
vi.mock('../src/game/ui/slots.ts', () => ({ openSlotsPanel: () => null }));
vi.mock('../src/game/app.ts', async () => ({
  app: { content: { strings: (await import('../src/data/strings.ts')).strings } },
}));
vi.mock('../src/game/net.ts', () => ({
  net: { on: true, id: '', players: [{ id: 'hero', label: 'Hero' }] },
  movedOn: () => false,
  showCredit: () => false,
  isOpenPlayer: () => false,
}));
vi.mock('../src/game/save.ts', () => ({ carryOnNext: () => undefined }));

class Bus {
  list = new Map<string, ((e: any) => void)[]>();
  addEventListener(n: string, f: (e: any) => void) {
    this.list.set(n, [...(this.list.get(n) ?? []), f]);
  }
  removeEventListener(n: string, f: (e: any) => void) {
    this.list.set(
      n,
      (this.list.get(n) ?? []).filter((x) => x !== f),
    );
  }
  on = this.addEventListener;
  once = this.addEventListener;
  off = this.removeEventListener;
  emit(n: string, e?: unknown) {
    for (const f of [...(this.list.get(n) ?? [])]) f(e);
  }
}
class El extends Bus {
  id = '';
  hidden = false;
  inert = false;
  dataset: Record<string, string> = {};
  style = { setProperty: () => undefined };
  children: El[] = [];
  lastChild = { textContent: '' };
  names = new Set<string>();
  classList = {
    add: (c: string) => this.names.add(c),
    remove: (c: string) => this.names.delete(c),
    contains: (c: string) => this.names.has(c),
    toggle: (c: string, on: boolean) => (on ? this.names.add(c) : this.names.delete(c)),
  };
  appendChild(e: El) {
    this.children.push(e);
    return e;
  }
  remove() {}
  setAttribute() {}
  querySelectorAll(): El[] {
    return [];
  }
  contains(e: El) {
    return this.children.includes(e);
  }
  closest() {
    return null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 41, right: 1180, bottom: 705, width: 1180, height: 664 };
  }
}
afterEach(() => vi.unstubAllGlobals());

describe('walking with a finger resting on the left half', () => {
  let win: any;
  let canvas: El;
  let stick: any;
  let walked: ReturnType<typeof vi.fn>;
  beforeEach(async () => {
    state.touch.shown = false;
    win = Object.assign(new Bus(), { innerWidth: 1180, innerHeight: 746, dispatchEvent: () => true });
    vi.stubGlobal('window', win);
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('navigator', { maxTouchPoints: 5 });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }));
    vi.stubGlobal('getComputedStyle', () => ({}));
    vi.stubGlobal('HTMLInputElement', class {});
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
      },
    );
    vi.stubGlobal('document', {
      body: new El(),
      head: new El(),
      documentElement: new El(),
      hidden: false,
      createElement: () => new El(),
      getElementById: () => null,
      addEventListener: () => undefined,
    });
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    Object.assign(g.rt, { mode: 'play', talk: null, cut: null, card: null, mini: null });
    canvas = new El();
    const ui = {
      sys: { isActive: () => true },
      children: { list: [] },
      overlay: null,
      hintKey: '',
      eatLabel: '',
      askWord: '',
      focus: () => '',
      hudTap: () => '',
    };
    const game: any = {
      canvas,
      registry: { get: (k: string) => (k === 'game' ? g : undefined) },
      events: new Bus(),
      loop: { sleep: vi.fn(), wake: vi.fn() },
      scale: { on: () => undefined, off: () => undefined, fullscreen: { available: false } },
      textures: { getTextureKeys: () => [] },
      scene: { getScene: (n: string) => (n === 'UI' ? ui : null) },
    };
    vi.resetModules();
    const touch = await import('../src/game/touch.ts');
    const { WalkingStick } = await import('../src/game/three/gesture.ts');
    touch.installTouch(game, true, {});
    stick = new WalkingStick();
    walked = vi.fn(() => false);
    touch.setWorldGesture({ enabled: () => true, orbit: () => undefined, thumb: stick, tap: walked as never });
  });
  let now = 0;
  const p = (type: string, pointerId: number, clientX: number, clientY: number) =>
    win.emit(type, {
      type,
      target: canvas,
      clientX,
      clientY,
      pointerId,
      pointerType: 'touch',
      timeStamp: (now += 50),
      preventDefault() {},
      stopPropagation() {},
    });
  const heading = () => {
    const i = { mx: 0, my: 0 };
    stick.apply(i);
    return i;
  };

  it('control: one thumb walks, one tap picks the ground', () => {
    p('pointerdown', 1, 300, 500);
    p('pointermove', 1, 360, 500);
    expect(heading().mx).toBeGreaterThan(0.5);
    p('pointerup', 1, 360, 500);
    p('pointerdown', 2, 300, 400);
    p('pointerup', 2, 300, 400);
    expect(walked).toHaveBeenCalledTimes(1);
  });
  it('a still finger on the left edge must not stop the walking thumb', () => {
    p('pointerdown', 1, 12, 600); // the hand that holds the iPad, not moving
    p('pointerdown', 2, 300, 500);
    p('pointermove', 2, 360, 500);
    expect(heading().mx).toBeGreaterThan(0.5);
  });
  it('with that finger down, a tap on the ground on the left must still walk there', () => {
    p('pointerdown', 1, 12, 600);
    p('pointerdown', 2, 300, 400);
    p('pointerup', 2, 300, 400);
    expect(walked).toHaveBeenCalledTimes(1);
  });
});
