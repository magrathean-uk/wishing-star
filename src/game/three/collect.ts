// The quest's lost things and spare inventory share one model per item.
import * as T from 'three';
import type { Game } from '../../core/types.ts';
import type { CameraRig } from './camera.ts';
import { itemModel } from './goods/index.ts';
import type { Land } from './land.ts';
import type { Rings } from './rings.ts';

export class Collectables {
  readonly root = new T.Group();
  private readonly material: T.Material;
  private readonly models = new Map<string, T.BufferGeometry>();
  private readonly pool: T.Mesh[] = [];
  constructor(mat: T.Material) {
    this.material = mat;
  }
  update(g: Game, rig: CameraRig, land: Land, rings: Rings, t: number, reduced: boolean): void {
    let used = 0;
    if (!g.rt.cut?.backdrop)
      for (const drop of g.s.drops) {
        if (drop.area !== land.area.id || !rig.inView(drop.x, drop.y, 0.55)) continue;
        const { x, y: z, id } = drop;
        const item = g.c.items[id];
        if (!item) continue;
        const key = g.s.xmas && item.place ? id + '.winter' : id;
        let geo = this.models.get(key);
        if (!geo) {
          geo = itemModel(item, g.s.xmas) ?? undefined;
          if (!geo) continue;
          this.models.set(key, geo);
        }
        let mesh = this.pool[used];
        if (!mesh) {
          mesh = new T.Mesh(geo, this.material);
          mesh.castShadow = true;
          mesh.scale.setScalar(0.33);
          this.root.add(mesh);
          this.pool.push(mesh);
        }
        mesh.visible = true;
        mesh.geometry = geo;
        const y = land.height(x, z);
        const phase = t * 3 + x + z;
        mesh.position.set(x, y + 0.426 + (reduced ? 0 : Math.sin(phase) * 0.063), z);
        mesh.rotation.set(-0.42, 0.33 + (reduced ? 0 : Math.cos(phase * 0.41) * 0.47), 0.123, 'YXZ');
        rings.add(x, y + 0.089, z, 0.331, 0xffbb37, 0.74, 0.12, 0, 0.032);
        used++;
      }
    for (let i = used; i < this.pool.length; i++) this.pool[i]!.visible = false;
  }
  dispose(): void {
    for (const model of this.models.values()) model.dispose();
    this.models.clear();
    this.pool.length = 0;
    this.root.clear();
  }
}
