import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: { sfx: vi.fn() } }));
vi.mock('../src/game/input.ts', () => ({ Keys: class {}, touchState: {} }));
vi.mock('../src/game/app.ts', () => ({ app: { content: { chars: {} } } }));
vi.mock('../src/game/puppet.ts', () => ({ prefersLessMotion: () => false, Puppet: class {} }));

import { content } from '../src/data/content.ts';
import { Meet } from '../src/game/meet/Meet.ts';
import { visitGame } from '../src/game/meet/visit.ts';

afterEach(() => vi.restoreAllMocks());

function sceneAt(x: number, y: number) {
  const g = visitGame(content, 'bluey', false, x, y);
  g.s.dir = 'up';
  const scene = new Meet() as any;
  const link = { seat: vi.fn(), seatEnd: vi.fn(), seatLive: vi.fn(), kick: vi.fn(), race: vi.fn() };
  Object.assign(scene, { g, link, you: 'me', seatsEnabled: true, things: { pose: vi.fn() } });
  return { scene, g, link };
}

function drawFixture(scene: any, now: number) {
  const puppet = () => ({ setPos: vi.fn(), lift: vi.fn(), play: vi.fn(), update: vi.fn(), setAlpha: vi.fn() });
  const name = () => ({ setPosition: vi.fn().mockReturnThis(), setDepth: vi.fn() });
  const other = {
    id: 'friend',
    hero: 'bluey',
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    d: 'down',
    c: 'idle',
    posAt: now,
    fun: null,
    puppet: puppet(),
    name: name(),
    act: '',
    actT: 0,
    ribbonT: 0,
  };
  scene.others.set(other.id, other);
  Object.assign(scene, {
    puppet: puppet(),
    myName: name(),
    things: { pose: vi.fn(), funBias: () => 0, update: vi.fn() },
    fx: { setHero: vi.fn(), update: vi.fn() },
    sky: { begin: vi.fn(), end: vi.fn() },
    ground: { update: vi.fn() },
    cameras: { main: { centerOn: vi.fn() } },
    drawRibbons: vi.fn(),
    drawBubbles: vi.fn(),
    drawBall: vi.fn(),
  });
  scene.link.place = vi.fn();
  return other;
}

describe('the Meadow race', () => {
  it('starts from the box while friends keep the balloon up', () => {
    const { scene, link } = sceneAt(5, 21);
    scene.ball = {};
    scene.ballNow = { x: 25, y: 15, h: 1 };
    expect(scene.spaceHint()).toBe('meet_race_go');
    expect(scene.space()).toBe(true);
    expect(link.race).toHaveBeenCalledTimes(1);
  });

  it('knows who races, and shows everyone the way when an older room does not say', () => {
    const { scene } = sceneAt(5, 21);
    scene.handle({ t: 'race', phase: 'go', ids: ['friend'] });
    expect(scene.racing).toBe(false);
    scene.handle({ t: 'race', phase: 'go', ids: ['friend', 'me'] });
    expect(scene.racing).toBe(true);
    scene.handle({ t: 'race', phase: 'end', win: null });
    expect(scene.racing).toBe(false);
    scene.handle({ t: 'race', phase: 'go' });
    expect(scene.racing).toBe(true);
  });
});

