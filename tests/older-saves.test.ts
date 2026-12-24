// Saves from builds before the content stamp: a quest that is part way through goes on at the step it means today. The
// saves are made here from a new game. The step numbers are written out by hand, so a wrong number in the step maps of
// src/core/save.ts, or a quest step added without a new map, fails here.
import { describe, expect, it } from 'vitest';
import { newDay } from '../src/core/clock.ts';
import { load, serialize } from '../src/core/save.ts';
import { CONTENT_STAMP, newGame } from '../src/core/state.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

type Raw = Record<string, any>;
/** Quest, step in the old save, step today, and what that step is (null: back to the giver, after the last step). */
type Move = [id: string, from: number, to: number, at: object | null];

/** A save with one quest part way through, as builds 6 to 8 wrote it: version 2 and no content stamp. */
function oldSave(id: string, step: number): Raw {
  const raw: Raw = JSON.parse(serialize(newGame(content, { seed: 11, hero: 'bluey' })));
  raw.v = 2;
  delete raw.cs;
  raw.emeralds = 7;
  raw.quests[id] = { step, n: 1 };
  return raw;
}
/** The same from builds 1 to 5, which had no cups either. */
function firstSave(id: string, step: number): Raw {
  const raw = oldSave(id, step);
  delete raw.cups;
  return raw;
}
const open = (raw: Raw): Game => load(content, JSON.stringify(raw));

function expectStep(g: Game, id: string, to: number, at: object | null): void {
  expect(g.s.quests[id]!.step).toBe(to);
  expect(g.s.quests[id]!.done).toBeFalsy();
  const steps = content.quests[id]!.steps;
  if (at) expect(steps[to]).toMatchObject(at);
  else expect(steps.length).toBe(to);
}

describe('a save from builds 1 to 5', () => {
  const moves: Move[] = [
    ['ch1', 2, 2, { t: 'site', site: 'bush_bridge' }],
    ['ch1', 3, 5, { t: 'mini', game: 'keepy' }],
    ['ch1', 6, 8, { t: 'craft', item: 'ladder' }],
    ['ch2', 2, 2, { t: 'reach', place: 'grass_in' }],
    ['ch2', 3, 4, { t: 'fetch', item: 'feather' }],
    ['ch2', 4, 6, { t: 'site', site: 'pen_bing' }],
    ['ch3', 16, 16, { t: 'reach', place: 'cave_fall' }],
    ['ch3', 17, 19, { t: 'mini', game: 'puddles' }],
    ['ch3', 21, 23, { t: 'fetch', item: 'poppy' }],
    ['ch3', 22, 25, { t: 'craft', item: 'iron_ingot' }],
    ['ch4', 10, 10, { t: 'mini', game: 'targets' }],
    ['ch4', 11, 12, { t: 'defeat', mark: 'trail_spiders' }],
    ['ch4', 13, 14, { t: 'reach', place: 'trail_gum' }],
    ['ch4', 14, 16, { t: 'defeat', mark: 'herd_joey_3' }],
    ['ch4', 15, 17, { t: 'lead', animal: 'joey' }],
    ['ch4', 16, 19, { t: 'site', site: 'treehouse' }],
    ['ch5', 9, 9, { t: 'reach', place: 'far_fields' }],
    ['ch5', 10, 11, { t: 'fetch', item: 'wool' }],
    ['ch5', 11, 13, { t: 'talk', who: 'bo_peep' }],
    ['ch5', 12, 14, { t: 'craft', item: 'leather_helmet' }],
    ['ch6', 2, 1, { t: 'defeat', mark: 'sign_forest' }],
    ['ch6', 3, 3, { t: 'talk', who: 'grandad' }],
    ['ch6', 14, 14, { t: 'fetch', item: 'gold_ore' }],
    ['ch6', 15, 16, { t: 'defeat', mark: 'fossil_spot' }],
    ['ch6', 16, 18, { t: 'defeat', mark: 'cart_webs' }],
    ['ch7', 7, 7, { t: 'reach', place: 'ledge_web' }],
    ['ch7', 8, 9, { t: 'reach', place: 'ledge_crack' }],
    ['ch7', 9, 11, { t: 'reach', place: 'ledges_out' }],
    ['ch7', 10, 12, { t: 'craft', item: 'diamond_sword' }],
    ['ch7', 19, 20, null],
    ['sq_daddy_fossil', 2, 2, { t: 'mini', game: 'minecart' }],
    ['sq_daddy_fossil', 3, 4, null],
  ];
  it.each(moves)('moves %s from step %i to step %i', (id, from, to, at) => {
    const g = open(firstSave(id, from));
    expectStep(g, id, to, at);
    // what she had counted belonged to the old step
    if (from !== to) expect(g.s.quests[id]!.n).toBe(0);
  });
});

