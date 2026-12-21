import { expect, it } from 'vitest';
import { startQuest } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { Bot } from '../tools/check/planner.ts';

it('keeps the pink flowers while making room for the yellow flowers at the café', () => {
  const g = newGame(content, { hero: 'ellie', seed: 7 });
  startQuest(g, 'sq_mimmy_flowers');
  const s = g.s;
  s.chests = {};
  s.bag.fill({ id: 'log', n: 10 });
  const spare = s.bag.length - 2;
  s.bag[spare] = { id: 'shell_pink', n: 2 };
  s.bag[spare + 1] = { id: 'flower_pink', n: 2 };
  s.drops.push({ area: s.area, x: s.x, y: s.y, id: 'flower_yellow', n: 2 });
  const bot = new Bot(g, { run: 1, maxSteps: 600 });
  bot.decide();
  const walk = bot.obtain('flower_yellow', 2);
  if (!walk || !('next' in walk)) throw Error('Expected a walk to the flowers');
  walk.next();
  expect(bot.inp.cmd).toEqual({ c: 'drop', slot: spare });
});
