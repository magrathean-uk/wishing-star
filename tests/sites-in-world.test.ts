import { describe, it, expect } from 'vitest';
import { count } from '../src/core/cond.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { findTarget } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';
import { clickAt, Walk } from '../src/game/three/walk.ts';

const sites = Object.values(content.areas).flatMap((a) => a.sites.map((site) => ({ a, site, id: site.id })));
const list = (v?: string | string[]) => (v ? (Array.isArray(v) ? v : [v]) : []);

describe('every hand-over spot', () => {
  it.each([106.5, 108.5])('can build the raft from the east bank starting at %s', (x) => {
    const g = newGame(content, { hero: 'ellie', seed: 82 });
    const site = content.areas.island!.sites.find((b) => b.id === 'raft')!;
    const stage = content.quests.p_raft!.steps.findIndex((st) => st.t === 'site');
    Object.assign(g.s, {
      area: 'island',
      x,
      y: 36.5,
      shards: 6,
      tracked: 'p_raft',
      quests: { p_raft: { step: stage, n: 0 } },
    });
    Object.assign(g.rt, { mode: 'play', cut: null, talk: null, q: [], spawnT: 1e6, npcs: [], mobs: [], beasts: [] });
    let slot = 9;
    for (const [id, n] of Object.entries(site.needs)) g.s.bag[slot++] = { id, n };
    rebuildArea(g, 'island');
    const click = clickAt(g, { x: 105.5, y: 36.5 })!;
    expect(click).toMatchObject({ kind: 'site', id: 'raft' });
    const walk = new Walk();
    expect(walk.request(g, click)).toBe(true);
    for (let i = 0; i < 100 && walk.aim; i++) {
      const input = { ...NO_INPUT };
      walk.step(g, input);
      step(g, input);
    }
    expect(g.s.flags.site_raft).toBe(1);
    expect(g.s.x).toBeGreaterThanOrEqual(106);
  });

  it.each(sites)('$id can use carried materials, without putting anything on a button', ({ a, site }) => {
    const g = newGame(content, { hero: 'ellie', seed: 82 });
    const { s, rt } = g;
    Object.assign(s, { area: a.id, x: site.at.x + 0.5, y: site.at.y + 0.5, dir: 'down', tracked: null, quests: {} });
    Object.assign(rt, { mode: 'play', cut: null, talk: null, q: [], spawnT: 1e6, npcs: [], beasts: [], mobs: [] });
    for (const id of list(site.if?.done)) s.quests[id] = { step: 0, n: 0, done: true };
    for (const id of list(site.if?.flag)) s.flags[id] = 1;
    if (site.if?.active) s.quests[site.if.active] = { step: 0, n: 0 };
    for (const q of Object.values(content.quests)) {
      const step = q.steps.findIndex((st) => st.t === 'site' && st.site === site.id);
      if (step < 0) continue;
      s.tracked = q.id;
      s.quests[q.id] = { step, n: 0 };
      break;
    }
    // Some projects occupy the same spot in successive stages.
    for (const prior of a.sites) {
      if (prior === site) break;
      if (prior.at.x === site.at.x && prior.at.y === site.at.y) s.flags[prior.flag] = 1;
    }
    s.bag.fill(null);
    s.bag[0] = { id: 'apple', n: 1 };
    let slot = 9;
    const needs = Object.entries(site.needs);
    for (const [id, n] of needs) s.bag[slot++] = { id, n: n + 1 };
    const last = s.bag[slot - 1]!;
    last.n -= 2;
    if (!last.n) s.bag[slot - 1] = null;
    rebuildArea(g, a.id);
    const start = structuredClone(s.bag);
    expect(clickAt(g, site.at)).toMatchObject({ kind: 'site', id: site.id });
    expect(findTarget(g)).toMatchObject({ kind: 'site', site: { id: site.id }, hint: 'needs' });
    step(g, { ...NO_INPUT, act: true });
    expect(s.flags[site.flag]).toBeFalsy();
    expect(s.bag).toEqual(start);
    expect(g.ev).toContainEqual({ t: 'open', ui: 'site', arg: site.id });
    // The missing supplies need not be in the original slot.
    s.bag[37] = { id: last.id, n: 2 };
    expect(findTarget(g).hint).toMatch(/^(fix|build)$/);
    step(g, { ...NO_INPUT, act: true });
    expect(s.flags[site.flag]).toBe(1);
    expect(s.bag[0]).toEqual({ id: 'apple', n: 1 });
    for (const [id] of needs) expect(count(g, id), id).toBe(1);
    expect(g.ev.filter((e) => e.t === 'act' && e.kind === 'build' && e.id === site.id)).toHaveLength(1);
  });
});
