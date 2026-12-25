// A class sign-in that an earlier page left behind: the title asks "Is this you?" before it opens that player's game,
// once for each fresh page, and No goes the way of Change player.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

const state = vi.hoisted(() => ({ status: '', unread: false, sync: vi.fn() }));
vi.mock('phaser', () => ({ default: { Scene: class {}, Input: { Keyboard: { KeyCodes: {} } } } }));
vi.mock('../src/game/assets.ts', () => ({ pumpUploads: vi.fn() }));
vi.mock('../src/game/audio.ts', () => ({ Sound: { sfx: vi.fn(), update: vi.fn() } }));
vi.mock('../src/game/hdBackdrop.ts', () => ({}));
vi.mock('../src/game/input.ts', () => ({
  Repeater: class {},
  takeBack: (keys: Set<string>) => keys.delete('Escape'),
  takeDirection: () => 0,
  touchState: { shown: false, device: false },
}));
vi.mock('../src/game/puppet.ts', () => ({}));
vi.mock('../src/game/stageArt.ts', () => ({}));
vi.mock('../src/game/ui/kit.ts', () => ({ W: 1920, H: 1080 }));
vi.mock('../src/game/ui/players.ts', () => ({}));
vi.mock('../src/game/ui/slots.ts', () => ({}));
vi.mock('../src/game/meet/index.ts', () => ({}));
vi.mock('../src/game/save.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/game/save.ts')>()),
  playerSaveStatus: () => state.status,
  playerSyncNeedsReconcile: () => state.unread,
  syncPlayer: state.sync,
}));

const { Title } = await import('../src/game/scenes/Title.ts');
const { loadPersonal } = await import('../src/game/app.ts');
const { logout, net, restoreSession } = await import('../src/game/net.ts');
const save = await import('../src/game/save.ts');

const storage = (values: Map<string, string>) => ({
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => values.set(key, value),
  removeItem: (key: string) => values.delete(key),
});
let local: Map<string, string>;
let tab: Map<string, string>;

