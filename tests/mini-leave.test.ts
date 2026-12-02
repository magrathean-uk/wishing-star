// Review minigames-30: only Keepy Uppy and Hide and Seek could be left part way. Now every mini-game can be left
// mid-round and she lands where she stood with nothing lost. X, Escape and the touch Stop button leave; in the
// archery targets X shoots, so there only Escape leaves. A claw go spent on a round she leaves is given back.
import { describe, expect, it } from 'vitest';
import { clawReady, startMini } from '../src/core/minigames.ts';
import { startQuiz } from '../src/core/quiz.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { strings } from '../src/data/strings.ts';

const fresh = (): Game => {
  const g = newGame(content, { seed: 5, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  g.rt.npcs.length = 0;
  g.rt.mobs.length = 0;
  return g;
};
/** Into the game and past its start card, a little way into the round. */
const playing = (game: string, charge: 'free' | 'earned' | null = null): Game => {
  const g = fresh();
  if (game === 'quiz') startQuiz(g);
  else startMini(g, game, null, '', 0, charge);
  for (let i = 0; i < 30; i++) step(g, NO_INPUT);
  step(g, { ...NO_INPUT, act: true });
  expect(g.rt.mini?.st).toBe(1);
  for (let i = 0; i < 60; i++) step(g, NO_INPUT);
  expect(g.rt.mini?.st).toBe(1);
  return g;
};

const LEAVE_X = ['puddles', 'race', 'claw', 'snowball', 'minecart', 'quiz'];

describe('every mini-game can be left mid-round', () => {
  for (const game of LEAVE_X) {
    it(`${game}: X leaves, she stands where she stood and nothing is lost`, () => {
      const g = playing(game);
      const at = [g.s.area, g.s.x, g.s.y];
      const tickets = JSON.stringify(g.s.bag);
      const stars = g.s.stars[game];
      step(g, { ...NO_INPUT, back: true });
      expect(g.rt.mini).toBeNull();
      expect(g.rt.mode).toBe('play');
      expect([g.s.area, g.s.x, g.s.y]).toEqual(at);
      expect(JSON.stringify(g.s.bag)).toBe(tickets);
      expect(g.s.stars[game]).toBe(stars);
    });
    it(`${game}: Escape (the back command) leaves too`, () => {
      const g = playing(game);
      step(g, { ...NO_INPUT, cmd: { c: 'back' } });
      expect(g.rt.mini).toBeNull();
      expect(g.rt.mode).toBe('play');
    });
    it(`${game}: the key line says X stops it`, () => {
      expect(strings[`keys:${game}`] ?? '').toContain('{X} Stop');
    });
  }

  it('targets: X still shoots and does not leave, Escape leaves', () => {
    const g = playing('targets');
    step(g, { ...NO_INPUT, back: true, fire: true });
    expect(g.rt.mini?.game).toBe('targets');
    expect(g.rt.mini?.n[9]).toBe(1);
    step(g, { ...NO_INPUT, cmd: { c: 'back' } });
    expect(g.rt.mini).toBeNull();
    expect(g.rt.mode).toBe('play');
  });

  it('the claw gives back an earned go she leaves', () => {
    const g = fresh();
    g.s.flags.claw_free = 1;
    g.s.counts.clawGoes = 2;
    startMini(g, 'claw', null, '', 0, 'earned');
    for (let i = 0; i < 30; i++) step(g, NO_INPUT);
    step(g, { ...NO_INPUT, act: true });
    expect(g.s.counts.clawGoes).toBe(1);
    for (let i = 0; i < 30; i++) step(g, NO_INPUT);
    step(g, { ...NO_INPUT, back: true });
    expect(g.rt.mini).toBeNull();
    expect(g.s.counts.clawGoes).toBe(2);
  });

  it('the claw gives back the free go she leaves', () => {
    const g = fresh();
    startMini(g, 'claw', null, '', 0, 'free');
    for (let i = 0; i < 30; i++) step(g, NO_INPUT);
    step(g, { ...NO_INPUT, act: true });
    expect(g.s.flags.claw_free).toBe(1);
    for (let i = 0; i < 30; i++) step(g, NO_INPUT);
    step(g, { ...NO_INPUT, cmd: { c: 'back' } });
    expect(g.rt.mini).toBeNull();
    expect(g.s.flags.claw_free).toBeFalsy();
    expect(clawReady(g)).toBe(true);
  });
});
