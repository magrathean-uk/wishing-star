import { describe, expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import { Land } from '../src/game/three/land.ts';
import { garden, royalGarden } from '../src/game/three/wild.ts';

type Plant = { type: string; x: number; z: number; scale: number };

function planted(draw: typeof garden, x: number, z: number): Plant[] {
  const plants: Plant[] = [];
  draw(new Land(content.areas.island!), x, z, 30, 30, (type, px, pz, _w, _h, _yaw, scale) => {
    plants.push({ type, x: px, z: pz, scale });
  });
  return plants;
}

describe('decorative gardens', () => {
  const king = content.areas.island!.places.king_garden!;
  it.each([
    ['the cottage garden', () => planted(garden, 77, 77)],
    ["the King's garden", () => planted(royalGarden, king.x, king.y)],
  ])('plants %s in full, with nothing that she would try to pick by hand', (_name, plants) => {
    const all = plants();
    expect(all.filter((p) => p.type === 'flower_bed').length).toBeGreaterThanOrEqual(10);
    // (the pines beside the house need an axe, so they are left out here)
    const byHand = (type: string) => !!content.objects[type]?.node && !content.objects[type]?.node?.tool;
    expect(all.filter((p) => byHand(p.type)).map((p) => p.type)).toEqual([]);
  });

  it('keeps the path in front of the cottage door clear', () => {
    // The flat stepping stones belong on the path. The path runs from z 76 to 78.
    const plants = planted(garden, 77, 77).filter((p) => p.type !== 'doorstone');
    expect(plants.filter((p) => p.z >= 76 && p.z < 78)).toEqual([]);
    const beds = plants.filter((p) => p.type === 'flower_bed');
    expect(beds.filter((p) => p.z + p.scale / 2 > 76 && p.z - p.scale / 2 < 78)).toEqual([]);
  });
});
