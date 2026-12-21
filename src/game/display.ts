// Phaser 3.90's FIT mode scales the canvas with CSS; it does not increase the WebGL drawing buffer. Keep the
// 1920 x 1080 game and camera coordinates, but render them into a buffer the size of the fitted canvas in device
// pixels (capped at 3840 x 2160 and the GPU limits). Compact devices can draw the HUD and 3D scene at
// independent resolutions.
import type Phaser from 'phaser';
import { compactGraphics, constrainedRenderer, graphicsName } from './three/device.ts';
import { threeView } from './viewMode.ts';
import { installAssetTier } from './assetTier.ts';
import { SpatialUpscaler, spatialUpscaleStrength, type SpatialViewport } from './spatialUpscale.ts';

const W = 1920;
const H = 1080;
const LADDER = [720, 1080, 1440, 2160] as const;
const MAX_W = 3840;
const MAX_H = 2160;
const CLASSIC = { sample: 8000, settle: 4000, recover: 48000, slow: 50 };
export const WORLD_FRAMES = { sample: 3200, settle: 1400, recover: 24000, slow: 56 };
// Integrated graphics start with light scenery. Keep a little headroom
// above 50 when moving into a busy square or past the station. A single
// late frame still cannot force a change and recovery remains gradual.
export const INTEGRATED_FRAMES = { sample: 1260, settle: 550, recover: 14000, slow: 53 };
/** A window drag reallocates the buffer once, this long after its last resize event. */
const RESIZE_SETTLE_MS = 150;

/**
 * Drawing buffer for the fitted canvas: its device pixels, scaled down evenly to fit 3840 x 2160 and the GPU limits.
 * An empty box gives [0, 0]; callers keep their last good size instead.
 */
