// A hint when she struggles (src/core/hints.ts): every step, mini-game and boss has one that can be derived, and the
// rule waits, shows one thing, goes when she acts and never counts while something else has the screen.
import { describe, expect, it } from 'vitest';
import { NIGHT_AT } from '../src/core/cond.ts';
import { give } from '../src/core/bag.ts';
import { SHIELD, spawnBoss } from '../src/core/bosses.ts';
import { free, rebuildArea, TERRAIN, terrainAt } from '../src/core/grid.ts';
import { routeFrom, stepGuide } from '../src/core/guide.ts';
import { askHint, HELP, hintRoute, MINI_KEY, starShows, worldHint } from '../src/core/hints.ts';
import { MINIS, startMini } from '../src/core/minigames.ts';
import { place, startQuest, stepTarget } from '../src/core/quests.ts';
import { questHint } from '../src/core/questpage.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game, HintShow, Input, Place, Step } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const fresh = (): Game => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.card = null;
  g.rt.q = [];
  g.rt.spawnT = 1e9;
  for (const id of g.c.questOrder) g.s.quests[id] = { step: 0, n: 0, done: true };
  return g;
};
const run = (g: Game, secs: number, inp: Partial<Input> = {}): void => {
  for (let i = 0; i < Math.round(secs * 60); i++) {
    step(g, { ...NO_INPUT, ...inp });
    g.ev.length = 0;
  }
};
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** A main quest at a step of this type, tracked. */
function atStep(g: Game, t: string): string {
  for (const id of g.c.questOrder) {
    const def = g.c.quests[id]!;
    if (def.kind !== 'main') continue;
    // (a place far from her, so walking is not needed to keep the step from finishing)
    const i = def.steps.findIndex((s) => {
      if (s.t !== t) return false;
      if (s.t !== 'reach') return true;
      const p = place(g, s.place);
      return !!p && (p.area !== g.s.area || Math.hypot(p.x - g.s.x, p.y - g.s.y) > 20);
    });
    if (i < 0) continue;
    g.s.quests[id] = { step: i, n: 0, done: false };
    g.s.tracked = id;
    g.rt.target = null;
    return id;
  }
  throw new Error(`no main step of type ${t}`);
}

