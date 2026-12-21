import * as T from 'three';
import { CART } from '../../../core/minigames.ts';
import type { CastActor } from '../cast.ts';
import { bake } from '../sculpt.ts';
import { Field, type Round } from './field.ts';
import { finishArch, gauge, length, prize, seam, ties, track, truss, wagon, wheel, width } from './shaft.ts';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const bend = (d: number) => 2.234 * Math.sin(d * 0.087) + 0.981 * Math.cos(d * 0.177);
const grade = (d: number) =>
  0.718 * Math.cos(d * 0.113) + 0.27 * Math.sin(0.246 * d) - 0.102 * Math.min(150, d) + 0.118 * Math.max(d - 320, 0);
// The lane, cart wheels and pickups all sample exactly the same centreline
// between the timber bents. Downhill, lightless tunnel, uphill to daylight.
export function sampleRail(d: number) {
  return { x: bend(d), y: grade(d), z: -d, dx: bend(d + 0.5) - bend(d - 0.5), dy: grade(d + 0.5) - grade(d - 0.5) };
}
const torches = 4;
const dark = new T.Color(0x0c0c1c),
  cool = new T.Color(0x485d76),
  daylight = new T.Color(0xdce5d7);
const up = new T.Vector3(0, 1, 0);
interface Block {
  root: T.Group;
  crown: T.Mesh;
  i: number;
}
export class Minecart extends Field {
  private readonly beds: T.InstancedMesh;
  private readonly beam = new T.Matrix4();
  private readonly trackside: Block[] = [];
  private readonly rider: CastActor;
  private readonly cart = new T.Group();
  private readonly lamp: T.Mesh;
  private readonly wheels: T.Mesh[] = [];
  private readonly pieces: T.Mesh[] = [];
  private readonly lights: T.PointLight[] = [];
  private readonly flame = new T.PointLight(0xffb658, 5, 9);
  private readonly lantern = new T.PointLight(0x7dffe1, 2, 6);
  private readonly driver = new T.PointLight(0xffc894, 3, 4);
  private readonly colour = new T.Color();
  private readonly cross = new T.Vector3();
  private readonly end: T.Mesh;
  private readonly seen = new Set<number>();
  private bump = -1;
  private joy = -1;
  private roll = 0;

