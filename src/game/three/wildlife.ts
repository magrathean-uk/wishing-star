import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { free, regionAt } from '../../core/grid.ts';
import type { Game } from '../../core/types.ts';
import { type FieldStyle, fieldStyle } from '../world/ambience/fieldTable.ts';
import type { CameraRig } from './camera.ts';
import { trout } from './fishing.ts';
import { clamp, type Land, WATER } from './land.ts';
import type { Rings } from './rings.ts';
import type { ScenicPaint } from './sculpt.ts';
import { Wings } from './wings.ts';

const { cos, sin, PI } = Math;
type Patch = { x: number; z: number; start: number };
const nowhere = (): Patch => ({ x: 0, z: 0, start: -100 });
const ease = T.MathUtils.smoothstep;

// Animals here are scenery. Sample stable points in the same meadow or river
// as the player. Never touch a quest animal or the story's random stream.
export class Wildlife {
  readonly root = new T.Group();
  private readonly birds: Wings[];
  private readonly butterflies: Wings[];
  private readonly land: Land;
  private readonly shoal: T.Mesh<T.BufferGeometry>;
  private readonly petals = new T.InstancedMesh(
    new T.OctahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ side: T.DoubleSide }),
    20,
  );
  private readonly pose = new T.Object3D();
  private readonly flowers = [nowhere(), nowhere()];
  private readonly perch = nowhere();
  private readonly fish = nowhere();
  private readonly sky = nowhere();
  private readonly drifting: Patch[] = [];
  private departure = -100;
  private away = 1;
  private spawnBird = 0;
  private spawnFish = 6;
  private clock = 0;
  private cycle = 0;
  private seed = 0;
  private driftKind = '';
  constructor(land: Land, paint: ScenicPaint) {
    this.land = land;
    this.birds = [new Wings(paint), new Wings(paint), new Wings(paint)];
    this.butterflies = [new Wings(paint, [0xff8c1e, 0xffbd31]), new Wings(paint, [0x49cee8, 0x417efd])];
    this.shoal = new T.Mesh(trout(), paint.material);
    this.shoal.name = 'Jumping trout';
    this.shoal.visible = false;
    this.petals.count = 0;
    this.petals.frustumCulled = false;
    this.petals.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < this.petals.instanceMatrix.count; i++) this.drifting.push(nowhere());
    this.root.add(this.shoal, this.petals, ...[...this.birds, ...this.butterflies].map((o) => o.root));
  }
  private place(g: Game, at: Patch, min: number, max: number, water = false) {
    const key = this.seed++;
    for (let n = 0; n < 35; n++) {
      const a = (key + 1) * 3.17 + n * 2.39996;
      const r = min + (max - min) * hash2(n, key, 14);
      const x = Math.floor(g.s.x + cos(a) * r) + 0.5,
        z = Math.floor(g.s.y + sin(a) * r) + 0.5;
      const tile = this.land.tile(x, z);
      if (water) {
        if (!'wWq'.includes(tile) || x < 1 || z < 1 || x >= this.land.area.w - 1 || z >= this.land.area.h - 1) continue;
        if (!'wWq'.includes(this.land.tile(x + 1, z))) continue;
      } else if (!'gGdps'.includes(tile) || !free(g, g.s.area, x, z, 0.44) || this.land.onTrack(x, z)) continue;
      at.start = this.clock;
      at.x = x;
      at.z = z;
      return true;
    }
    return false;
  }
  private flight(g: Game, rig: CameraRig) {
    const t = this.clock,
      roost = this.perch;
    const cycle = Math.floor((t + 13) / 48);
    if (cycle !== this.cycle) {
      this.cycle = cycle;
      this.sky.start = t;
      this.sky.x = rig.look.x;
      this.sky.z = rig.look.z;
      this.spawnBird = t + 9;
      this.perch.start = -100;
    }
    const passing = t - this.sky.start;
    if (passing < 7) {
      for (const [i, b] of this.birds.entries()) {
        const u = passing / 7;
        const x = this.sky.x + (u - 0.5) * 33 - i * 1.254;
        const z = this.sky.z + i * 1.482 + sin(t * 1.29 + i) * 0.57;
        const y = 4.17 + 0.26 * cos(i * 3 + t * 1.5);
        b.fly(x, y, z, PI * 0.51, 0.028 * cos(t * 2.2), 0.24 * sin(t * 2 - i), t * 18.41 - i * 1.26);
      }
      return;
    }
    if (t >= this.spawnBird) {
      this.spawnBird = t + 12 + hash2(this.seed, 327) * 7;
      if (!this.place(g, roost, 3.67, 6.53)) return;
      this.away = roost.x > g.s.x ? 1 : -1;
      this.departure = t + 4.75 + hash2(this.seed, 202);
    }
    const bird = this.birds[0]!;
    if (t - roost.start > 11) return;
    const dist = Math.hypot(g.s.x - roost.x, g.s.y - roost.z);
    if (dist < 2.38) this.departure = Math.min(this.departure, t);
    const up = t - this.departure;
    const away = this.away;
    const y = this.land.height(roost.x, roost.z) + 0.168;
    if (up > 4.2) return;
    if (up < 0) {
      const d = t - roost.start;
      const hop = Math.max(0, sin(d * 6.38)) ** 3 * 0.057;
      const land = 1 - ease(d, 0, 0.819);
      bird.fly(
        roost.x + away * land * 2.157,
        y + hop + land * 1.323,
        roost.z + 0.169 * sin(d * 2.61) - land * 0.58,
        -away * (0.68 + 0.42 * sin(t * 1.89)),
        0.21 * sin(t * 2.62) - 0.09,
        0,
        t * 30,
        1 - ease(land, 0, 0.65),
      );
    } else {
      bird.fly(
        roost.x + away * up * 3.05,
        y + up * (3.18 - 0.428 * up),
        roost.z - up * 2.377,
        away * 2.232,
        -0.72 * (1 - clamp(up / 1.123)),
        away * 0.448 * sin(up * 4.183),
        up * 32.6,
      );
    }
  }
  private flutter(g: Game, n: number) {
    const t = this.clock;
    for (let i = 0; i < n; i++) {
      const b = this.butterflies[i]!,
        p = this.flowers[i]!;
      const distance = Math.hypot(p.x - g.s.x, p.z - g.s.y);
      if ((t - p.start >= 14.1 || distance > 11) && !this.place(g, p, 2.76, 6.47)) continue;
      const age = t - p.start;
      const a = t * (i ? 1.17 : 1.46) + i * 2.23;
      const x = p.x + 1.28 * cos(a),
        z = p.z + 0.482 * sin(a * 2.15);
      const y = 0.829 + 0.291 * cos(a * 1.53) + 0.127 * sin(a * 5.17);
      const dir = Math.atan2(-1.28 * sin(a), 1.036 * cos(a * 2.15));
      b.root.scale.setScalar(0.744 * ease(age, 0, 0.5) * (1 - ease(age, 13.57, 14.06)));
      b.fly(x, y, z, dir, 0.154 * sin(a * 4.638), 0.368 * sin(a * 1.61), t * 39.28 + i * 3.14);
    }
  }
  private jump(g: Game, rings: Rings) {
    const t = this.clock,
      at = this.fish;
    if (t >= this.spawnFish) {
      this.spawnFish = t + 2.65;
      if (this.place(g, at, 2.31, 6.55, true)) this.spawnFish = t + 13 + 4 * hash2(this.seed, 112);
    }
    const elapsed = t - at.start;
    if (elapsed > 1.55) return;
    const u = clamp(elapsed / 0.819);
    if (u < 1) {
      this.shoal.visible = true;
      this.shoal.position.set(at.x + u, WATER - 0.143 + u * (1 - u) * 3.27, at.z - 0.235 * sin(u * PI));
      this.shoal.rotation.set(0.241 * cos(t * 12), 0.31 * sin(t * 16), Math.atan2(2.41 * (1 - 2 * u), 1));
      this.shoal.scale.setScalar(0.674);
    }
    const wave = (x: number, p: number) => {
      if (p < 0 || p >= 1) return;
      rings.add(x, WATER + 0.061, at.z, 0.109 + p * 0.697, 0xc3faff, (1 - p) * 0.633, 0, -1, 0.029);
    };
    wave(at.x, elapsed * 1.36);
    wave(at.x + 1, (elapsed - 0.766) * 1.27);
    wave(at.x + 1, (elapsed - 0.911) * 1.45);
  }
  private drift(g: Game, style: FieldStyle) {
    if (style.kind === 'sea' || style.kind === 'firefly') return;
    const t = this.clock,
      m = this.petals;
    if (this.driftKind !== style.kind) {
      this.driftKind = style.kind;
      m.material.color.setHex(style.tint);
      for (const p of this.drifting) p.start = -100;
    }
    for (let i = 0; i < style.count; i++) {
      const p = this.drifting[i]!,
        seed = hash2(i, 341);
      const life = 4.91 + seed * 3.36;
      const dx = p.x - g.s.x,
        dz = p.z - g.s.y;
      if (p.start === -100 || t - p.start > life || dx * dx + dz * dz > 198) {
        const a = hash2(i, this.seed++, 8) * 2 * PI;
        const r = 3.12 + hash2(i, this.seed) * 7.34;
        p.x = g.s.x + cos(a) * r;
        p.z = g.s.y + sin(a) * r;
        p.start = t - (p.start === -100 ? seed * life : 0);
      }
      const u = (t - p.start) / life;
      const x = p.x + u * 1.31 + 0.337 * sin(t * 2.873 + i);
      const z = p.z + 0.264 * cos(t * 2.24 + 2.41 * i);
      const size =
        (style.kind === 'petal' ? 0.077 : style.kind === 'leaf' ? 0.089 : 0.047) *
        ease(u, 0, 0.123) *
        (1 - ease(u, 0.871, 1));
      this.pose.position.set(x, 3.748 * (1 - u) + 0.239 * sin(t * 3.112 + i), z);
      this.pose.rotation.set(t * 1.464 + i, t * 2.43 + i * 0.42, sin(t * 4 + seed));
      this.pose.scale.set(size, size * 0.24, size * (style.kind === 'chaff' ? 3.71 : 1.27));
      this.pose.updateMatrix();
      m.setMatrixAt(m.count++, this.pose.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }
  update(g: Game, rig: CameraRig, rings: Rings, dt: number, dark: number, rain: number, reduced: boolean) {
    this.root.visible = !reduced && !g.rt.cut?.backdrop && !g.rt.train && !g.rt.build && this.land.area.id === g.s.area;
    if (!this.root.visible) return;
    this.clock += dt;
    for (const b of this.birds) b.root.visible = false;
    for (const b of this.butterflies) b.root.visible = false;
    this.shoal.visible = false;
    this.petals.count = 0;
    const region = regionAt(this.land.area, Math.floor(g.s.x), Math.floor(g.s.y));
    const style = fieldStyle(region, dark * 0.66, g.s.xmas);
    if (style) this.drift(g, style);
    if (dark < 0.45 && rain < 0.43) this.flight(g, rig);
    if (rain < 0.08 && style?.butterflies) this.flutter(g, style.butterflies);
    if (g.rt.mode === 'play' && !g.rt.fun && !g.s.xmas && rain < 0.35) this.jump(g, rings);
  }
  dispose() {
    for (const b of [...this.birds, ...this.butterflies]) b.dispose();
    this.petals.dispose();
    this.petals.material.dispose();
    this.petals.geometry.dispose();
    this.shoal.geometry.dispose();
    this.root.clear();
  }
}
