// The bench after the goal has all it needs: the list stays on the recipe she was making, so one Space too many makes
// more of that and not whatever is first on the tab.
import { expect, it } from 'vitest';
import { fakeUi } from './menu-harness.ts';
import { give } from '../src/core/bag.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

const { CraftMenu } = await import('../src/game/ui/menus/craft.ts');

/** The village fence with one more make to go, at a bench that also knows the crafting table. */
function atBench() {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  const at = content.quests.ch5!.steps.findIndex((s) => s.t === 'site' && s.site === 'village_fence');
  const needs = content.areas.island!.sites.find((s) => s.id === 'village_fence')!.needs.fence!;
  const makes = content.recipes.fence!.n;
  g.s.quests = { ch5: { step: at, n: 0 } };
  g.s.tracked = 'ch5';
  g.s.recipes = ['crafting_table', 'fence'];
  give(g, 'fence', needs - makes);
  give(g, 'plank', 20);
  give(g, 'stick', 10);
  const { ui, sent, step } = fakeUi(g);
  const menu = new CraftMenu(ui, 'table') as any;
  return { g, menu, sent, step, makes };
}

it('stays on the fence when the last fences the goal needs are made', () => {
  const { g, menu, sent, step, makes } = atBench();
  expect(menu.list[menu.sel]).toBe('fence');
  step(menu, { act: true });
  // the rules make them a step after the command
  give(g, 'fence', makes);
  step(menu, {});
  expect(menu.want).toBeNull();
  expect(menu.list[0]).toBe('crafting_table');
  expect(menu.list[menu.sel]).toBe('fence');
  step(menu, { act: true });
  expect(sent).toEqual([
    { c: 'craft', recipe: 'fence' },
    { c: 'craft', recipe: 'fence' },
  ]);
});

it('still moves on to the next thing a goal wants', () => {
  const { g, menu, step, makes } = atBench();
  step(menu, { act: true });
  give(g, 'fence', makes);
  g.s.quests = { sq_pool: { step: 0, n: 0 } };
  g.c = {
    ...content,
    quests: {
      ...content.quests,
      sq_pool: { ...content.quests.sq_pool!, steps: [{ t: 'craft', item: 'crafting_table' }] },
    },
  };
  g.s.tracked = 'sq_pool';
  step(menu, {});
  expect(menu.list[menu.sel]).toBe('crafting_table');
});
