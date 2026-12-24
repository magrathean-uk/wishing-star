// Picking up a flower takes one thing off the ground. The step does that without building the island's collision and the
// route again, and nothing in the game may come out differently from building it all.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as grid from '../src/core/grid.ts';
import { objLive, rebuildArea, takeAway } from '../src/core/grid.ts';
import { distAt, guideOf, stepGuide } from '../src/core/guide.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game, MapObj } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const island = content.areas.island!;
const lying = island.objects.filter((o) => {
  const t = content.objects[o.type]!;
  return !t.solid && !o.if && ((t.node?.verb === 'pick' && !t.node.tool) || t.interact === 'pickup');
});

function play(x: number, y: number): Game {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, card: null, q: [], spawnT: 1e9 });
  g.s.area = 'island';
  g.s.x = g.rt.px = x;
  g.s.y = g.rt.py = y;
  rebuildArea(g, 'island');
  return g;
}
const ground = (g: Game) => [g.rt.solid.island, g.rt.objAt.island, g.rt.live.island].map((a) => [...a!]);
const use = (g: Game, o: MapObj) => {
  if (content.objects[o.type]!.node?.regrow) g.s.nodes[o.id] = g.s.day;
  else g.s.taken[o.id] = 1;
};

describe('taking a thing off the ground', () => {
  it('leaves the same collision, things and tiles as building the island again', () => {
    expect(lying.length).toBeGreaterThan(100);
    const g = play(75.5, 79.5);
    // (one at a time and some together)
    for (let i = 0; i < lying.length; i += 1 + (i % 3)) {
      const gone = lying.slice(i, i + 1 + (i % 3));
      for (const o of gone) use(g, o);
      expect(takeAway(g, 'island', gone)).toBe(true);
      if (i % 20 > 2) continue;
      const light = ground(g);
      rebuildArea(g, 'island');
      expect(light).toEqual(ground(g));
    }
  });
  it('is not enough when more has changed', () => {
    const flower = lying[0]!;
    const without = (change: (g: Game) => void) => {
      const g = play(75.5, 79.5);
      use(g, flower);
      change(g);
      const before = ground(g);
      expect(takeAway(g, 'island', [flower])).toBe(false);
      expect(ground(g)).toEqual(before);
    };
    without((g) => (g.s.pouch.wellies = 1));
    without((g) => (g.s.flags[island.barriers[0]!.flag] = 1));
    without((g) => {
      const o = island.objects.find((u) => typeof u.if?.flag === 'string' && !objLive(g, u))!;
      g.s.flags[o.if!.flag as string] = 1;
      expect(objLive(g, o)).toBe(true);
    });
    const g = play(75.5, 79.5);
    const tree = island.objects.find((o) => content.objects[o.type]?.solid && content.objects[o.type]!.node)!;
    expect(takeAway(g, 'island', [tree])).toBe(false);
  });
});

describe('a walk over flowers and shells', () => {
  beforeEach(() => vi.restoreAllMocks());
  it('gives the same game as one that builds everything again each time', () => {
    const run = (full: boolean) => {
      const g = play(75.5, 79.5);
      const told: string[] = [];
      let picked = 0;
      for (const o of lying.slice(0, 90)) {
        g.s.bag.fill(null);
        g.s.x = g.rt.px = o.x + 0.5;
        g.s.y = g.rt.py = o.y + 0.5;
        const was = Object.keys(g.s.nodes).length + Object.keys(g.s.taken).length;
        for (let i = 0; i < 12; i++) {
          if (full) {
            const push = g.rt.picked.push.bind(g.rt.picked);
            g.rt.picked.push = (...o2) => {
              g.rt.dirty = true;
              return push(...o2);
            };
          }
          step(g, { ...NO_INPUT, mx: i % 2 ? 1 : -1 });
          told.push(...g.ev.map((e) => JSON.stringify(e)));
          g.ev.length = 0;
        }
        if (Object.keys(g.s.nodes).length + Object.keys(g.s.taken).length > was) picked++;
      }
      const gd = guideOf(g);
      return {
        picked,
        told,
        save: JSON.stringify(g.s),
        ground: ground(g),
        none: gd.none,
        dist: [...gd.dist],
        rng: g.rt.nextK,
      };
    };
    const light = run(false);
    expect(light.picked).toBeGreaterThan(20);
    expect(light).toEqual(run(true));
  });
  it('does not work out the route again, and a felled tree does', () => {
    const o = lying.find((u) => content.objects[u.type]!.node)!;
    const g = play(o.x + 0.5, o.y + 0.5);
    g.rt.target = { area: 'island', x: 84, y: 64 };
    stepGuide(g);
    guideOf(g).dist[0] = 12345;
    use(g, o);
    takeAway(g, 'island', [o]);
    stepGuide(g);
    expect(guideOf(g).dist[0]).toBe(12345);
    grid.rebuildArea(g, 'island');
    stepGuide(g);
    expect(guideOf(g).dist[0]).not.toBe(12345);
  });
});

describe('an enemy that walks on', () => {
  /** A goal wanders for a while; `read` looks at the route after every step. */
  function wander(read: boolean) {
    const g = play(75.5, 79.5);
    let [x, y] = [77, 80];
    const seen: unknown[] = [];
    let kept = 0;
    for (let i = 0; i < 1500; i++) {
      if (i % 9 === 0) {
        const [dx, dy] = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
          [1, 1],
        ][Math.floor(i / 63) % 5]!;
        // (also over walls and water, as a flying one does)
        x += dx!;
        y += dy!;
      }
      g.rt.target = { area: 'island', x, y };
      stepGuide(g);
      const gd = guideOf(g);
      if (gd.moved) kept++;
      const at = read ? distAt(g, gd, g.s.x, g.s.y) >= 0 : !gd.none;
      seen.push([gd.none, gd.why, gd.far, at === !gd.none]);
    }
    return { seen, kept, last: distAt(g, guideOf(g), g.s.x, g.s.y), dist: [...guideOf(g).dist] };
  }
  it('has its route worked out only when somebody reads it, with the same answers', () => {
    const lazy = wander(false);
    expect(lazy.kept).toBeGreaterThan(300);
    const eager = wander(true);
    expect(lazy.seen.map((s) => (s as unknown[]).slice(0, 3))).toEqual(
      eager.seen.map((s) => (s as unknown[]).slice(0, 3)),
    );
    expect(lazy.last).toBe(eager.last);
    expect(lazy.dist).toEqual(eager.dist);
  });
});
