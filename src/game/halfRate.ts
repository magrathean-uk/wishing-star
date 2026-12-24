import type Phaser from 'phaser';

/**
 * Half-rate drawing for 200 Hz and faster panels.
 *
 * World rules run on a fixed 60 Hz step with interpolation, so on G's 240 Hz panel every second draw shows the same
 * rules step at a slightly different blend and costs a full frame of JavaScript and GPU work. This gate sits between
 * requestAnimationFrame and Phaser's step: it measures the refresh rate from the rAF timestamps and, only when the
 * panel is steadily 200 Hz or faster, lets every second callback through. Draws stay on vsync because it decides
 * inside the rAF callback and never sleeps. On 60 to 175 Hz screens it lets every callback through.
 *
 * A slow machine cannot switch it on: rAF never fires faster than the panel, so a median interval of 5 ms or less
 * needs a fast panel, and a machine that misses vsyncs fails the steadiness test.
 *
 * Setting a canvas's width or height clears its drawing buffer (display.ts does it on a resize), so the callback after
 * any change of size always draws: a skipped one would let a blank refresh reach the screen.
 */

/** Intervals measured before each decision (a quarter of a second at 240 Hz). */
const WINDOW = 60;
/** Switch on at a median interval of this or less (200 Hz). */
const ON_MS = 5.0;
/** Switch off above this (about 182 Hz), so a 200 Hz panel with noisy timestamps does not flicker. */
const OFF_MS = 5.5;
/** Share of intervals within 25% of the median for the rate to count as steady. */
const STEADY = 0.8;
/** Fast, steady windows in a row needed to switch on. */
const WINDOWS_TO_ARM = 2;
/** A gap longer than this (a pause, a hidden tab, a wake) clears the measurement and draws at once. */
const GAP_MS = 100;

export class HalfRate {
  private readonly ring = new Float64Array(WINDOW);
  private count = 0;
  private prev = Number.NaN;
  private lastDraw = Number.NEGATIVE_INFINITY;
  private fast = 0;
  private period = 0;
  private active = false;
  private width = Number.NaN;
  private height = Number.NaN;

  /** True while it draws every second refresh. */
  get on(): boolean {
    return this.active;
  }

  /**
   * Called with each rAF timestamp and the drawing buffer's size at that moment; true means run Phaser's step for this
   * callback. A size different from the last callback's always draws.
   */
  decide(time: number, width = 0, height = 0): boolean {
    const resized = width !== this.width || height !== this.height;
    this.width = width;
    this.height = height;
    const d = time - this.prev;
    this.prev = time;
    if (!(d > 0) || d > GAP_MS) {
      this.count = 0;
      this.fast = 0;
      this.active = false;
      this.lastDraw = time;
      return true;
    }
    this.ring[this.count++] = d;
    if (this.count === WINDOW) this.judge();
    if (resized || !this.active || time - this.lastDraw >= 1.5 * this.period) {
      // Reset rather than add the period, so a missed vsync draws on the next one and the gate stays on the grid.
      this.lastDraw = time;
      return true;
    }
    return false;
  }

  private judge(): void {
    this.count = 0;
    const sorted = Array.from(this.ring).sort((a, b) => a - b);
    const median = sorted[WINDOW >> 1]!;
    let near = 0;
    for (const d of this.ring) if (Math.abs(d - median) <= 0.25 * median) near++;
    if (this.active) {
      if (median > OFF_MS) {
        this.active = false;
        this.fast = 0;
      } else this.period = median;
      return;
    }
    if (median <= ON_MS && near >= STEADY * WINDOW) {
      this.fast++;
      if (this.fast >= WINDOWS_TO_ARM) {
        this.active = true;
        this.period = median;
      }
    } else this.fast = 0;
  }
}

export interface HalfRateGame {
  readonly loop: Phaser.Core.TimeStep;
  readonly canvas?: HTMLCanvasElement | null;
}

/**
 * Wrap the game loop's step once. Call it right after new Phaser.Game, before the loop starts: TimeStep.start and
 * wake bind this.step when no fps.limit is set (TimeStep.js start and wake), so the wrapper is what rAF calls. Do not
 * set fps.limit, or Phaser binds stepLimitFPS instead. The canvas gets data-half-rate="on" or "off" once it exists,
 * for bots and devtools, and its width and height go to the gate on every callback. Returns the gate, or null when the
 * loop is already wrapped.
 */
export function installHalfRate(game: HalfRateGame): HalfRate | null {
  const loop = game.loop;
  if (Object.hasOwn(loop, 'step')) return null;
  const step = loop.step;
  const gate = new HalfRate();
  let shown: boolean | undefined;
  // found lazily: the canvas does not exist yet when this is installed; kept once found
  let canvas: HTMLCanvasElement | null | undefined;
  let badFrames = 0;
  loop.step = function halfRateStep(time: number): void {
    canvas ??= game.canvas;
    const draw = gate.decide(time, canvas?.width ?? 0, canvas?.height ?? 0);
    if (canvas && gate.on !== shown) {
      canvas.dataset.halfRate = gate.on ? 'on' : 'off';
      shown = gate.on;
    }
    if (!draw) return;
    try {
      step.call(loop, time);
    } catch (err) {
      // Phaser asks for the next frame only when this one returns: one error would freeze the game for good.
      if (badFrames++ < 5) console.error(err);
    }
  };
  return gate;
}
