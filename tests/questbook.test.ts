// The quest book's Next and Big goal lines: a tool she can really get with a true verb, and a friend who is open now.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { nextTool, openFriend } from '../src/game/ui/menus/questbook.ts';

const fresh = (): Game => newGame(content, { seed: 7, hero: 'ellie' });
const done = (g: Game, id: string): void => {
  g.s.quests[id] = { step: 0, n: 0, done: true };
};

describe('quest book: Next', () => {
  it('never says Find the bucket in the first minute, or names a tool she cannot get yet', () => {
    const g = fresh();
    expect(nextTool(g)).not.toMatch(/bucket|wellies|boat|rod/);
    expect(nextTool(g)).toBe('Make the wooden axe');
  });

  it('is empty when every tool she can get is in the pouch', () => {
    const g = fresh();
    g.s.pouch.wood_axe = 1;
    expect(nextTool(g)).toBe('');
  });

  it('says Make for a tool she knows the recipe of', () => {
    const g = fresh();
    g.s.pouch.wood_axe = 1;
    g.s.recipes.push('wood_pick');
    expect(nextTool(g)).toBe('Make the wooden pickaxe');
    g.s.pouch.stone_pick = 1;
    g.s.recipes.push('bucket');
    expect(nextTool(g)).toBe('Make the bucket');
  });

  it('says Find for wellies once the quest that hands them out is open', () => {
    const g = fresh();
    g.s.pouch.wood_axe = 1;
    expect(nextTool(g)).toBe('');
    g.s.quests.ch3 = { step: 0, n: 0 };
    expect(nextTool(g)).toBe('Find the wellies');
    g.s.pouch.wellies = 1;
    expect(nextTool(g)).toBe('');
  });
});

describe('quest book: Big goal', () => {
  it('names no friend at the start', () => {
    expect(openFriend(fresh())).toBeUndefined();
  });

  it('does not name Woody before his quest is open', () => {
    const g = fresh();
    done(g, 'ch1');
    g.s.shards = 4;
    expect(openFriend(g)).toBe('buzz');
  });

  it('names Woody once chapter 5 is done', () => {
    const g = fresh();
    done(g, 'ch5');
    expect(openFriend(g)).toBe('woody');
    g.s.heroes.push('woody');
    expect(openFriend(g)).not.toBe('woody');
  });
});
