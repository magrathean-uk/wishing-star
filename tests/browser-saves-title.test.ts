// The title: Change player gives an unsent save a moment to go, then asks; and choosing a slot for a new game does not
// change which game Play carries on until that game starts.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const retryUpload = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ status: 'pending', unread: false }));
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/app.ts', () => ({ app: { content: { strings: {} } } }));
vi.mock('../src/game/assets.ts', () => ({}));
vi.mock('../src/game/audio.ts', () => ({ Sound: { sfx: vi.fn() } }));
vi.mock('../src/game/hdBackdrop.ts', () => ({}));
vi.mock('../src/game/input.ts', () => ({ Repeater: class {}, touchState: { shown: false } }));
vi.mock('../src/game/puppet.ts', () => ({}));
vi.mock('../src/game/stageArt.ts', () => ({}));
vi.mock('../src/game/ui/kit.ts', () => ({}));
vi.mock('../src/game/ui/players.ts', () => ({}));
vi.mock('../src/game/ui/slots.ts', () => ({}));
vi.mock('../src/game/meet/index.ts', () => ({}));
vi.mock('../src/game/net.ts', () => ({
  homeFetch: async () => undefined,
  homeSync: {},
  net: { on: false, id: '' },
  onLeave: {},
  retryUpload,
  uploads: {},
}));
vi.mock('../src/game/save.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/game/save.ts')>()),
  playerSaveStatus: () => state.status,
  playerSyncNeedsReconcile: () => state.unread,
}));

const { Title } = await import('../src/game/scenes/Title.ts');
const save = await import('../src/game/save.ts');

type Wait = { alive: boolean };
function title() {
  const wait: Wait = { alive: true };
  const t = Object.create(Title.prototype) as Record<string, unknown>;
  Object.assign(t, {
    beginWait: vi.fn(() => wait),
    endWait: vi.fn(() => {
      wait.alive = false;
    }),
    askNoFirst: vi.fn(),
    signOut: vi.fn(async () => undefined),
    enter: vi.fn(),
    registry: { set: vi.fn() },
    scene: { start: vi.fn() },
  });
  return { t, wait };
}
const change = (t: Record<string, unknown>) => (t.changePlayer as () => Promise<void>).call(t);

beforeEach(() => {
  state.status = 'pending';
  state.unread = false;
  retryUpload.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('signs out at once when every save has arrived', async () => {
  state.status = 'synced';
  const { t } = title();
  await change(t);
  expect(t.signOut).toHaveBeenCalledOnce();
  expect(t.beginWait).not.toHaveBeenCalled();
});

it('sends the last play first, and signs out when it arrives', async () => {
  vi.useFakeTimers();
  const { t } = title();
  const done = change(t);
  expect(retryUpload).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1000);
  expect(t.signOut).not.toHaveBeenCalled();
  state.status = 'synced';
  await vi.advanceTimersByTimeAsync(200);
  await done;
  expect(t.signOut).toHaveBeenCalledOnce();
  expect(t.askNoFirst).not.toHaveBeenCalled();
});

it('asks after five seconds, and signs out only on Yes', async () => {
  vi.useFakeTimers();
  const { t } = title();
  const done = change(t);
  await vi.advanceTimersByTimeAsync(5200);
  await done;
  expect(t.signOut).not.toHaveBeenCalled();
  const answer = vi.mocked(t.askNoFirst as (...args: unknown[]) => void).mock.lastCall![2] as (yes: boolean) => void;
  answer(false);
  expect(t.enter).toHaveBeenCalledWith('menu');
  expect(t.signOut).not.toHaveBeenCalled();
  answer(true);
  expect(t.signOut).toHaveBeenCalledOnce();
});

it('asks without a wait when the server never answered, and does nothing after Back', async () => {
  state.unread = true;
  const { t } = title();
  await change(t);
  expect(t.beginWait).not.toHaveBeenCalled();
  expect(t.askNoFirst).toHaveBeenCalledOnce();
  vi.useFakeTimers();
  state.unread = false;
  const left = title();
  const done = change(left.t);
  left.wait.alive = false;
  await vi.advanceTimersByTimeAsync(6000);
  await done;
  expect(left.t.askNoFirst).not.toHaveBeenCalled();
  expect(left.t.signOut).not.toHaveBeenCalled();
});

it('keeps Play on the last game until a new game starts', async () => {
  const values = new Map([['ws_slot', '1']]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const { t } = title();
  (t.startHeroSelect as (n: number) => void).call(t, 2);
  await vi.waitFor(() => expect((t.scene as { start: unknown }).start).toHaveBeenCalledWith('HeroSelect'));
  expect(save.lastSlot()).toBe(1);
  save.prepareNewSave(2);
  expect(save.lastSlot()).toBe(2);
});
