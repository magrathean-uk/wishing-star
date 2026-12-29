import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { rebuildArea } from '../src/core/grid.ts';
import { lightLamp } from '../src/core/lamp.ts';
import { give } from '../src/core/bag.ts';
import { gather } from '../src/core/hero.ts';
import { applyFx } from '../src/core/quests.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { startRide } from '../src/core/train.ts';
import type { Clip, Game } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { Bridges } from '../src/game/three/bridges.ts';
import { HandLamp, carryingLight } from '../src/game/three/handLamp.ts';
import { Beacon } from '../src/game/three/beacon.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { createActor, trimCastCache } from '../src/game/three/cast.ts';
import { Falls } from '../src/game/three/falls.ts';
import { WEB_KNOT } from '../src/game/three/features.ts';
import { Flights } from '../src/game/three/flights.ts';
import { compactGraphics } from '../src/game/three/device.ts';
import { growthAt } from '../src/game/three/flora/growth.ts';
import { Kit, Part } from '../src/game/three/flora/kit.ts';
import { habitats } from '../src/game/three/habitats.ts';
import { dune } from '../src/game/three/dunes.ts';
import { Chests } from '../src/game/three/hinges.ts';
import { accessibleWidth, Land, WATER } from '../src/game/three/land.ts';
import { Tracks } from '../src/game/three/prints.ts';
import { Starlight } from '../src/game/three/starlight.ts';
import { footing, stepSound } from '../src/game/world/footing.ts';
import { Railway } from '../src/game/three/railway.ts';
import { Rings } from '../src/game/three/rings.ts';
import { Wildlife } from '../src/game/three/wildlife.ts';
import { Room } from '../src/game/three/room.ts';
import { Underground } from '../src/game/three/underground.ts';
import { modelFor, Scenery } from '../src/game/three/scenery.ts';
import { bake, ScenicPaint } from '../src/game/three/sculpt.ts';
import { makeHouse } from '../src/game/three/houses.ts';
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
  it('keeps the lightweight path with a touch screen and desktop browser identity', () => {
    for (const maxTouchPoints of [1, 5, 10])
      expect(compactGraphics({ maxTouchPoints, hardwareConcurrency: 8 })).toBe(true);
    expect(compactGraphics({ maxTouchPoints: 0, hardwareConcurrency: 4 })).toBe(true);
    expect(compactGraphics({ maxTouchPoints: 0, hardwareConcurrency: 12 }, false)).toBe(false);
    expect(compactGraphics({ maxTouchPoints: 0, hardwareConcurrency: 8 }, true)).toBe(true);
  });
  it('keeps the same graphics budget when the Dell uses a mouse', () => {
    const laptop = { maxTouchPoints: 0, hardwareConcurrency: 8 };
    expect(compactGraphics(laptop, false, 'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11)')).toBe(
      true,
    );
    expect(compactGraphics(laptop, false, 'Intel UHD Graphics 6200')).toBe(false);
  });
  it('varies neighbouring plants without re-rolling them when the area reloads', () => {
    for (const type of ['oak', 'gum_tree', 'birch', 'pine', 'dark_oak', 'bush', 'fern', 'hedge', 'orange_tree']) {
      const plants = Array.from({ length: 48 }, (_, i) => growthAt(type, 66.5 + i, 32.5, false)!);
      expect(plants[0]).toEqual(growthAt(type, 66.5, 32.5, false));
      expect(new Set(plants.map((p) => p.variant)).size).toBe(type === 'hedge' || type === 'orange_tree' ? 3 : 5);
      expect(new Set(plants.map((p) => p.size.y)).size).toBeGreaterThan(42);
      expect(new Set(plants.map((p) => p.tint.getHex())).size).toBeGreaterThan(12);
      const snow = growthAt(type, 66.5, 32.5, true)!;
      expect(snow.size).toEqual(plants[0]!.size);
      expect(snow.angle).toBe(plants[0]!.angle);
      expect(snow.tint).not.toEqual(plants[0]!.tint);
    }
    expect(growthAt('cottage', 0, 0, false)).toBeUndefined();
  });
  it('fits every plant part to the tallest tip without widening the base', () => {
    const plant = new Kit('test', false);
    plant.solid.pos.push(1, 2, -1);
    plant.glow.pos.push(0, 4, 0);
    plant.fitHeight(6, 0);
    expect(plant.solid.pos).toEqual([1, 3, -1]);
    expect(plant.glow.pos).toEqual([0, 6, 0]);
  });
  it('keeps mobile tree silhouettes while lowering the total triangle count', () => {
    let full = 0,
      light = 0;
    for (const type of ['dark_oak', 'oak', 'mallee', 'gum_tree', 'birch', 'pine'])
      for (const winter of [false, true]) {
        for (let v = 0; v < 5; v++) {
          const make = (compact: boolean) => bake(modelFor(type, 1, 1, v, winter, false, '', compact)!);
          const a = make(false),
            b = make(true);
          valid(b, type);
          const h1 = a.boundingBox!.max.y,
            h2 = b.boundingBox!.max.y;
          expect(h2, type).toBeGreaterThan(h1 * 0.85);
          expect(h2, type).toBeLessThan(h1 * 1.15);
          full += a.index!.count;
          light += b.index!.count;
          a.dispose();
          b.dispose();
        }
      }
    expect(light).toBeLessThan(full * 0.68);
  }, 20000);
  it('keeps both banks and their winter cover on tablets with fewer small stone faces', () => {
    for (const winter of [false, true]) {
      for (let variant = 0; variant < 5; variant++) {
        const make = (compact: boolean) => bake(modelFor('river_rock', 1, 1, variant, winter, false, '', compact)!);
        const a = make(false),
          b = make(true);
        valid(b, 'river_rock');
        expect(b.index!.count).toBeLessThan(a.index!.count / 2);
        const full = a.boundingBox!.getSize(new T.Vector3());
        const tablet = b.boundingBox!.getSize(new T.Vector3()).divide(full);
        for (const ratio of tablet.toArray()) {
          expect(ratio).toBeGreaterThan(0.84);
          expect(ratio).toBeLessThan(1.16);
        }
        a.dispose();
        b.dispose();
      }
      const mat = new T.MeshBasicMaterial();
      const falls = new Falls(new Land(island), mat, winter, true);
      const banks = falls.root.children.filter((m): m is T.Mesh => m instanceof T.Mesh && m.name === 'Gorge');
      expect(banks.length).toBeGreaterThan(1);
      // Keep the fine greenery on screen. Only the large silhouettes need to
      // be drawn again by the shadow and reflection cameras.
      const trim = banks.filter((m) => !m.castShadow);
      expect(trim.reduce((n, m) => n + m.geometry.index!.count / 3, 0)).toBeGreaterThan(19000);
      expect(trim.every((m) => !m.layers.isEnabled(0) && m.layers.isEnabled(1))).toBe(true);
      expect(banks.some((m) => m.layers.isEnabled(0) && m.castShadow)).toBe(true);
      const bounds = new T.Box3();
      let disposed = 0;
      for (const bank of banks) {
        valid(bank.geometry, 'gorge');
        bounds.union(bank.geometry.boundingBox!);
        bank.geometry.addEventListener('dispose', () => disposed++);
      }
      expect(bounds.min.x).toBeLessThan(-11);
      expect(bounds.max.x).toBeGreaterThan(11);
      const { x, z } = falls.root.position;
      falls.update(x + 26, z, 1, true, 21);
      expect(falls.root.visible).toBe(true);
      falls.update(x + 50, z, 1, true, 21);
      expect(falls.root.visible).toBe(false);
      falls.dispose();
      expect(disposed).toBe(banks.length);
      mat.dispose();
    }
  });
  it('prepares hidden shapes without adding them to the walk, then shows crowns before they enter the picture', () => {
    const g = game(),
      rig = new CameraRig(),
      tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex),
      scene = new Scenery(new Land(island), paint, true, true);
    const state = JSON.stringify(g.s);
    const camera = { x: 116, z: 41, y: 1.1, yaw: 21, pitch: 38.5, width: 17 };
    rig.pose(camera);
    scene.update(g, rig);
    const visible = scene.visible;
    const lights = scene.lights.length;
    const before = new Set(scene.root.children);
    for (let f = 0; f < 50; f++) scene.warm();
    const hidden = scene.root.children.filter((o) => !before.has(o));
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every((o) => o instanceof T.InstancedMesh && o.count === 0 && !o.visible)).toBe(true);
    expect(scene.visible).toBe(visible);
    expect(scene.lights).toHaveLength(lights);
    let last = new Set<string>(),
      appeared = 0;
    const view = new T.Matrix4(),
      m = new T.Matrix4(),
      volume = new T.Box3();
    for (let frame = 0; frame <= 200; frame++) {
      rig.pose({
        ...camera,
        x: camera.x + Math.min(12, frame * 0.155),
        z: camera.z + Math.sin(frame / 35) * 3,
        yaw: camera.yaw + Math.max(0, frame - 80) * 3,
        pitch: 38.5 + Math.cos(frame / 24) * 14,
        width: 17 + Math.sin(frame / 23) * 6,
      });
      if (frame > 0 && !scene.update(g, rig)) continue;
      view.multiplyMatrices(rig.camera.projectionMatrix, rig.camera.matrixWorldInverse);
      const current = new Set<string>();
      for (const mesh of scene.root.children) {
        if (
          !(mesh instanceof T.InstancedMesh) ||
          !mesh.visible ||
          !/^(dark_oak|pine|birch|oak|bush|fern)-/.test(mesh.name)
        )
          continue;
        for (let n = 0; n < mesh.count; n++) {
          mesh.getMatrixAt(n, m);
          const key = mesh.name + '/' + m.elements[12] + '/' + m.elements[14];
          current.add(key);
          if (frame === 0 || last.has(key)) continue;
          appeared++;
          volume.copy(mesh.geometry.boundingBox!).applyMatrix4(m.premultiply(view));
          const { min, max } = volume;
          if (min.x < 1 && max.x > -1 && min.y < 1 && max.y > -1)
            throw Error('Late tree ' + key + ' at frame ' + frame);
        }
      }
      last = current;
      scene.warm();
    }
    expect(appeared).toBeGreaterThan(40);
    expect(JSON.stringify(g.s)).toBe(state);
    scene.dispose();
    paint.dispose();
    tex.dispose();
  }, 20000);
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
  }, 30000);
  it('updates the hall passage and mine lanterns from the same save, even while standing still', () => {
    const g = game(),
      rig = new CameraRig(),
      texture = new T.Texture();
    const paint = new ScenicPaint(texture, texture, texture),
      scene = new Scenery(new Land(island), paint, false);
    const active = (id: string) =>
      scene.root.children.find(
        (o) => o instanceof T.InstancedMesh && o.count && o.name.startsWith(id + '-'),
      ) as T.InstancedMesh;
    const at = (x: number, z: number) => {
      g.s.x = x;
      g.s.y = z;
      rig.look.set(x, 0, z);
      rig.width = 8;
      scene.update(g, rig);
    };
    // A sixth shard alone still leaves the two doors shut. Both open when she
    // uses the socket stone, and stay open if she wins the seventh shard.
    g.s.shards = 3;
    at(133, 99.5);
    const first = active('hall_gate');
    g.s.shards = 6;
    scene.update(g, rig);
    const closed = active('hall_gate');
    expect(closed).not.toBe(first);
    const blocked = (mesh: T.InstancedMesh, x: number) => {
      const matrix = new T.Matrix4();
      mesh.getMatrixAt(0, matrix);
      const ray = new T.Raycaster(new T.Vector3(x, matrix.elements[13]! + 1.1, 98.2), new T.Vector3(0, 0, -1), 0, 2.2);
      return ray.intersectObject(mesh, false).length > 0;
    };
    for (const x of [132.5, 133.5]) expect(blocked(closed, x)).toBe(true);
    g.s.flags.hall_open = 1;
    expect(scene.update(g, rig)).toBe(true);
    const open = active('hall_gate');
    for (const x of [132.5, 133.5]) expect(blocked(open, x)).toBe(false);
    g.s.shards = 7;
    scene.update(g, rig);
    expect(active('hall_gate')).toBe(open);
    at(135, 11.25);
    const dark = active('mine_mouth'),
      lights = scene.lights.length;
    g.s.flags.site_mine_torches = 1;
    expect(scene.update(g, rig)).toBe(true);
    expect(active('mine_mouth')).not.toBe(dark);
    expect(scene.lights.length).toBe(lights + 2);
    scene.dispose();
    paint.dispose();
    texture.dispose();
  });
  it.each(['oak', 'rock', 'apple_tree', 'orange_tree', 'banana_tree'])(
    'matches %s harvesting, rest and regrowth with the same map object',
    (type) => {
      const g = game();
      const i = island.objects.findIndex((o) => o.type === type);
      const at = island.objects[i]!;
      const def = content.objects[type]!;
      const x = at.x + (def.w ?? 1) / 2;
      const z = at.y + (def.h ?? 1) / 2;
      g.s.x = x;
      g.s.y = z + 1;
      const rig = new CameraRig();
      rig.look.set(x, 0, z);
      rig.width = 8;
      const tex = new T.Texture();
      const paint = new ScenicPaint(tex, tex, tex);
      const view = new Scenery(new Land(island), paint, false);
      const matrix = new T.Matrix4();
      const modelAt = (id: string, bare = false) => {
        for (const mesh of view.root.children) {
          if (
            !(mesh instanceof T.InstancedMesh) ||
            !mesh.name.startsWith(id + '-') ||
            mesh.name.endsWith('-picked') !== bare
          )
            continue;
          for (let n = 0; n < mesh.count; n++) {
            mesh.getMatrixAt(n, matrix);
            if (matrix.elements[12] === x && matrix.elements[14] === z) return mesh;
          }
        }
      };
      view.update(g, rig);
      const whole = modelAt(type)!;
      const fullMatrix = matrix.clone();
      const samePlant = () => {
        expect(modelAt(type)).toBe(whole);
        for (let i = 0; i < 16; i++) expect(matrix.elements[i]).toBeCloseTo(fullMatrix.elements[i]!, 5);
      };
      expect(whole).toBeDefined();
      const hit = (reduced = false) => {
        g.ev.length = 0;
        gather(g, at, i, def);
        const snapshot = JSON.stringify(g.s);
        for (const e of g.ev) view.impacts.hit(g, e, reduced);
        rebuildArea(g, 'island');
        view.update(g, rig);
        view.impacts.update(0.17, reduced);
        expect(JSON.stringify(g.s)).toBe(snapshot);
      };
      for (let n = 1; n < def.node!.hits; n++) {
        hit();
        view.impacts.update(0.5, false);
        samePlant();
        expect(view.impacts.root.children.length).toBe(1);
      }
      hit();
      expect(modelAt(type)).toBeUndefined();
      if (type === 'oak') {
        expect(modelAt('tree_stump')).toBeDefined();
        const log = view.root.getObjectByName('Falling tree')!;
        const scale = new T.Vector3().setFromMatrixScale(fullMatrix);
        expect(log.scale.clone().normalize().distanceTo(scale.normalize())).toBeLessThan(1e-6);
        expect(new T.Vector3(0, 1, 0).applyQuaternion(log.quaternion).z).toBeLessThan(0);
      } else if (type === 'rock') {
        expect(view.root.getObjectByName('Fractured stone')).toBeDefined();
      } else {
        expect(modelAt('tree_stump')).toBeUndefined();
        expect(modelAt(type, true)!.geometry.index!.count).toBeLessThan(whole.geometry.index!.count);
      }
      for (let n = 0; n < 94; n++) view.impacts.update(1 / 30, false);
      expect(view.impacts.root.children.length).toBe(1);
      expect((view.impacts.root.children[0] as T.InstancedMesh).count).toBe(0);
      delete g.s.nodes[at.id];
      rebuildArea(g, 'island');
      view.update(g, rig);
      samePlant();
      expect(modelAt(type, true)).toBeUndefined();
      for (let n = 0; n < def.node!.hits; n++) hit(true);
      expect(view.impacts.root.children.length).toBe(1);
      expect((view.impacts.root.children[0] as T.InstancedMesh).count).toBe(0);
      view.dispose();
      paint.dispose();
      tex.dispose();
    },
  );
  it('collects seven shards and clears each bloom without altering the story', () => {
    const g = game(),
      camera = new CameraRig(),
      shine = new Starlight();
    for (let i = 1; i <= 7; i++) {
      g.ev.length = 0;
      applyFx(g, { shard: i });
      const before = JSON.stringify(g.s);
      for (const ev of g.ev) shine.event(ev, g.s.shards);
      shine.tick(0.5, false);
      shine.pose(camera.camera, 3, 0.2, 4, 1.6);
      const star = shine.root.getObjectByName('Wishing star')!;
      expect(star.parent?.visible).toBe(true);
      expect(star.parent?.children.find((o) => o instanceof T.InstancedMesh)?.count).toBe(i);
      expect(shine.warmth).toBeGreaterThan(0);
      expect(shine.focus).toBeGreaterThan(0);
      shine.tick(1.5, false);
      expect(shine.root.visible).toBe(false);
      shine.event({ t: 'fx', id: 'light', x: 3, y: 4 }, i);
      shine.tick(0.5, i % 2 === 0);
      shine.pose(camera.camera, 3, 0.2, 4, 1.6);
      expect(star.parent?.visible).toBe(false);
      expect(shine.root.getObjectByName('Circle of light')?.visible).toBe(i % 2 !== 0);
      expect(shine.focus === 0).toBe(i % 2 === 0);
      shine.tick(1.6, false);
      expect(shine.warmth + shine.focus).toEqual(0);
      expect(JSON.stringify(g.s)).toBe(before);
    }
    shine.dispose();
  });
  it('keeps decking dry and fades the footprints after crossing snow, sand and mud', () => {
    expect(['p', 'g', 'f', 'b', 'k', 's', 'a', 'm'].map((c) => footing(c, true))).toEqual([
      'snow',
      'snow',
      'wood',
      'wood',
      'stone',
      'sand',
      'sand',
      'mud',
    ]);
    expect(footing('p', false)).toBe('sand');
    expect(stepSound('p', 'sand')).toBe('step_gravel');
    expect(stepSound('d', 'grass')).toBe('step_leaf');
    expect(stepSound('d', 'snow')).toBe('step_snow');
    expect(stepSound('b', 'wood')).toBe('step_wood');
    expect(stepSound('f', 'wood', true)).toBe('step_carpet');
    const prints = new Tracks();
    prints.walk(0, 0, 0, 0);
    prints.walk(0.12, 1, 0, 0);
    prints.walk(0.24, 2, 0, 0);
    prints.walk(0.42, 4, 0, 0, 1, false);
    prints.walk(0.61, 6, 0, 0);
    expect(prints.root.count).toBe(2);
    prints.walk(6, 6, 0, 0, 1, false);
    expect(prints.root.count).toBe(0);
    prints.dispose();
  });
  it('opens only the chosen chest and anchors workshop sparks to the station, including rotated objects', () => {
    const g = game();
    const land = new Land(island),
      tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex);
    const boxes = new Chests(paint);
    const chest = island.objects.find((o) => o.type === 'chest' && !o.if)!;
    const shine = { t: 'fx', id: 'sparkle', x: chest.x + 0.5, y: chest.y + 0.5 } as const;
    boxes.event(g, land, shine, false);
    expect(boxes.root.visible).toBe(false);
    g.s.taken[chest.id] = 1;
    const reward = boxes.event(g, land, shine, false);
    expect(reward).toMatchObject({ id: 'treasure', x: shine.x, y: shine.y });
    boxes.update(0.33, false);
    expect(boxes.root.getObjectByName('Hinged lid')!.rotation.x).toBeLessThan(-1.5);
    boxes.update(1.2, false);
    expect(boxes.root.visible).toBe(false);
    g.s.placed.push(
      { area: 'island', x: 80, y: 59, item: 'chest', k: 610, rot: 3 },
      { area: 'island', x: 80, y: 60, item: 'furnace', k: 611, rot: 1 },
    );
    boxes.event(g, land, { t: 'open', ui: 'chest', arg: '610' }, false);
    boxes.update(0, false);
    expect(boxes.placed).toBe(610);
    expect(boxes.root.rotation.y).toBeCloseTo(-Math.PI * 1.5);
    expect(boxes.root.getObjectByName('Hinged lid')!.rotation.x).toBeLessThan(-1.5);
    boxes.update(0.46, false);
    expect(boxes.placed).toBeUndefined();
    g.s.x = 80.5;
    g.s.y = 60.5;
    expect(boxes.event(g, land, { t: 'sfx', id: 'smelt' }, false)).toMatchObject({
      id: 'forge',
      x: 80.5 - 0.568,
      y: 60.5,
    });
    const bench = island.objects.find((o) => o.type === 'workbench' && !o.if)!;
    g.s.x = bench.x + 1;
    g.s.y = bench.y + 1.5;
    expect(boxes.event(g, land, { t: 'sfx', id: 'craft' }, false)).toMatchObject({
      id: 'bench',
      x: g.s.x,
      y: g.s.y - 1,
    });
    expect(boxes.event(g, land, { t: 'sfx', id: 'smelt' }, false)).toBeUndefined();
    boxes.event(g, land, shine, true);
    expect(boxes.root.visible).toBe(false);
    boxes.dispose();
    paint.dispose();
    tex.dispose();
  });
  it('keeps garden wildlife away from catches, indoor scenes and the story random stream', () => {
    const g = game(),
      rig = new CameraRig(),
      rings = new Rings();
    const paint = new ScenicPaint(new T.Texture(), new T.Texture(), new T.Texture());
    const life = new Wildlife(new Land(island), paint);
    const fish = life.root.getObjectByName('Jumping trout')!;
    g.s.x = 74.5;
    g.s.y = 78.75;
    g.s.time = 268;
    const clean = JSON.stringify(g.s);
    life.update(g, rig, rings, 0.1, 0, 0, false);
    expect(life.root.getObjectByName('Butterfly')!.visible).toBe(true);
    expect(life.root.getObjectByName('Robin')!.visible).toBe(true);
    expect(JSON.stringify(g.s)).toBe(clean);
    g.s.x = 79.67;
    g.s.y = 46.5;
    life.update(g, rig, rings, 5.941, 0, 0, false);
    expect(fish.visible).toBe(true);
    g.rt.mode = 'fishing';
    life.update(g, rig, rings, 0.1, 0, 0, false);
    expect(fish.visible).toBe(false);
    g.rt.mode = 'play';
    life.update(g, rig, rings, 0.1, 0, 0, true);
    expect(life.root.visible).toBe(false);
    life.update(g, rig, rings, 0.1, 0.7, 0.8, false);
    expect(life.root.children.filter((n) => n.visible && n.name === 'Robin')).toHaveLength(0);
    g.s.area = 'cottage';
    life.update(g, rig, rings, 0.1, 0, 0, false);
    expect(life.root.visible).toBe(false);
    life.dispose();
    paint.dispose();
    rings.dispose();
  });
  it('puts a rendered deck and the walking surface on every mapped crossing', () => {
    const g = game();
    const land = new Land(island);
    const mat = new T.MeshStandardMaterial();
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const bridges = new Bridges(land, paint, false);
    for (const b of land.bridges) {
      const x = b.x + b.w / 2,
        z = b.y + b.h / 2;
      expect(land.ground(x, z)).toBeLessThan(WATER);
      expect(land.height(x, z)).toBeGreaterThan(WATER);
      if (b.flag) g.s.flags[b.flag] = 1;
      bridges.update(g, 1, true, x, z);
      // On either bank, an existing enemy cutaway keeps priority.
      const slots = [new T.Vector4(6, 7, 8, 1), new T.Vector4(), new T.Vector4()];
      for (const side of [-1, 1]) {
        const n = bridges.reveal(x + side * b.w, z + side * b.h, new T.Matrix4(), slots, 1);
        expect(n).toBeGreaterThan(1);
        expect(n).toBeLessThanOrEqual(3);
        expect(slots[0]!.x).toBe(6);
        expect(slots[1]!.x).toBe(x);
        expect(slots[1]!.z - 0.42).toBeCloseTo(z);
        expect(slots[1]!.w).toBeGreaterThan(1);
      }
      expect(bridges.reveal(-40, -40, new T.Matrix4(), slots, 1)).toBe(1);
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
  it('keeps the whole row of hall lamps shining on the masonry without a moving light', () => {
    const mat = new T.MeshStandardMaterial();
    const hall = new Underground(new Land(content.areas.hall!), mat);
    const lamps = hall.lights.filter((p) => p.y === 1.53);
    expect(lamps.length).toBe(6);
    for (const p of lamps) {
      const lit = hall.root.children.some((m) => {
        if (!(m instanceof T.Mesh)) return false;
        const glow = m.geometry.getAttribute('glow');
        if (!glow) return false;
        const xyz = m.geometry.getAttribute('position');
        for (let i = 0; i < glow.count; i++) {
          if (Math.abs(xyz.getX(i) - p.x) < 0.5 && xyz.getZ(i) < 1.2 && glow.getX(i) > 0.1) return true;
        }
        return false;
      });
      expect(lit).toBe(true);
    }
    hall.dispose();
    mat.dispose();
  });
  it('keeps a completed dig marked without re-enabling its treasure or giving away the next one', () => {
    const g = game();
    const land = new Land(island);
    const rig = new CameraRig();
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const scene = new Scenery(land, paint, true);
    const i = island.objects.findIndex((o) => o.id === 'trail_dig5');
    const spot = island.objects[i]!;
    const x = spot.x + 0.5,
      z = spot.y + 0.5;
    Object.assign(g.s, { x, y: z });
    rig.update(g, land, { x, z }, 0.25, false);
    const marked = () =>
      scene.root.children.some((m) => m.name.startsWith('dug_spot-') && (m as T.InstancedMesh).count);
    scene.update(g, rig);
    expect(marked()).toBe(false);
    g.s.taken[spot.id] = 1;
    rebuildArea(g, 'island');
    scene.update(g, rig);
    expect(marked()).toBe(true);
    expect(g.rt.objAt.island![spot.y * island.w + spot.x]).not.toBe(i);
    scene.dispose();
    paint.dispose();
    tex.dispose();
  });
  it('maps riverbeds, ash, scorch marks and woodland to the island tiles', () => {
    const land = new Land(island);
    const mask = habitats(land);
    expect([mask.image.width, mask.image.height]).toEqual([island.w, island.h]);
    const data = mask.image.data!;
    const value = (x: number, z: number, k: number) => data[4 * (z * island.w + x) + k]!;
    const tree = island.objects.find((o) => o.type === 'gum_tree')!;
    const burnt = island.objects.find((o) => o.type === 'burnt_tree')!;
    expect(value(tree.x, tree.y, 1)).toBe(245);
    expect(value(burnt.x, burnt.y, 3)).toBe(255);
    let ash = 0,
      water = 0;
    for (let j = 0; j < island.h; j++)
      for (let i = 0; i < island.w; i++) {
        const t = land.tile(i, j);
        if ((value(i, j, 0) === 255) !== (t === 'a')) throw new Error('wrong cinder tile');
        if (t === 'a') ash++;
        if (t === 'w' || t === 'W' || t === 'q') {
          if (value(i, j, 2) !== 255) throw new Error('missed the riverbed');
          water++;
        }
      }
    expect(ash).toBeGreaterThan(0);
    expect(water).toBeGreaterThan(0);
    mask.dispose();
  });
  it('plants flexible marram above the tideline with matching colour and wind attributes', () => {
    const land = new Land(island, island.w, content.railway);
    for (const cold of [true, false]) {
      const part = new Part();
      for (let j = 0; j < island.h && part.verts < 2500; j++)
        for (let i = 0; i < island.w; i++) {
          if (land.tile(i, j) === 's') dune(part, land, i, j, cold);
        }
      expect(part.verts).toBeGreaterThan(0);
      expect(part.idx.every((k) => k >= 0 && k < part.verts)).toBe(true);
      expect(part.uv.length).toBe(2 * part.verts);
      for (const a of [part.nor, part.pos, part.col]) {
        expect(a.length).toBe(3 * part.verts);
        expect(a.every(Number.isFinite)).toBe(true);
      }
      expect(part.pos.every((p, k) => k % 3 !== 1 || p > WATER)).toBe(true);
    }
  });
  it('releases unseen rock columns on long journeys and retains them on a short walk', () => {
    const g = game(),
      rig = new CameraRig(),
      land = new Land(island);
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const scene = new Scenery(land, paint, false);
    const move = (x: number, z: number) => {
      Object.assign(g.s, { x, y: z });
      rig.update(g, land, { x, z }, 0.25, false);
      scene.update(g, rig);
    };
    move(151.5, 97.5);
    const rock = scene.root.children.find((m) => m.name.startsWith('rim_rock-')) as T.InstancedMesh;
    expect(rock).toBeDefined();
    let dropped = false;
    rock.geometry.addEventListener('dispose', () => {
      dropped = true;
    });
    move(151.5, 98.5);
    expect(rig.jumped).toBe(false);
    expect(dropped).toBe(false);
    move(24.5, 4.5);
    expect(rig.jumped).toBe(true);
    expect(dropped).toBe(true);
    expect(scene.root.children.includes(rock)).toBe(false);
    expect(rig.inView(24.5, 4.5, 0.95, 0)).toBe(true);
    scene.dispose();
    paint.dispose();
    tex.dispose();
  });
  it('shows the float and the rod on four sides without zooming on reduced motion', () => {
    const g = game(),
      land = new Land(island),
      rig = new CameraRig();
    const hero = { x: 79.67, z: 46.5 };
    Object.assign(g.s, { x: hero.x, y: hero.z });
    rig.update(g, land, hero, 0, true);
    const initial = rig.framing;
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const fx = hero.x + dx * 1.45,
        fy = hero.z + dz * 1.45;
      g.rt.mode = 'fishing';
      g.rt.fish = { st: 2, t: 1, fx, fy, fish: 'minnow' };
      rig.reset();
      rig.update(g, land, hero, 0, true);
      expect(rig.framing).toEqual(initial);
      rig.reset();
      rig.update(g, land, hero, 0, false);
      expect(rig.width).toBeLessThan(initial.width);
      expect(rig.project(fx, fy, -0.22).y).toBeLessThan(912);
      expect(rig.project(hero.x, hero.z, 2.49).y).toBeGreaterThan(75);
      expect(Math.abs(rig.project(hero.x, hero.z, 0).x - rig.project(fx, fy, 0).x)).toBeGreaterThan(112);
    }
  });
  it('keeps the web trail open, with saplings at its sides and two different gates across it', () => {
    const land = new Land(island);
    for (const y of [28, 31, 34, 37]) {
      expect(land.webLane(11, y)).toBe(true);
      expect(land.webLane(9, y)).toBe(false);
    }
    expect(land.webLane(11, 42)).toBe(false);
    for (const winter of [false, true])
      for (let v = 0; v < 4; v++) {
        const small = bake(modelFor('mallee', 1, 1, v, winter)!);
        valid(small, 'sapling');
        expect(small.boundingBox!.max.y).toBeLessThan(2.1);
        small.dispose();
      }
    const { x, y } = island.objects.find((o) => o.type === 'web_wall')!;
    const g = game(),
      rig = new CameraRig();
    Object.assign(g.s, { x: x - 0.5, y: y + 0.5, dir: 'right' });
    rig.update(g, land, { x: g.s.x, z: g.s.y }, 0, false);
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const scene = new Scenery(land, paint, false);
    scene.update(g, rig);
    const mesh = (id: string) => scene.root.children.find((o) => o.name.startsWith(id + '-')) as T.InstancedMesh;
    const web = mesh('web_wall');
    expect(web.geometry.boundingBox!.max.y).toBeLessThan(WEB_KNOT);
    expect(mesh('web_high').geometry.boundingBox!.max.y).toBeGreaterThan(WEB_KNOT);
    const matrix = new T.Matrix4();
    web.getMatrixAt(0, matrix);
    const orientation = matrix.clone();
    expect(Math.abs(matrix.elements[2]!)).toBeGreaterThan(0.8);
    const i = island.objects.findIndex((o) => o.type === 'web_wall');
    gather(g, island.objects[i]!, i, content.objects.web_wall!);
    for (const e of g.ev) scene.impacts.hit(g, e, false);
    // One sword stroke takes down a web. The scraps must leave the
    // stakes at the angle of the gate and disappear after the hit.
    const bits = scene.impacts.root.getObjectByName('Broken strands')!;
    expect(Math.sin(bits.rotation.y)).toBeCloseTo(Math.abs(orientation.elements[2]!), 5);
    scene.impacts.update(0.047, false);
    expect(bits.scale.x).toBeLessThan(1);
    expect(g.s.taken[island.objects[i]!.id]).toBeTruthy();
    scene.impacts.update(0.61, false);
    expect(scene.impacts.root.children.includes(bits)).toBe(false);
    const gums = mesh('mallee');
    gums.getMatrixAt(0, matrix);
    const j = island.objects.findIndex(
      (o) => o.type === 'gum_tree' && o.x + 0.5 === matrix.elements[12] && o.y + 0.5 === matrix.elements[14],
    );
    expect(j).toBeGreaterThanOrEqual(0);
    const start = matrix.clone();
    g.ev.length = 0;
    gather(g, island.objects[j]!, j, content.objects.gum_tree!);
    for (const e of g.ev) scene.impacts.hit(g, e, false);
    scene.impacts.update(0.071, false);
    gums.getMatrixAt(0, matrix);
    expect(matrix.equals(start)).toBe(false);
    scene.impacts.update(1, false);
    gums.getMatrixAt(0, matrix);
    for (let k = 0; k < 16; k++) expect(matrix.elements[k]).toBeCloseTo(start.elements[k]!, 6);
    scene.dispose();
    paint.dispose();
    tex.dispose();
  });
  it('raises the arrow and its trail to the web knot without steering the simulation', () => {
    const arrow = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial());
    const flight = new Flights();
    const shot: Game['rt']['shots'][number] = {
      kind: 'arrow',
      k: 4,
      x: 19.5,
      y: 33.9,
      area: 'island',
      vx: 12,
      vy: 0,
      hostile: false,
      r: 0.3,
      web: 1,
      life: 1,
    };
    flight.arrow(shot, arrow, 0, false, 3, WEB_KNOT - 0.89);
    const y = arrow.position.y;
    arrow.position.set(0, 0, 0);
    shot.life -= 0.19;
    const before = { ...shot };
    flight.arrow(shot, arrow, 0, false, 0.72, WEB_KNOT - 0.89);
    expect(arrow.position.y).toBeGreaterThan(y);
    expect(arrow.rotation.x).toBeLessThan(0);
    expect(shot).toEqual(before);
    flight.dispose();
    arrow.geometry.dispose();
    arrow.material.dispose();
  });
  it('keeps the keeper’s lamp and a visitor on screen at Sandy Bay', () => {
    const g = game();
    const rig = new CameraRig();
    const land = new Land(island, island.w, content.railway);
    const lamp = new Beacon(land);
    const x = 96.5,
      z = 105.5;
    Object.assign(g.s, { x, y: z });
    rig.update(g, land, { x, z }, 0, false);
    const p = lamp.root.position;
    expect(rig.inView(p.x, p.z, p.y + 1.15, 0)).toBe(true);
    expect(rig.project(p.x, p.z, p.y + 1.15).y).toBeGreaterThan(76);
    expect(rig.project(x, z, land.height(x, z)).y).toBeLessThan(948);
    g.s.time = 631;
    lamp.update(g, rig, 0.3, 1, 0, false);
    expect(lamp.root.visible).toBe(false);
    g.s.counts.lamp = g.s.day;
    lamp.update(g, rig, 0.3, 1, 0, false);
    expect(lamp.root.visible).toBe(true);
    const beam = lamp.root.children[0]!;
    const atStart = beam.rotation.y;
    lamp.update(g, rig, 0.8, 1, 0, false);
    expect(beam.rotation.y).not.toEqual(atStart);
    lamp.update(g, rig, 0.8, 1, 0, true);
    const fixed = beam.rotation.y;
    lamp.update(g, rig, 9.6, 1, 0, true);
    expect(beam.rotation.y).toEqual(fixed);
    g.s.time = 805;
    lamp.update(g, rig, 10, 0, 0, false);
    expect(lamp.root.visible).toBe(false);
    g.s.day++;
    g.s.time = 670;
    lamp.update(g, rig, 10, 1, 0, false);
    expect(lamp.root.visible).toBe(false);
    lamp.dispose();
  });
  it('shows the beam and local light when the lamp is actually switched on', () => {
    const g = game(),
      rig = new CameraRig();
    const area = content.areas.lamp_in!;
    Object.assign(g.s, { area: area.id, x: 3.5, y: 4.5, time: 211 });
    const land = new Land(area, area.w);
    const mat = new T.MeshStandardMaterial();
    const room = new Room(land, mat),
      lens = new Beacon(land);
    const light = room.lights.find((l) => l.x === 5 && l.z === 4)!;
    rig.update(g, land, { x: 3.5, z: 4.5 }, 0, false);
    const sample = () => {
      room.update(g, 1.7, false);
      lens.update(g, rig, 1.7, 0, 0, false);
      return [lens.root.visible, light.power] as const;
    };
    expect(sample()).toEqual([false, 0]);
    lightLamp(g, area.objects.find((o) => o.type === 'big_lamp')!);
    const [lit, dim] = sample();
    expect(lit).toBe(true);
    expect(dim).toBeGreaterThan(0);
    g.s.time = 644;
    expect(sample()[1]).toBeGreaterThan(dim);
    g.s.day++;
    expect(sample()).toEqual([false, 0]);
    room.dispose();
    lens.dispose();
    mat.dispose();
  });
  it('spins only the windmill sails around the axle', () => {
    const mill = bake(modelFor('windmill', 3, 2, 0, false)!);
    const uv = mill.getAttribute('uv'),
      p = mill.getAttribute('position');
    let blades = 0,
      reach = 0,
      error = 0;
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) !== -4) continue;
      blades++;
      error = Math.max(error, Math.abs(uv.getY(i) - 2.95));
      reach = Math.max(reach, Math.hypot(p.getX(i), p.getY(i) - uv.getY(i)));
    }
    expect(blades).toBeGreaterThan(100);
    expect(blades).toBeLessThan(uv.count);
    expect(error).toBeLessThan(1e-5);
    expect(reach).toBeGreaterThan(1.42);
    expect(reach).toBeLessThan(1.5);
    mill.dispose();
  });
  it('drives the cottage clock from the save and steadies the fire in reduced motion', () => {
    const g = game();
    const mat = new T.MeshStandardMaterial();
    const room = new Room(new Land(content.areas.cottage!, 10), mat);
    const find = (name: string) => room.root.getObjectByName(name)!;
    const fire = find('Firelight') as T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>;
    expect(fire.count).toBeGreaterThan(10);
    expect(fire.instanceMatrix.array.every(Number.isFinite)).toBe(true);
    g.s.time = 0;
    room.update(g, 0.5, false);
    expect(find('Hour hand').rotation.z).toBeCloseTo(-Math.PI);
    expect(fire.material.uniforms.t!.value).toEqual(0.5);
    expect(find('Pendulum').rotation.z).toBeGreaterThan(0.15);
    g.s.time = 210;
    room.update(g, 2.6, true);
    const still = room.lights.map((o) => o.power);
    expect(find('Hour hand').rotation.z).toBeCloseTo(-2 * Math.PI);
    expect(find('Pendulum').rotation.z).toEqual(0);
    room.update(g, 3.45, true);
    expect(fire.material.uniforms.t!.value).toEqual(0);
    expect(room.lights.map((o) => o.power)).toEqual(still);
    room.dispose();
    mat.dispose();
  });
  it('keeps the mill gears in step and freezes classroom and greenhouse motion on request', () => {
    const g = game(),
      mat = new T.MeshStandardMaterial();
    for (const [id, tag] of [
      ['mill_in', 'Cog 18'],
      ['workshop_in', 'Cog 18'],
      ['green_in', 'Hanging basket'],
      ['school_in', 'Classroom planets'],
    ]) {
      const area = content.areas[id]!;
      const room = new Room(new Land(area, area.w), mat);
      const moving = room.root.getObjectByName(tag)!;
      const pose = (t: number, reduced: boolean) => {
        room.update(g, t, reduced);
        return moving.quaternion.clone();
      };
      expect(pose(2, false).equals(pose(3.58, false)), id).toBe(false);
      if (tag === 'Cog 18') {
        for (const teeth of [10, 12]) {
          const gear = room.root.getObjectByName('Cog ' + teeth)!;
          expect(moving.rotation.z * 18 + gear.rotation.z * teeth).toBeCloseTo(Math.PI);
        }
      }
      if (id === 'school_in') {
        g.s.time = 210;
        room.update(g, 4, true);
        expect(room.root.getObjectByName('Hour hand')!.rotation.z).toBeCloseTo(-Math.PI * 2);
      }
      expect(pose(0.5, true).equals(pose(16, true)), id).toBe(true);
      let glassDisposed = false;
      const glass = room.root.getObjectByName('Glazed roof and bays') as T.Mesh | undefined;
      glass?.geometry.addEventListener('dispose', () => {
        glassDisposed = true;
      });
      room.dispose();
      expect(glassDisposed, id).toBe(id === 'green_in');
      expect(room.root.children).toHaveLength(0);
    }
    mat.dispose();
  });
  it('frames each roof, the entrance and the player together on the normal approach', () => {
    const g = game(),
      land = new Land(island),
      rig = new CameraRig();
    Object.assign(g.s.flags, { site_treehouse: 1, site_mill: 1, site_beacon: 1 });
    for (const o of island.objects) {
      const { w = 1, h = 1 } = content.objects[o.type]!;
      const door = island.doors.find((d) => d.y === o.y + h && d.x >= o.x && d.x < o.x + w);
      if (!door) continue;
      const x = o.x + w * 0.5,
        z = o.y + h * 0.5,
        y = land.height(x, z);
      const footX = door.x + 0.5;
      for (const winter of [false, true]) {
        const model = makeHouse(o.type, w, h, 0, winter);
        if (!model) continue;
        const geo = bake(model),
          points = geo.getAttribute('position');
        for (const distance of [0.5, 2, 3.5]) {
          const footZ = door.y + distance;
          Object.assign(g.s, { x: footX, y: footZ, xmas: winter });
          rig.reset();
          rig.update(g, land, { x: footX, z: footZ }, 0, false);
          const tag = o.id + ' at ' + distance;
          expect(rig.project(footX, footZ, land.height(footX, footZ)).y, tag).toBeLessThan(905);
          let top = Infinity;
          for (let i = 0; i < points.count; i++) {
            top = Math.min(top, rig.project(x + points.getX(i), z + points.getZ(i), y + points.getY(i)).y);
          }
          expect(top, tag).toBeGreaterThan(24);
        }
        geo.dispose();
      }
    }
  });
  it('cuts away both sides of the cottage door on entry and restores them on the way out', () => {
    const g = game();
    const a = content.areas.cottage!;
    const exit = a.doors.find((d) => d.to === 'island')!;
    const mat = new T.MeshStandardMaterial();
    const room = new Room(new Land(a, accessibleWidth(g, a)), mat);
    const jambs = (eyeZ: number) => {
      room.interior.view(new T.Vector3(exit.x + 0.5, 2, eyeZ));
      room.root.updateMatrixWorld();
      const sides = new Set<number>();
      const centre = new T.Vector3(exit.x + 0.5, 1.4, exit.y + 0.5);
      for (const x of [-1, 1]) {
        const ray = new T.Raycaster(centre, new T.Vector3(x, 0, 0), 0, 0.8);
        room.root.traverseVisible((part) => {
          if (part instanceof T.Mesh && ray.intersectObject(part, false).length > 0) sides.add(x);
        });
      }
      return sides;
    };
    expect(jambs(exit.y + 2).size).toBe(0);
    expect(jambs(exit.y - 2)).toEqual(new Set([-1, 1]));
    room.dispose();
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
      let carved = 0;
      room.root.traverse((part) => {
        if (part instanceof T.Mesh && part.material === mat) {
          valid(part.geometry, b.id);
          carved++;
        } else if (part instanceof T.Mesh || part instanceof T.Points) {
          const geo = part.geometry as T.BufferGeometry;
          expect(geo.getAttribute('position').count, b.id).toBeGreaterThan(0);
          for (const attr of Object.values(geo.attributes)) expect(attr.array.every(Number.isFinite), b.id).toBe(true);
          if (part instanceof T.Mesh) expect(geo.index!.count % 3).toBe(0);
        }
      });
      expect(carved, b.id).toBeGreaterThanOrEqual(2);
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
  it('finds torches in the bag and keeps the cage hanging from every walking hero', () => {
    const g = game();
    const coast = new Land(island, island.w);
    const mine = new Land(content.areas.mine1!, content.areas.mine1!.w);
    expect(carryingLight(g, mine)).toBe(false);
    give(g, 'torch', 1, true);
    expect(g.s.pouch.torch ?? 0).toBe(0);
    expect(carryingLight(g, mine)).toBe(true);
    g.s.time = 100;
    expect(carryingLight(g, coast)).toBe(false);
    g.s.time = 650;
    expect(carryingLight(g, coast)).toBe(true);
    const lamp = new HandLamp();
    const hook = new T.Vector3();
    for (const id of Object.keys(content.heroes)) {
      const actor = createActor(id, 'biped', true);
      const hand = actor.root.getObjectByName('handL')!;
      for (let i = 0; i < 26; i++) {
        const t = 1 + i / 60,
          still = i >= 24;
        actor.root.position.set(i * 0.067, 0, 0);
        actor.pose('walk', t, 0.35, 'iron_sword', still);
        lamp.pose(actor.root, t, 1 / 60, still);
        expect(lamp.root.visible, id).toBe(true);
        hand.getWorldPosition(hook);
        expect(hook.distanceTo(lamp.root.position), id).toBeLessThan(0.001);
        expect(hook.distanceTo(lamp.centre), id).toBeCloseTo(0.287);
        expect(hook.y - lamp.centre.y, id).toBeGreaterThan(0.24);
        expect(lamp.centre.y, id).toBeGreaterThan(0.16);
        if (still) expect(lamp.centre.x, id).toEqual(hook.x);
      }
      actor.dispose();
    }
    trimCastCache();
    lamp.dispose();
  });
  it('puts the bowstring into the drawing hand and releases the shaft along the heading', () => {
    for (const id of ['ellie', 'skeleton', 'jockey_archer', 'koala', 'mum', 'dad']) {
      const actor = createActor(id, 'biped', !!content.heroes[id]);
      const node = (name: string) => actor.root.getObjectByName(name)!;
      const point = (name: string) => node(name).getWorldPosition(new T.Vector3());
      for (let i = 0; i < 24; i++) actor.pose('attack', 1 + i / 60, 0.48, 'bow', false);
      expect(point('upper string').distanceTo(point('handR')), id).toBeLessThan(0.027);
      expect(point('lower string').distanceTo(point('upper string')), id).toBeLessThan(0.001);
      expect(point('tool').distanceTo(point('handL')), id).toBeLessThan(0.027);
      expect(node('nocked arrow').visible, id).toBe(true);
      expect(node('nocked arrow').getWorldDirection(new T.Vector3()).z, id).toBeGreaterThan(0.99);
      const drawn = point('upper string').distanceTo(point('tool'));
      actor.pose('attack', 1.45, 0.62, 'bow', false);
      expect(node('nocked arrow').visible, id).toBe(false);
      expect(point('lower string').distanceTo(point('tool')), id).toBeLessThan(drawn * 0.7);
      actor.pose('idle', 1.6, 0, 'iron_sword', true);
      expect(node('upper string').parent!.visible, id).toBe(false);
      actor.dispose();
    }
    trimCastCache();
  });
  it('carries the hero through two live rail legs and returns control to the player', () => {
    const g = game(),
      home = content.railway!.stations.find((s) => s.id === 'home')!;
    g.s.flags.site_north_bridge = 1;
    g.s.x = home.px;
    g.s.y = home.py;
    rebuildArea(g, 'island');
    const tex = new T.Texture();
    const mat = new ScenicPaint(tex, tex, tex);
    const railway = new Railway(new Land(island), mat, true);
    const update = () => railway.update(g, g.s.x, g.s.y, 18, 0.6, 1 / 60, false);
    update();
    expect(railway.root.children.length).toBeGreaterThan(5);
    for (const obj of railway.root.children) if (obj.castShadow) expect(obj.customDepthMaterial).toBe(mat.depth);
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
    tex.dispose();
  });
});
