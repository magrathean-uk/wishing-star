import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import type { CameraRig } from '../src/game/three/camera.ts';
import { Land } from '../src/game/three/land.ts';
import { Scenery } from '../src/game/three/scenery.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';

const tex = new T.Texture();
const paint = new ScenicPaint(tex, tex, tex);
const land = new Land(content.areas.island!);

function look(x: number, z: number, yaw: number) {
  const framing = { x: x + 0.3, y: 1.2, z: z + 0.4, yaw, pitch: 14, width: 18, distance: 5.25 };
  return { framing, party: { active: false }, scene: { id: '' }, jumped: false } as unknown as CameraRig;
}
/** Every thing that is drawn, with its place, and every light. */
const picture = (s: Scenery) => [
  s.root.children
    .filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh && o.count > 0)
    .map((o) => `${o.name} ${[...o.instanceMatrix.array.slice(0, o.count * 16)].map((v) => v.toFixed(3))}`)
    .sort(),
  s.lights,
];

describe('a turn of the camera', () => {
  it.each([
    ['the forest', 40, 34, false],
    [
      "the King's garden",
      content.areas.island!.places.king_garden!.x,
      content.areas.island!.places.king_garden!.y,
      true,
    ],
    ['the falls', 107, 12, false],
  ])('shows the same as a fresh look, without going over the ground again: %s', (_name, x, z, king) => {
    const g = newGame(content, { seed: 71, hero: 'ellie', xmas: false });
    if (king) g.s.flags.king_friend = 1;
    const turned = new Scenery(land, paint, false, true);
    turned.update(g, look(x, z, 0));
    const height = vi.spyOn(land, 'height');
    for (const yaw of [40, 80, 120]) {
      height.mockClear();
      expect(turned.update(g, look(x, z, yaw))).toBe(true);
      // (only what a save can change asks again: placed things, crops and building sites)
      expect(height.mock.calls.length).toBeLessThan(25);
      const fresh = new Scenery(land, paint, false, true);
      fresh.update(g, look(x, z, yaw));
      expect(picture(turned)).toEqual(picture(fresh));
      fresh.dispose();
    }
    height.mockRestore();
    turned.dispose();
  });

  it('still follows the player and the story', () => {
    const at = content.areas.island!.places.king_garden!;
    const g = newGame(content, { seed: 71, hero: 'ellie', xmas: false });
    const scenery = new Scenery(land, paint, false, true);
    const same = (x: number, z: number) => {
      const fresh = new Scenery(land, paint, false, true);
      fresh.update(g, look(x, z, 20));
      expect(picture(scenery)).toEqual(picture(fresh));
      fresh.dispose();
    };
    scenery.update(g, look(at.x, at.y, 20));
    const before = scenery.visible;
    g.s.flags.king_friend = 1;
    g.rt.worldRev++;
    scenery.update(g, look(at.x, at.y, 20));
    expect(scenery.visible).toBeGreaterThan(before);
    same(at.x, at.y);
    scenery.update(g, look(at.x + 6, at.y - 3, 20));
    same(at.x + 6, at.y - 3);
    scenery.dispose();
  });
});