describe('every hint can be derived', () => {
  it('guides a saved four-of-five joey search to the one still on the map', () => {
    const g = fresh();
    g.s.quests.sq_mama_joeys = { step: 0, n: 0, done: false };
    g.s.tracked = 'sq_mama_joeys';
    g.s.pouch.lost_joey = 4;
    for (const id of ['joey_5', 'joey_6', 'joey_7', 'joey_8']) g.s.taken[id] = 1;
    g.s.area = 'island';
    g.s.x = 80.5;
    g.s.y = 90.5;
    const expected = { area: 'island', x: 96, y: 94 };
    expect(stepTarget(g, 'sq_mama_joeys')).toEqual(expected);
    expect(worldHint(g, 'sq_mama_joeys').at).toEqual(expected);
    expect(questHint(g, 'sq_mama_joeys').text).toMatch(/^Look for a joey near /);
    askHint(g);
    run(g, 0.2);
    expect(g.rt.help.show?.at).toEqual(expected);
    expect(routeFrom(g).length).toBeGreaterThan(2);
    expect(worldHint(g, 'sq_mama_joeys').key).toBe('');
    g.s.x = 95.5;
    g.s.y = 94.5;
    expect(worldHint(g, 'sq_mama_joeys').key).toBe('Space');
    expect(questHint(g, 'sq_mama_joeys').text).toBe('A joey is right here. Pick it up.');
    g.s.area = 'cottage';
    expect(stepTarget(g, 'sq_mama_joeys')).toEqual(expected);
    expect(worldHint(g, 'sq_mama_joeys').key).toBe('');
    g.s.drops.push({ id: 'lost_joey', n: 1, area: 'cottage', x: 4.5, y: 5.5 } as never);
    expect(stepTarget(g, 'sq_mama_joeys')).toEqual({ area: 'cottage', x: 4, y: 5 });
  });

  it('still names the last joey beyond a closed route', () => {
    const g = fresh();
    g.s.quests.sq_mama_joeys = { step: 0, n: 0, done: false };
    g.s.pouch.lost_joey = 4;
    for (const id of ['joey_4', 'joey_5', 'joey_6', 'joey_7']) g.s.taken[id] = 1;
    g.s.area = 'island';
    g.s.x = 80.5;
    g.s.y = 90.5;
    expect(stepTarget(g, 'sq_mama_joeys')).toEqual({ area: 'island', x: 155, y: 49 });
    expect(questHint(g, 'sq_mama_joeys').text).toBe('Look for a joey near the far plains.');
  });

  it('does not divert a joey search to make arrows', () => {
    const g = fresh();
    g.s.quests.sq_mama_joeys = { step: 0, n: 0, done: false };
    g.s.tracked = 'sq_mama_joeys';
    g.s.pouch.lost_joey = 4;
    for (const id of ['joey_4', 'joey_5', 'joey_6', 'joey_7']) g.s.taken[id] = 1;
    g.s.area = 'island';
    g.s.x = 136.5;
    g.s.y = 90.5;
    g.s.gear.bow = 'bow';
    g.s.pouch.bow = 1;
    g.s.recipes.push('arrow');
    give(g, 'stick', 1, true);
    give(g, 'feather', 1, true);
    rebuildArea(g, 'island');
    g.rt.restock = 'make';
    const joey = { area: 'island', x: 155, y: 49 };
    expect(stepTarget(g, 'sq_mama_joeys')).toEqual(joey);
    expect(g.rt.restock).toBe('');
    expect(worldHint(g, 'sq_mama_joeys').at).toEqual(joey);
    expect(questHint(g, 'sq_mama_joeys').text).toBe('Look for a joey near the far plains.');
    askHint(g);
    run(g, 0.2);
    expect(g.rt.target).toEqual(joey);
    expect(g.rt.help.show?.at).toEqual(joey);
  });
  it('gives every step of the main chapters a picture, a key or a few words', () => {
    const g = fresh();
    const texts = new Set<string>();
    let steps = 0;
    for (const id of g.c.questOrder) {
      const def = g.c.quests[id]!;
      if (def.kind !== 'main') continue;
      startQuest(g, id);
      g.s.tracked = id;
      for (let i = 0; i <= def.steps.length; i++) {
        g.s.quests[id]!.step = i;
        g.s.quests[id]!.done = false;
        const h = worldHint(g, id);
        expect(!!(h.at || h.key || h.icon || h.text), `${id} step ${i}`).toBe(true);
        if (h.text) texts.add(h.text);
        steps++;
      }
      g.s.quests[id]!.done = true;
    }
    expect(steps).toBeGreaterThan(40);
    // the few words: only strings that exist, each at most 6 words
    for (const t of texts) {
      const s = g.c.strings[t];
      expect(s, t).toBeTruthy();
      expect(words(s!), t).toBeLessThanOrEqual(t.startsWith('king_') || t.startsWith('jockey_') ? 12 : 6);
    }
  });

  it('gives every mini-game a key', () => {
    for (const game in MINIS) expect(MINI_KEY[game], game).toBeTruthy();
  });

  it.each([
    ['ch6', 'spider_jockey', 'jockey_spawn', 0, 'jockey_start'],
    ['ch6', 'spider_jockey', 'jockey_spawn', 3, 'jockey_off'],
    ['ch7', 'creeper_king', 'king', 0, 'king_phase0'],
    ['ch7', 'creeper_king', 'king', 3, 'king_phase1'],
    ['ch7', 'creeper_king', 'king', 6, 'king_phase2'],
  ] as const)('keeps the %s hint for %s at %s after %i hits with or without a shield', (id, mob, at, hits, tip) => {
    const g = fresh();
    g.s.area = place(g, at)!.area;
    const step = g.c.quests[id]!.steps.findIndex((s) => s.t === 'defeat' && s.mob === mob);
    g.s.quests[id] = { step, n: 0, done: false };
    g.s.counts['boss:' + mob] = hits;
    spawnBoss(g, mob, at);
    const boss = g.rt.mobs.find((m) => m.id === mob)!;
    expect(boss.phase).toBeGreaterThanOrEqual(SHIELD);
    expect(worldHint(g, id).text).toBe(tip);
    boss.phase -= SHIELD;
    expect(worldHint(g, id).text).toBe(tip);
  });

  it('gives a boss step the boss tip for the fight', () => {
    const g = fresh();
    for (const id of g.c.questOrder) {
      const def = g.c.quests[id]!;
      def.steps.forEach((st, i) => {
        if (st.t !== 'defeat' || g.c.mobs[st.mob]?.role !== 'boss') return;
        startQuest(g, id);
        g.s.quests[id]!.step = i;
        g.s.quests[id]!.done = false;
        const h = worldHint(g, id);
        expect(h.icon || h.at, `${id} ${st.mob}`).toBeTruthy();
      });
    }
  });
});

