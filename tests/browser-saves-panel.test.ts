// The saved games panel: the question before a copy goes over a game, by keys and by taps, and Keep a copy when the
// browser will not take the save.
import { beforeEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/game/net.ts', () => ({ homeNeedsHelp: () => false, homePrepareReplace: vi.fn() }));
vi.mock('../src/game/audio.ts', () => ({ Sound: { sfx: vi.fn(), volumes: vi.fn() } }));
vi.mock('../src/game/input.ts', () => ({ touchState: { shown: true } }));
vi.mock('../src/game/app.ts', () => ({
  adopt: vi.fn(),
  app: { content: { chars: {} }, personal: { names: {} } },
  keepMute: vi.fn(),
  xmasNow: () => false,
}));
const save = vi.hoisted(() => ({ importSave: vi.fn(), exportSave: vi.fn(), declined: true }));
vi.mock('../src/game/save.ts', () => ({
  currentSlot: () => 1,
  exportSave: save.exportSave,
  hasStoredCopy: () => true,
  importSave: save.importSave,
  saveDeclined: () => save.declined,
  saveNow: () => false,
  slotInfo: () => ({ hero: 'koala', day: 5, shards: 2 }),
}));
vi.mock('../src/game/ui/kit.ts', () => ({ GOLD: 0, INK: '', SOFT: '', W: 1920, icon: vi.fn(), panel: vi.fn() }));

const { SlotsPanel } = await import('../src/game/ui/slots.ts');
type Keys = { x: number; y: number; act: boolean; back: boolean };
type Panel = {
  tap(x: number, y: number): void;
  update(k: Keys): void;
  putBack(n: number): void;
  keep(n: number): void;
  say: ReturnType<typeof vi.fn>;
};

function panel(game: unknown = null): Panel {
  const p = Object.create(SlotsPanel.prototype) as Panel;
  Object.assign(p, {
    done: false,
    sel: 0,
    act: 1,
    asking: false,
    busy: false,
    deleting: false,
    swap: null,
    swapYes: false,
    wait: 0,
    game,
    box: { scene: {} },
    actions: ['Keep a copy', 'Put a copy back', 'Delete'],
    actSpan: [],
    draw: vi.fn(),
    say: vi.fn(),
  });
  return p;
}
const key = (p: Panel, k: Partial<Keys>) => p.update({ x: 0, y: 0, act: false, back: false, ...k });

/** The file has been read and the slot is not empty: the panel's own answer to that. */
function asked(p: Panel): Promise<boolean> {
  let answer!: Promise<boolean>;
  save.importSave.mockImplementationOnce((...args: unknown[]) => {
    const g = newGame(content, { hero: 'koala', seed: 7 });
    g.s.day = 12;
    answer = (args[6] as (text: string) => Promise<boolean>)(serialize(g));
    return new Promise(() => {});
  });
  p.putBack(1);
  return answer;
}

beforeEach(() => {
  save.importSave.mockReset();
  save.exportSave.mockReset();
  save.declined = true;
});

it('shows both games and takes the first Space as No', async () => {
  const p = panel();
  const answer = asked(p);
  const words = p.say.mock.lastCall![0] as string;
  expect(words).toContain('Day 5   2 of 7 shards');
  expect(words).toContain('Day 12   0 of 7 shards');
  key(p, { act: true });
  expect(await answer).toBe(false);
});

it('takes Yes only after she moves to it, and Back as No even then', async () => {
  const p = panel();
  const yes = asked(p);
  key(p, { x: 1 });
  key(p, { act: true });
  expect(await yes).toBe(true);
  const q = panel();
  const no = asked(q);
  key(q, { x: 1 });
  key(q, { act: true, back: true });
  expect(await no).toBe(false);
});

it('answers by taps: the two words, and off the panel for No', async () => {
  for (const [x, y, want] of [
    [1190, 840, true],
    [730, 840, false],
    [100, 500, false],
  ] as const) {
    const p = panel();
    const answer = asked(p);
    // a tap on a game row or on the help line under the words is no answer
    p.tap(960, 500);
    p.tap(1190, 885);
    p.tap(x, y);
    expect(await answer).toBe(want);
  }
});

it('hands over the game in memory when the save is turned down, but not from inside a story scene', () => {
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.cut = null;
  panel(g).keep(1);
  expect(save.exportSave).toHaveBeenCalledExactlyOnceWith(g);
  g.rt.cut = { id: 'x' } as unknown as typeof g.rt.cut;
  panel(g).keep(1);
  save.declined = false;
  g.rt.cut = null;
  panel(g).keep(1);
  expect(save.exportSave).toHaveBeenCalledOnce();
});
