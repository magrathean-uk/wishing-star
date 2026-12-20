// An overhead exposure of the island models sits under the live map. The
// game still owns which cells have been seen, which regions shine and which
// bridges can be crossed. Only regenerate the cover on opening the map.
import type Phaser from 'phaser';
import type { AreaDef, Game } from '../../core/types.ts';
import { SEEN_CELL, seenAt, seenShare } from '../../core/island.ts';
import { noise, clamp, mix } from './land.ts';
import chartURL from './textures/chart.webp?url';
import cloudURL from './textures/clouds.webp?url';
import type { UI } from '../scenes/UI.ts';
import { text } from '../ui/kit.ts';
import { touchState } from '../input.ts';

type Canvas = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
function image(url: string): HTMLImageElement {
  const art = new Image();
  art.src = url;
  return art;
}
function paper(w: number, h: number): Canvas {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}

// Use a lower resolution feather mask so the cover remains cheap to rebuild
// after every discovery. Distort edges, leaving each cell centre unchanged.
function fog(g: Game, a: AreaDef): Canvas {
  const cols = Math.ceil(a.w / SEEN_CELL),
    rows = Math.ceil(a.h / SEEN_CELL);
  const known = new Uint8Array((cols + 2) * (rows + 2));
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (seenAt(g, i * SEEN_CELL, j * SEEN_CELL)) known[(j + 1) * (cols + 2) + i + 1] = 1;
    }
  const ctx = paper(a.w * 2, a.h * 2);
  const data = ctx.createImageData(a.w * 2, a.h * 2);
  for (let y = 0; y < 2 * a.h; y++) {
    for (let x = 0; x < 2 * a.w; x++) {
      const nx = (x + 0.5) / (SEEN_CELL * 2) + 0.5,
        ny = (y + 0.5) / (SEEN_CELL * 2) + 0.5;
      const ix = Math.floor(nx),
        iy = Math.floor(ny),
        k = ix + iy * (cols + 2),
        below = k + cols + 2;
      const f = mix(mix(known[k], known[k + 1], nx - ix), mix(known[below], known[below + 1], nx - ix), ny - iy);
      let alpha = 0;
      if (f < 1) {
        const v = (noise(x * 0.25, y * 0.25, 18) - 0.5) * 0.38 + (noise(x * 0.57, y * 0.57, 20) - 0.5) * 0.16;
        const t = clamp(1.29 - f * 2.24 + v);
        alpha = t * t * (3 - 2 * t);
      }
      data.data[4 * (x + y * 2 * a.w) + 3] = Math.round(255 * alpha);
    }
  }
  ctx.putImageData(data, 0, 0);
  return ctx;
}

