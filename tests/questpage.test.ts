// Package 89: the Journal's Quests page. Each quest she has going has one short line for what to do next (the goal
// line's own words for the one she follows), finished ones are listed as done, and the hint she asks for says where
// to go and what to do, in at most 2 short sentences, without moving the star of the quest she follows.
import { describe, expect, it } from 'vitest';
import { goalLine } from '../src/core/goal.ts';
import { engageHere, objective, place, stepTarget } from '../src/core/quests.ts';
import { doneRows, goingRows, questHint } from '../src/core/questpage.ts';
import { stepGuide } from '../src/core/guide.ts';
import { boot, newGame } from '../src/core/state.ts';
import { cast, charName } from '../src/core/talk.ts';
import type { Game, Step } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const fresh = (hero = 'ellie'): Game => {
  const g = newGame(content, { seed: 7, hero });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.q = [];
  g.rt.spawnT = 1e9;
  for (const id of g.c.questOrder) g.s.quests[id] = { step: 0, n: 0, done: true };
  g.s.tracked = null;
  return g;
};
const reopen = (g: Game, id: string, stepNo = 0): void => {
  g.s.quests[id] = { step: stepNo, n: 0, done: false };
};
function withStep(g: Game, t: Step['t'], skip: string[] = []): [string, number] {
  for (const id of g.c.questOrder) {
    if (skip.includes(id)) continue;
    const i = g.c.quests[id]!.steps.findIndex((s) => s.t === t);
    if (i >= 0) return [id, i];
  }
  throw new Error(`no ${t} step`);
}
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('the Journal quests page', () => {
  it('lists the quests going, each with its next step in one short line', () => {
    const g = fresh();
    const [a, ai] = withStep(g, 'fetch');
    const [b, bi] = withStep(g, 'talk', [a]);
    reopen(g, a, ai);
    reopen(g, b, bi);
    const rows = goingRows(g);
    expect(rows.map((r) => r.id).sort()).toEqual([a, b].sort());
    for (const r of rows) {
      expect(r.next).toBe(objective(g, r.id).split(/(?<=[.!?])\s/)[0]);
      expect(r.next.length).toBeGreaterThan(0);
      expect(words(r.next)).toBeLessThanOrEqual(12);
      expect(r.name).not.toMatch(/[{}]/);
      expect(r.done).toBe(false);
    }
  });

  it('the quest she follows reads as the goal line, and comes first', () => {
    const g = fresh();
    const [a, ai] = withStep(g, 'fetch');
    const [b, bi] = withStep(g, 'talk', [a]);
    reopen(g, a, ai);
    reopen(g, b, bi);
    g.s.tracked = b;
    const rows = goingRows(g);
    expect(rows[0]!.id).toBe(b);
    expect(rows[0]!.tracked).toBe(true);
    expect(rows[0]!.next).toBe(goalLine(g)!.text.split(/(?<=[.!?])\s/)[0]);
  });

  it('shows the planting, sleep and harvest steps together for the wheat quest', () => {
    const g = fresh();
    const grow = g.c.quests.home2!.steps.findIndex((step) => step.t === 'grow');
    reopen(g, 'home2', grow);
    expect(goingRows(g)[0]!.next).toBe('Plant the seeds, then sleep and pick 6 wheat.');
  });

  it('keeps the Market Day handover beside the Home 1 action in the Journal after resume', () => {
    const savedAtHandover = (hero: string): Game => {
      const saved = fresh(hero);
      saved.s.shards = 2;
      reopen(saved, 'home1', 3);
      reopen(saved, 'sq_dad_trail', 0);
      saved.s.flags['guidance:home1'] = 1;
      saved.s.flags['guidance:home1-market'] = 1;
      saved.s.tracked = 'sq_dad_trail';
      return saved;
    };

    for (const hero of Object.keys(content.heroes)) {
      const resumed = boot(content, structuredClone(savedAtHandover(hero).s));
      const home = goingRows(resumed).find((row) => row.id === 'home1');
      expect(resumed.s.tracked).toBe('sq_dad_trail');
      expect(home?.next).toBe('Talk to Dad. Finish your home before Market Day.');
      expect(goalLine(resumed)?.qid).toBe('sq_dad_trail');
    }

    const resumed = boot(content, structuredClone(savedAtHandover('ellie').s));
    const home = goingRows(resumed).find((row) => row.id === 'home1');
    expect(resumed.s.tracked).toBe('sq_dad_trail');
    expect(home?.next).toBe('Talk to Dad. Finish your home before Market Day.');
    expect(goalLine(resumed)?.qid).toBe('sq_dad_trail');

    resumed.s.tracked = 'home1';
    resumed.rt.target = stepTarget(resumed, 'home1');
    stepGuide(resumed);
    expect(goalLine(resumed)?.text).toBe('Find Dad');
    expect(goingRows(resumed).find((row) => row.id === 'home1')?.next).toBe(
      'Find Dad. Finish your home before Market Day.',
    );

    resumed.s.tracked = 'sq_dad_trail';
    resumed.s.quests.home1!.step = 7;
    const lastHomeStep = goingRows(resumed).find((row) => row.id === 'home1')?.next;
    expect(lastHomeStep).toBe('Beat 2 zombies on your plot. Finish your home before Market Day.');
    expect(words(lastHomeStep ?? '')).toBeLessThanOrEqual(12);
  });

  it('keeps the chosen quest when two finds share the lighthouse rocks', () => {
    const g = fresh();
    reopen(g, 'sq_hamm_shiny', 1);
    reopen(g, 'fr_buzz', 0);
    const rocks = place(g, 'lighthouse_rocks')!;
    g.s.area = rocks.area;
    g.s.x = rocks.x + 0.5;
    g.s.y = rocks.y + 0.5;
    g.s.tracked = 'fr_buzz';
    engageHere(g);
    expect(g.s.tracked).toBe('fr_buzz');
    g.s.quests.fr_buzz!.done = true;
    engageHere(g);
    expect(g.s.tracked).toBe('sq_hamm_shiny');
  });

  it('lists the finished quests as done, and none that are going', () => {
    const g = fresh();
    const [a, ai] = withStep(g, 'fetch');
    reopen(g, a, ai);
    const done = doneRows(g);
    expect(done.length).toBe(g.c.questOrder.length - 1);
    expect(done.every((r) => r.done && r.next === '')).toBe(true);
    expect(done.some((r) => r.id === a)).toBe(false);
  });

  it('the hint describes the quest and leaves the star as it was', () => {
    const g = fresh();
    const [a, ai] = withStep(g, 'talk');
    reopen(g, a, ai);
    const [b, bi] = withStep(g, 'fetch', [a]);
    reopen(g, b, bi);
    g.s.tracked = b;
    g.rt.restock = 'kept';
    g.rt.targetUp = 7;
    const h = questHint(g, a);
    expect(g.rt.restock).toBe('kept');
    expect(g.rt.targetUp).toBe(7);
    expect(h.text.length).toBeGreaterThan(0);
    const sentences = h.text.split(/(?<=[.!?])\s/);
    expect(sentences.length).toBeLessThanOrEqual(2);
    for (const s of sentences) expect(words(s)).toBeLessThanOrEqual(12);
    expect(h.text).not.toMatch(/[{}]/);
    // a talk step: it names who to find, and where
    const st = g.c.quests[a]!.steps[ai] as Step & { t: 'talk' };
    expect(h.text).toContain(charName(g, cast(g, st.who)));
    expect(h.key).toBe('Space');
  });

  it('a hand-in she cannot do yet says what to get and where, not who to find', () => {
    const g = fresh();
    reopen(g, 'j_logs', 0);
    const grandad = charName(g, cast(g, 'grandad'));
    const short = questHint(g, 'j_logs');
    expect(short.text).toMatch(/^Get 8 logs/);
    expect(short.text).not.toContain(grandad);
    expect(short.icon).toBe('log');
    // with the logs in her bag it names the person and where they stand
    g.s.pouch.log = 8;
    const ready = questHint(g, 'j_logs');
    expect(ready.text).toContain(grandad);
    expect(ready.text).not.toMatch(/^Get /);
  });

  it('eggs and milk name the pen, not "look around"', () => {
    const g = fresh();
    for (const [id, i] of [
      ['sq_mummy_eggs', 1],
      ['sq_farmer_pens', 2],
    ] as const) {
      reopen(g, id, i);
      const st = g.c.quests[id]!.steps[i]!;
      const h = questHint(g, id);
      expect(h.text, id + ' ' + st.t).not.toMatch(/Look around|Look for/);
      expect(h.text, id).toMatch(/^Get |^Go to /);
    }
  });

  it('a craft step far away says to press E, as the hint by the bench does', () => {
    const g = fresh();
    const [a, ai] = withStep(g, 'craft');
    reopen(g, a, ai);
    expect(questHint(g, a).key).toBe('E');
  });

  it('every step of every quest has a hint with words and no tokens or keyboard instructions', () => {
    const g = fresh();
    for (const id of g.c.questOrder) {
      const def = g.c.quests[id]!;
      for (let i = 0; i <= def.steps.length; i++) {
        reopen(g, id, i);
        const h = questHint(g, id);
        expect(h.text, `${id} step ${i}`).not.toBe('');
        expect(h.text, `${id} step ${i}`).not.toMatch(/[{}]|undefined/);
        expect(h.text, `${id} step ${i}`).not.toMatch(/\b(?:Space|Then press)\b/);
      }
      g.s.quests[id] = { step: 0, n: 0, done: true };
    }
  });
});