describe('the struggling rule', () => {
  it('waits 45 seconds of no progress, then shows one hint, and 30 s the next time on that step', () => {
    const g = fresh();
    atStep(g, 'reach');
    run(g, HELP.world - 1);
    expect(g.rt.help.show).toBeNull();
    run(g, 1.2);
    const first = g.rt.help.show;
    expect(first).not.toBeNull();
    expect(first!.kind).toBe('go');
    // it goes away on its own after a while, and comes back sooner on the same step
    run(g, HELP.show + 0.2);
    expect(g.rt.help.show).toBeNull();
    run(g, HELP.again - 1);
    expect(g.rt.help.show).toBeNull();
    run(g, 1.2);
    expect(g.rt.help.show).not.toBeNull();
  });

  it('goes as soon as she gets somewhere', () => {
    const g = fresh();
    const id = atStep(g, 'reach');
    run(g, HELP.world + 0.2);
    expect(g.rt.help.show).not.toBeNull();
    g.s.quests[id]!.step++;
    run(g, 0.2);
    expect(g.rt.help.show).toBeNull();
  });

  it('never counts while the game is paused or a talk box is open', () => {
    const g = fresh();
    atStep(g, 'reach');
    g.rt.paused = true;
    run(g, 120);
    expect(g.rt.help.show).toBeNull();
    g.rt.paused = false;
    g.rt.talk = { text: 'x' } as never;
    run(g, 120);
    expect(g.rt.help.show).toBeNull();
    expect(g.rt.help.t).toBe(0);
  });

  it('shows the hint at once on H', () => {
    const g = fresh();
    atStep(g, 'reach');
    run(g, 0.5);
    askHint(g);
    run(g, 0.2);
    expect(g.rt.help.show).not.toBeNull();
    // H again puts it away
    askHint(g);
    expect(g.rt.help.show).toBeNull();
  });

  it('marks the recipe list after 20 seconds open on a step that wants something made', () => {
    const g = fresh();
    const id = atStep(g, 'craft');
    const st = g.c.quests[id]!.steps[g.s.quests[id]!.step]!;
    if (st.t !== 'craft') throw new Error('not a craft step');
    const r = Object.values(g.c.recipes).find((x) => x.out === st.item)!;
    if (!g.s.recipes.includes(r.id)) g.s.recipes.push(r.id);
    g.rt.paused = true;
    g.rt.help.menu = 'craft';
    run(g, HELP.menu - 1);
    expect(g.rt.help.show).toBeNull();
    run(g, 1.2);
    expect(g.rt.help.show?.kind).toBe('menu');
    // a menu the step does not need never counts
    const g2 = fresh();
    atStep(g2, 'reach');
    g2.rt.paused = true;
    g2.rt.help.menu = 'journal';
    run(g2, 60);
    expect(g2.rt.help.show).toBeNull();
  });

  it('shows a mini-game hint after a stretch with no points, and a key press puts it away', () => {
    const g = fresh();
    startMini(g, 'hide');
    const m = g.rt.mini!;
    m.st = 1;
    run(g, HELP.mini + 0.2);
    expect(g.rt.help.show?.kind).toBe('mini');
    expect(g.rt.help.show?.target).toBe('hide');
    run(g, 1);
    run(g, 0.1, { act: true });
    expect(g.rt.help.show).toBeNull();
  });

  it('shows a mini-game hint after two wrong looks', () => {
    const g = fresh();
    startMini(g, 'hide');
    const m = g.rt.mini!;
    m.st = 1;
    run(g, 0.2);
    m.n[3] = 2;
    run(g, 0.2);
    expect(g.rt.help.show?.kind).toBe('mini');
  });
});

