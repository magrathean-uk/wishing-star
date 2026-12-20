// While a toy is in use, lift just that prop out of the map batch. Both the
// seat and its rider use the same clock, so a good push changes both at once.
import * as T from 'three';
import { funClock, funPose, funThing } from '../../core/fun.ts';
import type { Game, FunRun } from '../../core/types.ts';
import { type Land, clamp, mix } from './land.ts';
import { bake, heldProp, Sculpture, vary } from './sculpt.ts';
import { makeToys } from './toys.ts';

const movable = new Set(['swing_set', 'seesaw', 'toy_train', 'trampoline', 'alphabet_blocks']);

export function activeToy(g: Game): number {
  const r = g.rt.fun;
  if (!r || r.obj < 0) return -1;
  const o = g.c.areas[g.s.area]?.objects[r.obj];
  return o && movable.has(o.type) ? r.obj : -1;
}

// The rules give a swing's angle in drawing degrees for the old front view.
// Recover its amplitude, then rotate a 1.74-tile suspension in three dimensions.
function swing(angle: number, reduced: boolean): number {
  return angle * (reduced ? 0.014 : 0.052);
}
function tilt(r: FunRun, t: number, reduced: boolean): number {
  return -T.MathUtils.degToRad(funThing(r, t).ang) * (reduced ? 0.54 : 1.335);
}

const height: Record<string, number> = {
  throne: 0.627,
  garden_bench: 0.49,
  stone_bench: 0.47,
  shop_stool: 0.611,
  cafe_seat: 0.475,
  school_desk: 0.457,
  picnic_blanket: 0.07,
  tree_stump: 0.41,
  hay_bale: 0.64,
  den_cushion: 0.256,
  chair: 0.607,
  cat_sofa: 0.485,
};
export type Gesture =
  | 'rail'
  | 'rest'
  | 'push'
  | 'see'
  | 'chute'
  | 'scoop'
  | 'snuggle'
  | 'shoulders'
  | 'high-five'
  | 'lever'
  | 'volley'
  | 'leap'
  | 'throw';
