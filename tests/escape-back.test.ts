// Escape is "back" in every menu, as X is (words-65, home-62): the menus' shared back read, and the one the title and
// the hero choice use. The keyboard is a stand-in, so no browser is needed.
import { describe, expect, it } from 'vitest';
import './menu-harness.ts';

const { Keys, takeBack } = await import('../src/game/input.ts');

function keyboard() {
  let onKey: (e: any) => void = () => undefined;
  const scene: any = {
    input: {
      keyboard: {
        addKey: () => ({ isDown: false }),
        on: (_n: string, fn: (e: any) => void) => {
          onKey = fn;
        },
      },
    },
    game: { events: { on: () => undefined } },
  };
  const keys = new Keys(scene);
  const press = (code: string) => onKey({ code, repeat: false });
  return { keys, press };
}

it('does not carry a stick heading across an input step or a change of view', () => {
  const { keys } = keyboard();
  keys.next(false).facing = 'left';
  expect(keys.next(false).facing).toBeUndefined();
  keys.next(false).facing = 'up';
  expect(keys.next(true).facing).toBeUndefined();
});

describe('Escape as back in menus', () => {
  it('menuBack takes Escape once, as it takes X and Backspace', () => {
    for (const code of ['Escape', 'KeyX', 'Backspace']) {
      const { keys, press } = keyboard();
      expect(keys.menuBack()).toBe(false);
      press(code);
      expect(keys.menuBack()).toBe(true);
      expect(keys.menuBack()).toBe(false);
    }
  });

  it('the press is used up, so the pause key line cannot read it a second time', () => {
    const { keys, press } = keyboard();
    press('Escape');
    expect(keys.menuBack()).toBe(true);
    expect(keys.take('Escape')).toBe(false);
  });

  it('a press that opened a menu (taken by the play hotkeys) does not close it', () => {
    const { keys, press } = keyboard();
    press('Escape');
    expect(keys.takeAny('KeyP', 'Escape')).toBe(true);
    expect(keys.menuBack()).toBe(false);
  });

  it('Escape in play is still not a back press for the rules (it opens pause)', () => {
    const { keys, press } = keyboard();
    press('Escape');
    expect(keys.next(false).back).toBe(false);
  });
});

describe('the title and the hero choice read the same back keys', () => {
  it('takeBack takes Escape, X and Backspace and leaves the other keys', () => {
    for (const code of ['Escape', 'KeyX', 'Backspace']) {
      const pressed = new Set<string>([code, 'KeyF']);
      expect(takeBack(pressed)).toBe(true);
      expect([...pressed]).toEqual(['KeyF']);
    }
    expect(takeBack(new Set(['Space', 'Enter']))).toBe(false);
  });
});
