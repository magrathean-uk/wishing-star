import { describe, expect, it } from 'vitest';
import { canSkip, replayFinale, skipCut, startCut, stepCut } from '../src/core/cutscene.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { skipTalk } from '../src/core/talk.ts';
import { content } from '../src/data/content.ts';

function tree(finished = false) {
  const g = newGame(content, { seed: 17, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  if (finished) Object.assign(g.s.flags, { tree_lit: 1, postgame: 1, 'seen:finale': 1 });
  enterArea(g, 'island', 78.5, 59.5, 'up');
  return g;
}

describe('the Wishing Star party', () => {
  it('lights the square and celebrates before asking a child to advance the first line', () => {
    const g = tree();
    replayFinale(g);
    expect(g.rt.cut).toBeNull();
    startCut(g, 'finale');
    for (let i = 0; i < 240 && !g.rt.talk; i++) stepCut(g, false);
    expect(g.rt.talk?.text).toContain('shines again');
    expect(g.s.flags.tree_lit).toBe(1);
    expect(g.ev.filter((e) => e.t === 'fx' && e.id === 'boom')).toHaveLength(4);
    expect(canSkip(g)).toBe(false);
    skipCut(g);
    expect(g.s.flags.finalePending).toBe(1);
    expect(g.s.flags['seen:finale']).toBe(1);
  });

  it.each([false, true])('replays at the lit tree with no change to the save, skip = %s', (skip) => {
    const g = tree(true);
    const { s, rt } = g;
    expect(findTarget(g).hint).toBe('replay');
    s.counts.presents = 2;
    const snap = structuredClone(s);
    const saved = JSON.parse(serialize(g));
    replayFinale(g);
    expect(canSkip(g)).toBe(true);
    let lines = 0;
    for (let i = 0; i < 8000 && rt.cut; i++) {
      if (rt.talk) {
        lines++;
        expect(JSON.parse(serialize(g))).toEqual(saved);
        if (skip) skipCut(g);
        else skipTalk(g);
      } else stepCut(g, false);
    }
    expect(rt.cut).toBeNull();
    expect(lines).toBe(skip ? 1 : 8);
    expect(rt.mode).toBe('play');
    expect(rt.q).toHaveLength(0);
    expect(g.ev.filter((e) => e.t === 'music').at(-1)).toEqual({ t: 'music', id: '' });
    expect(g.ev.some((e) => e.t === 'open' || e.t === 'reward')).toBe(false);
    expect(g.s).toEqual(snap);
    expect([rt.px, rt.py]).toEqual([s.x, s.y]);
  });
});
