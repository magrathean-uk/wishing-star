import { describe, expect, it } from 'vitest';
import { bestFood } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

describe('play review improvements', () => {
  it('preserves equipped gear and the promised quest food across a reload', async () => {
    const { give } = await import('../src/core/bag.ts');
    const { wear } = await import('../src/core/gear.ts');
    const { load, serialize } = await import('../src/core/save.ts');
    const g = newGame(content, { seed: 10, hero: 'koala' });
    g.s.quests = { sq_cakey_pie: { step: 2, n: 0, done: false } };
    g.s.bag = g.s.bag.map(() => null);
    give(g, 'wood_sword');
    wear(g, 'wood_sword');
    give(g, 'apple_pie');
    const restored = load(content, serialize(g), {}, false);
    expect(restored.s.gear).toEqual(g.s.gear);
    expect(restored.s.gear.sword).toBe('wood_sword');
    expect(restored.s.bag).toContainEqual({ id: 'apple_pie', n: 1 });
    expect(bestFood(restored)).toBe(-1);
  });

  it.each([
    [1, 2],
    [2, 1],
  ])('counts shard %i then %i once each across a restart', async (first, second) => {
    const { applyFx } = await import('../src/core/quests.ts');
    const { load, serialize } = await import('../src/core/save.ts');
    const g = newGame(content, { seed: 7, hero: 'koala' });
    applyFx(g, { shard: first });
    expect(g.ev).toContainEqual(expect.objectContaining({ t: 'toast', kind: 'shard', n: 1 }));
    const restored = load(content, serialize(g), {}, false);
    applyFx(restored, { shard: second });
    applyFx(restored, { shard: first });
    applyFx(restored, { shard: second });
    expect(restored.s.shards).toBe(2);
    expect(restored.s.pouch.shard).toBe(2);
    expect(restored.ev.filter((e) => e.t === 'toast' && e.kind === 'shard')).toEqual([
      expect.objectContaining({ n: 2 }),
    ]);
  });

  it('puts spare materials at her feet and keeps special finds', async () => {
    const { runCmd } = await import('../src/core/step.ts');
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.rt.mode = 'play';
    g.s.bag[0] = { id: 'log', n: 3 };
    runCmd(g, { c: 'drop', slot: 0 });
    expect(g.s.drops.at(-1)).toMatchObject({ id: 'log', n: 3, x: g.s.x, y: g.s.y, put: true });
    expect(g.s.bag[0]).toBeNull();
    g.s.bag[0] = { id: 'ender_pearl', n: 1 };
    runCmd(g, { c: 'drop', slot: 0 });
    expect(g.s.bag[0]?.n).toBe(1);
  });
  it('offers a fresh ordinary round and never bypasses a claw charge', async () => {
    const { startMini, stepMini, canReplay } = await import('../src/core/minigames.ts');
    const { NO_INPUT } = await import('../src/core/step.ts');
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.rt.mode = 'play';
    g.rt.q = [];
    startMini(g, 'puddles');
    const m = g.rt.mini!;
    m.st = 2;
    m.t = 4;
    expect(canReplay({ ...m, game: 'claw' })).toBe(false);
    expect(canReplay({ ...m, then: () => {} })).toBe(false);
    stepMini(g, { ...NO_INPUT, use: true });
    expect(g.rt.mini).toMatchObject({ game: 'puddles', st: 0 });
  });
  it('keeps a pie for a later step of an active quest when choosing food', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    g.s.quests = { sq_cakey_pie: { step: 2, n: 0, done: false } };
    g.s.bag = g.s.bag.map(() => null);
    g.s.bag[0] = { id: 'apple_pie', n: 1 };
    expect(bestFood(g)).toBe(-1);
    g.s.bag[0] = { id: 'apple_pie', n: 2 };
    expect(bestFood(g)).toBe(0);
    g.s.quests.sq_cakey_pie!.done = true;
    g.s.bag[0] = { id: 'apple_pie', n: 1 };
    expect(bestFood(g)).toBe(0);
  });

  it('sells nothing for less than a stall pays for it', () => {
    // (a row with a recipe sells how to make the thing, not the thing)
    for (const stall of Object.values(content.stalls))
      for (const row of stall.sells)
        if (!row.recipe)
          expect(row.price, `${stall.id}: ${row.item}`).toBeGreaterThanOrEqual(content.items[row.item]!.sell ?? 0);
  });
});

