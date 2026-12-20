import * as T from 'three';
import type { Ev, Game } from '../../core/types.ts';
import { stationEffectTarget } from '../world/stationEffect.ts';
import { chest } from './furniture.ts';
import type { Land } from './land.ts';
import { bake, type ScenicPaint, Sculpture } from './sculpt.ts';

const smooth = T.MathUtils.smoothstep;
const hinge = new T.Vector3(0, 0.51, -0.334);

// The loot belongs to the player immediately. Keep the opened box just
// long enough to see the treasure. A storage box stays until its menu closes.
export class Chests {
  readonly root = new T.Group();
  private readonly lid = new T.Group();
  private readonly treasure = new T.Group();
  private readonly geometry: T.BufferGeometry[] = [];
  private elapsed = 0;
  private readonly paint: ScenicPaint;
  placed?: number;
  constructor(paint: ScenicPaint) {
    this.paint = paint;
    this.root.name = 'Opened chest';
    this.root.visible = false;
  }
  private prepare() {
    if (this.geometry.length) return;
    const box = new Sculpture(),
      lid = new Sculpture(),
      coins = new Sculpture();
    chest(box, lid);
    box.box(0x311716, 0, 0.515, 0, 0.837, 0.029, 0.63);
    for (let i = 0; i < 17; i++) {
      const a = i * 2.39994,
        r = Math.sqrt(i / 16);
      const x = Math.cos(a) * r * 0.334,
        z = Math.sin(a) * r * 0.246;
      const y = 0.536 + (1 - r) * 0.11;
      coins.post(i % 3 === 0 ? 0xffc545 : 0xf7a632, x, y, z, 0.081, 0.054).rotation.z = 0.34 * Math.sin(i * 3);
      coins.orb(0xffde43, x, y + 0.023, z, 0.068, 0.013, 0.068, true);
    }
    for (let i = -1; i <= 1; i++) {
      const gem = coins.orb(
        i === 0 ? 0x2df8b1 : 0x20a571,
        i * 0.201,
        0.68 - Math.abs(i) * 0.071,
        0.019,
        0.101,
        0.124,
        0.083,
        i === 0,
      );
      gem.rotation.z = -i * 0.47;
    }
    const cast = (m: Sculpture) => {
      const geo = bake(m);
      this.geometry.push(geo);
      const mesh = new T.Mesh(geo, this.paint.material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = this.paint.depth;
      return mesh;
    };
    const top = cast(lid);
    this.lid.name = 'Hinged lid';
    this.lid.position.copy(hinge);
    top.position.sub(hinge);
    this.lid.add(top);
    this.treasure.add(cast(coins));
    this.root.add(cast(box), this.lid, this.treasure);
  }
  event(g: Game, land: Land, ev: Ev, reduced: boolean): Ev | undefined {
    if (reduced || land.area.id !== g.s.area || g.rt.cut?.backdrop) return;
    const at = stationEffectTarget(g, ev);
    if (!at) return;
    const o = at.map === undefined ? undefined : land.area.objects[at.map];
    const p =
      at.placed === undefined ? undefined : g.s.placed.find((item) => item.k === at.placed && item.area === g.s.area);
    if (!o && !p) return;
    const def = o ? g.c.objects[o.type] : g.c.items[p!.item]?.place;
    const rot = p?.rot ?? 0;
    const yaw = (-Math.PI * rot) / 2;
    const w = def?.w ?? 1,
      h = def?.h ?? 1;
    const x = (o ?? p)!.x + (rot % 2 ? h : w) / 2;
    const z = (o ?? p)!.y + (rot % 2 ? w : h) / 2;
    if (at.kind !== 'chest') {
      const radius = at.kind === 'furnace' ? (w === 2 ? 0.967 : 0.568) : 0;
      return {
        t: 'fx',
        id: at.kind === 'furnace' ? 'forge' : 'bench',
        x: x + Math.sin(yaw) * radius,
        y: z + Math.cos(yaw) * radius,
        n: w,
      };
    }
    if ((o?.type ?? p?.item) !== 'chest') return;
    if (o && !g.s.taken[o.id]) return;
    this.prepare();
    this.placed = p?.k;
    this.elapsed = 0;
    this.root.rotation.y = yaw;
    this.root.position.set(x, land.height(x, z), z);
    this.root.visible = true;
    if (o) return { t: 'fx', id: 'treasure', x, y: z };
  }
  update(dt: number, reduced: boolean): void {
    if (!this.root.visible) return;
    const t = (this.elapsed += dt);
    const placed = this.placed !== undefined;
    const end = placed ? 0.44 : 1.41;
    if (reduced || t >= end) {
      this.root.visible = false;
      this.placed = undefined;
      return;
    }
    const open = placed ? 1 - smooth(t, 0.032, end) : smooth(t, 0, 0.329);
    this.lid.rotation.x = -open * (1.65 + (placed ? 0 : 0.193 * Math.sin(smooth(t, 0.22, 0.46) * Math.PI)));
    this.treasure.visible = !placed && open > 0.37;
    this.treasure.position.y = -0.092 * (1 - open) + 0.089 * Math.sin(open * Math.PI);
    this.root.scale.setScalar(placed ? 1 : 1 - smooth(t, 0.969, end));
  }
  dispose() {
    for (const geo of this.geometry) geo.dispose();
    this.root.clear();
  }
}
