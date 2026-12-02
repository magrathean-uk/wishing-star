import { afterEach, expect, it, vi } from 'vitest';

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, String(value));
    },
  };
}

function delayed(): { promise: Promise<Response>; resolve: (response: Response) => void } {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('does not remember a login which answers after Back', async () => {
  const local = storage();
  const response = delayed();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => response.promise),
  );
  const { login, net } = await import('../src/game/net.ts');
  let alive = true;
  const result = login('test-player', '1234', () => alive);
  alive = false;
  response.resolve(Response.json({ token: 'test-token', device: 'test-device' }));
  expect(await result).toBe('offline');
  expect(net.id).toBe('');
  expect(net.token).toBe('');
  expect(local.length).toBe(0);
});

it('does not clear the session or replace a save after a cancelled sync', async () => {
  const local = storage();
  const response = delayed();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => response.promise),
  );
  const { net } = await import('../src/game/net.ts');
  const { syncPlayer, usePlayer } = await import('../src/game/save.ts');
  net.id = 'test-player';
  net.token = 'test-token';
  usePlayer(net.id);
  local.setItem('ws_pl_test-player', 'local synthetic save');
  let alive = true;
  const result = syncPlayer(() => alive);
  alive = false;
  response.resolve(new Response(null, { status: 401 }));
  expect(await result).toBe('offline');
  expect(net.token).toBe('test-token');
  expect(local.getItem('ws_pl_test-player')).toBe('local synthetic save');
});

it('does not apply personal data which arrives after the login wait ends', async () => {
  const response = delayed();
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal(
    'fetch',
    vi.fn(() => response.promise),
  );
  const { net } = await import('../src/game/net.ts');
  const { app, playerChanged } = await import('../src/game/app.ts');
  net.on = true;
  net.id = 'hero';
  net.token = 'test-token';
  const greeting = app.personal.greeting1;
  let alive = true;
  const result = playerChanged(() => alive);
  alive = false;
  response.resolve(Response.json({ greeting1: 'Synthetic greeting', names: {}, letters: {} }));
  await result;
  expect(app.personal.greeting1).toBe(greeting);
  expect(app.ownWords).toBe(false);
});

it('ignores a late successful sync without overwriting the local save', async () => {
  const local = storage();
  const response = delayed();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => response.promise),
  );
  const { net } = await import('../src/game/net.ts');
  const { syncPlayer, usePlayer } = await import('../src/game/save.ts');
  net.id = 'test-player';
  net.token = 'test-token';
  usePlayer(net.id);
  local.setItem('ws_pl_test-player', 'local synthetic save');
  let alive = true;
  const result = syncPlayer(() => alive);
  alive = false;
  response.resolve(Response.json({ n: 4, save: { day: 4 } }));
  expect(await result).toBe('offline');
  expect(local.getItem('ws_pl_test-player')).toBe('local synthetic save');
});

it('still accepts a timely login and reports a wrong password', async () => {
  const local = storage();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ token: 'test-token' })),
  );
  const { login, net } = await import('../src/game/net.ts');
  expect(await login('test-player', 'wrong')).toBe('wrong');
  expect(await login('test-player', '1234')).toBe('ok');
  expect(net.id).toBe('test-player');
  expect(local.getItem('ws_token')).toBe('test-token');
});

it('keeps a required hosted roster unavailable on a failed or invalid probe, then accepts a valid one', async () => {
  vi.stubEnv('VITE_REQUIRE_PLAYERS', '1');
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(Response.json({ players: [{ id: 1, label: 'Invalid' }, null] }))
      .mockResolvedValueOnce(Response.json({ players: [{ id: 'test-player', label: 'Test player' }] })),
  );
  const { net, playersUnavailable, probe } = await import('../src/game/net.ts');
  await probe();
  expect(playersUnavailable()).toBe(true);
  expect(net.on).toBe(false);
  await probe();
  expect(playersUnavailable()).toBe(true);
  expect(net.on).toBe(false);
  await probe();
  expect(playersUnavailable()).toBe(false);
  expect(net.on).toBe(true);
  expect(net.players).toEqual([{ id: 'test-player', label: 'Test player' }]);
});

it('allows ordinary offline discovery and still recognises a custom players server', async () => {
  vi.stubEnv('VITE_REQUIRE_PLAYERS', '');
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ players: [{ id: 'test-player', label: 'Test player' }] })),
  );
  const { net, playersUnavailable, probe } = await import('../src/game/net.ts');
  await probe();
  expect(playersUnavailable()).toBe(false);
  expect(net.on).toBe(false);
  await probe();
  expect(net.on).toBe(true);
});

it('does not load home personal data or enable home saves when the hosted probe fails', async () => {
  vi.stubEnv('VITE_REQUIRE_PLAYERS', '1');
  vi.stubGlobal('localStorage', storage());
  const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', fetchMock);
  const { loadPersonal } = await import('../src/game/app.ts');
  const { homeCopyOn, playersUnavailable } = await import('../src/game/net.ts');
  await loadPersonal();
  expect(playersUnavailable()).toBe(true);
  expect(homeCopyOn()).toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
