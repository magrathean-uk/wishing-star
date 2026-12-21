import * as T from 'three';
import { KEEPY, KEEPY_FRIENDS, keepyHittable, keepyReach } from '../../../core/minigames.ts';
import { keepyFriends } from '../../miniCast.ts';
import { star } from '../decoration.ts';
import type { CastActor } from '../cast.ts';
import { Sculpture } from '../sculpt.ts';
import { Garden } from './garden.ts';
import type { Round } from './field.ts';

export class Balloon extends Garden {
  private readonly players: CastActor[];
  private readonly balloon = new T.Group();
  private readonly sheen = new T.MeshStandardMaterial({
    color: 0xf9243b,
    roughness: 0.214,
    metalness: 0.072,
    emissive: 0x7f0c19,
    emissiveIntensity: 0.45,
  });
  private readonly halo = new T.Mesh(
    new T.TorusGeometry(0.573, 0.022, 8, 48),
    new T.MeshBasicMaterial({ color: new T.Color(2.56, 1.898, 0.38), depthWrite: false }),
  );
  private readonly tail = new T.Group();
  private readonly gust: T.Mesh[] = [];
  private readonly walking = [0, 0, 0];
  private readonly dir = [0, 0, 0];
  private bounce = 0;
  private drop = 0;
  private dropAt = 0;
  private depth = 0;
  private follow = 0;
  constructor(r: Round) {
    super(r);
    // Adventure: a chase camera behind the hero, looking down the garden
    // (+x stays screen-right). Measured for x in [-5.9, 5.9], y up to 6.3:
    // the balloon stays inside the frame at any camera sway, hero ~20% tall.
    if (this.adventure) {
      this.perspective(52);
      this.shadow(13);
    }
    this.frame(15.34, 14.5, 0, 2.88, -0.24);
    this.mist(this.winter ? 0xb1caea : 0xa9cbd6, this.adventure ? 17 : 35.2, this.adventure ? 37 : 60);
    this.sunlight(0xffd4a1, 2.87, -8, 12, -4);
    this.fill.position.set(3, 4, 6);
    this.fill.intensity = 1.088;
    this.sky.color.setHex(0xc5ddff);
    this.sky.groundColor.setHex(0x8c827a);
    this.lawn(32, 38, 0, -10);
    const glow = new T.PointLight(0xffb365, 15, 6);
    glow.position.set(-4.97, 2.3, -2.59);
    this.scene.add(glow);
    this.skyLine(0, -14, this.adventure ? 55 : 21);
    this.gardenFence(0, -3.83, 19, 0.014, true);
    this.border(0, -3.57, 18, 772);
    for (const s of [-1, 1]) {
      this.prop('villager_house_b', s * 5.152, -7.3, 0.89, -s * 0.38, 0, s > 0 ? 1 : 0);
      this.prop('birch', s * 6.42, -2.615, 1.243, s * 0.2);
      this.prop('pine', s * 7.56, -4.87, 1.439);
      this.prop('pine', s * 2.277, -9.572, 1.041);
      this.prop('lamp_post', s * 5.28, -3.219, 0.921);
      this.prop('bush', s * 6.92, -1.005, 0.965, 0.104);
      this.prop('bush', s * 7.041, 2.424, 1.14);
      this.border(s * 6.369, 1.023, 6.6, s + 4, true);
      this.prop('fern', s * 6.81, 3.39, 1.246);
      this.prop('flower_pink', s * 6.301, 3.449, 0.992);
      this.prop('fern', s * 5.65, 4.27, 1.26);
      this.prop('bush', s * 4.86, 5.487, 1.39);
    }
    this.pennants(0, -4.031, 13.27, 4.56, 0.803);
    this.prop('garden_bench', -3.438, -2.837, 0.876, 0.306);
    this.prop('barrel', 4.107, -2.681, 0.941);
    this.prop('flower_bed', 0.839, -3.229, 0.831);
    this.prop('birch', 0.357, -12.914, 1.469);
    const friends = keepyFriends(this.g, this.m.host);
    this.players = [this.cast(this.g.s.hero, 2.091, true), this.cast(friends[0], 1.97), this.cast(friends[1], 1.839)];
    const balloon = new T.Mesh(this.own(new T.SphereGeometry(1, 36, 26)), this.own(this.sheen));
    balloon.scale.set(0.397, 0.46, 0.397);
    balloon.castShadow = true;
    const trim = new Sculpture();
    trim.point(0xb62233, 0, -0.481, 0, 0.047, 0.091);
    trim.orb(0xfff6e9, -0.175, 0.187, 0.304, 0.045, 0.091, 0.028, true).rotation.set(-0.41, -0.45, -0.34);
    const badge = star(0xffdb88, 0.13, 5, true);
    badge.position.set(0.062, -0.048, 0.395);
    badge.rotation.set(0.1, 0.15, 0.119);
    trim.add(badge);
    const tie = new Sculpture();
    for (let i = 0; i < 12; i++) {
      const at = (j: number): [number, number, number] => [
        Math.sin(j * 0.819) * 0.037,
        -j * 0.066,
        0.027 * Math.sin(j * 0.491),
      ];
      tie.between(0xe9d8a9, at(i), at(i + 1), 0.008);
    }
    this.tail.position.y = -0.509;
    this.tail.add(this.add(tie));
    this.own(this.halo.geometry);
    this.own(this.halo.material);
    this.halo.rotation.x = -this.pitch;
    if (this.adventure) this.chase(0);
    this.scene.add(this.balloon, this.halo);
    this.balloon.add(balloon, this.tail, this.add(trim));
    const leaves = new Sculpture();
    leaves.orb(0xe2ae56, 0, 0, 0, 0.108, 0.025, 0.049);
    leaves.orb(0xf8cb6a, 0.08, 0, 0, 0.069, 0.011, 0.012);
    const leaf = this.add(leaves);
    for (let i = 0; i < 21; i++) {
      const clone = i ? leaf.clone() : leaf;
      clone.visible = false;
      this.scene.add(clone);
      this.gust.push(clone);
    }
  }
  /** The camera trails the hero a little (a fifth of his offset from the centre), so both stay framed. */
  private chase(heroX: number) {
    const dt = this.reduced ? 1 : this.dt;
    this.follow += (heroX * 0.2 - this.follow) * (1 - Math.exp(-dt * 5));
    const x = this.follow;
    this.lens.position.set(x, 4.8, 9.6);
    this.lens.lookAt(x, 2.6, -1);
    this.lens.updateMatrixWorld();
    this.focus.set(x, 2.6, -1);
    this.sun.position.set(x, 0, 0).add(this.lightingOffset);
    this.sun.target.position.set(x, 0, 0);
    this.halo.quaternion.copy(this.lens.quaternion);
  }
  protected play() {
    const { m, dt, t } = this,
      n = m.n;
    if (this.adventure) this.chase(this.value(0) - 6);
    const bx = this.value(1) - KEEPY.w / 2;
    const high = KEEPY.ground - this.value(2);
    const by = 0.464 + high * 0.973;
    const can = m.st === 1 && keepyHittable(this.g, m);
    const turn = n[9]!;
    const hit = m.score > this.previousScore;
    const miss = n[5]! > this.previous[5]!;
    if (miss || hit) this.bounce = 0.24;
    if (miss) {
      this.dropAt = bx;
      this.drop = 1.12;
    }
    if (hit || miss)
      this.effects.burst(bx, miss ? 0.135 : by, this.depth, hit ? 14 : 8, hit ? 2.2 : 1.431, miss ? 0x94cc52 : 0);
    this.depth += ((turn === 0 ? 0.289 : -0.722) - this.depth) * (1 - Math.exp(-dt * 2.991));
    this.bounce = Math.max(0, this.bounce - dt);
    this.drop = Math.max(0, this.drop - dt);
    const squash = this.reduced ? 0 : 0.23 * Math.sin((Math.PI * this.bounce) / 0.24);
    this.balloon.position.set(bx, by, this.depth);
    this.balloon.rotation.z = -n[3]! * 0.046 + Math.cos(t * 3.24) * 0.035;
    this.balloon.scale.set(1 + squash, 1 - squash, 1 + squash);
    this.tail.scale.y = Math.min(1, Math.max(0, high * 1.19 - 0.064));
    this.tail.rotation.z = -0.181 * n[3]! - 0.12 * Math.sin(t * 4.1);
    this.halo.position.copy(this.balloon.position);
    this.halo.visible = can;
    this.halo.scale.setScalar(this.reduced ? 1 : 1 + 0.083 * Math.sin(t * 11));
    this.sheen.emissiveIntensity = can ? 1.57 : 0.53;
    this.mark(bx, by, this.depth);
    this.rings.contact(bx, 0.027, this.depth, 0.612 - high * 0.038, 0.628 - high * 0.063);
    const reach = keepyReach(this.g, m);
    const adv = this.adventure;
    for (let i = 0; i < 3; i++) {
      const slot = i ? 6 + i : 0;
      const x = this.value(slot) - 6;
      const z = i === 0 ? 0.21 : i === 1 ? -1.423 : -1.077;
      const delta = n[slot]! - this.previous[slot]!;
      if (Math.abs(delta) > 0.00003) {
        this.walking[i] = 0.084;
        this.dir[i] = Math.sign(delta);
      }
      this.walking[i] = Math.max(0, this.walking[i]! - dt);
      const moving = this.walking[i]! > 0;
      const bat = i === 0 ? n[6]! / 0.3 : n[12] === i ? n[11]! / KEEPY_FRIENDS.pose : 0;
      const aim = Math.sign(bx - x) * Math.min(1, Math.abs(bx - x) * 0.9);
      // From behind the hero looks down the garden (yaw PI); a smaller yaw turns toward +x.
      const yaw = adv
        ? i === 0
          ? Math.PI - (moving ? this.dir[i]! * 0.85 : aim * (bat > 0 ? 0.7 : 0.35))
          : m.st === 2
            ? 0
            : moving
              ? this.dir[i]! * 1.356
              : aim * (bat > 0 ? 1.64 : 0.804)
        : m.st === 2
          ? 0
          : moving
            ? this.dir[i]! * 1.356
            : aim * (bat > 0 ? 1.64 : 0.804);
      this.pose(
        this.players[i]!,
        x,
        0,
        z,
        yaw,
        m.st === 2 ? 'cheer' : moving ? 'walk' : 'idle',
        0,
        bat > 0 ? 'volley' : undefined,
        1 - bat,
        null,
        t * (i ? 1.292 : 1.431),
      );
      this.rings.contact(x, 0.019, z, 0.641);
      if (i === 0)
        this.rings.add(
          x,
          0.014,
          z,
          reach,
          can ? 0xffe89f : 0xfde5bd,
          can ? 0.995 : turn ? 0.442 : 0.762,
          0.13,
          0,
          0.04,
        );
      else if (turn === i) this.rings.add(x, 0.023, z, 0.641, 0x80e5e0, 0.82, 0.14);
    }
    if (can) this.label('Hit!', bx, by + 0.971, this.depth, 43, '#ffed9d');
    else if (this.drop > 0)
      this.label(
        this.g.c.strings.mini_oops ?? 'Oops!',
        this.dropAt,
        2.692 - 0.34 * this.drop,
        0,
        36,
        '#ffdda4',
        Math.min(1, this.drop * 3),
      );
    const windy = m.score >= 10 && !this.reduced;
    this.gust.forEach((leaf, i) => {
      leaf.visible = windy;
      if (!windy) return;
      leaf.position.set(
        ((t * (5 + (i % 6) * 0.649) + i * 2.672) % 18) - 9,
        2.89 + Math.cos(i * 6.77) * 2.48 + Math.sin(t * 3.4 + i) * 0.265,
        -2.29 + (i % 4),
      );
      leaf.rotation.set(t + i, t * 3.8 + i, t * 2.822);
    });
  }
}
