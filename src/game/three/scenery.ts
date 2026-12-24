import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { POT_AREA, potAt, potCropN, potStage } from '../../core/pots.ts';
import { markSites, outline } from './sites.ts';
import { objLive } from '../../core/grid.ts';
import type { Game } from '../../core/types.ts';
import { SnowFriends } from './snowFriends.ts';
import { Chests } from './hinges.ts';
import { Impacts } from './impact.ts';
import { activeToy } from './playground.ts';
import type { CameraRig, Framing } from './camera.ts';
import { joins, makeFeature, sides } from './features.ts';
import { outcrop, scree } from './basalt.ts';
import { makePlant } from './flora.ts';
import { type Growth, growthAt } from './flora/growth.ts';
import { makeHouse } from './houses.ts';
import { type HousePlot, oneHouse } from './houseView.ts';
import { type Land, WATER } from './land.ts';
import { banks, garden, royalGarden } from './wild.ts';
import { makeStone } from './stone.ts';
import { makeLantern } from './lanterns.ts';
import type { LightPoint } from './lighting.ts';
import { bake, type ScenicPaint } from './sculpt.ts';
import { blocksSight, InstanceOrder, Sightlines } from './sightline.ts';
import { LOW, type Occluder, REACH } from './veil.ts';
import { canopyTrees, DistanceDetail } from './detail.ts';
import { type RoomJob, ViewBounds, WARM_DISTANCE } from './streaming.ts';
import { makeProp } from './props.ts';
import { mineRails, RAIL_HEIGHT } from './mineRails.ts';

const white = new T.Color(0xffffff);
const VARIED =
  /^(?:burnt_tree|rim_rock|scree|cinder|oak|pine|palm|birch|gum_tree|mallee|bush|reeds|fern|lily|dark_oak|block_oak|rock|grass_tuft|pebble|river_rock|river_islet|shingle|villager_house_[ab]|flower_.*)$/;
const LIGHT_HEIGHT: Record<string, number> = {
  big_furnace: 0.79,
  furnace: 0.48,
  jack_lantern: 0.386,
  spooky_lantern: 0.6,
  lamp: 1.05,
  star_lamp: 1.275,
  xmas_tree: 1.91,
  fairy_string: 1.39,
  torch: 1.174,
  mason_fire: 0.671,
  bake_oven: 0.705,
  nook_stove: 0.75,
  keeper_lamp: 0.812,
  xmas_arch: 2.5,
  gate_light: 1.15,
  garden_light: 0.766,
  lamp_post: 2.22,
  lantern: 0.39,
  pond_lantern: 0.37,
  campfire: 0.57,
  torch_stand: 1.59,
};
export function modelFor(
  type: string,
  w: number,
  h: number,
  variant: number,
  winter: boolean,
  picked = false,
  detail = '',
  compact = false,
  constrained = false,
): T.Group | null {
  if (type === 'rim_rock') return outcrop(variant, winter);
  if (type === 'scree' || type === 'cinder') return scree(variant, winter, type === 'cinder');
  if (type === 'construction') return outline(w, h);
  if (type === 'cart_rails') return mineRails(detail);
  return (
    makeHouse(type, w, h, variant, winter, detail, constrained) ??
    makePlant(type, w, h, variant, winter, picked, compact, constrained) ??
    makeLantern(type, w, winter, constrained) ??
    makeStone(type, w, h, variant, winter, compact) ??
    makeFeature(type, w, h, variant, winter, constrained) ??
    makeProp(type, w, h, variant, winter, detail, constrained)
  );
}

