import * as T from 'three';
import { changeTicks, openConcert, entrance, setList, type ConcertClock } from '../../../core/concert.ts';
import type { Game } from '../../../core/types.ts';
import { castHeight, createActor, prepareSinger, dressedActor, type CastActor } from '../cast.ts';
import { type TabletFinish, linkNext } from '../finish.ts';
import { beatAt, Dancer, TAU } from './dance.ts';
import { KeyLights } from './instruments.ts';
import { HouseLights } from './lights.ts';
import { Equipment, floorAt, snow, stepBetween } from './setup.ts';

export class TreeConcert {
  readonly scene = new T.Scene();
  readonly lens = new T.PerspectiveCamera(33, 16 / 9, 0.08, 38);
  private cast: CastActor[] = [];
  private performers: Dancer[] = [];
  private audience!: CastActor;
  private lights!: HouseLights;
  private keys!: KeyLights;
  private gear!: Equipment;
  private prep?: Generator<void>;
  private gpu?: Generator<void>;
  private rim = new T.DirectionalLight(0xb49fff, 3);
  constructor(g: Game) {
    this.prep = this.build(g);
  }
  // Spread creation across spare frames while the title card is open or
  // the tree lights up. A fast tap can always complete the build eagerly.
  private *build(g: Game) {
    const scene = this.scene;
    scene.background = new T.Color(0x130e39);
    scene.fog = new T.Fog(0x25164e, 10, 23);
    const front = new T.DirectionalLight(0xffebd6, 2.9);
    front.position.set(-1.5, 3, 5);
    this.rim.position.set(2, 2, -3);
    scene.add(new T.HemisphereLight(0xc8dcff, 0xff9aba, 1.09), front, this.rim);
    this.gear = new Equipment(scene);
    yield;
    this.lights = new HouseLights(scene, this.rim);
    this.keys = new KeyLights(scene);
    yield;
    const actor = (a: CastActor, id: string) => {
      a.root.name = id;
      scene.add(a.root);
      this.cast.push(a);
      a.root.traverse((o) => {
        if (o instanceof T.Mesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      });
      return a;
    };
    for (const { lead } of setList) {
      const singer = yield* prepareSinger(lead);
      this.performers.push(new Dancer(actor(singer, lead)));
      yield;
    }
    const hero = dressedActor(g.s.hero, g.s.xmas);
    this.audience = actor(createActor(hero, g.c.chars[hero]?.body ?? 'biped', true), 'fan');
    const scale = 1.77 / castHeight(hero, g.c.chars[hero]?.body ?? 'biped');
    this.audience.root.scale.setScalar(scale);
  }
  private *upload(r: T.WebGLRenderer, finish: TabletFinish | null) {
    // Initialise per-instance colours before selecting shader variants.
    this.lights.paint(openConcert(), 0, false, floorAt(0), 0, 0, 1);
    yield;
    const maps = new Set<T.Texture>();
    this.scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      if (o.material.map) maps.add(o.material.map);
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    });
    for (const map of maps) {
      yield;
      r.initTexture(map);
    }
    if (!r.extensions.has('KHR_parallel_shader_compile')) return;
    yield;
    const before = new Set(r.info.programs);
    if (finish) finish.prepare(r, this.scene, this.lens, this.scene);
    else r.compile(this.scene, this.lens);
    const programs = (r.info.programs ?? []).filter((shader) => !before.has(shader));
    while (programs.length) {
      yield;
      linkNext(r, programs);
    }
  }
  warm(r: T.WebGLRenderer, finish: TabletFinish | null) {
    if (this.prep) {
      // Group very small tasks on fast devices, keeping big parts on
      // separate frames even when space is pressed early in the menu.
      const until = performance.now() + 3;
      while (!this.prep.next().done) if (performance.now() >= until) return;
      this.prep = undefined;
      this.gpu = this.upload(r, finish);
      return;
    }
    if (this.gpu?.next().done) this.gpu = undefined;
  }
  counts() {
    return { actors: this.cast.length, things: this.gear.count(), fx: this.lights.count() };
  }
  draw(
    r: T.WebGLRenderer,
    finish: TabletFinish | null,
    clock: ConcertClock,
    alpha: number,
    reduced: boolean,
    samples = 0,
  ) {
    if (this.prep) {
      while (!this.prep.next().done) {
        /* Building the first frame after a fast tap. */
      }
      this.prep = undefined;
    }
    this.gpu = undefined;
    r.info.reset();
    const song = setList[clock.song]!;
    const greeting = clock.entrance !== undefined;
    const arrive = greeting ? (clock.entrance! + alpha) / 60 : entrance.play;
    const time = greeting || clock.countIn ? 0 : (clock.ticks + alpha) / 60,
      b = beatAt(song, time);
    const floor = floorAt(arrive);
    const running = greeting ? 0 : ((clock.elapsed ?? clock.ticks) + alpha) / 60;
    const previous = clock.from === undefined ? undefined : setList[clock.from];
    const remaining = (clock.countIn ?? 0) - alpha;
    const slot = (index: number, i: number) => ((i + 4 - index) % 3) - 1;
    for (let i = 0; i < 3; i++) {
      const dancer = this.performers[i]!;
      const mark = slot(clock.song, i);
      if (greeting) {
        dancer.greet(i, arrive, floor, reduced);
        dancer.blendShow(song, 0, mark, reduced, 1 - (entrance.play - arrive) / 0.39);
      } else if (previous && clock.from !== undefined && clock.countIn) {
        const before = slot(clock.from, i),
          progress = changeTicks - remaining;
        dancer.swap(before, mark, progress / changeTicks, reduced);
        if (progress < 20)
          dancer.blendShow(previous, beatAt(previous, (clock.fromTicks ?? 0) / 60), before, reduced, 1 - progress / 20);
        else if (remaining < 20) dancer.blendShow(song, 0, mark, reduced, 1 - remaining / 20);
      } else dancer.perform(song, b, mark, reduced);
      this.lights.floor(i, dancer, floor);
    }
    this.keys.play(song, b, reduced);
    this.gear.update(arrive, this.performers, reduced, this.lights);
    this.lights.paint(
      clock,
      b,
      reduced,
      floor,
      stepBetween(arrive, entrance.power, entrance.rise),
      arrive + running * 2,
      previous ? stepBetween(changeTicks - remaining, 0, changeTicks) : 1,
    );
    const fan = this.audience;
    if (greeting) {
      fan.pose(arrive < 3 ? 'wave' : arrive > entrance.rise ? 'cheer' : 'idle', arrive, arrive % 1, null, reduced);
    } else fan.pose(reduced ? 'idle' : b % 16 < 12 ? 'wave' : 'cheer', running, (running * 0.5) % 1, null, reduced);
    fan.root.position.set(-0.615, snow + 0.012, 2.58);
    this.lights.contact(fan.root.position, snow, 1.45, 0.96);
    fan.root.rotation.y = Math.PI - 0.21 + (reduced || greeting ? 0 : 0.09 * Math.sin(running));
    const phase = reduced ? 0 : (TAU * running) / 16;
    const orbit = reduced ? 0 : Math.sin(phase * 0.5) * 0.32;
    const up = stepBetween(arrive, entrance.rig, entrance.play);
    const approach = reduced ? 0 : stepBetween(arrive, 0, 4) * (1 - stepBetween(arrive, entrance.unpack, entrance.rig));
    this.lens.position.set(
      orbit + 1.08 * approach,
      2.36 - 0.58 * up + 0.038 * Math.sin(phase) - 0.33 * approach,
      8.55 - 0.93 * up + 0.115 * Math.cos(phase) - 3.23 * approach,
    );
    this.lens.lookAt(0.15 * approach, 0.12 + 1.12 * up + 0.51 * approach, 0);
    if (finish) finish.render(r, this.scene, this.lens, samples);
    else r.render(this.scene, this.lens);
  }
  dispose() {
    this.prep = undefined;
    this.gpu = undefined;
    // The actors share materials and geometry with the overworld. Release
    // those references first, before disposing the short-lived scenery.
    for (const a of this.cast) {
      a.root.removeFromParent();
      a.dispose();
    }
    const owned = new Set<{ dispose(): void }>();
    this.scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) owned.add(o);
      if (!(o instanceof T.Mesh)) return;
      owned.add(o.geometry);
      owned.add(o.material);
      if (o.material.map) owned.add(o.material.map);
    });
    for (const resource of owned) resource.dispose();
    this.scene.clear();
  }
}