export interface PlayFrame {
  x: number;
  z: number;
  lift: number;
  yaw?: number;
  lean: number;
  gesture?: Gesture;
  roll: number;
  beat: number;
}
export function frame(): PlayFrame {
  return { x: 0, z: 0, lift: 0, lean: 0, roll: 0, beat: 0 };
}
/** Return a reusable visual pose. Game collision stays on the original route. */
export function playFrame(
  out: PlayFrame,
  g: Game,
  r: FunRun,
  friend: boolean,
  now: number,
  x: number,
  z: number,
  reduced: boolean,
): void {
  const t = funClock(r, now),
    p = funPose(r, friend ? 1 : 0, t);
  out.x = x + p.sway;
  out.z = z;
  out.lift = p.lift;
  out.yaw = undefined;
  out.gesture = undefined;
  out.lean = 0;
  out.roll = -T.MathUtils.degToRad(p.ang);
  out.beat = 0;
  if (friend && r.ft < 0) return;
  const o = g.c.areas[g.s.area]!.objects[r.obj];
  const placed = r.obj < 0 ? g.s.placed.find((v) => v.k === r.placed) : undefined;
  const id = o?.type ?? placed?.item ?? '';
  switch (r.move) {
    case 'swing': {
      const a = swing(p.ang, reduced);
      out.x = x;
      out.z = z + 1.74 * Math.sin(a);
      out.lift = 1.74 * (1 - Math.cos(a)) + 0.024;
      out.roll = 0;
      if (!friend && r.leap !== undefined && t >= r.leap) {
        const k = clamp((t - r.leap) / Math.max(0.001, r.secs - r.leap));
        out.lift += 1.05 * Math.sin(Math.PI * k);
        out.lean = 0.196 * Math.sin(k * 2 * Math.PI);
      } else {
        out.gesture = 'push';
        out.lean = -a * 0.38;
        out.beat = a;
      }
      break;
    }
    case 'seesaw': {
      const a = tilt(r, t, reduced),
        side = friend ? 1 : -1;
      out.gesture = 'see';
      out.yaw = (-side * Math.PI) / 2;
      out.lift = 0.084 + side * 0.8 * Math.sin(a);
      out.lean = a * side;
      out.z = z + 0.06;
      if (o) out.x = o.x + 1.5 + side * 0.8 * Math.cos(a);
      break;
    }
    case 'slide': {
      if (!o) break;
      const u = T.MathUtils.smoothstep(t, 0.4, 1.397);
      const stand = T.MathUtils.smoothstep(t, 1.214, 1.512);
      out.x = mix(o.x + 1 + 0.8 * u, r.bx, stand);
      out.z = mix(o.y + 1.72 + 0.92 * u, r.by, stand);
      out.yaw = Math.atan2(0.8, 0.92);
      out.lift = (0.1 + 0.95 * (1 - u) ** 1.55 - 0.408) * (1 - stand);
      if (t < 1.39) out.gesture = 'chute';
      out.lean = -0.121 + 0.44 * (1 - u);
      break;
    }
    case 'bounce':
      out.lift = 0.553 * funThing(r, t).sy + p.lift * (reduced ? 1 : 1.86);
      break;
    case 'splash':
      out.lift += id === 'paddling_pool' ? 0.111 : 0.035;
      break;
    case 'ride':
      out.gesture = 'see';
      out.lift += friend ? -0.041 : 0.094;
      out.yaw = Math.PI * 0.5;
      break;
    case 'sit':
      out.gesture = 'rest';
      out.yaw = placed ? (-(placed.rot ?? 0) * Math.PI) / 2 : undefined;
      out.lift = (height[id] ?? 0.441) - 0.443;
      if (placed) {
        const d = g.c.items[placed.item]?.place;
        const swap = (placed.rot ?? 0) % 2;
        out.x = placed.x + 0.5 * ((swap ? d?.h : d?.w) ?? 1) + Math.sin(out.yaw ?? 0) * 0.069;
        out.z = placed.y + 0.5 * ((swap ? d?.w : d?.h) ?? 1) + Math.cos(out.yaw ?? 0) * 0.069;
      }
      break;
    case 'dig':
    case 'pat': {
      out.gesture = 'scoop';
      out.beat = ((friend ? r.ft : t) * 2 * Math.PI) / 0.6;
      out.lift += r.move === 'dig' ? -0.262 : -0.381;
      if (r.move === 'dig') out.yaw = friend ? -Math.PI * 0.79 : Math.PI * 0.79;
      break;
    }
    case 'hide':
      out.lift = p.alpha < 0.8 ? -0.323 : 0;
      out.gesture = p.alpha < 0.8 ? 'rest' : undefined;
      break;
    default:
      break;
  }
}

function castle(stage: number): T.BufferGeometry {
  const m = new Sculpture(),
    sand = 0xe6ae5f;
  m.orb(0xd69e56, 0, 0.161, 0, 0.58, 0.264, 0.398);
  m.post(sand, 0, 0.331, 0, 0.261, 0.303, true);
  if (stage > 1) {
    for (const s of [-1, 0, 1]) {
      const x = s * 0.331,
        y = s === 0 ? 0.74 : 0.52;
      m.post(sand, x, y * 0.5, -0.041, 0.19, y, true);
      m.post(0xc68d4c, x, y - 0.056, -0.041, 0.177, 0.037);
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3;
        m.box(
          vary(0xf7c36c, j, s),
          x + Math.cos(a) * 0.12,
          y + 0.044,
          -0.041 + Math.sin(a) * 0.12,
          0.087,
          0.101,
          0.074,
        ).rotation.y = a;
      }
    }
    m.arch(0x7a4731, 0, 0.247, 0.303, 0.154, 0.192, 0.063);
  }
  if (stage > 2) {
    m.post(0x976137, 0, 0.952, -0.067, 0.021, 0.546);
    m.box(0xd83826, 0.162, 1.095, -0.069, 0.303, 0.192, 0.023);
    m.orb(0xffdd68, 0, 1.229, -0.065, 0.034);
  }
  return bake(m);
}

