import type { Content } from '../../src/core/types.ts';

// Accept incomplete historical reports as input, but never as evidence of
// completion. Use the same checks when producing and reading solver.json.
export interface SolverProof {
  run?: number;
  hero?: string;
  swapTo?: string;
  done?: boolean;
  swapped?: boolean;
  stuck?: unknown;
  gaveUp?: Record<string, unknown> | null;
  rewards?: { kind?: string; id?: string }[];
  completed?: string[];
  /** run 3: finds, stall collectibles and `mini:<game>` third stars it never got */
  collectLeft?: string[];
}

/** What run 3 may leave uncollected, each with its reason beside it. Empty: nothing is excused. */
const MAY_BE_LEFT: string[] = [];
/** What run 3 should have collected and did not. */
export const uncollected = (left: string[]): string[] => left.filter((key) => !MAY_BE_LEFT.includes(key));

export function proofErrors(c: Content, runs: SolverProof[]): string[] {
  const starters = Object.values(c.heroes)
    .filter((h) => h.starter)
    .map((h) => h.id);
  const friends = Object.values(c.heroes)
    .filter((h) => !h.starter)
    .map((h) => h.id);
  const errors: string[] = [];
  if (starters.length !== 6 || friends.length !== 8) errors.push('Expected six starters and eight friends');
  const missing = new Set([...starters.map((id) => '1:' + id), ...friends.map((id) => '2:' + id), '3:ellie']);
  for (const r of runs) {
    const id = r.run + ':' + (r.run === 2 ? r.swapTo : r.hero);
    const fail = (reason: string) => errors.push(id + ' ' + reason);
    if (!missing.delete(id)) fail('duplicate or unexpected run');
    if (r.stuck !== null || r.done !== true) fail('did not finish');
    if (!r.gaveUp || typeof r.gaveUp !== 'object' || Array.isArray(r.gaveUp) || Object.keys(r.gaveUp).length)
      fail('parked or missing work');
    if (!Array.isArray(r.rewards) || r.rewards.filter((e) => e.kind === 'quest' && e.id === 'finale').length !== 1)
      fail('expected one finale');
    if (r.run === 2) {
      if (
        r.hero !== 'ellie' ||
        !r.swapTo ||
        r.swapped !== true ||
        !r.rewards?.some((e) => e.kind === 'hero' && e.id === r.swapTo)
      )
        fail('missing own unlock or mirror swap');
    } else if (r.swapTo !== undefined || r.swapped !== false) fail('unexpected swap');
    if (r.run === 3) {
      const completed = new Set(r.completed);
      const left = c.questOrder.filter((q) => !completed.has(q));
      if (left.length) fail('missing quests ' + left.join(' '));
      if (!Array.isArray(r.collectLeft)) fail('no record of the collections');
      else if (uncollected(r.collectLeft).length) fail('never collected ' + uncollected(r.collectLeft).join(' '));
    }
  }
  if (missing.size) errors.push('Missing runs ' + [...missing].join(' '));
  return errors;
}
