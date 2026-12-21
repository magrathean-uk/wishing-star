import { afterEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { createRequire } from 'node:module';
import { softwareRenderer } from '../src/game/three/device.ts';
import {
  constrainedRenderer,
  FrameBudget,
  installDisplay,
  integratedHudLines,
  nativeBuffer,
  rungAbove,
  rungBelow,
} from '../src/game/display.ts';

const RenderTarget = createRequire(import.meta.url)('phaser/src/renderer/webgl/RenderTarget.js');

describe('display resolution', () => {
  it('keeps exact double pixels for the compact 3D HUD at 1080p through 1440p', () => {
    expect([540, 720, 960, 1080, 1200, 1350, 1440, 2160].map(integratedHudLines)).toEqual([
      720, 720, 720, 540, 600, 675, 720, 720,
    ]);
  });
  it('keeps software rendering separate from entry-level and unreported graphics cards', () => {
    for (const name of [
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',
      'llvmpipe (LLVM 19.1.7, 256 bits)',
      'softpipe',
      'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)',
      'Software Rasterizer',
    ]) {
      expect(softwareRenderer(name)).toBe(true);
      expect(constrainedRenderer(name)).toBe(true);
    }
    for (const name of ['Intel UHD Graphics 620', 'Apple GPU', 'Mesa Intel(R) Graphics', ''])
      expect(softwareRenderer(name)).toBe(false);
  });

  it('limits graphics on the affected Intel GPU', () => {
    expect(constrainedRenderer('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11)')).toBe(true);
    expect(constrainedRenderer('Intel UHD Graphics 620')).toBe(true);
    expect(constrainedRenderer('Intel UHD Graphics 6200')).toBe(false);
    expect(constrainedRenderer('ANGLE (Apple, Apple M3 Pro, OpenGL)')).toBe(false);
    expect(constrainedRenderer('')).toBe(false);
  });

  it('uses the fitted canvas in physical pixels, capped at 3840 x 2160 and by the GPU', () => {
    expect(nativeBuffer(1680, 945, 1, 8192, 8192)).toEqual([1680, 945]);
    expect(nativeBuffer(1920, 1080, 1, 8192, 8192)).toEqual([1920, 1080]);
    expect(nativeBuffer(1920, 1080, 2, 8192, 8192)).toEqual([3840, 2160]);
    expect(nativeBuffer(1920, 1080, 3, 8192, 8192)).toEqual([3840, 2160]);
    expect(nativeBuffer(1720.89, 968, 2, 8192, 8192)).toEqual([3442, 1936]);
    expect(nativeBuffer(1920, 1080, 2, 3000, 3000)).toEqual([3000, 1688]);
    expect(nativeBuffer(2559.9, 1439.9, 1, 8192, 8192)).toEqual([2560, 1440]);
    expect(nativeBuffer(0, 945, 1, 8192, 8192)).toEqual([0, 0]);
    expect(nativeBuffer(1680, 0, 1, 8192, 8192)).toEqual([0, 0]);
  });

  it('steps the fallback ladder from any native size', () => {
    expect([rungBelow(945), rungAbove(945)]).toEqual([720, 1080]);
    expect([rungBelow(2160), rungAbove(2160)]).toEqual([1440, Infinity]);
    expect([rungBelow(1936), rungAbove(1936)]).toEqual([1440, 2160]);
    // a drop saves a real share of the pixels: never to a rung within 15% of the buffer
    expect([rungBelow(1536), rungBelow(2000), rungBelow(1090), rungBelow(1440)]).toEqual([1080, 1440, 720, 1080]);
    expect(rungBelow(800)).toBe(0);
    expect(rungBelow(720)).toBe(0);
    expect(rungBelow(562)).toBe(0);
    expect(rungAbove(720)).toBe(1080);
  });

  it('falls back only after sustained slow frames and recovers cautiously', () => {
    const budget = new FrameBudget();
    expect(Array.from({ length: 250 }, () => budget.sample(1000 / 30))).not.toContain(-1);
    expect(Array.from({ length: 150 }, () => budget.sample(1000 / 30))).toContain(-1);
    budget.reset();
    expect(Array.from({ length: 2500 }, () => budget.sample(1000 / 60))).not.toContain(1);
    expect(Array.from({ length: 1000 }, () => budget.sample(1000 / 60))).toContain(1);
  });

  it('does not treat a long pause as poor sustained frame rate', () => {
    const budget = new FrameBudget();
    for (let i = 0; i < 300; i++) budget.sample(1000 / 30);
    expect(budget.sample(1000)).toBe(0);
    expect(Array.from({ length: 250 }, () => budget.sample(1000 / 30))).not.toContain(-1);
    expect(Array.from({ length: 20 }, () => budget.sample(500))).toContain(-1);
  });
});

type Listener = { fn: (...args: any[]) => void; context?: unknown; once: boolean };
class Emitter {
  listeners = new Map<string, Listener[]>();
  on(event: string, fn: (...args: any[]) => void, context?: unknown): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), { fn, context, once: false }]);
    return this;
  }
  once(event: string, fn: (...args: any[]) => void, context?: unknown): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), { fn, context, once: true }]);
    return this;
  }
  off(event: string, fn: (...args: any[]) => void, context?: unknown): this {
    this.listeners.set(
      event,
      (this.listeners.get(event) ?? []).filter((listener) => listener.fn !== fn || listener.context !== context),
    );
    return this;
  }
  emit(event: string, ...args: any[]): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) {
      if (listener.once) this.off(event, listener.fn, listener.context);
      listener.fn.apply(listener.context, args);
    }
  }
}

