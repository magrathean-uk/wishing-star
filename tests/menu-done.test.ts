// Menus a child can leave with only the arrows and Space: a selectable Done after the last choice.
import { describe, expect, it } from 'vitest';
import { fakeUi, stub } from './menu-harness.ts';
import { newGame } from '../src/core/state.ts';
import { give } from '../src/core/bag.ts';
import { count } from '../src/core/cond.ts';
import { craft } from '../src/core/craft.ts';
import { content } from '../src/data/content.ts';
import { makeOverlay } from '../src/game/ui/registry.ts';

const { CraftMenu } = await import('../src/game/ui/menus/craft.ts');

describe('crafting table', () => {
  it('asks before using ingredients promised to an untracked hand-in, with Keep selected', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.quests = { sq_mum_corner: { step: 1, n: 0 } };
    g.s.tracked = null;
    g.s.recipes = ['carrot_cake'];
    for (const [id, n] of Object.entries(content.recipes.carrot_cake!.in)) give(g, id, n);
    const { ui, sent, step } = fakeUi(g);
    const m = new CraftMenu(ui, 'table');
    step(m, { act: true });
    expect((m as any).ask).not.toBeNull();
    expect((m as any).ask.sel).toBe(0);
    step(m, { act: true });
    expect(sent).toEqual([]);
    step(m, { act: true });
    step(m, { y: 1 });
    step(m, { act: true });
    expect(sent).toEqual([{ c: 'craft', recipe: 'carrot_cake' }]);
  });

  it('touch confirms one warning when a recipe threatens a tracked goal and an untracked hand-in', () => {
    const original = content.quests.sq_mum_corner!;
    const handIn = { ...original, steps: [{ t: 'deliver', item: 'stick', n: 3, to: 'mum' }] };
    const c = { ...content, quests: { ...content.quests, sq_mum_corner: handIn } } as typeof content;
    const g = newGame(c, { seed: 7, hero: 'ellie' });
    const bowStep = c.quests.ch4!.steps.findIndex((s) => s.t === 'craft' && s.item === 'bow');
    g.s.quests = { ch4: { step: bowStep, n: 0 }, sq_mum_corner: { step: 0, n: 0 } };
    g.s.tracked = 'ch4';
    g.s.recipes = ['bow', 'arrow'];
    give(g, 'stick', 3);
    give(g, 'feather', 1);
    const { ui, sent, step } = fakeUi(g);
    const m = new CraftMenu(ui, 'table');
    const menu = m as any;
    menu.tab = 1;
    menu.load();
    menu.sel = menu.list.indexOf('arrow');
    step(m, { act: true });
    expect(menu.ask?.sel).toBe(0);
    m.tap(960, 620);
    step(m, {});
    expect(sent).toEqual([{ c: 'craft', recipe: 'arrow' }]);
    expect(menu.ask).toBeNull();
  });

  it('counts accessible chest ingredients when deciding whether a promise is threatened', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.quests = { sq_mum_corner: { step: 1, n: 0 } };
    g.s.tracked = null;
    g.s.recipes = ['carrot_cake'];
    g.s.area = 'cottage';
    for (const [id, n] of Object.entries(content.recipes.carrot_cake!.in)) give(g, id, n);
    g.s.chests.test = [{ id: 'carrot', n: 3 }];
    const { ui, sent, step } = fakeUi(g);
    const m = new CraftMenu(ui, 'table');
    step(m, { act: true });
    expect((m as any).ask).toBeNull();
    expect(sent).toEqual([{ c: 'craft', recipe: 'carrot_cake' }]);
    g.s.placed.push({
      k: g.s.nextK++,
      item: 'crafting_table',
      area: g.s.area,
      x: Math.floor(g.s.x),
      y: Math.floor(g.s.y),
    });
    expect(craft(g, 'carrot_cake')).toBe(true);
    expect(count(g, 'carrot')).toBe(0);
    expect(g.s.chests.test?.[0]?.n).toBe(3);
  });

  it('opens the pot with only cookable food, keeping its single group and Done reachable', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.recipes = Object.keys(content.recipes);
    const { ui, sent, step } = fakeUi(g);
    const labels: string[] = [];
    ui.add = new Proxy(
      {
        text: (_x: number, _y: number, label: string) => {
          labels.push(label);
          return stub();
        },
      },
      { get: (target, key) => (key in target ? target[key as keyof typeof target] : stub()) },
    );
    const m = makeOverlay(ui, 'craft', 'pot') as InstanceType<typeof CraftMenu>;
    expect(labels).toContain('Cooking pot');
    const pot = m as any;
    const expected = g.s.recipes.filter((id) => {
      const recipe = content.recipes[id]!;
      return recipe.at === 'table' && content.items[recipe.out]?.kind === 'food';
    });
    expect(pot.all).toHaveLength(expected.length);
    expect(pot.all).toEqual(expect.arrayContaining(expected));
    expect(pot.list).toHaveLength(expected.length);
    expect(pot.tab).toBe(3);
    step(m, { x: 1 });
    expect(pot.tab).toBe(3);
    m.tap(430, 200);
    step(m, {});
    expect(pot.tab).toBe(3);
    for (let i = 0; i < pot.list.length; i++) step(m, { y: 1 });
    step(m, { act: true });
    expect(m.done).toBe(true);
    expect(sent).toEqual([]);

    const table = makeOverlay(ui, 'craft', 'table') as any;
    const furnace = makeOverlay(ui, 'craft', 'furnace') as any;
    expect(table.all).toEqual(expect.arrayContaining(g.s.recipes.filter((id) => content.recipes[id]!.at === 'table')));
    expect(furnace.all).toEqual(g.s.recipes.filter((id) => content.recipes[id]!.at === 'furnace'));
  });

  it('touch makes food at the pot and the real crafting rule doubles it', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.recipes = ['bread'];
    g.s.placed.push({
      k: g.s.nextK++,
      item: 'cooking_pot',
      area: g.s.area,
      x: Math.floor(g.s.x),
      y: Math.floor(g.s.y),
    });
    give(g, 'wheat', 3);
    const { ui, sent, step } = fakeUi(g);
    const m = makeOverlay(ui, 'craft', 'pot') as InstanceType<typeof CraftMenu>;
    m.tap(960, 345);
    step(m, {});
    expect(sent).toContainEqual({ c: 'craft', recipe: 'bread' });
    expect(craft(g, 'bread')).toBe(true);
    expect(count(g, 'bread')).toBe(2);
  });

  it('Down past the last recipe reaches Done, and Space there closes the table without making anything', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const { ui, sent, step } = fakeUi(g);
    const m = new CraftMenu(ui, 'table');
    const n = (m as any).list.length as number;
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) step(m, { y: 1 });
    expect((m as any).sel).toBe(n);
    step(m, { act: true });
    expect(m.done).toBe(true);
    expect(sent).toEqual([]);
  });
});

