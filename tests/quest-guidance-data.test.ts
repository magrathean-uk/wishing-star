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

  it('names a job that waits for a flag nothing sets', () => {
    const words = 'nothing sets flag';
    expect(about(content, words)).toEqual([]);
    const island = content.areas.island!;
    const sites = island.sites.map((s) => (s.id === 'north_bridge' ? { ...s, if: { flag: 'plan_nrth' } } : s));
    const wrong = { ...content, areas: { ...content.areas, island: { ...island, sites } } };
    expect(about(wrong, words)).toEqual(['ref: site north_bridge: nothing sets flag "plan_nrth"']);
  });

  it('names an object that has no picture', () => {
    const words = 'no atlas frame';
    expect(about(content, words)).toEqual([]);
    const objects = { ...content.objects, new_tree: { ...content.objects.oak!, id: 'new_tree' } };
    expect(about({ ...content, objects }, words)).toEqual(['art: object "new_tree": no atlas frame "new_tree"']);
  });
});
