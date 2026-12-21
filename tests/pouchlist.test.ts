// The Pouch lists her newest things first and counts the older ones, so a new key or tool is never hidden.
import { describe, expect, it } from 'vitest';
import { pouchShown } from '../src/game/ui/menus/pouchlist.ts';

const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `item${i + 1}`);

describe('pouch list', () => {
  it('shows the newest 14 first and counts the older ones', () => {
    const { shown, more } = pouchShown(ids(20));
    expect(shown).toHaveLength(14);
    expect(shown[0]).toBe('item20');
    expect(shown[13]).toBe('item7');
    expect(more).toBe(6);
  });

  it('shows all 15 when they fit, newest first, with no "more" row', () => {
    const { shown, more } = pouchShown(ids(15));
    expect(shown[0]).toBe('item15');
    expect(shown).toHaveLength(15);
    expect(more).toBe(0);
  });

  it.each([16, 28, 29, 30, 93])('can reach all %i items without repeating or missing the last entry', (n) => {
    const found: string[] = [];
    for (let page = 0; page < Math.ceil(n / 14); page++) {
      const { shown, more } = pouchShown(ids(n), 15, page);
      found.push(...shown);
      expect(more).toBe(n - found.length);
    }
    expect(found).toEqual(ids(n).reverse());
  });

  it('a short pouch lists everything', () => {
    expect(pouchShown(ids(3))).toEqual({ shown: ['item3', 'item2', 'item1'], more: 0 });
    expect(pouchShown([])).toEqual({ shown: [], more: 0 });
  });
});
