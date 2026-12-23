import { afterEach, describe, expect, it, vi } from 'vitest';
import { AreaStreaming, fallbackMayRelease, type PreparedArea } from '../src/game/world/areaStreaming.ts';

function deferred() {
  let resolve!: (value: boolean) => void;
  const ready = new Promise<boolean>((done) => {
    resolve = done;
  });
  return { handle: { ready, release: vi.fn() } satisfies PreparedArea, resolve };
}

afterEach(() => vi.useRealTimers());

describe('area streaming ownership', () => {
  it('asks again for a failed set under the same key, but not at once', async () => {
    vi.useFakeTimers();
    const stream = new AreaStreaming();
    const failed = deferred();
    const again = deferred();
    const make = vi.fn().mockReturnValueOnce(failed.handle).mockReturnValueOnce(again.handle);
    stream.prepare('door', make);
    stream.prepare('door', make);
    expect(make).toHaveBeenCalledOnce();
    failed.resolve(false);
    await Promise.resolve();
    stream.prepare('door', make);
    expect(make).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(2000);
    stream.prepare('door', make);
    expect(make).toHaveBeenCalledTimes(2);
    expect(failed.handle.release).toHaveBeenCalledOnce();
    again.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('door')).toBe(true);
    stream.destroy();
  });

  it('retains slow destination until it is ready, but bounds fallback after a failure or timeout', async () => {
    const stream = new AreaStreaming();
    const slow = deferred();
    stream.prepare('door', () => slow.handle);
    expect(fallbackMayRelease(stream.result('door'), true, 3999)).toBe(false);
    expect(slow.handle.release).not.toHaveBeenCalled();
    slow.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('door')).toBe(true);
    expect(fallbackMayRelease(false, true, 0)).toBe(true);
    expect(fallbackMayRelease(null, false, 4000)).toBe(true);
    expect(fallbackMayRelease(true, true, 4000)).toBe(false);
    stream.destroy();
  });

  it('keeps a published outgoing or cancelled page until its visible object has rebound', async () => {
    const stream = new AreaStreaming();
    let visible = true;
    const outgoing = deferred();
    const guarded = { ...outgoing.handle, canRelease: () => !visible };
    stream.prepare('outgoing', () => guarded);
    outgoing.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('outgoing')).toBe(true);
    const incoming = deferred();
    stream.prepare('incoming', () => incoming.handle);
    incoming.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('incoming')).toBe(true);
    stream.rendered();
    expect(guarded.release).not.toHaveBeenCalled();
    visible = false;
    stream.rendered();
    expect(guarded.release).toHaveBeenCalledOnce();

    visible = true;
    const speculative = deferred();
    const published = { ...speculative.handle, canRelease: () => !visible };
    stream.prepare('speculative', () => published);
    stream.cancelPending();
    expect(published.release).not.toHaveBeenCalled();
    visible = false;
    stream.rendered();
    expect(published.release).toHaveBeenCalledOnce();
    stream.destroy();
  });

  it('holds the outgoing set until the incoming area has rendered', async () => {
    const stream = new AreaStreaming();
    const cottage = deferred();
    const island = deferred();
    stream.prepare('cottage', () => cottage.handle);
    cottage.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('cottage')).toBe(true);
    stream.prepare('island', () => island.handle);
    expect(stream.adopt('island')).toBe(false);
    island.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('island')).toBe(true);
    expect(cottage.handle.release).not.toHaveBeenCalled();
    stream.rendered();
    expect(cottage.handle.release).toHaveBeenCalledOnce();
    stream.destroy();
    expect(island.handle.release).toHaveBeenCalledOnce();
  });

  it('ignores a late completion after turning away and releases each set once', async () => {
    const stream = new AreaStreaming();
    const first = deferred();
    const second = deferred();
    stream.prepare('door-a', () => first.handle);
    stream.prepare('door-b', () => second.handle);
    expect(first.handle.release).toHaveBeenCalledOnce();
    first.resolve(true);
    second.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('door-a')).toBe(false);
    expect(stream.adopt('door-b')).toBe(true);
    stream.destroy();
    stream.destroy();
    expect(second.handle.release).toHaveBeenCalledOnce();
  });

  it('joins promotion before releasing a speculative owner and allows same-area travel', async () => {
    const stream = new AreaStreaming();
    const events: string[] = [];
    const spec = deferred();
    spec.handle.release.mockImplementation(() => {
      events.push('release');
    });
    stream.prepare('room', () => spec.handle);
    const demand = deferred();
    stream.prepare(
      'room',
      () => {
        events.push('demand');
        return demand.handle;
      },
      true,
    );
    expect(events).toEqual(['demand', 'release']);
    demand.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('room')).toBe(true);
    const another = deferred();
    stream.prepare('room', () => another.handle, true);
    another.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('room')).toBe(true);
    stream.rendered();
    expect(demand.handle.release).toHaveBeenCalledOnce();
    stream.destroy();
  });

  it('keeps the active area when the next set fails or is cancelled', async () => {
    const stream = new AreaStreaming();
    const current = deferred();
    const failed = deferred();
    stream.prepare('current', () => current.handle);
    current.resolve(true);
    await Promise.resolve();
    expect(stream.adopt('current')).toBe(true);
    stream.prepare('failed', () => failed.handle);
    failed.resolve(false);
    await Promise.resolve();
    expect(stream.result('failed')).toBe(false);
    expect(stream.adopt('failed')).toBe(false);
    stream.cancelPending();
    expect(failed.handle.release).toHaveBeenCalledOnce();
    expect(current.handle.release).not.toHaveBeenCalled();
    stream.destroy();
  });
});
