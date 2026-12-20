import { it, expect } from 'vitest';
import type * as T from 'three';
import { newGame } from '../src/core/state.ts';
import { refreshNpcs, stepNpcs } from '../src/core/npcs.ts';
import { content } from '../src/data/content.ts';
import { Players } from '../src/game/three/actors.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { Land } from '../src/game/three/land.ts';
import { Rings } from '../src/game/three/rings.ts';
import { liveActors } from '../src/game/three/cast/kit.ts';

it('blends just the departing person over the step and releases the private materials', () => {
  const g = newGame(content, { hero: 'ellie', seed: 7 });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [] });
  g.s.quests.prologue!.step = 2;
  refreshNpcs(g);
  const land = new Land(content.areas.cottage!);
  const rig = new CameraRig();
  const rings = new Rings();
  const before = liveActors();
  const cast = new Players();
  const draw = () => {
    rig.update(g, land, { x: g.s.x, z: g.s.y }, 1 / 60, false);
    rings.clear();
    cast.update(g, land, rig, 1, 1 / 60, false, rings);
  };
  const skin = (key: number) =>
    (cast.at(key)!.getObjectByName('head')!.children[0] as T.Mesh<T.BufferGeometry, T.Material>).material;
  try {
    const mum = g.rt.npcs.find((n) => n.id === 'mum')!;
    const dad = g.rt.npcs.find((n) => n.id === 'dad')!;
    draw();
    const shared = skin(mum.k);
    expect(skin(dad.k)).toBe(shared);
    g.s.quests.prologue!.step = 3;
    refreshNpcs(g);
    const trip = g.rt.departures!.find((t) => t.person.id === 'mum')!;
    for (let i = 0; i < 320 && trip.crossed < 10; i++) stepNpcs(g);
    draw();
    const copy = skin(mum.k);
    expect(copy).not.toBe(shared);
    expect(copy.opacity).toBeCloseTo(0.5);
    expect(cast.at(mum.k)!.position.z).toBeGreaterThan(mum.y);
    expect(skin(dad.k)).toBe(shared);
    expect(shared.opacity).toBe(1);
    expect(skin(0).opacity).toBe(1);
    let released = false;
    copy.addEventListener('dispose', () => {
      released = true;
    });
    for (let i = 0; i < 12; i++) stepNpcs(g);
    draw();
    expect(cast.at(mum.k)).toBeUndefined();
    expect(cast.at(dad.k)).toBeDefined();
    cast.dispose();
    expect(released).toBe(true);
  } finally {
    cast.dispose();
    rings.dispose();
  }
  expect(liveActors()).toBe(before);
});
