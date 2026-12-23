// The backtick readout for the owner: off, FPS, off; in development FPS plus the HD overlay comes third. A debug
// readout, not player text: it shows only after the key is pressed and costs nothing while off (the UI scene ticks it
// only while the FPS text shows).
// The overlay runs the in-page HD walk for the drawing buffer in use about twice a second: ground tinted, objects boxed,
// red for fail and amber for amber (src/debug/hdscore.ts); text and anything at or above the pass mark left alone.
import type Phaser from 'phaser';
import { fpsLabel, type HdState, markColour, nextState } from './hdscore.ts';
import { hdWalk } from './hdwalk.ts';

let state: HdState = 0;
let gfx: Phaser.GameObjects.Graphics | null = null;

export function hdState(): HdState {
  return state;
}

function drawOverlay(scene: Phaser.Scene): void {
  if (!gfx?.scene) gfx = scene.add.graphics().setName('__hd').setDepth(9999).setScrollFactor(0);
  const g = gfx;
  g.clear();
  const walk = hdWalk(scene.game);
  for (const r of walk.recs) {
    if (r.kind === 'text' || r.kind === 'vector' || r.kind === 'graphics') continue;
    const col = markColour(r.mark);
    if (col === null) continue;
    const pts = r.quad.map(([x, y]) => ({ x, y }));
    if (r.ground) {
      g.fillStyle(col, 0.25);
      g.fillPoints(pts, true);
    } else {
      g.fillStyle(col, 0.12);
      g.fillPoints(pts, true);
      g.lineStyle(2, col, 0.9);
      g.strokePoints(pts, true);
    }
  }
}

function label(scene: Phaser.Scene): string {
  const game = scene.game;
  const world = document.querySelector<HTMLCanvasElement>('canvas[data-world="three"]');
  if (world && state === 1) return Math.round(game.loop.actualFps) + ' FPS  ' + world.width + '×' + world.height;
  const canvas = game.canvas;
  const dpr = window.devicePixelRatio || 1;
  const stretch = (canvas.getBoundingClientRect().width * dpr) / (game.renderer.width || 1);
  return fpsLabel(game.loop.actualFps, game.renderer.width, game.renderer.height, stretch, state === 2);
}

/**
 * What the key shows next. The overlay is for development only: the key sits beside 1 on many keyboards, and a child who
 * hits it twice must not get coloured boxes over the game.
 */
export function keyState(s: HdState, dev: boolean): HdState {
  if (dev) return nextState(s);
  return s === 0 ? 1 : 0;
}

/** The backtick key: moves the cycle on and shows or hides the readout and overlay. */
export function hdKey(scene: Phaser.Scene, fpsText: Phaser.GameObjects.Text, show?: boolean): void {
  state = show === undefined ? keyState(state, import.meta.env.DEV) : show ? 1 : 0;
  fpsText.setVisible(state > 0);
  if (state > 0) fpsText.setText(label(scene));
  if (state === 2) drawOverlay(scene);
  else if (gfx) {
    gfx.destroy();
    gfx = null;
  }
}

/** Called about twice a second while the readout shows. */
export function hdTick(scene: Phaser.Scene, fpsText: Phaser.GameObjects.Text): void {
  fpsText.setText(label(scene));
  if (state === 2) drawOverlay(scene);
}