export function nativeBuffer(cssW: number, cssH: number, dpr: number, maxW: number, maxH: number): [number, number] {
  const w = cssW * dpr;
  const h = cssH * dpr;
  if (!(w > 0 && h > 0)) return [0, 0];
  const s = Math.min(1, Math.min(maxW, MAX_W) / w, Math.min(maxH, MAX_H) / h);
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

/**
 * The fallback height to drop to from a buffer of this many lines, or 0 when none is left: the highest rung at most
 * 0.85 of it, so a drop always saves a real share of the pixels (a 1536-line iPad goes to 1080, not to 1440 for 12%).
 */
export function rungBelow(lines: number): number {
  for (let i = LADDER.length - 1; i >= 0; i--) if (LADDER[i]! <= lines * 0.85) return LADDER[i]!;
  return 0;
}

/** The next fallback height above this cap, or Infinity (native size) above the top rung. */
export function rungAbove(lines: number): number {
  return LADDER.find((rung) => rung > lines) ?? Infinity;
}

// An older integrated GPU spends a large part of each frame filtering a
// transparent HUD across the 3D picture. At 1080p through 1440p, each HUD
// pixel can cover an exact 2 x 2 square. Keep the native fit on small screens.
export function integratedHudLines(displayLines: number): number {
  return displayLines >= H && displayLines <= 1440 ? Math.round(displayLines / 2) : 720;
}

/** A long frame or hidden tab resets the sample; sustained slow frames lower quality, not game speed. */
export class FrameBudget {
  rate = 0;
  private readonly timing: typeof CLASSIC;
  private settle: number;
  constructor(timing = CLASSIC) {
    this.timing = timing;
    this.settle = timing.settle;
  }
  private elapsed = 0;
  private frames = 0;
  private steadyHalfRate = 0;
  private good = 0;
  private stalled = 0;
  private late = 0;
  private span = 0;
  private count = 0;

  private clearSlowFrames() {
    this.late = 0;
    this.span = 0;
    this.count = 0;
  }

  reset(): void {
    this.clearSlowFrames();
    this.settle = this.timing.settle;
    this.elapsed = 0;
    this.frames = 0;
    this.steadyHalfRate = 0;
    this.good = 0;
    this.stalled = 0;
  }

  sample(delta: number): -1 | 0 | 1 {
    if (!Number.isFinite(delta) || delta <= 0) {
      this.reset();
      return 0;
    }
    if (delta > 250) {
      // Ignore an isolated pause, but still respond if a device is consistently below four frames per second.
      this.clearSlowFrames();
      this.stalled += Math.min(delta, 1000);
      this.settle = this.timing.settle;
      this.elapsed = 0;
      this.frames = 0;
      this.steadyHalfRate = 0;
      this.good = 0;
      if (this.stalled >= this.timing.sample) {
        this.stalled = 0;
        this.rate = 0;
        return -1;
      }
      return 0;
    }
    this.stalled = 0;
    // Protect the 30 fps floor while the longer 50–60 fps sample settles.
    // A single upload or GC pause contributes at most 35 ms. Fast frames
    // pay that back. Steady 30 Hz delivery has a small allowance for jitter.
    if (this.timing !== CLASSIC) {
      this.late = Math.max(0, this.late + Math.min(delta, 70) - 35);
      if (this.late === 0) this.clearSlowFrames();
      else {
        this.span += delta;
        this.count++;
        if (this.late >= 190) {
          this.rate = (1000 * this.count) / this.span;
          this.reset();
          return -1;
        }
      }
    }
    if (this.settle > 0) {
      this.settle -= delta;
      return 0;
    }
    this.elapsed += delta;
    this.frames++;
    if (Math.abs(delta - 1000 / 30) < 1.8) this.steadyHalfRate++;
    if (this.elapsed < this.timing.sample) return 0;
    const fps = (this.frames * 1000) / this.elapsed;
    this.rate = fps;
    // Safari can cap requestAnimationFrame at 30 Hz in Low Power Mode.
    // A stable cap is a good frame. Mixed 16/33/50 ms frames still count
    // as load so a struggling GPU can trade resolution for smoother motion.
    const capped =
      this.timing === WORLD_FRAMES && fps >= 29.2 && fps <= 30.8 && this.steadyHalfRate >= this.frames * 0.92;
    this.good = capped || fps >= 58 ? this.good + this.elapsed : 0;
    this.elapsed = 0;
    this.frames = 0;
    this.steadyHalfRate = 0;
    if (!capped && fps < this.timing.slow) {
      this.clearSlowFrames();
      this.good = 0;
      return -1;
    }
    if (this.good >= this.timing.recover) {
      this.good = 0;
      return 1;
    }
    return 0;
  }
}

export { constrainedRenderer };

/** Install after Phaser's renderer exists and before its first scene starts. */
export function installDisplay(game: Phaser.Game): void {
  const assetTier = installAssetTier(game);
  game.events.once('ready', () => {
    const renderer = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    if (!renderer?.gl) return;

    const gl = renderer.gl;
    const constrained = constrainedRenderer(graphicsName(gl));
    const compactHud = threeView && constrained;
    const imageRendering = compactHud ? game.canvas.style.imageRendering : '';
    const budget = new FrameBudget(threeView ? (constrained ? INTEGRATED_FRAMES : WORLD_FRAMES) : CLASSIC);
    let spatialUpscaler: SpatialUpscaler | null = null;
    let spatialViewport: SpatialViewport | null = null;
    let spatialUnavailable = false;
    const cameraRender = renderer.preRenderCamera;
    const pushScissor = renderer.pushScissor;
    const resetProjection = renderer.resetProjectionMatrix;
    const resizeRenderer = renderer.resize;
    let camera: Phaser.Cameras.Scene2D.Camera | null = null;
    // Heights in buffer lines. cap comes from FrameBudget and context loss. allocationCap also holds the measured
    // device limit and failed allocation ceiling. Infinity means the native size.
    let lines = H;
    // The touch HUD uses its own WebGL surface and depth buffers. Retina
    // iPads would otherwise allocate over three million transparent pixels
    // on top of the 3D scene. Leave controls in logical 1920x1080 coordinates.
    const hudCap = threeView && compactGraphics() ? 900 : Infinity;
    let cap = constrained ? 720 : Infinity;
    let allocationCap = constrained ? 720 : Infinity;
    let valid = true;
    let spatialUpscaleLimited = constrained;
    let restoreCap: number | null = null;
    let densityQuery: MediaQueryList | undefined;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    // The last non-empty canvas box: a hidden page or the restore path can report an empty one.
    let lastFit: [number, number] = [W, H];
    let lastDisplay: [number, number] = [W, H];
    let lastAspect = W / H;

    const updateSpatial = (rect: DOMRect, [targetWidth, targetHeight]: [number, number]) => {
      if (compactHud) {
        const doubled =
          Math.abs(targetWidth - game.canvas.width * 2) <= 1 && Math.abs(targetHeight - game.canvas.height * 2) <= 1;
        game.canvas.style.imageRendering = doubled ? 'pixelated' : imageRendering;
      }
      game.canvas.dataset.renderResolution = `${game.canvas.width}x${game.canvas.height}`;
      game.canvas.dataset.displayResolution = `${targetWidth}x${targetHeight}`;
      game.canvas.dataset.sourceScale = Math.min(
        targetWidth / game.canvas.width,
        targetHeight / game.canvas.height,
      ).toFixed(2);
      spatialViewport = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        targetWidth,
        targetHeight,
      };
      const needsUpscaling =
        spatialUpscaleStrength(game.canvas.width, game.canvas.height, targetWidth, targetHeight) > 0;
      if (threeView || !needsUpscaling || spatialUpscaleLimited || spatialUnavailable) {
        spatialUpscaler?.destroy();
        spatialUpscaler = null;
        game.canvas.dataset.spatialUpscale = 'inactive';
        return;
      }
      spatialUpscaler ??= SpatialUpscaler.create(game.canvas);
      if (!spatialUpscaler) {
        spatialUnavailable = true;
        game.canvas.dataset.spatialUpscale = 'inactive';
      }
    };

    // None of these targets is used by this game: Graphics.generateTexture uses Canvas 2D, and there are no bitmap
    // masks, DynamicTextures or Phaser FX. Keep the targets alive at 1 x 1 rather than growing seven unused textures
    // and their depth buffers to 4K. Revisit this list if the game starts using any of those Phaser features.
    const unusedTargets = [
      renderer.renderTarget,
      renderer.maskTarget,
      renderer.maskSource,
      renderer.pipelines.fullFrame1,
      renderer.pipelines.fullFrame2,
      renderer.pipelines.halfFrame1,
      renderer.pipelines.halfFrame2,
    ];
    for (const target of unusedTargets) {
      target.resize(1, 1);
      target.setAutoResize(false);
    }

    // Camera clips arrive in logical pixels. Phaser's scissor stack and WebGL viewport use drawing-buffer pixels.
    // Only the camera clip is translated: render-target and texture operations keep their own coordinates.
    renderer.preRenderCamera = (c) => {
      camera = c;
      try {
        cameraRender.call(renderer, c);
      } finally {
        camera = null;
      }
    };
    renderer.pushScissor = (x, y, width, height, bufferHeight) => {
      if (camera && x === camera.x && y === camera.y && width === camera.width && height === camera.height) {
        const sx = renderer.width / W;
        const sy = renderer.height / H;
        const left = Math.floor(x * sx);
        const top = Math.floor(y * sy);
        const right = Math.ceil((x + width) * sx);
        const bottom = Math.ceil((y + height) * sy);
        return pushScissor.call(renderer, left, top, right - left, bottom - top, bufferHeight);
      }
      return pushScissor.call(renderer, x, y, width, height, bufferHeight);
    };
    // Dynamic texture capture restores the screen projection through this method.
    renderer.resetProjectionMatrix = () => renderer.setProjectionMatrix(W, H);

    const clearResizeTimer = () => {
      if (resizeTimer === null) return;
      clearTimeout(resizeTimer);
      resizeTimer = null;
    };

    // The native display size and the buffer size apply() would ask for first. An empty box keeps the last good one.
    const target = (rect: DOMRect) => {
      if (rect.width > 0 && rect.height > 0) {
        const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
        const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
        const maxBuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
        const maxWidth = Math.min(viewport[0]!, maxTexture, maxBuffer);
        const maxHeight = Math.min(viewport[1]!, maxTexture, maxBuffer);
        const dpr =
          Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
        lastDisplay = nativeBuffer(rect.width, rect.height, dpr, MAX_W, MAX_H);
        lastFit = nativeBuffer(rect.width, rect.height, dpr, maxWidth, maxHeight);
        lastAspect = rect.width / rect.height;
      }
      const display = lastDisplay;
      const fit = lastFit;
      const aspect = lastAspect;
      // A capped buffer keeps the canvas box's aspect ratio; the uncapped one is the fitted size itself.
      const size = (h: number): [number, number] => (h >= fit[1] ? fit : [Math.max(1, Math.round(h * aspect)), h]);
      const limit = compactHud ? integratedHudLines(display[1]) : hudCap;
      return { display, size, first: size(Math.min(cap, limit, allocationCap, fit[1])) };
    };

    const apply = (restoring = false) => {
      clearResizeTimer();
      if ((renderer.contextLost && !restoring) || gl.isContextLost()) return;
      const rect = game.canvas.getBoundingClientRect();
      if ((rect.width <= 0 || rect.height <= 0) && !restoring) return;
      const { display, size, first } = target(rect);
      let [w, h] = first;
      // Browsers can silently allocate a smaller buffer than advertised. Retry at the next rung down.
      while (h > 0) {
        if (
          valid &&
          game.canvas.width === w &&
          game.canvas.height === h &&
          renderer.width === w &&
          renderer.height === h
        ) {
          lines = h;
          renderer.setProjectionMatrix(W, H);
          updateSpatial(rect, display);
          if (!renderer.contextLost) assetTier.applied(gl.drawingBufferWidth, gl.drawingBufferHeight);
          return;
        }
        lines = h;
        valid = false;
        game.canvas.width = w;
        game.canvas.height = h;
        if (gl.isContextLost()) return;
        if (gl.drawingBufferWidth === w && gl.drawingBufferHeight === h) {
          try {
            resizeRenderer.call(renderer, w, h);
            if (gl.isContextLost()) return;
            renderer.setProjectionMatrix(W, H);
            valid = true;
            budget.reset();
            updateSpatial(rect, display);
            if (!renderer.contextLost) assetTier.applied(gl.drawingBufferWidth, gl.drawingBufferHeight);
            return;
          } catch (error) {
            if (gl.isContextLost()) return;
            const framebufferError = error instanceof Error && error.message.startsWith('Framebuffer status:');
            // Phaser also assigns metadata to createTexture() without checking for null.
            const textureError =
              error instanceof TypeError &&
              error.message.includes('__SPECTOR_Metadata') &&
              /null|undefined/i.test(error.message);
            if (!framebufferError && !textureError) throw error;
            // Phaser's framebuffer wrapper can throw before it registers the newly bound framebuffer. Release that
            // orphan, then rebuild at 1 x 1: a failed target still records its OLD size after deleting its buffers,
            // so a direct retry at that old size would incorrectly skip rebuilding it.
            if (framebufferError) {
              const orphan = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
              if (orphan) {
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                gl.deleteFramebuffer(orphan);
              }
            }
            game.canvas.width = 1;
            game.canvas.height = 1;
            try {
              resizeRenderer.call(renderer, 1, 1);
            } catch (repairError) {
              if (gl.isContextLost()) return;
              throw repairError;
            }
            if (rungBelow(h) === 0) throw error;
            allocationCap = Math.min(allocationCap, rungBelow(h));
          }
        }
        cap = rungBelow(h);
        [w, h] = cap > 0 ? size(cap) : [0, 0];
      }
      // The original game already needs a WebGL buffer; leave the lowest rung to the browser if it cannot allocate it.
      cap = LADDER[0];
      lines = gl.drawingBufferHeight;
      resizeRenderer.call(renderer, gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.setProjectionMatrix(W, H);
      valid = true;
      updateSpatial(rect, display);
      if (!renderer.contextLost) assetTier.applied(gl.drawingBufferWidth, gl.drawingBufferHeight);
    };

    // Phaser restores the logical base size before emitting restorewebgl. Use the reduced cap during that step so
    // restoration does not first reallocate the size that just lost the context.
    renderer.resize = (width, height) => {
      if (renderer.contextLost && !gl.isContextLost() && restoreCap !== null) {
        apply(true);
        return renderer;
      }
      return resizeRenderer.call(renderer, width, height);
    };

    // FIT refreshes must still update CSS bounds and input transforms, but its usual renderer listener would force
    // the buffer back to the logical dimensions every time the window is moved or resized. A size change waits for
    // the drag to settle, so the buffer (and every text canvas above 1920 wide) is reallocated once, not every frame.
    const settle = () => {
      spatialUpscaleLimited = constrained;
      apply();
    };
    const refresh = () => {
      const rect = game.canvas.getBoundingClientRect();
      if (!valid || renderer.contextLost || gl.isContextLost() || rect.width <= 0 || rect.height <= 0) {
        settle();
        return;
      }
      const [w, h] = target(rect).first;
      if (w === game.canvas.width && h === game.canvas.height) {
        clearResizeTimer();
        settle();
        return;
      }
      // While waiting, never create (or drop) the spatial upscaler: it owns a second WebGL context, and building one
      // per drag would soon make Chrome force-lose Phaser's. Only move an existing one to the new box.
      if (spatialUpscaler && spatialViewport)
        spatialViewport = {
          ...spatialViewport,
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        };
      clearResizeTimer();
      resizeTimer = setTimeout(settle, RESIZE_SETTLE_MS);
    };
    game.scale.off('resize', renderer.onResize, renderer);
    game.scale.on('resize', refresh);
    renderer.on('losewebgl', () => {
      assetTier.invalidate();
      clearResizeTimer();
      cap = Math.max(LADDER[0], rungBelow(lines));
      allocationCap = Math.min(allocationCap, cap);
      restoreCap = cap;
      valid = false;
      spatialUpscaler?.suspend();
      budget.reset();
      // Phaser recreates wrappers before emitting restorewebgl. While lost, shrink auto-resizing targets so those
      // wrappers are restored small too. Never throw from this event: Phaser must still call preventDefault().
      try {
        resizeRenderer.call(renderer, 1, 1);
      } catch {
        // The normal restore path will try the lower rung once the context returns.
      }
    });
    renderer.on('restorewebgl', () => {
      restoreCap = null;
      apply();
    });
    game.events.on('step', (_time: number, delta: number) => {
      if (renderer.contextLost || gl.isContextLost()) assetTier.invalidate();
      if (document.hidden || !document.hasFocus() || renderer.contextLost || gl.isContextLost()) {
        assetTier.pause();
        budget.reset();
        return;
      }
      assetTier.advance(delta);
      const direction = budget.sample(delta);
      if (threeView) {
        // Phaser draws text and controls. It is the separate scene buffer
        // that should respond to sustained load while exploring the island.
        if (direction !== 0) game.events.emit('three-render-budget', direction, budget.rate);
        return;
      }
      if (direction < 0 && rungBelow(lines) > 0) {
        cap = rungBelow(lines);
        apply();
      } else if (direction < 0) {
        // Keep a very slow machine responsive after its smallest scene buffer is reached.
        spatialUpscaleLimited = true;
        spatialUpscaler?.destroy();
        spatialUpscaler = null;
      } else if (direction > 0 && cap < allocationCap) {
        cap = rungAbove(cap);
        apply();
      }
    });
    const postrender = () => {
      if (!spatialUpscaler) return;
      if (!valid || spatialUpscaleLimited || renderer.contextLost || gl.isContextLost() || document.hidden) {
        spatialUpscaler.suspend();
        return;
      }
      if (spatialViewport) spatialUpscaler.render(spatialViewport);
    };
    game.events.on('postrender', postrender);
    const recheckDensity = () => {
      densityQuery?.removeEventListener('change', recheckDensity);
      densityQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      densityQuery.addEventListener('change', recheckDensity);
      spatialUpscaleLimited = constrained;
      apply();
    };
    const visibility = () => {
      budget.reset();
      if (!document.hidden) apply();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('focus', visibility);
    window.addEventListener('blur', visibility);
    recheckDensity();
    game.events.once('destroy', () => {
      if (compactHud) game.canvas.style.imageRendering = imageRendering;
      clearResizeTimer();
      game.scale.off('resize', refresh);
      game.events.off('postrender', postrender);
      densityQuery?.removeEventListener('change', recheckDensity);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('focus', visibility);
      window.removeEventListener('blur', visibility);
      renderer.preRenderCamera = cameraRender;
      renderer.pushScissor = pushScissor;
      renderer.resetProjectionMatrix = resetProjection;
      renderer.resize = resizeRenderer;
      spatialUpscaler?.destroy();
    });
  });
}
