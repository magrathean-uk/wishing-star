// A third-person spring arm. The centre of rotation is independent of the
// character's animation, so steps, emotes and tools never rock the horizon.
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { HOP_SECS, trackPoint } from '../../core/train.ts';
import type { Dir, Game, Input } from '../../core/types.ts';
import type { Focus } from './camera.ts';
import { heightFor } from './cast/roster.ts';
import { type Land, mix } from './land.ts';

const rad = Math.PI / 180;
const clamp = MathUtils.clamp;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const behind: Readonly<Record<Dir, number>> = { up: 0, right: -Math.PI / 2, down: Math.PI, left: Math.PI / 2 };
const trees =
  /^(?:oak|birch|pine|palm|dark_oak|gum_tree|mallee|block_oak|poinciana|burnt_tree|apple_tree|orange_tree|banana_tree)$/;
const buildings =
  /house|cottage|greenhouse|cafe|post_office|school|windmill|lookout|nook|mine_mouth|workshop|hall_gate|great_tree|tower/;

// Sweep a 0.24 tile margin around the arm. Consult the live playfield, not
// the drawing batches. Chopping a tree or opening a passage takes effect at once.
export function armClearance(g: Game, land: Land, root: Vector3, yaw: number, pitch: number, length: number): number {
  const { area } = land;
  const table = g.rt.objAt[area.id],
    solid = g.rt.solid[area.id];
  const dx = Math.sin(yaw) * Math.cos(pitch),
    dz = Math.cos(yaw) * Math.cos(pitch),
    lift = Math.sin(pitch);
  for (let r = 0.18; r < length + 0.18; r += 0.18) {
    const d = Math.min(length, r);
    const x = root.x + dx * d,
      z = root.z + dz * d,
      y = root.y + lift * d;
    if (land.ground(x, z) + 0.25 > y) return Math.max(0, d - 0.22);
    for (let j = Math.floor(z - 0.24); j <= Math.floor(z + 0.24); j++) {
      for (let i = Math.floor(x - 0.24); i <= Math.floor(x + 0.24); i++) {
        if (i < 0 || j < 0 || i >= land.width || j >= area.h) continue;
        const k = j * area.w + i;
        if (!solid?.[k]) continue;
        const o = area.objects[table?.[k] ?? -1];
        if (o) {
          if (trees.test(o.type)) {
            if ((x - i - 0.5) ** 2 + (z - j - 0.5) ** 2 > 0.48 ** 2) continue;
          } else if (!buildings.test(o.type)) {
            const def = g.c.objects[o.type];
            if ((def?.w ?? 1) < 3 && (def?.h ?? 1) < 3 && y > 1.45) continue;
          }
        } else {
          const tile = area.terrain[j]?.[i];
          if (tile === 'v' && y > 3.1) continue;
          if (tile !== 'v' && (tile !== 'r' || !land.rock) && (!land.room || y > 1.55)) continue;
        }
        return Math.max(0, d - 0.23);
      }
    }
  }
  return length;
}

// The simulator divides diagonal samples by sqrt(2). Compensate after
// rotation, including when an oblique stick direction becomes cardinal.
export function steerFromView(input: Pick<Input, 'mx' | 'my' | 'facing'>, yaw: number): void {
  const { mx, my } = input,
    length = Math.hypot(mx, my);
  if (!length) return;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const x = (mx * c + my * s) / length,
    z = (my * c - mx * s) / length;
  const scale = Math.min(1, length) * (Math.abs(x) > 1e-6 && Math.abs(z) > 1e-6 ? Math.SQRT2 : 1);
  input.mx = Math.abs(x) > 1e-6 ? scale * x : 0;
  input.my = Math.abs(z) > 1e-6 ? scale * z : 0;
  input.facing = Math.abs(x) > Math.abs(z) ? (x < 0 ? 'left' : 'right') : z < 0 ? 'up' : 'down';
}

// The save stores only four facing directions. Keep the exact walking
// angle when it agrees with that direction, including a diagonal stop.
export function restingHeading(last: number, facing: number): number {
  return Math.cos(last - facing) > Math.cos(0.94) ? last : facing;
}

export class Follow {
  // The farthest indoor mist is solid at 26 tiles. Nothing beyond
  // that point contributes colour, including the far edge of a forest.
  readonly lens = new PerspectiveCamera(53, 16 / 9, 0.1, 26.5);
  readonly pivot = new Vector3();
  private readonly ahead = { x: 0, y: 0, dx: 0, dy: 0 };
  private readonly rear = { x: 0, y: 0, dx: 0, dy: 0 };
  private area = '';
  private lastX = 0;
  private lastZ = 0;
  private heading = 0;
  private desired = 0;
  private heldX = 0;
  private heldY = 0;
  private steering = 0;
  private wait = 0;
  private moving = 0;
  private tilt = 0;
  private zoom = 1;
  autoTurn = true;
  dragSpeed = 1;
  range = 1;
  private span = 5;
  private lift = 0;
  private release = 0;
  private turning = false;
  private combat = 0;
  private tracking = false;
  yaw = 0;
  pitch = 0;
  distance = 0;

