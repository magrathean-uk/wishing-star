import { describe, expect, it, vi } from 'vitest';
import { PortraitPrefetch } from '../src/game/portraitPrefetch.ts';

const fixture = vi.hoisted(() => ({ target: { kind: 'npc', k: 1 } as { kind: string; k?: number } }));
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: {} }));
vi.mock('../src/game/input.ts', () => ({ touchState: { shown: false } }));
vi.mock('../src/core/hero.ts', () => ({ findTarget: vi.fn(() => fixture.target) }));
vi.mock('../src/game/assets.ts', () => ({
  art: { chars: { sets: { rex_xmas: {} } } },
  prefetchPortrait: vi.fn(),
}));
const { UI } = await import('../src/game/scenes/UI.ts');

function makeUi() {
  const cancelled: string[] = [];
  const requested: string[] = [];
  const prefetch = new PortraitPrefetch((id) => {
    requested.push(id);
    return { promise: new Promise<void>(() => undefined), cancel: () => cancelled.push(id) };
  });
  const ui = Object.create(UI.prototype) as any;
  Object.assign(ui, {
    world: {
      g: {
        s: { x: 1, y: 1, area: 'island', dir: 'down', xmas: false },
        rt: {
          mode: 'play',
          paused: false,
          card: null,
          talk: null,
          cut: null,
          npcs: [{ k: 1, id: 'rex', area: 'island' }],
        },
      },
    },
    portraitPrefetch: prefetch,
    portraitHintAge: 0,
    portraitHintX: Number.NaN,
    portraitHintY: Number.NaN,
    portraitHintArea: '',
    portraitHintFacing: '',
    cur: null,
    overlay: null,
  });
  const tick = (seconds: number) => {
    for (let time = 0; time < seconds; time += 0.05) ui.updatePortraitHint(0.05);
  };
  return { ui, tick, requested, cancelled };
}

describe('talk portrait idle lifecycle', () => {
  it('hints only the current actionable speaker, coalesces repeated hints, and cancels on movement and area changes', () => {
    fixture.target = { kind: 'npc', k: 1 };
    const { ui, tick, requested, cancelled } = makeUi();
    tick(0.4);
    expect(requested).toEqual([]);
    tick(0.3);
    expect(requested).toEqual(['rex']);
    tick(1.5);
    expect(requested).toEqual(['rex']);
    ui.g.s.dir = 'left';
    tick(0.05);
    expect(cancelled).toEqual(['rex']);
    ui.g.s.xmas = true;
    tick(0.6);
    expect(requested).toEqual(['rex', 'rex_xmas']);
    ui.g.s.area = 'cottage';
    tick(0.05);
    expect(cancelled).toEqual(['rex', 'rex_xmas']);
  });

  it('cancels on dialogue, overlay, pause and card, then resumes only after quiet play', () => {
    fixture.target = { kind: 'npc', k: 1 };
    const { ui, tick, requested, cancelled } = makeUi();
    for (const modal of ['talk', 'overlay', 'paused', 'card'] as const) {
      tick(0.7);
      const before = requested.length;
      expect(before).toBeGreaterThan(0);
      if (modal === 'overlay') ui.overlay = {};
      else if (modal === 'paused') ui.g.rt.paused = true;
      else ui.g.rt[modal] = {};
      tick(0.05);
      expect(cancelled.length).toBe(before);
      if (modal === 'overlay') ui.overlay = null;
      else if (modal === 'paused') ui.g.rt.paused = false;
      else ui.g.rt[modal] = null;
      tick(0.3);
      expect(requested.length).toBe(before);
    }
  });

  it('replaces a changed target and clears a target which is no longer actionable', () => {
    fixture.target = { kind: 'npc', k: 1 };
    const { ui, tick, requested, cancelled } = makeUi();
    ui.g.rt.npcs.push({ k: 2, id: 'other', area: 'island' });
    tick(0.7);
    fixture.target = { kind: 'npc', k: 2 };
    tick(0.6);
    expect(requested).toEqual(['rex', 'other']);
    expect(cancelled).toEqual(['rex']);
    fixture.target = { kind: 'obj' };
    tick(0.6);
    expect(cancelled).toEqual(['rex', 'other']);
  });

  it('hides the visible portrait when a talk closes', () => {
    const { ui } = makeUi();
    const old = { setVisible: vi.fn(), destroy: vi.fn() };
    Object.assign(ui, {
      portrait: old,
      portraitId: 'rex',
      dlg: { visible: true, setVisible: vi.fn() },
      dlgLine: 'line',
      dlgSpeaker: 'rex',
    });
    ui.drawTalk(0);
    expect(old.setVisible).toHaveBeenCalledWith(false);
    expect(ui.dlgLine).toBe('');
    expect(ui.dlgSpeaker).toBe('');
  });
});
