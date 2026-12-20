import * as T from 'three';
import { MEET, RACE_BOX } from '../meet/visit.ts';
import type { Land } from './land.ts';
import { bake, Sculpture } from './sculpt.ts';

/** Same start box and finish plane as the room. The whole chalk drawing
 * is one mesh. Short blocks follow the land even where the dirt path dips. */
export function chalk(land: Land, material: T.Material) {
  const mark = new Sculpture();
  const x1 = RACE_BOX.x1,
    x2 = MEET.places.race_finish!.x,
    ink = 0x2b4055,
    chalk = 0xfff8d9;
  function tile(x: number, z: number, w: number, d: number, c: number, level = 0) {
    mark.box(c, x, land.height(x, z) + 0.041 + level * 0.009, z, w, 0.017, d);
  }
  for (let i = 0; i < 12; i++) {
    const z = RACE_BOX.y0 + (i + 0.5) * 0.25;
    for (const column of [-1, 1])
      tile(x2 + column * 0.108, z, 0.217, 0.251, (i % 2 === 0) === (column === 1) ? ink : chalk);
    tile(x1 - 0.08, z, 0.169, 0.251, i % 2 ? chalk : 0xce5a38);
    tile(RACE_BOX.x0 + 0.053, z, 0.092, 0.251, chalk);
    for (const zEdge of [RACE_BOX.y0 + 0.043, RACE_BOX.y1 - 0.043])
      tile(RACE_BOX.x0 + (i + 0.5) / 3, zEdge, 0.335, 0.082, chalk, 1);
  }
  for (let i = 0; i < 28; i++) {
    const x = x1 + i + 0.48;
    for (const edge of [RACE_BOX.y0 + 0.047, RACE_BOX.y1 - 0.047]) tile(x, edge, 0.689, 0.082, chalk);
  }
  for (let i = 0; i < 3; i++) {
    const x = x1 - 0.473 - 0.578 * i;
    for (const d of [-1, 1])
      mark.box(chalk, x, land.height(x, 21.5) + 0.049, 21.5 + d * 0.154, 0.476, 0.021, 0.119).rotation.y = d * 0.788;
  }
  const out = new T.Mesh(bake(mark), material);
  out.name = 'Race chalk';
  out.receiveShadow = true;
  return out;
}

interface Caption {
  displayWidth: number;
  displayHeight: number;
  visible: boolean;
  x: number;
  y: number;
}
interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}
const W = 1920,
  H = 1080;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** Place the caption and any speech together. No visitor is moved in world space.
 * Usually the anchor itself fits. At a crowded swing, stand or finish line try
 * nearby rows, preserving horizontal order for the two seats. */
export class MeadowLabels {
  private used: Region[] = [];
  private n = 0;
  begin(board?: Caption) {
    this.n = 0;
    if (!board?.visible) return;
    const w = board.displayWidth * 0.5;
    if (board.x < 0 || board.x > W || board.y < 0 || board.y > H) {
      board.visible = false;
      return;
    }
    board.x = clamp(board.x, w + 20, W - w - 20);
    board.y = clamp(board.y, board.displayHeight + 14, H - 74);
    if (board.x - w < 182 && board.y - board.displayHeight < 106) board.y = 116 + board.displayHeight;
    this.reserve(board.x, board.y, w, board.displayHeight);
  }
  private reserve(x: number, y: number, w: number, h: number) {
    const slot = this.used[this.n] ?? (this.used[this.n] = { x, y, w, h });
    slot.x = x;
    slot.y = y;
    slot.w = w;
    slot.h = h;
    this.n++;
  }
  private free(x: number, y: number, w: number, h: number) {
    if (x - w < 182 && y - h < 104) return false;
    for (let i = 0; i < this.n; i++) {
      const r = this.used[i]!;
      if (Math.abs(x - r.x) < w + r.w + 14 && y > r.y - r.h - 8 && y - h < r.y + 8) return false;
    }
    return true;
  }
  put(tag: Caption, bubbleWidth = 0, bubbleHeight = 0) {
    if (!tag.visible) return;
    if (tag.x < -20 || tag.x > W + 20 || tag.y > H + 20) {
      tag.visible = false;
      return;
    }
    const w = Math.max(tag.displayWidth, bubbleWidth) * 0.5;
    const h = tag.displayHeight + (bubbleHeight ? bubbleHeight + 8 : 0);
    const x = clamp(tag.x, w + 12, W - w - 12);
    const y = clamp(tag.y, h + 16, H - 74);
    let bestX = x,
      bestY = y,
      best = Infinity;
    for (let row = 0; row < 9; row++) {
      const dy = Math.ceil(row / 2) * (row % 2 ? -1 : 1) * (h + 10);
      if (dy * dy * 1.25 >= best || y + dy < h + 10 || y + dy > H - 66) continue;
      for (let column = 0; column < 15; column++) {
        const dx = Math.ceil(column / 2) * (column % 2 ? -1 : 1) * (w + 23);
        const cost = dx * dx + dy * dy * 1.25;
        if (cost >= best) break;
        const cx = clamp(x + dx, w + 12, W - w - 12);
        if (!this.free(cx, y + dy, w, h)) continue;
        best = cost;
        bestX = cx;
        bestY = y + dy;
        break;
      }
    }
    tag.x = bestX;
    tag.y = bestY;
    this.reserve(bestX, bestY, w, h);
  }
}
