import { it, expect } from 'vitest';
import type * as T from 'three';
import { newGame } from '../src/core/state.ts';
import { enterArea } from '../src/core/hero.ts';
import { refreshNpcs, stepNpcs } from '../src/core/npcs.ts';
import { content } from '../src/data/content.ts';
import { Players } from '../src/game/three/actors.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { Land } from '../src/game/three/land.ts';
import { Rings } from '../src/game/three/rings.ts';
import { liveActors } from '../src/game/three/cast/kit.ts';

it('carries the same fitted player through doors and releases the rig on a change of hero or save', () => {
  const g = newGame(content, { hero: 'gabby', seed: 7 });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [] });
  g.s.pouch.iron_helmet = 1;
  g.s.gear.helmet = 'iron_helmet';
  const before = liveActors(),
    cast = new Players(),
    rig = new CameraRig(),
    rings = new Rings();
  const draw = () => {
    const land = new Land(content.areas[g.s.area]!);
    rig.reset();
    rig.update(g, land, { x: g.s.x, z: g.s.y }, 1 / 60, false);
    rings.clear();
    cast.update(g, land, rig, 1, 1 / 60, false, rings);
    return cast.at(0)!;
  };
  try {
    const hero = draw();
    const helmet = hero.getObjectByName('helmet');
    expect(helmet).toBeDefined();
    for (const area of ['cave', 'cottage']) {
      enterArea(g, area, 5.5, 4.5, 'left');
      cast.reset(g);
      expect(cast.at(0)).toBeUndefined();
      expect(liveActors()).toBe(before + 1);
      expect(draw()).toBe(hero);
      expect(hero.rotation.y).toBeCloseTo(-Math.PI / 2);
      expect(hero.getObjectByName('helmet')).toBe(helmet);
    }
    g.s.hero = 'ellie';
    cast.reset(g);
    expect(liveActors()).toBe(before);
    const next = draw();
    expect(next.name).toBe('Hero ellie');
    expect(next).not.toBe(hero);
    cast.reset();
    expect(liveActors()).toBe(before);
    expect(cast.root.children.length).toBe(0);
  } finally {
    cast.dispose();
    rings.dispose();
  }
});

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
