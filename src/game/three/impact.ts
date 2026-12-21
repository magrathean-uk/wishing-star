import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import type { Ev, Game } from '../../core/types.ts';
import { clamp, type Land } from './land.ts';

interface Slot {
  batch: { mesh: T.InstancedMesh };
  instance: number;
  yaw: number;
  size: T.Vector3;
}
interface Hit {
  index: number;
  centre: T.Vector3;
  away: T.Vector3;
  age: number;
  duration: number;
  tree: boolean;
  fruit: boolean;
  yaw: number;
  detached?: T.Mesh;
  height: number;
  size: T.Vector3;
  landed: boolean;
}
interface Chip {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  age: number;
  life: number;
  floor: number;
  size: number;
  leaf: boolean;
  colour: number;
}
const count = 121;
const back = new T.Vector3();
const axis = new T.Vector3();
const leaves = [0x44762b, 0x82ab4e, 0xa0b843, 0x46754c];
const silk = [0xccd8e0, 0x9cc7c2, 0xffefca, 0xe0eafa];
const stone = [0x625c64, 0x716874, 0x56474c, 0x8d8793];
const wood = [0xd79652, 0xd3ad6b, 0x9d5c2e, 0xe0bc96];

// The simulation resolves a hit immediately. Only the artwork still has
// momentum. The last swing takes a reference to the previous geometry
// before the scenery batch refresh swaps in a stump or clears the rock.
export class Impacts {
  readonly root = new T.Group();
  private readonly slots = new Map<number, Slot>();
  private readonly hits: Hit[] = [];
  private readonly chips: Chip[] = [];
  private readonly pose = new T.Object3D();
  private readonly paint = new T.Color();
  private readonly land: Land;
  private readonly debris = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ roughness: 0.94 }),
    count,
  );
  private next = 0;
  constructor(land: Land) {
    this.land = land;
    this.debris.count = 0;
    this.debris.visible = false;
    this.debris.receiveShadow = true;
    this.debris.setColorAt(0, this.paint);
    this.debris.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.debris.frustumCulled = false;
    this.root.name = 'Harvest';
    this.root.add(this.debris);
  }
  clearSlots() {
    this.slots.clear();
  }
  remember(index: number, batch: Slot['batch'], instance: number, yaw: number, matrix: T.Matrix4) {
    const slot = { batch, instance, size: new T.Vector3().setFromMatrixScale(matrix), yaw };
    this.slots.set(index, slot);
    return slot;
  }
  private removePiece(piece: T.Mesh) {
    this.root.remove(piece);
    // A coloured trunk has its own temporary instance buffer. Geometry and
    // material remain shared with the stand of trees.
    if (piece instanceof T.InstancedMesh) piece.dispose();
  }
  hit(g: Game, e: Ev, reduced: boolean) {
    if (reduced || e.t !== 'fx' || e.id !== 'hit' || e.n === undefined || g.s.area !== this.land.area.id) return;
    const i = e.n;
    const obj = this.land.area.objects[i],
      slot = this.slots.get(i);
    if (!obj || !slot) return;
    const node = g.c.objects[obj.type]?.node;
    if (!node || node.verb === 'pick') return;
    const spent = g.s.nodes[obj.id] !== undefined || !!g.s.taken[obj.id];
    const tree = node.verb === 'chop' && !!node.stump;
    const fruit = node.verb === 'shake';
    const web = obj.type === 'web_high' || obj.type === 'web_wall';
    const centre = new T.Vector3(e.x, this.land.height(e.x, e.y), e.y);
    const away = new T.Vector3(e.x - g.s.x, 0, e.y - g.s.y);
    if (away.lengthSq() < 0.001) away.set(0.842, 0, -0.431);
    away.normalize();
    const mesh = slot.batch.mesh;
    const h = mesh.geometry.boundingBox!.max.y * slot.size.y;
    const hit: Hit = {
      index: i,
      centre,
      away,
      age: 0,
      tree,
      fruit,
      height: h,
      size: slot.size,
      yaw: slot.yaw,
      duration: fruit ? 0.691 : tree ? 0.41 : 0.242,
      landed: false,
    };
    const old = this.hits.findIndex((v) => v.index === i);
    if (old >= 0) {
      const previous = this.hits.splice(old, 1)[0]?.detached;
      if (previous) this.removePiece(previous);
    }
    if (spent && !fruit) {
      const detached = mesh.instanceColor
        ? new T.InstancedMesh(mesh.geometry, mesh.material, 1)
        : new T.Mesh(mesh.geometry, mesh.material);
      if (detached instanceof T.InstancedMesh) {
        mesh.getColorAt(slot.instance, this.paint);
        detached.setColorAt(0, this.paint);
      }
      detached.customDepthMaterial = mesh.customDepthMaterial;
      detached.castShadow = detached.receiveShadow = true;
      detached.name = tree ? 'Falling tree' : web ? 'Broken strands' : 'Fractured stone';
      detached.position.copy(centre);
      detached.rotation.y = slot.yaw;
      detached.scale.copy(slot.size);
      this.root.add(detached);
      hit.detached = detached;
      hit.duration = tree ? 0.963 : 0.32;
    }
    this.hits.push(hit);
    const isWood = tree || node.tool === 'axe';
    if (tree || fruit) this.scatter(centre.x, centre.y + h * 0.59, centre.z, leaves, fruit ? 19 : 7, 0.64, true);
    if (!fruit)
      this.scatter(
        centre.x - away.x * 0.267,
        centre.y + (web ? h * 0.638 : 0.613),
        centre.z - away.z * 0.267,
        isWood ? wood : web ? silk : stone,
        spent ? 17 : 5,
        spent ? 2.19 : 1.41,
        false,
      );
  }
  private scatter(x: number, y: number, z: number, palette: number[], n: number, spread: number, leaf: boolean) {
    for (let j = 0; j < n; j++) {
      const id = this.next++ % count;
      const u = hash2(id, 35, 12),
        v = hash2(id, 15, 9);
      const a = id * 2.399963;
      const vx = Math.sin(a),
        vz = Math.cos(a),
        r = (0.398 + u * 0.71) * spread;
      const px = x + (leaf ? vx * 0.918 : 0.117 * vx),
        pz = z + (leaf ? vz * 0.852 : 0.121 * vz);
      this.chips[id] = {
        x: px,
        y: y + v * 0.229,
        z: pz,
        vx: vx * r,
        vy: leaf ? 0.21 : 0.853 + v * 2.727,
        vz: vz * r,
        age: 0,
        spin: a,
        leaf,
        life: leaf ? 1.322 + 0.73 * u : 0.488 + v * 0.511,
        floor: this.land.height(px, pz) + 0.028,
        size: leaf ? 0.059 + u * 0.044 : 0.048 + 0.107 * u,
        colour: palette[id % palette.length]!,
      };
    }
  }
  private fall(h: Hit, u: number) {
    const o = h.detached!;
    const { centre, away } = h;
    const pivot = h.tree ? 0.311 : 0;
    const tip = clamp((u - 0.016) / 0.761);
    const angle = h.tree ? 1.438 * tip * tip + 0.101 * Math.sin(clamp((u - 0.777) / 0.207) * Math.PI) : 0.619 * u;
    const shrink = h.tree ? 1 - clamp((u - 0.741) / 0.259) ** 1.43 : 1 - u * u;
    const scale = h.size.y * shrink;
    o.quaternion.setFromAxisAngle(axis.set(away.z, 0, -away.x), angle);
    if (h.yaw) o.rotateY(h.yaw);
    o.scale.copy(h.size).multiplyScalar(shrink);
    o.position.copy(centre).addScaledVector(away, -pivot * scale * Math.sin(angle));
    o.position.y += pivot * (h.size.y - scale * Math.cos(angle));
    if (!h.tree) {
      o.position.y += 0.266 * Math.sin(Math.PI * u);
      o.position.addScaledVector(away, 0.271 * u);
    } else if (!h.landed && u >= 0.67) {
      h.landed = true;
      back.copy(centre).addScaledVector(away, h.height * 0.536);
      this.scatter(back.x, back.y + 0.423, back.z, leaves, 22, 1.524, true);
      this.scatter(back.x, back.y + 0.263, back.z, wood, 9, 1.722, false);
    }
  }
  private recoil(h: Hit, u: number) {
    const slot = this.slots.get(h.index);
    if (!slot) return;
    const { batch, instance } = slot;
    const obj = this.pose;
    const amount = Math.sin(u * Math.PI * (h.fruit ? 6 : 3)) * (1 - u) ** 1.7;
    obj.position.copy(h.centre);
    if (!h.fruit && !h.tree) obj.position.addScaledVector(h.away, 0.096 * amount);
    obj.scale.copy(slot.size);
    obj.quaternion.setFromAxisAngle(
      axis.set(h.away.z, 0, -h.away.x),
      amount * (h.fruit ? 0.193 : h.tree ? 0.107 : 0.149),
    );
    if (slot.yaw) obj.rotateY(slot.yaw);
    obj.updateMatrix();
    batch.mesh.setMatrixAt(instance, obj.matrix);
    batch.mesh.instanceMatrix.needsUpdate = true;
  }
  update(dt: number, reduced: boolean) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i]!;
      h.age += dt;
      const u = reduced ? 1 : clamp(h.age / h.duration);
      if (h.detached) this.fall(h, u);
      else this.recoil(h, u);
      if (u >= 1) {
        if (h.detached) this.removePiece(h.detached);
        this.hits.splice(i, 1);
      }
    }
    this.debris.count = 0;
    if (reduced) {
      this.chips.length = 0;
      this.next = 0;
    }
    const obj = this.pose;
    for (const o of this.chips) {
      if (!o || o.age >= o.life) continue;
      o.age += dt;
      const u = clamp(o.age / o.life);
      const s = o.size * (1 - clamp((u - 0.697) / 0.303));
      o.vy -= dt * (o.leaf ? 3.317 : 13.26);
      o.y += o.vy * dt;
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      if (o.y < o.floor) {
        o.y = o.floor;
        o.vy *= -0.28;
        o.vx *= 0.633;
        o.vz *= 0.633;
      }
      const swirl = o.spin + o.age * (o.leaf ? 6 : 11);
      obj.position.set(o.x + (o.leaf ? 0.181 * Math.sin(swirl) : 0), o.y, o.z);
      obj.rotation.set(Math.cos(swirl), swirl, swirl * 0.713);
      obj.scale.set(s, o.leaf ? s * 0.128 : s * 0.657, o.leaf ? s * 1.767 : s * 0.52);
      obj.updateMatrix();
      const i = this.debris.count++;
      this.debris.setMatrixAt(i, obj.matrix);
      this.debris.setColorAt(i, this.paint.setHex(o.colour));
    }
    this.debris.visible = this.debris.count > 0;
    if (this.debris.visible) this.debris.instanceMatrix.needsUpdate = this.debris.instanceColor!.needsUpdate = true;
  }
  dispose() {
    for (const hit of this.hits) if (hit.detached) this.removePiece(hit.detached);
    this.root.clear();
    this.slots.clear();
    this.chips.length = this.hits.length = 0;
    this.debris.dispose();
    this.debris.material.dispose();
    this.debris.geometry.dispose();
  }
}
