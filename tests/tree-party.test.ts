import { describe, expect, it } from 'vitest';
import { changeTicks, entrance, setList, songLength } from '../src/core/concert.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import {
  canReplayConcert,
  canSkip,
  replayConcert,
  replayFinale,
  skipCut,
  startCut,
  stepCut,
} from '../src/core/cutscene.ts';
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
  it('keeps a first-time exit on the letter and photo path and leaves the secret quest locked', () => {
    const g = tree();
    g.rt.concertEnabled = true;
    startCut(g, 'finale');
    for (let i = 0; i < 8000 && !g.rt.cut?.concert; i++) {
      if (g.rt.talk) skipTalk(g);
      else stepCut(g, false);
    }
    expect(g.rt.cut?.concert?.song).toBe(0);
    expect(g.s.flags.tree_lit).toBe(1);
    expect(g.rt.cut!.actors.bandit).toBeUndefined();
    expect(g.rt.cut?.concert?.entrance).toBe(0);
    expect(canSkip(g)).toBe(false);
    stepCut(g, true);
    expect(g.rt.cut?.concert?.song).toBe(0);
    step(g, { ...NO_INPUT, back: true, holdX: true });
    expect(g.rt.cut?.concert).toBeUndefined();
    for (let i = 0; i < 4000 && !g.rt.talk?.text.includes('so proud'); i++) {
      if (g.rt.talk) skipTalk(g);
      else stepCut(g, false);
    }
    expect(g.rt.talk?.text).toContain('so proud');
    skipTalk(g);
    for (let i = 0; i < 20 && g.rt.cut; i++) stepCut(g, false);
    expect(g.s.flags.finalePending).toBe(1);
    expect(g.s.flags.huntrix).toBeFalsy();
    expect(g.s.quests.secret?.done).toBeFalsy();
    expect(g.ev.filter((e) => e.t === 'open' && e.ui === 'finale')).toHaveLength(1);
  });

  it('offers a replay on an old finished save, returns to the same spot and cannot duplicate a reward', () => {
    const g = tree();
    expect(canReplayConcert(tree(true))).toBe(false);
    g.rt.concertEnabled = true;
    replayConcert(g);
    expect(g.rt.cut).toBeNull();
    Object.assign(g.s.flags, { tree_lit: 1, postgame: 1, finalePending: 3 });
    expect(canReplayConcert(g)).toBe(false);
    delete g.s.flags.finalePending;
    enterArea(g, 'cottage', 4.5, 5.5, 'right');
    const snap = structuredClone(g.s);
    g.ev.length = 0;
    g.rt.saveDue = false;
    replayConcert(g);
    const spin = (n = 21) => {
      for (let i = 0; i < n; i++) step(g, NO_INPUT);
    };
    spin();
    expect(g.rt.cut?.concert?.song).toBe(0);
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.cut?.concert?.song).toBe(0);
    expect(g.rt.cut?.concert?.entrance).toBeUndefined();
    spin(51);
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.cut?.concert?.song).toBe(1);
    spin(changeTicks + 21);
    step(g, { ...NO_INPUT, mx: -1 });
    expect(g.rt.cut?.concert?.song).toBe(0);
    spin();
    step(g, { ...NO_INPUT, back: true });
    expect(g.rt.cut).toBeNull();
    expect(g.rt.mode).toBe('play');
    expect(g.rt.saveDue).toBe(false);
    expect(g.s).toEqual(snap);
    expect(g.ev.filter((e) => e.t !== 'music')).toEqual([{ t: 'sfx', id: 'twinkle' }]);
  });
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
    rt.concertEnabled = true;
    expect(findTarget(g).hint).toBe('replay');
    s.counts.presents = 2;
    const snap = structuredClone(s);
    const saved = JSON.parse(serialize(g));
    replayFinale(g);
    expect(canSkip(g)).toBe(true);
    let lines = 0;
    const length = setList.reduce((n, song) => n + Math.round(songLength(song) * 60), 0);
    const songs: number[] = [];
    for (let i = 0; i < 8000 + length + entrance.play * 60 && rt.cut; i++) {
      const show = rt.cut.concert;
      if (show && show.song !== songs.at(-1)) songs.push(show.song);
      if (show && songs.length === 4) {
        expect(show.entrance).toBeUndefined();
        expect(JSON.parse(serialize(g))).toEqual(saved);
        stepCut(g, false, true);
        continue;
      }
      if (rt.talk) {
        lines++;
        expect(JSON.parse(serialize(g))).toEqual(saved);
        if (skip) skipCut(g);
        else skipTalk(g);
      } else stepCut(g, false);
    }
    expect(rt.cut).toBeNull();
    expect(lines).toBe(skip ? 1 : 8);
    expect(songs).toEqual(skip ? [] : [0, 1, 2, 0]);
    expect(rt.mode).toBe('play');
    expect(rt.q).toHaveLength(0);
    expect(g.ev.filter((e) => e.t === 'music').at(-1)).toEqual({ t: 'music', id: '' });
    expect(g.ev.some((e) => e.t === 'open' || e.t === 'reward')).toBe(false);
    expect(g.s).toEqual(snap);
    expect([rt.px, rt.py]).toEqual([s.x, s.y]);
  });
});
