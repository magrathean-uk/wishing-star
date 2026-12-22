import { describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { station } from '../src/core/train.ts';
import { content } from '../src/data/content.ts';
import { fakeUi, stub } from './menu-harness.ts';

const { MapMenu } = await import('../src/game/ui/menus/map.ts');

describe('train map marks', () => {
  it('keeps known signs, the goal and walking way while choosing a station', () => {
    vi.stubGlobal('document', { createElement: () => stub() });
    try {
      const g = newGame(content, { seed: 7, hero: 'ellie' });
      const area = g.c.areas.island!;
      const signId = Object.keys(area.places)
        .find((id) => id.startsWith('sign_'))!
        .slice(5);
      g.s.signs = [signId, 'unknown'];
      g.s.area = area.id;
      g.rt.target = { area: area.id, x: 20, y: 21 };
      const { ui, sent, step } = fakeUi(g);
      const menu = new MapMenu(ui, undefined, true, true);
      const m = menu as any;
      expect(m.signs).toEqual([signId]);
      expect(m.stops.length).toBeGreaterThan(1);
      const dyn: any = {
        clear: vi.fn(),
        fillStyle: vi.fn(),
        fillCircle: vi.fn(),
        lineStyle: vi.fn(),
        strokeCircle: vi.fn(),
      };
      const top: any = {
        clear: vi.fn(),
        fillStyle: vi.fn(),
        fillCircle: vi.fn(),
        lineStyle: vi.fn(),
        strokeCircle: vi.fn(),
      };
      for (const obj of [dyn, top]) for (const fn of Object.values(obj) as any[]) fn.mockReturnValue(obj);
      const star: any = { setPosition: vi.fn(), setScale: vi.fn(), setRotation: vi.fn(), setVisible: vi.fn() };
      for (const fn of Object.values(star) as any[]) fn.mockReturnValue(star);
      m.dyn = dyn;
      m.top = top;
      m.star = star;
      m.route = [0, 0, 1, 1, 2, 3, 4, 4, 5, 5];
      step(menu, {});
      const sign = m.px(area.places[`sign_${signId}`]);
      expect(dyn.fillCircle).toHaveBeenCalledWith(sign.x, sign.y, 7);
      const goal = m.px(g.rt.target);
      expect(star.setPosition).toHaveBeenCalledWith(goal.x, goal.y);
      expect(star.setVisible).toHaveBeenCalledWith(true);
      const route = m.px({ x: 2, y: 3 });
      expect(top.fillCircle).toHaveBeenCalledWith(route.x, route.y, 4);
      expect(dyn.strokeCircle).toHaveBeenCalled();
      step(menu, { x: 1 });
      const chosen = m.stops[1];
      step(menu, { act: true });
      expect(sent).toEqual([{ c: 'train', to: chosen }]);

      const touch = new MapMenu(ui, undefined, true, true);
      const tm = touch as any;
      const destination = tm.stops[1];
      const point = tm.px(station(g, destination)!);
      touch.tap(point.x, point.y);
      step(touch, {});
      expect(touch.done).toBe(false);
      expect(sent).toHaveLength(1);
      step(touch, { act: true });
      expect(sent[1]).toEqual({ c: 'train', to: destination });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('lets her change destinations by region and label before picking an open station', () => {
    vi.stubGlobal('document', { createElement: () => stub() });
    try {
      const g = newGame(content, { seed: 7, hero: 'ellie' });
      const { ui, sent, step } = fakeUi(g);
      const menu = new MapMenu(ui, 'home', true, true);
      const m = menu as any;
      const tap = (p: { x: number; y: number }) => {
        const q = m.px(p);
        menu.tap(q.x, q.y);
        step(menu, {});
        expect(menu.done).toBe(false);
        expect(sent).toEqual([]);
        return m.stops[m.sel];
      };
      expect(tap({ x: 25, y: 98 })).toBe('heeler');
      expect(tap(station(g, 'home')!)).toBe('heeler');
      expect(tap(station(g, 'forest')!)).toBe('heeler');
      // Put the far end of a station name across a region boundary.
      const bay = m.mapNames.find((n: { code: string }) => n.code === g.c.regions.bay!.code);
      const q = m.px({ x: 70, y: 90 });
      bay.label = { x: q.x - 130, y: q.y - 12, displayOriginX: 0, displayOriginY: 0, width: 140, height: 24 };
      expect(tap({ x: 70, y: 90 })).toBe('bay');
      step(menu, { act: true });
      expect(sent).toEqual([{ c: 'train', to: 'bay' }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('selects a discovered sign by area and keeps the minecart dot separate from the forest', () => {
    vi.stubGlobal('document', { createElement: () => stub() });
    try {
      const g = newGame(content, { seed: 7, hero: 'ellie' });
      g.s.signs = ['home', 'forest', 'cart_mine'];
      const { ui, sent, step } = fakeUi(g);
      const menu = new MapMenu(ui, 'home', true);
      const m = menu as any;
      const forest = m.px({ x: 129, y: 30 });
      menu.tap(forest.x, forest.y);
      step(menu, {});
      expect(m.signs[m.sel]).toBe('forest');
      const cart = m.px(g.c.areas.island!.places.sign_cart_mine);
      menu.tap(cart.x, cart.y);
      step(menu, {});
      expect(sent).toEqual([]);
      menu.tap(1300, 470);
      step(menu, {});
      expect(sent).toEqual([{ c: 'travel', sign: 'cart_mine' }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
