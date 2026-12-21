import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';
import { PUDDLES, puddleRoom, puddleTiming } from '../../../core/minigames.ts';
import { touchState } from '../../input.ts';
import type { CastActor } from '../cast.ts';
import { star } from '../decoration.ts';
import { Sculpture } from '../sculpt.ts';
import { Garden } from './garden.ts';
import type { Round } from './field.ts';
import { wetSurface } from './rainpools.ts';

const length = 6.49;
const smooth = (v: number) => v * v * (3 - 2 * v);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class PuddleJump extends Garden {
  private readonly hero: CastActor;
  private readonly friend: CastActor;
  private readonly marker: T.Mesh;
  private readonly gauge = new T.Group();
  private readonly bars: T.Mesh[] = [];
  private readonly mat = this.own(wetSurface());
  private readonly floor: T.Mesh;
  private readonly mirror = new T.PerspectiveCamera();
  private readonly aim = new T.Vector3();
  private readonly pools = new T.Group();
  private readonly reflection = this.small ? null : this.own(new T.WebGLRenderTarget(576, 324));
  private readonly overcast = new T.Color(0x9fbfda);
  private reflected = -1;
  private swing = 0;
  private readonly eye = new T.Vector3();
  private readonly gaze = new T.Vector3();
  private readonly rim = this.own(new T.PlaneGeometry(2.238, 2.238));
  private readonly runUp: number;
  private readonly finishX: number;
  private readonly splashed: number[] = [];
  private readonly droplets: T.Mesh[] = [];
  private readonly tint = this.own(
    new T.MeshStandardMaterial({ color: 0x7dcde9, roughness: 0.14, emissive: 0x115576, emissiveIntensity: 0.35 }),
  );
  constructor(r: Round) {
    super(r);
    this.winter = false;
    const m = r.m;
    this.runUp = m.n[10]!;
    this.finishX = this.runUp + PUDDLES.bigLen;
    const span = this.finishX + 25;
    this.mist(0x98b4d4, 13.8, 34);
    this.perspective(39.1);
    this.frame(14.26, 16.48, 0, 1.259, -0.38, -16.4);
    // Behind the runner and a little to her right, so the jump spots down the
    // +X path stay lined up above her head instead of hiding behind her.
    if (this.adventure) this.perspective(54);
    this.sunlight(0xffdeb2, 2.46, 6, 9, -6);
    this.fill.position.set(0, 5, 7);
    this.fill.intensity = 1.196;
    this.hero = this.cast(r.g.s.hero, 1.988, true);
    this.friend = this.cast(r.g.s.hero === 'peppa' ? 'koala' : 'peppa', 1.682);
    this.scene.add(this.pools);
    this.floor = this.lawn(span, 36, this.finishX / 2, -9, 'lane', undefined, [0, -4, this.finishX + 4, 4]);
    this.skyLine(this.finishX / 2, -13, span);
    for (let x = -15; x < span; x += 11.13) this.gardenFence(x, -3.88, 11.13, 0);
    for (let i = 0; i < span / 5; i++) {
      const x = i * 5 - 8;
      const u = hash2(i, 7, 51);
      if (i % 6 === 0) this.prop('villager_house_a', x, -7, 0.925, u * 0.501 - 0.34);
      else this.prop(i % 4 ? 'birch' : 'apple_tree', x, -5.39 - 2 * u, 0.826 + u * 0.439, u * 3.59, -0.098, i % 2);
      if (i % 3 === 0) this.prop('lamp_post', x + 1.26, -3.593, 0.93, u * 0.721 - 0.4);
      this.border(x, -2.914, 4.98, i * 8);
      if (this.adventure && i % 2 === 0)
        this.prop(i % 4 ? 'oak' : 'birch', x + 1.7, 7.6 + 3.1 * u, 1.06 + u * 0.41, i * 0.71, -0.09, i % 3);
      this.prop(i % 2 ? 'bush' : 'fern', x - 0.983, -3.182, 0.91 + u * 0.493, i * 1.88);
      this.prop('fern', x, 3.826, 1.051, i);
      this.prop('flower_yellow', x + 0.649, 3.313, 1.046, i);
      this.prop('flower_white', x + 2.183, 3.056 + u, 0.96, 2 * i);
      this.prop('bush', x + 1.208, 4.831, 1.034 + u * 0.49, i * 0.74);
      if (i % 3 === 0) this.prop('hay_bale', x + 0.379, -2.589, 0.971, -0.382);
      if (i % 8 === 0) this.pennants(x, -4.061, 8.682, 3.344, 0.742);
    }
    for (let i = 0; i < m.objs.length; i++) {
      const o = m.objs[i]!;
      const radius = puddleRoom(m, !!o.k);
      this.pool(o.x, radius, o.k ? 1.009 : 0.831);
      const target = new Sculpture();
      target.soft(0x554033, 0, 0, 0, 2.02, 0.045, 0.198);
      target.soft(0xf2c16b, 0, 0.033, 0, 1.991, 0.034, 0.146, true);
      target.point(0xffda57, 0, 0.265, 0.018, 0.131, 0.267).rotation.x = Math.PI;
      target.orb(0xfffcdf, 0, 0.378, 0.028, 0.117, 0.026, 0.117, true);
      target.soft(0xffeace, 0, 0.216, 0.088, 0.023, 0.125, 0.024, true);
      const bar = this.add(target, o.vx, 0.022, 1.36);
      bar.scale.x = radius;
      bar.castShadow = false;
      this.bars.push(bar);
      this.splashed.push(-8);
    }
    this.pool(this.finishX, 2.113, 1.476);
    const mast = new Sculpture();
    mast.box(0xfbe399, 0, 0.011, 0, 0.097, 0.022, 2.62, true);
    for (const s of [-1, 1]) {
      mast.post(0x8a562e, 0, 0.489, s * 1.376, 0.048, 0.973);
      mast.orb(0xffd265, 0, 1.026, s * 1.376, 0.079, 0.079, 0.079, true);
      const flag = mast.soft(0xbe3935, 0.214, 0.836, s * 1.376, 0.47, 0.261, 0.029);
      flag.rotation.y = 0.18;
    }
    this.add(mast, this.runUp);
    this.pennants(this.finishX + 0.34, -2.891, 6.882, 3.747, 0.49);
    this.prop('flower_bed', this.finishX + 3.266, -1.934, 1.29);
    const quality = puddleTiming(r.g, m);
    const bar = new Sculpture();
    bar.soft(0x382724, 0, 0, -0.129, length + 0.39, 0.77, 0.196);
    bar.soft(0xf5c979, 0, 0, -0.043, length + 0.274, 0.66, 0.137);
    bar.soft(0xc6523b, 0, 0, 0.029, length, 0.475, 0.134);
    bar.soft(0xf7b84b, 0, 0, 0.08, length * PUDDLES.barGood * quality * 2, 0.478, 0.135);
    bar.soft(0x39ba72, 0, 0, 0.124, length * PUDDLES.barPerfect * quality * 2, 0.489, 0.136);
    const badge = star(0xfff5ce, 0.18, 5, true);
    badge.position.z = 0.219;
    bar.add(badge);
    const meter = this.add(bar);
    meter.castShadow = false;
    const pointer = new Sculpture();
    pointer.point(0xffefd4, 0, 0.424, 0, 0.157, 0.298).rotation.z = Math.PI;
    pointer.box(0x453231, 0, 0.014, 0, 0.06, 0.604, 0.05);
    pointer.box(0xffefd4, 0, 0.014, 0.031, 0.028, 0.583, 0.018, true);
    this.marker = this.add(pointer, 0, 0, 0.264);
    this.marker.castShadow = false;
    this.gauge.add(meter, this.marker);
    this.scene.add(this.gauge);
    const splash = this.own(new T.IcosahedronGeometry(1, 1));
    for (let i = 0; i < 41; i++) {
      const drop = new T.Mesh(splash, this.tint);
      drop.visible = false;
      this.scene.add(drop);
      this.droplets.push(drop);
    }
  }
  private pool(x: number, width: number, depth: number) {
    const o = new T.Mesh(this.rim, this.mat);
    o.position.set(x, 0.012, 0);
    o.rotation.x = -Math.PI / 2;
    o.scale.set(width, depth, 1);
    this.pools.add(o);
  }
  // Reflect the actual jump and the low fence in the nearest pools. The
  // water, ground and contact marks all sit on the reflection plane.
  protected beforeRender(r: T.WebGLRenderer) {
    if (!this.reflection || !(this.lens instanceof T.PerspectiveCamera) || this.t - this.reflected < 0.031) return;
    this.reflected = this.t;
    const { mirror, scene, lens, pools, floor, aim } = this;
    mirror.copy(lens);
    mirror.position.y = 0.024 - lens.position.y;
    lens.getWorldDirection(aim);
    aim.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(aim.add(mirror.position));
    mirror.updateMatrixWorld();
    const { reflectionMatrix, reflectedMap, strength } = this.mat.uniforms;
    reflectionMatrix!.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    reflectedMap!.value = this.reflection.texture;
    const last = r.getRenderTarget(),
      shadows = r.shadowMap.autoUpdate,
      bg = scene.background;
    const marks = this.rings.root.visible;
    try {
      r.shadowMap.autoUpdate = false;
      floor.visible = pools.visible = this.rings.root.visible = false;
      scene.background = this.overcast;
      r.setRenderTarget(this.reflection);
      r.render(scene, mirror);
      strength!.value = 0.814;
    } finally {
      r.setRenderTarget(last);
      r.shadowMap.autoUpdate = shadows;
      scene.background = bg;
      floor.visible = pools.visible = true;
      this.rings.root.visible = marks;
    }
  }
  private facing(x: number) {
    return Math.atan2(this.lens.position.x - x, this.lens.position.z);
  }
  // Rear chase camera. Looking down +X, screen right is +Z. The eye sits low
  // and behind her, rises a little with each hop, and aims well down the lane
  // so the next puddle and its landing bar sit above her head. At the finish
  // it swings round to the side to show the splash and her cheer.
  private follow(x: number, height: number, last: boolean) {
    this.swing += ((last ? 1 : 0) - this.swing) * (1 - Math.exp(-this.dt * 3.2));
    const b = smooth(clamp01(this.swing));
    const { eye, gaze, lens } = this;
    eye.set(x - 6.4 + 3.4 * b, 3.05 + height * 0.34 + 0.4 * b, 1.7 + 2.55 * b);
    gaze.set(x + 4.6 * (1 - b), 0.95 + height * 0.42, -0.9 * (1 - b));
    this.track(x, 0, 0);
    lens.position.copy(eye);
    lens.up.set(0, 1, 0);
    lens.lookAt(gaze);
    lens.updateMatrixWorld();
  }
  private splash(x: number, big: boolean) {
    this.effects.burst(x, 0.267, 0, big ? 45 : 15, big ? 4.127 : 2.155, 0xa7ebff, 0.063);
    this.effects.burst(x, 0.06, 0, big ? 24 : 6, big ? 2.802 : 1.849, 0xffffff, 0.037);
  }
  private waves(x: number, age: number, size: number) {
    for (let i = 0; i < 3; i++) {
      const f = (age - 0.127 * i) * 1.37;
      if (f > 0 && f < 1) this.rings.add(x, 0.028, 0, size * Math.sqrt(f), 0xe0f7ff, 0.941 * (1 - f), 0.093, 0, 0.046);
    }
  }
  protected play() {
    const { m, t } = this,
      n = m.n;
    const x = this.value(0),
      phase = n[4]!,
      clock = this.value(6);
    const last = phase === 3;
    this.captions.prompt = phase === 1 || (phase === 0 && n[1]! <= 0);
    const jump = phase === 2 ? clock / PUDDLES.bigJump : n[1]! > 0 ? 1 - this.value(1) / PUDDLES.jump : 0;
    const height = 4 * jump * (1 - jump) * (phase === 2 ? 2.7 : 1.331);
    if (this.adventure) this.follow(x, height, last);
    else this.track(Math.min(x + 3.286, this.finishX - 0.17), 1.458 + height * 0.178, -0.091);
    this.mat.uniforms.time!.value = this.reduced ? 0 : this.t;
    this.pose(
      this.hero,
      x,
      height,
      0,
      last ? (this.adventure ? this.facing(x) : -0.084) : this.adventure ? Math.PI / 2 : 1.309,
      last ? 'cheer' : jump > 0 || m.st === 0 || phase === 1 ? 'idle' : 'walk',
      0,
      jump > 0 ? 'leap' : undefined,
      jump,
      null,
      t * 1.724,
    );
    this.mark(x, height + 2.19, 0);
    this.rings.contact(x, 0.041, 0, 0.609 - 0.068 * height, 0.684 - 0.202 * height);
    this.pose(this.friend, this.finishX + 2.457, 0, -0.83, -1.1, last ? 'cheer' : 'wave');
    this.rings.contact(this.finishX + 2.457, 0.021, -0.83, 0.482);
    let nextDrop = 0;
    let nextAge = 3;
    for (let i = 0; i < m.objs.length; i++) {
      const o = m.objs[i]!,
        bar = this.bars[i]!;
      bar.visible = o.a === 0 && Math.abs(o.x - x) < 18;
      if (bar.visible) {
        const next = n[2] === i;
        const pulse = next && !this.reduced ? 0.5 + 0.5 * Math.sin(9 * t) : 0;
        bar.scale.z = next ? 1 + 0.449 * pulse : 0.49;
        bar.scale.y = next ? 1.13 + 0.26 * pulse : 0.386;
        bar.position.y = next ? 0.034 : -0.009;
        if (next && n[1]! <= 0 && phase === 0) {
          const diff = Math.abs(o.vx - x);
          if (diff < puddleRoom(m, !!o.k) && m.st === 1) {
            this.label('Jump!', x, 2.512, 0, 49, '#ffec99');
            this.rings.add(x, 0.024, 0, 0.597, 0xffdc7d, 0.961, 0.139);
          }
        }
      }
      if (o.a && this.splashed[i]! < 0) {
        this.splashed[i] = t;
        if (o.a === 1) this.splash(o.x, false);
      }
      const age = t - this.splashed[i]!;
      if (o.a === 1 && age < 1.2) {
        this.waves(o.x, age, puddleRoom(m, !!o.k));
        if (age < nextAge) {
          nextDrop = o.x;
          nextAge = age;
        }
      }
    }
    if (last) {
      if (this.previous[4] !== 3) this.splash(this.finishX, true);
      this.waves(this.finishX, clock, 1.681);
      nextDrop = this.finishX;
      nextAge = clock;
      const word = n[7] === 3 ? 'mini_perfect' : n[7] === 2 ? 'mini_good' : 'mini_splash';
      this.label(this.g.c.strings[word]!, this.finishX, 3.17, 0, 64, '#ffe286', Math.min(1, (1.774 - clock) * 2));
    }
    this.droplets.forEach((o, i) => {
      const u = hash2(i, 3, 28);
      const dt = nextAge - (0.124 * (i % 4)) / 3;
      const a = i * 2.39996;
      const vy = (2.672 + 1.624 * u) * (last ? 1.415 : 1);
      const y = dt * (vy - 4.9 * dt);
      o.visible = y > 0 && !this.reduced && (last || i < 18);
      if (!o.visible) return;
      const r = 0.091 + dt * (last ? 2.571 : 1.601) * (0.6 + u * 0.4);
      o.position.set(nextDrop + r * Math.cos(a), y, r * Math.sin(a));
      o.rotation.z = -Math.atan2(1.7 * Math.cos(a), vy - 9.8 * dt);
      o.scale.setScalar((0.019 + u * 0.054) * (last ? Math.SQRT2 : 1));
      o.scale.y *= 1.86;
    });
    this.gauge.visible = phase === 1;
    if (phase === 1) {
      // The bar hangs in front of the lens at one fixed apparent size.
      const hang = this.adventure ? 4.2 : this.distance - 4.84;
      if (this.adventure) {
        this.lens.getWorldDirection(this.gaze);
        this.gauge.position.copy(this.lens.position).addScaledVector(this.gaze, hang);
      } else
        this.gauge.position
          .copy(this.focus)
          .addScaledVector(this.lens.position.clone().sub(this.focus).normalize(), 4.84);
      this.gauge.quaternion.copy(this.lens.quaternion);
      const factor = hang / this.distance;
      this.gauge.scale.setScalar(factor);
      this.gauge.translateY(1.171 * factor);
      this.marker.position.x = length * (this.value(5) - 0.5);
      this.captions.write(touchState.shown ? 'Tap Jump on the green!' : this.g.c.strings.mini_big!, 960, 231, 49);
    }
  }
}
