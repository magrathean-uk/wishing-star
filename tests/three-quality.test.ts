import * as T from 'three';
import { FringeIndex, openingLimit, reachesOpening } from '../src/game/three/fringe.ts';
import { describe, it, expect } from 'vitest';
import { stageSamples } from '../src/game/three/finish.ts';
import { SceneQuality } from '../src/game/three/quality.ts';
import { DistanceDetail } from '../src/game/three/detail.ts';
import { modelFor } from '../src/game/three/scenery.ts';
import { bake, paintedTemplate, ScenicPaint } from '../src/game/three/sculpt.ts';

describe('automatic scene quality', () => {
  it('trades detail, shadow cadence and scenery light before pixels and restores pixels first', () => {
    const q = new SceneQuality(true, false);
    q.scene = 'world';
    const far = q.detailDistance;
    expect(q.adjust(-1, 50, false)).toBe(true);
    expect(q.detailDistance).toBeLessThan(far);
    expect(q.fewerShadows).toBe(false);
    expect(q.adjust(-1, 50, false)).toBe(true);
    expect(q.fewerShadows).toBe(true);
    expect(q.fastLight.value).toBe(false);
    expect(q.adjust(-1, 50, false)).toBe(true);
    expect(q.fastLight.value).toBe(true);
    expect(q.adjust(-1, 50, false)).toBe(false);
    expect(q.adjust(1, 60, true)).toBe(false);
    expect(q.fastLight.value).toBe(true);
    for (let i = 2; i >= 0; i--) {
      expect(q.adjust(1, 60, false)).toBe(true);
      expect(q.level).toBe(i);
      expect(q.fastLight.value).toBe(false);
    }
    expect(q.detailDistance).toBe(far);
  });
  it('can resize immediately on a severe drop and skips irrelevant settings', () => {
    const q = new SceneQuality(true, false);
    expect(q.adjust(-1, 47, false)).toBe(false);
    expect(q.level).toBe(0);
    q.scene = 'world';
    expect(q.adjust(-1, 24, false)).toBe(false);
    expect(q.fastLight.value).toBe(true);
    const mini = new SceneQuality(true, false);
    mini.scene = 'arcade';
    mini.adjust(-1, 51, false);
    expect(mini.fewerShadows).toBe(true);
    expect(mini.fastLight.value).toBe(false);
    const low = new SceneQuality(true, true);
    low.scene = 'world';
    expect(low.fastLight.value).toBe(true);
    expect(low.adjust(-1, 47, false)).toBe(false);
  });
  it('smooths the show only with matched attachments and gives up the extra samples before pixels', () => {
    const formats = (colour: number[], depth: number[]) =>
      stageSamples({
        RGBA16F: 1,
        DEPTH_COMPONENT24: 2,
        getInternalformatParameter: (_: number, format: number) => Int32Array.from(format === 1 ? colour : depth),
      } as unknown as WebGL2RenderingContext);
    expect(formats([8, 4, 2], [4, 2])).toBe(4);
    expect(formats([4, 2], [2])).toBe(2);
    expect(formats([4], [])).toBe(0);
    expect(new SceneQuality(true, true, 4).concertSamples).toBe(0);
    const q = new SceneQuality(true, false, 4);
    q.scene = 'concert';
    expect(q.concertSamples).toBe(4);
    expect(q.adjust(-1, 47, false)).toBe(true);
    expect(q.concertSamples).toBe(0);
    expect(q.adjust(-1, 47, false)).toBe(false);
    expect(q.level).toBe(0);
    expect(q.adjust(1, 60, true)).toBe(false);
    expect(q.adjust(1, 60, false)).toBe(true);
    expect(q.concertSamples).toBe(4);
    expect(q.adjust(-1, 26, false)).toBe(false);
    expect(q.concertSamples).toBe(0);
  });
  it('uses camera distance with a two-tile dead band and a protected radius around the hero', () => {
    const detail = new DistanceDetail();
    const at = (z: number, distance = 6, yaw = 0, range = 13) => {
      detail.begin({ x: 0, y: 1, z, width: 17, yaw, pitch: 12, distance }, range);
      return detail.distant('oak', 0, 0, 1, 1);
    };
    expect(at(5)).toBe(false);
    expect(detail.prepare).toBeGreaterThan(0);
    for (const z of [6, 7, 7.9, 6.9, 7.6]) expect(at(z)).toBe(false);
    expect(at(8.5)).toBe(true);
    for (const z of [7, 7.1, 6.2, 6.8]) expect(at(z)).toBe(true);
    expect(at(5.6)).toBe(false);
    expect(at(3, 11, 0, 8.25)).toBe(false);
    expect(at(10, 6, 180)).toBe(false);
    expect(at(10, 6, 0)).toBe(true);
    expect(at(10, 6, 0, Infinity)).toBe(false);
    expect(at(10, 6, 0, 0)).toBeUndefined();
  });
  it('shares painted template corners without changing a single triangle or smoothing a crease', () => {
    for (const source of [new T.IcosahedronGeometry(1, 1), new T.BoxGeometry().toNonIndexed()]) {
      const shape = paintedTemplate(source);
      expect(shape.index!.count).toBe(source.getAttribute('position').count);
      expect(shape.getAttribute('position').count).toBeLessThan(shape.index!.count);
      const expanded = shape.toNonIndexed();
      for (const name of ['position', 'normal']) {
        expect(expanded.getAttribute(name).array).toEqual(source.getAttribute(name).array);
      }
      expanded.dispose();
      shape.dispose();
    }
  });
  it('keeps each opening in triangle order, even with a second target and a short final group', () => {
    const source = new T.BufferGeometry();
    const positions: number[] = [],
      indices: number[] = [];
    for (const [x, z, n] of [
      [0, -4, 96],
      [4, -4, 96],
      [0, -7, 96],
      [0, -1, 96],
      [0, -3, 4],
    ]) {
      const a = positions.length / 3;
      positions.push(x, 0, z, x + 0.05, 0, z, x, 0.05, z);
      for (let i = 0; i < n; i++) indices.push(a, a + 1, a + 2);
    }
    source.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    source.setIndex(indices);
    const view = new T.PerspectiveCamera(65, 1.77, 0.1, 30);
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex, true);
    const cut = new FringeIndex(source);
    const read = (x: number) => {
      cut.update(new T.Matrix4().makeTranslation(x, 0, 0), view, paint);
      const index = cut.geometry.index!;
      return Array.from(index.array.slice(0, cut.geometry.drawRange.count));
    };
    try {
      paint.focus.value.set(0, 0, -5, 1);
      paint.setCompanions(0);
      expect(read(0)).toEqual([...indices.slice(0, 96 * 3), ...indices.slice(-12)]);
      paint.companions.value[0]!.set(5, 0, -5, 1);
      paint.setCompanions(1);
      expect(read(0)).toEqual([...indices.slice(0, 192 * 3), ...indices.slice(-12)]);
      expect(read(19)).toEqual([]);
      expect(read(-4)).toEqual(indices.slice(96 * 3, 192 * 3));
      expect(Array.from(source.index!.array)).toEqual(indices);
      expect(cut.geometry.getAttribute('position')).toBe(source.getAttribute('position'));
    } finally {
      cut.dispose();
      source.dispose();
      paint.dispose();
      tex.dispose();
    }
  });
  it('clips a whole grove against the front of the boom and the back of each passenger', () => {
    const tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex);
    const eye = new T.PerspectiveCamera(60, 1, 0.1, 100);
    try {
      paint.focus.value.set(0, 0, -5, 1);
      paint.setCompanions(0);
      const limit = openingLimit(eye, paint);
      expect(limit).toBe(-2.35);
      const p = new T.Vector3(3, 0, 0);
      // The far edge goes on for 40 metres behind her. The only part
      // that can obscure her is between the camera cut and the hero.
      expect(reachesOpening(p, 0.5, 1, -45, limit, paint)).toBe(false);
      paint.companions.value[0]!.set(3, 0, -6, 1);
      paint.setCompanions(1);
      expect(reachesOpening(p, 0.5, 1, -45, limit, paint)).toBe(true);
      expect(reachesOpening(p, 0.5, 1, -45, -5.6, paint)).toBe(false);
      expect(reachesOpening(p, 0.5, 1, -2, limit, paint)).toBe(false);
    } finally {
      paint.dispose();
      tex.dispose();
    }
  });
  it('keeps the tree in place at the finale and hangs each coloured ornament only once', () => {
    for (const light of [false, true]) {
      const unlit = modelFor('great_tree', 5, 5, 0, true, false, '', true, light)!;
      const lit = modelFor('great_tree_lit', 5, 5, 0, true, false, '', true, light)!;
      const part = (root: T.Object3D, name: string) =>
        (root.getObjectByName(root.name + ':' + name) as T.Mesh).geometry;
      const before = part(unlit, 'solid').getAttribute('position').array;
      const after = part(lit, 'solid').getAttribute('position').array;
      // The unlit tree has an extra bow at the tip.
      expect(after.length).toBeGreaterThan(0);
      expect(after.every((v, i) => v === before[i])).toBe(true);
      const signals = part(lit, 'glow');
      const p = signals.getAttribute('position'),
        index = signals.index!;
      const faces = new Set<string>();
      const key = (i: number) => {
        const j = index.getX(i);
        return p.getX(j) + '/' + p.getY(j) + '/' + p.getZ(j);
      };
      for (let i = 0; i < index.count; i += 3) faces.add([key(i), key(i + 1), key(i + 2)].sort().join(','));
      expect(faces.size).toBe(index.count / 3);
      for (const root of [lit, unlit])
        root.traverse((o) => {
          if (o instanceof T.Mesh) o.geometry.dispose();
        });
    }
  });

  it('preserves the painted fence and decorations within reach and thins distant details', () => {
    const detail = new DistanceDetail();
    detail.begin({ x: 0, y: 1, z: 0, width: 16, yaw: 0, pitch: 30, distance: 6 }, 8);
    for (const type of ['plot_fence', 'mushroom', 'present_pile', 'stick_pile', 'driftwood', 'stone_wall']) {
      expect(detail.distant(type, 1, -2, 1, 1)).toBe(false);
      expect(detail.distant(type, 1, -9, 1, 1)).toBe(true);
      const [full, low] = [false, true].map((light) => bake(modelFor(type, 1, 1, 10, true, false, '', true, light)!));
      expect(low.index!.count, type).toBeLessThan(full.index!.count * 0.5);
      expect(low.boundingBox!.max.y, type).toBeCloseTo(full.boundingBox!.max.y, 1);
      full.dispose();
      low.dispose();
    }
  });
  it('only changes models with matching scenery recipes', () => {
    const d = new DistanceDetail();
    d.begin({ x: 1, y: 0, z: 0, width: 15, yaw: 0, pitch: 25, distance: 5 }, 11.5);
    for (const unchanged of [
      'gabby',
      'you',
      'rumi',
      'apple_tree',
      'orange_tree',
      'banana_tree',
      'tree_stump',
      'chest',
      'gear_board',
    ]) {
      expect(d.distant(unchanged, 0, -20, 1, 1)).toBeUndefined();
    }
    for (const type of ['oak', 'dark_oak', 'pine', 'great_tree', 'great_tree_lit', 'cottage', 'lamp_post']) {
      expect(d.distant(type, 1, 0, 1, 1)).toBe(false);
      expect(d.distant(type, 1, -17, 1, 1)).toBe(true);
      const w = type === 'cottage' ? 3 : 1;
      for (const snow of [false, true]) {
        const numbers = [false, true].map((light) => {
          const root = modelFor(type, w, w, 0, snow, false, '', true, light)!;
          const g = bake(root);
          const h = g.boundingBox!.max.y;
          const tris = g.index!.count / 3;
          g.dispose();
          return { tris, h };
        });
        expect(numbers[1]!.tris, type).toBeLessThan(numbers[0]!.tris);
        expect(numbers[1]!.h / numbers[0]!.h, type).toBeGreaterThan(0.84);
        expect(numbers[1]!.h / numbers[0]!.h, type).toBeLessThan(1.16);
      }
    }
  });
});
