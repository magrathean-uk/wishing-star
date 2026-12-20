import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { rebuildArea } from '../src/core/grid.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { startRide } from '../src/core/train.ts';
import type { Clip, Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { Bridges } from '../src/game/three/bridges.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { createActor, trimCastCache } from '../src/game/three/cast.ts';
import { Falls } from '../src/game/three/falls.ts';
import { accessibleWidth, Land, WATER } from '../src/game/three/land.ts';
import { Railway } from '../src/game/three/railway.ts';
import { Room } from '../src/game/three/room.ts';
import { modelFor } from '../src/game/three/scenery.ts';
import { bake } from '../src/game/three/sculpt.ts';
import { checkHouses } from './three-houses.ts';

const island = content.areas.island!;
const game = (): Game => {
  const g = newGame(content, { seed: 81, hero: 'ellie', xmas: false });
  Object.assign(g.s, { area: 'island', x: 78.94, y: 49.25 });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [], spawnT: 1e9 });
  for (const q of Object.values(g.s.quests)) q.done = true;
  rebuildArea(g, 'island');
  return g;
};
function valid(geo: T.BufferGeometry, tag: string): void {
  const count = geo.getAttribute('position').count;
  if (!count || !geo.index?.count || geo.index.count % 3 !== 0) throw new Error(tag + ' has no triangles');
  if (geo.index.array.some((n) => n >= count)) throw new Error(tag + ' has invalid indices');
  for (const id of ['position', 'normal', 'color', 'glow', 'uv']) {
    const attr = geo.getAttribute(id);
    if (!attr || attr.count !== count || !attr.array.every(Number.isFinite))
      throw new Error(tag + ' has invalid ' + id);
  }
}

