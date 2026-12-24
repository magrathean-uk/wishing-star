import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { content } from '../src/data/content.ts';
import { Land } from '../src/game/three/land.ts';
import { Meadows } from '../src/game/three/wild.ts';

const paint = { constrained: false, solid: new T.Material(), foliage: new T.Material() };
const land = new Land(content.areas.island!);
const WIDTH = 18;
const meadows = () => new Meadows(land, paint as never, false);
/** How much there is of each patch in view. */
const picture = (m: Meadows) =>
  m.root.children
    .filter((c) => c.visible)
    .map((c) => {
      const geo = (c as T.Mesh<T.BufferGeometry>).geometry;
      geo.computeBoundingBox();
      return `${geo.boundingBox!.min.toArray().map((v) => v.toFixed(2))} ${geo.index!.count}`;
    })
    .sort();

describe('the grass', () => {
  it('is whole in the first view, after a leap and for a photo', () => {
    const m = meadows();
    m.update(75, 78, WIDTH);
    const first = picture(m);
    expect(first.length).toBeGreaterThan(8);
    m.update(75, 40, WIDTH);
    const fresh = meadows();
    fresh.update(75, 40, WIDTH);
    expect(picture(m)).toEqual(expect.arrayContaining(picture(fresh)));
    m.update(75, 46, WIDTH, undefined, true);
    const photo = meadows();
    photo.update(75, 46, WIDTH);
    expect(picture(m)).toEqual(expect.arrayContaining(picture(photo)));
  });

  it('is built at most one patch in a frame on a walk, and is there when it comes into view', () => {
    for (const [dx, dz] of [
      [-1, 0],
      [0, -1],
      [1, 1],
    ] as const) {
      const m = meadows();
      let [x, z] = [75, 78];
      const eye = new T.Vector3();
      m.update(x, z, WIDTH, eye.set(x, 3, z + 5));
      let most = 0;
      let late = 0;
      for (let frame = 0; frame < 420; frame++) {
        // (a run: 6 tiles a second at 60 frames)
        x += dx * 0.1;
        z += dz * 0.1;
        const before = new Set(m.root.children);
        m.update(x, z, WIDTH, eye.set(x, 3, z + 5));
        most = Math.max(most, m.root.children.filter((c) => !before.has(c)).length);
        if (frame % 10) continue;
        const whole = meadows();
        whole.update(x, z, WIDTH);
        const now = new Set(picture(m));
        late += picture(whole).filter((p) => !now.has(p)).length;
        whole.dispose();
      }
      expect(most).toBe(1);
      expect(late).toBe(0);
    }
  });
});
