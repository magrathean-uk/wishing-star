import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { startFun } from '../src/core/fun.ts';
import { enterArea } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { FrameBudget, WORLD_FRAMES } from '../src/game/display.ts';
import { Land } from '../src/game/three/land.ts';
import { frame, playFrame, Playground } from '../src/game/three/playground.ts';
import { nextSceneWidth } from '../src/game/three/screen.ts';
import { Terrain, type Surfaces } from '../src/game/three/terrain.ts';

describe('3D frame pacing', () => {
  it('waits out brief interruptions before reducing scene resolution and recovers cautiously', () => {
    const b = new FrameBudget(WORLD_FRAMES);
    const run = (frames: number, ms: number) => Array.from({ length: frames }, () => b.sample(ms)).filter(Boolean);
    expect(run(130, 1000 / 60)).toEqual([]);
    expect(b.sample(700)).toBe(0);
    expect(run(65, 25)).toEqual([]);
    expect(run(125, 25)).toEqual([-1]);
    b.reset();
    expect(run(1200, 1000 / 60)).toEqual([]);
    expect(run(480, 1000 / 60)).toEqual([1]);
    expect(nextSceneWidth(1920, 1920, -1)).toBe(1600);
    expect(nextSceneWidth(1280, 1280, -1)).toBe(1120);
    expect(nextSceneWidth(960, 1920, -1)).toBe(960);
    expect(nextSceneWidth(800, 800, -1)).toBe(800);
    expect(nextSceneWidth(1280, 1360, 1)).toBe(1360);
  });
  it('prepares one adjacent piece per frame and reuses it when crossing the next boundary', () => {
    const land = new Land(content.areas.island!);
    const terrain = new Terrain(land, {} as Surfaces, false);
    const pieces = terrain.root.children;
    terrain.update(41, 41, 4);
    expect(pieces.length).toBe(1);
    for (let i = 1; i <= 8; i++) {
      terrain.update(41, 41, 4);
      expect(pieces.length).toBe(i + 1);
      expect(pieces.filter((p) => p.visible)).toHaveLength(1);
    }
    const ring = new Set(pieces);
    terrain.update(45, 41, 4);
    expect(pieces.filter((p) => p.visible)).toHaveLength(2);
    expect(pieces.every((p) => ring.has(p))).toBe(true);
    terrain.update(126, 91, 15);
    expect(pieces.every((p) => !ring.has(p))).toBe(true);
    for (const part of pieces) {
      const geo = (part as T.Mesh).geometry;
      expect(geo.index!.array).toBeInstanceOf(Uint16Array);
      expect(geo.index!.count % 3).toBe(0);
      expect(geo.index!.array.every((i) => i < geo.getAttribute('position').count)).toBe(true);
    }
    terrain.dispose();
    expect(pieces).toHaveLength(0);
  });
});

describe('3D rides', () => {
  it.each(['peppa_in', 'island'])('keeps engine and both riders together in %s', (area) => {
    const g = newGame(content);
    const map = content.areas[area]!;
    const i = map.objects.findIndex((o) => o.type === 'toy_train');
    const toy = map.objects[i]!,
      def = content.objects[toy.type]!;
    enterArea(g, area, toy.x + 1, toy.y + 1.5, 'up');
    startFun(g, def.fun!, toy.x, toy.y, 2, 1, i);
    const r = g.rt.fun!;
    const land = new Land(map),
      mat = new T.MeshStandardMaterial(),
      play = new Playground(mat);
    const a = frame(),
      b = frame();
    expect(Math.sign(r.bx)).toBe(area === 'island' ? 1 : -1);
    for (const [dx, dz] of [
      [r.bx, r.by],
      [0, 2],
      [0, -1],
    ] as const) {
      r.bx = dx;
      r.by = dz;
      r.t = r.secs * 0.5;
      r.ft = r.t;
      play.update(g, land, 1, false);
      const train = play.root.children[0]!;
      playFrame(a, g, r, false, r.t, 0, 0, false);
      playFrame(b, g, r, true, r.t, 0, 0, false);
      const direction = new T.Vector3(1, 0, 0).applyQuaternion(train.quaternion);
      expect(direction.x).toBeCloseTo(dx / Math.hypot(dx, dz));
      expect(direction.z).toBeCloseTo(dz / Math.hypot(dx, dz));
      for (const [seat, offset] of [
        [a, 0.55],
        [b, -0.28],
      ] as const) {
        expect(seat.x).toBeCloseTo(train.position.x + direction.x * offset);
        expect(seat.z).toBeCloseTo(train.position.z + direction.z * offset);
        expect(Math.sin(seat.yaw!)).toBeCloseTo(direction.x);
        expect(Math.cos(seat.yaw!)).toBeCloseTo(direction.z);
      }
    }
    play.dispose();
    mat.dispose();
  });
});
