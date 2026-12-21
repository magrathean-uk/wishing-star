import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { approaching, type RoomJob, RoomWork, ViewBounds } from '../src/game/three/streaming.ts';
import { Preload } from '../src/game/three/preload.ts';
import { starterPrint, starters } from '../src/game/three/printsPack.ts';
import { Scenery } from '../src/game/three/scenery.ts';
import { Land } from '../src/game/three/land.ts';
import { Room } from '../src/game/three/room.ts';
import { Underground } from '../src/game/three/underground.ts';
import { blocksSight, InstanceOrder, Sightlines } from '../src/game/three/sightline.ts';
import { bake, ScenicPaint, Sculpture } from '../src/game/three/sculpt.ts';

describe('adventure streaming', () => {
  it('uses a packaged photo only for the exact starting cast and season', () => {
    expect(starters).toEqual(
      Object.values(content.heroes)
        .filter((h) => h.starter)
        .map((h) => h.id),
    );
    const hashes = Array.from({ length: 12 }, (_, i) => i.toString(16).padStart(12, '0'));
    const tag = hashes.join(' ');
    for (const [i, hero] of starters.entries()) {
      for (const winter of [false, true]) {
        const index = i * 2 + Number(winter);
        expect(starterPrint([hero, 'mum'], winter, tag)).toBe('assets/print-' + index + '-' + hashes[index] + '.webp');
      }
    }
    for (const actors of [['gabby', 'mum'], ['ellie', 'dad'], ['ellie', 'mum', 'dad'], ['mum', 'ellie'], []]) {
      expect(starterPrint(actors, true, tag)).toBeUndefined();
    }
    for (const damaged of ['', tag.slice(1), tag + ' ', tag.replace('0000', '../a')])
      expect(starterPrint(['ellie', 'mum'], true, damaged)).toBeUndefined();
  });

  it('prepares a furnished cottage without placing props or changing the game', () => {
    const g = newGame(content, { seed: 71, hero: 'ellie', xmas: true });
    const a = content.areas.cottage!;
    const tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex);
    const scenery = new Scenery(new Land(a, a.w), paint, false, true);
    const state = JSON.stringify(g.s);
    const work = new RoomWork();
    work.add(scenery.furnish(g));
    while (!work.ready) work.advance(0);
    expect(scenery.root.children.length).toBeGreaterThan(0);
    for (const o of scenery.root.children)
      if (o instanceof T.InstancedMesh) {
        expect(o.count).toBe(0);
        expect(o.visible).toBe(false);
      }
    expect(scenery.lights).toHaveLength(0);
    expect(JSON.stringify(g.s)).toBe(state);
    scenery.suspend();
    scenery.dispose();
    paint.dispose();
    tex.dispose();
  });
  it('reserves separate frames for GPU work and drains immediately on arrival', () => {
    const work = new RoomWork();
    const direct: boolean[] = [];
    function* steps(): RoomJob {
      direct.push(yield 'frame');
      direct.push(yield 'frame');
      direct.push(yield 'frame');
    }
    work.add(steps());
    work.advance(1000);
    expect(direct).toEqual([]);
    work.advance(1000);
    expect(direct).toEqual([false]);
    work.advance();
    expect(direct).toEqual([false, true, true]);
    expect(work.ready).toBe(true);
  });

  it('releases an abandoned photograph exactly once', () => {
    const work = new RoomWork();
    let releases = 0;
    function* steps(): RoomJob {
      try {
        yield 'frame';
        throw Error('resumed after cancellation');
      } finally {
        releases++;
      }
    }
    work.add(steps());
    work.advance(1000);
    work.clear();
    work.clear();
    expect(releases).toBe(1);
  });

  it('skips empty tool slots and stages hidden character parts only on request', () => {
    const preload = new Preload();
    const sent: T.BufferGeometry[] = [];
    preload.upload = (_r, geometry) => {
      sent.push(geometry);
    };
    const model = new T.Group();
    const material = new T.MeshBasicMaterial();
    const part = new T.Mesh(new T.BoxGeometry(), material);
    part.visible = false;
    const slot = new T.Mesh(new T.BufferGeometry(), material);
    model.add(part, slot);
    const work = new RoomWork();
    const renderer = {} as T.WebGLRenderer;
    work.add(preload.shapes(renderer, model));
    work.advance();
    expect(sent).toEqual([]);
    work.add(preload.shapes(renderer, model, true));
    work.advance();
    expect(sent).toEqual([part.geometry]);
    preload.dispose();
    material.dispose();
    part.geometry.dispose();
    slot.geometry.dispose();
  });
  it('restores the live surface after an interrupted upload without owning the room mesh', () => {
    const preload = new Preload();
    const geometry = new T.BoxGeometry();
    const screen = new T.WebGLRenderTarget(32, 32);
    let active = screen,
      freed = 0;
    geometry.addEventListener('dispose', () => freed++);
    const r = {
      getRenderTarget: () => active,
      setRenderTarget: (target: T.WebGLRenderTarget) => {
        active = target;
      },
      render: (proxy: T.Mesh<T.BufferGeometry, T.Material>) => {
        expect(active).not.toBe(screen);
        expect(proxy.geometry).toBe(geometry);
        expect(proxy.material.visible).toBe(false);
        throw Error('interrupted');
      },
    } as unknown as T.WebGLRenderer;
    expect(() => preload.upload(r, geometry)).toThrow('interrupted');
    expect(active).toBe(screen);
    preload.dispose();
    screen.dispose();
    expect(freed).toBe(0);
    geometry.dispose();
  });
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
