import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('retries a refused disk write with the same observed revision', async () => {
  const sent: string[] = [];
  let writes = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      if (!init.method)
        return new Response('{"error":"none"}', {
          status: 404,
          headers: { 'content-type': 'application/json', etag: '"empty"' },
        });
      sent.push(new Headers(init.headers).get('If-Match') ?? '');
      writes++;
      return new Response('{}', {
        status: writes === 1 ? 500 : 200,
        headers: { 'content-type': 'application/json', etag: '"saved"' },
      });
    }),
  );
  const { homeFetch, homeSend, homeFlush, homeNeedsHelp, homeCopyPending } = await import('../src/game/net.ts');
  await homeFetch(1);
  homeSend(1, '{"v":3,"day":5}', true);
  expect(homeCopyPending(1)).toBe(true);
  expect(homeCopyPending(2)).toBe(false);
  await vi.waitFor(() => expect(writes).toBe(1));
  expect(homeNeedsHelp(1)).toBe(true);
  homeFlush();
  expect(homeCopyPending(1)).toBe(true);
  await vi.waitFor(() => expect(homeCopyPending(1)).toBe(false));
  expect(writes).toBe(2);
  expect(sent).toEqual(['"empty"', '"empty"']);
  expect(homeNeedsHelp(1)).toBe(false);
});

it('a conflict never rebases a pending save to the newer disk revision', async () => {
  const sent: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      if (!init.method)
        return new Response('{"error":"none"}', {
          status: 404,
          headers: { 'content-type': 'application/json', etag: '"empty"' },
        });
      sent.push(new Headers(init.headers).get('If-Match') ?? '');
      return new Response('{}', { status: 412, headers: { etag: '"someone-else"' } });
    }),
  );
  const { homeFetch, homeSend, homeFlush } = await import('../src/game/net.ts');
  await homeFetch(1);
  homeSend(1, '{"v":3,"day":5}', true);
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  homeSend(1, '{"v":3,"day":6}', true);
  homeFlush();
  await vi.waitFor(() => expect(sent).toHaveLength(2));
  expect(sent).toEqual(['"empty"', '"empty"']);
});
