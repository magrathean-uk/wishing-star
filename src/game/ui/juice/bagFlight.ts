import type Phaser from 'phaser';
import { touchState } from '../../input.ts';
import { H, LAYER, setIcon, W } from '../kit.ts';
import type { UiFrame, UiJuiceModule, UiJuiceServices } from './director.ts';

const FLIGHTS = 4;
const TRAIL = 3;
const FLIGHT_S = 0.55;
const BUMP_S = 0.22;
const STAGGER_S = 0.08;
const BAG_X = W / 2 + 4 * 92 - 24;
const BAG_Y = H - 136;

/** Touch controls use viewport CSS pixels; the Phaser HUD uses logical pixels in the fitted canvas. */
export function touchBagDestination(canvas: HTMLCanvasElement): { x: number; y: number } | null {
  if (!touchState.shown || typeof document === 'undefined' || typeof window === 'undefined') return null;
  const root = document.querySelector<HTMLElement>('#touch.on');
  const button = root?.querySelector<HTMLElement>('[data-key="KeyE"]');
  if (!root || !button) return null;
  for (let element: HTMLElement | null = button; element; element = element.parentElement) {
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return null;
    if (element === root) break;
  }
  const rect = button.getBoundingClientRect();
  const fitted = canvas.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  if (
    ![cx, cy, rect.width, rect.height, fitted.left, fitted.top, fitted.width, fitted.height].every(Number.isFinite) ||
    rect.width <= 0 ||
    rect.height <= 0 ||
    fitted.width <= 0 ||
    fitted.height <= 0 ||
    cx < 0 ||
    cy < 0 ||
    cx >= window.innerWidth ||
    cy >= window.innerHeight
  )
    return null;
  return { x: ((cx - fitted.left) * W) / fitted.width, y: ((cy - fitted.top) * H) / fitted.height };
}

interface Flight {
  image: Phaser.GameObjects.Image;
  stars: Phaser.GameObjects.Image[];
  item: string;
  age: number;
  delay: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  active: boolean;
}

