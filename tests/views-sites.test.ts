import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import type { AreaDef } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { Things } from '../src/game/world/things.ts';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: {} }));
vi.mock('../src/game/assets.ts', () => ({
  art: { ground: { areas: {} }, chars: { sets: {} } },
  frameFor: vi.fn(),
  worldFrame: vi.fn(),
  hasArt: () => false,
  PLACED_ART: {},
}));
vi.mock('../src/game/puppet.ts', () => ({ Puppet: class {} }));

it('keeps one pulse for each open build site however often the world changes', () => {
  const site = (flag: string, x: number) => ({ id: flag, flag, rect: { x, y: 4, w: 2, h: 2 }, needs: {} });
  const area = {
    id: 'site_test',
    objects: [],
    region: [],
    barriers: [],
    sites: [site('first_site', 4), site('second_site', 9)],
  } as unknown as AreaDef;
  const g = newGame(content, { seed: 4, hero: 'ellie' });
  g.s.area = area.id;
  g.s.placed = [];
  g.s.drops = [];
  // As in Phaser, a tween lives on when only its target is destroyed.
  let pulses: { targets: unknown }[] = [];
  class Outline {
    setOrigin() {
      return this;
    }
    setDepth() {
      return this;
    }
    setStrokeStyle() {
      return this;
    }
    destroy() {}
  }
  const scene = {
    events: new EventEmitter(),
    add: { rectangle: () => new Outline() },
    textures: { exists: () => false },
    tweens: {
      add: (tween: { targets: unknown }) => pulses.push(tween),
      killTweensOf: (targets: unknown[]) => {
        pulses = pulses.filter((tween) => !targets.includes(tween.targets));
      },
    },
  };
  const things = new Things(scene as unknown as Phaser.Scene, g);
  const camera = { worldView: { x: 0, y: 0, right: 1000, bottom: 1000 } } as Phaser.Cameras.Scene2D.Camera;
  things.setArea(area);
  for (let i = 0; i < 20; i++) {
    g.rt.worldRev++;
    things.update(camera, 0.016, false, () => {});
  }
  expect(pulses).toHaveLength(2);
  g.s.flags.first_site = 1;
  g.rt.worldRev++;
  things.update(camera, 0.016, false, () => {});
  expect(pulses).toHaveLength(1);
});