it('leaves ordinary chases behind and gives grace after the train arrives', async () => {
  const { enterArea } = await import('../src/core/hero.ts');
  const { makeMob } = await import('../src/core/mobs.ts');
  const { endRide, startRide, station } = await import('../src/core/train.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  const home = station(g, 'home')!;
  enterArea(g, 'island', home.px, home.py, 'down');
  g.s.flags.site_footbridge = 1;
  const ordinary = makeMob(g, 'zombie', home.px + 3, home.py, '');
  const story = makeMob(g, 'zombie', home.px + 4, home.py, '');
  story.tag = 'story';
  expect(startRide(g, 'bing')).toBe(true);
  expect(g.rt.mobs).not.toContain(ordinary);
  expect(g.rt.mobs).toContain(story);
  expect(g.rt.nudge).toContain('Hold X');
  endRide(g);
  expect(g.rt.safeT).toBeGreaterThanOrEqual(3);
});

it('does not promise a safe night when the lamp is first lit after dawn', async () => {
  const { lightLamp } = await import('../src/core/lamp.ts');
  const { DAWN_AT } = await import('../src/core/cond.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  g.s.time = DAWN_AT + 21;
  const lamp = content.areas.lamp_in!.objects.find((o) => o.type === 'big_lamp')!;
  lightLamp(g, lamp);
  const talk = (g.rt as typeof g.rt).talk;
  expect(talk?.text ?? talk?.lines.join(' ')).toContain('already passed');
});

it('holds dawn only while a forced night encounter is active here', async () => {
  const { stepClock } = await import('../src/core/clock.ts');
  const { DAWN_AT } = await import('../src/core/cond.ts');
  const { makeMob } = await import('../src/core/mobs.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  const steps = content.quests.ch5!.steps;
  const i = steps.findIndex((s, n) => s.t === 'defeat' && steps[n - 1]?.fx?.time === 'night');
  expect(i).toBeGreaterThan(0);
  g.s.quests = { ch5: { step: i, n: 0, done: false } };
  const mob = makeMob(g, 'zombie', g.s.x + 2, g.s.y, '');
  mob.tag = 'story';
  g.s.time = DAWN_AT - 1 / 120;
  stepClock(g);
  expect(g.s.time).toBe(DAWN_AT - 1 / 120);
  mob.gone = true;
  stepClock(g);
  expect(g.s.time).toBeGreaterThan(DAWN_AT);
});

it('introduces the chapter two creeper only when close enough to see', async () => {
  const { makeMob, stepMobs } = await import('../src/core/mobs.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.spawnT = 1e9;
  g.s.quests.ch2 = { step: 1, n: 0, done: false };
  const mob = makeMob(g, 'creeper', g.s.x + 12, g.s.y, '');
  mob.tag = 'story';
  stepMobs(g);
  expect(g.s.flags.ch2_creeper_seen).toBeUndefined();
  mob.x = g.s.x + 5;
  stepMobs(g);
  expect(g.s.flags.ch2_creeper_seen).toBe(1);
  expect(g.rt.nudge).toContain('A creeper!');
});

it('places quest drops once and explains when they were already in the bag', async () => {
  const { give } = await import('../src/core/bag.ts');
  const { settleQuests } = await import('../src/core/quests.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  const entry = Object.values(content.quests)
    .flatMap((q) => q.steps.map((s, i) => ({ q, s, i })))
    .find(({ s }) => s.t === 'fetch' && s.item === 'wool' && !!s.drop?.length)!;
  expect(entry).toBeDefined();
  if (entry.s.t !== 'fetch') throw new Error('expected fetch');
  g.s.quests = { [entry.q.id]: { step: entry.i, n: 0, done: false } };
  give(g, entry.s.item, entry.s.n ?? 1);
  settleQuests(g);
  expect(g.ev.some((e) => e.t === 'toast' && e.text === 'quest_already_have')).toBe(true);
  const dropped = g.s.drops.length;
  g.ev.length = 0;
  settleQuests(g);
  expect(g.s.drops.length).toBe(dropped);
  expect(g.ev.some((e) => e.t === 'toast' && e.text === 'quest_already_have')).toBe(false);
});

it('nudges about a packed bed only when returning to a bedless cottage at dusk', async () => {
  const { enterArea } = await import('../src/core/hero.ts');
  const { give } = await import('../src/core/bag.ts');
  const { DUSK_AT } = await import('../src/core/cond.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.s.placed = g.s.placed.filter((p) => p.item !== 'bed');
  give(g, 'bed');
  g.s.time = DUSK_AT;
  enterArea(g, 'island', 74.5, 77.5, 'down');
  enterArea(g, 'cottage', 6.5, 8.5, 'up');
  expect(g.rt.nudge).toContain('bed is in your bag');
});

it('waves when a staying friend meets the player leaving a small room', async () => {
  const { enterArea } = await import('../src/core/hero.ts');
  const { startStay } = await import('../src/core/guests.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  startStay(g, 'bingo');
  const small = Object.values(content.areas).find(
    (a) => a.indoor && a.w * a.h <= 72 && a.doors.some((d) => d.to === 'island'),
  )!;
  expect(small).toBeDefined();
  enterArea(g, small.id, 2.5, 2.5, 'down');
  const door = small.doors.find((d) => d.to === 'island')!;
  enterArea(g, 'island', door.tx + 0.5, door.ty + 0.5, 'down');
  expect(g.rt.npcs.find((n) => n.guest)?.clip).toBe('wave');
});

it('offers the host game after a completed greeting act', async () => {
  const { enterArea } = await import('../src/core/hero.ts');
  const { startStay } = await import('../src/core/guests.ts');
  const { talkNpc, refreshNpcs } = await import('../src/core/npcs.ts');
  const { NO_INPUT, step } = await import('../src/core/step.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.cut = null;
  g.rt.q = [];
  for (const q of Object.values(g.s.quests)) q.done = true;
  startStay(g, 'pando');
  enterArea(g, 'island', 31.5, 67.5, 'down');
  refreshNpcs(g);
  const n = g.rt.npcs.find((npc) => npc.id === 'pando' && npc.guest)!;
  expect(n).toBeDefined();
  talkNpc(g, n.k);
  for (let i = 0; i < 400 && g.rt.talk; i++) step(g, { ...NO_INPUT, act: i % 6 === 0 });
  expect(g.rt.act).toBeTruthy();
  for (let i = 0; i < 240 && g.rt.act; i++) step(g, NO_INPUT);
  expect(JSON.stringify((g.rt as typeof g.rt).talk?.lines)).toContain('play hide and seek');
});

it('gives a set hint for an unfound sticker and changes it after finding one', async () => {
  const { stickerSetHint } = await import('../src/core/stickerhints.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.s.stickers = {};
  expect(stickerSetHint(g, 'set_longdogs')).toContain('Home Meadow');
  g.s.stickers.longdog_1 = 1;
  expect(stickerSetHint(g, 'set_longdogs')).toContain('Wishing Square');
  expect(stickerSetHint(g, 'unrelated')).toBe('');
});

it('lists only available personal offers that have not been accepted', async () => {
  const { offerRows } = await import('../src/core/questpage.ts');
  const { offered } = await import('../src/core/quests.ts');
  const { test } = await import('../src/core/cond.ts');
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.s.shards = 8;
  for (const id of content.questOrder) g.s.quests[id] = { step: 0, n: 0, done: true };
  const def = Object.values(content.quests).find(
    (q) => (q.kind === 'side' || q.kind === 'friend') && !q.board && q.giver && test(g, q.requires),
  )!;
  expect(def).toBeDefined();
  delete g.s.quests[def.id];
  g.s.flags['off:' + def.id] = g.s.day;
  expect(offered(g, def)).toBe(true);
  expect(offerRows(g).some((r) => r.id === def.id && r.offer && r.who)).toBe(true);
  g.s.quests[def.id] = { step: 0, n: 0, done: false };
  expect(offerRows(g).some((r) => r.id === def.id)).toBe(false);
});