const { ShopMenu, JukeboxMenu } = await import('../src/game/ui/menus/shop.ts');

describe('shops and the prize counter (issue 23)', () => {
  it('the prize counter: Down past the last prize reaches Done, and Space there leaves without buying', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const { ui, sent, step } = fakeUi(g);
    const m = new ShopMenu(ui, 'prizes');
    step(m, {});
    const n = (m as any).list.length as number;
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n + 1 && (m as any).sel !== n; i++) step(m, { y: 1 });
    expect((m as any).sel).toBe(n);
    step(m, { act: true });
    expect(m.done).toBe(true);
    expect(sent).toEqual([]);
  });

  it('Space again and again on a prize only ever asks, with No first; it never buys or leaves on its own', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.pouch.ticket = 99;
    const { ui, sent, step } = fakeUi(g);
    const m = new ShopMenu(ui, 'prizes');
    step(m, {});
    for (let i = 0; i < 6; i++) step(m, { act: true });
    expect(sent).toEqual([]);
    expect(m.done).toBe(false);
  });

  it('selling the last of a row keeps the cursor on the rows, not on Done', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.bag[10] = { id: 'log', n: 5 };
    g.s.bag[11] = { id: 'coal', n: 5 };
    const { ui, step } = fakeUi(g);
    const m = new ShopMenu(ui, 'shop');
    step(m, { x: 1 });
    expect((m as any).tab).toBe('sell');
    const n = (m as any).list.length as number;
    expect(n).toBeGreaterThan(1);
    while ((m as any).sel !== n - 1) step(m, { y: 1 });
    // the last row sells away under the cursor
    const last = (m as any).list[n - 1].at as number;
    g.s.bag[last] = null;
    step(m, {});
    expect((m as any).list.length).toBe(n - 1);
    expect((m as any).sel).toBe(n - 2);
  });

  it('the jukebox: Done after the usual music, and Done alone when she has no discs', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const { ui, step } = fakeUi(g);
    const none = new JukeboxMenu(ui);
    step(none, { act: true });
    expect(none.done).toBe(true);

    g.s.pouch.disc_gum = 1;
    const m = new JukeboxMenu(ui);
    step(m, { y: 1 });
    step(m, { y: 1 });
    expect(m.done).toBe(false);
    step(m, { act: true });
    expect(m.done).toBe(true);
  });
});
