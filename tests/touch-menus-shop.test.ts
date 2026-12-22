// The shop's list: a held Space sells one kind of thing and stops, and the arrows at the side only move the list.
import { describe, expect, it } from 'vitest';
import { fakeUi } from './menu-harness.ts';
import { sell } from '../src/core/craft.ts';
import { newGame } from '../src/core/state.ts';
import type { Slot } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const { ShopMenu } = await import('../src/game/ui/menus/shop.ts');

/** The stall on its Sell tab, with only these stacks in the bag. The rules answer each sale before the next frame. */
function sellTab(stacks: Slot[]) {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.s.bag.fill(null);
  stacks.forEach((s, i) => {
    g.s.bag[8 + i] = s;
  });
  const { ui, sent, step } = fakeUi(g);
  const shop = new ShopMenu(ui, 'shop');
  const menu = shop as any;
  menu.space = { isDown: false };
  step(shop, { x: 1 });
  expect(menu.tab).toBe('sell');
  expect(menu.list).toHaveLength(stacks.length);
  const rules = () => {
    for (const c of sent.splice(0)) if (c.c === 'sell') sell(g, c.slot);
  };
  const press = () => {
    menu.space.isDown = true;
    step(shop, { act: true });
    rules();
  };
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      shop.update(0.05);
      rules();
    }
  };
  return { g, shop, menu, sent, step, press, wait };
}

describe('selling with Space held', () => {
  it('sells the whole stack, then needs a new press for the next thing', () => {
    const s = sellTab([
      { id: 'log', n: 3 },
      { id: 'coal', n: 5 },
    ]);
    s.press();
    s.wait(3);
    expect(s.g.s.bag[8]).toBeNull();
    expect(s.g.s.bag[9]).toEqual({ id: 'coal', n: 5 });
    s.menu.space.isDown = false;
    s.wait(0.1);
    s.press();
    expect(s.g.s.bag[9]).toEqual({ id: 'coal', n: 4 });
  });
});

describe('the arrows beside a long list', () => {
  it('move a page down and up without selling, and a tap on a row still sells', () => {
    const s = sellTab(Array.from({ length: 10 }, () => ({ id: 'log', n: 1 })));
    expect(s.menu.top).toBe(0);
    expect(s.shop.tap(1550, 860)).toBe(true);
    s.step(s.shop, {});
    expect(s.menu.top).toBe(3);
    expect(s.shop.tap(1550, 280)).toBe(true);
    s.step(s.shop, {});
    expect(s.menu.top).toBe(0);
    expect(s.sent).toEqual([]);
    s.shop.tap(960, 290);
    s.step(s.shop, {});
    expect(s.sent).toEqual([{ c: 'sell', slot: 8 }]);
  });

  it('still move the list after Right is pressed again on the Sell tab', () => {
    const s = sellTab(Array.from({ length: 10 }, () => ({ id: 'log', n: 1 })));
    s.step(s.shop, { x: 1 });
    s.shop.tap(1550, 860);
    s.step(s.shop, {});
    expect(s.menu.top).toBe(3);
    expect(s.sent).toEqual([]);
  });
});

describe('a press before the rows of a new tab are drawn', () => {
  it('buys and sells nothing, and the next press works', () => {
    const s = sellTab([{ id: 'log', n: 3 }]);
    // both taps come before the next frame, so the row under the second one is still the log in the bag
    s.shop.tap(480, 200);
    s.shop.tap(960, 290);
    s.step(s.shop, {});
    expect(s.menu.tab).toBe('buy');
    expect(s.sent).toEqual([]);
    // and back: the first row of the stall must not sell what lies in the first bag slot
    s.shop.tap(700, 200);
    s.menu.tapPick = true;
    s.step(s.shop, {});
    expect(s.menu.tab).toBe('sell');
    expect(s.sent).toEqual([]);
    expect(s.shop.done).toBe(false);
    s.shop.tap(960, 290);
    s.step(s.shop, {});
    expect(s.sent).toEqual([{ c: 'sell', slot: 8 }]);
  });
});
