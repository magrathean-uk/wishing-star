// Issue 58: on an iPad the Bag's Gear tab opens the Gear page, and the Gear page's Bag tab goes back, as Q does.
import { describe, expect, it } from 'vitest';
import { fakeUi } from './menu-harness.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

const { BagMenu } = await import('../src/game/ui/menus/bag.ts');
const { GearMenu } = await import('../src/game/ui/menus/gear.ts');

describe('the bag and gear tabs on touch', () => {
  it('a tap on the Gear tab opens the Gear page; a tap on a bag slot does not', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const { ui, opened, step } = fakeUi(g);
    const bag = new BagMenu(ui);
    // the bag's panel starts at x 282 on the 1920 wide screen; the Gear tab sits beside the title
    expect(bag.tap(282 + 200, 134)).toBe(true);
    step(bag, {});
    expect(opened).toEqual(['gear']);

    const again = new BagMenu(ui);
    expect(again.tap(320, 400)).toBe(true); // The tiny gap between two slots also picks a row.
    expect(again.tap(320, 700)).toBe(false);
    step(again, {});
    expect(opened).toEqual(['gear']);
  });

  it('shows Cancel while holding a stack, then Close without moving it', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.bag[8] = { id: 'apple', n: 2 };
    const { ui, step, sent } = fakeUi(g);
    const bag = new BagMenu(ui);
    expect(bag.touchBackOnly).toBe('Close');
    expect(bag.tap(320, 400)).toBe(true);
    expect(bag.touchBackOnly).toBe('Cancel');
    step(bag, { back: true });
    expect(bag.touchBackOnly).toBe('Close');
    expect(bag.done).toBe(false);
    expect(sent).toEqual([]);
    step(bag, { back: true });
    expect(bag.done).toBe(true);
  });

  it.each([2, 5])('keeps the Fix button when the first slot contains food at %i hearts', (hp) => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const i = content.quests.ch6!.steps.findIndex((a) => a.t === 'site' && a.site === 'cart_track');
    Object.assign(g.s, {
      area: 'mine2',
      x: 24.5,
      y: 20.5,
      tracked: 'ch6',
      quests: { ch6: { step: i, n: 0 } },
      hp,
      maxHp: 5,
    });
    Object.assign(g.rt, { mode: 'play', npcs: [], mobs: [], beasts: [], talk: null, cut: null });
    g.s.bag[0] = { id: 'apple', n: 1 };
    g.s.bag[11] = { id: 'cobblestone', n: 6 };
    const { ui, step, sent } = fakeUi(g);
    const bag = new BagMenu(ui);
    step(bag, {});
    step(bag, { key: 'KeyB' });
    expect(sent).toEqual([{ c: 'site', id: 'cart_track' }]);
    expect(bag.done).toBe(true);
  });

  it('the chest has no Gear tab', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.chests.c1 = Array(27).fill(null);
    const { ui, opened, step } = fakeUi(g);
    const bag = new BagMenu(ui, 'c1');
    bag.tap(282 + 200, 134);
    step(bag, {});
    expect(opened).toEqual([]);
  });

  it('a tap on the Bag tab goes back to the bag; elsewhere the page keeps its own taps', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const { ui, opened, step } = fakeUi(g);
    const gear = new GearMenu(ui);
    expect(gear.tap(1400, 500)).toBe(false);
    expect(gear.tap(160, 88)).toBe(true);
    step(gear, {});
    expect(opened).toEqual(['bag']);
  });
});
