// The data check itself: it must catch a star that leads away from a find, and a letter nobody ever gets.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { validate } from '../tools/check/validate.ts';

const about = (c: Content, words: string): string[] => validate(c).problems.filter((p) => p.includes(words));

describe('the data check', () => {
  it('names a find step whose mark is in another area than its find', () => {
    const words = 'is not in the area of a drop';
    expect(about(content, words)).toEqual([]);
    const def = content.quests.sq_daddy_fossil!;
    const steps = def.steps.map((s) => (s.mark === 'fossil_spot' ? { ...s, mark: 'mine_mouth' } : s));
    const wrong = { ...content, quests: { ...content.quests, [def.id]: { ...def, steps } } };
    expect(about(wrong, words)).toHaveLength(1);
  });

  it('names a letter that nothing sends', () => {
    const words = 'no quest or scene sends it';
    expect(about(content, words)).toEqual([]);
    const lost = { ...content.letters.gabby_1!, id: 'lost_letter' };
    expect(about({ ...content, letters: { ...content.letters, lost_letter: lost } }, words)).toHaveLength(1);
  });
});
