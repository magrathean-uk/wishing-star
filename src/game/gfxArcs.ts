// Phaser's WebGL Graphics renderer, with sdfShapes off as in main.ts, steps every ARC at 1% of its sweep, so a 12 px corner gets
// as many points as a 400 px circle (about 101 a circle, about 410 a rounded rectangle), then Earcut and stroke
// quads run on all of them every frame. This wraps Graphics.renderWebGL so that, for the length of one render call,
// each ARC is replaced by LINE_TO points whose count follows the arc's size in drawing-buffer pixels. The renderer
// treats that run exactly as it treats an ARC: a LINE_TO with no open path starts one at the arc's first point, and
// otherwise joins it, so path continuation, direction, overshoot and the exact end point are kept. The command buffer
// itself is never changed, so Canvas 2D (Graphics.generateTexture), touch hit tests and debug tools see real arcs.
import type Phaser from 'phaser';

const ARC = 0;
const LINE_TO = 4;
const LINE_STYLE = 6;
const SAVE = 14;
const RESTORE = 15;
const SCALE = 17;
const GRADIENT_LINE_STYLE = 22;
/** Words each command takes after its own id, for commands this pass copies through unread. */
const ARGS: Record<number, number> = {
  1: 0,
  2: 0,
  3: 4,
  4: 2,
  5: 2,
  6: 3,
  7: 2,
  8: 0,
  9: 0,
  10: 6,
  11: 6,
  14: 0,
  15: 0,
  16: 2,
  17: 2,
  18: 1,
  21: 8,
  22: 6,
};
const PI2 = Math.PI * 2;

/** Largest gap between the true curve and its chords, in drawing-buffer pixels. */
export const ARC_TOLERANCE = 0.1;
/** Phaser's own count: never emit more points than the stock renderer did. */
export const ARC_MAX_SEGMENTS = 100;
/** Longest step even on a tiny radius, so small dots still read as round. */
const MAX_STEP = Math.PI / 8;

/**
 * Chords needed for an arc sweeping `sweep` radians at `radius` drawing-buffer pixels so that no point of the curve is
 * more than `tolerance` pixels from its chord: r (1 - cos(step / 2)) <= tolerance.
 */
export function arcSegments(sweep: number, radius: number, tolerance = ARC_TOLERANCE): number {
  const a = Math.abs(sweep);
  if (!(a > 0) || !Number.isFinite(a)) return 1;
  const r = Math.abs(radius);
  let step = MAX_STEP;
  if (r > tolerance) step = Math.min(step, 2 * Math.acos(1 - tolerance / r));
  const n = Math.ceil(a / step - 1e-9);
  return Math.max(2, Math.min(ARC_MAX_SEGMENTS, n));
}

/** Phaser's ARC sweep rule (GraphicsWebGLRenderer.js), unchanged: the signed angle from start to end. */
export function arcSweep(startAngle: number, endAngle: number, anticlockwise: boolean): number {
  let e = endAngle - startAngle;
  if (anticlockwise) {
    if (e < -PI2) e = -PI2;
    else if (e > 0) e = -PI2 + (e % PI2);
  } else if (e > PI2) e = PI2;
  else if (e < 0) e = PI2 + (e % PI2);
  return e;
}

/**
 * Appends to `out` the LINE_TO commands that stand for one ARC: its start, the inner points at k / n of the sweep while
 * k / n < 1 + overshoot (Phaser's loop, with an integer counter so no near-duplicate point lands on the end), then the
 * exact end. Returns the new length of `out`.
 */
export function pushArc(
  out: number[],
  len: number,
  x: number,
  y: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  anticlockwise: boolean,
  overshoot: number,
  scale: number,
  lineWidth: number,
  lineAlpha = 1,
): number {
  const sweep = arcSweep(startAngle, endAngle, anticlockwise);
  let n = arcSegments(sweep, (Math.abs(radius) + lineWidth / 2) * scale);
  // A see-through stroke wider than 2 px gets a join quad at every point (Phaser's StrokePath), and the joins
  // overlap. Keep them at most half a pixel apart at the stroke's edge, so the overlap stays the even haze that
  // Phaser's 100 points gave and does not bunch into ticks.
  if (lineWidth > 2 && lineAlpha < 1) {
    const joins = Math.ceil((Math.abs(sweep) * (lineWidth / 2) * scale) / 0.5);
    n = Math.min(ARC_MAX_SEGMENTS, Math.max(n, joins));
  }
  out[len++] = LINE_TO;
  out[len++] = x + Math.cos(startAngle) * radius;
  out[len++] = y + Math.sin(startAngle) * radius;
  const limit = 1 + (overshoot || 0);
  for (let k = 1; k / n < limit; k++) {
    const ta = sweep * (k / n) + startAngle;
    out[len++] = LINE_TO;
    out[len++] = x + Math.cos(ta) * radius;
    out[len++] = y + Math.sin(ta) * radius;
  }
  const te = sweep + startAngle;
  out[len++] = LINE_TO;
  out[len++] = x + Math.cos(te) * radius;
  out[len++] = y + Math.sin(te) * radius;
  return len;
}

