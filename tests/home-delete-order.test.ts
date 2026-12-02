import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}
const json = (body: string, revision: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json', etag: revision } });

it('uses the observed revision so a late older writer cannot replace a newer disk copy', async () => {
  let disk = '{"v":3,"day":1}';
  let revision = '"one"';
  const sent: string[] = [];
  vi.stubGlobal('localStorage', storage({ ws_save_1: disk }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      if (!init.method || init.method === 'GET') return json(disk, revision);
      const match = new Headers(init.headers).get('If-Match') ?? '';
      sent.push(match);
      if (match !== revision) return json('{}', revision, 412);
      disk = String(init.body);
      revision = '"two"';
      return json('{}', revision);
    }),
  );
  const { homeFetch, homeSend, homeNeedsHelp } = await import('../src/game/net.ts');
  await homeFetch(1);
  revision = '"newer"';
  disk = '{"v":3,"day":9}';
  homeSend(1, '{"v":3,"day":2}', true);
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toEqual(['"one"']);
  expect(disk).toBe('{"v":3,"day":9}');
  expect(homeNeedsHelp(1)).toBe(true);
});

it('drops a pending old writer after handover even when its response arrives late', async () => {
  const store = storage({ ws_save_1: '{"v":3}' });
  vi.stubGlobal('localStorage', store);
  let finish!: (response: Response) => void;
  const requests: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: RequestInit = {}) => {
      if (!init.method) return Promise.resolve(json('{"v":3}', '"one"'));
      requests.push(String(init.body));
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    }),
  );
  const { homeFetch, homeSend, homeDrop } = await import('../src/game/net.ts');
  await homeFetch(1);
  homeSend(1, '{"v":3,"day":1}', true);
  homeSend(1, '{"v":3,"day":2}', true);
  homeDrop();
  finish(json('{}', '"old-response"'));
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(requests).toEqual(['{"v":3,"day":1}']);
  expect(store.getItem('ws_home_revision_1')).toBeNull();
});

it('keeps local progress when a deletion conflicts', async () => {
  const store = storage({ ws_save_1: '{"v":3,"day":5}' });
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      if (!init.method) return json('{"v":3,"day":5}', '"one"');
      return json('{}', '"newer"', 412);
    }),
  );
  const { homeFetch } = await import('../src/game/net.ts');
  const { deleteSlot } = await import('../src/game/save.ts');
  await homeFetch(1);
  expect(await deleteSlot(1)).toBe(false);
  expect(store.getItem('ws_save_1')).toBe('{"v":3,"day":5}');
});

it('does not seed an older local save over a tombstone', async () => {
  const store = storage({ ws_save_1: '{"v":3,"day":5}' });
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => json('{"error":"none"}', '"deleted"', 404)),
  );
  const { homeFetch, homeNeedsHelp } = await import('../src/game/net.ts');
  expect(await homeFetch(1)).toBeUndefined();
  expect(homeNeedsHelp(1)).toBe(true);
});

it('does not trust a saved revision beside a divergent local copy after a quota failure', async () => {
  const store = storage({ ws_save_1: '{"v":3,"day":1}', ws_home_revision_1: '"two"' });
  vi.stubGlobal('localStorage', store);
  const writes: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      if (!init.method) return json('{"v":3,"day":2}', '"two"');
      writes.push(String(init.body));
      return json('{}', '"three"');
    }),
  );
  const { homeFetch, homeSend, homeNeedsHelp } = await import('../src/game/net.ts');
  await homeFetch(1);
  homeSend(1, '{"v":3,"day":1}', true);
  expect(writes).toEqual([]);
  expect(homeNeedsHelp(1)).toBe(true);
});

