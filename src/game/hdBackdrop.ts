// One large backdrop at a time, only while a native high-density drawing buffer can use it.
import type Phaser from 'phaser';
import { art, BASE, frameFor, getBitmap, queueUpload } from './assets.ts';

const MIN_LINES = 1800;
const NAMES = new Set(['bd_title', 'bd_party', 'bd_creep', 'bd_boom']);
let nextId = 0;

export class HdBackdrop {
  private readonly prefix = `hd_backdrop_${++nextId}_`;
  private current = '';
  private wanted = '';
  private requested = '';
  private serial = 0;
  private destroyed = false;
  private bytes = 0;
  private bitmap: ImageBitmap | null = null;
  private readonly scene: Phaser.Scene;
  private readonly image: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, image: Phaser.GameObjects.Image) {
    this.scene = scene;
    this.image = image;
  }

  /** The authored atlas is shown immediately while an optional high-density image loads. */
  show(name: string | null, width: number, height: number): void {
    if (this.destroyed) return;
    const eligible = !!name && NAMES.has(name) && this.scene.sys.game.canvas.height >= MIN_LINES;
    const wanted = eligible ? name : '';
    if (this.wanted !== wanted) {
      this.wanted = wanted;
      this.requested = '';
      this.serial++;
    }
    const key = wanted ? this.prefix + wanted : '';
    if (key && this.scene.textures.exists(key)) {
      if (this.current !== key) {
        this.image.setTexture(key).setDisplaySize(width, height);
        this.release();
        this.current = key;
        this.bytes = 3840 * 2160 * 4;
        art.bytes.hd += this.bytes;
      }
      return;
    }
    if (name) {
      const low = frameFor(this.scene, name, width, height);
      if (this.image.texture.key !== low.key || (low.frame && this.image.frame.name !== low.frame))
        this.image.setTexture(low.key, low.frame).setDisplaySize(width, height);
    }
    this.release();
    if (!wanted || this.requested === wanted) return;
    this.requested = wanted;
    const serial = this.serial;
    void getBitmap(`${BASE}backdrops/${wanted}.webp`).then((bitmap) => {
      if (!bitmap) return;
      if (bitmap.width !== 3840 || bitmap.height !== 2160 || this.destroyed || serial !== this.serial) {
        bitmap.close();
        return;
      }
      queueUpload(() => {
        if (this.destroyed || serial !== this.serial || !this.scene.sys.game) {
          bitmap.close();
          return;
        }
        try {
          this.scene.textures.addImage(key, bitmap as unknown as HTMLImageElement);
        } catch {
          bitmap.close();
          return;
        }
        this.image.setTexture(key).setDisplaySize(width, height);
        this.current = key;
        this.bytes = bitmap.width * bitmap.height * 4;
        this.bitmap = bitmap;
        art.bytes.hd += this.bytes;
      });
    });
  }

  private release(): void {
    if (!this.current) return;
    this.scene.textures.remove(this.current);
    this.bitmap?.close();
    this.bitmap = null;
    art.bytes.hd -= this.bytes;
    this.current = '';
    this.bytes = 0;
  }

  destroy(): void {
    this.destroyed = true;
    this.serial++;
    this.release();
  }
}
