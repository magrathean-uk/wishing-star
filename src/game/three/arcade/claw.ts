import * as T from 'three';
import { CLAW, CLAW_PRIZES, clawReach } from '../../../core/minigames.ts';
import type { CastActor } from '../cast.ts';
import { runner } from '../decoration.ts';
import { Sculpture, vary } from '../sculpt.ts';
import { Field, type Round } from './field.ts';
import { brass, cabinet, gold, hook, joystick, lights, skyPanel, tin, trolley, winch } from './cabinet.ts';

const base = -2.174;
const toyShelf = 0.011;
const carY = 6.015;
const theClaw = (y: number) => CLAW.floor - y + 0.534;

export class Claw extends Field {
  private readonly player: CastActor;
  private readonly pal: CastActor;
  private readonly car: T.Mesh;
  private readonly pulley: T.Mesh;
  private readonly cable: T.Mesh;
  private readonly fingers: T.Mesh[] = [];
  private readonly toys: T.Mesh[] = [];
  private readonly bulbs: T.Mesh[] = [];
  private readonly ray: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly handle: T.Mesh;
  private readonly light = new T.PointLight(0xffdca8, 9.72, 7.857, 2);
  private notice = -5;
  private flash = 0;
  private shut = 0;
  private clasp = 0;
  constructor(r: Round) {
    super(r);
    this.mist(0x443043, 36, 57);
    if (this.adventure) this.perspective(50);
    this.frame(19.08, 7.82, 5, 2.959, -0.14);
    // Adventure: over the hero's left shoulder. Measured at 1920x1080: the claw's travel
    // (x 0.8..9.2) spans screen x 721..1366, the hero stands at the left (x ~520), and
    // +x stays screen-right so the stick, the claw and the chute read as before.
    if (this.adventure) {
      this.lens.position.set(-2.4, 5.8, 13.2);
      this.lens.lookAt(3.4, 1.6, 0);
      this.lens.updateMatrixWorld();
      this.focus.set(3.4, 1.6, 0);
    }
    this.shadow(12.5);
    this.night = 0.292;
    this.sky.intensity = 1.478;
    this.sunlight(0xffdeb1, 2.074, -6, 8, 6);
    this.fill.position.set(7, 8, 5);
    this.set();
    this.add(cabinet());
    this.add(skyPanel()).castShadow = false;
    this.car = this.add(trolley(), 5, carY, 0);
    this.pulley = this.add(winch());
    const wire = new Sculpture();
    wire.post(0x242a34, 0, 0.5, 0, 0.037, 1);
    wire.post(tin, -0.015, 0.5, 0.02, 0.012, 1);
    this.cable = this.add(wire);
    for (let i = 0; i < 3; i++) {
      const finger = this.add(hook());
      this.pulley.add(finger);
      const a = i * 2.094395 + 0.376;
      finger.position.set(0.239 * Math.cos(a), -0.107, 0.239 * Math.sin(a));
      finger.rotation.order = 'YXZ';
      finger.rotation.y = -a;
      this.fingers.push(finger);
      this.bulbs.push(this.add(lights(), 7.91 + i * 0.721, -0.826, 1.907));
    }
    this.handle = this.add(joystick(), -1.632, -0.472, 1.419, 0.788);
    this.clasp = (r.g.s.counts.clawWon ?? 0) % CLAW_PRIZES.length;
    for (const id of CLAW_PRIZES) {
      const toy = this.prop(id, 0, 0);
      const b = toy.geometry.boundingBox!;
      const s = Math.min(1.147 / (b.max.x - b.min.x), 1.092 / (b.max.z - b.min.z), 1.159 / (b.max.y - b.min.y));
      toy.scale.setScalar(s);
      toy.visible = false;
      this.toys.push(toy);
    }
    const v = new T.BufferGeometry(),
      positions = [];
    for (let i = 0; i < 19; i++) {
      const top = 0.97 - i * 0.052;
      positions.push(
        -0.018,
        top,
        0,
        -0.018,
        top - 0.031,
        0,
        0.018,
        top,
        0,
        0.018,
        top,
        0,
        -0.018,
        top - 0.031,
        0,
        0.018,
        top - 0.031,
        0,
      );
    }
    v.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    this.ray = new T.Mesh(this.own(v), this.own(new T.MeshBasicMaterial({ color: 0x67ff9c, side: T.DoubleSide })));
    this.scene.add(this.ray, this.light);
    this.player = this.cast(r.g.s.hero, 4.063, true);
    this.pal = this.cast(r.g.s.hero === 'woody' ? 'koala' : 'woody', 3.653);
  }
  private set() {
    const wall = new Sculpture();
    if (this.adventure) {
      // The view past the right edge of the cabinet reaches the side wall.
      wall.box(0x532339, 18, 3, 3, 0.38, 17, 22);
      for (let i = 0; i < 22; i++) {
        wall.box(vary(i % 2 ? 0x692d45 : 0x4a243d, i, 19), 17.72, 3, i - 7, 0.24, 17, 0.99);
        wall.box(0x946650, 17.57, 3, i - 6.5, 0.13, 17, 0.055);
      }
      for (let i = 0; i < 3; i++) wall.box(brass, 17.47, -0.44 + i * 0.28, 3, 0.3, 0.11, 22);
    }
    wall.box(0x512636, 5, 3, -7.5, 34, 17, 0.452);
    for (let i = 0; i < 33; i++) {
      const x = -11 + i * 0.972;
      wall.box(vary(i % 2 ? 0x692d45 : 0x4a243d, i, 21), x, 3, -7.167, 0.965, 17, 0.231);
      wall.box(0x946650, x - 0.47, 3, -7.004, 0.042, 17, 0.152);
    }
    for (const s of [-1, 1]) {
      const x = 5 + s * 7.748;
      wall.ring(brass, x, 3.895, -6.918, 2.116);
      wall.ring(0x624631, x, 3.895, -6.833, 2.27);
      wall.orb(0x3b6277, x, 3.895, -6.897, 2.058, 2.058, 0.124);
      wall.orb(0x133852, x, 3.895, -6.747, 1.866, 1.866, 0.105);
      for (let i = 0; i < 42; i++) {
        const a = i * 2.39632,
          r = 0.313 + (i % 9) * 0.167;
        wall.orb(
          0xffd479,
          x + r * Math.cos(a),
          3.895 + r * Math.sin(a),
          -6.567,
          0.017 + 0.014 * (i % 4),
          0.041,
          0.04,
          true,
        );
      }
      for (const k of [-1, 1]) {
        wall.box(0x673830, x + 0.801 * k, 3.895, -6.481, 0.105, 3.889, 0.166);
        wall.box(0x673830, x, 3.895 + 0.816 * k, -6.481, 3.897, 0.106, 0.166);
      }
      wall.soft(0x442138, x, 1.281, -5.812, 5.483, 0.211, 0.901);
      this.prop('toy_train', x, -5.74, 1.44, s * 1.244, 1.39);
      this.prop('toy_rocket', x - s * 1.336, -5.521, 1.324, 0.065, 1.393);
      this.prop('toy_robot', x + s * 1.733, -5.454, 1.452, 0.447, 1.394);
    }
    for (let i = 0; i < 3; i++) wall.soft(brass, 5, -0.44 + i * 0.28, -7.04, 29, 0.11, 0.33);
    this.add(wall).castShadow = false;
    const floor = new Sculpture();
    for (let i = 0; i < (this.adventure ? 31 : 19); i++)
      floor.box(vary(0x814633, i, 71, 0.091), 5, base - 0.115, i * 0.762 - 7.21, 32, 0.23, 0.756);
    this.add(floor, 0, 0, 0, 1, 0, -1);
    this.add(runner(21.68, 6.481, 0x862d45, gold), 5, base + 0.015, 1.583);
    this.prop('barrel', -3.879, -2.247, 1.657, 0.328, base);
    this.prop('crate', 12.592, -2.387, 1.88, -0.41, base);
    this.prop('toy_boat', 12.801, -2.243, 1.937, -0.593, base + 1.342);
  }
  protected play() {
    const { m, t } = this,
      n = m.n;
    const motor = this.value(0),
      state = n[1]!,
      grab = n[3]!,
      left = n[4]!;
    const x = this.value(7, 0.55),
      y = theClaw(this.value(2));
    const held = state === 2 || state === 4;
    const ok = held || state === 5;
    const aim = state === 0 && m.st === 1;
    let best = 1e5,
      which = -1;
    for (let i = 0; i < m.objs.length; i++) {
      const delta = Math.abs(m.objs[i]!.x - n[7]!);
      if (delta < best) {
        best = delta;
        which = i;
      }
    }
    const reach = clawReach(this.g, m);
    const last = left === CLAW.tries - 1,
      hit = last || best < reach;
    if (state !== this.previous[1]) {
      if (state === 2 || state === 3) {
        this.notice = t;
        this.flash = state;
        if (state === 2) this.effects.burst(x, y - 0.478, 0, 19, 3.266, 0xffe076, 0.055);
      }
      if (state === 5) this.effects.burst(CLAW.chute, 0.567, 0.213, 21, 3.42, 0xffd086, 0.064);
    }
    for (const o of this.toys) o.visible = false;
    for (let i = 0; i < m.objs.length; i++) {
      const p = m.objs[i]!;
      const got = grab === i;
      const toy = this.toys[got ? this.clasp : (this.clasp + p.k + 1) % CLAW_PRIZES.length]!;
      const bounds = toy.geometry.boundingBox!;
      const tx = got ? this.moving(p, 'x') : p.x;
      const ty = CLAW.floor - (got ? this.moving(p, 'y') : p.y);
      toy.visible = ty > -0.778;
      toy.position.set(tx, toyShelf + ty - bounds.min.y * toy.scale.y, 0);
      toy.rotation.set(0, Math.sin(i * 5.65) * 0.46 + 0.22, got ? Math.sin(t * 8) * 0.082 : 0);
      if (!got) {
        this.rings.contact(tx, 0.026, 0, 0.685, 0.822);
        if (aim && hit && i === which) {
          this.rings.add(tx, 0.042, 0, 0.69, 0x58ff91, 0.91, 0.324, 0, 0.097);
        }
      }
    }
    this.car.position.x = motor;
    const length = Math.hypot(x - motor, carY - 0.157 - y);
    this.cable.position.set(x, y, 0);
    this.cable.rotation.z = Math.atan2(x - motor, carY - 0.157 - y);
    this.cable.scale.y = length;
    this.pulley.position.set(x, y, 0);
    this.pulley.rotation.z = (x - motor) * 0.171;
    this.shut += ((held || state === 3 ? 1 : 0) - this.shut) * (1 - Math.exp(-this.dt * 29));
    for (const finger of this.fingers) finger.rotation.z = 0.39 - this.shut * 0.685;
    this.ray.visible = aim;
    if (aim) {
      this.ray.position.set(x, 0.095, 0.751);
      this.ray.scale.y = y - 0.725;
      if (hit) this.ray.material.color.setRGB(0.246, 2.729, 0.462);
      else this.ray.material.color.setRGB(1.118, 1.156, 1.296);
      this.rings.add(x, 0.047, 0.821, reach, hit ? 0x48ff7c : 0xfff5c4, 0.978, 0.283, 0, 0.099);
    }
    this.light.position.set(x, Math.max(1.767, y - 0.683), 1.828);
    this.light.color.setHex(hit && aim ? 0xc6fff3 : 0xffdda9);
    this.captions.prompt = aim;
    this.mark(x, y - 0.247, 0);
    for (let i = 0; i < 3; i++) {
      const bulb = this.bulbs[i]!;
      bulb.visible = i >= left && m.st !== 2;
      bulb.scale.setScalar(i === left ? 1 + 0.125 * Math.sin(t * 6) : 1);
    }
    const cheer = ok || m.st === 2;
    const pressing = state === 1;
    const pull = pressing ? 1 : Math.cos(t * 3.3) * 0.191;
    this.handle.rotation.z = -0.028 * pull;
    // Adventure: the hero stands behind the stick, facing the machine (yaw PI is straight ahead
    // along -z, a smaller yaw leans toward +x, the claw side).
    const hx = this.adventure ? -1.9 : -2.979,
      hz = this.adventure ? 2.7 : 1.109;
    this.pose(
      this.player,
      hx,
      base + 0.08,
      hz,
      this.adventure ? (cheer ? 2.85 : 2.9) : cheer ? 0.41 : 1.661,
      cheer ? 'cheer' : 'idle',
      0,
      cheer ? undefined : 'lever',
      pull,
    );
    this.rings.contact(hx, base + 0.108, hz, 0.865);
    this.pose(this.pal, 12.582, base + 0.08, 0.997, cheer ? -0.331 : -1.025, cheer ? 'cheer' : 'idle');
    this.rings.contact(12.582, base + 0.108, 0.997, 0.824);
    const S = this.g.c.strings;
    const age = t - this.notice;
    if (age < 1.3)
      this.label(
        this.flash === 2 ? S.mini_got! : S.mini_close!,
        x,
        Math.min(y + 0.724 + 0.166 * age, 4.758),
        1.062,
        53,
        '#ffedaa',
        Math.min(1, (1.3 - age) * 3),
      );
    if (aim && last && n[8]! < 2)
      this.label(S.mini_last!, 5, 3.979, 0.881, 56, '#fff2ba', Math.min(1, (2 - n[8]!) * 2));
  }
}
