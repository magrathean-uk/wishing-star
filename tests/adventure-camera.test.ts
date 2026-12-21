import { Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { rebuildArea } from '../src/core/grid.ts';
import { makeMob } from '../src/core/mobs.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Dir } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { raceGuide } from '../src/game/meet/visit.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { heightFor } from '../src/game/three/cast/roster.ts';
import { Follow, armClearance, steerFromView } from '../src/game/three/follow.ts';
import { ActorFade, foregroundOpacity } from '../src/game/three/foreground.ts';
import { WalkingStick } from '../src/game/three/gesture.ts';
import { Land } from '../src/game/three/land.ts';
import { floorAt } from '../src/game/three/pointer.ts';

it('points along the meadow track relative to the camera and brings stray racers back on course', () => {
  expect(raceGuide(4, 21, 0)).toBe('Finish → 31');
  expect(raceGuide(28, 20.5, -Math.PI / 2)).toBe('Finish ↑ 7');
  expect(raceGuide(34.8, 22.5, Math.PI / 2)).toBe('Finish ↓ 1');
  expect(raceGuide(33, 21, Math.PI)).toBe('Finish ← 2');
  expect(raceGuide(36, 18.5, 0)).toBe('Finish ↓ 3');
  expect(raceGuide(35, 23.5, -Math.PI / 2)).toBe('Finish ← 2');
  expect(raceGuide(35, 23, 0)).toBe('Finish!');
});

function crossing(dir: Dir = 'up') {
  const g = newGame(content, { seed: 71, hero: 'ellie', xmas: false });
  Object.assign(g.s, { area: 'island', x: 78.9, y: 49.25, dir });
  Object.assign(g.rt, { mode: 'play', talk: null, cut: null, q: [], spawnT: 1e6, mobs: [], beasts: [], npcs: [] });
  g.s.flags.site_north_bridge = 1;
  for (const q of Object.values(g.s.quests)) q.done = true;
  rebuildArea(g, 'island');
  const a = content.areas.island!;
  const land = new Land(a, a.w, content.railway);
  const rig = new CameraRig();
  rig.adventure = true;
  const draw = (less = false, dt = 1 / 60) => rig.update(g, land, { x: g.s.x, z: g.s.y }, dt, less);
  draw();
  return { g, land, rig, draw };
}

describe('passing friends', () => {
  it('makes room for the player only between the lens and the hero, in every direction', () => {
    const view = new Follow();
    view.distance = 5;
    view.pivot.set(4, 1.4, 10);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const along = new Vector3(Math.sin(a), 0, Math.cos(a));
      view.lens.position.copy(view.pivot).addScaledVector(along, 5).setY(3);
      const feet = new Vector3(4, 0, 10);
      expect(foregroundOpacity(view, feet.clone().addScaledVector(along, 0.8), 1.86)).toBeLessThan(0.2);
      expect(foregroundOpacity(view, feet.clone().addScaledVector(along, -0.6), 1.86)).toBe(1);
      expect(foregroundOpacity(view, feet.clone().addScaledVector(along, 2), 0.6)).toBe(1);
      expect(foregroundOpacity(view, feet.clone().add(new Vector3(along.z, 0, -along.x)), 1.86)).toBe(1);
    }
  });
  it('keeps a shared costume opaque on the player and restores the passing friend', () => {
    const root = new Group();
    const shared = new MeshStandardMaterial();
    const person = new Mesh(undefined, shared);
    const second = new Mesh(undefined, shared);
    person.castShadow = true;
    root.add(person, second);
    const fade = new ActorFade();
    fade.set(root, 0.25);
    expect(person.material).toBe(second.material);
    expect(person.material.opacity).toBe(0.25);
    expect(shared.opacity).toBe(1);
    expect(shared.transparent).toBe(false);
    fade.set(root, 1);
    expect(person.material).toBe(shared);
    expect(person.castShadow).toBe(true);
    expect(second.castShadow).toBe(false);
    fade.dispose();
  });
});

