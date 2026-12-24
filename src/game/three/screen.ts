// The book cover, character choice and live world share one rendering context.
// Scene changes drop only the objects belonging to that scene.
import type Phaser from 'phaser';
import * as T from 'three';
import {
  compactGraphics,
  constrainedRenderer,
  FULL_WIDTH,
  graphicsName,
  sceneLimit,
  sceneStart,
  softwareRenderer,
} from './device.ts';
import { Finish, stageSamples, TabletFinish } from './finish.ts';
import { spatialUpscaleStrength } from '../spatialUpscale.ts';
import { SceneQuality } from './quality.ts';
import './skylight.ts';
import { Surfaces } from './terrain.ts';

const screens = new WeakMap<Phaser.Game, Screen>();
let pending: HTMLCanvasElement | undefined;
export let multisample = true;

// Request the real drawing surface before Phaser starts writing any
// state. Reuse it when the cover, or a direct visit, first needs Three.
export function openCanvas(allowSoftware: boolean): boolean {
  const canvas = document.createElement('canvas');
  try {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    const gpu = graphicsName(gl);
    if (!allowSoftware && softwareRenderer(gpu)) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return false;
    }
    // The browser fixes the sample count at context creation. Keep the
    // original context unless a slower adapter can open a lighter one.
    multisample = true;
    if (constrainedRenderer(gpu)) {
      const lean = document.createElement('canvas');
      if (lean.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' })) {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        pending = lean;
        multisample = false;
        return true;
      }
    }
    pending = canvas;
    return true;
  } catch {
    /* An embedded browser can decline the request outright. */
  }
  return false;
}
export function screenFor(game: Phaser.Game): Screen {
  let screen = screens.get(game);
  if (!screen) {
    screen = new Screen(game.canvas);
    game.events.on('three-render-budget', screen.adjust);
    screens.set(game, screen);
    game.events.once('destroy', () => {
      game.events.off('three-render-budget', screen!.adjust);
      screens.get(game)?.dispose();
      screens.delete(game);
    });
  }
  return screen;
}

// A modest step at a time. Never upscale a small viewport, and return
// through the same rungs when the frame budget has recovered.
const desktopWidths = [960, 1120, 1280, 1440, 1600, 1920, 2240, 2560];
const tabletWidths = [736, 832, 960, 1120, 1280];
const integratedWidths = [544, 592, 640, ...tabletWidths];

export function nextSceneWidth(
  active: number,
  native: number,
  direction: -1 | 1,
  small = false,
  constrained = false,
): number {
  const widths = constrained ? integratedWidths : small ? tabletWidths : desktopWidths;
  if (direction < 0) return Math.min(native, widths.filter((w) => w < active).pop() ?? widths[0]!);
  return Math.min(native, widths.find((w) => w > active) ?? native);
}

/**
 * What one change of the frame budget does to the width of the world, or undefined when the scenery takes it. The
 * pixels above the full width go first and return last: a detailed island in 1920 pixels beats a bare one in 2560.
 */
export function sceneStep(
  quality: SceneQuality,
  current: number,
  native: number,
  direction: -1 | 1,
  fps: number,
  constrained = false,
  small = false,
): number | undefined {
  const full = Math.min(native, FULL_WIDTH);
  if (direction < 0 && current > full) return fps < 45 ? full : nextSceneWidth(current, native, -1, small, constrained);
  if (quality.adjust(direction, fps, current < full)) return;
  return nextSceneWidth(current, native, direction, small, constrained);
}

