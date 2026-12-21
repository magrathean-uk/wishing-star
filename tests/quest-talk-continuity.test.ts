import { give, take } from '../src/core/bag.ts';
import { count } from '../src/core/cond.ts';
import { describe, expect, it } from 'vitest';
import { startQuest, talkTo } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import { choose, skipTalk, stepTalk } from '../src/core/talk.ts';
import type { QuestDef } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const quest = (id: string, steps: QuestDef['steps'], extra: Partial<QuestDef> = {}): QuestDef => ({
  id,
  name: id,
  kind: 'main',
  region: 'home',
  giver: 'woody',
  visible: '',
  steps,
  ...extra,
});
function game(defs: QuestDef[]) {
  const c = { ...content, quests: Object.fromEntries(defs.map((d) => [d.id, d])), questOrder: defs.map((d) => d.id) };
  const g = newGame(c, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  return g;
}

describe('quest conversation continuity', () => {
  it('checks all of Hamm’s items again after the player declines and stores the sea glass', () => {
    const g = game([content.quests.sq_hamm_shiny!]);
    const id = 'sq_hamm_shiny';
    give(g, 'shell_spiral', 2);
    give(g, 'sea_glass', 1);
    const tickets = count(g, 'ticket');
    startQuest(g, id);
    g.s.quests[id]!.step = 2;
    expect(take(g, 'sea_glass', 1)).toBe(true);
    talkTo(g, 'hamm');
    skipTalk(g);
    expect(g.rt.nudge).toContain('1 more');
    expect(g.s.quests[id]?.step).toBe(2);
    expect(count(g, 'shell_spiral')).toBe(2);
    expect(count(g, 'ticket')).toBe(tickets);
    give(g, 'sea_glass', 1);
    talkTo(g, 'hamm');
    skipTalk(g);
    expect(g.s.quests[id]?.step).toBe(3);
    expect(count(g, 'shell_spiral')).toBe(0);
    expect(count(g, 'ticket')).toBe(tickets + 1);
  });
  it('continues through steps, close and linked quest, awarding each once', () => {
    const g = game([
      quest(
        'a',
        [
          { t: 'talk', who: 'woody', say: ['woody: First'] },
          { t: 'talk', who: 'woody', say: ['woody: Second'] },
        ],
        { close: ['woody: Done'], rewards: { start: 'b', emeralds: 3 } },
      ),
      quest('b', [{ t: 'talk', who: 'woody', say: ['woody: Next'] }], { rewards: { emeralds: 2 } }),
    ]);
    startQuest(g, 'a');
    const coins = g.s.emeralds;
    expect(talkTo(g, 'woody')).toBe(true);
    skipTalk(g);
    expect(g.s.quests.a?.done).toBe(true);
    expect(g.s.quests.b?.done).toBe(true);
    expect(g.s.emeralds).toBe(coins + 5);
    expect(g.rt.talk).toBeNull();
    expect(talkTo(g, 'woody')).toBe(false);
    expect(g.s.emeralds).toBe(coins + 5);
  });

  it('continues from a step already recorded in an older save', () => {
    const g = game([
      quest(
        'a',
        [
          { t: 'talk', who: 'woody', say: ['woody: Earlier'] },
          { t: 'talk', who: 'woody', say: ['woody: Now'] },
        ],
        { close: ['woody: Finished'] },
      ),
    ]);
    g.s.quests.a = { step: 1, n: 0 };
    talkTo(g, 'woody');
    skipTalk(g);
    expect(g.s.quests.a?.done).toBe(true);
    expect(g.s.quests.a?.times).toBe(1);
  });

  it('stops at another speaker and does not hand over items automatically', () => {
    const g = game([
      quest('a', [
        { t: 'talk', who: 'woody', say: ['woody: Hello'] },
        { t: 'talk', who: 'jessie', say: ['jessie: Hello'] },
        { t: 'deliver', to: 'jessie', item: 'apple', n: 1, say: ['jessie: Thanks'] },
      ]),
    ]);
    startQuest(g, 'a');
    talkTo(g, 'woody');
    skipTalk(g);
    expect(g.s.quests.a?.step).toBe(1);
    expect(g.rt.talk).toBeNull();
    talkTo(g, 'jessie');
    skipTalk(g);
    expect(g.s.quests.a?.step).toBe(2);
    expect(g.rt.talk).toBeNull();
  });

  it('waits for a fresh interaction before a step with a cost', () => {
    const g = game([
      quest('a', [
        { t: 'talk', who: 'woody', say: ['woody: Hello'] },
        { t: 'talk', who: 'woody', say: ['woody: Trade'], fx: { emeralds: -1 } },
      ]),
    ]);
    startQuest(g, 'a');
    g.s.emeralds = 5;
    talkTo(g, 'woody');
    skipTalk(g);
    expect(g.s.quests.a?.step).toBe(1);
    expect(g.s.emeralds).toBe(5);
    expect(g.rt.talk).toBeNull();
    talkTo(g, 'woody');
    skipTalk(g);
    expect(g.s.emeralds).toBe(4);
  });

  it.each([true, false])('offers a ready delivery from the bag in this conversation, accepted = %s', (accept) => {
    const g = game([
      quest(
        'a',
        [
          { t: 'talk', who: 'woody', say: ['woody: Could I have two apples?'] },
          { t: 'fetch', item: 'apple', n: 2 },
          { t: 'deliver', item: 'apple', n: 2, to: 'woody', say: ['woody: Thanks!'] },
          { t: 'talk', who: 'woody', say: ['woody: Let’s play!'] },
        ],
        { close: ['woody: All done!'] },
      ),
    ]);
    give(g, 'apple', 2);
    const before = count(g, 'apple');
    startQuest(g, 'a');
    talkTo(g, 'woody', 42);
    stepTalk(g, true, 0, false);
    stepTalk(g, true, 0, false);
    expect(g.rt.talk?.npc).toBe(42);
    expect(g.rt.talk?.choices).toEqual(['Give', 'Not now']);
    expect(count(g, 'apple')).toBe(before);
    if (accept) {
      choose(g, 0);
      expect(g.rt.talk?.text).toBe('Thanks!');
      expect(count(g, 'apple')).toBe(before);
      skipTalk(g);
      expect(count(g, 'apple')).toBe(before - 2);
      expect(g.s.quests.a?.times).toBe(1);
    } else {
      stepTalk(g, false, 0, true);
      stepTalk(g, false, 0, true);
      expect(count(g, 'apple')).toBe(before);
      expect(g.s.quests.a?.step).toBe(2);
      expect(g.rt.talk).toBeNull();
      talkTo(g, 'woody', 42);
      skipTalk(g);
      expect(count(g, 'apple')).toBe(before - 2);
      expect(g.s.quests.a?.times).toBe(1);
    }
  });

  it('keeps choices interactive before advancing', () => {
    const g = game([
      quest('a', [
        {
          t: 'talk',
          who: 'woody',
          say: [{ l: 'woody: Choose', choices: [{ text: 'Yes', fx: { flags: ['yes'] } }, { text: 'No' }] }],
        },
        { t: 'talk', who: 'woody', say: ['woody: Afterwards'] },
      ]),
    ]);
    startQuest(g, 'a');
    talkTo(g, 'woody');
    expect(g.rt.talk?.choices).toEqual(['Yes', 'No']);
    choose(g, 1);
    expect(g.s.flags.yes).toBeFalsy();
    expect(g.rt.talk?.text).toBe('Afterwards');
    skipTalk(g);
    expect(g.s.quests.a?.done).toBe(true);
  });
});