describe('hide and seek, played as a person would', () => {
  it('looks in a place when she walks into it, and Space works from a corner too', () => {
    const g = fresh();
    startMini(g, 'hide');
    const m = g.rt.mini!;
    m.st = 1;
    m.n[6] = 1;
    m.objs = [
      { x: 6, y: 3, vx: 1, vy: 0, k: 0, a: 0 },
      { x: 4, y: 2, vx: 0, vy: 0, k: 0, a: 0 },
    ];
    m.n[0] = 5;
    m.n[1] = 3;
    run(g, 0.1, { mx: 1 });
    expect(m.n[6]).toBe(2);
    expect(m.n[8]).toBe(0);
    run(g, 1.6);
    expect(m.objs[0]!.k).toBe(2);
    // the empty place is at a corner of her cell: Space looks in it
    m.n[6] = 1;
    m.n[4] = 0;
    run(g, 0.05, { act: true });
    expect(m.n[6]).toBe(2);
    expect(m.n[8]).toBe(1);
  });
});

describe('the fish hint', () => {
  /** The hint for the step that fishes this kind (the quest reopened at it). */
  const fishHint = (g: Game, kind: string) => {
    for (const id of g.c.questOrder) {
      const i = g.c.quests[id]!.steps.findIndex((s) => s.t === 'fish' && s.kind === kind);
      if (i < 0) continue;
      g.s.quests[id] = { step: i, n: 0, done: false };
      g.s.tracked = id;
      return worldHint(g, id);
    }
    throw new Error('no fish step for ' + kind);
  };
  /** Does water this fish bites in lie beside the spot? */
  const waterBeside = (g: Game, at: { area: string; x: number; y: number }, kind: string): boolean => {
    const a = g.c.areas[at.area]!;
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const w = TERRAIN[terrainAt(a, at.x + dx, at.y + dy)]?.water;
      if (w && g.c.fish[kind]!.water.includes(w)) return true;
    }
    return false;
  };

  it('points at water where the fish bites, not the sea jetty', () => {
    for (const kind of ['trout', 'goldfish', 'glow_fish']) {
      const g = fresh();
      const h = fishHint(g, kind);
      expect(h.at, kind).not.toBeNull();
      expect(waterBeside(g, h.at!, kind), kind).toBe(true);
      expect(h.at, kind).not.toEqual(place(g, 'jetty'));
    }
  });

  it('uses the island entrance when a fish hint is requested indoors', () => {
    const g = fresh();
    g.s.area = 'cottage';
    g.s.x = 4.5;
    g.s.y = 5.5;
    const inside = fishHint(g, 'trout').at;
    g.s.area = 'island';
    g.s.x = 74.5;
    g.s.y = 76.5;
    expect(inside).toEqual(fishHint(g, 'trout').at);
  });

  it('chooses a bank where the player can stand', () => {
    const g = fresh();
    g.s.area = 'island';
    for (const [x, y] of [
      [78.5, 48.5],
      [48.5, 49.5],
    ] as const) {
      g.s.x = x;
      g.s.y = y;
      const at = fishHint(g, 'trout').at!;
      expect(waterBeside(g, at, 'trout')).toBe(true);
      expect(free(g, at.area, at.x + 0.5, at.y + 0.5)).toBe(true);
    }
  });

  it('uses current offscreen collision when a block is placed on the bank', () => {
    const g = fresh();
    g.s.area = 'cottage';
    const revision = g.rt.worldRev;
    const first = fishHint(g, 'trout').at!;
    g.s.placed.push({ k: g.s.nextK++, item: 'plank', area: first.area, x: first.x, y: first.y });
    const next = fishHint(g, 'trout').at!;
    expect(next).not.toEqual(first);
    expect(waterBeside(g, next, 'trout')).toBe(true);
    expect(free(g, next.area, next.x + 0.5, next.y + 0.5)).toBe(true);
    expect(g.rt.worldRev).toBe(revision);
  });

  it('keeps the jetty for sea fish and a step with its own mark', () => {
    const g = fresh();
    expect(fishHint(g, 'sardine').at).toEqual(place(g, 'jetty'));
    expect(fishHint(g, 'moon_jelly').at).toEqual(place(g, 'jetty'));
  });

  it('says a night fish bites at night, by day only', () => {
    const g = fresh();
    g.s.time = 100;
    expect(fishHint(g, 'salmon').text).toBe('hint_night');
    expect(fishHint(g, 'trout').text).toBe('');
    g.s.time = NIGHT_AT + 10;
    expect(fishHint(g, 'salmon').text).toBe('');
  });
});

