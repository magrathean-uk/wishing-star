import type Phaser from 'phaser';

type Kind = 'cafe' | 'crystal';
interface Sample {
  kind: Kind;
  x: number;
  y: number;
  alpha: number;
}

/** Small screen-space details attached to visible, authored room objects. */
export class RoomAmbient {
  private readonly scene: Phaser.Scene;
  private readonly pool: Phaser.GameObjects.Graphics[] = [];
  private readonly samples: Sample[] = [];
  private time = 0;
  private used = 0;
  private disabled = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  begin(dt: number, paused: boolean, disabled: boolean): void {
    if (!paused && !disabled) this.time += Math.max(0, Math.min(dt, 0.1));
    this.disabled = disabled;
    this.used = 0;
    this.samples.length = 0;
  }

  draw(kind: Kind, img: Phaser.GameObjects.Image, phase: number, view: Phaser.Geom.Rectangle): void {
    if (this.disabled || !img.visible || this.used >= 12) return;
    const width = img.displayWidth;
    const height = img.displayHeight;
    const left = img.x - img.originX * width;
    const top = img.y - img.originY * height;
    if (left + width < view.left || left > view.right || top + height < view.top || top > view.bottom) return;

    const graphics = this.pool[this.used] ?? this.scene.add.graphics();
    if (!this.pool[this.used]) this.pool.push(graphics);
    this.used++;
    graphics
      .clear()
      .setVisible(true)
      .setDepth(img.depth + 0.2);
    if (kind === 'cafe') {
      // A gentle reflection crosses only the painted glass panel of the counter.
      const progress = (this.time / 7 + phase) % 1;
      const x = left + width * (0.45 + progress * 0.27);
      const y = top + height * 0.43;
      const alpha = 0.28 * Math.sin(progress * Math.PI) ** 2;
      graphics.lineStyle(Math.max(1, width * 0.009), 0xfff7de, alpha * img.alpha);
      graphics.lineBetween(x, y + height * 0.07, x + width * 0.055, y);
      graphics.lineStyle(Math.max(1, width * 0.004), 0xffffff, alpha * 0.7 * img.alpha);
      graphics.lineBetween(x + width * 0.025, y + height * 0.075, x + width * 0.08, y + height * 0.005);
      this.samples.push({ kind, x, y, alpha });
    } else {
      // Uneven timing makes each crystal catch light separately, with a compact diamond glint.
      const wave = Math.max(0, Math.sin(this.time * 1.35 + phase * Math.PI * 2)) ** 8;
      const x = left + width * 0.56;
      const y = top + height * 0.32;
      const radius = Math.max(2, Math.min(5, width * 0.06));
      const alpha = wave * 0.75 * img.alpha;
      graphics.fillStyle(0xf4dcff, alpha);
      graphics.fillTriangle(x, y - radius, x - radius * 0.45, y, x + radius * 0.45, y);
      graphics.fillTriangle(x, y + radius, x - radius * 0.45, y, x + radius * 0.45, y);
      this.samples.push({ kind, x, y, alpha });
    }
  }

  end(): void {
    for (let i = this.used; i < this.pool.length; i++) this.pool[i]!.setVisible(false);
  }

  /** Read-only sample for a browser proof without exposing a gameplay control. */
  snapshot(): { time: number; samples: readonly Sample[] } {
    return { time: this.time, samples: this.samples.map((sample) => ({ ...sample })) };
  }
}
