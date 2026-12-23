// A slow picture is left to finish, a dead one is given up, and whoever waits gets an answer either way.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
import { art, loadItems, pumpUploads } from '../src/game/assets.ts';

type Piece = { done: boolean; value?: Uint8Array };
let downloads = 0;
let give: (piece: Piece) => void = () => undefined;

const scene = {
  sys: { game: {} },
  textures: { exists: () => false, addAtlas: () => undefined, get: () => ({ getFrameNames: () => [] }) },
} as never;

/** Ask for the item pages and note the answer when it comes. */
function ask() {
  const answer: { ok?: boolean } = {};
  void loadItems(scene).then((ok) => {
    answer.ok = ok;
  });
  return answer;
}

beforeEach(() => {
  vi.useFakeTimers();
  downloads = 0;
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  vi.stubGlobal('fetch', async (url: string, options: { signal: AbortSignal }) => {
    if (url.endsWith('.json')) return { ok: true, json: async () => ({ meta: { size: { w: 1, h: 1 } }, frames: {} }) };
    downloads++;
    const read = () =>
      new Promise<Piece>((resolve, reject) => {
        give = resolve;
        options.signal.addEventListener('abort', () => reject(new Error('aborted')));
      });
    return { ok: true, headers: new Headers(), body: { getReader: () => ({ read }) } };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('answers after 40 s, keeps a slow download moving and lets the next call join it', async () => {
  art.atlas.items = ['slow-page'];
  const first = ask();
  for (let i = 0; i < 4; i++) {
    await vi.advanceTimersByTimeAsync(15_000);
    if (i === 1) expect(first.ok).toBeUndefined();
    give({ done: false, value: new Uint8Array(1) });
  }
  expect(first.ok).toBe(false);
  const second = ask();
  await vi.advanceTimersByTimeAsync(1000);
  give({ done: true });
  await vi.advanceTimersByTimeAsync(1);
  pumpUploads();
  await vi.advanceTimersByTimeAsync(1);
  expect(second.ok).toBe(true);
  expect(downloads).toBe(1);
});

it('gives up a download that receives nothing and tries once more', async () => {
  art.atlas.items = ['dead-page'];
  const answer = ask();
  await vi.advanceTimersByTimeAsync(19_000);
  expect(downloads).toBe(1);
  await vi.advanceTimersByTimeAsync(2000);
  expect(downloads).toBe(2);
  expect(answer.ok).toBeUndefined();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(answer.ok).toBe(false);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(downloads).toBe(2);
});