  constructor(r: Round) {
    super(r);
    this.night = 0.918;
    this.mist(0x2b354a, 11, 48);
    // On bends the outside lanes pass right under a diagonal brace.
    // Clip it before it reaches the lens. The rear axle stays well ahead.
    if (this.adventure) this.perspective(58, 2.35);
    else this.perspective(50.65);
    this.shadow(13.538);
    this.sky.color.setHex(0x98bcff);
    this.sky.groundColor.setHex(0xb9784a);
    this.fill.color.setHex(0x7ad2fd);
    this.fill.position.set(3, 3, -6);
    this.sunlight(0xffc878, 1.218, 1, 5, 6);
    this.rider = this.cast(r.g.s.hero, 1.763, true);
    const { wood, trim, lamp } = wagon();
    this.lamp = this.add(lamp);
    this.cart.add(this.add(wood, 0, 0, 0, 1, 0, -1), this.add(trim), this.lamp, this.rider.root);
    const w = this.own(bake(wheel()));
    for (const side of [-1, 1])
      for (const z of [-1, 1]) {
        const o = this.attach(w, side * gauge, 0.255, 0.553 * z, 1, side < 0 ? Math.PI : 0);
        this.cart.add(o);
        this.wheels.push(o);
      }
    this.scene.add(this.cart);
    const rail = this.own(bake(track())),
      brace = truss();
    this.beds = this.own(new T.InstancedMesh(rail, this.paint.solid, 90));
    this.beds.receiveShadow = true;
    this.beds.frustumCulled = false;
    this.scene.add(this.beds);
    const head = this.own(bake(brace.crown));
    const timber = this.own(bake(brace.timber, -1));
    const metal = this.own(bake(brace.metal));
    const stone = Array.from({ length: 4 }, (_, i) => {
      const s = seam(i);
      return { rock: this.own(bake(s.ridge, -2)), geode: this.own(bake(s.crystals)) };
    });
    // Rotate a small set of decorated sections through the visible frustum.
    for (let i = 0; i < 10; i++) {
      const root = new T.Group();
      const s = stone[i % stone.length]!;
      const rocks = this.attach(s.rock, 0, 0, 0, 1, 0);
      rocks.castShadow = false;
      root.add(rocks);
      const crown = this.attach(head, 0, 0, 0, 1, 0);
      root.add(crown);
      for (const g of [s.geode, timber, metal]) root.add(this.attach(g, 0, 0, 0, 1, 0));
      root.matrixAutoUpdate = false;
      this.trackside.push({ root, crown, i: -100 });
      this.scene.add(root);
    }
    const pieces = [this.own(bake(prize(0), -2)), this.own(bake(prize(1))), this.own(bake(prize(2)))];
    const guide = this.own(new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }));
    for (const o of r.m.objs) {
      const { x, y, z } = sampleRail(o.y);
      const model = this.attach(pieces[o.k]!, x + width * (o.x - 1), y, z, 1, 0);
      if (o.k === 2) model.material = guide;
      this.pieces.push(model);
    }
    const line = sampleRail(CART.length);
    this.end = this.add(finishArch(), line.x, line.y, line.z);
    for (let i = 0; i < torches; i++) this.lights.push(new T.PointLight(0xff9b40, 6, 8.19));
    this.scene.add(this.flame, this.lantern, this.driver, ...this.lights);
  }
  private shaft(d: number, dim: number) {
    const first = Math.floor((d - 9.52) / ties);
    for (let j = 0; j < this.trackside.length; j++) {
      const i = j + first;
      const block = this.trackside[(i + this.trackside.length) % this.trackside.length]!;
      const root = block.root;
      if (block.i !== i) {
        block.i = i;
        const s = i * ties;
        const p = sampleRail(s),
          q = sampleRail(s + ties);
        root.matrix.set(1, 0, (p.x - q.x) / ties, p.x, 0, 1, (p.y - q.y) / ties, p.y, 0, 0, 1, -s, 0, 0, 0, 1);
        root.matrixWorldNeedsUpdate = true;
        const slot = (i + this.trackside.length) % this.trackside.length;
        for (let k = 0; k < 9; k++) {
          const start = s + k * length;
          const a = sampleRail(start),
            b = sampleRail(start + length);
          this.beam.set(1, 0, (a.x - b.x) / length, a.x, 0, 1, (a.y - b.y) / length, a.y, 0, 0, 1, -start, 0, 0, 0, 1);
          this.beds.setMatrixAt(slot * 9 + k, this.beam);
        }
        this.beds.instanceMatrix.needsUpdate = true;
      }
      // A passed crossbar is still between the eye and the cart for
      // half a second. Lift it above the lens while passing underneath.
      block.crown.position.y = 2.566 * smooth(clamp((d - i * ties - 0.34) / 3.81));
      root.visible = i * ties < d + 51;
    }
    for (let j = 0; j < torches; j++) {
      const l = this.lights[j]!;
      const i = Math.floor((d + 4.2) / ties) + Math.floor(j / 2);
      const p = sampleRail(i * ties);
      const dist = Math.abs(d - i * ties);
      l.position.set(p.x + (j % 2 ? 4.21 : -4.21), p.y + 2.527, p.z + 0.348);
      l.intensity =
        (15.609 + 0.82 * Math.sin(this.t * 10 + i)) *
        (1 - 0.82 * dim) *
        clamp((12.6 - dist) / 6) *
        clamp((i * ties - d + 4.2) / 2.051);
    }
    this.end.visible = CART.length - d < 52;
  }
  protected play() {
    const { m, t } = this,
      n = m.n;
    const d = this.value(1, 3);
    const p = sampleRail(d);
    const lane = this.value(5, 3);
    const x = p.x + (lane - 1) * width;
    const lit = clamp(this.value(6, 0.2) * 2);
    const darkIn = smooth(clamp((d - 142) / 12)) * smooth(clamp((327 - d) / 12));
    const lightOut = smooth(clamp((d - 413) / 63));
    const dim = darkIn * (1 - lit * 0.837);
    if (m.score > this.previousScore) this.joy = t;
    if (n[3]! > this.previous[3]!) this.bump = t;
    const since = t - this.bump,
      thump = clamp(1 - since / 0.45);
    const tilt = this.reduced ? 0 : n[0]! - lane;
    this.roll += (tilt - this.roll) * (1 - Math.exp(-this.dt * 20));
    this.shaft(d, dim);
    this.track(p.x, p.y, p.z);
    const ahead = sampleRail(d + (this.adventure ? 5.5 : 5.337)),
      arm = this.adventure ? 4.8 : 5.642,
      eye = sampleRail(d - arm);
    const dz = this.reduced ? 0 : Math.sin(t * 61) * thump * 0.109;
    if (this.adventure) {
      // Follow the average slope across the cart. Lift the eye on descents
      // so the next row of rocks clears the rider's head, then dip on climbs
      // to keep the wheels in frame. The lifted beams pass above the lens.
      const side = x - p.x;
      this.lens.position.set(
        (eye.x + p.x) * 0.5 + side * 0.8 + dz,
        p.y + 4.65 + (eye.y - ahead.y) * 0.6 + dz,
        p.z + arm,
      );
    } else this.lens.position.set(eye.x * 0.73 + p.x * 0.27 + (x - p.x) * 0.214 + dz, p.y + 4.262 + dz, p.z + 5.671);
    this.lens.up.copy(up);
    if (!this.reduced) this.lens.up.x = this.roll * 0.028;
    if (this.adventure) this.cross.set(ahead.x * 0.55 + p.x * 0.45 + (x - p.x) * 0.5, ahead.y - 0.4, ahead.z);
    else this.cross.set(ahead.x * 0.681 + p.x * 0.319 + (x - p.x) * 0.081, ahead.y + 0.726, p.z - 4.811);
    this.lens.lookAt(this.cross);
    this.lens.updateMatrixWorld();
    this.sun.target.position.set(p.x, p.y, p.z - 5.216);
    this.sun.position.set(p.x + 2, p.y + 9, p.z + 2.538);
    this.sun.intensity = 1.352 - 0.947 * dim + 1.197 * lightOut;
    this.sky.intensity = 1.017 - 0.819 * dim + lightOut * 0.628;
    this.fill.intensity = 0.753 - 0.586 * dim + 0.554 * lightOut;
    this.colour.copy(cool).lerp(dark, dim).lerp(daylight, lightOut);
    const fog = this.scene.fog as T.Fog;
    fog.color.copy(this.colour);
    fog.near = 10 - dim * 4.182;
    fog.far = 46 - 30 * dim;
    (this.scene.background as T.Color).copy(this.colour);
    this.flame.position.set(x + 0.273, p.y + 2.306, p.z - 2.875);
    this.flame.intensity = 4.083 + lit * 24.524;
    this.flame.distance = 6 + lit * 12;
    this.driver.position.set(x, p.y + 2.73, p.z + (this.adventure ? 2.2 : 1.669));
    this.driver.intensity = 4.197 + lit * 4.612;
    this.lamp.visible = n[6]! > 0;
    this.lantern.intensity = 0;

    for (let i = 0; i < m.objs.length; i++) {
      const o = m.objs[i]!,
        model = this.pieces[i]!;
      const delta = o.y - d;
      model.visible = !o.a && delta > -CART.front && delta < 43;
      if (o.a && !this.seen.has(i)) {
        this.seen.add(i);
        this.effects.burst(
          model.position.x,
          p.y + 1.083,
          model.position.z,
          23,
          3.44,
          o.k === 1 ? 0x51ffb1 : o.k === 2 ? 0xffd765 : 0xff814b,
          0.084,
        );
      }
      if (!model.visible) continue;
      // A row is settled the instant the nose crosses it. Let anything
      // missed recede into the track by the time the rear axle passes.
      // Otherwise switching lanes can put a spent lantern on the rider.
      const size = smooth(clamp((delta + CART.front) / (2 * CART.front)));
      model.scale.setScalar(size);
      const h = sampleRail(o.y).y;
      if (o.k !== 0) {
        model.position.y = h + size * (1.058 + (this.reduced ? 0 : 0.127 * Math.sin(t * 4 + i * 1.76)));
        model.rotation.y = o.k === 1 && !this.reduced ? t * 2.641 + i : 0;
        if (delta > 0 && delta < 10) {
          this.lantern.position.copy(model.position);
          this.lantern.color.setHex(o.k === 2 ? 0xffac36 : 0x35ffd3);
          this.lantern.intensity = 2.157 * size * clamp(delta * 0.92) * clamp((10 - delta) * 0.444);
        }
        this.rings.contact(model.position.x, h + 0.018, model.position.z, 0.521 * size);
      }
    }
    const shake = this.reduced ? 0 : thump;
    const sway = this.reduced ? 0 : Math.sin(d * 6.72) * 0.008;
    this.cart.position.set(
      x,
      p.y + 0.032 + sway + Math.sin(since * 27) * 0.054 * shake + 0.152 * Math.abs(this.roll),
      p.z,
    );
    this.cart.rotation.set(
      Math.atan(p.dy),
      -Math.atan(p.dx) - 0.192 * this.roll,
      0.242 * this.roll + dz * 0.479,
      'YXZ',
    );
    for (const w of this.wheels) w.rotation.x = -d / 0.254;
    this.pose(
      this.rider,
      0,
      0.518,
      0.027,
      Math.PI,
      thump ? 'hurt' : m.st === 2 || t - this.joy < 0.473 ? 'cheer' : 'idle',
    );
    this.rider.root.rotation.z = this.roll * 0.266;
    this.rings.contact(x, p.y + 0.041, p.z, 1.081);
    this.mark(x, p.y + 1.784, p.z);
  }
}
