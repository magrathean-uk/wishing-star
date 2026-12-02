import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { FrameBudget } from '../src/game/display.ts';
import { HalfRate, installHalfRate } from '../src/game/halfRate.ts';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * rAF timestamps on a panel's vsync grid. jitter: timestamp noise in ms; miss: the chance a frame overruns and skips
 * the next vsync; start: the time of vsync 0.
 */
function vsync(
  hz: number,
  seconds: number,
  opts: { jitter?: number; miss?: number; seed?: number; start?: number } = {},
) {
  const { jitter = 0.15, miss = 0, seed = 1, start = 0 } = opts;
  const r = rng(seed);
  const p = 1000 / hz;
  const out: number[] = [];
  let k = 0;
  for (let i = 0; i < hz * seconds; i++) {
    k++;
    if (r() < miss) k++;
    out.push(start + k * p + (r() * 2 - 1) * jitter);
  }
  return out;
}

/** Runs timestamps through a gate: which callbacks drew, and whether it was on at each. */
function run(ts: number[], gate = new HalfRate()) {
  const draws: number[] = [];
  const on: boolean[] = [];
  for (const t of ts) {
    if (gate.decide(t)) draws.push(t);
    on.push(gate.on);
  }
  return { draws, on, gate };
}

const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]!);

