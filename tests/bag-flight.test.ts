import { afterEach, describe, expect, it, vi } from 'vitest';
import { touchState } from '../src/game/input.ts';

vi.mock('../src/game/input.ts', () => ({ touchState: { device: true, shown: false } }));

vi.mock('../src/game/ui/kit.ts', () => ({
  H: 1080,
  W: 1920,
  LAYER: { bits: 46 },
  setIcon: (_scene: unknown, image: Picture, item: string) => {
    image.item = item;
  },
}));

const { createBagFlight, touchBagDestination } = await import('../src/game/ui/juice/bagFlight.ts');

class Picture {
  x = 0;
  y = 0;
  alpha = 1;
  visible = false;
  destroyed = false;
  item = '';
  readonly key: string;
  constructor(key: string) {
    this.key = key;
  }
  setScrollFactor() {
    return this;
  }
  setDepth() {
    return this;
  }
  setVisible(visible: boolean) {
    this.visible = visible;
    return this;
  }
  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  setDisplaySize() {
    return this;
  }
  setAlpha(alpha: number) {
    this.alpha = alpha;
    return this;
  }
  destroy() {
    this.destroyed = true;
  }
}

function fixture() {
  const images: Picture[] = [];
  const scene = {
    game: { canvas: {} },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const image = new Picture(key);
        images.push(image);
        return image;
      },
    },
  };
  const world = { toScreen: (x: number, y: number) => ({ x: x + 10, y: y + 20 }) };
  const module = createBagFlight({ scene, world } as never);
  const game = { rt: { mode: 'play', cut: null }, s: { x: 2, y: 3 } };
  const frame = {
    game,
    dt: 0.1,
    reduced: false,
    hotbar: [{ id: 'stone', img: { x: 700, y: 1000, visible: true }, n: {}, count: 1 }],
  };
  const emit = (item: string) => module.event!({ t: 'toast', kind: 'item', text: '', item } as never, game as never);
  const update = () => module.update!(frame as never);
  return { images, module, game, frame, scene, emit, update };
}

describe('pickup bag flights', () => {
  it('flies from the hero to the matching hotbar and keeps inventory state untouched', () => {
    const f = fixture();
    f.emit('stone');
    f.update();
    const icon = f.images.find((image) => image.item === 'stone')!;
    expect(icon.visible).toBe(true);
    expect(icon.x).toBeGreaterThan(138);
    expect(icon.x).toBeLessThan(700);
    expect(f.images.filter((image) => image.key === 'fx_star' && image.visible).length).toBeGreaterThan(0);
    f.frame.dt = 0.5;
    f.update();
    expect(icon.visible).toBe(false);
    expect(f.frame.hotbar[0]!.id).toBe('stone');
    expect(f.frame.hotbar[0]!.count).toBe(1);
  });

  it('holds during overlays, limits flights, and falls back to the bag', () => {
    const f = fixture();
    for (let i = 0; i < 8; i++) f.emit('wood');
    f.frame.dt = 0;
    f.update();
    expect(f.images.some((image) => image.visible)).toBe(false);
    f.frame.dt = 0.1;
    f.update();
    expect(f.images.filter((image) => image.item === 'wood')).toHaveLength(4);
    f.frame.dt = 0.4;
    f.update();
    const icon = f.images.find((image) => image.item === 'wood')!;
    expect(icon.x).toBeGreaterThan(1000);
  });

  it('shows trails and suppresses flights for reduced motion', () => {
    const f = fixture();
    f.emit('stone');
    f.update();
    expect(f.images.some((image) => image.item === 'stone' && image.visible)).toBe(true);
    expect(f.images.some((image) => image.key === 'fx_star' && image.visible)).toBe(true);
    f.frame.reduced = true;
    f.update();
    expect(f.images.some((image) => image.item === 'stone' && image.visible)).toBe(false);
    expect(f.images.some((image) => image.key === 'ui_starbig' && image.visible)).toBe(true);
    f.module.destroy!();
    expect(f.images.every((image) => image.destroyed)).toBe(true);
  });

  it('ignores cutscene awards and hides active flights at a scene transition', () => {
    const f = fixture();
    f.emit('stone');
    f.update();
    f.game.rt.mode = 'cut';
    f.emit('wood');
    f.update();
    expect(f.images.some((image) => image.visible)).toBe(false);
    f.game.rt.mode = 'play';
    f.update();
    expect(f.images.some((image) => image.item === 'wood' && image.visible)).toBe(false);
  });
});

describe('touch bag destination', () => {
  afterEach(() => {
    touchState.shown = false;
    vi.unstubAllGlobals();
  });

  function controls() {
    const root = { parentElement: null, querySelector: vi.fn() };
    const row = { parentElement: root, hidden: false };
    const button = {
      parentElement: row,
      hidden: false,
      getBoundingClientRect: () => ({ left: 410, top: 112, width: 60, height: 60 }),
    };
    root.querySelector.mockReturnValue(button);
    const canvas = { getBoundingClientRect: () => ({ left: 100, top: 70, width: 960, height: 540 }) };
    const querySelector = vi.fn((selector: string) => (selector === '#touch.on' ? root : null));
    const getComputedStyle = (element: { hidden?: boolean }) => ({
      display: element.hidden ? 'none' : 'block',
      visibility: 'visible',
      opacity: '1',
    });
    vi.stubGlobal('document', { querySelector });
    vi.stubGlobal('window', { innerWidth: 1200, innerHeight: 800, getComputedStyle });
    touchState.shown = true;
    return { root, row, button, canvas, querySelector };
  }

  it('maps the touch button centre through the fitted canvas with letterboxing', () => {
    const c = controls();
    expect(touchBagDestination(c.canvas as never)).toEqual({ x: 680, y: 144 });
    expect(c.querySelector).toHaveBeenCalledWith('#touch.on');
    expect(c.root.querySelector).toHaveBeenCalledWith('[data-key="KeyE"]');
  });

  it('uses the measured destination for a pickup with no hotbar slot', () => {
    const c = controls();
    const f = fixture();
    f.scene.game.canvas = c.canvas;
    f.emit('wood');
    f.frame.dt = 0.5;
    f.update();
    const icon = f.images.find((image) => image.item === 'wood')!;
    expect(icon.x).toBeGreaterThan(670);
    expect(icon.x).toBeLessThan(681);
    expect(icon.y).toBeLessThan(160);
  });

  it('returns the keyboard fallback signal for hidden, missing or offscreen controls', () => {
    const c = controls();
    c.row.hidden = true;
    expect(touchBagDestination(c.canvas as never)).toBeNull();
    c.row.hidden = false;
    c.root.querySelector.mockReturnValue(null);
    expect(touchBagDestination(c.canvas as never)).toBeNull();
    c.root.querySelector.mockReturnValue(c.button);
    c.button.getBoundingClientRect = () => ({ left: 1500, top: 112, width: 60, height: 60 });
    expect(touchBagDestination(c.canvas as never)).toBeNull();
    touchState.shown = false;
    expect(touchBagDestination(c.canvas as never)).toBeNull();
  });
});
