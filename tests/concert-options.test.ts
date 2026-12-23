// The music holds the clock and the commands back, but not a change she makes under Options (Pause opens on top of it).
import { expect, it } from 'vitest';
import { openConcert } from '../src/core/concert.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';

it('keeps a change under Options while a concert is paused, and still nothing else', () => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.cut = {
    id: 'huntrix',
    i: 0,
    t: 0,
    actors: {},
    cam: null,
    concert: openConcert(),
    backdrop: null,
    moving: [],
    then: null,
    dark: 0,
  };
  g.rt.mode = 'cut';
  g.rt.paused = true;
  g.s.opts.gentle = true;
  step(g, { ...NO_INPUT, cmd: { c: 'opt', key: 'gentle', value: false } });
  step(g, { ...NO_INPUT, cmd: { c: 'opt', key: 'music', value: 0.2 } });
  expect(g.s.opts.gentle).toBe(false);
  expect(g.s.opts.music).toBe(0.2);
  g.s.hot = 0;
  step(g, { ...NO_INPUT, cmd: { c: 'hot', i: 3 } });
  expect(g.s.hot).toBe(0);
  // the music itself waited
  expect(g.rt.cut?.concert?.entrance).toBe(0);
});