  reset() {
    this.area = '';
    this.combat = 0;
    this.tracking = false;
    this.heldX = this.heldY = this.wait = this.moving = this.lift = this.release = 0;
    this.turning = false;
  }
  steer(input: Pick<Input, 'mx' | 'my' | 'facing'>) {
    // Assistance can rotate the camera without changing the destination
    // of a held key. Only a new direction or deliberate orbit rebases it.
    const length = Math.hypot(input.mx, input.my);
    // Ignore thumb jitter and speed changes during an assisted turn.
    if (!length || this.turning || this.tracking || this.heldX * input.mx + this.heldY * input.my < length * 0.99) {
      this.steering = this.yaw;
      this.heldX = length ? input.mx / length : 0;
      this.heldY = length ? input.my / length : 0;
    }
    steerFromView(input, this.steering);
  }
  turn(by: -1 | 0 | 1) {
    if (!by) {
      this.desired = this.heading;
      this.tilt = 0;
      this.zoom = 1;
    } else this.desired = angle(this.desired + by * 30 * rad);
    this.turning = true;
    this.wait = 1.5;
  }
  face(direction: Dir) {
    this.heading = behind[direction];
    this.turn(0);
  }
  orbit(dx: number, dy: number) {
    const gain = this.dragSpeed === 0 ? 0.6 : this.dragSpeed === 2 ? 1.4 : 1;
    this.desired = angle(this.desired + dx * gain * 0.0062);
    this.tilt = clamp(this.tilt - dy * gain * 0.0038, -0.185, 0.51);
    this.turning = true;
    this.wait = 1.5;
  }
  zoomBy(n: number) {
    if (n === 0) this.turn(0);
    else this.zoom = clamp(this.zoom * Math.exp(n), 0.78, 1.4);
  }
  changeRange(index: number) {
    this.range = index;
    this.zoom = 1;
  }
  update(g: Game, land: Land, hero: Focus, dt: number, reduced: boolean) {
    const dx = hero.x - this.lastX,
      dz = hero.z - this.lastZ;
    const moved = dx * dx + dz * dz;
    const jump = this.area !== land.area.id || moved > 9;
    this.area = land.area.id;
    this.lastX = hero.x;
    this.lastZ = hero.z;
    const height = clamp(heightFor(g.s.hero, g.c.chars[g.s.hero]?.body ?? 'biped'), 1.08, 2.1);
    const t = clamp(dt, 0, 0.1);
    const train = g.rt.train;
    // A dodge must not swing the camera away from an incoming attack.
    // Let the player circle a boss while the stick remains screen-relative.
    const balloon =
      hero.balloon && Math.hypot(hero.x - hero.balloon.x, hero.z - hero.balloon.y) < 9 ? hero.balloon : undefined;
    const opponent =
      !train &&
      this.autoTurn &&
      !reduced &&
      (balloon ??
        g.rt.mobs.find(
          (m) =>
            m.st !== 0 &&
            !m.gone &&
            m.area === g.s.area &&
            g.c.mobs[m.id]?.role === 'boss' &&
            Math.hypot(m.x - hero.x, m.y - hero.z) < 13,
        ));
    this.tracking = !!opponent;
    this.combat = mix(
      this.combat,
      balloon ? 1.55 : this.tracking ? 1 : 0,
      jump || reduced ? 1 : 1 - Math.exp(-4.5 * t),
    );
    if (jump) {
      this.heading = this.yaw = this.desired = behind[g.s.dir];
      this.turning = false;
      this.moving = this.wait = this.lift = this.release = 0;
      this.heldX = this.heldY = 0;
    } else if (opponent) {
      const x = hero.x - opponent.x,
        z = hero.z - opponent.y;
      this.moving = 0;
      this.wait = Math.max(0, this.wait - t);
      // Hold still when a charge passes through the player's position.
      // Otherwise keep the boss just to one side of the hero's silhouette.
      if (x * x + z * z > (balloon ? 2.56 : 1.44)) {
        this.heading = Math.atan2(x, z);
        if (!this.turning && !this.wait && !g.rt.paused) {
          const change = angle(this.heading + 0.23 - this.yaw);
          const pan = change * (1 - Math.exp(-5 * t));
          this.desired = angle(this.yaw + clamp(pan, -1.9 * t, 1.9 * t));
        }
      }
    } else if (!train && moved > 1e-8 && g.rt.clip === 'walk' && !g.rt.paused) {
      this.heading = Math.atan2(-dx, -dz);
      this.wait = Math.max(0, this.wait - t);
      this.moving += t;
      const delta = angle(this.heading - this.yaw);
      if (
        !this.turning &&
        this.autoTurn &&
        !reduced &&
        !this.wait &&
        this.moving > 0.35 &&
        Math.abs(delta) < rad * 116 &&
        Math.abs(delta) > 0.0001
      ) {
        const speed = clamp(delta * 4, -1.12, 1.12);
        this.desired = Math.abs(delta) < rad * 0.28 ? this.heading : angle(this.yaw + speed * t);
      }
    } else {
      this.moving = 0;
      // A tap or a conversation can turn the hero on the spot. Centre
      // should follow that turn without moving the camera on its own.
      if (!train && g.rt.clip === 'idle') this.heading = restingHeading(this.heading, behind[g.s.dir]);
    }
    if (train) {
      // A little to one side lets a tall friend sit in the next carriage
      // without covering the player. Keep the horizon level over the rails.
      // Read a few metres of route ahead and behind to take quick pairs of
      // bends as one, rather than whipping the view from rail to rail.
      const radius = reduced ? 5.2 : 3.2;
      trackPoint(train.pts, Math.min(train.d + radius, train.len), this.ahead);
      trackPoint(train.pts, Math.max(0, train.d - radius), this.rear);
      const u = this.ahead.x - this.rear.x,
        v = this.ahead.y - this.rear.y;
      const tangent = u * u + v * v > 0.01 ? Math.atan2(u, v) : (hero.carriage ?? this.yaw + Math.PI);
      this.heading = angle(tangent - Math.PI);
      const delta = angle(this.heading + 0.44 - this.yaw);
      const rate = reduced ? 1.35 : 2.1;
      this.desired = angle(this.yaw + (jump ? delta : clamp(delta * (1 - Math.exp(-6 * t)), -t * rate, t * rate)));
      this.turning = false;
      this.moving = this.wait = 0;
    }
    const turn = angle(this.desired - this.yaw);
    this.yaw = angle(this.yaw + turn * (reduced || !this.turning ? 1 : 1 - Math.exp(-21 * t)));
    if (this.turning) {
      if (Math.abs(angle(this.desired - this.yaw)) < 0.002) {
        this.turning = false;
        this.yaw = this.desired;
      }
      this.steering = this.yaw;
    }
    const seated =
      !train || train.phase === 'in'
        ? 0
        : train.phase === 'ride'
          ? 1
          : clamp(train.phase === 'on' ? train.t / HOP_SECS : 1 - train.t / HOP_SECS, 0, 1);
    const ground = land.height(hero.x, hero.z) + 0.55 * seated;
    this.pivot.set(
      hero.x,
      mix(
        this.pivot.y,
        ground + height * (train ? 0.72 : 0.81 + this.combat * 0.13),
        jump || reduced ? 1 : 1 - Math.exp(-15 * t),
      ),
      hero.z,
    );
    const scale = clamp(this.zoom * (this.range === 0 ? 0.84 : this.range === 2 ? 1.28 : 1), 0.78, 1.4);
    const desiredLength = train ? 6.35 : (3.2 + 1.38 * height + this.combat * 1.55) * scale * (land.room ? 0.88 : 1);
    const base = train
      ? 0.49
      : clamp(((land.room ? 26 : land.rock ? 22 : 19) + this.combat * 9) * rad + this.tilt, 0.065, 0.91);
    const clear = armClearance(g, land, this.pivot, this.yaw, base, desiredLength);
    // In a corner raise the arm instead of pushing the lens into the
    // avatar. Preserve the horizontal bearing even in the tightest room.
    const limit = height * 2.15 + 0.95;
    const lift = (1 - MathUtils.smoothstep(clear, 0, limit)) * Math.max(0, 0.55 - base);
    if (jump || lift > this.lift) {
      this.lift = lift;
      this.release = 0.13;
    } else if (this.release > 0) this.release -= t;
    else this.lift = mix(this.lift, lift, reduced ? 1 : 1 - Math.exp(-6 * t));
    this.pitch = clamp(base + this.lift, 0.065, 0.98);
    const range = this.lift > 0.001 ? armClearance(g, land, this.pivot, this.yaw, this.pitch, desiredLength) : clear;
    const wanted = clamp(range, Math.min(limit, desiredLength), desiredLength);
    this.span = jump || wanted < this.span || reduced ? wanted : mix(this.span, wanted, 1 - Math.exp(-6 * t));
    this.distance = this.span * Math.cos(this.pitch);
    this.lens.position.set(
      hero.x + this.distance * Math.sin(this.yaw),
      this.pivot.y + this.span * Math.sin(this.pitch),
      hero.z + this.distance * Math.cos(this.yaw),
    );
    this.lens.lookAt(this.pivot);
    this.lens.updateMatrixWorld();
    return jump;
  }
}