beforeEach(() => {
  local = new Map([
    ['ws_player', 'p1'],
    ['ws_token', 'synthetic-session'],
  ]);
  tab = new Map();
  vi.stubGlobal('localStorage', storage(local));
  vi.stubGlobal('sessionStorage', storage(tab));
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('api/players')
      ? Response.json({ players: [{ id: 'p1', label: 'Player 1' }] })
      : Response.json({ ok: true, n: 1 }),
  );
  state.status = '';
  state.unread = false;
  state.sync.mockReset().mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Ask = (line: string, words: string[], then: (yes: boolean) => void, sub: string, yesFirst: boolean) => void;
function title() {
  const wait = { alive: true };
  const ask = vi.fn<Ask>();
  const t = Object.create(Title.prototype) as Record<string, unknown>;
  Object.assign(t, {
    sel: 0,
    askNoFirst: ask,
    beginWait: vi.fn(() => wait),
    endWait: vi.fn(),
    enter: vi.fn(),
    showPicker: vi.fn(),
    signOut: vi.fn(async () => undefined),
  });
  const open = () => (t.openPlayer as () => void).call(t);
  return { t, ask, open };
}

it('asks a fresh page, but not one that Back to title opened, nor after a sign-in', async () => {
  await loadPersonal();
  expect(net.leftOver).toBe(true);
  const g = newGame(content, { hero: 'koala', seed: 7 });
  g.rt.cut = null;
  expect(save.saveToLeave(g)).toBe('saved');
  await loadPersonal();
  expect(net.leftOver).toBe(false);
  // that spoke for one page only
  await loadPersonal();
  expect(net.leftOver).toBe(true);
  restoreSession('p1', 'typed-again');
  expect(net.leftOver).toBe(false);
});

it('shows the name, opens nothing before Yes, and does not ask again', () => {
  vi.useFakeTimers();
  Object.assign(net, { on: true, id: 'p1', token: 'synthetic-session', leftOver: true });
  net.players = [{ id: 'p1', label: 'Player 1' }];
  const { t, ask, open } = title();
  open();
  const [line, , then, sub, yesFirst] = ask.mock.lastCall!;
  expect([line, sub, yesFirst]).toEqual(['Is this you?', 'Player 1', true]);
  expect(state.sync).not.toHaveBeenCalled();
  then(true);
  expect(state.sync).toHaveBeenCalledOnce();
  open();
  expect(ask).toHaveBeenCalledOnce();
  expect(t.signOut).not.toHaveBeenCalled();
});

it('signs out on No, and gives an unsent save its chance first', async () => {
  Object.assign(net, { on: true, id: 'p1', token: 'synthetic-session', leftOver: true });
  const { t, ask, open } = title();
  open();
  ask.mock.lastCall![2](false);
  await vi.waitFor(() => expect(t.signOut).toHaveBeenCalledOnce());
  expect(state.sync).not.toHaveBeenCalled();

  // The server does not answer: the warning of Change player comes, and staying leads back to the question.
  state.status = 'pending';
  state.sync.mockImplementation(async () => {
    state.unread = true;
    return 'offline';
  });
  const later = title();
  later.open();
  later.ask.mock.lastCall![2](false);
  await vi.waitFor(() => expect(later.ask.mock.lastCall![0]).toBe('Change player now?'));
  expect(state.sync).toHaveBeenCalledOnce();
  expect(later.t.signOut).not.toHaveBeenCalled();
  later.ask.mock.lastCall![2](false);
  expect(later.ask.mock.lastCall![0]).toBe('Is this you?');
  expect(later.t.enter).not.toHaveBeenCalled();
});

it('takes the first Space as Yes, and Back only moves to No', () => {
  const answered = vi.fn();
  const t = Object.create(Title.prototype) as Record<string, unknown>;
  const keysDown = new Set<string>();
  Object.assign(t, {
    mode: 'again',
    sel: 0,
    yesFirst: true,
    againThen: answered,
    askBox: null,
    drawAgain: vi.fn(),
    friends: [],
    helpT: { visible: true, setVisible: vi.fn() },
    input: { keyboard: { addKey: () => ({ isDown: false }) } },
    keysDown,
    rx: { step: () => 0 },
    ry: { step: () => 0 },
    t: 0,
  });
  const press = (key: string) => {
    keysDown.add(key);
    (t.update as (time: number, delta: number) => void).call(t, 0, 16);
  };
  press('Escape');
  expect(answered).not.toHaveBeenCalled();
  expect(t.sel).toBe(1);
  press('Space');
  expect(answered).toHaveBeenLastCalledWith(false);
  t.sel = 0;
  press('Space');
  expect(answered).toHaveBeenLastCalledWith(true);
});

it('names no keys on an iPad, even before the first tap', async () => {
  const { touchState } = await import('../src/game/input.ts');
  touchState.device = true;
  const helpT = { visible: true, setVisible: vi.fn() };
  const t = Object.create(Title.prototype) as Record<string, unknown>;
  Object.assign(t, {
    mode: 'again',
    sel: 0,
    askBox: null,
    drawAgain: vi.fn(),
    friends: [],
    helpT,
    input: { keyboard: { addKey: () => ({ isDown: false }) } },
    keysDown: new Set<string>(),
    rx: { step: () => 0 },
    ry: { step: () => 0 },
    t: 0,
  });
  (t.update as (time: number, delta: number) => void).call(t, 0, 16);
  touchState.device = false;
  expect(helpT.setVisible).toHaveBeenCalledWith(false);
});

it('asks again when the page after Back to title opened only the next day', async () => {
  await loadPersonal();
  save.carryOnNext();
  // no network: the browser showed its own error page, and somebody opens the tab again later
  const later = Date.now() + 17 * 3600_000;
  vi.spyOn(Date, 'now').mockReturnValue(later);
  await loadPersonal();
  vi.mocked(Date.now).mockRestore();
  expect(net.leftOver).toBe(true);
});

it('leaves the sign-in of another tab alone when this page signs out', () => {
  Object.assign(net, { on: true, id: 'p1', token: 'synthetic-session', leftOver: true });
  local.set('ws_player', 'p2');
  local.set('ws_token', 'their-session');
  logout();
  expect([net.id, net.token]).toEqual(['', '']);
  expect([local.get('ws_player'), local.get('ws_token')]).toEqual(['p2', 'their-session']);

  restoreSession('p2', 'their-session');
  logout();
  expect(local.has('ws_token')).toBe(false);
});

it('does not take the second tap of a double tap as Back on the wait box', () => {
  const t = Object.create(Title.prototype) as InstanceType<typeof Title> & Record<string, unknown>;
  const keysDown = new Set<string>();
  Object.assign(t, { waiting: { alive: true }, waitSince: performance.now(), keysDown });
  expect(t.selectWaitBackAt(960, 635)).toBe(true);
  expect(keysDown.size).toBe(0);
  Object.assign(t, { waitSince: performance.now() - 1000 });
  expect(t.selectWaitBackAt(960, 635)).toBe(true);
  expect(keysDown.has('Escape')).toBe(true);
});
