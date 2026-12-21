// The book cover, character choice and live world share one rendering context.
// Scene changes drop only the objects belonging to that scene.
import type Phaser from 'phaser';
import * as T from 'three';
import { compactGraphics, constrainedRenderer, graphicsName, softwareRenderer } from './device.ts';
import { Finish, TabletFinish } from './finish.ts';
import { Surfaces } from './terrain.ts';

const screens = new WeakMap<Phaser.Game, Screen>();
let pending: HTMLCanvasElement | undefined;

// Request the real drawing surface before Phaser starts writing any
// state. Reuse it when the cover, or a direct visit, first needs Three.
export function openCanvas(allowSoftware: boolean): boolean {
  const canvas = document.createElement('canvas');
  try {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    if (!allowSoftware && softwareRenderer(graphicsName(gl))) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return false;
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
export function nextSceneWidth(active: number, native: number, direction: -1 | 1, constrained = false): number {
  const widths = constrained ? [736, 832, 960, 1120, 1280] : [960, 1120, 1280, 1440, 1600, 1920];
  if (direction < 0) return Math.min(native, widths.filter((w) => w < active).pop() ?? widths[0]!);
  return Math.min(native, widths.find((w) => w > active) ?? native);
}

export class Screen {
  readonly renderer: T.WebGLRenderer;
  readonly finish: Finish | null;
  readonly tabletFinish: TabletFinish | null;
  readonly textures: Surfaces;
  readonly ready: Promise<void>;
  readonly small: boolean;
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
      antialias: true,
      powerPreference: 'high-performance',
    }));
    pending = undefined;
    const gpu = graphicsName(renderer.getContext());
    this.constrained = constrainedRenderer(gpu);
    this.small = compactGraphics(navigator, undefined, gpu);
    if (this.constrained) this.cap = 960;
    ({ textures: this.textures, ready: this.ready } = Surfaces.preload(renderer));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.AgXToneMapping;
    renderer.toneMappingExposure = 1.4;
    this.finish = !this.small && renderer.extensions.has('EXT_color_buffer_float') ? new Finish(4) : null;
    this.tabletFinish = this.small && renderer.extensions.has('EXT_color_buffer_float') ? new TabletFinish() : null;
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
  readonly adjust = (direction: -1 | 1): void => {
    if (!this.native || this.renderer.getContext().isContextLost()) return;
    const current = Math.min(this.native, this.cap);
    const next = nextSceneWidth(current, this.native, direction, this.constrained);
    if (current === next) return;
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
    this.native = 16 * Math.max(1, Math.round(Math.min(rect.width * devicePixelRatio, this.small ? 1280 : 1920) / 16));
    if (this.native <= this.cap) this.cap = Infinity;
    const px = Math.min(this.native, this.cap) / 16;
    if (this.renderer.domElement.width !== px * 16) this.renderer.setSize(px * 16, px * 9, false);
  };
  dispose(): void {
    this.observer.disconnect();
    window.removeEventListener('resize', this.fit);
    document.removeEventListener('fullscreenchange', this.fit);
    this.finish?.dispose();
    this.tabletFinish?.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.hud.style.position = this.oldPosition;
    this.hud.style.zIndex = this.oldZ;
  }
}