function frame(ctx: Canvas, w: number, h: number): void {
  ctx.save();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#432c20';
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.strokeStyle = '#eabe77';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = '#ffd790';
  ctx.lineWidth = 1;
  ctx.strokeRect(9, 9, w - 18, h - 18);
  for (const [x, y, rot] of [
    [0, 0, 0],
    [w, 0, 1],
    [w, h, 2],
    [0, h, 3],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rot * TAU) / 4);
    ctx.fillStyle = '#224048';
    ctx.beginPath();
    ctx.moveTo(3, 3);
    ctx.lineTo(3, 58);
    ctx.quadraticCurveTo(9, 41, 32, 32);
    ctx.quadraticCurveTo(41, 9, 58, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffdc90';
    ctx.beginPath();
    ctx.translate(16, 16);
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 3.8 : 10;
      ctx.lineTo(Math.sin((i * TAU) / 8) * r, Math.cos((i * TAU) / 8) * r);
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function repairs(g: Game, area: AreaDef, ctx: Canvas, scale: number) {
  for (const { art, flag, rect } of area.barriers) {
    if (art !== 'broken_bridge' || !g.s.flags[flag]) continue;
    const { x, y, w, h } = rect;
    ctx.save();
    ctx.translate((x + w / 2) * scale, (y + h / 2) * scale);
    if (h > w) ctx.rotate(TAU / 4);
    const l = Math.max(w, h) * scale,
      d = Math.min(w, h) * scale;
    ctx.fillStyle = '#582c21';
    ctx.fillRect(-l / 2 - 1, -d / 2, l + 2, d);
    ctx.fillStyle = '#d7a167';
    for (let s = 0; s < l; s += 3.45) ctx.fillRect(-l / 2 + s, -d / 2 + 1.4, 2.9, d - 2.8);
    ctx.restore();
  }
}

export class Chart {
  readonly Lens = Magnifier;
  private readonly ground = image(chartURL);
  private readonly cover = image(cloudURL);
  get ready(): boolean {
    return this.ground.naturalWidth > 0 && this.cover.naturalWidth > 0;
  }
  draw(ctx: Canvas, g: Game, a: AreaDef, lit: Set<string>): void {
    const { width: w, height: h } = ctx.canvas;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.ground, 0, 0, w, h);
    const shade = paper(a.w, a.h);
    const dim = new Set(
      Object.values(g.c.regions)
        .filter((r) => !lit.has(r.id))
        .map((r) => r.code),
    );
    shade.fillStyle = 'rgba(32,42,72,0.52)';
    for (let y = 0; y < a.h; y++)
      for (let x = 0; x < a.w; x++) {
        if (dim.has(a.region[y][x])) shade.fillRect(x, y, 1, 1);
      }
    ctx.drawImage(shade.canvas, 0, 0, w, h);
    repairs(g, a, ctx, w / a.w);
    const clouds = paper(w, h);
    clouds.drawImage(this.cover, 0, 0, w, h);
    clouds.globalCompositeOperation = 'destination-in';
    clouds.drawImage(fog(g, a).canvas, 0, 0, w, h);
    ctx.shadowBlur = 21;
    ctx.shadowColor = '#2c1719ce';
    ctx.shadowOffsetY = 8;
    ctx.drawImage(clouds.canvas, 0, 0);
    ctx.restore();
    frame(ctx, w, h);
  }
}

type Position = { x: number; y: number };
const left = 1226,
  top = 462,
  w = 617,
  h = 188,
  scale = 2.75;
// Move a magnifying window without rebuilding the atlas or uncovering a
// single extra cell. The small marker stays on the hero as the lens moves.
export class Magnifier {
  readonly root: Phaser.GameObjects.Container;
  private readonly inset: Phaser.GameObjects.Image;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly origin: Position;
  private readonly home: Position;
  private readonly size: Position;
  private centre: Position;
  constructor(ui: UI, key: string, origin: Position, home: Position) {
    this.home = home;
    this.origin = origin;
    const g = ui.g;
    const root = (this.root = ui.add.container(0, 0));
    const trim = ui.add.graphics();
    trim.fillStyle(0x40291d).fillRoundedRect(left - 6, top - 6, w + 12, h + 12, 6);
    trim.lineStyle(2, 0xe1ad5e).strokeRoundedRect(left - 3, top - 3, w + 6, h + 6, 3);
    this.inset = ui.add.image(0, 0, key).setOrigin(0, 0);
    this.size = { x: this.inset.width, y: this.inset.height };
    this.inset.setScale(scale);
    const label = touchState.shown ? 'Tap to look closer' : 'Closer look';
    const tag = text(ui, left - 2, top - 62, label, 30, '#61422d');
    const share = seenShare(g);
    const count = text(
      ui,
      left + w,
      top - 62,
      (share === 1 ? 100 : Math.floor(share * 100)) + '% explored',
      30,
      '#35625c',
    ).setOrigin(1, 0);
    this.marks = ui.add.graphics();
    root.add([trim, this.inset, tag, count, this.marks]);
    this.centre = home;
    this.point(home);
    const canvas = ui.game.canvas;
    const select = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || ui.overlay == null || !root.active) return;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const x = ((e.clientX - left) * 1920) / width,
        y = ((e.clientY - top) * 1080) / height;
      if (x >= origin.x && x < origin.x + this.size.x && y >= origin.y && y < origin.y + this.size.y)
        this.point({ x, y });
    };
    canvas.addEventListener('pointerdown', select);
    root.once('destroy', () => canvas.removeEventListener('pointerdown', select));
  }
  move(dx: number, dy: number, reset: boolean) {
    if (reset) this.point(this.home);
    else if (dx || dy) this.point({ x: this.centre.x + dx * 36, y: this.centre.y + dy * 31 });
  }
  point(p: Position) {
    const { origin: o, marks: m } = this,
      cw = Math.ceil(w / scale),
      ch = Math.ceil(h / scale);
    const x = Math.max(0, Math.min(this.size.x - cw, Math.round(p.x - o.x - cw / 2)));
    const y = Math.max(0, Math.min(this.size.y - ch, Math.round(p.y - o.y - ch / 2)));
    this.centre = { x: o.x + x + cw / 2, y: o.y + y + ch / 2 };
    this.inset.setCrop(x, y, cw, ch).setPosition(left - x * scale, top - y * scale);
    m.clear();
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const i = o.x + x + (s === 1 ? cw : 0),
          j = o.y + y + (t === 1 ? ch : 0);
        for (const k of [0, 1]) {
          m.lineStyle(k ? 2 : 6, k ? 0xffdf93 : 0x40291d, 0.92);
          m.lineBetween(i, j, i - 18 * s, j);
          m.lineBetween(i, j, i, j - 13 * t);
        }
      }
    const u = (this.home.x - x - o.x) * scale,
      v = (this.home.y - y - o.y) * scale;
    if (u >= 13 && u <= w - 13 && v >= 13 && v <= h - 13) {
      m.fillStyle(0x43271a).fillCircle(left + u, top + v, 15);
      m.fillStyle(0xffffff).fillCircle(left + u, top + v, 13);
      m.fillStyle(0xe63946).fillCircle(left + u, top + v, 9);
    }
  }
}