export class Screen {
  readonly renderer: T.WebGLRenderer;
  readonly finish: Finish | null;
  readonly tabletFinish: TabletFinish | null;
  private surfaces?: Surfaces;
  private readonly loading = new AbortController();
  private disposed = false;
  get textures(): Surfaces {
    if (!this.surfaces) throw new Error('Load the terrain before opening the scene');
    return this.surfaces;
  }
  readonly ready: Promise<void>;
  readonly small: boolean;
  private readonly limit: number;
  readonly quality: SceneQuality;
  readonly constrained: boolean;
  private readonly hud: HTMLCanvasElement;
  private readonly oldPosition: string;
  private readonly oldZ: string;
  private readonly observer: ResizeObserver;
  constructor(hud: HTMLCanvasElement) {
    this.hud = hud;
    this.oldPosition = hud.style.position;
    this.oldZ = hud.style.zIndex;
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas: pending,
      antialias: multisample,
      powerPreference: 'high-performance',
    }));
    pending = undefined;
    const gpu = graphicsName(renderer.getContext());
    this.constrained = constrainedRenderer(gpu);
    this.small = compactGraphics(navigator, undefined, gpu);
    this.limit = sceneLimit(this.small, gpu);
    this.cap = this.constrained ? 640 : sceneStart(gpu);
    this.ready = Surfaces.preload(renderer, this.loading).then((textures) => {
      if (this.disposed) {
        textures.dispose();
        return;
      }
      this.surfaces = textures;
      if (!renderer.getContext().isContextLost()) {
        for (const texture of Object.values(textures)) if (texture.image) renderer.initTexture(texture);
      }
    });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = this.constrained ? T.BasicShadowMap : T.PCFShadowMap;
    renderer.toneMapping = T.AgXToneMapping;
    renderer.toneMappingExposure = 1.4;
    this.finish = !this.small && renderer.extensions.has('EXT_color_buffer_float') ? new Finish(4) : null;
    this.tabletFinish = this.small && renderer.extensions.has('EXT_color_buffer_float') ? new TabletFinish() : null;
    const samples =
      this.tabletFinish && !this.constrained ? stageSamples(renderer.getContext() as WebGL2RenderingContext) : 0;
    this.quality = new SceneQuality(this.small, this.constrained, samples);
    renderer.info.autoReset = false;
    const canvas = renderer.domElement;
    canvas.dataset.world = 'three';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'fixed', pointerEvents: 'none', zIndex: '0' });
    hud.style.position = 'relative';
    hud.style.zIndex = '1';
    hud.parentElement!.appendChild(canvas);
    this.fit();
    this.observer = new ResizeObserver(this.fit);
    this.observer.observe(hud);
    this.observer.observe(hud.parentElement!);
    window.addEventListener('resize', this.fit);
    document.addEventListener('fullscreenchange', this.fit);
  }
  private cap = Infinity;
  private native = 0;
  readonly adjust = (direction: -1 | 1, fps = 50, answer = { changed: false }): void => {
    if (!this.native || this.renderer.getContext().isContextLost()) return;
    const current = Math.min(this.native, this.cap);
    // Keep the last two rungs available to iPads under sustained load.
    // The separate HUD stays at full size for text and touch targets.
    const next = sceneStep(this.quality, current, this.native, direction, fps, this.constrained, this.small);
    answer.changed = current !== next;
    if (next === undefined || current === next) return;
    this.cap = next === this.native ? Infinity : next;
    this.fit();
  };
  private fit = (): void => {
    const rect = this.hud.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const style = this.renderer.domElement.style;
    style.width = rect.width + 'px';
    style.height = rect.height + 'px';
    style.left = rect.x + 'px';
    style.top = rect.y + 'px';
    this.native = 16 * Math.max(1, Math.round(Math.min(rect.width * devicePixelRatio, this.limit) / 16));
    // Temporarily shrinking the window must not lose a measured GPU limit.
    const px = Math.min(this.native, this.cap) / 16;
    if (this.tabletFinish)
      this.tabletFinish.sharpness.value = spatialUpscaleStrength(
        px * 16,
        px * 9,
        rect.width * devicePixelRatio,
        rect.height * devicePixelRatio,
      );
    if (this.renderer.domElement.width !== px * 16) {
      this.renderer.setSize(px * 16, px * 9, false);
      // A new size clears the picture. Photo mode draws only on request, so it has to hear about it.
      this.renderer.domElement.dispatchEvent(new Event('sceneresize'));
    }
  };
  dispose(): void {
    this.observer.disconnect();
    window.removeEventListener('resize', this.fit);
    document.removeEventListener('fullscreenchange', this.fit);
    this.finish?.dispose();
    this.tabletFinish?.dispose();
    this.disposed = true;
    this.loading.abort();
    this.surfaces?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.hud.style.position = this.oldPosition;
    this.hud.style.zIndex = this.oldZ;
  }
}
