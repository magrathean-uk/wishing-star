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
      expect(sent[1]).toEqual({ c: 'train', to: destination });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
