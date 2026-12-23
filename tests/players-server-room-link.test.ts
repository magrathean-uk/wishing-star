import { afterEach, expect, it, vi } from 'vitest';
import { RoomLink } from '../src/game/meet/room.ts';

class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 1;
  bufferedAmount = 0;
  sent: string[] = [];
  constructor(_url: URL) {
    FakeSocket.last = this;
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {}
}

afterEach(() => vi.unstubAllGlobals());

it('sends the place just before a hit, however short ago the last one went', () => {
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('location', { href: 'https://example.test/game/' });
  const link = new RoomLink();
  void link.open('koala');
  link.place(1, 5, 'right', 'walk', 1000);
  link.place(1.4, 5, 'right', 'walk', 1050);
  link.kick(1.4, 5, 'right', 'walk');
  expect(FakeSocket.last.sent.map((m) => JSON.parse(m))).toEqual([
    { t: 'mv', x: 1, y: 5, d: 'right', c: 'walk' },
    { t: 'mv', x: 1.4, y: 5, d: 'right', c: 'walk' },
    { t: 'kick' },
  ]);
  link.close();
});

it('sends no old places while the line is stalled, then the newest one', () => {
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('location', { href: 'https://example.test/game/' });
  const link = new RoomLink();
  void link.open('koala');
  const socket = FakeSocket.last;
  const xs = () => socket.sent.map((m) => (JSON.parse(m) as { x: number }).x);
  link.place(1, 5, 'right', 'walk', 1000);
  expect(xs()).toEqual([1]);
  socket.bufferedAmount = 60;
  for (let i = 1; i <= 20; i++) link.place(1 + i / 10, 5, 'right', 'walk', 1000 + i * 100);
  expect(xs()).toEqual([1]);
  socket.bufferedAmount = 0;
  // she has stopped by now: the last place still goes out
  link.place(3, 5, 'right', 'walk', 3016);
  expect(xs()).toEqual([1, 3]);
  link.close();
});
