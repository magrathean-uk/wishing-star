// G, 3 Dec 2026, playing: "When we have one or more people or objects to interact with, it's an issue to be able to
// interact with the right one you want. Here I couldn't talk to the teacher." She stood in a host's gold ring with the
// teacher a step behind and beside her and a nearer child in front. Whoever she faces, in reach, is who Space is for.
// Plain Node, no browser.
import { describe, expect, it } from 'vitest';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { refreshNpcs } from '../src/core/npcs.ts';
import { joinAt } from '../src/core/spots.ts';
import { newGame } from '../src/core/state.ts';
import type { Dir, Game, Npc } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

/** The park with the hide-and-seek host (a walking host with a ring under their feet) and a second person. */
function park(): { g: Game; host: Npc; other: Npc } {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.rt.talk = null;
  g.rt.q = [];
  g.rt.mobs.length = 0;
  g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 } };
  enterArea(g, 'island', 30.5, 75.5, 'down');
  refreshNpcs(g);
  const host = g.rt.npcs.find((n) => n.id === 'pando')!;
  expect(host, 'the hide-and-seek host is about in the park').toBeTruthy();
  host.mark = 0;
  // a second person (in the run, the teacher): not a host, nothing for her right now
  const other: Npc = { ...host, k: host.k + 777, id: 'mum', guest: false, mark: 0 };
  g.rt.npcs = [host, other];
  return { g, host, other };
}

function at(g: Game, x: number, y: number, dir: Dir): void {
  g.s.x = x;
  g.s.y = y;
  g.s.dir = dir;
}

describe('Space is for the person she faces', () => {
  it('in a host ring, facing the teacher behind her, Space talks to the teacher, not the nearer host', () => {
    const { g, host, other } = park();
    // the host a little below and to the left (nearer), the teacher a step above and to the right
    at(g, host.x + 0.5, host.y - 0.5, 'up');
    other.x = g.s.x + 0.3;
    other.y = g.s.y - 1.1;
    expect(joinAt(g)?.k).toBe(host.k);
    const t = findTarget(g);
    expect([t.kind, t.k, t.hint]).toEqual(['npc', other.k, 'talk']);
    // turning to the right reaches her too
    g.s.dir = 'right';
    expect(findTarget(g).k).toBe(other.k);
    // facing the host, Space plays; facing away from both (down-left is the host), the ring still plays
    g.s.dir = 'left';
    expect([findTarget(g).k, findTarget(g).hint]).toEqual([host.k, 'play']);
  });

  it('away from any ring, the person she faces beats someone nearer touching her from behind', () => {
    const { g, other } = park();
    at(g, 40.5, 60.5, 'right');
    g.rt.npcs = [other, { ...other, k: other.k + 1, id: 'dad', x: 40.0, y: 60.9 }];
    expect(joinAt(g)).toBeNull();
    other.x = 41.7;
    other.y = 60.5;
    const t = findTarget(g);
    expect([t.kind, t.k]).toEqual(['npc', other.k]);
    // pressing again with nothing changed picks the same one
    expect(findTarget(g).k).toBe(other.k);
  });

  it('facing nobody, the nearest person beside her still answers', () => {
    const { g, other } = park();
    at(g, 40.5, 60.5, 'down');
    g.rt.npcs = [other];
    other.x = 41.5;
    other.y = 60.5;
    const t = findTarget(g);
    expect([t.kind, t.k]).toEqual(['npc', other.k]);
  });
});
