import type Phaser from 'phaser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASSET_TIER_PROMOTION_MS, assetTierFor, AssetTierController } from '../src/game/assetTier.ts';
import { installDisplay } from '../src/game/display.ts';

describe('asset tier', () => {
  it('uses applied buffer heights and keeps generation stable within a tier', () => {
    const state = new AssetTierController();
    expect(state.snapshot).toMatchObject({ tier: 'base', generation: 0, ready: false });
    state.applied(1920, 1080);
    expect(state.snapshot).toMatchObject({ tier: 'base', generation: 1, ready: true, width: 1920, height: 1080 });
    state.applied(2200, 1439);
    state.advance(200);
    expect(state.snapshot).toMatchObject({ tier: 'base', generation: 1, height: 1439 });
    state.applied(2560, 1440);
    state.advance(200);
    expect(state.snapshot.tier).toBe('base');
    state.advance(ASSET_TIER_PROMOTION_MS - 200);
    expect(state.snapshot).toMatchObject({ tier: 'ground', generation: 2 });
    state.applied(3198, 1799);
    state.advance(200);
    expect(state.snapshot).toMatchObject({ tier: 'ground', generation: 2 });
    state.applied(3200, 1800);
    state.advance(150);
    state.advance(150);
    expect(state.snapshot).toMatchObject({ tier: 'hd', generation: 3 });
  });

  it('downgrades immediately and cancels unsettled promotions, including on context loss', () => {
    const state = new AssetTierController();
    state.applied(3840, 2160);
    state.advance(150);
    state.applied(1920, 1080);
    state.advance(150);
    expect(state.snapshot).toMatchObject({ tier: 'base', generation: 1 });
    state.applied(3840, 2160);
    state.advance(150);
    state.advance(150);
    expect(state.snapshot).toMatchObject({ tier: 'hd', generation: 2 });
    state.applied(2560, 1440);
    expect(state.snapshot).toMatchObject({ tier: 'ground', generation: 3 });
    state.applied(1920, 1080);
    expect(state.snapshot).toMatchObject({ tier: 'base', generation: 4 });
    state.invalidate();
    expect(state.snapshot).toMatchObject({ tier: 'base', generation: 5, ready: false, width: 0, height: 0 });
    state.invalidate();
    expect(state.snapshot.generation).toBe(5);
    state.applied(3840, 2160);
    state.advance(150);
    expect(state.snapshot).toMatchObject({ tier: 'base', generation: 6, ready: true });
  });

  it('does not promote during a suspended or invalid frame', () => {
    const state = new AssetTierController();
    state.applied(3840, 2160);
    state.advance(150);
    for (const delta of [Number.NaN, Infinity, 0, -1, 10000]) state.advance(delta);
    state.advance(150);
    expect(state.snapshot.tier).toBe('base');
    state.applied(0, 0);
    expect(state.snapshot.ready).toBe(false);
  });
});

class Emitter {
  private listeners = new Map<string, ((...args: any[]) => void)[]>();
  on(event: string, fn: (...args: any[]) => void): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), fn]);
    return this;
  }
  once(event: string, fn: (...args: any[]) => void): this {
    const once = (...args: any[]) => {
      this.off(event, once);
      fn(...args);
    };
    return this.on(event, once);
  }
  off(event: string, fn: (...args: any[]) => void): this {
    this.listeners.set(
      event,
      (this.listeners.get(event) ?? []).filter((listener) => listener !== fn),
    );
    return this;
  }
  emit(event: string, ...args: any[]): void {
    for (const fn of [...(this.listeners.get(event) ?? [])]) fn(...args);
  }
}

afterEach(() => vi.unstubAllGlobals());

it('publishes the real buffer from display installation, adaptive drop and context restore', () => {
  vi.stubGlobal('document', {
    hidden: false,
    hasFocus: () => true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  let dpr = 2;
  const densityListeners: (() => void)[] = [];
  vi.stubGlobal('window', {
    get devicePixelRatio() {
      return dpr;
    },
    matchMedia: () => ({
      addEventListener: (_: string, fn: () => void) => densityListeners.push(fn),
      removeEventListener: vi.fn(),
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  const events = new Emitter();
  const scale = new Emitter();
  const rendererEvents = new Emitter();
  const canvas = {
    width: 1920,
    height: 1080,
    dataset: {},
    getBoundingClientRect: () => ({ width: 1920, height: 1080 }),
  };
  let lost = false;
  let allocationLimit = 8192;
  const gl = {
    MAX_VIEWPORT_DIMS: 1,
    MAX_TEXTURE_SIZE: 2,
    MAX_RENDERBUFFER_SIZE: 3,
    getParameter: (key: number) => (key === 1 ? [8192, 8192] : 8192),
    isContextLost: () => lost,
    get drawingBufferWidth() {
      return Math.min(canvas.width, allocationLimit);
    },
    get drawingBufferHeight() {
      return canvas.height;
    },
  };
  const targets = Array.from({ length: 7 }, () => ({ resize: vi.fn(), setAutoResize: vi.fn() }));
  const renderer = {
    gl,
    width: 1920,
    height: 1080,
    contextLost: false,
    renderTarget: targets[0],
    maskTarget: targets[1],
    maskSource: targets[2],
    pipelines: { fullFrame1: targets[3], fullFrame2: targets[4], halfFrame1: targets[5], halfFrame2: targets[6] },
    on: rendererEvents.on.bind(rendererEvents),
    onResize: vi.fn(),
    preRenderCamera: vi.fn(),
    pushScissor: vi.fn(),
    resetProjectionMatrix: vi.fn(),
    setProjectionMatrix: vi.fn(),
    resize(width: number, height: number) {
      this.width = width;
      this.height = height;
      return this;
    },
  };
  const game = { events, scale, canvas, renderer } as unknown as Phaser.Game;
  installDisplay(game);
  expect(assetTierFor(game)).toMatchObject({ tier: 'base', ready: false, generation: 0 });
  events.emit('ready');
  expect(assetTierFor(game)).toMatchObject({ tier: 'base', ready: true, width: 3840, height: 2160 });
  for (let i = 0; i < 18; i++) events.emit('step', i * 20, 20);
  expect(assetTierFor(game).tier).toBe('hd');
  dpr = 1;
  densityListeners.at(-1)?.();
  expect(assetTierFor(game)).toMatchObject({ tier: 'base', width: 1920, height: 1080 });
  allocationLimit = 3000;
  dpr = 2;
  densityListeners.at(-1)?.();
  expect(assetTierFor(game)).toMatchObject({ tier: 'base', width: 2560, height: 1440 });
  for (let i = 0; i < 18; i++) events.emit('step', i * 20, 20);
  expect(assetTierFor(game).tier).toBe('ground');
  allocationLimit = 8192;
  for (let i = 0; i < 3300; i++) events.emit('step', i * (1000 / 60), 1000 / 60);
  expect(assetTierFor(game).tier).toBe('hd');
  for (let i = 0; i < 400; i++) events.emit('step', i * (1000 / 30), 1000 / 30);
  expect(assetTierFor(game)).toMatchObject({ tier: 'ground', height: 1440 });
  lost = true;
  renderer.contextLost = true;
  rendererEvents.emit('losewebgl');
  expect(assetTierFor(game)).toMatchObject({ tier: 'base', ready: false });
  lost = false;
  renderer.contextLost = false;
  rendererEvents.emit('restorewebgl');
  expect(assetTierFor(game)).toMatchObject({ tier: 'base', ready: true, height: 1080 });
  events.emit('destroy');
  expect(assetTierFor(game)).toMatchObject({ tier: 'base', ready: false });
});
