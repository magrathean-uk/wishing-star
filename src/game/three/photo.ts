import './photo.css';
import type { Game } from '../../core/types.ts';
import { prefersLessMotion } from '../puppet.ts';
import { touchState } from '../input.ts';
import type { Framing } from './camera.ts';
import type { Stage } from './stage.ts';

const drawings = {
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0M18 10h.2',
  leave: 'M10 5l-7 7 7 7M4 12h16',
  left: 'M7 8 2 12l5 4M3 12c1-7 18-7 18 0 0 3-5 5-11 5',
  right: 'M17 8l5 4-5 4M21 12C20 5 3 5 3 12c0 3 5 5 11 5',
  raise: 'M5 15l7-7 7 7',
  lower: 'M5 9l7 7 7-7',
  closer: 'M5 12h14M12 5v14',
  wider: 'M5 12h14',
  reset: 'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  hero: 'M5 21a7 7 0 0 1 14 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  hide: 'M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};
const icon = (name: keyof typeof drawings) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${drawings[name]}"/></svg>`;
const button = (name: keyof typeof drawings, title: string, label = '') =>
  `<button type="button" data-action="${name}" aria-label="${title}" title="${title}" class="${name === 'save' ? 'gold' : ''}">${icon(name)}${label ? ' <span>' + label + '</span>' : ''}</button>`;
const bounded = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const radians = Math.PI / 180;
const moves = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'Equal',
  'Minus',
  'NumpadAdd',
  'NumpadSubtract',
]);
const shortcuts: Record<string, keyof typeof drawings> = {
  KeyC: 'leave',
  Escape: 'leave',
  KeyX: 'leave',
  KeyP: 'leave',
  Enter: 'save',
  Space: 'save',
  KeyH: 'hide',
  Digit0: 'reset',
  Digit1: 'hero',
  Home: 'reset',
};
type Touch = { x: number; y: number };

export interface PhotoEntry {
  request(): void;
}