/** Item toasts keep their existing inventory and count handling. This only draws their journey. */
export function createBagFlight({ scene, world }: UiJuiceServices): UiJuiceModule {
  const flights: Flight[] = Array.from({ length: FLIGHTS }, () => ({
    image: scene.add.image(0, 0, '__DEFAULT').setScrollFactor(0).setDepth(LAYER.bits).setVisible(false),
    stars: Array.from({ length: TRAIL }, () =>
      scene.add.image(0, 0, 'fx_star').setScrollFactor(0).setDepth(LAYER.bits).setVisible(false),
    ),
    item: '',
    age: 0,
    delay: 0,
    fromX: 0,
    fromY: 0,
    toX: 0,
    toY: 0,
    active: false,
  }));
  const bumps = Array.from({ length: 8 }, () => ({
    image: scene.add.image(0, 0, 'ui_starbig').setScrollFactor(0).setDepth(LAYER.bits).setVisible(false),
    age: BUMP_S,
    item: '',
  }));
  const pending: string[] = [];
  const overflow = new Set<string>();

  function hideFlight(flight: Flight): void {
    flight.active = false;
    flight.image.setVisible(false);
    for (const star of flight.stars) star.setVisible(false);
  }

  function bump(frame: UiFrame, item: string): void {
    const slot = frame.hotbar.findIndex((entry) => entry.id === item && entry.img.visible);
    if (slot < 0) return;
    const halo = bumps[slot]!;
    halo.item = item;
    halo.age = 0;
  }

  function place(image: Phaser.GameObjects.Image, flight: Flight, progress: number): void {
    const t = Math.max(0, Math.min(1, progress));
    const ease = 1 - (1 - t) ** 2;
    image.setPosition(
      flight.fromX + (flight.toX - flight.fromX) * ease,
      flight.fromY + (flight.toY - flight.fromY) * ease - Math.sin(Math.PI * t) * 90,
    );
  }

  return {
    event(event, game) {
      if (
        event.t !== 'toast' ||
        event.kind !== 'item' ||
        !event.item ||
        !['play', 'fishing', 'build'].includes(game.rt.mode) ||
        game.rt.cut
      )
        return;
      if (pending.length < FLIGHTS) pending.push(event.item);
      else if (overflow.size < 8) overflow.add(event.item);
    },

    update(frame) {
      // A modal owns the screen. Hold active journeys and only begin them after it closes.
      if (frame.dt <= 0) return;
      if (frame.game.rt.cut || frame.game.rt.mode === 'cut' || frame.game.rt.mode === 'mini') {
        pending.length = 0;
        overflow.clear();
        for (const flight of flights) hideFlight(flight);
        for (const halo of bumps) halo.image.setVisible(false);
        return;
      }

      if (frame.game.rt.mode === 'talk' || frame.game.rt.mode === 'card') return;

      for (const item of overflow) bump(frame, item);
      overflow.clear();
      let order = 0;
      for (const item of pending) {
        const flight = flights.find((entry) => !entry.active);
        if (frame.reduced || !flight) {
          bump(frame, item);
          continue;
        }
        const from = world.toScreen(frame.game.s.x * 64, frame.game.s.y * 64);
        const slot = frame.hotbar.findIndex((entry) => entry.id === item && entry.img.visible);
        const target = slot < 0 ? null : frame.hotbar[slot]!.img;
        flight.item = item;
        flight.age = 0;
        flight.delay = order++ * STAGGER_S;
        flight.fromX = from.x;
        flight.fromY = from.y;
        const touchTarget = !target && touchState.shown ? touchBagDestination(scene.game.canvas) : null;
        flight.toX = target?.x ?? touchTarget?.x ?? BAG_X;
        flight.toY = target?.y ?? touchTarget?.y ?? BAG_Y;
        flight.active = true;
        setIcon(scene, flight.image, item, 42);
      }
      pending.length = 0;

      for (const flight of flights) {
        if (!flight.active) continue;
        if (frame.reduced) {
          bump(frame, flight.item);
          hideFlight(flight);
          continue;
        }
        flight.age += frame.dt;
        const elapsed = flight.age - flight.delay;
        if (elapsed < 0) continue;
        if (elapsed >= FLIGHT_S) {
          bump(frame, flight.item);
          hideFlight(flight);
          continue;
        }
        const progress = elapsed / FLIGHT_S;
        place(flight.image, flight, progress);
        flight.image.setVisible(true);
        flight.image.setAlpha(Math.min(1, (1 - progress) * 5));
        for (let i = 0; i < flight.stars.length; i++) {
          const star = flight.stars[i]!;
          const behind = progress - 0.08 * (i + 1);
          star.setVisible(behind > 0);
          if (behind > 0) {
            place(star, flight, behind);
            star.setDisplaySize(12 - i * 2, 12 - i * 2).setAlpha(0.45 - i * 0.1);
          }
        }
      }

      for (let i = 0; i < bumps.length; i++) {
        const halo = bumps[i]!;
        const slot = frame.hotbar[i];
        halo.age += frame.dt;
        const visible = halo.age < BUMP_S && !!slot?.img.visible && slot.id === halo.item;
        halo.image.setVisible(visible);
        if (visible) {
          const strength = 1 - halo.age / BUMP_S;
          const size = frame.reduced ? 60 : 60 + 10 * strength;
          halo.image
            .setPosition(slot.img.x, slot.img.y)
            .setDisplaySize(size, size)
            .setAlpha(frame.reduced ? 0.12 : 0.2 * strength);
        }
      }
    },

    destroy() {
      for (const flight of flights) {
        flight.image.destroy();
        for (const star of flight.stars) star.destroy();
      }
      for (const halo of bumps) halo.image.destroy();
    },
  };
}
