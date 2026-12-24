// A model of the selected stack or recipe beside its menu. Everything
// shares one small render target with the animated figures on the other pages.
import * as T from 'three';
import type { ItemDef } from '../../core/types.ts';
import { prefersLessMotion } from '../puppet.ts';
import type { UI } from '../scenes/UI.ts';
import { star } from './decoration.ts';
import type { Figures } from './figures.ts';
import { itemModel } from './goods/index.ts';
import { ModelPrint, plinth } from './print.ts';
import { bake, leafPaint, Sculpture } from './sculpt.ts';

function medallion(): T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> {
  const m = new Sculpture();
  const disc = (r: number, col: number, z: number) => {
    const q = new T.Mesh(new T.CircleGeometry(r, 96), new T.MeshBasicMaterial({ color: col }));
    q.position.z = z;
    m.add(q);
  };
  disc(1.53, 0x18151c, 0);
  disc(1.5, 0xffd487, 0.01);
  disc(1.47, 0x995733, 0.02);
  disc(1.453, 0x152737, 0.03);
  disc(1.394, 0xbf8f50, 0.04);
  disc(1.382, 0x172e3d, 0.05);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const charm = star(i % 3 === 0 ? 0xf2c069 : 0x59788a, i % 3 === 0 ? 0.046 : 0.019, 4);
    charm.position.set(Math.sin(a) * 1.313, Math.cos(a) * 1.313, 0.062);
    charm.rotation.z = -a;
    m.add(charm);
  }
  const frame = new T.Mesh(bake(m), new T.MeshBasicMaterial({ vertexColors: true }));
  frame.position.z = -10;
  return frame;
}

/** The same little turntable is used for every item, from a flat rug to a
 * tall lamp. Tilt towards the top of low items, keeping both feet on the base. */
export class Turntable {
  readonly rim = medallion();
  readonly lens = new T.OrthographicCamera(-1.575, 1.575, 1.575, -1.575, 0.01, 20);
  private readonly base = plinth(3.07);
  private readonly body = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64 }),
  );
  private readonly shade = new T.Mesh(
    new T.CircleGeometry(1, 40),
    new T.MeshBasicMaterial({ color: 0x090a15, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  constructor(scene: T.Scene, canopy: T.Texture) {
    leafPaint(this.body.material, canopy);
    const lamp = new T.DirectionalLight(0xffe6ca, 2.14);
    const rim = new T.DirectionalLight(0xffda92, 2.66);
    lamp.position.set(-3, 4, 4);
    rim.position.set(3, 2, -4);
    this.shade.rotation.x = -Math.PI / 2;
    this.lens.add(this.rim);
    scene.add(this.lens, this.base, this.shade, this.body, lamp, rim, new T.HemisphereLight(0xfff5ef, 0xb9bada, 1.96));
  }

  set(item: ItemDef, winter: boolean): boolean {
    const shape = itemModel(item, winter);
    if (!shape) return false;
    this.body.geometry.dispose();
    this.body.geometry = shape;
    const b = shape.boundingBox!,
      h = b.max.y - b.min.y;
    const low = 1 - Math.min(1, h / 1.46);
    const pitch = 0.321 + 0.489 * low;
    this.lens.position.set(0, Math.sin(pitch) * 6, Math.cos(pitch) * 6);
    this.lens.lookAt(0, 0, 0);
    const k = Math.min(1.18, 1.96 / h);
    const floor = -Math.min(0.83, h * k * 0.405 + 0.068);
    this.base.position.y = floor - 0.024;
    this.body.scale.setScalar(k);
    this.body.position.y = floor - b.min.y * k;
    this.shade.position.y = floor + 0.009;
    this.shade.scale.set(
      Math.min(0.848, (b.max.x - b.min.x) * k * 0.478),
      Math.min(0.848, (b.max.z - b.min.z) * k * 0.478),
      1,
    );
    return true;
  }
  turn(yaw: number): void {
    this.body.rotation.y = this.base.rotation.y = this.shade.rotation.z = yaw;
  }
  dispose(): void {
    for (const part of [this.base, this.rim, this.body, this.shade]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}

export class Sample extends ModelPrint {
  private readonly stand: Turntable;
  private selected?: string;
  private loaded = false;
  private spinning = 0;
  private face = 0;

  constructor(owner: Figures, ui: UI, x: number, size: number) {
    super(owner, ui, 320, 'item');
    this.stand = new Turntable(this.scene, owner.canopy);
    this.sprite.setPosition(x, 537).setDisplaySize(size, size);
  }
  tap(x: number, y: number): boolean {
    if (!this.sprite.visible || Math.hypot(x - this.sprite.x, y - this.sprite.y) > this.sprite.displayWidth / 2)
      return false;
    if (prefersLessMotion()) this.face += Math.PI / 2;
    else this.spinning = 1;
    this.dirty = true;
    return true;
  }
  update(id: string | undefined, dt: number): void {
    if (this.dead) return;
    if (this.selected !== id) {
      this.discard();
      this.selected = id;
      this.spinning = 0;
      this.face = 0;
      this.t = 0;
      const item = id ? this.ui.g.c.items[id] : null;
      this.loaded = !!item && this.stand.set(item, this.ui.g.s.xmas);
    }
    if (!this.loaded) return;
    this.t += dt;
    this.spinning = Math.max(0, this.spinning - dt * 0.74);
    this.wait -= dt;
    const still = prefersLessMotion();
    if (this.pending || (!this.dirty && (still || this.wait > 0))) return;
    this.dirty = false;
    this.wait = this.spinning ? 1 / 30 : 1 / 18;
    const turn = this.spinning * this.spinning * (3 - 2 * this.spinning);
    const yaw = this.face - 0.43 + (still ? 0 : 0.53 * Math.sin(1.16 * this.t) - 2 * Math.PI * turn);
    this.stand.turn(yaw);
    void this.print(this.stand.lens);
  }
  protected dispose(): void {
    this.stand.dispose();
  }
}