it('deletes a confirmed disk slot and then removes only the unchanged local copy', async () => {
  const store = storage({ ws_save_1: '{"v":3,"day":5}' });
  vi.stubGlobal('localStorage', store);
  const requests: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      if (!init.method) return json('{"v":3,"day":5}', '"one"');
      requests.push(new Headers(init.headers).get('If-Match') ?? '');
      return json('{}', '"deleted"');
    }),
  );
  const { homeFetch } = await import('../src/game/net.ts');
  const { deleteSlot } = await import('../src/game/save.ts');
  await homeFetch(1);
  expect(await deleteSlot(1)).toBe(true);
  expect(requests).toEqual(['"one"']);
  expect(store.getItem('ws_save_1')).toBeNull();
  expect(store.getItem('ws_home_revision_1')).toBeNull();
});

it('does not persist an explicitly observed replacement revision before the user writes', async () => {
  const store = storage({ ws_save_1: '{"v":3,"day":5}', ws_home_revision_1: '"one"' });
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => json('{"v":3,"day":8}', '"other"')),
  );
  const { homePrepareReplace } = await import('../src/game/net.ts');
  expect(await homePrepareReplace(1)).toBe(true);
  expect(store.getItem('ws_home_revision_1')).toBe('"one"');
});

it('does not grant a new write revision when an import is cancelled during the disk read', async () => {
  let finish!: (response: Response) => void;
  let wanted = true;
  const sent: (string | null)[] = [];
  const { homePrepareReplace, homeSend } = await import('../src/game/net.ts');
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: RequestInit = {}) => {
      if (!init.method)
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      sent.push(new Headers(init.headers).get('If-Match'));
      return Promise.resolve(json('{}', '"unexpected"'));
    }),
  );
  const preparation = homePrepareReplace(1, () => wanted);
  wanted = false;
  finish(json('{"v":3,"day":8}', '"newer"'));
  expect(await preparation).toBe(false);
  homeSend(1, '{"v":3,"day":5}', true);
  expect(sent).toEqual([]);
});

it('cannot overwrite a disk save when the browser cannot restore it locally', async () => {
  const { serialize } = await import('../src/core/save.ts');
  const { newGame } = await import('../src/core/state.ts');
  const { content } = await import('../src/data/content.ts');
  const disk = serialize(newGame(content, { hero: 'ellie', seed: 7 }));
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: () => undefined,
  });
  const writes: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      if (init.method === 'PUT') {
        writes.push(String(init.body));
        return json('{}', '"new"');
      }
      return url.endsWith('/1') ? json(disk, '"existing"') : json('{"error":"none"}', '"empty"', 404);
    }),
  );
  const { takeBackHome } = await import('../src/game/save.ts');
  const { homeSend, homeNeedsHelp } = await import('../src/game/net.ts');
  expect(await takeBackHome(content)).toBe(0);
  homeSend(1, '{"v":3,"day":1}', true);
  expect(writes).toEqual([]);
  expect(homeNeedsHelp(1)).toBe(true);
});

it('authorises the restored copy only after the browser has stored it successfully', async () => {
  const { serialize } = await import('../src/core/save.ts');
  const { newGame } = await import('../src/core/state.ts');
  const { content } = await import('../src/data/content.ts');
  const disk = serialize(newGame(content, { hero: 'ellie', seed: 7 }));
  const store = storage();
  vi.stubGlobal('localStorage', store);
  const writes: (string | null)[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      if (init.method === 'PUT') {
        writes.push(new Headers(init.headers).get('If-Match'));
        return json('{}', '"new"');
      }
      return url.endsWith('/1') ? json(disk, '"existing"') : json('{"error":"none"}', '"empty"', 404);
    }),
  );
  const { takeBackHome } = await import('../src/game/save.ts');
  const { homeSend, homeNeedsHelp } = await import('../src/game/net.ts');
  expect(await takeBackHome(content)).toBe(1);
  expect(store.getItem('ws_save_1')).toBe(disk);
  expect(homeNeedsHelp(1)).toBe(false);
  homeSend(1, '{"v":3,"day":2}', true);
  await vi.waitFor(() => expect(writes).toEqual(['"existing"']));
});
