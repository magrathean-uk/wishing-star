// Build mode's keys: Escape leaves like B, and the menu keys are dropped so none opens the moment she leaves.
import { describe, expect, it } from 'vitest';
import { buildKeys, setBuild } from '../src/core/build.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';

/** The same take rules as src/game/input.ts Keys: a press stays stored until something takes it. */
function keys(...pressed: string[]) {
  const set = new Set(pressed);
  return {
    set,
    take: (c: string) => set.delete(c),
    takeAny: (...cs: string[]) => {
      let hit = false;
      for (const c of cs) if (set.delete(c)) hit = true;
      return hit;
    },
    takeDigit: () => {
      for (let i = 1; i <= 8; i++) if (set.delete('Digit' + i)) return i - 1;
      return -1;
    },
  };
}

describe('build mode keys', () => {
  it('leaves build mode on B and on Escape', () => {
    expect(buildKeys(keys('KeyB'), 0)).toEqual([{ c: 'build', on: false }]);
    const k = keys('Escape');
    expect(buildKeys(k, 0)).toEqual([{ c: 'build', on: false }]);
    expect(k.set.size).toBe(0);
  });

  it('drops P, M and K, so none stays stored to open a menu after she leaves', () => {
    const k = keys('KeyP', 'KeyM', 'KeyK');
    expect(buildKeys(k, 0)).toEqual([]);
    expect([...k.set]).toEqual([]);
  });

  it('keeps the item keys', () => {
    expect(buildKeys(keys('Digit3'), 0)).toEqual([{ c: 'bsel', d: 2 }]);
    expect(buildKeys(keys('Digit3'), 1)).toEqual([{ c: 'bsel', d: 1 }]);
    expect(buildKeys(keys('KeyQ'), 0)).toEqual([{ c: 'bsel', d: -1 }]);
    expect(buildKeys(keys('KeyE'), 0)).toEqual([{ c: 'bsel', d: 1 }]);
  });
});

describe('build mode prompt', () => {
  it('drops the last play word, so the Space prompt says Place', () => {
    const g = newGame(content, { seed: 7 });
    g.rt.mode = 'play';
    g.rt.cut = null;
    g.rt.talk = null;
    g.rt.q = [];
    g.s.area = 'cottage';
    g.s.x = 3.5;
    g.s.y = 3.5;
    g.rt.hint = 'Sleep';
    g.rt.hintObj = 4;
    setBuild(g, true);
    expect(g.rt.mode).toBe('build');
    expect(g.rt.hint).toBe('');
    expect(g.rt.hintObj).toBe(-1);
    step(g, NO_INPUT);
    expect(g.rt.hint).toBe('');
  });
});
