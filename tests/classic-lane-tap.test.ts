// Classic's three games of single choices, squares and lanes read an arrow pressed and released between two frames.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AreaStreaming } from '../src/game/world/areaStreaming.ts';

const state = vi.hoisted(() => ({ steps: [] as { mx: number; my: number }[] }));
vi.mock('phaser', () => ({ default: { Scene: class {}, Input: { Keyboard: { KeyCodes: {} } } } }));
vi.mock('../src/core/step.ts', () => ({
  step: (_g: unknown, input: { mx: number; my: number }) => state.steps.push({ mx: input.mx, my: input.my }),
}));
vi.mock('../src/game/audio.ts', () => ({ Sound: { update: () => undefined } }));
vi.mock('../src/game/assetTier.ts', () => ({ assetTierFor: () => ({ ready: true, tier: 'base', generation: 1 }) }));
vi.mock('../src/game/assets.ts', () => ({
  art: { ground: { areas: {} }, chars: { sets: {} }, atlas: { objects: [] } },
  frameFor: vi.fn(),
  worldFrame: vi.fn(),
  hasArt: vi.fn(),
  PLACED_ART: {},
  pumpUploads: vi.fn(),
}));
vi.mock('../src/game/puppet.ts', () => ({ Puppet: class {}, prefersLessMotion: () => false }));

const { World } = await import('../src/game/scenes/World.ts');
const { Keys } = await import('../src/game/input.ts');

const FRAME = 17;

function play(game: string) {
  let down!: (e: { code: string }) => void;
  const keys = new Keys({
    input: {
      keyboard: {
        addKey: () => ({ isDown: false }),
        on: (_event: string, fn: typeof down) => {
          down = fn;
        },
      },
    },
    game: { events: { on: () => undefined } },
  } as never);
  const mini = { game, st: 1 };
  const scene = Object.assign(new World(), {
    g: {
      s: { area: 'cottage', x: 1, y: 2, xmas: false },
      c: { areas: { cottage: { id: 'cottage' } } },
      rt: { mode: 'mini', mini },
      ev: [],
    },
    game: {},
    keys,
    fx: {},
    areaId: 'cottage',
    areaStreaming: new AreaStreaming(),
    sparkle: { update: () => undefined },
    gloss: { update: () => undefined },
    draw: () => undefined,
    prepareNearbyArea: () => undefined,
  }) as unknown as { update(time: number, delta: number): void; menuOpen: boolean };
  return { scene, mini, tap: (code: string) => down({ code }) };
}

beforeEach(() => {
  state.steps.length = 0;
});

describe('a tap shorter than a frame in Classic', () => {
  it.each(['quiz', 'hide', 'minecart'])('moves once in %s', (game) => {
    const { scene, tap } = play(game);
    tap('ArrowRight');
    scene.update(0, FRAME);
    scene.update(0, FRAME);
    expect(state.steps).toEqual([
      { mx: 1, my: 0 },
      { mx: 0, my: 0 },
    ]);
  });

  it('moves up and down only on the squares of hide and seek', () => {
    const squares = play('hide');
    squares.tap('ArrowUp');
    squares.scene.update(0, FRAME);
    expect(state.steps).toEqual([{ mx: 0, my: -1 }]);
    const lanes = play('minecart');
    lanes.tap('ArrowUp');
    lanes.scene.update(0, FRAME);
    expect(state.steps.at(-1)).toEqual({ mx: 0, my: 0 });
  });

  it('forgets a tap made on the instruction card', () => {
    const { scene, mini, tap } = play('quiz');
    mini.st = 0;
    tap('ArrowRight');
    scene.update(0, FRAME);
    mini.st = 1;
    scene.update(0, FRAME);
    expect(state.steps).toEqual([
      { mx: 0, my: 0 },
      { mx: 0, my: 0 },
    ]);
  });
});
