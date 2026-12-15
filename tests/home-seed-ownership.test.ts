import { afterEach, expect, it, vi } from 'vitest';
import { serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('does not seed when another tab acquires the slot after the title scan', async () => {
  const original = serialize(newGame(content, { hero: 'bluey', seed: 71 }));
  const values = new Map<string, string>([['ws_save_1', original]]);
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  };
  let requests = 0;
  const locks = {
    request: (_name: string, _options: unknown, callback: (lock: Lock | null) => unknown) => {
      requests++;
      // The first three requests scan the slots. A second tab takes slot 1 before seeding.
      return Promise.resolve(callback(requests === 4 ? null : ({} as Lock)));
    },
  } as unknown as LockManager;
  const calls: { url: string; method: string }[] = [];
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('sessionStorage', store);
  vi.stubGlobal('navigator', { webdriver: false, locks });
  const document = {
    title: 'Wishing Star',
    visibilityState: 'hidden',
    addEventListener: () => undefined,
  };
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', { document, addEventListener: () => undefined });
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      onmessage = null;
      postMessage(): void {}
    },
  );
  vi.stubGlobal('fetch', async (input: string | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), method: init.method ?? 'GET' });
    return new Response('{"error":"none"}', {
      status: 404,
      headers: { 'content-type': 'application/json', etag: '"empty"' },
    });
  });
  const { takeBackHome } = await import('../src/game/save.ts');
  expect(await takeBackHome(content)).toBe(0);
  expect(requests).toBe(6);
  expect(calls.filter((call) => call.url.endsWith('/home/save/1'))).toEqual([
    {
      url: calls.find((call) => call.url.endsWith('/home/save/1'))!.url,
      method: 'GET',
    },
  ]);
  expect(values.get('ws_save_1')).toBe(original);
});
