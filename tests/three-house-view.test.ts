import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { Follow } from '../src/game/three/follow.ts';
import { blocksArm, type HousePlot, HouseView, oneHouse } from '../src/game/three/houseView.ts';
import { Land } from '../src/game/three/land.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';
import { blocksSight } from '../src/game/three/sightline.ts';

const island = content.areas.island!;
const cottage = island.objects.find((o) => o.type === 'cottage')!;
const size = content.objects.cottage!;
const plot: HousePlot = {
  x: cottage.x + size.w! / 2,
  z: cottage.y + size.h! / 2,
  w: size.w!,
  h: size.h!,
  top: 4.4,
};
const rad = Math.PI / 180;

/** The hero outside the cottage door, looking down the path. */
function atTheDoor() {
  const g = newGame(content, { hero: 'ellie', seed: 26 });
  Object.assign(g.s, { area: 'island', x: 74.5, y: 77.5, dir: 'down' });
  const land = new Land(island, island.w, content.railway);
  const arm = new Follow();
  const look = (yaw: number) => {
    arm.reset();
    arm.update(g, land, { x: g.s.x, z: g.s.y }, 1 / 60, true);
    arm.orbit((yaw - arm.yaw) / 0.0062, 0);
    arm.update(g, land, { x: g.s.x, z: g.s.y }, 1 / 60, true);
    return arm;
  };
  return look;
}

describe('a house between the hero and the follow camera', () => {
  it('goes as a whole while the camera is indoors, and stays whole in every other direction', () => {
    const look = atTheDoor();
    for (let a = -180; a < 180; a += 5) {
      const arm = look(a * rad);
      const eye = arm.lens.position;
      const indoors = Math.abs(eye.x - plot.x) < plot.w / 2 && Math.abs(eye.z - plot.z) < plot.h / 2;
      const w = new T.Vector4(0, 0, 0, -1);
      new HouseView(w).update([plot], arm.pivot, eye, 1 / 60, true);
      // Beside the house it is named, so that the cut at the lens leaves its corner alone.
      if (indoors) expect([w.x, w.y, w.w], `camera at ${a}`).toEqual([plot.x, plot.z, 1]);
      else if (Math.abs(a) < 90) expect(w.w, `camera at ${a}`).toBeLessThanOrEqual(0);
    }
    expect(blocksArm(plot, look(Math.PI).pivot, look(Math.PI).lens.position)).toBe(true);
  });

  it('fades out and in again, and does not flicker at the edge', () => {
    const w = new T.Vector4(0, 0, 0, -1);
    const view = new HouseView(w);
    const hero = new T.Vector3(74.5, 1.4, 77.5);
    const inside = new T.Vector3(74.5, 2.4, 74);
    view.update([plot], hero, inside, 0.06, false);
    expect(w.w).toBeGreaterThan(0);
    expect(w.w).toBeLessThan(1);
    for (let i = 0; i < 4; i++) view.update([plot], hero, inside, 0.06, false);
    expect(w.w).toBe(1);
    // A step out of the walls, but not yet clear of them, changes nothing.
    view.update([plot], hero, new T.Vector3(74.5, 2.4, 76.1), 0.06, false);
    expect(w.w).toBe(1);
    const clear = new T.Vector3(74.5, 2.4, 81);
    view.update([plot], hero, clear, 0.06, false);
    expect(w.w).toBeLessThan(1);
    for (let i = 0; i < 4; i++) view.update([plot], hero, clear, 0.06, false);
    expect(w.w).toBeLessThanOrEqual(0);
    // The photograph and the fixed cameras never lose a house.
    view.update([plot], hero, inside, 0, true);
    view.update([plot], hero, undefined, 0, true);
    expect(w.w).toBe(-1);
  });

  it('takes a wall right at the lens away, even when the hero stands clear of it', () => {
    const w = new T.Vector4(0, 0, 0, -1);
    const view = new HouseView(w);
    const side = plot.x + plot.w / 2;
    const hero = new T.Vector3(side + 1.5, 1.4, plot.z + 5);
    view.update([plot], hero, new T.Vector3(side + 0.2, 2.4, plot.z), 1 / 60, true);
    expect(w.w).toBe(1);
    view.update([plot], hero, new T.Vector3(side + 1.6, 2.4, plot.z), 1 / 60, true);
    expect(w.w).toBe(0);
  });

  it('lets a tap through only where the house is gone, and leaves the open stalls alone', () => {
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const geometry = new T.BoxGeometry(5, 4, 4);
    geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(48), 2));
    const mesh = new T.InstancedMesh(geometry, paint.solid, 1);
    mesh.setMatrixAt(0, new T.Matrix4().setPosition(0, 0, -8));
    mesh.updateMatrixWorld(true);
    mesh.computeBoundingSphere();
    const camera = new T.PerspectiveCamera();
    camera.updateMatrixWorld();
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(1.8, 0, -8).normalize());
    paint.focus.value.set(-20, 0, -14, 1);
    expect(blocksSight(ray, camera, [{ mesh }], paint)).toBe(true);
    paint.hiddenHouse.value.set(0, -8, 0, 1);
    expect(blocksSight(ray, camera, [{ mesh }], paint)).toBe(false);
    expect(oneHouse('cottage')).toBe(true);
    for (const open of ['stall', 'bandstand', 'windmill', 'lighthouse', 'great_tree'])
      expect(oneHouse(open)).toBe(false);
    mesh.dispose();
    geometry.dispose();
    paint.dispose();
    tex.dispose();
  });
});
