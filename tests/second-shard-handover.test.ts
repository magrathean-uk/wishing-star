import { describe, expect, it } from 'vitest';
import { questActive } from '../src/core/cond.ts';
import { engage, finishQuest, place, refreshQuests, stepTarget } from '../src/core/quests.ts';
import { boot, newGame } from '../src/core/state.ts';
import { goalLine } from '../src/core/goal.ts';
import { guideOf, onTheWay, routeFrom, stepGuide } from '../src/core/guide.ts';
import { fill } from '../src/core/talk.ts';
import { content } from '../src/data/content.ts';
import type { Line } from '../src/core/types.ts';
import { checkReading } from '../tools/check/reading.ts';
import personal from '../src/data/personal.json';

function speechText(line: Line): string {
  return typeof line === 'string' ? line : line.l;
}

describe('Market Day after the second shard', () => {
  it('starts after both chapter orders and home1, for every playable hero', () => {
    const heroes = Object.keys(content.heroes);
    const chapterOrders = [
      ['ch1', 'ch2'],
      ['ch2', 'ch1'],
    ];

    for (const hero of heroes) {
      for (const [first, second] of chapterOrders) {
        const g = newGame(content, { seed: 17, hero });
        g.s.shards = 2;
        g.s.quests.prologue!.done = true;
        refreshQuests(g);
        expect(questActive(g, 'ch1')).toBe(true);
        expect(questActive(g, 'ch2')).toBe(true);
        expect(questActive(g, 'home1')).toBe(true);

        finishQuest(g, 'home1');
        finishQuest(g, first!);
        expect(g.s.quests.home2).toBeUndefined();
        finishQuest(g, second!);

        expect(g.s.quests.home2?.step).toBe(0);
        expect(g.s.tracked).toBe('home2');
        expect(g.s.flags['guidance:home2']).toBe(1);
        g.rt.target = stepTarget(g, 'home2');
        expect(g.rt.target?.label).toBe("Granny's Garden");
        stepGuide(g);
        expect(goalLine(g)?.text).toBe('Meet Granny for Market Day');
        expect(routeFrom(g).length).toBeGreaterThan(0);
        const path = routeFrom(g, 6);
        expect(onTheWay(g, path.at(-2)! + 0.5, path.at(-1)! + 0.5)).toBe(true);

        engage(g, 'sq_dad_trail');
        refreshQuests(g);
        expect(g.s.tracked).toBe('sq_dad_trail');
        expect(boot(content, structuredClone(g.s)).s.tracked).toBe('sq_dad_trail');
      }
    }
  });

  it('routes home1 first after both chapter endings, even when an optional quest was being tracked', () => {
    const heroes = Object.keys(content.heroes);
    const chapterOrders = [
      ['ch1', 'ch2'],
      ['ch2', 'ch1'],
    ];

    for (const hero of heroes) {
      for (const [first, second] of chapterOrders) {
        const g = newGame(content, { seed: 23, hero });
        g.s.shards = 2;
        g.s.quests.prologue!.done = true;
        refreshQuests(g);
        finishQuest(g, first!);
        finishQuest(g, second!);

        expect(questActive(g, 'home1')).toBe(true);
        expect(g.s.quests.home2).toBeUndefined();
        expect(questActive(g, 'sq_dad_trail')).toBe(true);
        expect(g.s.tracked).toBe('home1');
        expect(g.s.flags['guidance:home1']).toBe(1);
        expect(g.s.flags['guidance:home1-market']).toBe(1);
        expect(
          g.ev.some((ev) => ev.t === 'toast' && ev.kind === 'info' && ev.text === 'guidance_home_before_market'),
        ).toBe(true);
        g.rt.target = stepTarget(g, 'home1');
        stepGuide(g);
        expect(goalLine(g)?.text).not.toBe(content.strings.guidance_home_before_market);
        expect(routeFrom(g).length).toBeGreaterThan(0);
        const path = routeFrom(g, 6);
        expect(onTheWay(g, path.at(-2)! + 0.5, path.at(-1)! + 0.5)).toBe(true);

        engage(g, 'sq_dad_trail');
        refreshQuests(g);
        expect(g.s.tracked).toBe('sq_dad_trail');
        expect(
          g.ev.filter((ev) => ev.t === 'toast' && ev.kind === 'info' && ev.text === 'guidance_home_before_market'),
        ).toHaveLength(1);
        expect(boot(content, structuredClone(g.s)).s.tracked).toBe('sq_dad_trail');

        const legacy = structuredClone({ ...g.s, tracked: 'sq_dad_trail' });
        delete legacy.flags['guidance:home1'];
        delete legacy.flags['guidance:home1-market'];
        const loaded = boot(content, legacy);
        expect(loaded.s.tracked).toBe('home1');
        expect(
          loaded.ev.some((ev) => ev.t === 'toast' && ev.kind === 'info' && ev.text === 'guidance_home_before_market'),
        ).toBe(true);
        loaded.rt.target = stepTarget(loaded, 'home1');
        stepGuide(loaded);
        expect(goalLine(loaded)?.text).not.toBe(content.strings.guidance_home_before_market);
      }
    }
  });

  it('keeps each Home 1 step on its own destination after the handover cue', () => {
    const g = newGame(content, { seed: 31, hero: 'ellie' });
    g.s.shards = 2;
    g.s.quests.prologue!.done = true;
    g.s.quests.ch1 = { step: content.quests.ch1!.steps.length, n: 0, done: true };
    g.s.quests.ch2 = { step: content.quests.ch2!.steps.length, n: 0, done: true };
    g.s.quests.home1 = { step: 0, n: 0, done: false };
    g.s.quests.sq_dad_trail = { step: 0, n: 0, done: false };
    g.s.tracked = 'sq_dad_trail';
    refreshQuests(g);
    expect(g.s.tracked).toBe('home1');
    expect(g.ev.some((ev) => ev.t === 'toast' && ev.text === 'guidance_home_before_market')).toBe(true);
    g.ev.length = 0;

    g.s.quests.home1!.step = 3;
    g.rt.target = stepTarget(g, 'home1');
    stepGuide(g);
    expect(g.rt.target).toMatchObject(place(g, 'dad_lookout')!);
    expect(goalLine(g)?.text).toBe('Find Dad');
    expect(routeFrom(g).length).toBeGreaterThan(0);

    g.s.quests.home1!.step = 5;
    g.rt.target = stepTarget(g, 'home1');
    stepGuide(g);
    expect(g.rt.target).toMatchObject(place(g, 'plot_gate')!);
    expect(goalLine(g)?.text).toBe('Go home');
    expect(routeFrom(g).length).toBeGreaterThan(0);
  });

  it('keeps the cottage-door action on a Home 1 step after the handover cue', () => {
    const g = newGame(content, { seed: 33, hero: 'ellie' });
    g.s.shards = 2;
    g.s.quests.prologue!.done = true;
    g.s.quests.ch1 = { step: content.quests.ch1!.steps.length, n: 0, done: true };
    g.s.quests.ch2 = { step: content.quests.ch2!.steps.length, n: 0, done: true };
    g.s.quests.home1 = { step: 0, n: 0, done: false };
    g.s.tracked = 'home1';
    g.s.flags['guidance:home1-market'] = 1;
    g.rt.target = stepTarget(g, 'home1');
    stepGuide(g);
    const cottageDoor = content.areas.island!.doors.find((door) => door.to === 'cottage')!;
    const gd = guideOf(g);
    gd.house = true;
    gd.door = { x: cottageDoor.x, y: cottageDoor.y, to: 'cottage' };
    gd.doorNear = false;

    expect(goalLine(g)).toMatchObject({ text: 'Go into your cottage', far: true, inside: true });
  });

  it('shows the handover once on an older save without taking a saved optional quest', () => {
    const old = newGame(content, { seed: 37, hero: 'bluey' });
    old.s.shards = 2;
    old.s.quests.prologue!.done = true;
    old.s.quests.ch1 = { step: content.quests.ch1!.steps.length, n: 0, done: true };
    old.s.quests.ch2 = { step: content.quests.ch2!.steps.length, n: 0, done: true };
    old.s.quests.home1 = { step: 3, n: 0, done: false };
    old.s.quests.sq_dad_trail = { step: 0, n: 0, done: false };
    old.s.flags['guidance:home1'] = 1;
    old.s.tracked = 'sq_dad_trail';

    const loaded = boot(content, structuredClone(old.s));
    expect(loaded.s.tracked).toBe('sq_dad_trail');
    expect(loaded.ev.filter((ev) => ev.t === 'toast' && ev.text === 'guidance_home_before_market')).toHaveLength(1);

    const resumed = boot(content, structuredClone(loaded.s));
    expect(resumed.s.tracked).toBe('sq_dad_trail');
    expect(resumed.ev.some((ev) => ev.t === 'toast' && ev.text === 'guidance_home_before_market')).toBe(false);
  });

  it('keeps the same prerequisites and makes Granny and Dad connect home tasks to the next adventure', () => {
    const market = content.quests.home2!;
    expect(market.requires).toEqual({ done: ['ch1', 'ch2', 'home1'] });
    expect(market.steps).toHaveLength(7);
    expect(market.steps[0]?.say?.[1]).toBe('granny: Ask {grandad} about your next adventure after Market Day.');
    expect(fill(newGame(content), speechText(market.steps[0]!.say![1]!).slice('granny: '.length))).toBe(
      'Ask Grandad about your next adventure after Market Day.',
    );
    expect(market.steps[0]?.far).toBe('Meet {granny} for Market Day');
    expect(market.steps[4]?.say?.[0]).toBe('dad: {grandad} has a plan for your next adventure.');
    expect(fill(newGame(content), speechText(market.steps[4]!.say![0]!).slice('dad: '.length))).toBe(
      'Grandad has a plan for your next adventure.',
    );
    expect(market.steps[4]?.say?.[1]).toBe('dad: Bandit and I will build your room first.');
    expect(content.quests.ch3?.requires).toEqual({ done: ['ch1', 'ch2', 'home2'] });
    expect(content.strings.guidance_home_before_market).toBe('Finish your home. Market Day is next.');
  });

  it('uses the updated Dad handover on an old save already at the same Market Day step', () => {
    const original = newGame(content, { seed: 19, hero: 'bluey' });
    original.s.shards = 2;
    original.s.quests.prologue = { step: content.quests.prologue!.steps.length, n: 0, done: true };
    original.s.quests.ch1 = { step: content.quests.ch1!.steps.length, n: 0, done: true };
    original.s.quests.ch2 = { step: content.quests.ch2!.steps.length, n: 0, done: true };
    original.s.quests.home1 = { step: content.quests.home1!.steps.length, n: 0, done: true };
    original.s.quests.home2 = { step: 4, n: 0, done: false };
    original.s.tracked = 'home2';

    const loaded = boot(content, structuredClone(original.s));
    expect(loaded.s.quests.home2?.step).toBe(4);
    expect(loaded.s.tracked).toBe('home2');
    expect(loaded.s.flags['guidance:home2']).toBe(1);
    expect(content.quests.home2!.steps[loaded.s.quests.home2!.step]!.say?.[0]).toBe(
      'dad: {grandad} has a plan for your next adventure.',
    );
  });

  it('resumes an older save at Market Day without needing another NPC conversation', () => {
    const original = newGame(content, { seed: 29, hero: 'bluey' });
    original.s.shards = 2;
    original.s.quests.prologue = { step: content.quests.prologue!.steps.length, n: 0, done: true };
    original.s.quests.ch1 = { step: content.quests.ch1!.steps.length, n: 0, done: true };
    original.s.quests.ch2 = { step: content.quests.ch2!.steps.length, n: 0, done: true };
    original.s.quests.home1 = { step: content.quests.home1!.steps.length, n: 0, done: true };
    original.s.quests.sq_dad_trail = { step: 0, n: 0, done: false };
    original.s.tracked = 'sq_dad_trail';

    const loaded = boot(content, structuredClone(original.s));
    expect(loaded.s.quests.home2?.step).toBe(0);
    expect(loaded.s.tracked).toBe('home2');
    expect(loaded.s.flags['guidance:home2']).toBe(1);
    loaded.rt.target = stepTarget(loaded, 'home2');
    stepGuide(loaded);
    expect(loaded.rt.target?.label).toBe("Granny's Garden");
    expect(goalLine(loaded)?.text).toBe('Meet Granny for Market Day');
    expect(routeFrom(loaded).length).toBeGreaterThan(0);
  });

  it('keeps all player-visible text within the reading gate', () => {
    expect(checkReading(content, personal).problems).toEqual([]);
  });
});