interface Pending {
  key: string;
  light: boolean;
  distance: number;
  type: string;
  w: number;
  h: number;
  variant: number;
  picked: boolean;
  detail: string;
}
interface Batch {
  mesh: T.InstancedMesh;
  order?: InstanceOrder;
  vents?: T.Vector3[];
  lastUsed: number;
}
/** A plant or a stone that the banks and gardens put on the ground. */
interface Spot {
  type: string;
  x: number;
  z: number;
  w: number;
  h: number;
  yaw: number;
  scale: number;
  y: number;
  plant?: Growth;
}
/** What never changes about a thing on the map, worked out when it first comes near. */
interface Fixture {
  w: number;
  h: number;
  x: number;
  z: number;
  base: number;
  onTrack: boolean;
  trail: boolean;
  byFalls: boolean;
  charred: boolean;
}
/** Only update instance buffers on crossing a cell boundary or a world change.
 * Group identical assets so a woodland doesn't cost one draw per tree. */
export class Scenery {
  readonly root = new T.Group();
  readonly lights: LightPoint[] = [];
  readonly sightTargets: T.Vector4[] = [];
  readonly chimneys: T.Vector3[] = [];
  /** the closed houses in view, for the camera that must not look at them from inside */
  readonly houses: HousePlot[] = [];
  /** everything near the hero that is tall enough to stand in front of her */
  readonly occluders: Occluder[] = [];
  readonly missing = new Set<string>();
  visible = 0;
  readonly friends = new SnowFriends();
  readonly impacts: Impacts;
  readonly chests: Chests;
  private readonly land: Land;
  private readonly winter: boolean;
  private readonly paint: ScenicPaint;
  private readonly lines = new Sightlines();
  private readonly detail = new DistanceDetail();
  private readonly matrix = new T.Matrix4();
  private readonly batches = new Map<string, Batch>();
  private readonly pending = new Map<string, Pending>();
  private readonly growth: (Growth | undefined)[] = [];
  private readonly fixtures: (Fixture | undefined)[] = [];
  private joiners?: number[];
  private near: { key: string; ids: number[] } = { key: '', ids: [] };
  private ground: { key: string; spots: Spot[] } = { key: '', spots: [] };
  private readonly joints = new Set<number>();
  private readonly floors = new Set<number>();
  private frame = 0;
  private now = 0;
  private revision = -1;
  private previous = '';
  private centreX = 0;
  private centreZ = 0;
  private readonly compact: boolean;
  constructor(land: Land, paint: ScenicPaint, winter: boolean, compact = false) {
    this.compact = compact;
    this.land = land;
    this.paint = paint;
    this.winter = winter;
    this.impacts = new Impacts(land);
    this.chests = new Chests(paint);
    this.root.add(this.impacts.root, this.chests.root, this.friends.root);
  }
  occludes(ray: T.Raycaster, camera: T.Camera): boolean {
    return blocksSight(ray, camera, this.batches.values(), this.paint);
  }
  reveal(camera: T.Camera, sun?: T.DirectionalLight, singleSample = false): void {
    if (sun && camera instanceof T.PerspectiveCamera) {
      // The shadow pass runs after this cut, so use this frame's light.
      sun.updateWorldMatrix(true, false);
      sun.target.updateWorldMatrix(true, false);
      sun.shadow.updateMatrices(sun);
    }
    for (const { mesh, order } of this.batches.values())
      this.lines.update(mesh, camera, this.paint, order, sun, singleSample);
  }
  private joint(x: number, z: number): number {
    let mask = 0;
    for (let i = 0; i < sides.length; i++) {
      const [u, v] = sides[i]!;
      if (this.joints.has((z + v) * 1024 + x + u)) mask |= 1 << i;
    }
    return mask;
  }
  private fixture(i: number, w: number, h: number): Fixture {
    const o = this.land.area.objects[i]!;
    const x = o.x + w * 0.5,
      z = o.y + h * 0.5;
    const island = this.land.area.id === 'island';
    return {
      w,
      h,
      x,
      z,
      base: this.land.height(x, z),
      onTrack: o.type === 'grass_tuft' && this.land.onTrack(o.x, o.y),
      trail: this.land.webTrail(o.x, o.y),
      byFalls: island && Math.hypot(x - 107.5, z - 10.5) < 4.39,
      charred: island && this.land.area.region[o.y]?.[o.x] === 'C',
    };
  }
  /** The stones of the banks and the plants of the gardens round this place, whichever way the camera looks. */
  private spots(cx: number, cz: number, rx: number, rz: number, king: boolean): Spot[] {
    const key = [cx, cz, rx, rz, king].join('/');
    if (this.ground.key === key) return this.ground.spots;
    const spots: Spot[] = [];
    const put: Parameters<typeof banks>[5] = (type, x, z, w, h, yaw, scale, height) => {
      const y = height ?? this.land.height(x, z);
      spots.push({ type, x, z, w, h, yaw, scale, y, plant: growthAt(type, x, z, this.winter) });
    };
    banks(this.land, cx, cz, rx, rz, put);
    garden(this.land, cx, cz, rx, rz, put);
    if (king) royalGarden(this.land, cx, cz, rx, rz, put);
    this.ground = { key, spots };
    return spots;
  }
  // Plan only shapes, never instances or quest state. On return the
  // player faces out of the doorway, often a full turn from the way in.
  reserve(g: Game, frame?: Framing, range = 0): number {
    const a = this.land.area;
    const view = frame && new ViewBounds(frame);
    if (frame) this.detail.begin(frame, range);
    const queue = (type: string, x: number, z: number, w: number, h: number, style?: number) => {
      const gap = view?.distance(type, x, z, 0, w, h) ?? 0;
      if (gap > 1) return;
      // Any positive distance queues the shape without placing it.
      const priority = frame ? 1 + Math.hypot(frame.x - x, frame.z - z) : 1;
      this.add(type, x, z, w, h, 0, 1, undefined, style, false, '', undefined, priority);
    };
    for (let i = 0; i < a.objects.length; i++) {
      const o = a.objects[i]!;
      if (frame && (Math.abs(o.x - frame.x) > 34 || Math.abs(o.y - frame.z) > 34)) continue;
      if (this.land.room && (o.x >= this.land.width - 1 || o.type === 'cottage_frame')) continue;
      if ((!frame && joins(o.type)) || !objLive(g, o)) continue;
      const def = g.c.objects[o.type]!;
      const w = def.w ?? 1,
        h = def.h ?? 1;
      const x = o.x + w / 2,
        z = o.y + h / 2;
      const plant = frame ? (this.growth[i] ??= growthAt(o.type, x, z, this.winter)) : undefined;
      queue(o.type, x, z, w, h, joins(o.type) ? this.joint(o.x, o.y) : plant?.variant);
    }
    for (const p of g.s.placed) {
      if (p.area !== a.id || p.item === 'snow_golem' || (!frame && joins(p.item))) continue;
      const d = g.c.items[p.item]?.place;
      if (!d) continue;
      const w = d.w ?? 1,
        h = d.h ?? 1,
        turned = (p.rot ?? 0) % 2;
      queue(
        p.item,
        p.x + (turned ? h : w) / 2,
        p.y + (turned ? w : h) / 2,
        w,
        h,
        joins(p.item) ? this.joint(p.x, p.y) : undefined,
      );
    }
    return this.pending.size;
  }
  *furnish(g: Game): RoomJob {
    if (!this.land.room || (yield)) return;
    this.reserve(g);
    while (this.pending.size) {
      if (yield) return;
      this.warm();
    }
  }
  // Build a single new shape on a spare frame. Queued shapes never enter
  // the visible instance list and do not own gameplay or light state.
  warm(): T.BufferGeometry | undefined {
    let job: Pending | undefined;
    for (const p of this.pending.values()) if (!job || p.distance < job.distance) job = p;
    if (!job) return;
    this.pending.delete(job.key);
    return this.batch(job.key, job.type, job.w, job.h, job.variant, job.picked, job.detail, job.light)?.mesh.geometry;
  }
  // Keep the geometry on the GPU across a doorway, never the last
  // chest animation, falling tree or decision about which props exist.
  suspend(): void {
    this.chests.update(0, true);
    this.impacts.update(0, true);
    this.pending.clear();
    this.previous = '';
  }
  private batch(
    key: string,
    type: string,
    w: number,
    h: number,
    v: number,
    picked: boolean,
    detail: string,
    light: boolean,
  ): Batch | undefined {
    let batch = this.batches.get(key);
    if (!batch) {
      const model = modelFor(type, w, h, v, this.winter, picked, detail, this.compact, light);
      if (!model) {
        this.missing.add(type);
        return;
      }
      const geo = bake(
        model,
        /rock|boulder|cliff|shingle|river_|pebble|den_stone|pillar|stalagmite/.test(type) && type !== 'rocket_slide'
          ? -2
          : 0,
      );
      const paint = this.paint;
      const material = paint.constrained && canopyTrees.test(type) ? paint.foliage : paint.solid;
      const mesh = new T.InstancedMesh(geo, material, 8);
      mesh.customDepthMaterial = this.paint.depth;
      mesh.name = key;
      mesh.count = 0;
      mesh.visible = false;
      mesh.castShadow = mesh.receiveShadow = true;
      const canopy = canopyTrees.test(type) || type === 'great_tree' || type === 'great_tree_lit';
      const order = this.compact ? new InstanceOrder(canopy) : undefined;
      order?.attach(mesh);
      batch = { mesh, order, lastUsed: this.now, vents: model.userData.chimneys };
      this.batches.set(key, batch);
      this.root.add(mesh);
    }
    return batch;
  }
  private add(
    type: string,
    x: number,
    z: number,
    w: number,
    h: number,
    yaw = 0,
    scale = 1,
    height?: number,
    style?: number,
    picked = false,
    detail = '',
    plant?: Growth,
    distance = 0,
  ): Batch | undefined {
    if (this.missing.has(type)) return;
    const v = style ?? plant?.variant ?? (VARIED.test(type) ? Math.floor(hash2(x, z, 14) * 4) : 0);
    const base = type + '-' + w + '-' + h + '-' + v + (picked ? '-picked' : '') + (detail ? '-' + detail : '');
    const far = this.detail.distant(type, x, z, w, h);
    const light = far ?? this.paint.constrained;
    const key = light ? base + '/far' : base;
    const queue = (key: string, light: boolean, distance: number) => {
      const prepared = this.batches.get(key);
      if (prepared) prepared.lastUsed = this.now;
      else if ((this.pending.get(key)?.distance ?? Infinity) > distance)
        this.pending.set(key, { key, type, w, h, variant: v, picked, detail, distance, light });
    };
    if (distance > 0) {
      queue(key, light, distance);
      return;
    }
    if (this.detail.prepare) queue(light ? base : base + '/far', !light, this.detail.prepare);
    this.pending.delete(key);
    const batch = this.batch(key, type, w, h, v, picked, detail, light);
    if (!batch) return;
    let mesh = batch.mesh;
    if (mesh.count === mesh.instanceMatrix.count) {
      const next = new T.InstancedMesh(mesh.geometry, mesh.material, mesh.count * 2);
      next.customDepthMaterial = this.paint.depth;
      next.count = mesh.count;
      next.instanceMatrix.array.set(mesh.instanceMatrix.array);
      if (mesh.instanceColor) {
        next.setColorAt(0, white);
        next.instanceColor!.array.set(mesh.instanceColor.array);
      }
      next.name = key;
      next.castShadow = next.receiveShadow = true;
      this.root.remove(mesh);
      this.lines.release(mesh);
      mesh.dispose();
      this.root.add(next);
      batch.order?.attach(next);
      batch.mesh = mesh = next;
    }
    batch.lastUsed = this.now;
    const y = height ?? (type === 'lily' || type === 'pond_lantern' ? WATER : this.land.height(x, z));
    this.matrix.makeRotationY(yaw + (plant?.angle ?? 0));
    if (plant) this.matrix.scale(plant.size);
    if (plant || mesh.instanceColor) mesh.setColorAt(mesh.count, plant?.tint ?? white);
    this.matrix.multiplyScalar(scale);
    this.matrix.elements[15] = 1;
    this.matrix.setPosition(x, y, z);
    mesh.setMatrixAt(mesh.count++, this.matrix);
    this.visible++;
    const top = mesh.geometry.boundingBox?.max.y ?? 0;
    if (top * scale * (plant?.size.y ?? 1) >= LOW) {
      const wide = Math.max(w, h) / 2;
      if (Math.abs(x - this.centreX) < REACH + wide && Math.abs(z - this.centreZ) < REACH + wide)
        this.occluders.push({ x, z, geometry: mesh.geometry, matrix: this.matrix.clone() });
    }
    if (type === 'gear_board') this.sightTargets.push(new T.Vector4(x, y + 1.15, z + 0.17, 0.503));
    if (type === 'dig_spot' || type === 'dug_spot') this.sightTargets.push(new T.Vector4(x, y + 0.19, z, 0.08));
    if (oneHouse(type)) this.houses.push({ x, z, w, h, top: y + (mesh.geometry.boundingBox?.max.y ?? 5) });
    if (batch.vents) for (const p of batch.vents) this.chimneys.push(p.clone().applyMatrix4(this.matrix));
    const ly = LIGHT_HEIGHT[type];
    if (ly) this.lights.push({ x, y: y + ly, z, power: 7, radius: 3.25 });
    if (type === 'crystal' && this.land.rock)
      this.lights.push({ x, y: y + 0.89, z, power: 3.8, radius: 2.1, colour: 0x55dedf });
    if (type === 'cinder') this.lights.push({ x, y: y + 0.078, z, colour: 0xff531c, power: 0.91, radius: 0.721 });
    if (type === 'mine_mouth' && detail === 'lit') {
      this.lights.push({ x: x + 0.766, y: y + 1.783, z: z + h * 0.5 - 0.622, power: 4.8, radius: 2.195 });
      this.lights.push({ x: x - 0.634, y: y + 1.622, z: z - 0.292, power: 4.02, radius: 1.821 });
    }
    if (type === 'great_tree_lit') {
      this.lights.push({ x, y: y + 6.55, z, power: 11, radius: 4.1 });
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4;
        const r = 2.18 - i * 0.115;
        this.lights.push({
          x: x + Math.sin(a) * r,
          y: y + 1.7 + i * 0.346,
          z: z + Math.cos(a) * r,
          power: i % 3 === 0 ? 2 : 0,
          radius: 1.5,
        });
      }
    }
    if (type === 'lantern_string' || type === 'fairy_lights') {
      for (const off of [-0.38, 0, 0.38])
        this.lights.push({
          x: x + off * w,
          y: y + (type === 'lantern_string' ? 2.15 : 1.55),
          z,
          power: off ? 0 : 5,
          radius: off ? 1.5 : 2,
        });
    }
    if (w >= 3 && h >= 3 && type !== 'great_tree_lit' && type !== 'great_tree') {
      this.lights.push({ x, y: y + 1.25, z: z + h * 0.5 + 0.1, power: 3, radius: 0 });
    }
    return batch;
  }
  update(g: Game, rig: CameraRig, separate?: ReadonlySet<number>, detailRange = 0): boolean {
    const { s, rt, c } = g;
    const { area: a } = this.land;
    const frame = rig.framing;
    const { x: cx, z: cz } = frame;
    const party = rig.party.active || !!rt.cut?.backdrop;
    const backdrop = rt.cut?.backdrop;
    const active = activeToy(g);
    const key =
      detailRange +
      '/' +
      (this.chests.placed ?? '-') +
      '/' +
      active +
      '/' +
      Math.floor(cx) +
      '/' +
      Math.floor(cz) +
      '/' +
      (frame.distance === undefined ? 'ortho' : Math.round(frame.distance * 2)) +
      '/' +
      Math.ceil(frame.width) +
      '/' +
      Math.round(frame.yaw / 4) +
      '/' +
      Math.round(frame.pitch / 3) +
      '/' +
      Math.round(frame.y * 2) +
      '/' +
      backdrop +
      '/' +
      party +
      '/' +
      rig.scene.id +
      '/' +
      rt.questRev +
      '/' +
      s.shards +
      '/' +
      !!s.flags.hall_open +
      '/' +
      !!s.flags.site_mine_torches;
    if (this.revision === rt.worldRev && key === this.previous) return false;
    this.previous = key;
    this.revision = rt.worldRev;
    this.frame++;
    this.now = Math.max(this.now + 0.001, performance.now());
    this.pending.clear();
    this.detail.begin(frame, detailRange);
    for (const b of this.batches.values()) {
      b.mesh.count = 0;
      if (b.order) b.order.targets.length = 0;
    }
    this.visible = 0;
    this.lights.length = this.chimneys.length = this.sightTargets.length = this.houses.length = 0;
    this.occluders.length = 0;
    this.centreX = cx;
    this.centreZ = cz;
    const live = rt.live[a.id];
    const view = new ViewBounds(frame);
    const rx = view.radius,
      rz = view.radius;
    const far = view.radius + WARM_DISTANCE + 13;
    this.impacts.clearSlots();
    this.joints.clear();
    this.floors.clear();
    this.joiners ??= a.objects.flatMap((o, i) => (joins(o.type) ? [i] : []));
    for (const i of this.joiners) {
      const o = a.objects[i]!;
      if (live ? live[i] : objLive(g, o)) this.joints.add(o.y * 1024 + o.x);
    }
    for (const p of s.placed)
      if (p.area === a.id) {
        if (joins(p.item)) this.joints.add(p.y * 1024 + p.x);
        if (c.items[p.item]?.place?.layer === 'floor') this.floors.add(p.y * 1024 + p.x);
      }
    const nearby = [cx, cz, far].join('/');
    if (this.near.key !== nearby)
      this.near = {
        key: nearby,
        ids: a.objects.flatMap((o, i) =>
          (this.land.room && o.x >= this.land.width - 1) || Math.abs(o.x - cx) > far || Math.abs(o.y - cz) > far
            ? []
            : [i],
        ),
      };
    for (const i of this.near.ids) {
      const o = a.objects[i]!;
      let type = o.type;
      if (rig.scene.frame && rig.scene.obscure(o.x, o.y, type)) continue;
      if (party && !type.startsWith('great_tree')) {
        const w = c.objects[type]?.w ?? 1,
          h = c.objects[type]?.h ?? 1;
        // Clear the procession route. In the low shots, even the next
        // street's roofs can hide the guests. Keep the scenery behind them.
        if (o.x >= 67 && o.x <= 102 && o.y + h > 57 && o.y < 69) continue;
        if (rig.party.close && view.inFront(o.x + w / 2, o.y + h / 2, w, h)) continue;
      }
      const def = c.objects[o.type]!;
      const fixture = (this.fixtures[i] ??= this.fixture(i, def.w ?? 1, def.h ?? 1));
      if (fixture.onTrack) continue;
      if (backdrop && (type === 'lantern_string' || type === 'ladder_up')) continue;
      if (
        type === 'station' ||
        type === 'waterfall' ||
        i === active ||
        separate?.has(i) ||
        (a.id === 'meet' && type === 'chalk_hopscotch') ||
        (type === 'cottage_frame' && a.id === 'cottage')
      )
        continue;
      if (backdrop && type.startsWith('great_tree')) {
        if (type !== (backdrop === 'bd_boom' ? 'great_tree' : 'great_tree_lit')) continue;
      } else if (type === 'dig_spot' && s.taken[o.id]) {
        // Only a visual reminder. The simulation keeps the hole inactive.
        type = 'dug_spot';
      } else if (live ? !live[i] : !objLive(g, o)) continue;
      const { w, h, x, z, base, trail } = fixture;
      const cart = type === 'minecart';
      if (cart) {
        // A track can already cross the screen with its parked cart still
        // off camera. Keep both approaches in the warm area.
        const run = o.d === 'l1' ? 14 : 6;
        const d = view.distance('rail', x + run / 2 - 1, z, base, run + 3, 13);
        if (d <= WARM_DISTANCE) this.add('cart_rails', x, z, 1, 1, 0, 1, base, 0, false, o.d, undefined, d);
      }
      const distance = this.land.room ? 0 : view.distance(type, x, z, base, w, h);
      if (distance > WARM_DISTANCE) continue;
      const spent = def.node?.stump && s.nodes[o.id] !== undefined;
      if (spent && def.node?.verb === 'chop') type = 'tree_stump';
      const wall = type === 'cottage_frame' || type === 'lamp_window';
      // The four lanes laid out in tools/map/island.ts run east–west.
      // Their gates are across the path and the same gum trees grow low.
      if (trail && type === 'gum_tree') type = 'mallee';
      const turning = type === 'rim_rock' || type === 'burnt_tree' || type === 'mallee';
      const gate = trail && (type === 'web_wall' || type === 'web_high');
      const yaw = turning ? hash2(o.x, o.y, 83) * Math.PI * 2 : gate ? Math.PI * 0.356 : 0;
      const byFalls = type === 'dark_oak' && fixture.byFalls;
      if (distance <= 0 && fixture.charred) {
        if (type === 'scorch') this.add('cinder', x, z, 1, 1, 0, 1.207);
        if (type === 'burnt_tree') this.add('scree', x, z, 1, 1, o.x * 3.25 + o.y * 2.91, 1.479);
      }
      // The two entrances depend on saved repair and quest state, including when
      // the player completes either objective without moving the camera.
      let detail: string | undefined;
      if (type === 'gear_board') detail = o.d;
      if (type === 'hall_gate') detail = s.flags.hall_open ? 'open' : String(Math.min(6, s.shards));
      if (type === 'mine_mouth' && s.flags.site_mine_torches) detail = 'lit';
      // The tree can be replaced by a stump at this index until regrowth.
      const plant = type === 'tree_stump' ? undefined : (this.growth[i] ??= growthAt(type, x, z, this.winter));
      const batch = this.add(
        type,
        x,
        wall ? 1.085 : z,
        w,
        h,
        yaw,
        byFalls ? 0.546 : 1,
        wall ? 1.535 : type === 'lily' || type === 'pond_lantern' ? WATER : cart ? base + RAIL_HEIGHT : base,
        type === 'rail' && a.id === 'mine2'
          ? 10
          : joins(type)
            ? this.joint(o.x, o.y)
            : type === 'socket_stone'
              ? s.shards
              : undefined,
        spent && def.node?.verb === 'shake',
        detail,
        plant,
        distance,
      );
      if (batch && def.node) {
        const index = batch.mesh.count - 1;
        const target = this.impacts.remember(i, batch, index, yaw + (plant?.angle ?? 0), this.matrix);
        if (batch.order) batch.order.targets[index] = target;
      }
    }
    if (a.id === 'island' && Math.hypot(cx - 107.5, cz - 8.5) < 23) {
      this.lights.push({ x: 107.5, y: 0.879, z: 8.736, power: 3.06, radius: 1.627, colour: 0x5dd5cf });
    }
    for (const { type, x, z, w, h, yaw, scale, y, plant } of this.spots(cx, cz, rx, rz, !!s.flags.king_friend)) {
      if (rig.scene.frame && rig.scene.obscure(x, z, type)) continue;
      // The cottage bushes are garden decorations, outside the object list.
      if (rig.party.close && view.inFront(x, z, w, h)) continue;
      const distance = view.distance(type, x, z, y, w, h);
      if (distance <= WARM_DISTANCE) this.add(type, x, z, w, h, yaw, scale, y, undefined, false, '', plant, distance);
    }
    for (const p of s.placed) {
      if (party || rig.scene.frame || p.k === this.chests.placed) continue;
      if (this.land.room && p.x >= this.land.width - 1) continue;
      if (p.area !== a.id || Math.abs(p.x - cx) > rx + 4 || Math.abs(p.y - cz) > rz + 4) continue;
      const d = c.items[p.item]?.place;
      if (!d) continue;
      const w = d.w ?? 1,
        h = d.h ?? 1,
        rot = p.rot ?? 0;
      const x = p.x + (rot % 2 ? h : w) / 2,
        z = p.y + (rot % 2 ? w : h) / 2;
      const lift = d.layer === 'object' && this.floors.has(p.y * 1024 + p.x) ? 0.06 : 0;
      if (p.item === 'snow_golem') {
        this.friends.place(p.k, x, this.land.height(x, z) + lift, z, this.frame);
        continue;
      }
      this.add(
        p.item,
        x,
        z,
        w,
        h,
        -Math.PI * 0.5 * rot,
        1,
        this.land.height(x, z) + lift,
        joins(p.item) ? this.joint(p.x, p.y) : undefined,
      );
    }
    this.friends.trim(this.frame);
    if (!backdrop && !party) markSites(g, a, cx, cz, rx, (x, z, w, h) => this.add('construction', x, z, w, h));
    if (a.id === 'island' || a.id === POT_AREA)
      for (const crop of s.crops) {
        const n = potCropN(crop);
        const pot = n ? potAt(g, n) : undefined;
        if (n ? a.id !== POT_AREA || !pot : a.id !== 'island') continue;
        const x = (pot?.x ?? crop.x) + 0.5,
          z = (pot?.y ?? crop.y) + 0.5;
        if (Math.abs(x - cx) > rx || Math.abs(z - cz) > rz) continue;
        const y = this.land.height(x, z) + (pot ? 0.51 : 0.074);
        this.add(crop.seed, x, z, 1, 1, 0, pot ? 0.57 : 1, y, potStage(g, crop));
      }
    for (const b of this.land.bridges) {
      if (Math.abs(b.x - cx) > rx + 5 || Math.abs(b.y - cz) > rz + 5) continue;
      for (const t of [-1, 1])
        this.lights.push({
          x: b.x + b.w / 2 + t * (b.alongZ ? b.w / 2 : -b.w / 2),
          y: 1.43,
          z: b.y + b.h / 2 - (t * b.h) / 2,
          power: 8,
          radius: 3.2,
        });
    }
    const idle: Batch[] = [];
    for (const b of this.batches.values()) {
      const mesh = b.mesh;
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      } else if (b.lastUsed !== this.now) idle.push(b);
    }
    // A quick orbit changes the visible set dozens of times. Cache recent
    // meshes by time and cap unused vertex storage, even during repeat warps.
    // The baked layout has 14 floats per vertex, plus a matching GPU copy.
    let spare = this.compact ? 110_000 : 240_000;
    idle.sort((a, b) => b.lastUsed - a.lastUsed);
    for (const b of idle) {
      const { mesh } = b;
      const count = mesh.geometry.getAttribute('position').count;
      if (!rig.jumped && this.now - b.lastUsed < 16_000 && count <= spare) {
        spare -= count;
        continue;
      }
      this.root.remove(mesh);
      this.lines.release(mesh);
      mesh.dispose();
      mesh.geometry.dispose();
      this.batches.delete(mesh.name);
    }
    return true;
  }
  dispose(): void {
    this.friends.dispose();
    this.impacts.dispose();
    this.chests.dispose();
    for (const { mesh } of this.batches.values()) {
      mesh.geometry.dispose();
      this.lines.release(mesh);
      mesh.dispose();
    }
    this.batches.clear();
    this.pending.clear();
    this.root.clear();
  }
}
