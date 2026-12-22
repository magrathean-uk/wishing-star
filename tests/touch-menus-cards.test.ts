// The two cards that stop the game on a touch screen: "Your game moved on" must close with a tap or the big button,
// and "Turn the screen" must go, and wake the game, once the screen is turned. The page is a small stand-in.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { strings } from '../src/data/strings.ts';

const state = vi.hoisted(() => ({
  three: false,
  touch: { device: false, shown: false, lowerCompass: false, rowBottom: 0 },
  words: [] as string[],
  carryOn: vi.fn(),
}));

vi.mock('phaser', () => {
  class Graphics {
    clear() {
      return this;
    }
  }
  return { default: { GameObjects: { Graphics, Text: class {}, Container: class {} } } };
});
vi.mock('../src/game/viewMode.ts', async (original) => {
  const real = await original<typeof import('../src/game/viewMode.ts')>();
  return {
    ...real,
    get threeView() {
      return state.three;
    },
  };
});
vi.mock('../src/game/audio.ts', () => ({ Sound: { wake: () => undefined } }));
vi.mock('../src/game/input.ts', () => ({ touchState: state.touch }));
vi.mock('../src/game/ui/kit.ts', () => {
  const words = (_scene: unknown, _x: number, _y: number, line: string) => {
    state.words.push(line);
    return { setOrigin: () => ({}) };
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
vi.mock('../src/game/net.ts', () => ({ net: { on: true }, movedOn: () => true, showCredit: () => false }));
vi.mock('../src/game/save.ts', () => ({ carryOnNext: state.carryOn }));

/** Listeners by name: enough of a window, a canvas or a Phaser emitter for these tests. */
class Bus {
  private list = new Map<string, ((e: any) => void)[]>();
  addEventListener(name: string, f: (e: any) => void): void {
    this.list.set(name, [...(this.list.get(name) ?? []), f]);
  }
  removeEventListener(name: string, f: (e: any) => void): void {
    this.list.set(
      name,
      (this.list.get(name) ?? []).filter((x) => x !== f),
    );
  }
  on(name: string, f: (e: any) => void): void {
    this.addEventListener(name, f);
  }
  once(name: string, f: (e: any) => void): void {
    this.addEventListener(name, f);
  }
  off(name: string, f: (e: any) => void): void {
    this.removeEventListener(name, f);
  }
  emit(name: string, e?: unknown): void {
    for (const f of [...(this.list.get(name) ?? [])]) f(e);
  }
}

/** A page element with the parts the touch layer uses. */
class El extends Bus {
  id = '';
  textContent = '';
  innerHTML = '';
  hidden = false;
  inert = false;
  offsetWidth = 0;
  dataset: Record<string, string> = {};
  style = { setProperty: () => undefined };
  children: El[] = [];
  lastChild = { textContent: '' };
  private classes = new Set<string>();
  classList = {
    add: (c: string) => this.classes.add(c),
    remove: (c: string) => this.classes.delete(c),
    contains: (c: string) => this.classes.has(c),
    toggle: (c: string, on: boolean) => (on ? this.classes.add(c) : this.classes.delete(c)),
  };
  set className(names: string) {
    this.classes.clear();
    for (const c of names.split(' ')) this.classes.add(c);
  }
  appendChild(e: El): El {
    this.children.push(e);
    return e;
  }
  remove(): void {}
  setAttribute(): void {}
  querySelectorAll(): El[] {
    return [];
  }
  contains(e: El): boolean {
    return this.children.includes(e);
  }
  closest(what: string): El | null {
    if (what === '[data-key]') return this.dataset.key ? this : null;
    return what === `#${this.id}` ? this : null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 1920, bottom: 1080, width: 1920, height: 1080 };
  }
}

/** The page and the game with the touch layer installed. `mouse`: the device also has a fine pointer. */
async function boot(mouse: boolean) {
  const win = new Bus();
  const reload = vi.fn();
  const keys: string[] = [];
  const page = Object.assign(win, {
    innerWidth: 1920,
    innerHeight: 1080,
    location: { reload },
    dispatchEvent: (e: { type: string }) => win.emit(e.type, e),
  });
  win.on('keydown', (e) => keys.push(e.code));
  const body = new El();
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('navigator', { maxTouchPoints: 5 });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' || mouse }));
  vi.stubGlobal('getComputedStyle', () => ({}));
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'KeyboardEvent',
    class {
      type: string;
      code: string;
      isTrusted = false;
      constructor(type: string, init: { code: string }) {
        this.type = type;
        this.code = init.code;
      }
      preventDefault() {}
    },
  );
  const doc = {
    body,
    head: new El(),
    documentElement: new El(),
    hidden: false,
    createElement: () => new El(),
    getElementById: () => null,
    addEventListener: () => undefined,
  };
  vi.stubGlobal('document', doc);

  const g = newGame(content, { seed: 7, hero: 'ellie' });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, card: null, mini: null, hurtT: 0, mobs: [] });
  const values = new Map<string, unknown>([['game', g]]);
  const registry = {
    get: (k: string) => values.get(k),
    set: (k: string, v: unknown) => values.set(k, v),
    remove: (k: string) => values.delete(k),
  };
  const canvas = new El();
  const paused = new Set<string>();
  const graphics: any = { fillStyle: () => graphics, fillRect: () => graphics };
  const container: any = { setDepth: () => container, add: () => container };
  const game: any = {
    canvas,
    registry,
    events: new Bus(),
    loop: { sleep: vi.fn(), wake: vi.fn() },
    scale: { on: () => undefined, off: () => undefined, fullscreen: { available: false }, isFullscreen: false },
    textures: { getTextureKeys: () => [] },
  };
  const ui = {
    game,
    registry,
    events: new Bus(),
    sys: { isActive: () => !paused.has('UI') },
    scene: { isActive: (name: string) => !paused.has(name), pause: (name = 'UI') => paused.add(name) },
    scale: { height: 1080 },
    add: { container: () => container, graphics: () => graphics },
    children: { list: [] },
    overlay: null,
    hintKey: '',
    eatLabel: '',
    askWord: '',
    focus: () => '',
    hudTap: () => '',
  };
  game.scene = { getScene: (name: string) => (name === 'UI' ? ui : null) };

  vi.resetModules();
  const { installTouch } = await import('../src/game/touch.ts');
  const { creditInPlay } = await import('../src/game/ui/players.ts');
  installTouch(game, state.three);
  const root = body.children.find((e) => e.id === 'touch')!;
  const button = (key: string) => root.children.find((e) => e.dataset.key === key)!;
  let now = 0;
  const pointer = (type: string, target: El, x: number, y: number) => {
    now += 100;
    let stopped = false;
    const e = {
      type,
      target,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'touch',
      timeStamp: now,
      preventDefault: () => undefined,
      stopPropagation: () => {
        stopped = true;
      },
    };
    win.emit(type, e);
    // the touch layer listens on the window first; the canvas hears only what it lets through
    if (!stopped) target.emit(type, e);
  };
  return {
    game,
    keys,
    paused,
    reload,
    button,
    turnCard: () => body.children.find((e) => e.id === 'touch-card')!.classList.contains('on'),
    showMovedCard: () => {
      creditInPlay(game);
      ui.events.emit('create');
      ui.events.emit('postupdate');
      for (let i = 0; i < 6; i++) game.events.emit('poststep');
    },
    tap: (target: El = canvas, x = 1200, y = 500) => {
      pointer('pointerdown', target, x, y);
      pointer('pointerup', target, x, y);
    },
    size: (w: number, h: number) => {
      page.innerWidth = w;
      page.innerHeight = h;
      win.emit('resize');
    },
    realKey: (code: string) => win.emit('keydown', { type: 'keydown', code, isTrusted: true, target: canvas }),
  };
}