describe('3D presentation', () => {
  it('has complete geometry in both seasons for map objects and all build choices', () => {
    for (const winter of [false, true]) {
      const check = (id: string, w = 1, h = 1) => {
        const model = modelFor(id, w, h, 0, winter);
        if (!model) throw new Error('No mesh for ' + id);
        const geo = bake(model);
        valid(geo, id);
        geo.dispose();
      };
      for (const obj of Object.values(content.objects)) {
        // The falls and stations each have a live renderer, covered below.
        if (obj.id === 'waterfall' || obj.id === 'station') continue;
        check(obj.id, obj.w, obj.h);
      }
      for (const item of Object.values(content.items)) {
        if (item.place) check(item.id, item.place.w, item.place.h);
        if (item.grows)
          for (let age = 0; age <= item.grows.days; age++) {
            const crop = bake(modelFor(item.id, 1, 1, age, winter)!);
            valid(crop, item.id);
            crop.dispose();
          }
      }
    }
  });
  it('keeps house variants deterministic, grounded and within their map footprints', () => {
    expect(checkHouses().length).toBeGreaterThan(100);
  });
  it('puts a rendered deck and the walking surface on every mapped crossing', () => {
    const g = game();
    const land = new Land(island);
    const mat = new T.MeshStandardMaterial();
    const bridges = new Bridges(land, mat, false);
    for (const b of land.bridges) {
      const x = b.x + b.w / 2,
        z = b.y + b.h / 2;
      expect(land.ground(x, z)).toBeLessThan(WATER);
      expect(land.height(x, z)).toBeGreaterThan(WATER);
      if (b.flag) g.s.flags[b.flag] = 1;
      bridges.update(g, 1, true, x, z);
    }
    expect(bridges.root.children.length).toBe(land.bridges.length);
    for (const mesh of bridges.root.children) valid((mesh as T.Mesh).geometry, mesh.name);
    const falls = new Falls(land, mat, false);
    falls.update(103, 4, 2, false);
    const box = new T.Box3().setFromObject(falls.root);
    expect(box.max.y).toBeGreaterThan(2.4);
    expect(box.min.y).toBeLessThan(WATER);
    falls.dispose();
    bridges.dispose();
    mat.dispose();
  });
  it('grows the cottage with the two real upgrades and frames all other interiors', () => {
    const g = game();
    const mat = new T.MeshStandardMaterial();
    const a = content.areas.cottage!;
    expect(accessibleWidth(g, a)).toBe(10);
    g.s.flags.house1 = 1;
    expect(accessibleWidth(g, a)).toBe(13);
    g.s.flags.house2 = 1;
    expect(accessibleWidth(g, a)).toBe(a.w);
    const rig = new CameraRig();
    for (const b of Object.values(content.areas)) {
      const land = new Land(b, accessibleWidth(g, b));
      if (!land.room) continue;
      const room = new Room(land, mat);
      for (const mesh of room.root.children) valid((mesh as T.Mesh).geometry, b.id);
      rig.reset();
      rig.update(g, land, { x: b.w / 2, z: b.h / 2 }, 0, false);
      for (const d of b.doors) expect(rig.inView(d.x + 0.5, d.y + 0.5, 0, 0.01), b.id).toBe(true);
      room.dispose();
    }
    mat.dispose();
  });
  it('animates every person, enemy and animal without invalid transforms or changing content', () => {
    const clips: Clip[] = [
      'idle',
      'walk',
      'wave',
      'talk',
      'swing',
      'fish',
      'cheer',
      'sleep',
      'hurt',
      'attack',
      'hop',
      'calm',
      'dizzy',
      'look',
    ];
    const defs = [...Object.values(content.chars), ...Object.values(content.animals), ...Object.values(content.mobs)];
    const baseline = JSON.stringify(defs);
    for (const d of defs) {
      const actor = createActor(d.id, d.body, !!content.heroes[d.id]);
      for (const clip of clips) {
        actor.pose(clip, 1.03, 0.45, clip === 'fish' ? 'fishing_rod' : 'wood_axe', false);
        actor.root.updateMatrixWorld(true);
        actor.root.traverseVisible((o) => {
          if (!o.matrixWorld.elements.every(Number.isFinite)) throw new Error(d.id + ' ' + clip);
        });
      }
      actor.pose('idle', 1.88, 0, null, true);
      const bounds = new T.Box3().setFromObject(actor.root);
      expect(bounds.max.y, d.id).toBeGreaterThan(0.1);
      expect(bounds.max.y, d.id).toBeLessThan(8);
      actor.dispose();
    }
    trimCastCache();
    expect(JSON.stringify(defs)).toBe(baseline);
  });
  it('carries the hero through two live rail legs and returns control to the player', () => {
    const g = game(),
      home = content.railway!.stations.find((s) => s.id === 'home')!;
    g.s.flags.site_north_bridge = 1;
    g.s.x = home.px;
    g.s.y = home.py;
    rebuildArea(g, 'island');
    const mat = new T.MeshStandardMaterial();
    const railway = new Railway(new Land(island), mat, true);
    const update = () => railway.update(g, g.s.x, g.s.y, 18, 0.6, 1 / 60, false);
    update();
    expect(railway.root.children.length).toBeGreaterThan(5);
    expect(startRide(g, 'peppa')).toBe(true);
    let rideFrames = 0,
      drift = 0;
    for (let i = 0; i < 3600 && g.rt.train; i++) {
      step(g, NO_INPUT);
      g.ev.length = 0;
      update();
      if (g.rt.train?.phase === 'ride') {
        const seat = railway.seatAt('hero', 0);
        if (!seat || ![seat.x, seat.y, seat.z, seat.yaw].every(Number.isFinite)) throw new Error('lost a passenger');
        drift = Math.max(drift, Math.hypot(g.s.x - seat.x, g.s.y - seat.z));
        rideFrames++;
      }
    }
    expect(rideFrames).toBeGreaterThan(800);
    expect(drift).toBeLessThan(0.55);
    expect(g.rt.train).toBeFalsy();
    expect(g.rt.mode).toBe('play');
    expect(railway.seatAt('hero', 0)).toBeNull();
    railway.dispose();
    mat.dispose();
  });
});
