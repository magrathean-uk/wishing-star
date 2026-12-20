import { describe, expect, it } from 'vitest';
import { stepNpcs, talkNpc } from '../src/core/npcs.ts';
import { enterArea } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { serialize } from '../src/core/save.ts';
import { content } from '../src/data/content.ts';
import { stepPastime } from '../src/core/pastimes.ts';

function square() {
  const g = newGame(content, { hero: 'ellie', seed: 3 });
  g.rt.mode = 'play';
  g.rt.talk = g.rt.cut = null;
  Object.assign(g.s, { day: 22, shards: 7 });
  for (const k in content.chars) g.s.home[k] = 1;
  for (const k in content.quests) g.s.quests[k] = { done: true, n: 0, step: 45 };
  enterArea(g, 'island', 70.5, 55.5, 'down');
  return g;
}
function watch() {
  const g = square();
  const events: string[] = [];
  for (let t = 0; t < 60 * 90; t++) {
    g.rt.tick++;
    stepNpcs(g);
    for (const n of g.rt.npcs) {
      const p = n.pastime;
      if (!p || p.start !== g.rt.tick) continue;
      expect(n.clip).toBe('idle');
      expect(n.path).toBeNull();
      expect(n.mark).not.toBe(2);
      if (p.kind === 'chat') {
        const m = g.rt.npcs.find((o) => o.k === p.partner)!;
        expect(m.pastime?.kind).toBe('listen');
        expect(m.pastime?.partner).toBe(n.k);
        expect(Math.cos(m.pastime!.yaw - p.yaw)).toBeCloseTo(-1);
      }
      if (p.kind === 'tend') {
        const at = g.c.areas[n.area]!.objects[p.object!]!;
        expect(g.rt.live[n.area]![p.object!]).toBeTruthy();
        expect(Math.hypot(n.x - at.x - 0.5, n.y - at.y - 0.5)).toBeLessThan(1.6);
      }
      events.push([p.kind, n.id, p.start].join(' '));
    }
  }
  return events;
}
describe('neighbours between errands', () => {
  it('takes turns chatting and finds nearby objects, with reproducible timing', () => {
    const moments = watch();
    expect(moments).toEqual(watch());
    const kinds = new Set(moments.map((e) => e.split(' ')[0]));
    for (const kind of ['stretch', 'chat', 'listen', 'look', 'tend']) expect(kinds.has(kind), kind).toBe(true);
  });
  it('leaves people and targets alone during scripted moments or near the player', () => {
    const g = square();
    const n = g.rt.npcs.find((n) => n.id === 'teacher')!;
    n.mark = 2;
    n.nextIdle = 0;
    expect(stepPastime(g, n, 65)).toBe(false);
    n.mark = 0;
    expect(stepPastime(g, n, 2)).toBe(false);
    g.rt.mode = 'talk';
    expect(stepPastime(g, n, 65)).toBe(false);
    g.rt.mode = 'play';
    const before = serialize(g);
    expect(stepPastime(g, n, 65)).toBe(true);
    expect(serialize(g)).toBe(before);
    g.s.x = n.x - 1;
    g.s.y = n.y;
    talkNpc(g, n.k);
    g.rt.tick++;
    stepNpcs(g);
    expect(g.rt.talk).toBeTruthy();
    expect(n.pastime).toBeUndefined();
    expect(g.rt.npcs.some((m) => m.pastime?.partner === n.k)).toBe(false);
  });
  it('can stop and look again after the first hello or after someone has picked a flower', () => {
    const g = square();
    const n = g.rt.npcs.find((n) => n.id === 'grandad')!;
    n.talkT = -0.001;
    n.nextIdle = 0;
    expect(stepPastime(g, n, 49)).toBe(true);
    n.pastime = { kind: 'tend', start: 0, duration: 200, yaw: 0, object: 2 };
    g.rt.live.island![2] = 0;
    expect(stepPastime(g, n, 49)).toBe(false);
    expect(n.pastime).toBeUndefined();
  });
});
