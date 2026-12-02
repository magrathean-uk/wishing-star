import { afterEach, expect, it, vi } from 'vitest';
import { enterArea } from '../src/core/hero.ts';
import { refreshNpcs } from '../src/core/npcs.ts';
import { load, serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT } from '../src/core/step.ts';
import { endRide, startRide, station, stepTrain } from '../src/core/train.ts';
import { content } from '../src/data/content.ts';

const ride = () => {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  g.rt.mode = 'play';
  const home = station(g, 'home')!;
  enterArea(g, 'island', home.px, home.py, 'down');
  g.s.stay = { who: 'sam', day: g.s.day };
  refreshNpcs(g);
  g.s.animals.push({
    k: 99999,
    kind: 'cat',
    area: 'island',
    x: home.px,
    y: home.py,
    hx: home.px,
    hy: home.py,
    pet: true,
  });
  expect(startRide(g, 'bay')).toBe(true);
  for (let i = 0; i < 360; i++) stepTrain(g, NO_INPUT);
  expect(g.rt.train?.phase).toBe('ride');
  expect([g.s.x, g.s.y]).not.toEqual([home.px, home.py]);
  return { g, home };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('saves an interrupted ride at its departure with its animal, without moving the live ride', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  });
  const { saveNow, saveOnLeave, saveToLeave } = await import('../src/game/save.ts');
  const { g, home } = ride();
  const live = [g.s.x, g.s.y, g.s.animals.at(-1)!.x, g.s.animals.at(-1)!.y];
  for (const save of [() => saveNow(g, true), () => saveOnLeave(g), () => saveToLeave(g) === 'saved']) {
    expect(save()).toBe(true);
    const back = load(content, values.get('ws_save_1')!);
    expect([back.s.x, back.s.y]).toEqual([home.px, home.py]);
    const animal = back.s.animals.find((a) => a.k === 99999)!;
    expect([animal.x, animal.y]).toEqual([home.px, home.py]);
    expect(back.s.counts.train_rides).toBe(1);
    expect([g.s.x, g.s.y, g.s.animals.at(-1)!.x, g.s.animals.at(-1)!.y]).toEqual(live);
  }
  endRide(g);
  const arrived = load(content, serialize(g));
  const bay = station(g, 'bay')!;
  expect([arrived.s.x, arrived.s.y]).toEqual([bay.px, bay.py]);
});

it('preserves an intentional move to another area even if a ride was active', () => {
  const { g } = ride();
  enterArea(g, 'cottage', 4, 5, 'down');
  const back = load(content, serialize(g));
  expect([back.s.area, back.s.x, back.s.y]).toEqual(['cottage', 4, 5]);
});

it('honours a same-island teleport during a ride and stops the ride', () => {
  const { g, home } = ride();
  const guest = g.rt.npcs.find((n) => n.guest)!;
  expect(g.rt.train!.npcs).toContain(guest.k);
  const animal = g.s.animals.find((a) => a.k === 99999)!;
  enterArea(g, 'island', 40.5, 60.5, 'down');
  expect(g.rt.train).toBeNull();
  expect([g.s.x, g.s.y]).toEqual([40.5, 60.5]);
  expect(Math.hypot(animal.x - home.px, animal.y - home.py)).toBeLessThan(4);
  expect(Math.hypot(guest.x - g.s.x, guest.y - g.s.y)).toBeLessThan(4);
  stepTrain(g, NO_INPUT);
  const back = load(content, serialize(g));
  expect([back.s.area, back.s.x, back.s.y]).toEqual(['island', 40.5, 60.5]);
});
