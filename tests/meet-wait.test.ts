import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: {} }));
vi.mock('../src/game/input.ts', () => ({ Keys: class {}, touchState: {} }));

import { Meet } from '../src/game/meet/Meet.ts';
import { RoomLink } from '../src/game/meet/room.ts';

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
});
