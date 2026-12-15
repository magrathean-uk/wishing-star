import type Phaser from 'phaser';

/** Asset families available for the applied WebGL drawing buffer. */
export type AssetTier = 'base' | 'ground' | 'hd';

export interface AssetTierSnapshot {
  readonly tier: AssetTier;
  /** Changes on tier or context validity changes, so consumers can reject stale asynchronous work. */
  readonly generation: number;
  /** False before the first applied WebGL buffer and while the context is lost. */
  readonly ready: boolean;
  readonly width: number;
  readonly height: number;
}

/** Stable high-resolution assets are requested only after the buffer remains at that tier for this long. */
export const ASSET_TIER_PROMOTION_MS = 300;

const EMPTY: AssetTierSnapshot = Object.freeze({ tier: 'base', generation: 0, ready: false, width: 0, height: 0 });
const states = new WeakMap<Phaser.Game, AssetTierController>();

/** Safe from boot onwards, including a renderer without WebGL. */
export function assetTierFor(game: Phaser.Game): AssetTierSnapshot {
  return states.get(game)?.snapshot ?? EMPTY;
}

/** Owned by the display. Dimensions passed here must be the applied drawing buffer, never CSS or device pixels. */
export class AssetTierController {
  private value: AssetTierSnapshot = EMPTY;
  private pending: AssetTier | null = null;
  private pendingMs = 0;

  get snapshot(): AssetTierSnapshot {
    return this.value;
  }

  applied(width: number, height: number): void {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      this.invalidate();
      return;
    }
    const desired: AssetTier = height >= 1800 ? 'hd' : height >= 1440 ? 'ground' : 'base';
    const rank = (tier: AssetTier) => (tier === 'hd' ? 2 : tier === 'ground' ? 1 : 0);
    const old = this.value;
    const tier = rank(desired) < rank(old.tier) ? desired : old.tier;
    this.value = {
      tier,
      generation: old.generation + (tier !== old.tier || !old.ready ? 1 : 0),
      ready: true,
      width,
      height,
    };
    if (rank(desired) <= rank(tier)) {
      this.pending = null;
      this.pendingMs = 0;
    } else if (this.pending !== desired) {
      this.pending = desired;
      this.pendingMs = 0;
    }
  }

  /** Called with active render-loop elapsed milliseconds. A long suspended frame does not promote a tier. */
  advance(deltaMs: number): void {
    if (!this.pending) return;
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) {
      this.pause();
      return;
    }
    this.pendingMs += deltaMs;
    if (this.pendingMs < ASSET_TIER_PROMOTION_MS) return;
    this.value = { ...this.value, tier: this.pending, generation: this.value.generation + 1 };
    this.pending = null;
    this.pendingMs = 0;
  }

  /** A hidden or paused display must settle again before an upward change. */
  pause(): void {
    this.pendingMs = 0;
  }

  invalidate(): void {
    this.pending = null;
    this.pendingMs = 0;
    if (!this.value.ready) return;
    this.value = { ...EMPTY, generation: this.value.generation + 1 };
  }
}

/** Register once before the renderer's ready event so callers can safely read during boot. */
export function installAssetTier(game: Phaser.Game): AssetTierController {
  const state = new AssetTierController();
  states.set(game, state);
  game.events.once('destroy', () => {
    state.invalidate();
    states.delete(game);
  });
  return state;
}