// An orbit of the current 3D world. Nothing in this controller is part of a
// save, the in-story album, or a character's state. No image leaves the device.
export class PhotoMode {
  private readonly root = document.createElement('div');
  private readonly frame: HTMLElement;
  private readonly status: HTMLOutputElement;
  private readonly held = new Set<string>();
  private readonly pointers = new Map<number, Touch>();
  private readonly stop = new AbortController();
  private readonly observer: ResizeObserver;
  private readonly home: Framing;
  private pose: Framing;
  private readonly world: Stage;
  private readonly game: Game;
  private readonly done: () => void;
  private readonly canvas: HTMLCanvasElement;
  private dirty = true;
  private hidden = false;
  private pan = false;
  private moved = 0;
  private busy = false;
  private dismiss = 0;
  constructor(world: Stage, g: Game, hud: HTMLCanvasElement, done: () => void) {
    this.world = world;
    this.game = g;
    this.canvas = hud;
    this.done = done;
    this.home = world.frame();
    this.pose = { ...this.home };
    this.root.id = 'star-photo';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Photo mode');
    this.root.setAttribute('aria-modal', 'true');
    this.root.tabIndex = -1;
    this.root.innerHTML = `<div class="frame">
      <header>
        <article>${icon('camera')}Photo mode</article>
        <div class="hint">${touchState.shown ? 'Drag to turn · Pinch to zoom · Tap to hide' : 'Drag to turn · WASD to move · Scroll to zoom · H to hide'}</div>
        <section>${button('hide', 'Hide controls')}${button('leave', 'Back to game', 'Back to game')}</section>
      </header>
      <footer><output aria-live="polite"></output>
        <nav aria-label="Camera controls">
        ${button('left', 'Turn left')}${button('right', 'Turn right')}${button('raise', 'Raise camera')}${button('lower', 'Lower camera')}
        <i></i>${button('wider', 'Zoom out')}${button('closer', 'Zoom in')}
        <i></i>${button('hero', 'Centre on hero', 'Hero')}${button('reset', 'Reset camera', 'Reset')}
        ${button('save', 'Save photo', 'Save photo')}
        </nav>
      </footer></div>`;
    this.frame = this.root.querySelector('.frame')!;
    this.status = this.root.querySelector('output')!;
    const { signal } = this.stop;
    this.root.addEventListener('click', this.click, { signal });
    this.root.addEventListener('pointerdown', this.start, { signal });
    this.root.addEventListener('pointermove', this.move, { signal });
    this.root.addEventListener('pointerup', this.release, { signal });
    this.root.addEventListener('pointercancel', this.cancel, { signal });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener('wheel', this.wheel, { signal, capture: true, passive: false });
    window.addEventListener('keydown', this.keyboard, { signal, capture: true });
    window.addEventListener('keyup', this.keyboard, { signal, capture: true });
    window.addEventListener('blur', this.blur, { signal });
    window.addEventListener('resize', this.fit, { signal });
    document.addEventListener('fullscreenchange', this.fit, { signal });
    document.documentElement.dataset.starPhoto = 'on';
    document.body.appendChild(this.root);
    this.observer = new ResizeObserver(this.fit);
    this.observer.observe(this.canvas);
    this.observer.observe(this.canvas.parentElement!);
    const scene = document.querySelector('canvas[data-world=three]');
    scene?.addEventListener('webglcontextrestored', this.fit, { signal });
    scene?.addEventListener('sceneresize', this.fit, { signal });
    this.fit();
    this.root.focus({ preventScroll: true });
  }
  private fit = () => {
    const r = this.canvas.getBoundingClientRect();
    Object.assign(this.frame.style, {
      left: r.x + 'px',
      top: r.y + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
    });
    this.dirty = true;
  };
  private point(dx: number, dy: number, zoom: number) {
    const v = this.pose;
    v.yaw = (v.yaw + dx) % 360;
    const interior = this.game.c.areas[this.game.s.area]!.indoor;
    const minPitch = interior ? 31 : 23;
    const maxWidth = Math.max(this.home.width, 10);
    v.pitch = bounded(v.pitch + dy, minPitch, 72);
    // A low camera sees more ground than an overhead one. Keep the
    // picture inside the scenery that was visible when time stopped.
    const cap = bounded(Math.sin(v.pitch * radians) * 1.79, 0.66, 1);
    v.width = bounded(v.width * Math.exp(zoom), 3.63, maxWidth * cap);
    this.dirty = true;
  }
  private translate(across: number, along: number) {
    const v = this.pose;
    const angle = v.yaw * radians,
      span = this.home.width * 0.15;
    v.x = bounded(v.x + across * Math.cos(angle) - along * Math.sin(angle), this.home.x - span, this.home.x + span);
    v.z = bounded(v.z - across * Math.sin(angle) - along * Math.cos(angle), this.home.z - span, this.home.z + span);
    this.dirty = true;
  }
  private click = (e: MouseEvent) => {
    const action = (e.target as Element).closest<HTMLButtonElement>('button')?.dataset.action;
    if (action) this.press(action);
  };
  private press(action: string): void {
    switch (action) {
      case 'leave':
        this.done();
        return;
      case 'save':
        this.save();
        return;
      case 'hide':
        this.hidden = !this.hidden;
        this.root.classList.toggle('quiet', this.hidden);
        this.root.focus({ preventScroll: true });
        return;
      case 'reset':
        this.pose = { ...this.home };
        this.dirty = true;
        return;
      case 'hero': {
        this.pose = this.world.subject();
        this.dirty = true;
        return;
      }
      case 'left':
        this.point(-15, 0, 0);
        break;
      case 'right':
        this.point(15, 0, 0);
        break;
      case 'raise':
        this.point(0, 6, 0);
        break;
      case 'lower':
        this.point(0, -6, 0);
        break;
      case 'closer':
        this.point(0, 0, -0.218);
        break;
      case 'wider':
        this.point(0, 0, 0.218);
        break;
    }
  }
  private keyboard = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const code = e.code;
    e.stopImmediatePropagation();
    if (code === 'Tab') {
      if (e.type === 'keydown') {
        e.preventDefault();
        if (this.hidden) this.press('hide');
        const list = Array.from(this.root.querySelectorAll('button'));
        const i = document.activeElement instanceof HTMLButtonElement ? list.indexOf(document.activeElement) : -1;
        list[((i < 0 && e.shiftKey ? 0 : i) + (e.shiftKey ? -1 : 1) + list.length) % list.length]!.focus();
      }
      return;
    }
    if ((code === 'Space' || code === 'Enter') && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (e.type === 'keyup') {
      this.held.delete(code);
      return;
    }
    if (e.repeat) return;
    if (moves.has(code)) {
      this.held.add(code);
      this.motion(0.031);
    } else if (shortcuts[code]) this.press(shortcuts[code]);
  };
  private wheel = (e: WheelEvent) => {
    if (e.metaKey) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    this.point(0, 0, bounded(e.deltaY * (e.ctrlKey ? 0.011 : 0.0019), -0.3, 0.3));
  };
  private blur = () => {
    this.pointers.clear();
    this.held.clear();
  };
  private start = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    this.root.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pan = e.shiftKey || e.button === 2;
    this.moved = this.pointers.size > 1 ? 10 : 0;
  };
  private move = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x,
      dy = e.clientY - prev.y;
    this.moved += Math.abs(dx) + Math.abs(dy);
    const w = Math.max(260, this.frame.clientWidth);
    const other = [...this.pointers.values()].find((p) => p !== prev);
    if (other) {
      const old = Math.hypot(prev.x - other.x, prev.y - other.y);
      const next = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (old > 8 && next > 8) this.point(0, 0, Math.log(old / next));
    } else if (this.pan) {
      const scale = this.pose.width / w;
      this.translate(-dx * scale, dy * scale);
    } else this.point((-dx * 244) / w, (dy * 128) / w, 0);
    prev.x = e.clientX;
    prev.y = e.clientY;
  };
  private release = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.moved < 5 && !this.pointers.size) this.press('hide');
  };
  private cancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
  };
  private motion(dt: number) {
    const on = (code: string) => Number(this.held.has(code));
    const dx = on('ArrowRight') - on('ArrowLeft'),
      dy = on('ArrowUp') - on('ArrowDown');
    const zoom = on('Minus') + on('NumpadSubtract') - on('Equal') - on('NumpadAdd');
    if (dx || dy || zoom) this.point(dx * 93 * dt, dy * 48 * dt, zoom * dt * 1.32);
    const a = on('KeyD') - on('KeyA'),
      b = on('KeyW') - on('KeyS');
    if (a || b) this.translate(a * dt * this.pose.width * 0.41, b * dt * this.pose.width * 0.41);
  }
  update(dt: number) {
    if (this.held.size) this.motion(Math.min(dt, 0.05));
    if (!this.dirty) return;
    this.world.still(this.game, this.pose, prefersLessMotion());
    this.dirty = false;
  }
  private message(text: string) {
    this.status.textContent = text;
    window.clearTimeout(this.dismiss);
    this.dismiss = window.setTimeout(() => (this.status.textContent = ''), 2500);
  }
  private save() {
    if (this.busy) return;
    const name = 'Wishing-Star-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.png';
    const fail = () => {
      this.busy = false;
      this.message('Could not make the picture. Try again.');
    };
    try {
      this.busy = true;
      const copy = this.world.still(this.game, this.pose, prefersLessMotion(), true);
      this.dirty = true;
      this.update(0);
      copy.toBlob((blob) => {
        this.busy = false;
        if (!blob) {
          fail();
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = name;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
        if (this.root.isConnected) this.message('Photo ready · 1920 × 1080');
      }, 'image/png');
    } catch {
      this.dirty = true;
      fail();
    }
  }
  dispose() {
    this.stop.abort();
    this.observer.disconnect();
    window.clearTimeout(this.dismiss);
    delete document.documentElement.dataset.starPhoto;
    this.root.remove();
  }
}