describe('the hint names a bench she can use', () => {
  const at = (g: Game, id: string, find: (s: Step) => boolean): void => {
    g.s.quests[id] = { step: g.c.quests[id]!.steps.findIndex(find), n: 0, done: false };
    g.s.tracked = id;
  };
  const glass = (area: string, x: number, y: number): Game => {
    const g = fresh();
    at(g, 'home3', (s) => s.t === 'craft' && s.item === 'glass');
    g.s.area = area;
    g.s.x = x;
    g.s.y = y;
    return g;
  };

  it('sends her to the furnace she put down, from outside and from beside it', () => {
    for (const [area, x, y] of [
      ['island', 80.5, 90.5],
      ['cottage', 4.5, 4.5],
    ] as const) {
      const g = glass(area, x, y);
      g.s.placed.push({ k: g.s.nextK++, item: 'furnace', area: 'cottage', x: 3, y: 3 });
      expect(worldHint(g, 'home3').at, area).toEqual({ area: 'cottage', x: 3, y: 3 });
    }
  });

  it('never names the Mine furnace before it is there', () => {
    const g = glass('island', 80.5, 90.5);
    g.s.placed = g.s.placed.filter((p) => p.item !== 'furnace');
    const hint = worldHint(g, 'home3').at;
    expect(hint).not.toBeNull();
    expect(hint!.area).not.toBe('island');
  });

  it('names the workshop for the sword upgrade, not the nearest table', () => {
    const g = fresh();
    at(g, 'ch3', (s) => s.t === 'upgrade');
    g.s.area = 'island';
    g.s.x = 70.5;
    g.s.y = 26.5;
    const { at: bench } = worldHint(g, 'ch3');
    expect(bench?.area).toBe('workshop_in');
    // the bench itself: E does nothing for the sword on the floor in the middle of the room
    const there = g.c.areas.workshop_in!.objects.find((o) => o.x === bench!.x && o.y === bench!.y);
    expect(there?.id).toBe('grandad_bench_in');
  });

  it('marks the bench or the furnace of a step, not the middle of the place it stands in', () => {
    for (const [id, item, bench] of [
      ['ch3', 'iron_ingot', 'workshop_forge'],
      ['ch6', 'iron_ingot', 'mine_furnace'],
      ['ch6', 'iron_sword', 'mine_bench'],
      ['ch6', 'iron_pick', 'mine_bench'],
      ['ch6', 'gold_ingot', 'mine_furnace'],
    ] as const) {
      const g = fresh();
      g.s.flags.mine_plan = 1;
      at(g, id, (s) => s.t === 'craft' && s.item === item);
      const { at: spot } = worldHint(g, id);
      const o = g.c.areas[spot!.area]!.objects.find((x) => x.id === bench)!;
      expect(spot, `${id} ${item}`).toMatchObject({ x: o.x, y: o.y });
    }
  });

  it('keeps the mark of a craft step with no bench by it', () => {
    const g = fresh();
    at(g, 'finale', (s) => s.t === 'craft' && s.item === 'glass');
    expect(worldHint(g, 'finale').at).toEqual(place(g, 'plot_gate'));
  });
});