beforeEach(() => {
  Object.assign(state.touch, { device: false, shown: false });
  state.words.length = 0;
  state.carryOn.mockClear();
});

describe.each([
  ['3D', true],
  ['Classic', false],
])('the "Your game moved on" card on an iPad, %s view', (_name, three) => {
  it('shows the big button with a word, and a tap anywhere carries on once', async () => {
    state.three = three;
    const p = await boot(false);
    p.showMovedCard();
    expect([...p.paused].sort()).toEqual(['UI', 'World']);
    expect(state.words).toContain(strings.pl_moved_go_touch);
    expect(state.words).not.toContain(strings.pl_moved_go);
    expect(p.button('Space').textContent).toBe(strings.touch_go);
    expect(p.button('Space').classList.contains('hide')).toBe(false);
    expect(p.button('KeyX').classList.contains('hide')).toBe(true);
    p.tap();
    expect(p.keys).toEqual(['Space']);
    expect(state.carryOn).toHaveBeenCalledOnce();
    expect(p.reload).toHaveBeenCalledOnce();
  });

  it('closes with the big button too', async () => {
    state.three = three;
    const p = await boot(false);
    p.showMovedCard();
    p.tap(p.button('Space'));
    expect(p.reload).toHaveBeenCalledOnce();
  });
});

describe('the "Turn the screen" card on a device with a mouse or trackpad as well', () => {
  it('goes and wakes the game when the screen is turned after a key press hid the controls', async () => {
    state.three = true;
    const p = await boot(true);
    p.tap();
    expect(state.touch.shown).toBe(true);
    p.size(800, 1100);
    expect(p.turnCard()).toBe(true);
    expect(p.game.loop.sleep).toHaveBeenCalled();
    p.realKey('ArrowUp');
    expect(state.touch.shown).toBe(false);
    p.size(1200, 800);
    expect(p.turnCard()).toBe(false);
    expect(p.game.loop.wake).toHaveBeenCalledOnce();
  });

  it('comes up at the first touch in a tall window, and that touch presses nothing in the game', async () => {
    state.three = true;
    const p = await boot(true);
    p.size(800, 1100);
    expect(p.turnCard()).toBe(false);
    p.tap();
    expect(p.turnCard()).toBe(true);
    expect(p.keys).toEqual([]);
  });
});
