// Issue 12: the title asks before New game when a game is saved, says which game Play carries on, and never
// pre-selects a game for removal when all three slots are full. The rules are pure, so no browser is needed.
import { describe, expect, it } from 'vitest';
import { newGameAsks, playRow, playSlot, replaceTarget, WAY_BACK } from '../src/game/title-rules.ts';
import { strings } from '../src/data/strings.ts';

describe('title: New game and Play', () => {
  it('asks first only when a game is saved and a slot is free', () => {
    expect(newGameAsks([])).toBe(false);
    expect(newGameAsks([1])).toBe(true);
    expect(newGameAsks([1, 3])).toBe(true);
    expect(newGameAsks([1, 2, 3])).toBe(false);
  });

  it('carries on the last game played, or the first saved one', () => {
    expect(playSlot([1, 2], 2)).toBe(2);
    expect(playSlot([1, 2], 3)).toBe(1);
    expect(playSlot([2, 3], 0)).toBe(2);
    expect(playSlot([], 1)).toBe(0);
  });

  it('names the game Play carries on, and stays as it was when a field is missing', () => {
    const t = strings.title_play;
    expect(playRow(t, 'Ellie', 5)).toBe('Play: Ellie, day 5');
    expect(playRow(t, undefined, 5)).toBe('Play');
    expect(playRow(t, 'Ellie', undefined)).toBe('Play');
    expect(playRow(undefined, 'Ellie', 5)).toBe('Play');
  });

  it('opens the full-slots panel on the way back, so one Space removes nothing', () => {
    expect(replaceTarget(WAY_BACK)).toBeNull();
    expect(replaceTarget(0)).toBe(1);
    expect(replaceTarget(2)).toBe(3);
  });

  it('tells her that her game stays saved', () => {
    expect(strings.title_new_ask).toMatch(/stays saved/);
    expect(strings.title_new_no).toBe('No, keep playing');
    expect(strings.title_new_yes).toBe('Yes, a new game');
  });
});
