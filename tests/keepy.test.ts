// Package 88 (G's play-test, 28 Nov 2026): Keepy Uppy could not be left part way, and the friends never touched the
// balloon. Now X (and Escape, and the touch Stop button, which press the same keys) leaves it and play goes on as
// before; the two friends take turns with her, walking under the balloon and tapping it back.
import { describe, expect, it } from 'vitest';
import { KEEPY, KEEPY_FRIENDS, keepyHittable, startMini } from '../src/core/minigames.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, runCmd, step } from '../src/core/step.ts';
import type { Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { strings } from '../src/data/strings.ts';

const playing = (): Game => {
  const g = newGame(content, { seed: 5, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  g.rt.npcs.length = 0;
  g.rt.mobs.length = 0;
  return g;
};
/** Into Keepy Uppy and past its start card. */
const begin = (g: Game) => {
  startMini(g, 'keepy');
  for (let i = 0; i < 30; i++) step(g, NO_INPUT);
  step(g, { ...NO_INPUT, act: true });
  expect(g.rt.mini?.st).toBe(1);
  for (let i = 0; i < 60; i++) step(g, NO_INPUT);
};

describe('Keepy Uppy can be left', () => {
  it('X part way through leaves it, and she walks about again', () => {
    const g = playing();
    const x0 = g.s.x;
    begin(g);
    step(g, { ...NO_INPUT, back: true });
    expect(g.rt.mini).toBeNull();
    expect(g.rt.mode).toBe('play');
    for (let i = 0; i < 30; i++) step(g, { ...NO_INPUT, mx: 1 });
    expect(g.s.x).not.toBe(x0);
  });

  it('Escape (the back command) leaves it too', () => {
    const g = playing();
    begin(g);
    runCmd(g, { c: 'back' });
    expect(g.rt.mini).toBeNull();
    expect(g.rt.mode).toBe('play');
  });

  it('the key line says how (the touch Stop button reads it: tests/touch.test.ts)', () => {
    expect(strings['keys:keepy'] ?? '').toContain('{X} Stop');
  });
});

describe('Keepy Uppy is a game together', () => {
  it('both friends walk to the balloon and tap it up in turn, and every tap counts', () => {
    const g = playing();
    begin(g);
    const m = g.rt.mini!;
    const taps: number[] = [];
    let lastPose = 0;
    let walked = 0;
    let prev7 = m.n[7]!;
    let prev8 = m.n[8]!;
    for (let f = 0; f < 60 * 120 && g.rt.mini?.st === 1; f++) {
      const n = m.n;
      // she follows the balloon on her turn and taps it when she can
      const target = n[9] === 0 ? n[1]! : 6;
      const mx = Math.abs(target - n[0]!) > 0.2 ? Math.sign(target - n[0]!) : 0;
      step(g, { ...NO_INPUT, mx, act: keepyHittable(g, m) });
      if (n[11]! > lastPose) taps.push(n[12]!);
      lastPose = n[11]!;
      walked += Math.abs(n[7]! - prev7) + Math.abs(n[8]! - prev8);
      prev7 = n[7]!;
      prev8 = n[8]!;
      // a friend's tap happens with the balloon in the garden, above the grass
      expect(n[2]!).toBeLessThan(KEEPY.ground + 0.01);
    }
    expect(m.st).toBe(2);
    // half the taps were the friends', taking turns
    expect(taps.length).toBeGreaterThanOrEqual(Math.floor(m.goal / 2) - 1);
    expect(taps.filter((t) => t === 1).length).toBeGreaterThan(2);
    expect(taps.filter((t) => t === 2).length).toBeGreaterThan(2);
    for (let i = 1; i < taps.length; i++) expect(taps[i]).not.toBe(taps[i - 1]);
    expect(walked).toBeGreaterThan(5);
    expect(m.stars).toBe(3);
    // the friends never drop it: the only drops are hers
    expect(m.n[5]).toBe(0);
  });

  it('a hit just past the grass line counts as a hit, not a drop as well', () => {
    const g = playing();
    begin(g);
    const m = g.rt.mini!;
    const n = m.n;
    n[9] = 0;
    n[0] = n[1]!;
    n[2] = KEEPY.ground + 0.01;
    n[4] = 1;
    n[6] = 0;
    const s0 = m.score;
    step(g, { ...NO_INPUT, act: true });
    expect(m.score).toBe(s0 + 1);
    expect(n[5]).toBe(0);
    expect(n[9]).toBeGreaterThan(0);
    expect(n[4]).toBeLessThan(-3);
  });

  it('her Space does nothing while it is a friend turn', () => {
    const g = playing();
    begin(g);
    const m = g.rt.mini!;
    m.n[9] = 1;
    m.n[0] = m.n[1]!;
    m.n[2] = KEEPY.hitTop + 0.5;
    m.n[4] = 1;
    m.n[13] = KEEPY_FRIENDS.home[0]!;
    const s0 = m.score;
    expect(keepyHittable(g, m)).toBe(false);
    step(g, { ...NO_INPUT, act: true });
    // only a friend's tap could have counted, and the friend is far off
    expect(m.score).toBe(s0);
  });
});
