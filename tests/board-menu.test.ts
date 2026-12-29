// The jobs board's own page. In play the page opens before the rules are asked (UI.answerAsk), so it has to give the
// reason itself when a running Wanted poster is why there is nothing to take.
import { describe, expect, it } from 'vitest';
import { boardJobs } from '../src/core/island.ts';
import { newGame } from '../src/core/state.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { fakeUi, stub } from './menu-harness.ts';

const { BoardMenu } = await import('../src/game/ui/menus/board.ts');

/** Every job was done today, except the one that is running. */
function noJobs(running?: string): Game {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.s.flags.bounty_open = 1;
  for (const id of g.c.questOrder) g.s.quests[id] = { step: 0, n: 0, done: true, day: g.s.day };
  if (running) g.s.quests[running] = { step: 0, n: 0 };
  expect(boardJobs(g)).toEqual([]);
  return g;
}
/** The words on the page when it opens. */
function page(g: Game): string[] {
  const { ui } = fakeUi(g);
  const words: string[] = [];
  const add = new Proxy(stub(), {
    get: (t, k) =>
      k === 'text'
        ? (_x: number, _y: number, line: string) => {
            words.push(line);
            return stub();
          }
        : t[k],
  });
  new BoardMenu(new Proxy(ui, { get: (t, k) => (k === 'add' ? add : t[k]) }));
  return words;
}

describe('the jobs board with nothing to take', () => {
  it('says to finish the Wanted poster that is running', () => {
    const words = page(noJobs('b_zombies'));
    expect(words).toContain('No new posters. Finish the one you have.');
    expect(words.join(' ')).not.toContain('Come back tomorrow');
  });
  it.each([undefined, 'j_logs'])('says to come back tomorrow when no poster runs (running: %s)', (running) => {
    expect(page(noJobs(running))).toContain('No jobs now.\nCome back tomorrow!');
  });
});
