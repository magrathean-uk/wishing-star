import { describe, expect, it, vi } from 'vitest';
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

describe('build sites in the classic view', () => {
  /** The real Things over one open build site. Its drawing helpers are left out: nothing else stands in this area. */
  async function openSite() {
    vi.doMock('../src/core/cond.ts', async (original) => ({
      ...(await original<typeof import('../src/core/cond.ts')>()),
      test: () => true,
    }));
    vi.doMock('../src/game/assets.ts', () => ({
      art: { objWhere: {}, ground: { areas: {} }, chars: { sets: {} } },
      frameFor: () => ({ key: '__DEFAULT' }),
      hasArt: () => false,
      loadUiFrame: async () => false,
      PLACED_ART: {},
      worldFrame: () => ({ key: '__DEFAULT' }),
    }));
    vi.doMock('../src/game/photoScenes.ts', () => ({ PHOTO_SCENERY: {} }));
    vi.doMock('../src/game/ui/kit.ts', () => ({ setIcon: () => undefined }));
    vi.doMock('../src/game/puppet.ts', () => ({ Puppet: class {} }));
    vi.doMock('../src/game/denseCanvas.ts', () => ({ generatedCanvas: () => undefined }));
    vi.doMock('../src/game/world/stationEffect.ts', () => ({ stationEffectTarget: () => null }));
    vi.doMock('../src/game/world/roof.ts', () => ({ roofDepth: () => undefined }));
    vi.doMock('../src/game/world/ambient.ts', () => ({
      RoomAmbient: class {
        begin() {}
        end() {}
      },
    }));
    vi.doMock('../src/game/world/vegetation.ts', () => ({
      Vegetation: class {
        setArea() {}
        update() {}
      },
      windStrength: () => 0,
    }));
    const { Things } = await import('../src/game/world/things.ts');

    const pulsing = new Set<object>();
    const outline = () => {
      const shape: Record<string, () => object> = {
        setOrigin: () => shape,
        setDepth: () => shape,
        setStrokeStyle: () => shape,
        destroy: () => shape,
      };
      return shape;
    };
    const scene = {
      add: { rectangle: outline },
      events: { on: () => undefined, once: () => undefined },
      tweens: {
        add: (tween: { targets: object }) => pulsing.add(tween.targets),
        killTweensOf: (targets: object[]) => {
          for (const target of targets) pulsing.delete(target);
        },
      },
    };
    const flags: Record<string, number> = {};
    const rt = { live: {}, worldRev: 0, paused: false };
    const s = { area: 'field', x: 0, y: 0, flags, nodes: {}, placed: [], crops: [], drops: [], photos: {} };
    const things = new Things(scene as never, { c: { objects: {}, items: {} }, s, rt } as never);
    const site = { flag: 'built', rect: { x: 1, y: 1, w: 2, h: 2 } };
    things.setArea({ id: 'field', objects: [], barriers: [], sites: [site] } as never);
    const camera = { worldView: { x: 0, y: 0, right: 640, bottom: 640 } };
    /** One frame after something in the world has changed. */
    const redraw = () => {
      rt.worldRev++;
      things.update(camera as never, 0.016, false, () => undefined);
    };
    return { flags, pulsing, redraw };
  }

  it('keeps one pulse for an open site however often it is drawn again, and none once it is built', async () => {
    const { flags, pulsing, redraw } = await openSite();
    for (let i = 0; i < 4; i++) {
      redraw();
      expect(pulsing.size).toBe(1);
    }
    flags.built = 1;
    redraw();
    expect(pulsing.size).toBe(0);
  });
});
