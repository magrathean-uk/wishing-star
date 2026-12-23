import { describe, expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import { HOUSE_TYPES } from '../src/game/three/houses.ts';
import { DOOR_DX } from '../src/game/three/houses/common.ts';
import { checkHouses, HOUSE_CASES, HOUSE_STATES } from './three-houses.ts';

// The full models in their usual state are checked in three.test.ts.
describe('the houses as the game draws them', () => {
  it('keeps the lighter models for the distance to the same limits', () => {
    expect(checkHouses(HOUSE_CASES, true)).toHaveLength(HOUSE_CASES.length * 6);
  }, 60000);

  it.each([
    ['full', false],
    ['lighter', true],
  ] as const)(
    'keeps the lit mine and every state of the hall gate to the limits, %s models',
    (_name, reduced) => {
      expect(checkHouses(HOUSE_STATES, reduced)).toHaveLength(HOUSE_STATES.length * 6);
    },
    60000,
  );

  it('paints each door over the door tile of the map', () => {
    const island = content.areas.island!;
    const placed = new Set<string>();
    for (const o of island.objects) {
      if (!HOUSE_TYPES.includes(o.type)) continue;
      const { w = 1, h = 1 } = content.objects[o.type]!;
      const doors = island.doors.filter((d) => d.y === o.y + h && d.x >= o.x && d.x < o.x + w);
      // the stalls and the party stage have none, the mine and the hall have an opening two tiles wide
      if (!doors.length || o.type === 'mine_mouth' || o.type === 'hall_gate') continue;
      placed.add(o.type);
      expect(
        doors.map((d) => d.x - o.x),
        o.id,
      ).toEqual([DOOR_DX[o.type]]);
    }
    expect([...placed].sort()).toEqual(Object.keys(DOOR_DX).sort());
  });
});
