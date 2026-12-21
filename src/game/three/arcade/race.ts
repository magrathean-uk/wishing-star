import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { RACE, courseAt } from '../../../core/minigames.ts';
import { cast } from '../../../core/talk.ts';
import { RIVALS } from '../../miniCast.ts';
import type { CastActor } from '../cast.ts';
import { bake, heldProp, Sculpture, vary } from '../sculpt.ts';
import { star } from '../decoration.ts';
import type { Round } from './field.ts';
import { Garden } from './garden.ts';
import { wetSurface } from './rainpools.ts';

// Bake distances to both courses into the lawn. A lap change then
// moves just the hedge and one shader uniform. No track or mesh swap.
export function courseGap(x: number, y: number, lap: number) {
  const c = RACE.laps[lap]!;
  let dist = 1e6;
  for (let i = 0; i < c.pts.length; i++) {
    const [ax, ay] = c.pts[i]!;
    const [bx, by] = c.pts[(i + 1) % c.pts.length]!;
    const u = bx - ax,
      v = by - ay;
    const f = Math.min(1, Math.max(0, ((x - ax) * u + (y - ay) * v) / (u * u + v * v)));
    dist = Math.min(dist, (x - ax - u * f) ** 2 + (y - ay - v * f) ** 2);
  }
  return Math.sqrt(dist);
}
function marker(bright: boolean) {
  const m = new Sculpture();
  m.post(0x4f3527, 0, 0.61, 0, 0.046, 1.22);
  m.post(0xebb85c, 0, 0.113, 0, 0.094, 0.14);
  m.orb(0xffda77, 0, 1.24, 0, 0.076, 0.076, 0.076, bright);
  const main = bright ? 0xf05e30 : 0x277a80;
  for (let i = 0; i < 7; i++) {
    const p = i / 7;
    const x = 0.082 + i * 0.093,
      y = 0.959 - 0.068 * Math.sin(p * 2.21),
      z = Math.sin(p * 6.282) * 0.061;
    const h = 0.46 * (1 - 0.81 * p);
    m.box(vary(main, i, 21, 0.128), x, y, z, 0.118, h, 0.053, bright).rotation.y = -Math.cos(p * 6.282) * 0.41;
    if (i === 0 || i === 2) m.box(0xffedb9, x, y, z, 0.04, h, 0.059, bright);
  }
  return m;
}
function boost() {
  const m = new Sculpture();
  m.post(0x593930, 0, 0.023, 0, 0.944, 0.048);
  m.post(0xd79948, 0, 0.056, 0, 0.916, 0.034);
  m.post(0x147576, 0, 0.077, 0, 0.836, 0.03);
  for (const offset of [-0.369, 0.03, 0.429])
    for (const side of [-1, 1])
      m.soft(0xffe071, 0.236 * side, 0.098, offset, 0.151, 0.051, 0.611, true).rotation.y = -0.991 * side;
  return m;
}
export class Race extends Garden {
  private readonly hero: CastActor;
  private readonly rival: CastActor;
  private readonly route = { value: 0 };
  private readonly gates: T.Mesh[] = [];
  private readonly chevrons: T.Mesh[] = [];
  private readonly flags: T.Mesh[] = [];
  private readonly pads: T.Mesh[] = [];
  private readonly mud: T.Mesh[] = [];
  private readonly poolMaterial = this.own(wetSurface());
  private readonly plates = this.own(new T.PlaneGeometry(2.23, 2.23));
  private readonly main: T.Mesh;
  private readonly crowd: { a: CastActor; x: number; z: number }[] = [];
  private readonly last = [-1, -1];
  private readonly cadence = [0, 0];
  private readonly facing = [Math.PI / 2, Math.PI / 2];
  private timeBoost = -5;
  private pace = 0;
  private gate = 0;
  private lean = 0;
  private prevX = 0;
  private prevZ = 0;
  private lastLap = 0;
  courseYaw = -Math.PI / 2;
  private readonly cam = new T.Vector3();
  private readonly obstacles: T.Mesh[] = [];
  constructor(r: Round) {
    super(r);
    const raw = r.m.host;
    const ch = cast(r.g, RIVALS[raw] ?? (r.g.c.chars[raw] ? raw : 'sam'));
    this.winter = false;
    this.mist(0xb6d6dd, 17, 37);
    this.perspective(35.76);
    this.frame(15.95, 39, 10, 0.72, 3.8);
    // The camera and both input devices share the heading of the next flag.
    // Clip the canopy around the lens. The nearest visible point
    // on the track is over four metres away.
    if (this.adventure) this.perspective(52, 2.35);
    this.sunlight(0xffdeb4, 2.41, -5, 10, -6.5);
    this.shadow(13.3);
    this.sky.intensity = 1.63;
    this.fill.position.set(2, 5, 7);
    this.fill.intensity = 0.957;
    this.hero = this.cast(r.g.s.hero, 1.864, true);
    this.rival = this.cast(
      ch === r.g.s.hero ? cast(r.g, 'sam') : ch,
      ch === 'duck' ? 0.897 : ch === 'sheep' ? 1.18 : ch === 'creeper' ? 1.294 : 1.652,
    );
    this.lawn(62, 49, 16, 6.9, 'field', { distance: courseGap, open: this.route, half: RACE.half }, [
      0,
      0,
      RACE.w,
      RACE.h,
    ]);
    this.backdrop();
    this.water();
    this.finishLine();
    for (const x of [11.7, 20.3]) {
      for (let i = -1; i <= 1; i++) this.gates.push(this.prop('bush', x, 15.5 + i * 1.05, 1.148, i * 1.786, 0, i + 1));
    }
    if (this.adventure)
      for (const o of this.scene.children)
        if (o instanceof T.Mesh && o.material === this.paint.solid) this.obstacles.push(o);
    const arrow = new Sculpture();
    for (const side of [-1, 1])
      arrow.box(0xffe99c, 0, 0, 0.172 * side, 0.157, 0.029, 0.512, true).rotation.y = side * 0.773;
    const path = this.own(heldProp(bake(arrow)));
    for (let k = 0; k < 5; k++) {
      const mesh = new T.Mesh(path, this.paint.material);
      mesh.position.set(18.99 - k * 1.5, 0.031, 15.5);
      this.chevrons.push(mesh);
      this.scene.add(mesh);
    }
    const flag = marker(false);
    const cloth = this.own(bake(flag));
    for (let i = 0; i < RACE.laps[0]!.pts.length; i++) this.flags.push(this.attach(cloth, 0, 0, 0, 1, 0));
    this.main = this.add(marker(true));
    const pad = this.own(heldProp(bake(boost())));
    for (let i = 0; i < Math.max(...RACE.pads.map((a) => a.length)); i++)
      this.pads.push(this.attach(pad, 0, 0, 0, 1, 0));
  }
  private backdrop() {
    for (const z of [-0.436, 18.747]) {
      for (let i = 0; i < 4; i++) this.gardenFence(3.88 + i * 8.129, z, 8.129, 0, true);
      this.border(16, z + 0.524 * Math.sign(z), 33.1, z < 0 ? 4 : 6);
    }
    this.skyLine(16, -9.07, 53);
    for (let i = 0; i < 16; i++) {
      const x = -3.25 + i * 2.564;
      const r = hash2(3, i, 27);
      if (i % 5 === 0) this.prop('villager_house_a', x, -5.59, 1.456, 0.682 * r - 0.34);
      else this.prop(i % 3 ? 'birch' : 'apple_tree', x, -3.69 - r, 1.06 + 0.49 * r, i * 1.81, 0, i % 2);
      if (i % 4 === 1) this.prop('lamp_post', x, -1.23, 1.157, 0.651 * r);
      if (i % 3 === 0) this.prop('bush', x + 0.872, -1.23, 1.44, r * 3.67, 0, i % 2);
      this.prop(i % 7 ? 'bush' : 'hay_bale', x, 19.843, 1.18 + 0.247 * r, i * 0.8);
    }
    for (let i = 0; i < 4; i++) {
      this.pennants(i * 8.59 + 3.487, -1.342, 8.59, 2.913, 0.71);
      if (i === 0 || i === 3) continue;
      this.pennants(i * 8.59 + 3.487, 20.934, 8.59, 2.762, 0.84);
    }
    for (const x of [-0.32, 32.378]) {
      const dir = x < 0 ? -1 : 1;
      this.gardenFence(x, 9.138, 19.11, (-dir * Math.PI) / 2, true);
      this.border(x + 0.433 * dir, 9.012, 18.987, x < 0 ? 7 : 6, true);
      for (let i = 0; i < 8; i++) {
        const z = -1.362 + i * 2.989;
        const r = hash2(i, 2, 73);
        this.prop(
          i % 4 === 0 ? 'pine' : i % 2 ? 'birch' : 'apple_tree',
          x + dir * (2.192 + r * 1.778),
          z,
          1.126 + 0.623 * r,
          i * 1.397,
          0,
          i % 2,
        );
        this.prop(
          i % 3 ? 'bush' : 'fern',
          x + dir * (1.106 + r * 0.419),
          z + 0.989,
          1.218 + r * 0.241,
          i * 0.715,
          0,
          i % 2,
        );
      }
      this.prop('lamp_post', x + 0.26 * dir, 10.6, 1.199, 1.41 * dir);
      this.prop('lamp_post', x + 0.26 * dir, 4.81, 1.199, 1.41 * dir);
    }
    if (!this.small)
      for (const [id, x, z] of [
        ['sam', 7, -1.356],
        ['robin', 8.202, -1.422],
        ['joey', 25.69, -1.436],
        ['koala', 32.796, 10.069],
        ['alex', -0.934, 8.286],
        ['charlie', 6.71, 19.46],
      ] as const) {
        if (id !== this.g.s.hero) this.crowd.push({ a: this.cast(id, id === 'joey' ? 1.12 : 1.626), x, z });
      }
    // Keep the infield low. Runners may leave the trail and cut over the grass.
    for (const x of [7.483, 24.483]) {
      this.border(x + 1.178, 10.758, 5.82, x < 10 ? 16 : 24, true);
      this.border(x - 0.577, 8.993, 5.838, x < 10 ? 18 : 28, true);
      for (let i = 0; i < 4; i++)
        this.prop(i % 2 ? 'fern' : 'bush', x + i * 0.243, 8 + 0.904 * i, 0.617 + i * 0.04, i * 2.647);
    }
  }
  private water() {
    // The racing ponds use rectangular banks, with the same extents the
    // simulation uses when deciding if feet are in water.
    const pond = this.own(wetSurface());
    pond.uniforms.time = this.poolMaterial.uniforms.time!;
    pond.fragmentShader = pond.fragmentShader.replace(
      'float edge=length(spot)',
      'float edge=length(max(abs(spot)-vec2(.904,.575),0.)*vec2(4.3,1.))+.568',
    );
    for (const [x, z, w, h] of RACE.ponds) {
      const lake = new T.Mesh(this.plates, pond);
      lake.position.set(x, 0.024, z);
      lake.rotation.x = -Math.PI / 2;
      lake.scale.set(w * 0.496, h * 0.509, 1);
      this.scene.add(lake);
      const rush = new Sculpture();
      rush.constrained = this.small;
      for (let i = 0; i < w * 4; i++) {
        const a = i * 2.869;
        const u = hash2(i, 2, 8);
        const ox = ((i + u) / (w * 4) - 0.5) * w,
          oz = (Math.sin(a) > 0 ? 1 : -1) * h * (0.468 + u * 0.063);
        rush.orb(vary(0x806957, 31, i, 0.28), ox, 0.048, oz, 0.041 + 0.113 * u, 0.039 + u * 0.031, 0.069 + u * 0.15);
        if (i % 3 === 0)
          for (let j = 0; j < 6; j++)
            rush.point(
              vary(0x5b813f, i, j),
              ox + 0.024 * j,
              0.118,
              oz + 0.02 * j,
              0.043,
              u * 0.438 + 0.103,
            ).rotation.z = 0.236 * (j - 2);
        if (i % 4 === 0) {
          rush.orb(0x4b8252, ox * 0.861, 0.033, oz * 0.733, 0.176, 0.018, 0.139);
          if (i % 8 === 0) {
            for (let k = 0; k < 6; k++)
              rush.orb(
                0xffe4da,
                ox * 0.861 + 0.046 * Math.cos(k * 1.047),
                0.067,
                oz * 0.733 + 0.046 * Math.sin(k * 1.047),
                0.042,
                0.051,
                0.042,
              );
            rush.orb(0xffbc36, ox * 0.861, 0.107, oz * 0.733, 0.036);
          }
        }
      }
      this.add(rush, x, 0, z);
    }
    for (let i = 0; i < Math.max(...RACE.puddles.map((a) => a.length)); i++) {
      const o = new T.Mesh(this.plates, this.poolMaterial);
      o.rotation.x = -Math.PI / 2;
      o.scale.set(RACE.puddleR, RACE.puddleR, 1);
      this.mud.push(o);
      this.scene.add(o);
    }
  }
  private finishLine() {
    const line = new Sculpture();
    for (let j = 0; j < 17; j++)
      for (let i = 0; i < 3; i++)
        line.box((i + j) % 2 ? 0xffeed7 : 0x27202e, (i - 1) * 0.213, 0, (j - 8) * 0.213, 0.214, 0.012, 0.214);
    // The chequered line stays intact even directly below the runner.
    heldProp(this.add(line, 10, 0.013, 3).geometry);
    line.clear();
    for (const s of [-1, 1]) {
      line.post(0x63412d, 0, 0.881, s * 2.11, 0.064, 1.869);
      for (let i = 0; i < 6; i++) line.post(i % 2 ? 0xf4e1b9 : 0xad362d, 0, 0.12 + i * 0.19, s * 2.11, 0.068, 0.191);
      line.orb(0xf4c161, 0, 1.842, s * 2.11, 0.101);
      const badge = star(0xffca58, 0.194, 5, true);
      badge.position.set(0, 2.104, s * 2.11);
      badge.rotation.x = -0.394;
      line.add(badge);
    }
    this.add(line, 10, 0.013, 3);
  }
  private legs(actor: CastActor, i: number, x: number, z: number, slot: number, done: boolean) {
    const n = this.m.n;
    const vx = n[slot]! - this.previous[slot]!,
      vz = n[slot + 1]! - this.previous[slot + 1]!;
    if (Math.hypot(vx, vz) > 0.002) {
      this.last[i] = this.t;
      this.facing[i] = Math.atan2(vx, vz);
    }
    const moving = this.t - this.last[i]! < 0.109 && !done;
    const turn = actor.root.rotation.y;
    const d = (done ? 0 : this.facing[i]!) - turn;
    const face = turn + Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-25 * this.dt));
    this.cadence[i] = this.cadence[i]! + this.dt * (moving ? (i === 1 ? 1.64 : n[8]! > 0 ? 2.371 : 1.819) : 1);
    this.pose(
      actor,
      x,
      0.023,
      z,
      face,
      done ? 'cheer' : moving ? 'walk' : 'idle',
      0,
      undefined,
      0,
      null,
      this.cadence[i]!,
    );
    this.rings.contact(x, 0.057, z, 0.492);
    this.rings.add(x, 0.062, z, 0.52, i ? 0xf45b45 : 0xffe893, i ? 0.862 : 0.982, 0.089, 0, 0.073);
    if (moving && this.ticked && i === 0) {
      this.pace++;
      const wet = n[10] === 2;
      if (this.pace % (wet ? 5 : 9) === 0)
        this.effects.burst(
          x,
          0.121,
          z,
          wet ? 6 : 2,
          wet ? 1.871 : 0.831,
          wet ? 0xabebff : n[10] ? 0x87cd57 : 0xffe4c7,
          0.034,
        );
      if (n[8]! > 0 && this.pace % 2 === 0)
        this.effects.burst(x - 0.371 * Math.sin(face), 0.278, z - 0.371 * Math.cos(face), 4, 1.6, 0xffd254, 0.055);
    }
  }
  // A flag behind the lens would project mirrored. Park its marker below the
  // screen, on the correct side, so the edge arrow still points the right way.
  private screen(x: number, y: number, z: number) {
    const p = this.project(x, y, z);
    if (!this.adventure) return p;
    const c = this.cam.set(x, y, z).applyMatrix4(this.lens.matrixWorldInverse);
    if (c.z < -0.2) return p;
    p.x = 960 + c.x * 300;
    p.y = 1400;
    return p;
  }
  private chase(x: number, z: number) {
    // Aim through the next flag so a held forward stroke follows the course.
    // The player still has both axes for dodging puddles and collecting boosts.
    const target = this.m.objs[this.m.n[2]!];
    if (target && this.m.st !== 2) {
      const goal = Math.atan2(x - target.x, z - target.y);
      const d = Math.atan2(Math.sin(goal - this.courseYaw), Math.cos(goal - this.courseYaw));
      this.courseYaw += d * (this.reduced || this.m.st === 0 ? 1 : 1 - Math.exp(-this.dt * 8));
    }
    const sx = Math.sin(this.courseYaw),
      cz = Math.cos(this.courseYaw);
    this.track(x, 0, z);
    this.lens.position.set(x + sx * 5.55 + cz * 0.65, 3.9, z + cz * 5.55 - sx * 0.65);
    this.lens.lookAt(x - sx * 3.2, 0.52, z - cz * 3.2);
    this.lens.updateMatrixWorld();
    // Keep the view through a bush or a lamp centred on the runner,
    // including when the next flag is off to one side at a tight bend.
    this.keepInView(x, z, 0.94, 0.48);
    // Only the foreground needs blending. Distant props keep early
    // depth rejection and every obstacle keeps its original shadow.
    for (const o of this.obstacles) {
      const r = o.geometry.boundingSphere!.radius * o.scale.x;
      const near = o.position.distanceToSquared(this.lens.position) < (8 + r) ** 2;
      o.material = near ? this.paint.material : this.paint.solid;
    }
  }
  private setCourse(lap: number, open: boolean) {
    const { m, t } = this;
    const course = RACE.laps[lap]!;
    const next = m.n[2]!;
    this.route.value = lap === 2 ? 1 : 0;
    this.gate = Math.min(1, this.gate + (open ? this.dt * 1.628 : 0));
    if (!open) this.gate = 0;
    for (let i = 0; i < this.gates.length; i++) {
      const hedge = this.gates[i]!;
      const offset = (i % 3) - 1;
      hedge.position.z = 15.5 + offset * (1.055 + this.gate * 0.957);
      if (!offset) hedge.scale.setScalar(1.165 * (1 - this.gate));
      hedge.visible = !!offset || this.gate < 0.997;
    }
    for (let i = 0; i < this.chevrons.length; i++) {
      const o = this.chevrons[i]!;
      o.visible = open;
      if (open) o.position.x = 19.861 - i * 1.5 - (this.reduced ? 0 : (t * 2.597) % 1.5);
    }
    if (m.score > this.previousScore) {
      const [x, z] = course.pts[next % course.pts.length]!;
      this.effects.burst(x, 1.022, z, 18, 3.641, 0xffdb65, 0.06);
      this.effects.burst(x, 0.823, z, 7, 2.821, 0xffffff, 0.05);
    }
    this.main.visible = false;
    for (let i = 0; i < this.flags.length; i++) {
      const flag = this.flags[i]!;
      const o = m.objs[i]!;
      flag.visible = i > next && i < course.pts.length - 1;
      if (i >= course.pts.length) continue;
      if (next === i) {
        this.main.visible = true;
        this.main.position.set(o.x, 0.031, o.y);
        this.main.rotation.y = this.reduced ? 0 : Math.sin(t * 5) * 0.194;
        const point = this.screen(o.x, 0.231, o.y);
        this.captions.keyX = point.x;
        this.captions.keyY = point.y;
        this.rings.add(o.x, 0.064, o.y, RACE.reach, 0xffd64b, 0.87 + 0.108 * Math.cos(t * 6), 0.142, 0, 0.048);
        this.rings.add(o.x, 0.071, o.y, 0.39, 0xfff5aa, 0.92, 0.16, 0, 0.1);
      } else if (flag.visible) {
        flag.position.set(o.x, 0, o.y);
        flag.rotation.y = this.reduced ? 0 : Math.sin(t * 3.9 + i * 2.78) * 0.23;
      }
    }
    let pads = 0,
      pools = 0;
    for (let i = course.pts.length; i < m.objs.length; i++) {
      const o = m.objs[i]!;
      if (o.k === 10) {
        const pool = this.mud[pools++]!;
        pool.position.set(o.x, 0.023, o.y);
        pool.visible = true;
        if (o.a > 0)
          this.rings.add(o.x, 0.048, o.y, 1.362 - o.a * 1.934, 0xceefff, Math.min(1, o.a * 2.08), 0, 0, 0.032);
      } else if (o.k === 11) {
        const pad = this.pads[pads]!;
        const pos = RACE.pads[lap]![pads++]!;
        const [x, z] = courseAt(course, pos[0] * course.len + 0.07, pos[1]);
        pad.visible = true;
        pad.position.set(o.x, 0.028, o.y);
        pad.rotation.y = Math.atan2(x - o.x, z - o.y);
        this.rings.add(o.x, 0.106, o.y, RACE.padR + 0.082, 0x76fff7, 0.679 + 0.21 * Math.cos(t * 6), 0.082, 0, 0.06);
        if (o.a > 0) this.rings.add(o.x, 0.118, o.y, 1.61 - o.a, 0xfff284, o.a, 0.084, 0, 0.044);
      }
    }
    for (let i = pads; i < this.pads.length; i++) this.pads[i]!.visible = false;
    for (let i = pools; i < this.mud.length; i++) this.mud[i]!.visible = false;
  }
  protected play() {
    const { m, t } = this,
      n = m.n;
    const x = this.value(0),
      z = this.value(1);
    const lap = Math.min(2, n[6]!);
    const restarting = lap < this.lastLap || m.st === 0;
    const ahead = m.objs[n[2]!]!;
    if (restarting || !this.prevX) {
      this.prevX = x;
      this.prevZ = z;
      this.lean = 0;
      this.timeBoost = -5;
    }
    // A little look ahead, without rotating the controls at the bends.
    const k = 1 - Math.exp(-this.dt * 4.7);
    const dx = (ahead?.x ?? x) - x,
      dz = (ahead?.y ?? z) - z;
    this.lean += (Math.min(1, Math.max(-1, dx * 0.41)) - this.lean) * k;
    this.prevX += (x - this.prevX) * k;
    this.prevZ += (z - this.prevZ) * k;
    if (this.adventure) this.chase(x, z);
    else
      this.track(
        x + (x - this.prevX) * 0.368 + this.lean * 1.048,
        0.661,
        z + (z - this.prevZ) * 0.187 + Math.max(-0.713, Math.min(0.68, dz * 0.251)) - 0.152,
      );
    this.poolMaterial.uniforms.time!.value = this.reduced ? 0 : t;
    this.setCourse(lap, lap >= 2 || n[7]! >= 2);
    this.lastLap = lap;
    for (const { a, x: ax, z: az } of this.crowd) {
      const near = Math.hypot(ax - x, az - z) < 6.2;
      this.pose(a, ax, 0.046, az, Math.atan2(x - ax, z - az), near ? 'cheer' : 'wave', 0, undefined, 0, null, t + ax);
    }
    this.legs(this.rival, 1, this.value(11), this.value(12), 11, !!n[4]);
    this.legs(this.hero, 0, x, z, 0, m.st === 2);
    this.mark(x, 0.132, z);
    if (this.adventure) this.captions.crownY = this.project(x, 1.98, z).y;
    if (n[8]! > this.previous[8]! + 0.193) this.timeBoost = t;
    if (t - this.timeBoost < 0.956)
      this.label(
        this.g.c.strings.mini_zoom!,
        x,
        2.078 + t - this.timeBoost,
        z,
        47,
        '#fff4ae',
        Math.min(1, 2 - 2 * (t - this.timeBoost)),
      );
  }
}
