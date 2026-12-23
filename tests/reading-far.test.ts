// The reading check reads the line that tells her where to go (a step's `far`) as strictly as the goal itself.
import { describe, expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import { checkReading } from '../tools/check/reading.ts';

/** The problems the check finds with this going line on the prologue's walk to the workshop. */
function problems(far: string): string[] {
  const def = content.quests.prologue!;
  const at = def.steps.findIndex((s) => s.t === 'talk' && s.who === 'grandad');
  const steps = def.steps.map((s, n) => (n === at ? { ...s, far } : s));
  const c = { ...content, quests: { ...content.quests, prologue: { ...def, steps } } };
  return checkReading(c, {}).problems.filter((p) => p.includes(`quest.prologue.step${at}.far`));
}

describe('the reading check on going lines', () => {
  it('names a hard word, and a line that does not start with a listed verb', () => {
    expect(problems('Go to the extraordinary atelier').join()).toContain('unknown word');
    expect(problems("{grandad}'s workshop. Follow the arrow.").join()).toContain('listed verb');
    expect(problems('Follow the arrow to {grandad}')).toEqual([]);
  });

  it('finds nothing wrong with the ones in the game', () => {
    expect(checkReading(content, {}).problems.filter((p) => /\.far\]/.test(p))).toEqual([]);
  });
});