describe('shared Meadow seats', () => {
  it('waits for a grant, starts the second swing on its authored seat and releases it', () => {
    const { scene, g, link } = sceneAt(5.2, 7.4);
    expect(scene.space()).toBe(true);
    expect(link.seat).toHaveBeenCalledWith(123, 1);
    expect(g.rt.fun).toBeFalsy();
    scene.handle({ t: 'seat', id: 'me', o: 123, n: 1, slot: 1, age: 500 });
    expect(g.rt.fun?.ax).toBe(5);
    expect(g.rt.fun?.friend).toBe(0);
    expect(scene.mySeat.run).toBe(g.rt.fun);
    scene.handle({ t: 'seat-end', id: 'me', o: 123, n: 1 });
    expect(g.rt.fun).toBeFalsy();
  });

  it('refuses delayed grants after movement or timeout and keeps a newer request intact', () => {
    let now = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { scene, g, link } = sceneAt(4.5, 7.4);
    scene.space();
    g.s.x += 0.2;
    scene.handle({ t: 'seat', id: 'me', o: 123, n: 1, slot: 0, age: 0 });
    expect(g.rt.fun).toBeFalsy();
    expect(link.seatEnd).toHaveBeenCalledWith(123, 1);
    scene.space();
    now += 2001;
    scene.handle({ t: 'seat', id: 'me', o: 123, n: 2, slot: 0, age: 0 });
    expect(g.rt.fun).toBeFalsy();
    expect(link.seatEnd).toHaveBeenCalledWith(123, 2);
  });

  it('honours full refusals and leaves old-server and balloon controls intact', () => {
    const { scene, link } = sceneAt(4.5, 7.4);
    scene.space();
    scene.handle({ t: 'seat-no', o: 123, n: 1, full: true });
    expect(scene.pendingSeat).toBeNull();
    expect(scene.notes).toContainEqual({ kind: 'seat-full' });
    scene.seatsEnabled = false;
    expect(scene.space()).toBe(false);
    scene.seatsEnabled = true;
    scene.ball = {};
    scene.ballNow = { x: 25, y: 15, h: 1 };
    expect(scene.space()).toBe(true);
    expect(link.seat).toHaveBeenCalledWith(123, 2);
  });

  it('draws remote riders at their authored seats and retains one phase until the last rider leaves', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { scene } = sceneAt(7.7, 13.6);
    const friend = { id: 'friend', x: 0, y: 0, tx: 0, ty: 0, fun: null };
    scene.others.set('friend', friend);
    scene.handle({ t: 'seat', id: 'friend', o: 126, n: 3, slot: 0, age: 200 });
    expect(friend.fun).toMatchObject({ obj: 126, ax: 7.72, ay: 12.32 });
    expect(scene.seatPhases.get(126)).toBe(800);
    scene.space();
    now += 300;
    scene.handle({ t: 'seat', id: 'me', o: 126, n: 1, slot: 1, age: 500 });
    expect(scene.g.rt.fun.ax).toBe(9.28);
    expect(scene.seatPhases.get(126)).toBe(800);
    scene.handle({ t: 'seat-end', id: 'friend', o: 126, n: 3 });
    expect(scene.seatPhases.get(126)).toBe(800);
    expect(friend.fun).toBeNull();
    scene.handle({ t: 'seat-end', id: 'me', o: 126, n: 1 });
    expect(scene.seatPhases.has(126)).toBe(false);
  });

  it('draws both seesaw riders in opposite motion and positions the board once', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { scene } = sceneAt(7.7, 13.6);
    const other = drawFixture(scene, now);
    scene.handle({ t: 'seat', id: 'friend', o: 126, n: 3, slot: 0, age: 0 });
    scene.space();
    scene.handle({ t: 'seat', id: 'me', o: 126, n: 1, slot: 1, age: 0 });
    now += 375;
    scene.draw(1, 0.016);
    const ownLift = scene.puppet.lift.mock.calls[0][0];
    const friendLift = other.puppet.lift.mock.calls[0][0];
    expect(ownLift).toBeCloseTo(0);
    expect(friendLift).toBeCloseTo(0.32 * 64);
    expect(scene.things.pose).toHaveBeenCalledOnce();
    expect(scene.things.pose).toHaveBeenCalledWith(126, 0, 0, -7, 1);
  });

  it('compresses a shared trampoline and shows the remote swing leap before release', () => {
    vi.spyOn(performance, 'now').mockReturnValue(1100);
    const { scene } = sceneAt(4.5, 7.4);
    const other = drawFixture(scene, 1100);
    scene.handle({ t: 'seat', id: 'friend', o: 124, n: 1, slot: 0, age: 20 });
    scene.draw(1, 0.016);
    expect(scene.things.pose).toHaveBeenCalledWith(124, 0, 0, 0, 0.95);

    scene.handle({ t: 'seat-end', id: 'friend', o: 124, n: 1 });
    scene.handle({ t: 'seat', id: 'friend', o: 123, n: 2, slot: 0, age: 20 });
    scene.handle({ t: 'pos', p: [['friend', 4.04, 7.35, 'down', 'cheer']] });
    scene.draw(1, 0.016);
    expect(other.y).toBeGreaterThan(6.62);
  });
});
