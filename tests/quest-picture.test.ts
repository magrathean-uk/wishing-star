import { describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import type { HintShow } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { fakeUi } from './menu-harness.ts';

vi.doMock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/input.ts', () => ({ touchState: { shown: false } }));
vi.mock('../src/game/ui/kit.ts', async (original) => ({
  ...(await original<typeof import('../src/game/ui/kit.ts')>()),
  setIcon: vi.fn(),
}));
const { UI } = await import('../src/game/scenes/UI.ts');
const { HintView } = await import('../src/game/ui/hintview.ts');

function atTree(following: boolean) {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.s.tracked = 'sq_tree_present';
  g.s.quests.sq_tree_present = { step: 1, n: 0, done: false };
  g.s.opts.helper = true;
  Object.assign(g.s, { area: 'island', x: 79.5, y: 59.5 });
  const { ui } = fakeUi(g);
  const guidePin = vi.fn(() => ({ x: 960, y: 370 }));
  ui.world = {
    following,
    guidePin,
    toScreen: (_x: number, y: number) => ({ x: 960, y: y === g.s.y * 64 ? 772 : 3000 }),
  };
  ui.objKey = '';
  ui.screenBusy = () => false;
  const goal = (UI.prototype as any).drawObjective.call(ui);
  const picture = vi.fn();
  const card = vi.fn();
  const view = Object.assign(Object.create(HintView.prototype), { ui, picture, drawCard: card });
  const hint: HintShow = {
    kind: 'go',
    icon: 'star_lamp',
    at: { area: 'island', x: 74, y: 79 },
    key: '',
    text: '',
    target: '',
    t: 1,
  };
  return {
    goal,
    picture,
    card,
    guidePin,
    draw: (change: Partial<HintShow> = {}) => view.drawWorld({ ...hint, ...change }, goal),
  };
}

describe('the place reminder by the Great Tree', () => {
  it('shows the lamp once in the goal while following, and still opens the requested hint card', () => {
    const h = atTree(true);
    expect(h.goal).toBe('star_lamp');
    h.draw();
    expect(h.picture).not.toHaveBeenCalled();
    h.draw({ asked: true });
    expect(h.card).toHaveBeenCalledOnce();
  });

  it('keeps a different reminder clear of the projected head', () => {
    const h = atTree(true);
    h.draw({ icon: 'wood' });
    expect(h.guidePin).toHaveBeenCalledWith(79.5, 59.5, 0);
    expect(h.picture).toHaveBeenCalledWith('wood', 960, 370);
  });

  it('keeps the existing overhead reminder', () => {
    const h = atTree(false);
    expect(h.goal).toBe('ui_sign_make');
    h.draw();
    expect(h.picture).toHaveBeenCalledWith('star_lamp', 960, 602);
  });
});
