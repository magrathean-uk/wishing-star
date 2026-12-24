// The owner, playing in 3D: "approaching bridge, it wants to play the game next to it". The alphabet blocks stand
// just off the east end of the footbridge (58,77, 2 by 2). Real map positions. Plain Node, no browser.
import { describe, expect, it } from 'vitest';
import { rebuildArea, TERRAIN } from '../src/core/grid.ts';
import { enterArea, findTarget } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import type { Dir, Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const DIRS: Dir[] = ['down', 'up', 'left', 'right'];
const island = content.areas.island!;
const blocks = island.objects.find((o) => o.type === 'alphabet_blocks' && o.x === 58 && o.y === 77)!;

function world(): Game {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.rt.talk = null;
  g.rt.q = [];
  g.s.quests = { prologue: { step: 99, n: 0, done: true, day: 1 } };
  g.s.flags.site_footbridge = 1;
  enterArea(g, 'island', 55.5, 79.5, 'right');
  rebuildArea(g, 'island');
  g.rt.npcs.length = 0;
  g.rt.mobs.length = 0;
  g.rt.beasts.length = 0;
  return g;
}

function target(g: Game, x: number, y: number, dir: Dir) {
  g.s.x = x;
  g.s.y = y;
  g.s.dir = dir;
  return findTarget(g);
}

describe('a play thing beside a bridge', () => {
  it('stands on the map where this test expects it', () => {
    expect(blocks).toBeTruthy();
    expect(TERRAIN[island.terrain[79]![56]!]?.name).toBe('bridge');
  });

  it('offers nothing to her crossing the bridge or walking up to it', () => {
    const g = world();
    for (let x = 52.5; x <= 60.5; x += 0.25)
      // walking along the row, either way
      for (const y of [79.5, 80.5])
        for (const dir of ['left', 'right'] as const)
          expect(target(g, x, y, dir).obj?.id, `${x},${y} ${dir}`).not.toBe(blocks.id);
  });

  it('answers when she faces it from the next tile', () => {
    const g = world();
    for (const [x, y, dir] of [
      [58.5, 79.5, 'up'],
      [59.5, 79.5, 'up'],
      [57.5, 77.5, 'right'],
      [57.5, 78.5, 'right'],
    ] as const) {
      const t = target(g, x, y, dir);
      expect([t.obj?.id, t.hint], `${x},${y} ${dir}`).toEqual([blocks.id, 'fun:stack']);
    }
  });

  it('answers when she is touching it, facing any way', () => {
    const g = world();
    for (const dir of DIRS) expect(target(g, 58.5, 79.3, dir).obj?.id, dir).toBe(blocks.id);
  });
});

describe('play things away from bridges', () => {
  it('answer from the next tile facing away, but not from further off', () => {
    const g = world();
    const jump = island.objects.find((o) => o.type === 'trampoline')!;
    expect(jump).toBeTruthy();
    const below = jump.y + content.objects.trampoline!.h!;
    expect(target(g, jump.x + 1.5, below + 0.5, 'down').obj?.id).toBe(jump.id);
    expect(target(g, jump.x + 1.5, below + 0.9, 'down').obj?.id).not.toBe(jump.id);
  });
});
