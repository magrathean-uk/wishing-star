import { describe, expect, it, vi } from 'vitest';
import { AssetQueue, type AssetRequest } from '../src/game/assetQueue.ts';

type Bitmap = { size: number; id: string };
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}
async function flush() {
  for (let i = 0; i < 40; i++) await Promise.resolve();
}
function asset(key: string, options: Partial<AssetRequest<Bitmap, string>> = {}): AssetRequest<Bitmap, string> {
  return {
    key,
    priority: 'visible',
    reservedBytes: 20,
    decode: async () => ({ size: 20, id: key }),
    bytes: (value) => value.size,
    upload: (value) => value.id,
    dispose: () => undefined,
    ...options,
  };
}

describe('asset request queue', () => {
  it('joins keys, uploads once and keeps independent cancellation', async () => {
    const queue = new AssetQueue<Bitmap, string>(2, 100, 32);
    const decode = vi.fn(async () => ({ size: 20, id: 'shared' }));
    const upload = vi.fn((value: Bitmap) => value.id);
    const first = queue.request(asset('shared', { decode, upload }));
    const second = queue.request(asset('shared', { decode, upload }));
    const cancelled = expect(first.promise).rejects.toThrow('cancelled');
    first.cancel();
    await cancelled;
    await flush();
    expect(decode).toHaveBeenCalledTimes(1);
    expect(queue.stats()).toMatchObject({ ready: 1, reservedBytes: 20 });
    expect(queue.pump()).toEqual({ key: 'shared', bytes: 20, oversized: false });
    expect(await second.promise).toBe('shared');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(queue.stats().reservedBytes).toBe(0);
  });

  it('uses priority for waiting and ready work and allows one upload per pump', async () => {
    const queue = new AssetQueue<Bitmap, string>(1, 100, 10);
    const running = deferred<Bitmap>();
    const first = queue.request(asset('first', { decode: () => running.promise }));
    const visible = queue.request(asset('visible'));
    const blocking = queue.request(asset('blocking', { priority: 'blocking' }));
    running.resolve({ id: 'first', size: 20 });
    await flush();
    expect(queue.stats().ready).toBe(3);
    expect(queue.pump()).toEqual({ key: 'blocking', bytes: 20, oversized: true });
    expect(await blocking.promise).toBe('blocking');
    expect(queue.stats().ready).toBe(2);
    expect(queue.pump()?.key).toBe('first');
    expect(await first.promise).toBe('first');
    expect(queue.pump()?.key).toBe('visible');
    expect(await visible.promise).toBe('visible');
  });

  it('aborts superseded prefetch and holds its reservation until a late decode is disposed', async () => {
    const queue = new AssetQueue<Bitmap, string>(1, 40, 40);
    const pending = deferred<Bitmap>();
    const dispose = vi.fn();
    let signal: AbortSignal | undefined;
    const prefetch = queue.request(
      asset('prefetch', {
        priority: 'prefetch',
        reservedBytes: 40,
        decode: (s) => {
          signal = s;
          return pending.promise;
        },
        dispose,
      }),
    );
    await flush();
    const rejected = expect(prefetch.promise).rejects.toThrow('superseded');
    const required = queue.request(asset('required', { priority: 'blocking', reservedBytes: 40 }));
    await rejected;
    expect(signal?.aborted).toBe(true);
    expect(queue.stats()).toEqual({ active: 1, reservedBytes: 40, queued: 1, ready: 0 });
    pending.resolve({ id: 'discard', size: 40 });
    await flush();
    expect(dispose).toHaveBeenCalledOnce();
    expect(queue.stats()).toMatchObject({ reservedBytes: 40, ready: 1 });
    queue.pump();
    expect(await required.promise).toBe('required');
    expect(queue.stats().reservedBytes).toBe(0);
  });

  it('keeps an active shared decode when only one consumer cancels, and disposes after the last cancels', async () => {
    const queue = new AssetQueue<Bitmap, string>(1, 100, 100);
    const pending = deferred<Bitmap>();
    const dispose = vi.fn();
    const options = { decode: () => pending.promise, dispose };
    const a = queue.request(asset('x', options));
    const b = queue.request(asset('x', options));
    const aRejected = expect(a.promise).rejects.toThrow('cancelled');
    const bRejected = expect(b.promise).rejects.toThrow('cancelled');
    await flush();
    a.cancel();
    expect(queue.stats().reservedBytes).toBe(20);
    b.cancel();
    expect(queue.stats().reservedBytes).toBe(20);
    pending.resolve({ id: 'x', size: 20 });
    await Promise.all([aRejected, bRejected]);
    await flush();
    expect(dispose).toHaveBeenCalledOnce();
    expect(queue.stats().reservedBytes).toBe(0);
    expect(queue.pump()).toBeNull();
  });

  it('rejects over-budget decode, disposes it and retries failures with the same key', async () => {
    const queue = new AssetQueue<Bitmap, string>(1, 40, 40);
    expect(() => queue.request(asset('too-big', { reservedBytes: 41 }))).toThrow('budget');
    const dispose = vi.fn();
    const bad = queue.request(asset('retry', { decode: async () => ({ id: 'bad', size: 21 }), dispose }));
    const rejection = expect(bad.promise).rejects.toThrow('reservation');
    await rejection;
    await flush();
    expect(dispose).toHaveBeenCalledOnce();
    expect(queue.stats().reservedBytes).toBe(0);
    const good = queue.request(asset('retry'));
    await flush();
    queue.pump();
    expect(await good.promise).toBe('retry');
  });

  it('disposes on upload error and permits another request after a decode error', async () => {
    const queue = new AssetQueue<Bitmap, string>(1, 100, 100);
    const failed = queue.request(
      asset('retry', {
        decode: async () => {
          throw new Error('network');
        },
      }),
    );
    await expect(failed.promise).rejects.toThrow('network');
    await flush();
    const dispose = vi.fn();
    const next = queue.request(
      asset('retry', {
        dispose,
        upload: () => {
          throw new Error('upload');
        },
      }),
    );
    const rejection = expect(next.promise).rejects.toThrow('upload');
    await flush();
    queue.pump();
    await rejection;
    expect(dispose).toHaveBeenCalledOnce();
    expect(queue.stats().reservedBytes).toBe(0);
  });
});