afterEach(() => vi.unstubAllGlobals());

it('keeps logical coordinates, repairs failed targets, and restores a reduced buffer', () => {
  const events = new Emitter();
  const scale = new Emitter();
  const rendererEvents = new Emitter();
  let dpr = 2;
  let allocationLimit = 8192;
  let lost = false;
  let failResizeAt = 0;
  let boundFramebuffer: object | null = null;
  const listeners = new Map<string, () => void>();
  const doc = {
    hidden: false,
    hasFocus: () => true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    createElement: vi.fn(),
  };
  const win = {
    get devicePixelRatio() {
      return dpr;
    },
    matchMedia: () => ({
      addEventListener: (_: string, listener: () => void) => listeners.set('density', listener),
      removeEventListener: vi.fn(),
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  const rect = { width: 1920, height: 1080 };
  const canvas = {
    width: 1920,
    height: 1080,
    style: { opacity: '' },
    dataset: {} as Record<string, string>,
    getBoundingClientRect: () => rect,
  };
  const gl = {
    MAX_VIEWPORT_DIMS: 1,
    MAX_TEXTURE_SIZE: 2,
    MAX_RENDERBUFFER_SIZE: 3,
    FRAMEBUFFER_BINDING: 4,
    FRAMEBUFFER: 5,
    getParameter: (param: number) => {
      if (param === 1) return new Int32Array([8192, 8192]);
      return param === 4 ? boundFramebuffer : 8192;
    },
    bindFramebuffer: (_: number, framebuffer: object | null) => {
      boundFramebuffer = framebuffer;
    },
    deleteFramebuffer: vi.fn(),
    isContextLost: () => lost,
    get drawingBufferWidth() {
      return Math.min(canvas.width, allocationLimit);
    },
    get drawingBufferHeight() {
      return canvas.height;
    },
  };
  const clips: number[][] = [];
  const projection: number[][] = [];
  const sizes: number[] = [];
  const unusedTargets = Array.from({ length: 7 }, () => ({ resize: vi.fn(), setAutoResize: vi.fn() }));
  const renderer = {
    gl,
    width: 1920,
    height: 1080,
    contextLost: false,
    renderTarget: unusedTargets[0]!,
    maskTarget: unusedTargets[1]!,
    maskSource: unusedTargets[2]!,
    pipelines: {
      fullFrame1: unusedTargets[3]!,
      fullFrame2: unusedTargets[4]!,
      halfFrame1: unusedTargets[5]!,
      halfFrame2: unusedTargets[6]!,
    },
    on: rendererEvents.on.bind(rendererEvents),
    onResize: vi.fn(),
    createTextureFromSource() {
      return { valid: true };
    },
    createFramebuffer(w: number) {
      if (w === failResizeAt && !lost) {
        failResizeAt = 0;
        boundFramebuffer = {};
        throw new Error('Framebuffer status: Incomplete Attachment');
      }
      return { valid: true };
    },
    deleteFramebuffer(target: { valid: boolean }) {
      target.valid = false;
    },
    deleteTexture(target: { valid: boolean }) {
      target.valid = false;
    },
    resize(w: number, h: number) {
      this.width = w;
      this.height = h;
      sizes.push(w);
      rendererEvents.emit('resize', w, h);
      return this;
    },
    setProjectionMatrix(w: number, h: number) {
      projection.push([w, h]);
      return this;
    },
    resetProjectionMatrix() {
      return this.setProjectionMatrix(this.width, this.height);
    },
    pushScissor(x: number, y: number, w: number, h: number) {
      clips.push([x, y, w, h]);
      return [x, y, w, h];
    },
    preRenderCamera(c: { x: number; y: number; width: number; height: number }) {
      this.pushScissor(5, 6, 7, 8); // an unrelated target, still in its own pixels
      this.pushScissor(c.x, c.y, c.width, c.height);
    },
  };
  // Use Phaser's own target: its resize deletes the framebuffer before a potentially throwing replacement.
  const liveTarget = new RenderTarget(renderer, 1920, 1080, 1, 0, true, true);
  scale.on('resize', renderer.onResize, renderer);
  const game = { events, scale, renderer, canvas } as unknown as Phaser.Game;
  installDisplay(game);
  events.emit('ready');
  expect(doc.createElement).not.toHaveBeenCalled();
  for (const target of unusedTargets) {
    expect(target.resize).toHaveBeenCalledWith(1, 1);
    expect(target.setAutoResize).toHaveBeenCalledWith(false);
  }
  expect([canvas.width, canvas.height]).toEqual([3840, 2160]);
  expect([renderer.width, renderer.height]).toEqual([3840, 2160]);
  expect(projection.at(-1)).toEqual([1920, 1080]);
  expect(canvas.dataset).toMatchObject({
    renderResolution: '3840x2160',
    displayResolution: '3840x2160',
    spatialUpscale: 'inactive',
  });
  const camera = { x: 100, y: 50, width: 800, height: 450 };
  renderer.preRenderCamera(camera);
  expect(camera).toEqual({ x: 100, y: 50, width: 800, height: 450 });
  expect(clips).toEqual([
    [5, 6, 7, 8],
    [200, 100, 1600, 900],
  ]);
  renderer.resetProjectionMatrix();
  expect(projection.at(-1)).toEqual([1920, 1080]);
  scale.emit('resize');
  expect(renderer.onResize).not.toHaveBeenCalled();
  expect([canvas.width, canvas.height]).toEqual([3840, 2160]);
  dpr = 1;
  listeners.get('density')?.();
  expect([canvas.width, canvas.height]).toEqual([1920, 1080]);
  // A browser can advertise a large GPU limit while silently allocating a smaller drawing buffer.
  allocationLimit = 3000;
  dpr = 2;
  listeners.get('density')?.();
  expect([canvas.width, canvas.height]).toEqual([2560, 1440]);
  allocationLimit = 8192;
  for (let i = 0; i < 3300; i++) events.emit('step', i * (1000 / 60), 1000 / 60);
  expect([canvas.width, canvas.height]).toEqual([3840, 2160]);
  for (let i = 0; i < 400; i++) events.emit('step', i * (1000 / 30), 1000 / 30);
  expect([canvas.width, canvas.height]).toEqual([2560, 1440]);
  // Fail after Phaser has accepted the 4K canvas and deleted a target at the 1440p fallback size.
  failResizeAt = 3840;
  for (let i = 0; i < 3300; i++) events.emit('step', i * (1000 / 60), 1000 / 60);
  expect(sizes.slice(-3)).toEqual([3840, 1, 2560]);
  expect(gl.deleteFramebuffer).toHaveBeenCalledOnce();
  expect([liveTarget.width, liveTarget.height]).toEqual([2560, 1440]);
  expect(liveTarget.framebuffer.valid).toBe(true);
  expect(liveTarget.texture.valid).toBe(true);
  expect([canvas.width, canvas.height]).toEqual([2560, 1440]);
  // A later FIT refresh and a long fast run must not retry the known allocation failure.
  const attempts = sizes.length;
  scale.emit('resize');
  for (let i = 0; i < 7000; i++) events.emit('step', i * (1000 / 60), 1000 / 60);
  expect(sizes.length).toBe(attempts);
  renderer.contextLost = true;
  lost = true;
  rendererEvents.emit('losewebgl');
  expect(liveTarget.width).toBe(1);
  lost = false;
  renderer.resize(1920, 1080); // Phaser requests its logical base size before firing restorewebgl.
  expect([renderer.width, renderer.height]).toEqual([1920, 1080]);
  renderer.contextLost = false;
  rendererEvents.emit('restorewebgl');
  expect([canvas.width, canvas.height]).toEqual([1920, 1080]);
  expect(projection.at(-1)).toEqual([1920, 1080]);
  renderer.contextLost = true;
  lost = true;
  rendererEvents.emit('losewebgl');
  lost = false;
  renderer.resize(1920, 1080); // The lost 1080p tier must not be reallocated during Phaser's restore.
  expect([renderer.width, renderer.height]).toEqual([1280, 720]);
  renderer.contextLost = false;
  rendererEvents.emit('restorewebgl');
  expect([canvas.width, canvas.height]).toEqual([1280, 720]);
  events.emit('destroy');
});

it('renders a window at its own size, falls back a rung, and reallocates once after a drag', () => {
  vi.useFakeTimers();
  try {
    const events = new Emitter();
    const scale = new Emitter();
    const rendererEvents = new Emitter();
    let lost = false;
    const doc = {
      hidden: false,
      hasFocus: () => true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      createElement: vi.fn(),
    };
    // No timers on window: the debounce must use the global ones.
    const win = {
      devicePixelRatio: 1,
      matchMedia: () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', win);
    let rect = { left: 120, top: 0, width: 1680, height: 945 };
    const canvas = {
      width: 1920,
      height: 1080,
      style: { opacity: '' },
      dataset: {} as Record<string, string>,
      getBoundingClientRect: () => rect,
    };
    const gl = {
      MAX_VIEWPORT_DIMS: 1,
      MAX_TEXTURE_SIZE: 2,
      MAX_RENDERBUFFER_SIZE: 3,
      getParameter: (param: number) => (param === 1 ? new Int32Array([8192, 8192]) : 8192),
      isContextLost: () => lost,
      get drawingBufferWidth() {
        return canvas.width;
      },
      get drawingBufferHeight() {
        return canvas.height;
      },
    };
    const target = () => ({ resize: vi.fn(), setAutoResize: vi.fn() });
    const resizes: number[][] = [];
    const renderer = {
      gl,
      width: 1920,
      height: 1080,
      contextLost: false,
      renderTarget: target(),
      maskTarget: target(),
      maskSource: target(),
      pipelines: { fullFrame1: target(), fullFrame2: target(), halfFrame1: target(), halfFrame2: target() },
      on: rendererEvents.on.bind(rendererEvents),
      onResize: vi.fn(),
      resize(w: number, h: number) {
        this.width = w;
        this.height = h;
        resizes.push([w, h]);
        return this;
      },
      setProjectionMatrix() {
        return this;
      },
      resetProjectionMatrix() {
        return this;
      },
      pushScissor: vi.fn(),
      preRenderCamera: vi.fn(),
    };
    const game = { events, scale, renderer, canvas } as unknown as Phaser.Game;
    installDisplay(game);
    events.emit('ready');
    const size = () => [canvas.width, canvas.height];
    // The Dell's maximised tab: drawn 1:1, no stretch.
    expect(size()).toEqual([1680, 945]);
    expect([renderer.width, renderer.height]).toEqual([1680, 945]);
    expect(canvas.dataset).toMatchObject({ renderResolution: '1680x945', displayResolution: '1680x945' });

    // A resize storm while the window grows: nothing is allocated and no upscaler is built until it settles.
    const before = resizes.length;
    rect = { left: 0, top: 0, width: 1800, height: 1012.5 };
    scale.emit('resize');
    vi.advanceTimersByTime(50);
    rect = { left: 0, top: 0, width: 1900, height: 1068.75 };
    scale.emit('resize');
    vi.advanceTimersByTime(50);
    rect = { left: 0, top: 0, width: 1920, height: 1080 };
    scale.emit('resize');
    vi.advanceTimersByTime(100);
    expect(size()).toEqual([1680, 945]);
    expect(resizes.length).toBe(before);
    expect(doc.createElement).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(size()).toEqual([1920, 1080]);
    expect(resizes.length).toBe(before + 1);
    expect(doc.createElement).not.toHaveBeenCalled();
    // Back to the window; a refresh at the same size reallocates nothing and starts no timer.
    rect = { left: 120, top: 0, width: 1680, height: 945 };
    scale.emit('resize');
    vi.advanceTimersByTime(150);
    expect(size()).toEqual([1680, 945]);
    scale.emit('resize');
    expect(vi.getTimerCount()).toBe(0);

    // Sustained slow frames land on the rung below the native size, still aimed at the window's size.
    for (let i = 0; i < 400; i++) events.emit('step', i * (1000 / 30), 1000 / 30);
    expect(size()).toEqual([1280, 720]);
    expect(canvas.dataset.displayResolution).toBe('1680x945');
    // A later climb returns to native, not to the 1080 rung.
    for (let i = 0; i < 3300; i++) events.emit('step', i * (1000 / 60), 1000 / 60);
    expect(size()).toEqual([1680, 945]);

    // An empty box (a hidden page) keeps the buffer, and so does the restore path.
    rect = { left: 0, top: 0, width: 0, height: 0 };
    scale.emit('resize');
    expect(size()).toEqual([1680, 945]);
    renderer.contextLost = true;
    lost = true;
    rendererEvents.emit('losewebgl');
    lost = false;
    renderer.resize(1920, 1080); // Phaser asks for its logical base size before firing restorewebgl.
    expect(size()).toEqual([1280, 720]);
    renderer.contextLost = false;
    rendererEvents.emit('restorewebgl');
    expect(size()).toEqual([1280, 720]);

    // A pending drag timer is cleared on destroy (a new aspect ratio still changes the capped buffer's width).
    rect = { left: 0, top: 0, width: 2000, height: 1000 };
    scale.emit('resize');
    expect(vi.getTimerCount()).toBe(1);
    events.emit('destroy');
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
