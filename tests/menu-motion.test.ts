import { beforeEach, describe, expect, it, vi } from 'vitest';

const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/game/input.ts', () => ({
  Repeater: class {},
  touchState: { shown: false },
}));
vi.mock('../src/game/audio.ts', () => ({ Sound: { sfx: () => undefined } }));
vi.mock('../src/game/puppet.ts', () => ({ prefersLessMotion: () => motion.reduced }));

const { Menu } = await import('../src/game/ui/menu.ts');
const { H, W } = await import('../src/game/ui/kit.ts');

class TestMenu extends Menu {
  tap = vi.fn((_x: number, _y: number) => true);
  update(): void {}
}

function fixture() {
  const roots: {
    x: number;
    y: number;
    scale: number;
    destroyed: boolean;
    listeners: (() => void)[];
    add: ReturnType<typeof vi.fn>;
    setDepth: ReturnType<typeof vi.fn>;
    setPosition: ReturnType<typeof vi.fn>;
    setScale: ReturnType<typeof vi.fn>;
    once: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }[] = [];
  const tweens: { targets: (typeof roots)[number]; onComplete?: () => void; [key: string]: unknown }[] = [];
  const killTweensOf = vi.fn((target) => {
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i]!.targets === target) tweens.splice(i, 1);
  });
  const ui = {
    keys: {},
    add: {
      container: () => {
        const root = {
          x: 0,
          y: 0,
          scale: 1,
          get scaleX() {
            return this.scale;
          },
          get scaleY() {
            return this.scale;
          },
          destroyed: false,
          listeners: [] as (() => void)[],
          add: vi.fn(),
          setDepth: vi.fn(),
          setPosition: vi.fn(),
          setScale: vi.fn(),
          once: vi.fn(),
          destroy: vi.fn(),
        };
        root.setDepth.mockReturnValue(root);
        root.setPosition.mockImplementation((x: number, y: number) => {
          root.x = x;
          root.y = y;
          return root;
        });
        root.setScale.mockImplementation((scale: number) => {
          root.scale = scale;
          return root;
        });
        root.once.mockImplementation((_event: string, listener: () => void) => {
          root.listeners.push(listener);
          return root;
        });
        root.destroy.mockImplementation(() => {
          if (root.destroyed) return;
          root.destroyed = true;
          for (const listener of root.listeners) listener();
        });
        roots.push(root);
        return root;
      },
      rectangle: () => ({ setOrigin: () => ({}) }),
      graphics: () => ({}),
    },
    tweens: {
      add: vi.fn((config) => {
        tweens.push(config);
      }),
      killTweensOf,
    },
  };
  return { ui: ui as never, roots, tweens, killTweensOf };
}

beforeEach(() => {
  motion.reduced = false;
});

describe('menu panel motion', () => {
  it('opens around the screen centre and destroys the panel once its exit completes', () => {
    const { ui, roots, tweens } = fixture();
    const menu = new TestMenu(ui, '');
    const root = roots[0]!;
    expect([root.x, root.y, root.scale]).toEqual([W * 0.03, H * 0.03, 0.94]);
    expect(tweens[0]).toMatchObject({
      targets: root,
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      duration: 160,
      ease: 'Cubic.easeOut',
    });
    expect(menu.tapAtScreen(root.x + 500 * root.scale, root.y + 340 * root.scale)).toBe(true);
    const [tapX, tapY] = menu.tap.mock.lastCall!;
    expect(tapX).toBeCloseTo(500);
    expect(tapY).toBeCloseTo(340);
    menu.close();
    menu.close();
    expect(tweens).toHaveLength(1);
    expect(tweens[0]).toMatchObject({ targets: root, alpha: 0, duration: 110 });
    expect(root.destroyed).toBe(false);
    tweens[0]!.onComplete!();
    expect(root.destroyed).toBe(true);
    expect(root.destroy).toHaveBeenCalledWith(true);
  });

  it('destroys a closing panel before a new one opens and cancels its tween', () => {
    const { ui, roots, tweens, killTweensOf } = fixture();
    const first = new TestMenu(ui, '');
    first.close();
    const second = new TestMenu(ui, '');
    expect(roots[0]!.destroyed).toBe(true);
    expect(killTweensOf).toHaveBeenCalledWith(roots[0]);
    expect(tweens).toHaveLength(1);
    expect(tweens[0]!.targets).toBe(roots[1]);
    second.close();
    (roots[1]!.destroy as unknown as (children: boolean) => void)(true);
    const third = new TestMenu(ui, '');
    expect(roots[1]!.destroy).toHaveBeenCalledTimes(1);
    third.close();
  });

  it('creates and destroys immediately when reduced motion is enabled', () => {
    motion.reduced = true;
    const { ui, roots, tweens } = fixture();
    const menu = new TestMenu(ui, '');
    expect([roots[0]!.x, roots[0]!.y, roots[0]!.scale]).toEqual([0, 0, 1]);
    menu.close();
    expect(roots[0]!.destroyed).toBe(true);
    expect(tweens).toHaveLength(0);
  });
});
