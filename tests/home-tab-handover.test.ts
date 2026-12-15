// Issue 11: when another tab of this browser takes the game over, the disk saves still waiting in the old tab are
// older than the new tab's game and must never land after its saves.
import { afterEach, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('drops the waiting disk saves of an old tab when another tab takes over', async () => {
  const requests: { body?: string; finish: () => void }[] = [];
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: RequestInit = {}) =>
      !init.method
        ? Promise.resolve(
            new Response('{"error":"none"}', {
              status: 404,
              headers: { 'content-type': 'application/json', etag: '"empty"' },
            }),
          )
        : new Promise<Response>((resolve) => {
            requests.push({
              body: init.body as string | undefined,
              finish: () =>
                resolve(
                  new Response('{"ok":true}', { headers: { 'content-type': 'application/json', etag: '"one"' } }),
                ),
            });
          }),
    ),
  );
  let channel: { onmessage: ((e: { data: unknown }) => void) | null } | null = null;
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      constructor() {
        channel = this;
      }
      postMessage(): void {}
    },
  );
  // a hidden tab: it goes back to its title only when it is looked at again
  vi.stubGlobal('document', { title: 'Wishing Star', visibilityState: 'hidden', addEventListener: () => undefined });
  const { homeFetch } = await import('../src/game/net.ts');
  const { saveNow } = await import('../src/game/save.ts');
  await homeFetch(1);
  const game = newGame(content, { hero: 'bluey', seed: 71 });
  game.rt.mode = 'play';
  game.s.day = 6;
  expect(saveNow(game, true)).toBe(true);
  expect(requests.map((r) => JSON.parse(r.body!).day)).toEqual([6]);
  game.s.day = 7;
  expect(saveNow(game, true)).toBe(true);
  channel!.onmessage!({ data: 'mine' });
  requests[0]!.finish();
  await new Promise((r) => setTimeout(r, 20));
  expect(requests.map((r) => JSON.parse(r.body!).day)).toEqual([6]);
});

it('does not seed a home slot when the title could not acquire its Web Lock', async () => {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  };
  const calls: string[] = [];
  let available = true;
  const locks = {
    request: (_name: string, _options: unknown, callback: (lock: Lock | null) => unknown) =>
      Promise.resolve(callback(available ? ({} as Lock) : null)),
  } as unknown as LockManager;
  const document = {
    title: 'Wishing Star',
    visibilityState: 'hidden',
    addEventListener: () => undefined,
  };
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('sessionStorage', {
    getItem: store.getItem,
    setItem: store.setItem,
    removeItem: store.removeItem,
  });
  vi.stubGlobal('navigator', { webdriver: false, locks });
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', { document, addEventListener: () => undefined });
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      postMessage(): void {}
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string | URL, init: RequestInit = {}) => {
      calls.push(`${init.method ?? 'GET'} ${String(input)}`);
      return Promise.resolve(
        init.method
          ? new Response('{"ok":true}', { headers: { 'content-type': 'application/json', etag: '"saved"' } })
          : new Response('{"error":"none"}', {
              status: 404,
              headers: { 'content-type': 'application/json', etag: '"empty"' },
            }),
      );
    }),
  );

  let save = await import('../src/game/save.ts');
  expect(await save.acquireSaveSession(1)).toBe(true);
  save.prepareNewSave(1);
  save.beginSaveWriter(1);
  const game = newGame(content, { hero: 'bluey', seed: 71 });
  game.rt.mode = 'play';
  game.s.day = 6;
  expect(save.saveNow(game, true)).toBe(true);
  expect(store.getItem('ws_save_1')).not.toBeNull();
  save.releaseSaveSession(1);
  await vi.waitFor(() => expect(calls.some((call) => call.startsWith('PUT '))).toBe(true));
  await new Promise((resolve) => setTimeout(resolve, 0));
  calls.length = 0;

  vi.resetModules();
  available = false;
  save = await import('../src/game/save.ts');
  expect(await save.takeBackHome(content)).toBe(0);
  expect(calls, 'an unowned slot is not even checked for seeding').toEqual([]);
  expect(store.getItem('ws_save_1')).not.toBeNull();
});
