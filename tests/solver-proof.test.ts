import { expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import { proofErrors, type SolverProof } from '../tools/check/solver-proof.ts';

function complete(): SolverProof[] {
  const story = { done: true, stuck: null, gaveUp: {}, swapped: false, rewards: [{ kind: 'quest', id: 'finale' }] };
  const records: SolverProof[] = Object.values(content.heroes).map((h) =>
    h.starter
      ? { ...story, run: 1, hero: h.id }
      : {
          ...story,
          run: 2,
          hero: 'ellie',
          swapTo: h.id,
          swapped: true,
          rewards: [...story.rewards, { kind: 'hero', id: h.id }],
        },
  );
  return [...records, { ...story, run: 3, hero: 'ellie', completed: content.questOrder, collectLeft: [] }];
}

it('requires each of the 15 distinct identities, not the count alone', () => {
  const reports = complete();
  expect(reports).toHaveLength(15);
  expect(proofErrors(content, reports)).toEqual([]);
  reports[1] = reports[0]!;
  expect(proofErrors(content, reports).join(' ')).toMatch(/duplicate .*Missing runs/);
});
it('does not pool a missing finale with another story or accept a duplicate award', () => {
  const runs = complete();
  const a = runs[0]!,
    b = runs[1]!;
  a.rewards = [];
  b.rewards = [...b.rewards!, ...b.rewards!];
  expect(proofErrors(content, runs)).toHaveLength(2);
});
it('requires the named unlock and mirror swap in each friend run', () => {
  const runs = complete();
  const [a, b] = runs.filter((r) => r.run === 2);
  a!.rewards = b!.rewards;
  b!.swapped = false;
  expect(proofErrors(content, runs)).toHaveLength(2);
});
it('rejects parked, stopped, incomplete and missing evidence even after a clean exit', () => {
  const runs = complete();
  runs[0]!.gaveUp = { quest: 'blocked' };
  runs[1]!.stuck = 'blocked';
  runs[2]!.done = false;
  delete runs[3]!.gaveUp;
  runs.at(-1)!.completed = content.questOrder.slice(1);
  expect(proofErrors(content, runs)).toHaveLength(5);
});
it('rejects a collection run that left a find or a third star behind, or does not say', () => {
  const runs = complete();
  runs.at(-1)!.collectLeft = ['sticker.tr_coin', 'mini:keepy'];
  expect(proofErrors(content, runs)).toEqual(['3:ellie never collected sticker.tr_coin mini:keepy']);
  delete runs.at(-1)!.collectLeft;
  expect(proofErrors(content, runs)).toEqual(['3:ellie no record of the collections']);
});
