import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/core/types.ts';
vi.mock('phaser', () => ({ default: {} }));
const { Things, stationEffectTarget } = await import('../src/game/world/things.ts');

function game(): Game {
  return {
    s: {
      area: 'room',
      x: 3,
      y: 3,
      placed: [
        { k: 7, item: 'chest', area: 'room', x: 3, y: 2 },
        { k: 8, item: 'table', area: 'room', x: 3, y: 3 },
        { k: 9, item: 'furnace', area: 'other', x: 3, y: 3 },
      ],
    },
    rt: { live: { room: new Uint8Array([1, 1, 0]) } },
    c: {
      areas: {
        room: {
          id: 'room',
          objects: [
            { id: 'chest1', type: 'chest', x: 4, y: 3 },
            { id: 'furnace1', type: 'furnace', x: 2, y: 3 },
            { id: 'furnace2', type: 'furnace', x: 3, y: 3 },
          ],
        },
      },
      objects: { chest: { interact: 'chest' }, furnace: { interact: 'furnace' } },
      items: { chest: { place: { use: 'chest' } }, table: { place: { use: 'table' } } },
    },
  } as unknown as Game;
}

describe('chest and station events', () => {
  it('identifies the placed chest and matching map chest', () => {
    const g = game();
    expect(stationEffectTarget(g, { t: 'open', ui: 'chest', arg: '7' })).toEqual({ placed: 7, kind: 'chest' });
    expect(stationEffectTarget(g, { t: 'fx', id: 'sparkle', x: 4.5, y: 3.5 })).toEqual({ map: 0, kind: 'chest' });
    expect(stationEffectTarget(g, { t: 'fx', id: 'sparkle', x: 7, y: 7 })).toBeNull();
    expect(stationEffectTarget(g, { t: 'open', ui: 'chest', arg: '9' })).toBeNull();
  });

  it('uses a live nearby station only after a successful craft or smelt sound', () => {
    const g = game();
    expect(stationEffectTarget(g, { t: 'sfx', id: 'craft' })).toEqual({ placed: 8, kind: 'table' });
    expect(stationEffectTarget(g, { t: 'sfx', id: 'smelt' })).toEqual({ map: 1, kind: 'furnace' });
    expect(stationEffectTarget(g, { t: 'open', ui: 'craft', arg: 'furnace' })).toBeNull();
    g.s.x = 100;
    expect(stationEffectTarget(g, { t: 'sfx', id: 'smelt' })).toBeNull();
  });

  it('keeps time while paused, restores the scale and hides effects when reduced', () => {
    const g = game();
    const image = { setScale: vi.fn(), displayHeight: 64, depth: 100 };
    const sprite = {
      setVisible: vi.fn().mockReturnThis(),
      setPosition: vi.fn().mockReturnThis(),
      setDepth: vi.fn().mockReturnThis(),
      setTint: vi.fn().mockReturnThis(),
      setDisplaySize: vi.fn().mockReturnThis(),
      setAlpha: vi.fn().mockReturnThis(),
    };
    const things = Object.create(Things.prototype) as any;
    things.g = g;
    things.area = g.c.areas.room;
    things.scene = { add: { image: () => sprite } };
    things.objs = new Map();
    things.placed = new Map([[8, { img: image, sx: 1, sy: 1, baseX: 224, baseY: 256 }]]);
    things.stationEffect = { target: { placed: 8, kind: 'table' }, age: 0, area: 'room' };
    things.drawStationEffect(0.2, false);
    expect(things.stationEffect.age).toBe(0.2);
    things.drawStationEffect(0, false);
    expect(things.stationEffect.age).toBe(0.2);
    things.drawStationEffect(0, true);
    expect(things.stationEffect).toBeNull();
    expect(image.setScale).toHaveBeenLastCalledWith(1, 1);
    expect(sprite.setVisible).toHaveBeenLastCalledWith(false);
  });

  it('keeps the puff at a one-shot map chest after its image is removed', () => {
    const g = game();
    const sprite = {
      setVisible: vi.fn().mockReturnThis(),
      setPosition: vi.fn().mockReturnThis(),
      setDepth: vi.fn().mockReturnThis(),
      setTint: vi.fn().mockReturnThis(),
      setDisplaySize: vi.fn().mockReturnThis(),
      setAlpha: vi.fn().mockReturnThis(),
    };
    const things = Object.create(Things.prototype) as any;
    things.g = g;
    things.area = g.c.areas.room;
    things.scene = { add: { image: () => sprite } };
    things.objs = new Map();
    things.placed = new Map();
    things.stationEffect = { target: { map: 0, kind: 'chest' }, age: 0, area: 'room' };
    things.drawStationEffect(0.2, false);
    expect(sprite.setVisible).toHaveBeenCalledWith(true);
    expect(things.stationEffect).not.toBeNull();
  });
});
