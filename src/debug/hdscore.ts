// The one HD score (eye check, 28 Nov 2026): texels per device pixel = native texels along the drawn axis divided by
// the device pixels it covers at the drawing buffer in use. Pure: shared by tools/hd/score.ts, tools/hd/walk.ts and
// the in-game overlay (src/debug/hdoverlay.ts). No Phaser, no DOM.

export type Mark = 'pass' | 'amber' | 'fail';
export type Tier = 1080 | 1440 | 2160;
export const TIERS: Tier[] = [1080, 1440, 2160];

/**
 * Pass and amber marks by drawing-buffer lines: 1.0 and 0.8 up to 1080 lines, 0.75 and 0.5 from 1440 lines. Between
 * them (the buffer follows the window, so any height occurs) the pass mark falls as 1080 / lines, the way a score
 * does, so art that passes at both ends passes at every height between.
 */
export function marksFor(lines: number): { pass: number; amber: number } {
  const t = Math.min(1, Math.max(0, (1 - 1080 / Math.max(lines, 1)) / 0.25));
  return { pass: 1 - 0.25 * t, amber: 0.8 - 0.3 * t };
}

/** Slack for rounding: a text canvas or a rounded constant lands a hair under a whole mark. */
const SLACK = 0.005;

export function markOf(score: number, lines: number): Mark {
  if (!Number.isFinite(score)) return 'pass';
  const m = marksFor(lines);
  return score >= m.pass - SLACK ? 'pass' : score >= m.amber - SLACK ? 'amber' : 'fail';
}

/** Detail factor: the map baker enlarges bridge art 1.5 times (tools/map/bake.ts), so only bridges lose a third. */
export function detailFactor(name: string): number {
  return /^bridge_/.test(name) ? 0.67 : 1;
}

/** Lossy WebP art keeps colour at half resolution: ground chunks, water.webp, painted buildings, portraits. */
export function isLossy(file: string): boolean {
  return /(^|\/)(assets\/)?(ground|buildings|portraits)\//.test(file) && !/glints/.test(file);
}

/**
 * Score at a buffer of the given lines from texels per logical pixel on the 1920 x 1080 logical screen
 * (r1080: what a 1080-line buffer at stretch 1 gives). stretch: device pixels per buffer pixel (1 when the
 * browser shows the buffer as it is; 1.35 for a 720-line buffer stretched over a maximised window).
 */
export function scoreAt(r1080: number, lines: number, name = '', stretch = 1): number {
  return ((r1080 * 1080) / lines / Math.max(stretch, 1e-9)) * detailFactor(name);
}

export function colourOf(score: number, file: string): number | null {
  return isLossy(file) ? score / 2 : null;
}

/** Device pixels per drawing-buffer pixel: CSS width of the canvas times devicePixelRatio over the buffer width. */
export function stretchOf(cssWidth: number, dpr: number, bufferWidth: number): number {
  return bufferWidth > 0 ? (cssWidth * dpr) / bufferWidth : 1;
}

/** The FPS readout: "60 FPS 1280x720 x1.35" (stretch left out when the buffer is shown 1:1). */
export function fpsLabel(fps: number, bufW: number, bufH: number, stretch: number, hd = false): string {
  const s = Math.abs(stretch - 1) < 0.005 ? '' : ' x' + stretch.toFixed(2);
  return Math.round(fps) + ' FPS ' + bufW + 'x' + bufH + s + (hd ? ' HD' : '');
}

/** The backtick cycle: off, FPS, FPS plus HD overlay, off. */
export type HdState = 0 | 1 | 2;
export function nextState(s: HdState): HdState {
  return ((s + 1) % 3) as HdState;
}

/** The overlay colour for a mark: red fail, amber amber, nothing at or above the pass mark. */
export function markColour(m: Mark): number | null {
  return m === 'fail' ? 0xff2a2a : m === 'amber' ? 0xffb000 : null;
}
