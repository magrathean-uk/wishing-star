import { EventEmitter } from 'node:events';
import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { installAssetCache } from '../src/game/registerAssetCache.ts';

function fixture(options: { path?: string; secure?: boolean; protocol?: string; supported?: boolean } = {}) {
  const events = new EventEmitter();
  const document = new EventTarget() as Document & { hidden: boolean };
  document.hidden = false;
  const window = new EventTarget() as Window & { location: Location };
  const register = vi.fn().mockResolvedValue({});
  const navigator = options.supported === false ? {} : { serviceWorker: { register } };
  const frames = new Map<number, FrameRequestCallback>();
  const timers = new Map<number, () => void>();
  const idles = new Map<number, IdleRequestCallback>();
  let next = 1;
  let title = false;
  Object.assign(window, {
    location: { protocol: options.protocol ?? 'https:', pathname: options.path ?? '/game/' },
    isSecureContext: options.secure ?? true,
    navigator,
    requestAnimationFrame: (fn: FrameRequestCallback) => {
      const id = next++;
      frames.set(id, fn);
      return id;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    setTimeout: (fn: () => void, ms: number) => {
      expect(ms).toBe(1000);
      const id = next++;
      timers.set(id, fn);
      return id;
    },
    clearTimeout: (id: number) => timers.delete(id),
    requestIdleCallback: (fn: IdleRequestCallback, options: IdleRequestOptions) => {
      expect(options.timeout).toBe(2000);
      const id = next++;
      idles.set(id, fn);
      return id;
    },
    cancelIdleCallback: (id: number) => idles.delete(id),
  });
  const game = { events, scene: { isActive: (name: string) => name === 'Title' && title } } as unknown as Phaser.Game;
  const flushFrame = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((fn) => fn(0));
  };
  const flushTimers = () => {
    const callbacks = [...timers.values()];
    timers.clear();
    callbacks.forEach((fn) => fn());
  };
  const flushIdle = () => {
    const callbacks = [...idles.values()];
    idles.clear();
    callbacks.forEach((fn) => fn({ didTimeout: false, timeRemaining: () => 10 }));
  };
  const drawTitle = () => {
    title = true;
    events.emit('postrender');
  };
  return {
    document,
    window,
    game,
    events,
    register,
    frames,
    timers,
    idles,
    flushFrame,
    flushTimers,
    flushIdle,
    drawTitle,
  };
}

describe('hosted asset cache registration', () => {
  it('registers after the title is rendered, two paint frames, delay and idle', () => {
    const f = fixture();
    installAssetCache(f.game, true, f.window, f.document);
    f.events.emit('postrender');
    expect(f.frames.size).toBe(0);
    f.drawTitle();
    expect(f.register).not.toHaveBeenCalled();
    f.flushFrame();
    f.flushFrame();
    expect(f.register).not.toHaveBeenCalled();
    f.flushTimers();
    expect(f.register).not.toHaveBeenCalled();
    f.flushIdle();
    expect(f.register).toHaveBeenCalledExactlyOnceWith('/game/sw.js', { scope: '/game/' });
    f.events.emit('postrender');
    expect(f.frames.size).toBe(0);
  });

  it.each([
    ['offline build', false, {}],
    ['development route', true, { path: '/' }],
    ['other game path', true, { path: '/game/other' }],
    ['insecure page', true, { secure: false }],
    ['non-HTTPS origin', true, { protocol: 'http:' }],
    ['unsupported browser', true, { supported: false }],
  ])('skips %s', (_label, hosted, options) => {
    const f = fixture(options);
    installAssetCache(f.game, hosted, f.window, f.document);
    f.drawTitle();
    expect(f.frames.size).toBe(0);
    expect(f.register).not.toHaveBeenCalled();
  });

  it('waits for a hidden page and restarts the full delay after hiding', () => {
    const f = fixture();
    f.document.hidden = true;
    installAssetCache(f.game, true, f.window, f.document);
    f.drawTitle();
    expect(f.frames.size).toBe(0);
    f.document.hidden = false;
    f.document.dispatchEvent(new Event('visibilitychange'));
    f.flushFrame();
    f.flushFrame();
    expect(f.timers.size).toBe(1);
    f.document.hidden = true;
    f.document.dispatchEvent(new Event('visibilitychange'));
    expect(f.timers.size).toBe(0);
    f.document.hidden = false;
    f.document.dispatchEvent(new Event('visibilitychange'));
    f.flushFrame();
    f.flushFrame();
    f.flushTimers();
    f.flushIdle();
    expect(f.register).toHaveBeenCalledOnce();
  });

  it.each(['pagehide', 'destroy'])('cancels when the page or game closes on %s', (event) => {
    const f = fixture();
    installAssetCache(f.game, true, f.window, f.document);
    f.drawTitle();
    f.flushFrame();
    f.flushFrame();
    f.flushTimers();
    if (event === 'pagehide') f.window.dispatchEvent(new Event('pagehide'));
    else f.events.emit('destroy');
    expect(f.idles.size).toBe(0);
    f.flushIdle();
    expect(f.register).not.toHaveBeenCalled();
  });

  it('ignores registration failures and cancels when navigation has changed', async () => {
    const failed = fixture();
    failed.register.mockRejectedValue(new Error('storage unavailable'));
    installAssetCache(failed.game, true, failed.window, failed.document);
    failed.drawTitle();
    failed.flushFrame();
    failed.flushFrame();
    failed.flushTimers();
    failed.flushIdle();
    await Promise.resolve();
    expect(failed.register).toHaveBeenCalledOnce();

    const moved = fixture();
    installAssetCache(moved.game, true, moved.window, moved.document);
    moved.drawTitle();
    moved.flushFrame();
    moved.flushFrame();
    moved.flushTimers();
    Object.assign(moved.window.location, { pathname: '/elsewhere' });
    moved.flushIdle();
    expect(moved.register).not.toHaveBeenCalled();
  });
});
