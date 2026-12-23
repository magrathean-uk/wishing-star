// The bag's own keys and words in both views: G leaves a stack on the ground, D only moves, and the click and drag
// words show only where a mouse reaches the menus.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeUi } from './menu-harness.ts';
import { canPutDown } from '../src/core/bag.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

const view = vi.hoisted(() => ({ three: false }));
vi.mock('../src/game/viewMode.ts', async (original) => {
  const real = await original<typeof import('../src/game/viewMode.ts')>();
  return {
    ...real,
    get threeView() {
      return view.three;
    },
  };
});
const { Keys, touchState } = await import('../src/game/input.ts');
const { BagMenu } = await import('../src/game/ui/menus/bag.ts');

/** The bag open on a row of stick stacks, read by the game's real keyboard. */
function openBag(three: boolean) {
  view.three = false;
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  for (let i = 8; i < 13; i++) g.s.bag[i] = { id: 'stick', n: 20 };
  const { ui } = fakeUi(g);
  let onKey: (e: { code: string; repeat: boolean }) => void = () => undefined;
  const keyboard = {
    addKey: () => ({ isDown: false }),
    on: (_name: string, f: typeof onKey) => {
      onKey = f;
    },
  };
  const keys = new Keys({ input: { keyboard }, game: { events: { on: () => undefined } } } as any);
  ui.keys = keys;
  const sent = vi.spyOn(keys, 'send');
  const bag = new BagMenu(ui);
  // the paper behind the 3D bag needs a real canvas; its keys and words are read on every frame
  view.three = three;
  const line = () => {
    const t: any = {
      x: 0,
      width: 100,
      text: '',
      setText: (words: string) => {
        t.text = words;
        return t;
      },
      setScale: () => t,
    };
    return t;
  };
  const guide = line();
  const detail = line();
  const menu = bag as any;
  Object.assign(menu, { sel: 9, nearby: undefined, guideT: guide, descT: detail });
  expect(canPutDown(g, 9)).toBe(true);
  return { bag, menu, keys, sent, guide, detail, press: (code: string) => onKey({ code, repeat: false }) };
}

beforeEach(() => {
  view.three = false;
  touchState.shown = false;
});

describe.each([
  ['3D', true],
  ['Classic', false],
])('leaving a stack on the ground, %s view', (_name, three) => {
  it('G puts down the chosen stack and closes the bag, as the line says', () => {
    const b = openBag(three);
    b.bag.update(1 / 60);
    expect(b.detail.text).toBe('Press G to leave this stack on the ground.');
    b.press('KeyG');
    b.bag.update(1 / 60);
    expect(b.sent.mock.calls).toEqual([[{ c: 'drop', slot: 9 }]]);
    expect(b.bag.done).toBe(true);
  });

  it('D moves one space to the right and puts nothing down', () => {
    const b = openBag(three);
    // still held when the frame comes, as a normal press is
    (b.keys as any).right[1].isDown = true;
    b.press('KeyD');
    b.bag.update(1 / 60);
    expect(b.menu.sel).toBe(10);
    expect(b.sent).not.toHaveBeenCalled();
    expect(b.bag.done).toBe(false);
  });

  it('G while she holds a stack does nothing, also after the stack is put back', () => {
    const b = openBag(three);
    b.menu.held = 9;
    b.press('KeyG');
    b.bag.update(1 / 60);
    b.menu.held = null;
    b.bag.update(1 / 60);
    expect(b.sent).not.toHaveBeenCalled();
    expect(b.bag.done).toBe(false);
  });

  it('G while she drags another stack does nothing, also after the drag ends', () => {
    const b = openBag(three);
    // a drag leaves the cursor where it was, so the chosen stack is not the one in her hand
    b.menu.dragFrom = { zone: 'bag', index: 8 };
    b.press('KeyG');
    b.bag.update(1 / 60);
    b.menu.dragFrom = null;
    b.bag.update(1 / 60);
    expect(b.sent).not.toHaveBeenCalled();
    expect(b.bag.done).toBe(false);
  });
});

describe('how the bag says to move things', () => {
  it('names the mouse in 3D, the keys in Classic and a tap on a touch screen', () => {
    const say = (three: boolean, touch: boolean) => {
      const b = openBag(three);
      touchState.shown = touch;
      b.bag.update(1 / 60);
      const guide = b.guide.text;
      b.menu.held = 9;
      b.bag.update(1 / 60);
      touchState.shown = false;
      return `${guide} ${b.detail.text}`;
    };
    expect(say(true, false)).toMatch(/Click an item.*drag it.*Click a new spot/);
    const classic = say(false, false);
    expect(classic).toMatch(/Press Space on an item.*Press Space on a new spot/);
    expect(classic).not.toMatch(/click|drag/i);
    for (const three of [true, false]) expect(say(three, true)).toMatch(/Tap an item.*drag it.*Tap a new spot/);
  });
});
