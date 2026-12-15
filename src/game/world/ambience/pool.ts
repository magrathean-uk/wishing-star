import type Phaser from 'phaser';
import { ensureAmbientAtlas } from './atlas.ts';

/** Images belong to one owner and are reused until that owner is destroyed. */
export class AmbientPool {
  private images: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private key = '';
  private readonly claim: () => boolean;
  private readonly scene: Phaser.Scene;
  readonly capacity: number;
  constructor(scene: Phaser.Scene, capacity: number, claim: () => boolean = () => true) {
    this.scene = scene;
    this.capacity = capacity;
    this.claim = claim;
    if (!Number.isInteger(capacity) || capacity < 0 || capacity > 120) throw new Error('Invalid ambient pool size');
  }
  /** Allocate once before the first frame that uses this pool. */
  warm(): void {
    if (this.images.length || this.capacity === 0) return;
    this.key = ensureAmbientAtlas(this.scene);
    for (let i = 0; i < this.capacity; i++) this.images.push(this.scene.add.image(0, 0, this.key).setVisible(false));
  }
  begin(): void {
    this.used = 0;
  }
  take(frame: string): Phaser.GameObjects.Image | null {
    const image = this.images[this.used];
    if (!image || !this.claim()) return null;
    this.used++;
    return image.setFrame(frame).setVisible(true);
  }
  end(): void {
    for (let i = this.used; i < this.images.length; i++) this.images[i]!.setVisible(false);
  }
  hide(): void {
    this.used = 0;
    this.end();
  }
  destroy(): void {
    for (const image of this.images) image.destroy();
    this.images = [];
    this.used = 0;
  }
}
