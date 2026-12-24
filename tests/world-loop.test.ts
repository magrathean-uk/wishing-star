// The loop that the classic view and the 3D view share: steps, the hold on a hit, and the sounds of the rules.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ev, Game } from '../src/core/types.ts';

const state = vi.hoisted(() => ({ steps: 0, bring: [] as unknown[], heard: [] as string[] }));
vi.mock('../src/core/step.ts', () => ({
  step: (g: { ev: unknown[] }) => {
    state.steps++;
    g.ev.push(...state.bring.splice(0));
  },
}));
vi.mock('../src/game/audio.ts', () => ({
  Sound: {
    sfx: (id: string, volume = 1, pan = 0) => state.heard.push(`${id} ${+volume.toFixed(2)} ${+pan.toFixed(2)}`),
    arp: (id: string) => state.heard.push(`${id} run`),
    cue: (id: string) => state.heard.push(`cue ${id}`),
  },
}));
const { placeTune, RuleLoop } = await import('../src/game/world/loop.ts');

const FRAME = 1000 / 60;
const keys = { next: () => ({ mx: 0, my: 0 }), menuTap: () => 0 } as never;
const game = (over: object = {}) =>
  ({
    s: { area: 'island', x: 10, y: 10, time: 0 },
    c: { mobs: { king: { role: 'boss' } }, regions: { forest: { code: 'F', music: 'woods' } }, areas: {} },
    rt: { mini: null, cut: null },
    ev: [],
    ...over,
  }) as unknown as Game;

beforeEach(() => {
  state.steps = 0;
  state.bring.length = state.heard.length = 0;
});

describe('steps', () => {
  it.each([
    ['120 frames a second', 120],
    ['60 frames a second', 60],
    ['30 frames a second', 30],
  ])('runs 60 steps in a second of %s', (_name, rate) => {
    const loop = new RuleLoop();
    for (let i = 0; i < rate; i++) loop.run(game(), keys, false, 1000 / rate + 1e-9, { event: () => undefined });
    expect(state.steps).toBeGreaterThanOrEqual(59);
    expect(state.steps).toBeLessThanOrEqual(60);
  });
  it('catches up five steps after a long frame and lets the rest go', () => {
    const loop = new RuleLoop();
    loop.run(game(), keys, false, 5000, { event: () => undefined });
    expect([state.steps, loop.steps, loop.share]).toEqual([5, 5, 0]);
  });
  it('knows how far a frame is between two steps', () => {
    const loop = new RuleLoop();
    loop.run(game(), keys, false, FRAME * 1.5, { event: () => undefined });
    expect(loop.share).toBeCloseTo(0.5);
    loop.restart();
    expect(loop.share).toBe(0);
  });
  it('stops at once when the world has to wait for another area', () => {
    const loop = new RuleLoop();
    expect(loop.run(game(), keys, false, FRAME * 3.5, { event: () => undefined, waiting: () => true })).toBe(true);
    expect([state.steps, loop.share]).toEqual([1, 0]);
  });
  it('tells no more events once the view has ended the loop', () => {
    const event = vi.fn();
    state.bring.push({ t: 'sfx', id: 'pickup' });
    const loop = new RuleLoop();
    expect(loop.run(game(), keys, false, FRAME * 3, { event, stepped: () => true })).toBe(false);
    expect([state.steps, event.mock.calls.length]).toEqual([1, 0]);
  });
});

it('holds the picture on a hit, not behind a menu, and then goes on without catching up', () => {
  const loop = new RuleLoop();
  state.bring.push({ t: 'fx', id: 'hitmob', x: 0, y: 0 });
  loop.run(game(), keys, false, FRAME, { event: () => undefined });
  expect(loop.holding(FRAME, true)).toBe(false);
  const held = [1, 2, 3, 4].map(() => loop.holding(FRAME, false));
  expect(held).toEqual([true, true, true, false]);
  expect(state.steps).toBe(1);
  loop.run(game(), keys, false, FRAME, { event: () => undefined });
  expect(state.steps).toBe(2);
});

describe('sounds', () => {
  const hear = (...events: object[]) => {
    state.heard.length = 0;
    state.bring.push(...events);
    const g = game();
    const seen: Ev[] = [];
    new RuleLoop().run(g, keys, false, FRAME, { event: (ev) => seen.push(ev) });
    expect(seen).toHaveLength(events.length);
    expect(g.ev).toHaveLength(0);
    return [...state.heard];
  };
  it('fade and move with the distance', () => {
    expect(hear({ t: 'sfx', id: 'pickup' })).toEqual(['pickup 1 0']);
    expect(hear({ t: 'sfx', id: 'pickup', x: 14, y: 10 })).toEqual(['pickup 0.75 0.33']);
    expect(hear({ t: 'sfx', id: 'pickup', x: 10, y: 40 })).toEqual([]);
  });
  it('are one run for all the coins of a step', () => {
    const coin = { t: 'sfx', id: 'coin' };
    expect(hear(coin, coin, { t: 'toast', kind: 'item', item: 'emerald', n: 5 })).toEqual(['coin run']);
  });
  it('splash once, whether or not the rules asked for it', () => {
    expect(hear({ t: 'fx', id: 'ripple', x: 0, y: 0 })).toEqual(['plop 0.4 0']);
    expect(hear({ t: 'sfx', id: 'plop' }, { t: 'fx', id: 'ripple', x: 0, y: 0 })).toEqual(['plop 1 0']);
  });
  it.each([
    [{ t: 'fx', id: 'giveitem' }, 'give 0.8 0'],
    [{ t: 'fx', id: 'shootingstar' }, 'twinkle 0.7 0'],
    [{ t: 'fx', id: 'dizzy' }, 'dizzy 0.9 0'],
    [{ t: 'fx', id: 'thump' }, 'thump 0.9 0'],
    [{ t: 'fx', id: 'hopmark' }, 'windup 0.6 0'],
    [{ t: 'gear', kind: 'shieldHurt' }, 'shield 0.7 0'],
    [{ t: 'reward', kind: 'quest', id: 'ch1' }, 'cue quest'],
    [{ t: 'place', id: 'forest' }, 'cue place'],
  ])('answer %o', (event, sound) => {
    expect(hear(event)).toEqual([sound]);
  });
  it('stay quiet for a place that is not a region', () => {
    expect(hear({ t: 'place', id: 'cottage' })).toEqual([]);
  });
});

it('chooses the tune of the room, or outside that of the region', () => {
  const areas = {
    island: { id: 'island', music: 'sea', region: ['FF', 'F '], indoor: false },
    cafe: { id: 'cafe', music: 'cafe', region: [], indoor: true },
  };
  const at = (area: string, x: number, y: number) => {
    const g = game();
    Object.assign(g.c, { areas });
    Object.assign(g.s, { area, x, y });
    return placeTune(g);
  };
  expect(at('cafe', 0, 0)).toBe('cafe');
  expect(at('island', 0.5, 0.5)).toBe('woods');
  expect(at('island', 1.5, 1.5)).toBe('home');
});
