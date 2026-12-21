import { describe, expect, it, vi } from 'vitest';
import { count } from '../src/core/cond.ts';
import { rebuildArea } from '../src/core/grid.ts';
import { findTarget } from '../src/core/hero.ts';
import { load, serialize } from '../src/core/save.ts';
import { joinAt } from '../src/core/spots.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { content } from '../src/data/content.ts';
import { Walk, clickAt } from '../src/game/three/walk.ts';

const repair = content.quests.ch6!.steps.findIndex((st) => st.t === 'site' && st.site === 'cart_track');

function mine(area = 'mine2', x = 24, y = 20.33) {
  const g = newGame(content, { hero: 'ellie', seed: 71 });
  Object.assign(g.s, {
    area,
    x,
    y,
    tracked: 'ch6',
    shards: 5,
    dir: 'left',
    quests: { ch6: { step: repair, done: false, n: 0, day: 1 } },
  });
  Object.assign(g.rt, { mode: 'play', cut: null, talk: null, q: [], spawnT: 1e6, mobs: [], beasts: [], npcs: [] });
  g.s.bag.fill(null);
  g.s.bag[0] = { id: 'stick', n: 27 };
  g.s.bag[11] = { id: 'cobblestone', n: 21 };
  rebuildArea(g, area);
  return g;
}
describe('repair from the bag', () => {
  it('offers Fix at the unbroken end, gap and star, then Ride on the next press', () => {
    const g = mine();
    const hot = g.s.hot;
    for (const [x, y] of [
      [23, 20.1],
      [24.55, 21.5],
      [24, 20.33],
      [25.4, 19.5],
    ] as const) {
      Object.assign(g.s, { x, y });
      expect(joinAt(g)).toBeNull();
      for (const dir of ['up', 'right', 'down', 'left'] as const) {
        g.s.dir = dir;
        expect(findTarget(g)).toMatchObject({ kind: 'site', hint: 'fix', site: { id: 'cart_track' } });
      }
    }
    Object.assign(g.s, { x: 24, y: 20.33 });
    step(g, { ...NO_INPUT, act: true });
    expect(count(g, 'cobblestone')).toBe(15);
    expect(g.s.hot).toEqual(hot);
    expect(g.s.flags.site_cart_track).toBe(1);
    expect(g.s.quests.ch6!.step).toBe(repair + 1);
    expect(g.rt.mini).toBeFalsy();
    expect(findTarget(g).hint).toBe('minecart');
    step(g, { ...NO_INPUT, hold: true });
    expect(g.rt.mini).toBeFalsy();
    step(g, { ...NO_INPUT, act: true });
    expect(g.rt.mini?.game).toBe('minecart');
    expect(count(g, 'cobblestone')).toBe(15);
  });
  it('keeps the repair together on disk even if she boards straight after a recent save', async () => {
    vi.resetModules();
    const files = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => files.get(key) ?? null,
      setItem: (key: string, value: string) => files.set(key, value),
      removeItem: (key: string) => files.delete(key),
    });
    const now = vi.spyOn(performance, 'now').mockReturnValue(100000);
    try {
      const { saveNow, autosave } = await import('../src/game/save.ts');
      const g = mine();
      expect(saveNow(g)).toBe(true);
      g.ev.length = 0;
      step(g, { ...NO_INPUT, act: true });
      const saves = g.ev.filter((e) => e.t === 'save');
      expect(saves).toEqual([{ t: 'save', site: true }]);
      expect(autosave(g)).toBeNull();
      expect(autosave(g, saves[0]!.site)).toBe(true);
      const raw = files.get('ws_save_1')!;
      const resumed = JSON.parse(raw);
      expect(resumed.bag[11].n).toBe(15);
      expect(resumed.flags.site_cart_track).toBe(1);
      expect(resumed.quests.ch6.step).toBe(repair + 1);
      step(g, { ...NO_INPUT, act: true });
      expect(g.rt.mode).toBe('mini');
      expect(autosave(g, true)).toBeNull();
      g.rt.mode = 'talk';
      expect(autosave(g, true)).toBeNull();
      expect(files.get('ws_save_1')).toBe(raw);
    } finally {
      now.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('lets her mine the rock at the edge of the marker when she needs more stone', () => {
    const g = mine('mine2', 24.5, 21.5);
    g.s.pouch.iron_pick = 1;
    g.s.bag[11] = null;
    const walk = new Walk();
    const dest = clickAt(g, { x: 24.5, y: 17.5 })!;
    expect(dest).toMatchObject({ kind: 'object', id: 'm_rock_1' });
    expect(walk.request(g, dest)).toBe(true);
    let hit = false;
    for (let i = 0; i < 150 && (walk.aim || g.rt.swingT > 0); i++) {
      const input = { ...NO_INPUT };
      walk.step(g, input);
      if (input.act) expect(findTarget(g)).toMatchObject({ kind: 'obj', hint: 'mine', obj: { id: 'm_rock_1' } });
      step(g, input);
      hit ||= g.ev.some((e) => e.t === 'fx' && e.id === 'hit');
    }
    expect(hit).toBe(true);
    expect(g.s.flags.site_cart_track).toBeFalsy();
    expect(g.rt.mini).toBeFalsy();
    g.s.bag[11] = { id: 'cobblestone', n: 6 };
    expect(findTarget(g).hint).toBe('fix');
  });

  it('leaves incomplete supplies in place and asks for the shortfall', () => {
    const g = mine();
    g.s.bag[11]!.n = 4;
    expect(findTarget(g).hint).toBe('needs');
    step(g, { ...NO_INPUT, act: true });
    expect(g.ev).toContainEqual({ t: 'open', ui: 'site', arg: 'cart_track' });
    expect(count(g, 'cobblestone')).toBe(4);
    expect(g.s.flags.site_cart_track).toBeFalsy();
    expect(g.rt.mini).toBeFalsy();
  });
  it.each([
    [23.5, 19.5],
    [24.5, 20.5],
    [24.5, 21.5],
  ])('a tap on %s, %s walks over and repairs once', (x, y) => {
    const g = mine('mine2', 21.5, 20.5);
    const walk = new Walk();
    const dest = clickAt(g, { x, y })!;
    expect(dest).toMatchObject({ kind: 'site', id: 'cart_track' });
    expect(walk.request(g, dest)).toBe(true);
    for (let i = 0; i < 150 && walk.aim; i++) {
      const input = { ...NO_INPUT };
      walk.step(g, input);
      step(g, input);
    }
    expect(g.s.flags.site_cart_track).toBe(1);
    expect(count(g, 'cobblestone')).toBe(15);
    expect(g.rt.mini).toBeFalsy();
    expect(findTarget(g).hint).toBe('minecart');
  });
  it.each(['cart_done', 'minecart'])('restores the missing rails when an old save already records %s', (flag) => {
    const g = mine();
    g.s.flags[flag] = 1;
    g.s.quests.ch6!.step = repair + 2;
    const h = load(content, serialize(g));
    expect(h.s.flags.site_cart_track).toBe(1);
    expect(h.s.flags.cart_done).toBe(1);
    expect(findTarget(h).hint).toBe('minecart');
    // The door below the track checks cart_done. Replaying the game cannot
    // set it once her quest has moved on to the next floor.
    Object.assign(h.s, { x: 38.5, y: 22.5 });
    for (let i = 0; i < 16 && h.s.area === 'mine2'; i++) step(h, { ...NO_INPUT, my: 1 });
    expect(h.s.area).toBe('mine3');
    expect(count(h, 'cobblestone')).toBe(21);
    expect(h.s.quests.ch6!.step).toBe(repair + 2);
  });
  it('leaves the gap as it was for a player who still needs to repair it', () => {
    const g = mine();
    const h = load(content, serialize(g));
    expect(h.s.flags.site_cart_track).toBeFalsy();
    expect(count(h, 'cobblestone')).toBe(21);
    expect(findTarget(h).hint).toBe('fix');
  });
  it('checks that the same job is still in reach when confirming from the bag', () => {
    const g = mine();
    const cmd = { c: 'site', id: 'cart_track' } as const;
    g.rt.paused = true;
    step(g, { ...NO_INPUT, cmd: { ...cmd, id: 'mill' } });
    expect(count(g, 'cobblestone')).toBe(21);
    g.s.x += 4;
    step(g, { ...NO_INPUT, cmd });
    expect(count(g, 'cobblestone')).toBe(21);
    g.s.x -= 4;
    g.s.bag[11]!.n = 4;
    step(g, { ...NO_INPUT, cmd });
    expect(count(g, 'cobblestone')).toBe(4);
    expect(g.ev.some((e) => e.t === 'open')).toBe(false);
    g.s.pouch.cobblestone = 17;
    step(g, { ...NO_INPUT, cmd });
    step(g, { ...NO_INPUT, cmd });
    expect(count(g, 'cobblestone')).toBe(15);
    expect(g.s.flags.site_cart_track).toBe(1);
    expect(g.s.quests.ch6!.step).toBe(repair + 1);
    expect(g.rt.mini).toBeFalsy();
    expect(g.ev.filter((e) => e.t === 'save' && e.site)).toHaveLength(1);
  });
  it('a shuttle has no Ride prompt before the link is restored', () => {
    const g = mine('mine1', 24.5, 16.5);
    g.s.dir = 'up';
    expect(findTarget(g)).toMatchObject({ kind: 'obj', obj: { id: 'cart_l1' }, hint: 'look' });
    step(g, { ...NO_INPUT, act: true });
    expect(g.ev.some((e) => e.t === 'open' && e.ui === 'travel')).toBe(false);
    g.s.flags.minecart = 1;
    expect(findTarget(g).hint).toBe('minecart');
  });
});
