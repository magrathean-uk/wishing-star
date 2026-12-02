// Review words-67 (D26): the player names nobody. Chapter 2's chicken and chapter 7's three little creepers used to
// ask "You pick!" with choices that set nothing and whose names appeared nowhere. Both questions are gone.
import { describe, expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import type { Line } from '../src/core/types.ts';

const NAMES = ['Nugget', 'Mrs Feathers', 'Hop, Skip and Jump', 'Pat, Pit and Pot'];

const lines = (id: string): Line[] => {
  const q = content.quests[id];
  expect(q, id).toBeTruthy();
  return q.steps.flatMap((s) => s.say ?? []);
};

describe('no naming prompts that do nothing', () => {
  for (const id of ['ch2', 'ch7']) {
    it(`${id} offers none of the old name choices and never asks for a name`, () => {
      for (const ln of lines(id)) {
        if (typeof ln === 'string') continue;
        expect(ln.l).not.toMatch(/you pick|what shall i call|needs a name/i);
        for (const c of ln.choices ?? []) expect(NAMES).not.toContain(c.text);
      }
    });
  }
  it('the granny crow still lets her choose a name', () => {
    const all = Object.values(content.quests).flatMap((q) => q.steps.flatMap((s) => s.say ?? []));
    const named = all.some(
      (ln) =>
        typeof ln !== 'string' &&
        (ln.choices ?? []).some((c) => (c.fx?.flags ?? []).length > 0 && /name|call/i.test(ln.l)),
    );
    expect(named).toBe(true);
  });
});
