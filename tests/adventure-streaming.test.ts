import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { approaching, RoomWork, ViewBounds } from '../src/game/three/streaming.ts';
import { Land } from '../src/game/three/land.ts';
import { Room } from '../src/game/three/room.ts';
import { Underground } from '../src/game/three/underground.ts';
import { blocksSight, InstanceOrder, Sightlines } from '../src/game/three/sightline.ts';
import { bake, ScenicPaint, Sculpture } from '../src/game/three/sculpt.ts';

describe('adventure streaming', () => {
  it.each(['cottage', 'cafe_in', 'green_in', 'post_in', 'cave', 'mine1', 'hall'])(
    'finishes %s intact when the player enters early',
    (id) => {
      const area = content.areas[id]!;
      const land = new Land(area, area.w);
      const material = new T.MeshStandardMaterial();
      const work = new RoomWork();
      const Location = land.rock ? Underground : Room;
      const direct = new Location(land, material);
      const staged = new Location(land, material, work);
      const meshes = (room: Room | Underground) => {
        const seen: [string, number, number][] = [];
        room.root.traverse((part) => {
          if (part instanceof T.Mesh)
            seen.push([part.name, part.geometry.attributes.position.count, part.geometry.index?.count ?? 0]);
        });
        return seen;
      };
      expect(work.ready).toBe(false);
      work.advance(0);
      expect(work.ready).toBe(false);
      expect(meshes(staged).length).toBeLessThan(meshes(direct).length);
      work.advance();
      expect(work.ready).toBe(true);
      expect(meshes(staged)).toEqual(meshes(direct));
      expect(staged.lights).toEqual(direct.lights);
      staged.dispose();
      direct.dispose();
      material.dispose();
    },
  );
  it('abandons the previous doorway without running any more steps', () => {
    const work = new RoomWork();
    const steps: number[] = [];
    function* prepare() {
      steps.push(1);
      yield;
      steps.push(2);
    }
    work.add(prepare());
    work.advance(0);
    work.clear();
    work.advance();
    expect(work.ready).toBe(true);
    expect(steps).toEqual([1]);
  });

  it('prepares the nearest open doorway without changing progress', () => {
    const g = newGame(content, { seed: 71, hero: 'ellie', xmas: false });
    Object.assign(g.s, { area: 'island', x: 107.5, y: 11.19 });
    const before = JSON.stringify(g.s);
    expect(approaching(g)?.to).toBe('cave');
    expect(JSON.stringify(g.s)).toBe(before);
    g.s.y = 14.5;
    expect(approaching(g)).toBeUndefined();
    expect(approaching(g, 'cave')?.to).toBe('cave');
    g.s.y = 17;
    expect(approaching(g, 'cave')).toBeUndefined();
    Object.assign(g.s, { area: 'island', x: 22.5, y: 21.5 });
    expect(approaching(g)).toBeUndefined();
    g.s.flags.site_treehouse = 1;
    expect(approaching(g)?.to).toBe('tree_in');
    Object.assign(g.s, { area: 'tree_in', x: 4.5, y: 3.5 });
    expect(approaching(g)).toBeUndefined();
  });
  it('keeps nearby and forward scenery while excluding distant scenery behind the camera', () => {
    const view = new ViewBounds({
      x: 0,
      y: 1,
      z: 0,
      width: 18,
      yaw: 0,
      pitch: 13,
      distance: 5.25,
    } as ConstructorParameters<typeof ViewBounds>[0]);
    expect(view.distance('oak', 0, -20, 0, 1, 1)).toBeLessThanOrEqual(5);
    expect(view.distance('oak', 0, 20, 0, 1, 1)).toBeGreaterThan(5);
  });
  it('culls perspective instances and preserves impact slots through swaps', () => {
    const tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex),
      geo = new T.BoxGeometry(1, 1, 1);
    geo.computeBoundingBox();
    const mesh = new T.InstancedMesh(geo, paint.solid, 2),
      order = new InstanceOrder(),
      lines = new Sightlines();
    order.attach(mesh);
    mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(30, 0, -5));
    mesh.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 0, -5));
    const targets = [{ instance: 0 }, { instance: 1 }];
    order.targets.push(...targets);
    const camera = new T.PerspectiveCamera(52, 16 / 9, 0.1, 50);
    camera.updateMatrixWorld();
    lines.update(mesh, camera, paint, order);
    mesh.onBeforeRender({} as T.WebGLRenderer, new T.Scene(), camera, geo, paint.solid, new T.Group());
    expect(mesh.count).toBe(1);
    expect(targets[1]!.instance).toBe(0);
    mesh.onAfterRender({} as T.WebGLRenderer, new T.Scene(), camera, geo, paint.solid, new T.Group());
    expect(mesh.count).toBe(2);
    lines.release(mesh);
    mesh.dispose();
    geo.dispose();
    paint.dispose();
    tex.dispose();
  });
  it('opens the same perspective sightline at the foreground depth', () => {
    const tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex);
    const shape = new Sculpture();
    shape.box(0xffffff, 0, 0, 0, 2, 2, 1);
    const mesh = new T.InstancedMesh(bake(shape), paint.solid, 1);
    mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(0.5, 0, -5));
    mesh.updateMatrixWorld(true);
    mesh.computeBoundingSphere();
    const camera = new T.PerspectiveCamera();
    camera.updateMatrixWorld();
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(1, 0, -10).normalize());
    paint.focus.value.set(1, 0, -10, 1);
    expect(blocksSight(ray, camera, [{ mesh }], paint)).toBe(false);
    paint.focus.value.x = 4;
    expect(blocksSight(ray, camera, [{ mesh }], paint)).toBe(true);
    mesh.geometry.dispose();
    mesh.dispose();
    paint.dispose();
    tex.dispose();
  });
});
