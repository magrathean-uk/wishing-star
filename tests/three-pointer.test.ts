import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { content } from '../src/data/content.ts';
import { newGame } from '../src/core/state.ts';
import type { Actor } from '../src/core/types.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { Land } from '../src/game/three/land.ts';
import { PointControl } from '../src/game/three/pointer.ts';
import { bake, ScenicPaint, Sculpture } from '../src/game/three/sculpt.ts';
import { blocksSight } from '../src/game/three/sightline.ts';

describe('choosing a friend in the 3D view', () => {
  it.each([0, 1, 2, 3])('respects a solid wall, the openings and depth from side %s', (side) => {
    const g = newGame(content, { hero: 'ellie', seed: 81 });
    const a = content.areas.island!;
    const land = new Land(a, a.w, content.railway);
    const x = 70.5,
      z = 56.5;
    const friend = { k: 4, x, y: z, kind: 'npc', area: 'island' } as Actor;
    Object.assign(g.s, { area: 'island', x: x - 2, y: z });
    Object.assign(g.rt, {
      mode: 'play',
      cut: null,
      talk: null,
      act: null,
      fun: null,
      npcs: [friend],
      mobs: [],
      beasts: [],
    });
    const rig = new CameraRig();
    for (let turn = 0; turn < side; turn++) rig.turn(1);
    rig.update(g, land, { x, z }, 1 / 60, true);
    const castRoot = new T.Group();
    const figure = new T.Mesh(new T.BoxGeometry(0.59, 1.42, 0.51), new T.MeshBasicMaterial());
    figure.position.y = 0.71;
    castRoot.position.set(x, 0, z);
    castRoot.add(figure);
    castRoot.updateMatrixWorld(true);
    const actors = { at: (k: number) => (k === 4 ? castRoot : undefined), height: () => 1.42 };
    const camera = rig.camera,
      tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex),
      m = new Sculpture();
    m.box(0x1d274c, 0, 0, 0, 1.45, 1.66, 1.39);
    const wall = new T.InstancedMesh(bake(m), paint.solid, 1);
    const point = new T.Vector3(x, 0.71, z),
      dir = camera.getWorldDirection(new T.Vector3());
    function place(d: number) {
      wall.setMatrixAt(0, new T.Matrix4().setPosition(point.clone().addScaledVector(dir, d)));
      wall.computeBoundingSphere();
    }
    const picker = new PointControl();
    const request = vi.spyOn(picker.walk, 'request').mockReturnValue(true);
    const tap = () => {
      request.mockClear();
      picker.tap(g, rig, actors, land, rig.project(x, z, 0.71), {
        occludes: (ray, cam) => blocksSight(ray, cam, [{ mesh: wall }], paint),
      });
      return request.mock.calls[0]?.[1]?.kind;
    };
    place(-2);
    expect(tap()).not.toBe('actor');
    place(2);
    expect(tap()).toBe('actor');
    place(-2);
    wall.visible = false;
    expect(tap()).toBe('actor');
    wall.visible = true;
    const start = new T.Vector4(x, 0.71, z, 1).applyMatrix4(camera.matrixWorldInverse);
    paint.focus.value.copy(start);
    expect(tap()).toBe('actor');
    paint.focus.value.x += 3;
    expect(tap()).not.toBe('actor');
    paint.companions.value[0]!.copy(start);
    paint.companionCount.value = 1;
    expect(tap()).toBe('actor');
    paint.companionCount.value = 0;
    expect(tap()).not.toBe('actor');
    wall.geometry.dispose();
    wall.dispose();
    paint.dispose();
    tex.dispose();
    figure.geometry.dispose();
    figure.material.dispose();
  });
});