describe('half-rate gate', () => {
  it('leaves 60 to 175 Hz panels alone', () => {
    for (const hz of [60, 100, 120, 144, 165, 175]) {
      const ts = vsync(hz, 20);
      const { draws, on } = run(ts);
      expect(draws.length, `${hz} Hz`).toBe(ts.length);
      expect(on, `${hz} Hz`).not.toContain(true);
    }
  });

  it('draws every second refresh on 200, 240 and 360 Hz panels', () => {
    for (const hz of [200, 240, 360]) {
      const ts = vsync(hz, 20);
      const { draws, gate } = run(ts);
      expect(gate.on, `${hz} Hz`).toBe(true);
      const late = gaps(draws.filter((t) => t >= 1000));
      for (const g of late) expect(Math.abs(g - 2000 / hz), `${hz} Hz`).toBeLessThan(0.5);
      expect(late.length, `${hz} Hz`).toBeGreaterThan((hz / 2) * 18);
    }
  });

  it('never switches on for a slow machine', () => {
    const cases = [
      vsync(240, 20, { miss: 0.4, seed: 7 }),
      vsync(240, 20, { miss: 0.7, seed: 7 }),
      vsync(60, 20, { miss: 0.3, seed: 9 }),
      vsync(144, 20, { miss: 0.5, seed: 9 }),
    ];
    // a machine managing about 30 FPS on a 240 Hz panel: each frame takes 7 to 9 vsyncs
    const r = rng(3);
    const thirty: number[] = [];
    for (let k = 0, i = 0; i < 600; i++) {
      k += 7 + Math.floor(r() * 3);
      thirty.push(k * (1000 / 240));
    }
    cases.push(thirty);
    for (const ts of cases) {
      const { draws, on } = run(ts);
      expect(on).not.toContain(true);
      expect(draws.length).toBe(ts.length);
    }
  });

  it('needs two fast windows in a row, so one burst of quick callbacks does not switch it on', () => {
    // a quarter second of 240 Hz callbacks after each 60 Hz second, over and over
    const ts: number[] = [];
    let t = 0;
    for (let round = 0; round < 10; round++) {
      for (const x of vsync(60, 1, { start: t, seed: round })) ts.push(x);
      t = ts.at(-1)!;
      for (const x of vsync(240, 0.25, { start: t, seed: round + 50 })) ts.push(x);
      t = ts.at(-1)!;
    }
    const { on } = run(ts);
    expect(on).not.toContain(true);
  });

  it('stays on when a 200 Hz panel drifts a little slower (hysteresis)', () => {
    const a = vsync(200, 5);
    const b = vsync(190, 5, { start: a.at(-1)!, seed: 2 });
    const { gate, on } = run(a);
    expect(gate.on).toBe(true);
    const after = run(b, gate);
    expect(after.on).not.toContain(false);
    expect(on.at(-1)).toBe(true);
  });

  it('switches off within a second and a half when the window moves to a slower screen', () => {
    for (const hz of [60, 165]) {
      const a = vsync(240, 10);
      const t0 = a.at(-1)!;
      const { gate } = run(a);
      expect(gate.on).toBe(true);
      const b = vsync(hz, 5, { start: t0, seed: 4 });
      const after = run(b, gate);
      const late = b.filter((t) => t > t0 + 1500);
      expect(after.on.slice(b.length - late.length), `${hz} Hz`).not.toContain(true);
      expect(
        after.draws.filter((t) => t > t0 + 1500),
        `${hz} Hz`,
      ).toEqual(late);
    }
  });

  it('draws at once after a long gap and measures again', () => {
    const a = vsync(240, 5);
    const { gate } = run(a);
    expect(gate.on).toBe(true);
    const t = a.at(-1)! + 500;
    expect(gate.decide(t)).toBe(true);
    expect(gate.on).toBe(false);
    const b = vsync(240, 5, { start: t, seed: 5 });
    expect(run(b, gate).gate.on).toBe(true);
  });

  it('draws and measures again when a timestamp goes backwards', () => {
    const a = vsync(240, 5);
    const { gate } = run(a);
    expect(gate.on).toBe(true);
    expect(gate.decide(a.at(-1)! - 2)).toBe(true);
    expect(gate.on).toBe(false);
  });

  it('draws the callback after any change of drawing buffer size, even one it would skip', () => {
    const ts = vsync(240, 5);
    const gate = new HalfRate();
    let w = 1280;
    let h = 720;
    const sizes: [number, number][] = [
      [1920, 1080],
      [1920, 1081],
      [1921, 1081],
      [1, 1],
      [1, 1],
    ];
    let last = false;
    let checked = 0;
    let next = 0;
    for (const [i, t] of ts.entries()) {
      // once on, change the size on a callback the gate would otherwise skip (the one after a draw)
      const due = gate.on && last && i > ts.length / 2 && next < sizes.length && i % 7 === 0;
      const before = [w, h];
      if (due) [w, h] = sizes[next++]!;
      const draw = gate.decide(t, w, h);
      if (due && (w !== before[0] || h !== before[1])) {
        expect(draw, `resize to ${w}x${h}`).toBe(true);
        checked++;
      }
      last = draw;
    }
    expect(checked).toBe(4);
    // and the size staying put keeps it at half rate
    expect(gate.on).toBe(true);
    const later = run(vsync(240, 2, { start: ts.at(-1)!, seed: 8 }), gate).draws;
    expect(later.length).toBeLessThan(260);
  });

  it('keeps to vsync when the machine misses the odd frame', () => {
    const ts = vsync(240, 20, { miss: 0.05, seed: 11 });
    const { draws, gate } = run(ts);
    expect(gate.on).toBe(true);
    // a draw is two refreshes apart, or three when a missed vsync falls between: never a fraction of one
    for (const g of gaps(draws.filter((t) => t >= 1000))) {
      const refreshes = g / (1000 / 240);
      expect(Math.abs(refreshes - Math.round(refreshes))).toBeLessThan(0.15);
      expect(Math.round(refreshes)).toBeGreaterThanOrEqual(2);
      expect(Math.round(refreshes)).toBeLessThanOrEqual(3);
    }
  });
});

interface TimeStepLike {
  step(time: number): void;
  start(cb: (time: number, delta: number) => void): void;
  sleep(): void;
  wake(seamless?: boolean): void;
  actualFps: number;
}