describe('behind the hero', () => {
  it('frames the feet and head of every playable hero from twelve angles and three distances', () => {
    const { g, rig, land, draw } = crossing();
    expect(Object.keys(content.heroes).length).toBeGreaterThanOrEqual(14);
    for (const id of Object.keys(content.heroes)) {
      g.s.hero = id;
      const h = heightFor(id, g.c.chars[id]!.body);
      const saved = JSON.stringify(g.s);
      for (const zoom of [0, -2, 2]) {
        rig.zoomBy(zoom);
        for (let k = 0; k < 12; k++) {
          draw(true);
          expect(rig.camera).toBeInstanceOf(PerspectiveCamera);
          expect(rig.follow.distance).toBeGreaterThan(2);
          const { x, y: z } = g.s;
          const ground = land.height(x, z);
          const head = rig.project(x, z, ground + h);
          const feet = rig.project(x, z, ground);
          expect(head.x).toBeCloseTo(960, 4);
          expect(head.y).toBeGreaterThan(160);
          expect(feet.y).toBeLessThan(934);
          expect(feet.y - head.y).toBeGreaterThan(115);
          const hit = floorAt(rig, land, feet);
          expect(hit.x).toBeCloseTo(x, 4);
          expect(hit.y).toBeCloseTo(z, 4);
          rig.turn(1);
        }
      }
      expect(JSON.stringify(g.s)).toBe(saved);
    }
  });
  it.each(['up', 'left', 'down', 'right'] as const)(
    'faces %s after a warp, centres and points the compass correctly',
    (dir) => {
      const { g, rig, draw } = crossing(dir);
      const input = { ...NO_INPUT, my: -1 };
      rig.steer(g, input);
      expect(input.facing).toBe(dir);
      const { x, y } = g.s;
      const north = rig.edge(x, y - 1);
      expect(Math.sin(rig.north)).toBeCloseTo((north.x - 960) / 4096, 6);
      expect(Math.cos(rig.north)).toBeCloseTo((540 - north.y) / 4096, 6);
      expect(rig.edge(x - 2 * input.mx, y - 2 * input.my).y).toBeGreaterThan(1080);
      const start = rig.bearing;
      rig.orbit(140, 90);
      draw(true);
      expect(rig.bearing).not.toBeCloseTo(start, 2);
      rig.turn(0);
      draw(true);
      expect(Math.cos(rig.bearing - start)).toBeCloseTo(1, 6);
    },
  );
  it('does not steer a held step in circles or spin on a blocked or backwards walk', () => {
    const { g, rig, draw } = crossing();
    g.rt.clip = 'walk';
    for (let i = 0; i < 260; i++) {
      const input = { mx: 1, my: 0 };
      rig.steer(g, input);
      expect(input.mx).toBeCloseTo(1);
      expect(input.my).toBe(0);
      if (i >= 40) g.s.x += 0.01;
      draw();
      if (i < 50) expect(rig.bearing).toBe(0);
    }
    expect(rig.bearing).toBeCloseTo(-Math.PI / 2, 4);
    for (let i = 0; i < 120; i++) {
      g.s.x -= 0.01;
      draw();
    }
    expect(rig.bearing).toBeCloseTo(-Math.PI / 2, 4);
  });
  it('recentres behind the last turn in place without losing a diagonal stop', () => {
    const { g, rig, draw } = crossing();
    g.rt.clip = 'walk';
    g.s.x += 0.03;
    g.s.y -= 0.03;
    draw(true);
    g.rt.clip = 'idle';
    draw(true);
    rig.turn(0);
    draw(true);
    expect(rig.bearing).toBeCloseTo(-Math.PI / 4, 5);
    // Tap a character to the left. Looking at them leaves the camera alone.
    g.s.dir = 'left';
    draw(true);
    expect(rig.bearing).toBeCloseTo(-Math.PI / 4, 5);
    rig.zoomBy(0);
    draw(true);
    expect(rig.bearing).toBeCloseTo(Math.PI / 2, 5);
    const input = { ...NO_INPUT, my: -1 };
    rig.steer(g, input);
    expect(input.facing).toBe('left');
  });
  it('retains a manual heading at rest and respects reduced motion during a sideways walk', () => {
    const { g, rig, draw } = crossing();
    rig.turn(1);
    for (let i = 0; i < 180; i++) draw();
    expect(rig.bearing).toBeCloseTo(Math.PI / 6, 5);
    g.rt.clip = 'walk';
    for (let i = 0; i < 300; i++) {
      g.s.y -= 0.01;
      draw(true);
    }
    expect(rig.bearing).toBeCloseTo(Math.PI / 6, 5);
  });
  it('walks across the repaired bridge with only forward held and no change in pace', () => {
    const { g, rig, draw } = crossing();
    const x = g.s.x;
    for (let i = 0; i < 130 && g.s.y > 42.9; i++) {
      const input = { ...NO_INPUT, my: -1 };
      rig.steer(g, input);
      step(g, input);
      draw();
    }
    expect(g.s.x).toBeCloseTo(x, 4);
    expect(g.s.y).toBeLessThan(43);
  });
  it('keeps an active boss in view through a dodge and lets the player override tracking', () => {
    const { g, rig, draw } = crossing();
    const enemy = makeMob(g, 'spider_jockey', g.s.x + 4, g.s.y);
    g.rt.mobs = [enemy];
    enemy.st = 1;
    g.rt.clip = 'walk';
    for (let i = 0; i < 120; i++) {
      const before = rig.bearing;
      g.s.y += 0.01;
      draw();
      expect(Math.abs(rig.bearing - before)).toBeLessThanOrEqual(1.91 / 60);
    }
    const delta = Math.atan2(g.s.x - enemy.x, g.s.y - enemy.y) - rig.bearing;
    expect(Math.abs(delta)).toBeLessThan(0.4);
    rig.turn(1);
    for (let i = 0; i < 40; i++) draw();
    const hold = rig.bearing;
    enemy.x = g.s.x - 4;
    for (let i = 0; i < 24; i++) draw();
    expect(rig.bearing).toBeCloseTo(hold, 3);
    for (let i = 0; i < 300; i++) draw(true);
    expect(rig.bearing).toBeCloseTo(hold, 3);
  });
  it('shortens the arm for raised terrain and restores the exact live camera after composing a photo', () => {
    const { g, land, rig } = crossing();
    const root = new Vector3(g.s.x, 1.4, g.s.y);
    const ridge = Object.create(land) as Land;
    ridge.ground = (_x, z) => (z > root.z + 1 ? 3 : 0);
    expect(armClearance(g, ridge, root, 0, 0.1, 5)).toBeLessThan(1.3);
    const frame = rig.framing;
    const before = rig.camera.matrixWorld.clone();
    rig.pose({ ...frame, distance: undefined, yaw: 113, pitch: 39 });
    expect(rig.following).toBe(false);
    rig.pose(frame);
    expect(rig.following).toBe(true);
    expect(rig.camera.matrixWorld.equals(before)).toBe(true);
  });
  it('applies the stick dead zone, precise walking, diagonal travel and release', () => {
    const thumb = new WalkingStick();
    function sample() {
      const v = { mx: 0, my: 0 };
      thumb.apply(v);
      return v;
    }
    thumb.move(5, -4);
    expect(sample()).toEqual({ mx: 0, my: 0 });
    thumb.move(2, -20);
    expect(sample().mx).toBe(0);
    expect(sample().my).toBeLessThan(-0.2);
    expect(sample().my).toBeGreaterThan(-0.5);
    thumb.move(36, -48);
    expect(sample().mx).toBeCloseTo(0.6);
    expect(sample().my).toBeCloseTo(-0.8);
    thumb.clear();
    expect(sample()).toEqual({ mx: 0, my: 0 });
  });
  it('preserves walking speed through a full turn at every input angle', () => {
    for (let i = 0; i < 48; i++) {
      const yaw = (i * Math.PI) / 24;
      for (const [mx, my] of [
        [0, -1],
        [1, 1],
        [0.3, -0.4],
      ] as const) {
        const input = { mx, my };
        steerFromView(input, yaw);
        const magnitude = Math.hypot(input.mx, input.my) * (input.mx && input.my ? Math.SQRT1_2 : 1);
        expect(magnitude).toBeCloseTo(Math.min(Math.hypot(mx, my), 1), 5);
      }
    }
  });
});
