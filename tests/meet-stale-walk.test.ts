import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: { sfx: vi.fn() } }));
vi.mock('../src/game/input.ts', () => ({ Keys: class {}, touchState: {} }));
vi.mock('../src/game/app.ts', () => ({ app: { content: { chars: {} } } }));
vi.mock('../src/game/puppet.ts', () => ({ prefersLessMotion: () => false, Puppet: class {} }));
vi.mock('../src/core/fun.ts', () => ({
  FUN: {},
  funPose: () => ({ clip: 'ride', sway: 0, lift: 0, ang: 0, alpha: 1 }),
  funThing: () => ({ dx: 0, dy: 0, ang: 0, sy: 1 }),
}));

import { Meet } from '../src/game/meet/Meet.ts';

afterEach(() => vi.restoreAllMocks());

describe('the Meadow balloon action', () => {
  it('offers a bat within the room limits and only animates a confirmed hit', () => {
    const scene = new Meet();
    const kick = vi.fn();
    Object.assign(scene, {
      g: { s: { x: 0, y: 0 }, rt: {} },
      you: 'me',
      ball: { age: 0 },
      ballT0: 0,
      link: { kick },
      fx: { play: vi.fn() },
    });
    const methods = scene as unknown as {
      space(): boolean;
      handle(msg: { t: 'hit'; id: string }): void;
      actClip: string;
    };
    const clock = vi.spyOn(performance, 'now');
    for (const [x, h, age] of [
      [1.6, 2, 450],
      [1.5, 2.1, 450],
      [1.5, 0, 450],
      [1.5, 2, 449],
    ] as const) {
      scene.ballNow = { x, y: 0, h };
      clock.mockReturnValue(age);
      expect(scene.spaceHint()).toBe('');
      expect(methods.space()).toBe(false);
    }
    expect(kick).not.toHaveBeenCalled();
    scene.ballNow = { x: 1.5, y: 0, h: 2 };
    clock.mockReturnValue(450);
    expect(scene.spaceHint()).toBe('meet_hit');
    expect(methods.space()).toBe(true);
    expect(kick).toHaveBeenCalledTimes(1);
    expect(methods.actClip).toBe('idle');
    methods.handle({ t: 'hit', id: 'me' });
    expect(methods.actClip).toBe('swing');
  });
});

describe('the Meadow clubhouse', () => {
  it('answers a look at the door and leaves the path clear when facing away', () => {
    const scene = new Meet();
    const s = { x: 20.5, y: 6.8, dir: 'up' };
    Object.assign(scene, {
      g: { s, rt: {} },
      ball: { age: 0 },
      ballNow: { x: 12, y: 14, h: 1 },
    });
    const methods = scene as unknown as { space(): boolean };
    expect(scene.spaceHint()).toBe('meet_look_clubhouse');
    expect(methods.space()).toBe(true);
    expect(scene.notes).toEqual([{ kind: 'clubhouse' }]);
    s.dir = 'down';
    expect(scene.spaceHint()).toBe('');
    expect(methods.space()).toBe(false);
  });
});

describe('remote meadow walking', () => {
  it('expires a missing walk heartbeat and resumes on a fresh packet without hiding gestures or rides', () => {
    let now = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const play = vi.fn();
    const puppet = { setPos: vi.fn(), lift: vi.fn(), play, update: vi.fn(), setAlpha: vi.fn() };
    const name = { setPosition: vi.fn().mockReturnThis(), setDepth: vi.fn() };
    const other = {
      id: 'friend',
      hero: 'koala',
      puppet,
      name,
      x: 1,
      y: 1,
      tx: 1,
      ty: 1,
      d: 'down',
      c: 'walk',
      posAt: now,
      fun: null as null | { t: number; secs: number; obj: number },
      act: '',
      actT: 0,
      ribbonT: 0,
    };
    const scene = new Meet();
    Object.assign(scene, {
      g: { s: { x: 0, y: 0, hero: 'koala', dir: 'down', xmas: false, opts: {} }, rt: { px: 0, py: 0, clip: 'idle' } },
      puppet,
      myName: name,
      link: { place: vi.fn() },
      others: new Map([['friend', other]]),
      things: { update: vi.fn() },
      fx: { setHero: vi.fn(), update: vi.fn() },
      sky: { begin: vi.fn(), end: vi.fn() },
      ground: { update: vi.fn() },
      cameras: { main: { centerOn: vi.fn() } },
      drawRibbons: vi.fn(),
      drawBubbles: vi.fn(),
      drawBall: vi.fn(),
      funEnded: vi.fn(),
    });
    const methods = scene as unknown as {
      draw: (alpha: number, dt: number) => void;
      handle: (message: unknown) => void;
    };
    const draw = () => {
      play.mockClear();
      methods.draw(0, 0.016);
      return play.mock.calls.at(-1)?.[0];
    };

    expect(draw()).toBe('walk');
    now = 2500;
    expect(draw()).toBe('walk');
    now = 2700;
    expect(draw()).toBe('idle');
    other.act = 'cheer';
    other.actT = 1;
    expect(draw()).toBe('cheer');
    other.fun = { t: 0.5, secs: 5, obj: -1 };
    expect(draw()).toBe('ride');
    expect(other.fun).not.toBeNull();
    other.fun = null;
    other.actT = 0;
    methods.handle({ t: 'pos', p: [['friend', 1, 1, 'down', 'walk']] });
    expect(draw()).toBe('walk');
    now += 1000;
    methods.handle({ t: 'pos', p: [['friend', 1.01, 1, 'down', 'walk']] });
    now += 1000;
    expect(draw()).toBe('walk');
    methods.handle({ t: 'pos', p: [['friend', 1.01, 1, 'down', 'idle']] });
    expect(draw()).toBe('idle');
  });
});
