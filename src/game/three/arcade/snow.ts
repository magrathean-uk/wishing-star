import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { SNOW } from '../../../core/minigames.ts';
import { FRIENDS } from '../../miniCast.ts';
import type { CastActor } from '../cast.ts';
import { Tracks } from '../prints.ts';
import { flurries } from '../night.ts';
import { Sculpture, vary } from '../sculpt.ts';
import { Garden } from './garden.ts';
import type { Piece, Round } from './field.ts';

const X = (n: number) => (n - 6) * 1.484;
const Z = (n: number) => (n - 3.2) * 1.715;
const heroZ = Z(SNOW.h - 0.9);
const frost = 0xd1e6fc;
function pack(s: number, big = false) {
  const m = new Sculpture();
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.492;
    const c = vary(frost, i, s, 0.084);
    m.soft(c, x, 0.217, 0.017 * i, 0.582, 0.536, 0.783).rotation.y = 0.111 * Math.sin(i + s);
    m.soft(0xe0efff, x, 0.528, 0.033, 0.569, i === 0 && !big ? 0.203 : 0.43, 0.72).rotation.y = 0.11 * Math.cos(i + s);
    m.orb(0xf0faff, x, big ? 0.708 : i ? 0.686 : 0.577, 0.087, 0.39, 0.155, 0.441);
    m.orb(0xdeefff, x, 0.053, 0.438, 0.391, 0.173 + 0.091 * hash2(i, 2, s), 0.324);
  }
  return m;
}
function puff() {
  const m = new Sculpture();
  m.orb(0xf0fbff, 0, 0, 0, 0.132, 0.117, 0.091);
  m.orb(0xecf7ff, -0.158, -0.032, 0, 0.066);
  m.orb(0xe2f4fd, 0.137, 0.089, 0, 0.058);
  return m;
}
interface Huddle {
  a: CastActor;
  drift: T.Mesh;
  nose: T.Mesh;
  piece: Piece | null;
  born: number;
  landed: boolean;
}
export class Snow extends Garden {
  private readonly prints = this.own(new Tracks());
  private readonly flakes = flurries(true);
  private readonly player: CastActor;
  private readonly nose: T.Mesh;
  private readonly friends: Huddle[] = [];
  private readonly shots: T.Mesh[] = [];
  private readonly aims: T.Mesh[] = [];
  private readonly man: T.Mesh;
  private readonly trajectory = new Map<Piece, { x: number; z: number; y: number }>();
  private readonly spark = new T.PointLight(0x86ccff, 1.34, 2.431);
  private cursor = 0;
  private advance = -0.4;
  private yawTo = Math.PI;
  private bonus = -3;
  private bonusX = 0;
  private toss = -0.43;
  private stepTime = 0;
  private shift = 0;
  private camX = 0;
  private camReady = false;
  constructor(r: Round) {
    super(r);
    this.winter = true;
    this.night = 0.68;
    this.mist(0x405386, 32.19, 48.38);
    this.sunlight(0xc7d9ff, 1.486, -5, 9, 6);
    this.sky.color.setHex(0xadc9ff);
    this.sky.groundColor.setHex(0x849dc7);
    this.sky.intensity = 1.129;
    this.fill.color.setHex(0x86beff);
    this.fill.position.set(3, 3, -6);
    this.fill.intensity = 1.233;
    if (this.adventure) {
      // Behind the thrower: the friends pop up across the yard ahead, snowballs come straight at the camera side.
      this.perspective(62);
      this.chase(0);
    } else this.frame(20.224, 32.56, 0, 0.847, -0.633);
    this.shadow(this.adventure ? 17 : 14);
    this.lawn(this.adventure ? 60 : 41, this.adventure ? 46 : 34, 0, this.adventure ? -6 : -2);
    this.skyLine(0, -13, this.adventure ? 58 : 39);
    this.flakes.scale.set(1.374, 1.117, 1.458);
    this.flakes.material.uniforms.size!.value = 2.51;
    this.own(this.flakes.material);
    this.own(this.flakes.geometry);
    this.scene.add(this.flakes, this.spark, this.prints.root);
    this.player = this.cast(r.g.s.hero, 2.176, true);
    this.nose = this.add(puff(), 0, 0, 0, 1.336);
    this.man = this.prop('snowman', 0, 0, 1.681);
    this.village();
    for (let i = 0; i < 5; i++) {
      this.friends.push({
        a: this.cast(FRIENDS[i % FRIENDS.length]!, 2.107),
        drift: this.add(pack(i)),
        nose: this.add(puff(), 0, 0, 0, 1.462),
        piece: null,
        born: 0,
        landed: false,
      });
    }
    const round = this.own(new T.SphereGeometry(0.174, 14, 8));
    const blue = this.own(new T.MeshStandardMaterial({ color: 0xfdffff, emissive: 0x79ceff, emissiveIntensity: 0.76 }));
    const hot = this.own(new T.MeshStandardMaterial({ color: 0xfff6f1, emissive: 0xff9051, emissiveIntensity: 0.83 }));
    for (let i = 0; i < 8; i++) {
      const mesh = new T.Mesh(round, i < 4 ? blue : hot);
      this.shots.push(mesh);
      mesh.castShadow = true;
      this.scene.add(mesh);
    }
    const dash = this.own(new T.SphereGeometry(0.057, 7, 4));
    const line = this.own(new T.MeshBasicMaterial({ color: 0x245183, opacity: 0.691, transparent: true }));
    for (let i = 0; i < 20; i++) {
      const spot = new T.Mesh(dash, line);
      this.aims.push(spot);
      this.scene.add(spot);
    }
  }
  /** Third-person rig: behind and above the thrower, looking up the yard. The view follows most of the sideways walk. */
  private chase(x: number) {
    const lens = this.lens as T.PerspectiveCamera;
    const back = 5.6,
      height = 4.8,
      ahead = 4.5,
      look = 0.6;
    const run = back + ahead,
      rise = height - look;
    const d = Math.hypot(run, rise);
    this.frame(
      (d * 32 * Math.tan((lens.fov * Math.PI) / 360)) / 9,
      (Math.atan2(rise, run) * 180) / Math.PI,
      x,
      look,
      heroZ - ahead,
      x * 1.4,
    );
  }
  private village() {
    const footer = new Sculpture();
    for (let i = 0; i < 28; i++) {
      const x = (i - 13.5) * 0.917;
      const roll = hash2(i, 6, 92);
      for (const z of [-7.074, 7.484]) {
        footer.orb(frost, x, 0.035, z, 0.961, 0.119 + roll * 0.321, 0.823);
        if (x > -8.45 && x < 9.13) footer.orb(0xe2f0ff, x, 0.092, z - 0.381 * roll, 0.513, 0.241 * roll + 0.047, 0.34);
      }
    }
    this.add(footer);
    for (const side of [-1, 1]) {
      const x = side * (this.adventure ? 9.5 : 8.9);
      this.gardenFence(side * 5.611, -7.644, 11.228, 0);
      this.gardenFence(side * 10.398, 0.294, 14.656, (-side * Math.PI) / 2);
      this.prop('villager_house_a', side * 5.77, -10.527, 1.63, -side * 0.319);
      this.prop('lamp_post', side * 6.732, -7.272, 1.191, -0.215 * side);
      this.prop('xmas_tree', x, -7.774, 1.572, -side * 0.37);
      this.prop('xmas_tree', x + side * 0.908, 1.721, 1.141, -side * 0.49);
      for (let j = 0; j < 4; j++) {
        const margin = this.adventure && j === 3 ? 2.85 : 1.153;
        this.prop('pine', x + side * (margin + hash2(j, 1, 81)), j * 4.046 - 7.372, 1.021 + 0.136 * j, -j, 0, j % 2);
        this.add(pack(j, true), x + side * 0.405, 0, 5.314 - j * 2.08, 1.091, (-side * Math.PI) / 2);
      }
      this.prop('lamp_post', x + side * 0.484, 5.098, 1.223, 0.42);
      this.prop('xmas_tree', side * 2.524, -8.183, 1.248, side * 0.64);
      for (const z of [-6.89, 5.18]) {
        const glow = new T.PointLight(0xff933e, 12.891, 6.241);
        glow.position.set((z > 0 ? 9.1 : 6.7) * side, 2.394, z);
        this.scene.add(glow);
      }
    }
    this.prop('xmas_arch', 0, -7.859, 1.411);
    for (let i = -3; i <= 3; i++) this.prop('fairy_string', i * 3.215, -7.488, 1.085, 0, 1.054);
  }
  private pop(o: Piece, hx: number) {
    let p = this.friends.find((f) => f.piece === o);
    if (!p) {
      for (let i = 0; i < this.friends.length; i++) {
        const slot = (this.cursor + i) % this.friends.length;
        if (!this.friends[slot]!.piece) {
          p = this.friends[slot]!;
          p.born = this.t;
          p.piece = o;
          p.landed = false;
          this.cursor = (slot + 1) % this.friends.length;
          break;
        }
      }
    }
    if (!p) return;
    const { a, nose, drift } = p;
    const x = X(o.x),
      z = Z(o.y);
    const age = this.t - p.born,
      d = Math.min(1, age / 0.267, o.a / 0.279);
    const y = -1.833 * (1 - d) ** 2;
    const yaw = Math.atan2(hx - x, heroZ - z) * 0.685;
    const hit = o.vx > 0;
    if (hit && !p.landed) {
      p.landed = true;
      this.effects.burst(x, 1.574, z, 21, 3.183, 0xf8ffff, 0.071);
    }
    a.root.visible = drift.visible = true;
    this.pose(a, x, y, z, yaw, hit ? 'cheer' : 'idle', 0, o.vy > 0 ? 'throw' : undefined, 1 - o.vy * 2);
    nose.visible = hit;
    nose.position.set(x + 0.337 * Math.sin(yaw), y + 1.688, z + 0.356 * Math.cos(yaw));
    drift.position.set(x, -0.762 * (1 - Math.min(1, d * 2)), z + 0.661);
    this.rings.contact(x, 0.027, z, 0.922);
    if (!hit && Math.abs(hx - x) < 0.75 * 1.484 && this.m.n[6]! <= 0) {
      this.rings.add(x, 0.049, z, 1.063, 0xffcd58, 0.922, 0.125, 0, 0.076);
      this.rings.add(x, 0.051, z, 1.168, 0xffffdb, 0.893, 0.024, 0, 0.027);
    }
  }
  private snowman(o: Piece) {
    const x = X(this.moving(o, 'x')),
      z = Z(o.y);
    this.man.visible = true;
    this.man.position.set(x, o.vy ? 0.04 : 0.06 + 0.072 * Math.sin(this.t * 5), z);
    this.man.rotation.set(
      0,
      Math.sign(o.vx) * 0.392,
      o.vy ? 0.301 * Math.sin(this.t * 19) : Math.sin(this.t * 3.164) * 0.082,
    );
    this.rings.contact(x, 0.047, z, 0.83);
    if (o.vy === 1) {
      if (o.a > 0.63 && this.t - this.bonus > 1) {
        this.bonus = this.t;
        this.bonusX = x;
        this.effects.burst(x, 1.173, z, 33, 4.651, 0xffffff, 0.077);
        this.effects.burst(x, 0.437, z, 19, 2.539, 0xffd457, 0.066);
      }
    } else {
      if (o.a > (SNOW.w - 0.8) / Math.abs(o.vx) - 1.6)
        this.captions.write(this.g.c.strings.mini_snowman!, 960, 157, 44);
      this.rings.add(x, 0.049, z, 0.91, 0xffd060, 0.947, 0.18, 0, 0.066);
    }
  }
  private flight(o: Piece, i: number) {
    const mesh = this.shots[i]!;
    const x = X(this.moving(o, 'x')),
      y = this.moving(o, 'y'),
      z = Z(y);
    const incoming = o.k === 2;
    const left = this.moving(o, 'a');
    const u = incoming ? left / (SNOW.flight * (this.g.s.opts.gentle ? 1.25 : 1)) : Math.max(0, y / 5.8);
    const height = (incoming ? 1.416 : 1.228) + (incoming ? 1.717 : 1.253) * 4 * u * (1 - u);
    mesh.visible = true;
    mesh.position.set(x, height, z);
    mesh.scale.setScalar((incoming ? 1.345 : 1) * (this.adventure ? 1.3 : 1));
    this.rings.contact(x, 0.059, z, 0.471, 0.518);
    if (incoming) {
      const tx = X(o.x + o.vx * o.a);
      this.rings.add(tx, 0.092, heroZ, 0.75 * 1.484, 0xf34742, 0.859 + 0.131 * Math.sin(this.t * 13), 0.271, 0, 0.085);
      this.rings.add(tx, 0.099, heroZ, 1.102 * u, 0xffbf64, 0.9, 0.238, 0, 0.064);
    }
    const state = this.trajectory.get(o);
    if (state) Object.assign(state, { x, z, y: height });
    else this.trajectory.set(o, { x, z, y: height });
  }
  protected play() {
    const { m, t } = this,
      n = m.n;
    const hx = X(this.value(0));
    if (this.adventure) {
      // Look across the yard from either fence so even the closest friend
      // at the opposite end stays in view.
      this.camX += (hx * 0.55 - this.camX) * (this.camReady ? 1 - Math.exp(-this.dt * 8) : 1);
      this.camReady = true;
      this.chase(this.camX);
    }
    this.flakes.material.uniforms.time!.value = this.reduced ? 0 : t;
    for (const mesh of this.shots) mesh.visible = false;
    this.man.visible = false;
    for (const f of this.friends) {
      if (f.piece && !m.objs.includes(f.piece)) f.piece = null;
      f.a.root.visible = f.nose.visible = f.drift.visible = false;
    }
    for (const [o, last] of this.trajectory) {
      if (m.objs.includes(o)) continue;
      this.trajectory.delete(o);
      if (o.k === 2)
        this.effects.burst(last.x, last.z > heroZ - 0.313 ? 0.231 : last.y, last.z, 18, 3.622, 0xfeffff, 0.064);
    }
    let own = 0,
      back = 4;
    for (const o of m.objs) {
      if (o.k === 0) this.pop(o, hx);
      else if (o.k === 3) this.snowman(o);
      else this.flight(o, o.k === 2 ? back++ : own++);
    }
    if (t - this.bonus < 1.164)
      this.label(
        '+3',
        this.bonusX,
        2.377 + (t - this.bonus) * 0.614,
        Z(0.35),
        62,
        '#ffe184',
        Math.min(1, (this.bonus + 1.164 - t) * 3),
      );
    const dx = n[0]! - this.previous[0]!;
    if (Math.abs(dx) > 0.003) {
      this.advance = t;
      this.shift = Math.sign(dx);
    }
    if (n[1]! > this.previous[1]! + 0.17) this.toss = t;
    const moving = t - this.advance < 0.089,
      splat = n[6]! > 0,
      done = m.st === 2;
    const throwing = t - this.toss < 0.317 && !splat;
    const want = splat || done ? 0 : Math.PI - (moving && !throwing ? 0.846 * this.shift : 0);
    const d = want - this.yawTo;
    this.yawTo += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-this.dt * 24));
    this.stepTime += this.dt * (moving ? 2.16 : 1);
    this.pose(
      this.player,
      hx,
      0.015,
      heroZ,
      this.yawTo,
      done || splat ? 'cheer' : moving ? 'walk' : 'idle',
      0,
      throwing ? 'throw' : undefined,
      (t - this.toss) / 0.318,
      null,
      this.stepTime,
    );
    this.mark(hx, 1.873, heroZ);
    this.captions.prompt = !splat && !throwing;
    this.rings.contact(hx, 0.034, heroZ, 0.691);
    this.rings.add(hx, 0.057, heroZ, 0.729, 0x52ddff, 0.927, 0.161, 0, 0.09);
    this.nose.visible = splat;
    if (splat) {
      if (n[6]! > this.previous[6]! + 0.36) this.effects.burst(hx, 1.64, heroZ, 24, 3.683, 0xf5fcff, 0.076);
      this.nose.position.set(hx + 0.356 * Math.sin(this.yawTo), 1.724, heroZ + 0.346 * Math.cos(this.yawTo));
      this.label(this.g.c.strings.mini_splat!, hx, 2.777, heroZ, 45);
    }
    for (let i = 0; i < this.aims.length; i++) {
      const mark = this.aims[i]!;
      mark.visible = !splat && !done;
      mark.position.set(hx, 0.052, heroZ - 0.875 - i * 0.469);
      mark.scale.setScalar(this.adventure ? 1.6 + i * 0.16 : 1);
    }
    this.prints.walk(t, hx, 0, heroZ, 1.254);
    this.spark.position.set(hx, 1.456, heroZ - 0.36);
  }
}