/**
 * Copy of `commands` with every ARC expanded, written into `out` (reused between frames). `scale` is logical to
 * drawing-buffer pixels for this object; SCALE commands inside the buffer multiply it. Returns null when there is no ARC.
 */
export function expandArcs(commands: readonly unknown[], out: number[], scale: number): number[] | null {
  let hasArc = false;
  for (let i = 0; i < commands.length; i++) {
    const c = commands[i] as number;
    if (c === ARC) {
      hasArc = true;
      break;
    }
    const n = ARGS[c];
    if (n === undefined) return null; // An unknown command: leave the buffer to Phaser as it is.
    i += n;
  }
  if (!hasArc) return null;
  let len = 0;
  let lineWidth = 1;
  let lineAlpha = 1;
  let s = scale;
  const stack: number[] = [];
  for (let i = 0; i < commands.length; i++) {
    const c = commands[i] as number;
    if (c === ARC) {
      len = pushArc(
        out,
        len,
        commands[i + 1] as number,
        commands[i + 2] as number,
        commands[i + 3] as number,
        commands[i + 4] as number,
        commands[i + 5] as number,
        Boolean(commands[i + 6]),
        (commands[i + 7] as number) || 0,
        s,
        lineWidth,
        lineAlpha,
      );
      i += 7;
      continue;
    }
    const n = ARGS[c];
    if (n === undefined) return null;
    if (c === LINE_STYLE || c === GRADIENT_LINE_STYLE) {
      lineWidth = commands[i + 1] as number;
      lineAlpha = commands[i + (c === LINE_STYLE ? 3 : 6)] as number;
    } else if (c === SAVE) stack.push(s);
    else if (c === RESTORE) s = stack.pop() ?? scale;
    else if (c === SCALE) s *= Math.max(Math.abs(commands[i + 1] as number), Math.abs(commands[i + 2] as number));
    out[len++] = c;
    for (let k = 1; k <= n; k++) out[len++] = commands[i + k] as number;
    i += n;
  }
  out.length = len;
  return out;
}

function sameWords(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

type Matrix = { a: number; b: number; c: number; d: number };
const matScale = (m: Matrix) => Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));

let installed = false;

/** Install once, before the first frame; it covers every Graphics object in every scene. */
export function installGfxArcs(phaser: typeof Phaser): void {
  if (installed) return;
  const proto = phaser.GameObjects.Graphics.prototype as unknown as {
    renderWebGL: (renderer: unknown, src: unknown, context: unknown, ...rest: unknown[]) => void;
  };
  const original = proto.renderWebGL;
  if (typeof original !== 'function') return;
  installed = true;
  // One cache per Graphics object: the command words it was built from, the scale, and the expanded copy. Most
  // Graphics are drawn once, and the bag and mini-games redraw the same words every frame, so a word-for-word check
  // (cheap next to the cosines) usually reuses last frame's points.
  const cache = new WeakMap<object, { words: unknown[]; scale: number; out: number[] | null }>();
  const wrapped = function (this: unknown, renderer: unknown, src: unknown, context: unknown, ...rest: unknown[]) {
    const g = src as { commandBuffer: unknown[]; scaleX: number; scaleY: number };
    const commands = g.commandBuffer;
    if (commands.length === 0) return original.call(this, renderer, src, context, ...rest);
    const r = renderer as { width: number; projectionWidth?: number };
    const cam = (context as { camera: { matrix: Matrix } }).camera;
    const parentMatrix = rest[0];
    const buffer = r.projectionWidth ? r.width / r.projectionWidth : 1;
    const parent = parentMatrix ? matScale(parentMatrix as Matrix) : 1;
    const scale = buffer * matScale(cam.matrix) * parent * Math.max(Math.abs(g.scaleX), Math.abs(g.scaleY));
    let entry = cache.get(g);
    if (!entry || entry.scale !== scale || !sameWords(entry.words, commands)) {
      if (!entry) {
        entry = { words: [], scale, out: [] };
        cache.set(g, entry);
      }
      entry.scale = scale;
      entry.words.length = commands.length;
      for (let i = 0; i < commands.length; i++) entry.words[i] = commands[i];
      entry.out = expandArcs(commands, entry.out ?? [], scale);
    }
    const expanded = entry.out;
    if (!expanded) return original.call(this, renderer, src, context, ...rest);
    g.commandBuffer = expanded;
    try {
      original.call(this, renderer, src, context, ...rest);
    } finally {
      g.commandBuffer = commands;
    }
  };
  // Kept on the wrapper so a probe can draw the same frame both ways.
  proto.renderWebGL = Object.assign(wrapped, { original });
}