describe("installHalfRate on Phaser's real loop", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function fakeWindow() {
    const clock = { now: 0, pending: null as ((t: number) => void) | null };
    vi.stubGlobal('window', {
      performance: { now: () => clock.now },
      requestAnimationFrame: (cb: (t: number) => void) => {
        clock.pending = cb;
        return 1;
      },
      cancelAnimationFrame: () => {
        clock.pending = null;
      },
      setTimeout: () => 0,
    });
    const feed = (ts: number[]) => {
      for (const t of ts) {
        clock.now = t;
        const cb = clock.pending;
        if (!cb) throw new Error('no rAF callback pending');
        clock.pending = null;
        cb(t);
      }
    };
    return { clock, feed };
  }

  function makeLoop(): TimeStepLike {
    const TimeStep = createRequire(import.meta.url)('phaser/src/core/TimeStep.js');
    return new TimeStep({}, { target: 60, smoothStep: false, forceSetTimeOut: false }) as TimeStepLike;
  }

  it('gates what start and wake bind: deltas of 8.33 ms and 120 FPS at 240 Hz', () => {
    const { clock, feed } = fakeWindow();
    const loop = makeLoop();
    const game = { loop: loop as unknown as Phaser.Core.TimeStep, canvas: undefined as HTMLCanvasElement | undefined };
    expect(installHalfRate(game)).not.toBeNull();
    const steps: { time: number; delta: number }[] = [];
    loop.start((time, delta) => steps.push({ time, delta }));

    const a = vsync(240, 60);
    feed(a);
    const late = steps.filter((s) => s.time >= 1000);
    expect(late.length).toBeGreaterThan(120 * 58);
    for (const s of late) expect(Math.abs(s.delta - 1000 / 120)).toBeLessThan(0.5);
    expect(loop.actualFps).toBeCloseTo(120, -1);
    expect(Math.abs(loop.actualFps - 120)).toBeLessThan(3);

    // FrameBudget fed the drawn deltas: no false fallback, and the cautious recovery still comes
    const budget = new FrameBudget();
    const verdicts = steps.map((s) => budget.sample(s.delta));
    expect(verdicts).not.toContain(-1);
    expect(verdicts).toContain(1);

    // sleep and wake (touch.ts does this): wake binds the step again, and it must still be the gate
    loop.sleep();
    expect(clock.pending).toBeNull();
    clock.now = a.at(-1)! + 3000;
    loop.wake();
    const from = steps.length;
    feed(vsync(240, 10, { start: clock.now, seed: 6 }));
    const woke = steps.slice(from).filter((s) => s.time >= clock.now - 9000);
    expect(woke.length).toBeGreaterThan(120 * 8);
    expect(woke.length).toBeLessThan(120 * 11);
    for (const s of woke) expect(Math.abs(s.delta - 1000 / 120)).toBeLessThan(0.5);
    expect(Math.abs(loop.actualFps - 120)).toBeLessThan(3);
  });

  it('marks the canvas only once it exists, and wraps the loop once', () => {
    const { feed } = fakeWindow();
    const loop = makeLoop();
    let reads = 0;
    let canvas: { dataset: Record<string, string> } | undefined;
    const game = {
      loop: loop as unknown as Phaser.Core.TimeStep,
      get canvas() {
        reads++;
        return canvas as unknown as HTMLCanvasElement | undefined;
      },
    };
    expect(installHalfRate(game)).not.toBeNull();
    expect(installHalfRate(game)).toBeNull();
    expect(reads).toBe(0);
    const steps: number[] = [];
    loop.start((time) => steps.push(time));
    const a = vsync(240, 2);
    feed(a.slice(0, 30));
    canvas = { dataset: {} };
    feed(a.slice(30, 40));
    expect(canvas.dataset.halfRate).toBe('off');
    const readsOnceFound = reads;
    feed(a.slice(40));
    expect(canvas.dataset.halfRate).toBe('on');
    // found once, then kept: not read through the game on every callback
    expect(reads).toBe(readsOnceFound);
    // draws every second refresh once on
    expect(steps.filter((t) => t >= 1000).length).toBeGreaterThan(115);
  });
});