describe('a save from builds 6 to 8', () => {
  // where build 9 put a new step in, the save may already use the new numbers: she then does one step again at worst
  const moves: Move[] = [
    ['ch2', 5, 4, { t: 'fetch', item: 'feather' }],
    ['ch2', 6, 4, { t: 'fetch', item: 'feather' }],
    ['ch2', 7, 6, { t: 'site', site: 'pen_bing' }],
    ['ch3', 24, 24, { t: 'talk', who: 'grandad' }],
    ['ch4', 14, 14, { t: 'reach', place: 'trail_gum' }],
    ['ch5', 12, 12, { t: 'lead', animal: 'sheep' }],
    ['ch6', 2, 1, { t: 'defeat', mark: 'sign_forest' }],
    ['ch6', 16, 16, { t: 'defeat', mark: 'fossil_spot' }],
    ['ch7', 20, 20, null],
    ['ch7', 21, 20, null],
  ];
  it.each(moves)('moves %s from step %i to step %i', (id, from, to, at) => {
    expectStep(open(oldSave(id, from)), id, to, at);
  });

  it('leaves a quest alone when its find shows that build 9 wrote the step', () => {
    const raw = oldSave('ch2', 7);
    raw.flags['qd:ch2:4:0'] = 1;
    const g = open(raw);
    expectStep(g, 'ch2', 7, { t: 'lead', animal: 'chicken' });
    expect(g.s.quests.ch2!.n).toBe(1);
  });

  it('goes back to the giver only when the fossil has been handed over', () => {
    const raw = oldSave('sq_daddy_fossil', 3);
    expectStep(open(raw), 'sq_daddy_fossil', 4, null);
    raw.pouch.fossil = 1;
    expectStep(open(raw), 'sq_daddy_fossil', 3, { t: 'deliver', item: 'fossil' });
  });
});

describe('what the steps behind her left in an older save', () => {
  it('puts back the flags and recipes, and pays nothing twice', () => {
    const raw = firstSave('ch4', 16);
    for (const id of ['bow', 'arrow']) expect(raw.recipes).not.toContain(id);
    const g = open(raw);
    expect(g.s.flags.archery).toBe(1);
    expect(g.s.flags.treehouse_plan).toBe(1);
    expect(g.s.recipes).toEqual(expect.arrayContaining(['bow', 'arrow']));
    expect(g.s.emeralds).toBe(7);
    expect(g.s.shards).toBe(0);
  });

  it('puts back only what is behind her, and clears what a later step ended', () => {
    const before = open(oldSave('ch4', 7));
    expect(before.s.flags.archery).toBeUndefined();
    const raw = oldSave('ch5', 20);
    raw.flags.defence_on = 1;
    const g = open(raw);
    expect(g.s.flags.village_help).toBe(1);
    expect(g.s.flags.defence_on).toBeUndefined();
  });

  it("gives the key pieces of Dad's trail that the steps behind her dug up", () => {
    const raw = oldSave('sq_dad_trail', 3);
    expect(open(raw).s.pouch.key_piece).toBe(3);
    raw.pouch.key_piece = 2;
    expect(open(raw).s.pouch.key_piece).toBe(3);
    expect(open(oldSave('sq_dad_trail', 6)).s.pouch.key_piece).toBe(5);
    expect(open(oldSave('sq_dad_trail', 0)).s.pouch.key_piece).toBeUndefined();
  });
});

describe('a save with a content stamp', () => {
  // Every stamp a build has written, with steps restep would move in a save that has no stamp. Before CONTENT_STAMP goes
  // up, restep in src/core/save.ts must read the stamp of the save and map its steps with a step map made for that stamp.
  const stamps: Record<number, Move[]> = {
    9: [
      ['ch2', 5, 5, { t: 'reach', place: 'nest' }],
      ['ch2', 6, 6, { t: 'site', site: 'pen_bing' }],
      ['ch2', 7, 7, { t: 'lead', animal: 'chicken' }],
      ['ch6', 2, 2, { t: 'defeat', mark: 'sign_forest' }],
    ],
  };

  it('has a row here for the stamp of today', () => {
    expect(
      stamps[CONTENT_STAMP],
      `CONTENT_STAMP is now ${CONTENT_STAMP}: give restep a step map for saves with the stamp before it, then add a row for ${CONTENT_STAMP} here`,
    ).toBeDefined();
  });

  it.each(Object.entries(stamps).flatMap(([cs, moves]) => moves.map((m) => [Number(cs), ...m] as const)))(
    'stamp %i: %s step %i is step %i today',
    (cs, id, from, to, at) => {
      const raw = oldSave(id, from);
      raw.v = 3;
      raw.cs = cs;
      const g = open(raw);
      expect(
        g.s.quests[id]!.step,
        `restep in src/core/save.ts treats a save with stamp ${cs} as one without a stamp: give it a step map for stamp ${cs}`,
      ).toBe(to);
      expectStep(g, id, to, at);
    },
  );
});

describe('new post and an old save', () => {
  it('brings the wool letter to a save from before the letter was sent, and changes nothing else in it', () => {
    const raw = oldSave('ch6', 0);
    raw.quests = { ch5: { step: 99, n: 0, done: true }, sq_nanny_cat: { step: 99, n: 0, done: true } };
    raw.letters = ['bottle10'];
    raw.taken = { bottle_10: 1 };
    const g = open(raw);
    expect(g.s.emeralds).toBe(7);
    expect(g.s.letters).toEqual(['bottle10']);
    // The bottle behind the waterfall has its own note now, and is still there to find.
    const cave = Object.values(content.areas).flatMap((a) => a.objects.filter((o) => o.id === 'bottle_cave'));
    expect(cave.map((o) => o.d)).toEqual(['bottle10b']);
    expect(g.s.taken.bottle_cave).toBeUndefined();
    newDay(g, true);
    expect(g.s.inbox).toEqual(['nanny_1']);
    expect(open(JSON.parse(serialize(g))).s.inbox).toEqual(['nanny_1']);
  });
});
