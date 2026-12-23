import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: { update: vi.fn() } }));
vi.mock('../src/game/input.ts', () => ({ Keys: class {}, touchState: {} }));

import { Meet } from '../src/game/meet/Meet.ts';
import { RoomLink } from '../src/game/meet/room.ts';
import { RETRY_MS, sameMeetSession, scheduleMeetRetry } from '../src/game/meet/retry.ts';

class FakeSocket {
  static OPEN = 1;
  static sockets: FakeSocket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  sent: string[] = [];
  closed = false;
  constructor(_url: URL) {
    FakeSocket.sockets.push(this);
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
}

describe('Meadow connection wait', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.sockets = [];
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('location', { href: 'https://example.test/game/' });
    vi.stubGlobal('localStorage', { getItem: () => null });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('settles a closed wait, ignores late callbacks and does not affect a new visit', async () => {
    const oldLink = new RoomLink();
    const scene = { link: oldLink, hero: '', notes: [], sys: { isActive: () => true } };
    const oldWait = Meet.prototype.connect.call(scene as unknown as Meet, 'koala');
    const oldSocket = FakeSocket.sockets[0]!;
    const lateOpen = oldSocket.onopen!;
    const lateMessage = oldSocket.onmessage!;
    const lateClose = oldSocket.onclose!;
    oldLink.close();
    const newLink = new RoomLink();
    scene.link = newLink;
    const newWait = Meet.prototype.connect.call(scene as unknown as Meet, 'koala');
    const newSocket = FakeSocket.sockets[1]!;
    expect(await oldWait).toBe(false);
    expect(oldSocket.closed).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    lateOpen();
    lateMessage({ data: JSON.stringify({ t: 'welcome' }) });
    lateClose({ code: 4003 });
    expect(oldSocket.sent).toEqual([]);
    expect(oldLink.inbox).toEqual([]);
    expect(oldLink.ended).toBe('closed');
    expect(scene.notes).toEqual([]);
    newSocket.onmessage!({ data: JSON.stringify({ t: 'welcome' }) });
    expect(await newWait).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('preserves timeout, login and replacement outcomes', async () => {
    const timed = new RoomLink();
    const timeout = timed.open('koala');
    vi.advanceTimersByTime(8000);
    expect(await timeout).toBe(false);
    expect(timed.ended).toBe('offline');
    expect(FakeSocket.sockets[0]!.closed).toBe(true);
    for (const [code, reason] of [
      [4003, 'login'],
      [4000, 'replaced'],
    ] as const) {
      const link = new RoomLink();
      const waiting = link.open('koala');
      FakeSocket.sockets.at(-1)!.onclose!({ code });
      expect(await waiting).toBe(false);
      expect(link.ended).toBe(reason);
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits once for a restarting room and cancels stale or abandoned attempts', () => {
    const retry = vi.fn();
    const stale = vi.fn();
    let current = true;
    scheduleMeetRetry(() => current, retry, stale);
    vi.advanceTimersByTime(999);
    expect(retry).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(retry).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10000);
    expect(retry).toHaveBeenCalledTimes(1);
    scheduleMeetRetry(() => current, retry, stale);
    current = false;
    vi.advanceTimersByTime(1000);
    expect(stale).toHaveBeenCalledTimes(1);
    expect(retry).toHaveBeenCalledTimes(1);
    const cancel = scheduleMeetRetry(() => true, retry, stale);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(stale).toHaveBeenCalledTimes(1);
  });

  it('does not reconnect an account or token replaced while waiting', () => {
    const saved = { id: 'p1', token: 'test-token' };
    expect(sameMeetSession('p1', 'test-token', saved, saved, true)).toBe(true);
    expect(sameMeetSession('p1', 'test-token', { id: 'p2', token: 'other' }, saved, true)).toBe(false);
    expect(sameMeetSession('p1', 'test-token', saved, { id: 'p2', token: 'other' }, true)).toBe(false);
    expect(sameMeetSession('p1', 'test-token', saved, { id: null, token: null }, true)).toBe(false);
    expect(sameMeetSession('p1', 'test-token', saved, null, false)).toBe(true);
  });

  it('marks only automatic rejoins in the room hello', async () => {
    const normal = new RoomLink();
    const normalWait = normal.open('koala');
    const first = FakeSocket.sockets.at(-1)!;
    first.onopen!();
    expect(JSON.parse(first.sent[0]!)).not.toHaveProperty('reconnect');
    // the form the room accepts (tools/release/room.js)
    expect(JSON.parse(first.sent[0]!).visit).toMatch(/^[\w-]{16,64}$/);
    expect(new RoomLink().visit).not.toBe(normal.visit);
    normal.close();
    await normalWait;
    const retry = new RoomLink(true, normal.visit);
    const retryWait = retry.open('koala');
    const second = FakeSocket.sockets.at(-1)!;
    second.onopen!();
    expect(JSON.parse(second.sent[0]!)).toMatchObject({ reconnect: true, visit: normal.visit });
    retry.close();
    await retryWait;
  });

  /** A scene in the meadow with nothing to draw: update() reads the line and stops there. */
  function scene(link: RoomLink, more: object = {}) {
    const restart = vi.fn();
    const meet = new Meet() as any;
    const plugin = { restart, stop: vi.fn(), start: vi.fn() };
    Object.assign(meet, { link, hero: 'koala', sys: { isActive: () => true }, scene: plugin, ...more });
    return { meet, restart };
  }

  it('waits longer before each try and says so only after the last one', async () => {
    expect(RETRY_MS).toEqual([1000, 3000, 6000]);
    const link = new RoomLink(true);
    const { meet, restart } = scene(link, { rejoining: true, tries: 1 });
    const second = meet.connect('koala');
    FakeSocket.sockets.at(-1)!.onclose!({ code: 1006 });
    expect(await second).toBe(false);
    expect(meet.notes).toEqual([]);
    vi.advanceTimersByTime(2999);
    expect(restart).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(restart).toHaveBeenCalledWith({
      hero: 'koala',
      reconnect: true,
      tries: 2,
      visit: link.visit,
      remembered: false,
    });

    const last = scene(new RoomLink(true), { rejoining: true, tries: 3 });
    const third = last.meet.connect('koala');
    FakeSocket.sockets.at(-1)!.onclose!({ code: 1006 });
    expect(await third).toBe(false);
    expect(last.meet.notes).toEqual([{ kind: 'offline' }]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('names a second screen as the reason, but not when an older room met the dead line of this player', async () => {
    for (const [knowsVisits, kind] of [
      [true, 'replaced'],
      [false, 'offline'],
    ] as const) {
      const { meet } = scene(new RoomLink(true), { rejoining: true, knowsVisits });
      const wait = meet.connect('koala');
      FakeSocket.sockets.at(-1)!.onclose!({ code: 4000 });
      expect(await wait).toBe(false);
      expect(meet.notes).toEqual([{ kind }]);
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it('drops a line that is quiet for 5 seconds of drawn frames, and never for a page that was away', () => {
    const link = new RoomLink();
    // the chat line or the menu is open: the game comes back all the same
    const { meet, restart } = scene(link, { g: { rt: {} }, knowsVisits: true, frozen: true });
    const frames = (n: number, delta = 100) => {
      for (let i = 0; i < n; i++) meet.update(0, delta);
    };
    frames(49);
    link.inbox.push({ t: 'emo', id: 'friend' });
    frames(1);
    frames(1, 60000);
    frames(48);
    expect(link.ended).toBeNull();
    frames(1);
    expect(link.ended).toBe('closed');
    expect(meet.notes).toEqual([{ kind: 'rejoin' }]);
    expect(meet.rejoining).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(restart).toHaveBeenCalledWith({
      hero: 'koala',
      reconnect: true,
      tries: 1,
      visit: link.visit,
      remembered: false,
    });

    const older = new RoomLink();
    const old = scene(older, { g: { rt: {} } }).meet;
    for (let i = 0; i < 200; i++) old.update(0, 100);
    expect(older.ended).toBeNull();
  });

  it('stops the later tries too when the player signed out in another tab', () => {
    // the browser remembered the login when the line broke, and remembers none by the second try
    const { meet, restart } = scene(new RoomLink(true), { rejoining: true, tries: 1, remembered: true });
    meet.link.ended = 'offline';
    expect(meet.rejoin()).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(restart).not.toHaveBeenCalled();
    expect(meet.notes).toEqual([{ kind: 'replaced' }]);
  });

  it('stops trying at once when the player leaves', () => {
    const waiting = scene(new RoomLink(), { g: { rt: {} } });
    waiting.meet.link.ended = 'closed';
    waiting.meet.update(0, 16);
    expect(vi.getTimerCount()).toBe(1);
    waiting.meet.leave();
    expect(vi.getTimerCount()).toBe(0);
    // a frame may still come before the title does
    const playing = scene(new RoomLink(), { g: { rt: {} } });
    playing.meet.leave();
    playing.meet.update(0, 16);
    expect(playing.meet.notes).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
