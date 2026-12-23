// While saves keep failing a small sign stays on the play screen, and the next save that works takes it away.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const save = vi.hoisted(() => ({ result: false as boolean | null, kept: false, declined: false }));
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: {} }));
vi.mock('../src/game/input.ts', () => ({ touchState: { shown: false } }));
vi.mock('../src/game/save.ts', async (original) => ({
  ...(await original<typeof import('../src/game/save.ts')>()),
  autosave: () => save.result,
  localSaveRetained: () => save.kept,
  saveDeclined: () => save.declined,
}));
const { UI } = await import('../src/game/scenes/UI.ts');

function hud() {
  const sign = { on: false };
  const ui = Object.create(UI.prototype) as any;
  Object.assign(ui, {
    world: { g: {} },
    juice: { event: () => undefined },
    cur: null,
    msgQ: [],
    failedSaves: 0,
    dial: { visible: true },
    saveSign: {
      setVisible: (on: boolean) => {
        sign.on = on;
      },
    },
  });
  const frame = () => {
    ui.drawSaveSign();
    return sign.on;
  };
  const autosave = (result: boolean | null) => {
    save.result = result;
    if (result) Object.assign(save, { kept: true, declined: false });
    ui.onEvent({ t: 'save' });
    return frame();
  };
  return { ui, frame, autosave };
}

beforeEach(() => {
  Object.assign(save, { result: false, kept: false, declined: false });
});

describe('the "Not saving" sign', () => {
  it('stays from the second failure on, with the one short note, and goes at the next good autosave', () => {
    const h = hud();
    expect(h.autosave(false)).toBe(false);
    expect(h.autosave(false)).toBe(true);
    expect(h.autosave(null)).toBe(true);
    expect(h.autosave(false)).toBe(true);
    expect(h.ui.msgQ).toHaveLength(1);
    expect(h.autosave(true)).toBe(false);
  });

  it('goes after a good Save now in the pause menu, and not while the save is still declined', () => {
    const h = hud();
    h.autosave(false);
    Object.assign(save, { kept: true, declined: true });
    expect(h.autosave(false)).toBe(true);
    save.declined = false;
    expect(h.frame()).toBe(false);
  });

  it('hides with the rest of the HUD and comes back with it', () => {
    const h = hud();
    h.autosave(false);
    h.autosave(false);
    h.ui.dial.visible = false;
    expect(h.frame()).toBe(false);
    h.ui.dial.visible = true;
    expect(h.frame()).toBe(true);
  });
});
