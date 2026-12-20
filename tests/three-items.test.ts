import { describe, it, expect } from 'vitest';
import { Box3 } from 'three';
import { chest } from '../src/game/three/furniture.ts';
import { content } from '../src/data/content.ts';
import { itemModel } from '../src/game/three/goods/index.ts';
import { fishModel } from '../src/game/three/goods/fish.ts';
import { bake, Sculpture } from '../src/game/three/sculpt.ts';

describe('Objects she can hold or set down', () => {
  it('fits every item on its stand and keeps it visible within the scenery cutaway', () => {
    const missing: string[] = [];
    for (const item of Object.values(content.items)) {
      for (const winter of item.place ? [false, true] : [false]) {
        const model = itemModel(item, winter);
        if (!model) {
          missing.push(item.id);
          continue;
        }
        const b = model.boundingSphere!,
          uv = model.getAttribute('uv');
        expect(b.radius, item.id).toBeCloseTo(1, 4);
        expect(b.center.length(), item.id).toBeLessThan(0.0001);
        expect(model.index!.count, item.id).toBeGreaterThan(6);
        expect(model.getAttribute('color').count, item.id).toEqual(uv.count);
        let flagged = true;
        for (let i = 0; i < uv.count; i++) if (uv.getY(i) >= 0) flagged = false;
        expect(flagged, item.id).toBe(true);
        model.dispose();
      }
    }
    expect(missing).toEqual([]);
  });
  it('keeps the arched lid within the footprint of a closed chest', () => {
    const base = new Sculpture(),
      lid = new Sculpture();
    chest(base, lid);
    const body = new Box3().setFromObject(base);
    const roof = new Box3().setFromObject(lid);
    // The lock projects past the front planks. Width stays within the body
    // and front as well as back must stay inside the chest's single tile.
    expect(roof.min.x).toBeGreaterThanOrEqual(body.min.x);
    expect(roof.max.x).toBeLessThanOrEqual(body.max.x);
    expect(roof.min.z).toBeGreaterThan(-0.5);
    expect(roof.max.z).toBeLessThan(0.5);
    expect(roof.max.x).toBeCloseTo(-roof.min.x);
  });
  it('gives every catch its own shape or colours', () => {
    const shapes = new Set<string>();
    for (const id in content.fish) {
      const model = fishModel(id);
      expect(model, id).toBeTruthy();
      const geo = bake(model!);
      const bounds = geo.boundingBox!;
      const colours = geo.getAttribute('color');
      shapes.add([bounds.max.y, bounds.min.x, colours.count, colours.getX(0), colours.getY(0)].join('/'));
      geo.dispose();
    }
    expect(shapes.size).toBe(Object.keys(content.fish).length);
  });
});
