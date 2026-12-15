import { describe, expect, it } from 'vitest';
import type { AreaDef, Game } from '../src/core/types.ts';
import { areaPrefetch } from '../src/game/world/areaPrefetch.ts';

function fixture(): Game {
  const area = (id: string): AreaDef =>
    ({
      id,
      w: 12,
      h: 10,
      terrain: Array(10).fill('gggggggggggg'),
      region: Array(10).fill('HHHHHHWWWWWW'),
      objects: [],
      barriers: [],
      doors: [],
    }) as unknown as AreaDef;
  const island = area('island');
  const room = area('room');
  room.region = Array(10).fill('            ');
  return {
    c: { areas: { island, room } },
    s: { area: 'island', x: 3.5, y: 5.5, flags: {} },
    rt: { solid: { island: new Uint8Array(120), room: new Uint8Array(120) } },
    ev: [],
  } as unknown as Game;
}

describe('area prefetch intent', () => {
  it('returns the exact door spawn while approaching, with a stable cancellation key', () => {
    const g = fixture();
    g.c.areas.island!.doors.push({ x: 5, y: 5, to: 'room', tx: 2, ty: 3, dir: 'up' });
    const intent = areaPrefetch(g, { x: 1, y: 0 });
    expect(intent).toMatchObject({
      kind: 'door',
      fromArea: 'island',
      area: 'room',
      x: 2.5,
      y: 3.5,
      dir: 'up',
      door: { x: 5, y: 5 },
    });
    g.s.x += 0.4;
    expect(areaPrefetch(g, { x: 1, y: 0 })?.key).toBe(intent?.key);
    expect(areaPrefetch(g, { x: -1, y: 0 })).toBeNull();
    expect(areaPrefetch(g, { x: 0, y: 0 })).toBeNull();
    g.s.x = 0.1;
    expect(areaPrefetch(g, { x: 1, y: 0 })).toBeNull();
  });

  it('uses door conditions, entry direction and reachable approach tiles', () => {
    const g = fixture();
    const door = { x: 5, y: 5, to: 'room', tx: 2, ty: 3, dir: 'up' as const, if: { flag: 'open' } };
    g.c.areas.island!.doors.push(door);
    g.rt.solid.island![5 * 12 + 6] = 1;
    expect(areaPrefetch(g, { x: 1, y: 0 })).toBeNull();
    g.s.flags.open = 1;
    expect(areaPrefetch(g, { x: 1, y: 0 })?.kind).toBe('door');
    expect(areaPrefetch(g, { x: -1, y: 0 })).toBeNull();
    for (let y = 0; y < 10; y++) g.rt.solid.island![y * 12 + 4] = 1;
    expect(areaPrefetch(g, { x: 1, y: 0 })).toBeNull();
  });

  it('detects a reachable same-area region crossing and cancels at a closed gate', () => {
    const g = fixture();
    g.s.x = 4.5;
    const intent = areaPrefetch(g, { x: 1, y: 0 });
    expect(intent).toMatchObject({ kind: 'region', fromRegion: 'H', region: 'W', area: 'island', x: 6.5 });
    g.s.y += 0.2;
    expect(areaPrefetch(g, { x: 1, y: 0 })?.key).toBe(intent?.key);
    expect(areaPrefetch(g, { x: -1, y: 0 })).toBeNull();
    g.rt.solid.island![5 * 12 + 5] = 1;
    expect(areaPrefetch(g, { x: 1, y: 0 })).toBeNull();
  });

  it('does not predict through a blocked diagonal corner or an unavailable collision grid', () => {
    const g = fixture();
    g.s.x = 5.5;
    g.s.y = 4.5;
    g.rt.solid.island![4 * 12 + 6] = 1;
    expect(areaPrefetch(g, { x: 1, y: 1 })).toBeNull();
    delete g.rt.solid.island;
    expect(areaPrefetch(g, { x: 1, y: 0 })).toBeNull();
  });

  it('changes the region key on crossing and does not mutate game state', () => {
    const g = fixture();
    g.s.x = 4.5;
    const before = JSON.stringify(g.s);
    const first = areaPrefetch(g, { x: 1, y: 0 });
    expect(JSON.stringify(g.s)).toBe(before);
    g.s.x = 6.5;
    const reverse = areaPrefetch(g, { x: -1, y: 0 });
    expect(reverse).toMatchObject({ kind: 'region', fromRegion: 'W', region: 'H' });
    expect(reverse?.key).not.toBe(first?.key);
  });

  it('accepts only valid explicit destinations and distinguishes travel, rail and direct hints', () => {
    const g = fixture();
    for (const kind of ['travel', 'rail', 'direct'] as const) {
      const intent = areaPrefetch(g, { x: 0, y: 0 }, { kind, area: 'room', x: 2.5, y: 3.5, dir: 'down' });
      expect(intent).toMatchObject({ kind, area: 'room', x: 2.5, y: 3.5, dir: 'down' });
    }
    expect(areaPrefetch(g, { x: 1, y: 0 }, { kind: 'direct', area: 'missing', x: 1, y: 1 })).toBeNull();
    expect(areaPrefetch(g, { x: 1, y: 0 }, { kind: 'rail', area: 'room', x: -1, y: 1 })).toBeNull();
    expect(areaPrefetch(g, { x: 1, y: 0 }, { kind: 'travel', area: 'room', x: NaN, y: 1 })).toBeNull();
    g.c.areas.island!.doors.push({ x: 5, y: 5, to: 'room', tx: 20, ty: 3, dir: 'up' });
    expect(areaPrefetch(g, { x: 1, y: 0 })?.kind).not.toBe('door');
  });
});
