// A hint when she struggles (src/core/hints.ts): every step, mini-game and boss has one that can be derived, and the
// rule waits, shows one thing, goes when she acts and never counts while something else has the screen.
import { describe, expect, it } from 'vitest';
import { NIGHT_AT } from '../src/core/cond.ts';
import { free, TERRAIN, terrainAt } from '../src/core/grid.ts';
import { askHint, HELP, MINI_KEY, worldHint } from '../src/core/hints.ts';
import { MINIS, startMini } from '../src/core/minigames.ts';
import { place, startQuest } from '../src/core/quests.ts';
import { questHint } from '../src/core/questpage.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game, Input } from '../src/core/types.ts';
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
