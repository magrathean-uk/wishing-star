// sq_mama_joeys, build 26: in the grove's hide post ring, facing Mama Koala one tile below, the friend who tags along
// stood nearer beside her and Space started hide and seek again instead of the hand-in. The tag-along friend comes last
// (package 89), so they never hide someone else she is talking to. Plain Node, no browser.
import { describe, expect, it } from 'vitest';
import { arrivalHint } from '../src/core/arrival.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { refreshNpcs } from '../src/core/npcs.ts';
import { joinAt } from '../src/core/spots.ts';
import { newGame } from '../src/core/state.ts';
import type { Game, Npc } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

/** Home on day 2 with Mum and a tag-along friend standing a little nearer to her than Mum is. */
function withGuest(x: number, y: number, dir: 'up' | 'down'): { g: Game; mum: Npc; guest: Npc } {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.rt.talk = null;
  g.rt.q = [];
  g.rt.mobs.length = 0;
  g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 }, ch1: { step: 99, n: 0, done: true, day: 1 } };
  g.s.flags.day2 = 1;
  g.s.day = 2;
  enterArea(g, 'island', 86.5, 74.5, 'up');
  refreshNpcs(g);
  rebuildArea(g, 'island');
  const mum = g.rt.npcs.find((n) => n.id === 'mum')!;
  expect(mum, 'Mum is home on day 2').toBeTruthy();
  g.s.x = x;
  g.s.y = y;
  g.s.dir = dir;
  mum.x = x;
  mum.y = y - 1;
  mum.mark = 1;
  // as in the run: the friend 0.8 tiles off, to the side and a little behind
  const guest: Npc = { ...mum, k: mum.k + 777, id: 'bingo', guest: true, mark: 0, x: x - 0.7, y: y + 0.4 };
  g.rt.npcs = [mum, guest];
  return { g, mum, guest };
}

describe('the friend who tags along comes after the person she faces', () => {
  it('names the marked speaker rather than a closer companion', () => {
    const { g, mum, guest } = withGuest(40.5, 60.5, 'up');
    const t = findTarget(g);
    g.rt.hint = t.hint;
    g.rt.hintNpc = t.k;
    expect(arrivalHint(g, false, false)).toContain('Press Space to speak to Mum');
    mum.mark = 2;
    expect(arrivalHint(g, true, false)).toContain('Tap Talk to speak to Mum');
    g.rt.hintNpc = guest.k;
    expect(arrivalHint(g, true, false)).toBe('');
  });

  it('in a game post ring, facing someone with a quest for her, Space talks to them, not the game', () => {
    const { g, mum } = withGuest(86.5, 74.5, 'up');
    expect(content.areas.island!.objects[joinAt(g)!.obj]!.id).toBe('home_hide_post');
    const t = findTarget(g);
    expect([t.kind, t.k, t.hint]).toEqual(['npc', mum.k, 'talk']);
  });

  it('away from any ring, facing someone, Space talks to them, not the friend beside her', () => {
    const { g, mum } = withGuest(40.5, 60.5, 'up');
    expect(joinAt(g)).toBeNull();
    const t = findTarget(g);
    expect([t.kind, t.k, t.hint]).toEqual(['npc', mum.k, 'talk']);
  });

  it('facing away, with someone beside her and the friend nearer, Space talks to the one beside her', () => {
    const { g, mum } = withGuest(40.5, 60.5, 'down');
    const t = findTarget(g);
    expect([t.kind, t.k]).toEqual(['npc', mum.k]);
  });

  it('with nobody else about, Space still reaches the friend who tags along', () => {
    const { g, guest } = withGuest(40.5, 60.5, 'up');
    g.rt.npcs = [guest];
    const t = findTarget(g);
    expect([t.kind, t.k]).toEqual(['npc', guest.k]);
  });

  // review of 6d0b5ce2: the friend she squarely faces is who she means, even with someone else beside her
  function facedGuest(mark: number): { g: Game; guest: Npc } {
    const { g, mum, guest } = withGuest(40.5, 60.5, 'down');
    guest.x = 40.5;
    guest.y = 61.5;
    guest.mark = mark;
    mum.x = 41.7;
    mum.y = 60.5;
    mum.mark = 0;
    return { g, guest };
  }

  it('facing the friend, with someone beside her she does not face, Space talks to the friend', () => {
    const { g, guest } = facedGuest(0);
    const t = findTarget(g);
    expect([t.kind, t.k]).toEqual(['npc', guest.k]);
  });

  it('facing the friend who has a quest for her, with someone beside her, Space talks to the friend', () => {
    const { g, guest } = facedGuest(1);
    const t = findTarget(g);
    expect([t.kind, t.k]).toEqual(['npc', guest.k]);
  });

  it('the friend her goal wants beats someone nearer in front of her', () => {
    const { g, mum, guest } = withGuest(40.5, 60.5, 'up');
    mum.x = 40.5;
    mum.y = 59.4;
    guest.x = 40.9;
    guest.y = 59.2;
    guest.mark = 2;
    const t = findTarget(g);
    expect([t.kind, t.k]).toEqual(['npc', guest.k]);
  });
});
