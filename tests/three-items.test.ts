import { describe, it, expect } from 'vitest';
import icons from '../src/game/three/textures/items.json';
import places from '../src/game/three/textures/places.json';
import faces from '../src/game/three/textures/faces.json';
import { Box3 } from 'three';
import { makeCrafts } from '../src/game/three/crafts.ts';
import { chest } from '../src/game/three/furniture.ts';
import { content } from '../src/data/content.ts';
import { itemModel } from '../src/game/three/goods/index.ts';
import { modelFor } from '../src/game/three/scenery.ts';
import { fishModel } from '../src/game/three/goods/fish.ts';
import { bake, Sculpture } from '../src/game/three/sculpt.ts';

describe('Objects she can hold or set down', () => {
  it('centres the lighthouse window on the wall with the arch above and the sill below', () => {
    const frame = makeCrafts('lamp_window', 1, 1, 0, false)!;
    const bounds = new Box3().setFromObject(frame, true);
    expect(bounds.max.y).toBeCloseTo(0.58);
    expect(bounds.min.y).toBeCloseTo(-0.61);
  });

  it('covers the entire bag and sticker book with non-overlapping sheets', () => {
    expect(icons.names).toEqual(Object.keys(content.items).sort());
    const sheets = [icons, places, faces];
    const names = sheets.flatMap((s) => s.names);
    const all = new Set(names);
    expect(all.size).toBe(names.length);
    for (const { cols, cell, names } of sheets) {
      expect(Math.max(cols, Math.ceil(names.length / cols)) * cell).toBeLessThanOrEqual(2048);
    }
    const regions = [...Object.keys(content.regions), ...Object.keys(content.landmarks ?? {})];
    const art = [
      ...Object.values(content.stickers).map((s) => s.art),
      ...regions.map((id) => content.stickers['place_' + id]?.art ?? content.landmarks?.[id]?.art ?? 'map'),
    ];
    expect(art.filter((name) => !all.has(name))).toEqual([]);
  });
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
  it('leaves the branches of the Christmas tree on their picture', () => {
    // The mark for "stay solid" once overwrote the place of every leaf card in the picture of the leaves.
    const item = content.items.xmas_tree!;
    const placed = bake(modelFor(item.id, 1, 1, 0, false)!).getAttribute('uv');
    const held = itemModel(item, false)!.getAttribute('uv');
    let cards = 0;
    for (let i = 0; i < placed.count; i++) {
      if (placed.getX(i) <= 0) continue;
      cards++;
      expect(held.getX(i)).toBe(placed.getX(i));
      expect(-held.getY(i)).toBeCloseTo(placed.getY(i), 3);
    }
    expect(cards).toBeGreaterThan(100);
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
