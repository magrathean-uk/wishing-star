// Package 88 (G's play-test, 28 Nov 2026): two parcels on the Post Office shelf would not open. Every parcel in a room
// opens with Space from the tile below it, gives its reward once, and says what was inside.
import { describe, expect, it } from 'vitest';
import { rebuildArea } from '../src/core/grid.ts';
import { newGame } from '../src/core/state.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import type { Ev, Game, MapObj } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';

const playing = (): Game => {
  const g = newGame(content, { seed: 3, hero: 'ellie' });
  g.rt.mode = 'play';
  g.rt.talk = null;
  g.rt.q = [];
  g.rt.npcs.length = 0;
  return g;
};
const standBelow = (g: Game, area: string, o: MapObj) => {
  g.s.area = area;
  g.s.x = o.x + 0.5;
  g.s.y = o.y + 1.5;
  g.rt.px = g.s.x;
  g.rt.py = g.s.y;
  g.s.dir = 'up';
  rebuildArea(g, area);
};
const press = (g: Game): Ev[] => {
  // the view drains the events each frame; here they are drained after each step
  const seen: Ev[] = [];
  g.ev.length = 0;
  step(g, { ...NO_INPUT, act: true });
  seen.push(...g.ev.splice(0));
  for (let i = 0; i < 30 && g.rt.mode !== 'play'; i++) {
    step(g, NO_INPUT);
    seen.push(...g.ev.splice(0));
  }
  return seen;
};

/** Every placed thing drawn as a parcel, in every area. */
const parcels = (): { area: string; o: MapObj }[] => {
  const out: { area: string; o: MapObj }[] = [];
  for (const area in content.areas)
    for (const o of content.areas[area]!.objects) {
      const t = content.objects[o.type];
      if ((t?.art ?? o.type) === 'parcel') out.push({ area, o });
    }
  return out;
};

describe('parcels open', () => {
  it('the Post Office has the two parcels G saw and its find', () => {
    const post = parcels().filter((p) => p.area === 'post_in');
    expect(post.length).toBe(3);
  });

  it('each parcel opens once from the tile below, with its reward and a line saying what was inside', () => {
    for (const { area, o } of parcels()) {
      const g = playing();
      standBelow(g, area, o);
      const gems = g.s.emeralds;
      const evs = press(g);
      expect(g.s.taken[o.id], `${o.id} taken`).toBe(1);
      expect(g.s.emeralds, `${o.id} reward`).toBeGreaterThan(gems);
      expect(
        evs.some((e) => e.t === 'toast' && e.kind === 'info' && /^(A parcel for you|You found)/.test(e.text)),
        `${o.id} toast`,
      ).toBe(true);
      // once: a second press does not open it again (a parcel beside it may answer instead)
      standBelow(g, area, o);
      const again = press(g);
      expect(
        again.some((e) => e.t === 'act' && e.id === o.id),
        `${o.id} once`,
      ).toBe(false);
    }
  });
});