export class Playground {
  readonly root = new T.Group();
  private readonly toy = new T.Group();
  private readonly mat: T.Material;
  private readonly sand: T.Mesh[] = [];
  private readonly towers: T.BufferGeometry[] = [];
  private index = -1;
  private readonly parts: T.Mesh[] = [];
  private readonly base = new T.Vector3();
  constructor(material: T.Material) {
    this.mat = material;
    this.root.add(this.toy);
  }
  private choose(g: Game, land: Land, i: number): void {
    this.clear();
    this.index = i;
    if (i < 0) return;
    const o = land.area.objects[i]!,
      d = g.c.objects[o.type]!;
    const x = o.x + (d.w ?? 1) * 0.5,
      z = o.y + (d.h ?? 1) * 0.5;
    const source = makeToys(o.type, d.w ?? 1, d.h ?? 1, 0, !land.area.indoor && g.s.xmas);
    if (!source) return;
    this.base.set(x, land.height(x, z), z);
    const add = (part: T.Object3D, px = 0, py = 0, pz = 0) => {
      const mesh = new T.Mesh(bake(part).translate(-px, -py, -pz), this.mat);
      heldProp(mesh.geometry);
      mesh.position.set(px, py, pz);
      mesh.castShadow = mesh.receiveShadow = true;
      this.parts.push(mesh);
      this.toy.add(mesh);
    };
    for (const name of ['swing-left', 'swing-right', 'rocker']) {
      const part = source.getObjectByName(name);
      if (!part) continue;
      part.removeFromParent();
      if (name === 'rocker') add(part, 0, 0.44, -0.12);
      else add(part, name === 'swing-left' ? -0.46 : 0.5, 2.2, 0.62);
    }
    add(source);
  }
  update(g: Game, land: Land, alpha: number, reduced: boolean): void {
    const i = activeToy(g);
    if (this.index !== i) this.choose(g, land, i);
    const r = g.rt.fun;
    if (i >= 0 && r && this.parts.length) {
      const t = funClock(r, r.t - (1 - alpha) / 60);
      const p = funThing(r, t);
      this.toy.position.copy(this.base);
      this.toy.position.x += p.dx;
      this.toy.position.z += p.dy;
      this.toy.scale.y = p.sy;
      if (r.move === 'swing') {
        this.parts[0]!.rotation.x = -swing(funPose(r, 0, t).ang, reduced);
        this.parts[1]!.rotation.x = r.friend && r.ft >= 0 ? -swing(funPose(r, 1, t).ang, reduced) : 0;
      } else if (r.move === 'seesaw') this.parts[0]!.rotation.z = tilt(r, t, reduced);
      else this.toy.rotation.z = -T.MathUtils.degToRad(p.ang);
    }
    let n = 0;
    if (g.rt.castles)
      for (const a of Object.values(g.rt.castles)) {
        if (!a.stage || a.area !== g.s.area || g.s.day !== a.day) continue;
        const geo = (this.towers[a.stage] ??= castle(a.stage));
        let mesh = this.sand[n];
        if (!mesh) {
          mesh = new T.Mesh(geo, this.mat);
          mesh.castShadow = mesh.receiveShadow = true;
          this.sand.push(mesh);
          this.root.add(mesh);
        }
        mesh.geometry = geo;
        mesh.visible = true;
        mesh.position.set(a.x, land.height(a.x, a.y) + 0.142, a.y);
        n++;
      }
    while (n < this.sand.length) this.sand[n++]!.visible = false;
  }
  /** Both seats in a shared visit have independent riders. Swings follow
   * the individual push, the seesaw and trampoline share one phase. */
  shared(g: Game, land: Land, index: number, left: number, right: number, tilt: number, stretch: number): void {
    if (this.index !== index) this.choose(g, land, index);
    if (!this.parts.length) return;
    this.toy.position.copy(this.base);
    this.toy.scale.y = stretch;
    const type = land.area.objects[index].type;
    if (type === 'swing_set') {
      this.parts[0].rotation.x = -left;
      this.parts[1].rotation.x = -right;
    } else if (type === 'seesaw') this.parts[0].rotation.z = tilt;
  }

  private clear(): void {
    for (const part of this.parts) part.geometry.dispose();
    this.parts.length = 0;
    this.toy.clear();
    this.toy.rotation.set(0, 0, 0);
    this.toy.scale.setScalar(1);
  }
  dispose(): void {
    this.clear();
    for (const geo of this.towers) geo?.dispose();
    this.root.clear();
  }
}
