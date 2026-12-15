// Issue 57: in the finale, a tap on the blank margin beside the photo picker keeps it open with her picks; only Back
// (X) skips the photo, and five picks still take it.
import { describe, expect, it } from 'vitest';
import { fakeUi } from './menu-harness.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { skipCut, startCut } from '../src/core/cutscene.ts';
import { load, serialize } from '../src/core/save.ts';
import { finishQuest, place, pollQuests } from '../src/core/quests.ts';
import { NO_INPUT, step } from '../src/core/step.ts';
import { FinaleMenu } from '../src/game/ui/menus/finale.ts';

const { PhotoMenu } = await import('../src/game/ui/menus/misc.ts');

function metGame() {
  const g = newGame(content, { seed: 7, hero: 'ellie' });
  const friends = Object.keys(content.chars)
    .filter((id) => id !== 'ellie' && content.chars[id]!.role === 'walker')
    .slice(0, 8);
  g.s.met = Object.fromEntries(friends.map((id, i) => [id, i + 1]));
  return g;
}

describe('the finale photo picker', () => {
  it('keeps the last step through an interrupted conversation by the tree', () => {
    const g = metGame();
    g.rt.cut = null;
    g.rt.mode = 'talk';
    const p = place(g, 'great_tree')!;
    Object.assign(g.s, { area: p.area, x: p.x + 0.5, y: p.y + 0.5 });
    g.s.quests.finale = { step: g.c.quests.finale!.steps.length - 1, n: 0, done: false };
    pollQuests(g);
    expect(g.s.quests.finale.done).toBe(false);
    const back = load(content, serialize(g));
    back.rt.mode = 'play';
    pollQuests(back);
    expect(back.s.quests.finale!.done).toBe(true);
    expect(back.rt.cut).toBeTruthy();
  });
  it('recovers the handoff, photo choice and credits without replaying the cut', () => {
    const g = metGame();
    g.rt.mode = 'play';
    g.rt.cut = null;
    const earned = g.s.emeralds + 30;
    g.s.quests.finale = { step: g.c.quests.finale!.steps.length - 1, n: 0, done: false };
    finishQuest(g, 'finale');
    startCut(g, 'finale');
    skipCut(g);
    const after = load(content, serialize(g));
    expect(after.s.flags.finalePending).toBe(1);
    const received = after.s.inbox.filter((id) => id === 'dad_finale').length;
    expect(received).toBe(1);
    const view = fakeUi(after);
    const letter = new FinaleMenu(view.ui);
    for (let i = 0; i < 30 && after.s.flags.finalePending === 1; i++) view.step(letter, { act: true });
    expect(after.s.flags.finalePending).toBe(2);
    const choose = load(content, serialize(after));
    const ui = fakeUi(choose);
    const photo = new FinaleMenu(ui.ui);
    ui.step(photo, { back: true });
    // Hide immediately, before another frame can advance the phase.
    expect(choose.s.flags.finalePending).toBe(3);
    const credits = load(content, serialize(choose));
    const resumed = fakeUi(credits);
    const menu = new FinaleMenu(resumed.ui);
    resumed.step(menu, { act: true });
    resumed.step(menu, { act: true });
    expect(menu.done).toBe(true);
    menu.close();
    expect(load(content, serialize(credits)).s.flags.finalePending).toBeUndefined();
    expect(credits.s.inbox.filter((id) => id === 'dad_finale').length).toBeLessThanOrEqual(received);
    finishQuest(credits, 'finale');
    expect(credits.s.emeralds).toBe(earned);
    expect(credits.s.quests.sq_tree_present).toBeDefined();
    after.rt.paused = true;
    step(after, { ...NO_INPUT, cmd: { c: 'photo', friends: Object.keys(after.s.met).slice(0, 5) } });
    const snap = load(content, serialize(after));
    const display = new FinaleMenu(fakeUi(snap).ui);
    expect(Reflect.get(display, 'phase')).toBe('snap');
    expect(snap.s.photos.pictures.great_tree).toEqual(after.s.photos.pictures.great_tree);
  });
  it('a tap on the margin keeps it open, before any pick and after two', () => {
    const g = metGame();
    const { ui, step } = fakeUi(g);
    const m = new PhotoMenu(ui, true);
    expect(m.tap(20, 500)).toBe(true);
    step(m, {});
    expect(m.done).toBe(false);
    step(m, { act: true });
    step(m, { x: 1 });
    step(m, { act: true });
    expect((m as any).picked.size).toBe(2);
    m.tap(1900, 1060);
    step(m, {});
    expect(m.done).toBe(false);
    expect((m as any).picked.size).toBe(2);
  });

  it('Back skips the photo on purpose, and five picks take it', () => {
    const g = metGame();
    const skip = fakeUi(g);
    const a = new PhotoMenu(skip.ui, true);
    skip.step(a, { back: true });
    expect(a.done).toBe(true);
    expect(skip.sent).toEqual([]);

    const take = fakeUi(g);
    const b = new PhotoMenu(take.ui, true);
    for (let i = 0; i < 5; i++) {
      take.step(b, { act: true });
      if (i < 4) take.step(b, { x: 1 });
    }
    expect(b.done).toBe(true);
    expect(take.sent).toEqual([{ c: 'photo', friends: expect.any(Array) }]);
    expect((take.sent[0] as any).friends).toHaveLength(5);
  });

  it('away from the finale, a tap beside the panel still closes it, as in every menu', () => {
    const g = metGame();
    const { ui } = fakeUi(g);
    const m = new PhotoMenu(ui);
    m.tap(20, 500);
    expect(m.done).toBe(true);
  });
});
