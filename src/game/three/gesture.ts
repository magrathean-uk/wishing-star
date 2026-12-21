import type { Input } from '../../core/types.ts';

/** Direction and amount of travel for the walking thumb. Keep a small
 * lane around each axis straight, especially on narrow planks and ledges. */
export class WalkingStick {
  private x = 0;
  private y = 0;
  move(dx: number, dy: number) {
    const r = Math.hypot(dx, dy);
    if (r < 14) {
      this.clear();
      return;
    }
    const amount = Math.min(1, 0.18 + (r - 14) / 41);
    if (Math.abs(dx) < r * 0.15) dx = 0;
    if (Math.abs(dy) < r * 0.15) dy = 0;
    const scale = amount / Math.hypot(dx, dy);
    this.x = dx * scale;
    this.y = dy * scale;
  }
  apply(input: Pick<Input, 'mx' | 'my'>) {
    if (this.x || this.y) {
      input.mx = this.x;
      input.my = this.y;
    }
  }
  clear() {
    this.x = this.y = 0;
  }
}

/** One pointer owns a possible tap until it travels far enough to orbit. */
export class OrbitGesture {
  private x: number;
  private y: number;
  private lastX: number;
  private lastY: number;
  private dragging = false;
  constructor(x: number, y: number) {
    this.x = this.lastX = x;
    this.y = this.lastY = y;
  }
  move(x: number, y: number): [number, number] | null {
    if (!this.dragging && Math.hypot(x - this.x, y - this.y) > 10) this.dragging = true;
    const result: [number, number] | null = this.dragging ? [x - this.lastX, y - this.lastY] : null;
    this.lastX = x;
    this.lastY = y;
    return result;
  }
  end(x: number, y: number): boolean {
    return !this.dragging && Math.hypot(x - this.x, y - this.y) <= 10;
  }
}