describe('the way and the star belong to the goal of now', () => {
  const goal = { area: 'island', x: 96, y: 94 };
  const onTheWayThere = (): Game => {
    const g = fresh();
    g.s.tracked = null;
    g.s.area = 'island';
    g.s.x = 80.5;
    g.s.y = 90.5;
    rebuildArea(g, 'island');
    g.rt.target = { ...goal };
    stepGuide(g);
    return g;
  };
  const hintAt = (at: Place): HintShow => ({ kind: 'go', key: '', at, icon: '', text: '', target: '', t: 0 });

  it('draws no way once the next step has no place', () => {
    const g = onTheWayThere();
    expect(routeFrom(g).length).toBeGreaterThan(2);
    g.rt.target = null;
    stepGuide(g);
    expect(routeFrom(g)).toEqual([]);
  });

  it('draws the way on the card only when it ends at the place of the hint', () => {
    const g = onTheWayThere();
    expect(hintRoute(g, hintAt(goal)).length).toBeGreaterThan(2);
    expect(hintRoute(g, hintAt({ area: 'island', x: 70, y: 80 }))).toEqual([]);
    expect(hintRoute(g, hintAt({ area: 'cottage', x: 3, y: 3 }))).toEqual([]);
  });

  it("draws the way to a step's bench that stands some tiles from the mark", () => {
    const g = onTheWayThere();
    const i = g.c.quests.ch6!.steps.findIndex((s) => s.t === 'craft' && s.item === 'iron_sword');
    g.s.quests.ch6 = { step: i, n: 0, done: false };
    g.s.tracked = 'ch6';
    expect(hintRoute(g, hintAt({ ...goal, x: goal.x - 7 })).length).toBeGreaterThan(2);
    expect(hintRoute(g, hintAt({ ...goal, x: goal.x - 12 }))).toEqual([]);
  });

  it('keeps the way on the card while the person or enemy it is about walks on', () => {
    const g = onTheWayThere();
    // where they stood when the hint was made: the star has gone on with them since
    const before = hintAt({ area: 'island', x: goal.x - 6, y: goal.y });
    const track = (id: string, i: number): void => {
      expect(i, id).toBeGreaterThanOrEqual(0);
      g.s.quests[id] = { step: i, n: 0, done: false };
      g.s.tracked = id;
    };
    const home1 = g.c.quests.home1!.steps;
    for (const i of [
      home1.findIndex((s) => s.t === 'talk'),
      home1.findIndex((s) => s.t === 'defeat'),
      // every step done: back to the giver
      home1.length,
    ]) {
      track('home1', i);
      expect(hintRoute(g, before).length, `step ${i}`).toBeGreaterThan(2);
    }
    // a bench does not walk: a hint about another place than the star's still has no way
    track(
      'home3',
      g.c.quests.home3!.steps.findIndex((s) => s.t === 'craft' && s.item === 'glass'),
    );
    expect(hintRoute(g, before)).toEqual([]);
  });

  it('promises the star only for a followed step with a place, with the star switched on', () => {
    const g = fresh();
    const steps = g.c.quests.home2!.steps;
    g.s.opts.helper = true;
    g.s.tracked = 'home2';
    g.s.quests.home2 = { step: steps.findIndex((s) => s.t === 'grow'), n: 0, done: false };
    expect(starShows(g, 'home2')).toBe(true);
    g.s.opts.helper = false;
    expect(starShows(g, 'home2')).toBe(false);
    g.s.opts.helper = true;
    g.s.quests.home2!.step = steps.findIndex((s) => s.t === 'craft' && s.item === 'bread');
    expect(starShows(g, 'home2')).toBe(false);
  });
});

describe('the wait for night hint', () => {
  it('tells a poster hunter about the outdoor night spawns by day', () => {
    const g = fresh();
    g.s.quests.b_zombies = { step: 0, n: 0 };
    g.rt.mobs.length = 0;
    g.s.time = 300;
    expect(worldHint(g, 'b_zombies').text).toBe('hint_night');
    expect(questHint(g, 'b_zombies').text).toContain(content.strings.hint_night);
    g.s.time = NIGHT_AT;
    expect(worldHint(g, 'b_zombies').text).toBe('hint_look');
  });
  it('says she can rest in bed to wait for night, by day only', () => {
    const g = fresh();
    const id = g.c.questOrder.find((q) => g.c.quests[q]!.steps.some((s) => s.t === 'night'))!;
    const i = g.c.quests[id]!.steps.findIndex((s) => s.t === 'night');
    g.s.quests[id] = { step: i, n: 0, done: false };
    g.s.tracked = id;
    g.s.time = 100;
    const day = worldHint(g, id);
    expect(day.text).toBe('hint_wait_night');
    expect(g.c.strings.hint_wait_night).toMatch(/bed/);
    expect(questHint(g, id).text).toContain(g.c.strings.hint_wait_night);
    g.s.time = NIGHT_AT + 10;
    expect(worldHint(g, id).text).toBe('');
  });
});
