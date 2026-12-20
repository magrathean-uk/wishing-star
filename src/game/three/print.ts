// Shared by the animated cast cards and the rotating models at the stalls.
// Read the GPU asynchronously. A selection can change before a print arrives.
import type Phaser from 'phaser';
import * as T from 'three';
import type { UI } from '../scenes/UI.ts';
import { star } from './decoration.ts';
import type { Figures } from './figures.ts';
import { bake, Sculpture } from './sculpt.ts';

let serial = 0;
export function plinth(h: number): T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> {
  const stand = new Sculpture();
  const disc = (r: number, y: number, height: number, colour: number) => {
    const mesh = new T.Mesh(new T.CylinderGeometry(r, r, height, 64), new T.MeshStandardMaterial({ color: colour }));
    mesh.position.y = y;
    stand.add(mesh);
  };
  disc(0.328, -0.071, 0.012, 0x402822);
  disc(0.324, -0.06, 0.016, 0xe2b269);
  disc(0.309, -0.034, 0.041, 0x23505b);
  disc(0.317, -0.013, 0.013, 0xe6b760);
  disc(0.304, -0.005, 0.008, 0x245361);
  disc(0.284, -0.002, 0.003, 0x366c72);
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14;
    const jewel = star(i % 2 ? 0xd59f55 : 0xffdf97, i % 2 ? 0.009 : 0.016, 4);
    jewel.position.set(Math.sin(a) * 0.309, -0.035, Math.cos(a) * 0.309);
    jewel.rotation.y = a;
    stand.add(jewel);
  }
  const piece = new T.Mesh(
    bake(stand),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }),
  );
  piece.scale.setScalar(h);
  return piece;
}

export abstract class ModelPrint {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly key: string;
  private readonly texture: Phaser.Textures.CanvasTexture;
  protected readonly scene = new T.Scene();
  private readonly picture: ImageData;
  private readonly bytes: Uint8Array;
  protected pending = false;
  protected dead = false;
  protected dirty = true;
  protected t = serial * 0.493;
  protected wait = 0;
  private generation = 0;
  private readonly owner: Figures;
  protected readonly ui: UI;
  private readonly size: number;
  constructor(owner: Figures, ui: UI, size: number, kind: 'figure' | 'item') {
    this.owner = owner;
    this.ui = ui;
    this.size = size;
    this.key = 'three-' + kind + '-' + ++serial;
    this.texture = ui.textures.createCanvas(this.key, size, size)!;
    this.picture = this.texture.context.createImageData(size, size);
    this.bytes = new Uint8Array(size * size * 4);
    this.sprite = ui.add.sprite(0, 0, this.key).setVisible(false);
  }

  protected discard(): void {
    this.generation++;
    this.dirty = true;
    this.sprite.setVisible(false);
  }

  protected async print(lens: T.Camera): Promise<void> {
    this.pending = true;
    const size = this.size,
      stride = size * 4,
      generation = this.generation;
    try {
      await this.owner.render(this.scene, lens, size, this.bytes);
      if (this.dead || generation !== this.generation) return;
      for (let i = 0; i < size; i++) {
        const start = (size - 1 - i) * stride;
        this.picture.data.set(this.bytes.subarray(start, start + stride), i * stride);
      }
      this.texture.context.putImageData(this.picture, 0, 0);
      this.texture.refresh();
      this.sprite.setVisible(true);
    } catch (error) {
      if (!this.dead) {
        this.dirty = true;
        if (!this.ui.game.isBooted || this.owner.lost()) return;
        throw error;
      }
    } finally {
      this.pending = false;
    }
  }

  protected abstract dispose(): void;
  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.dispose();
    this.sprite.destroy();
    if (this.ui.textures?.exists(this.key)) this.ui.textures.remove(this.key);
    this.owner.release(this);
  }
}
