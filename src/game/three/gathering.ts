// Play Together uses the same 40 x 26 meadow and the room server's positions,
// seat ownership, race clock and balloon arc. This is a view of that visit.
// It never creates a story slot or inserts another player in the simulation.
import type Phaser from 'phaser';
import * as T from 'three';
import { trampolineScale } from '../../core/fun.ts';
import type { Game, Dir, Clip, FunRun, Input } from '../../core/types.ts';
import { setWorldGesture } from '../touch.ts';
import { WalkingStick } from './gesture.ts';
import { ActorFade, foregroundOpacity } from './foreground.ts';
import type { BallNow } from '../meet/keepy.ts';
import { MEET } from '../meet/visit.ts';
import { emoteLook } from '../world/emotes.ts';
import { castHeight, createActor, type CastActor, trimCastCache } from './cast.ts';
import { frame, playFrame, Playground } from './playground.ts';
import { Stage } from './stage.ts';
import { screenFor } from './screen.ts';
import { Diorama } from './diorama.ts';
import type { Land } from './land.ts';
import type { CameraRig } from './camera.ts';
import { MeadowLabels, chalk } from './meadow.ts';
import type { Rings } from './rings.ts';

interface Guest {
  model: CastActor;
  fade: ActorFade;
  height: number;
  hero: string;
  tag: Phaser.GameObjects.Text;
  speechWidth: number;
  speechHeight: number;
  x: number;
  z: number;
  direction: Dir;
  clip: Clip;
  slot: number;
  fun: FunRun | null;
  phase: number;
  age: number;
}
interface Ride {
  view: Playground;
  left: number;
  right: number;
  tilt: number;
  stretch: number;
}
const headings = { up: Math.PI, left: -Math.PI / 2, right: Math.PI / 2, down: 0 };

export class Gathering {
  readonly root = new T.Group();
  readonly separate = new Set<number>();
  readonly people = new Map<string, Guest>();
  private readonly rides = new Map<number, Ride>();
  private readonly game: Phaser.Game;
  private stage?: Stage;
  private choice?: Diorama;
  private readonly play = frame();
  private readonly balloon = new T.Group();
  private readonly red = new T.MeshPhysicalMaterial({
    color: 0xff3554,
    roughness: 0.28,
    clearcoat: 0.52,
    clearcoatRoughness: 0.17,
  });
  private readonly string = new T.MeshStandardMaterial({ color: 0xfff6df });
  ball?: BallNow;
  private readonly thumb = new WalkingStick();
  private atStart = false;
  get rig() {
    return this.stage?.rig;
  }
  private clock = 0;
  private board?: Phaser.GameObjects.Text;
  private readonly labels = new MeadowLabels();
  private track?: T.Mesh;
  hero?: T.Group;

  constructor(game: Phaser.Game) {
    this.game = game;
    this.root.name = 'Play together';
    MEET.objects.forEach((o, i) => {
      if (o.type === 'swing_set' || o.type === 'trampoline' || o.type === 'seesaw') this.separate.add(i);
    });
    const body = new T.Mesh(new T.SphereGeometry(1, 28, 21), this.red);
    body.scale.set(0.362, 0.421, 0.362);
    body.castShadow = true;
    const knot = new T.Mesh(new T.ConeGeometry(0.062, 0.12, 12), this.red);
    knot.position.y = -0.446;
    const thread = new T.Mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3([
          new T.Vector3(0, -0.46, 0),
          new T.Vector3(0.03, -0.567, 0.043),
          new T.Vector3(-0.019, -0.691, 0),
          new T.Vector3(0.041, -0.824, 0),
        ]),
        14,
        0.011,
        5,
        false,
      ),
      this.string,
    );
    this.balloon.add(body, knot, thread);
    this.balloon.visible = false;
    this.root.add(this.balloon);
  }
  choose(ids: string[], index: number, dt: number): void {
    this.choice ??= new Diorama(this.game, ids);
    this.choice.update(dt, index);
  }
  enter(board: Phaser.GameObjects.Text, canMove: () => boolean): void {
    this.choice?.dispose();
    this.choice = undefined;
    this.board = board;
    this.stage = new Stage(screenFor(this.game), this);
    setWorldGesture({
      thumb: this.thumb,
      enabled: () => !!this.rig?.following && canMove(),
      orbit: (dx, dy) => this.rig?.orbit(dx, dy),
      tap: () => false,
    });
  }
  steer(g: Game, input: Input, frozen: boolean) {
    // Runners may hold forwards throughout the countdown. The browser
    // sends no new move event when the gate opens under a still thumb.
    if (frozen) return;
    if (this.rig?.following && this.rig.canTurn(g)) this.thumb.apply(input);
    this.rig?.steer(g, input);
  }
  emote(g: Game, id: string | undefined, x: number, z: number) {
    this.stage?.event(g, { t: 'fx', id: 'emote', x, y: z, item: id });
    return emoteLook(id);
  }
  hit(g: Game, at: BallNow): void {
    this.stage?.event(g, { t: 'fx', id: 'sparkle', x: at.x, y: at.y, n: 5 });
  }
  drop(id: string): void {
    const p = this.people.get(id);
    if (!p) return;
    this.root.remove(p.model.root);
    p.fade.dispose();
    p.model.dispose();
    this.people.delete(id);
  }

  /** Supply interpolated positions from Meet each frame. Never move a visitor
   * to make a drawing fit a seat, only change the model's visual pose. */
  place(
    id: string,
    hero: string,
    tag: Phaser.GameObjects.Text,
    clip: string,
    direction: Dir,
    x: number,
    z: number,
    fun: FunRun | null,
    slot: number,
    phase: number,
    local = false,
  ): void {
    let p = this.people.get(id);
    if (!p || p.hero !== hero) {
      if (p) this.drop(id);
      const model = createActor(hero, 'biped', true);
      model.root.name = 'Visitor ' + hero;
      model.root.rotation.order = 'YXZ';
      model.root.rotation.y = headings[direction];
      model.root.traverse((o) => {
        if (o instanceof T.Mesh && !o.material.transparent) o.castShadow = o.receiveShadow = true;
      });
      p = {
        hero,
        fade: new ActorFade(),
        tag,
        model,
        height: Math.max(castHeight(hero, 'biped'), new T.Box3().setFromObject(model.root).max.y),
        speechWidth: 0,
        speechHeight: 0,
        x,
        z,
        direction,
        clip: 'idle',
        fun,
        slot,
        phase,
        age: 0,
      };
      this.people.set(id, p);
      this.root.add(model.root);
    }
    if (local) this.hero = p.model.root;
    if (clip !== p.clip) p.age = 0;
    p.x = x;
    p.z = z;
    p.fun = fun;
    p.slot = slot;
    p.phase = phase;
    p.direction = direction;
    p.clip = (clip === 'sit' ? 'idle' : clip) as Clip;
  }
  speech(id: string, width: number, height: number): void {
    const p = this.people.get(id);
    if (p) {
      p.speechWidth = width;
      p.speechHeight = height;
    }
  }
  draw(g: Game, alpha: number, dt: number, reduced: boolean, ball: BallNow | undefined, starting = false): void {
    this.ball = ball;
    // The finish is east. Give each runner the countdown to line up so
    // they can keep pushing forward when the room gives the signal.
    if (starting && !this.atStart && this.rig?.following && this.rig.follow.autoTurn) this.rig.follow.face('right');
    this.atStart = starting;
    this.stage?.draw(g, alpha, dt, reduced);
  }
  update(
    g: Game,
    land: Land,
    rig: CameraRig,
    mat: T.Material,
    rings: Rings,
    alpha: number,
    dt: number,
    reduced: boolean,
  ): void {
    this.clock += dt;
    if (!this.track) {
      this.track = chalk(land, mat);
      this.root.add(this.track);
    }
    for (const i of this.separate) {
      let ride = this.rides.get(i);
      if (!ride) {
        ride = { view: new Playground(mat), left: 0, right: 0, tilt: 0, stretch: 1 };
        this.root.add(ride.view.root);
        this.rides.set(i, ride);
      }
      ride.left = ride.right = ride.tilt = 0;
      ride.stretch = 1;
    }
    for (const person of this.people.values()) {
      const { model, clip, slot, phase, fun, tag, height } = person;
      person.age += dt;
      const root = model.root;
      let { x, z } = person;
      const f = this.play;
      if (fun) {
        const now = fun.t - (1 - alpha) / 60;
        playFrame(f, g, fun, false, now, x, z, reduced);
        const ride = this.rides.get(fun.obj);
        if (ride) {
          if (fun.move === 'swing') {
            if (slot === 1) ride.right = f.beat;
            else ride.left = f.beat;
          } else if (fun.move === 'seesaw') {
            const a = (ride.tilt = (reduced ? 0.066 : 0.163) * Math.sin((phase * Math.PI * 2) / 1.5)),
              side = slot === 1 ? 1 : -1;
            const obj = land.area.objects[fun.obj];
            f.x = obj.x + 1.5 + side * 0.8 * Math.cos(a);
            f.yaw = -side * Math.PI * 0.5;
            f.lift = 0.084 + side * 0.8 * Math.sin(a);
            f.lean = a * side;
          } else if (fun.move === 'bounce') {
            ride.stretch = trampolineScale(phase);
          }
        }
        x = f.x;
        z = f.z;
      }
      const floor = land.height(x, z);
      const lift = fun ? f.lift : 0;
      const yaw = fun ? (f.yaw ?? 0) : headings[person.direction];
      const delta = yaw - root.rotation.y;
      root.rotation.set(
        fun ? f.lean : 0,
        root.rotation.y + Math.atan2(Math.sin(delta), Math.cos(delta)) * (reduced ? 1 : 1 - Math.exp(-dt * 17)),
        fun ? f.roll : 0,
      );
      root.position.set(x, floor + lift, z);
      root.visible = rig.inView(x, z, floor + 0.85);
      tag.setVisible(root.visible);
      if (!root.visible) continue;
      person.fade.set(
        root,
        rig.following && root !== this.hero && !fun ? foregroundOpacity(rig.follow, root.position, height) : 1,
      );
      model.pose(
        clip,
        this.clock,
        Math.min(1, person.age / 0.35),
        null,
        reduced,
        fun ? f.gesture : undefined,
        fun ? f.beat : 0,
      );
      rings.contact(x, floor + 0.034, z, 0.448, Math.max(0.1, 0.54 - 0.14 * lift));
      const pin = rig.project(x, z, floor + lift + height + 0.28);
      tag.setPosition(pin.x, pin.y).setDepth(90000);
    }
    // Seat labels can be longer than the space between two riders. Separate
    // them in projected pixels so either side still works at a different zoom.
    for (const p of this.people.values()) {
      if (!p.fun || p.slot !== 0 || !p.tag.visible) continue;
      for (const q of this.people.values()) {
        if (q.slot !== 1 || q.fun?.obj !== p.fun.obj || !q.tag.visible) continue;
        const left = p.tag.x <= q.tag.x ? p.tag : q.tag;
        const right = left === p.tag ? q.tag : p.tag;
        const mid = (left.x + right.x) / 2;
        left.x = Math.min(left.x, mid - left.displayWidth / 2 - 7);
        right.x = Math.max(right.x, mid + right.displayWidth / 2 + 7);
      }
    }
    for (const [i, r] of this.rides) {
      r.view.shared(g, land, i, r.left, r.right, r.tilt, r.stretch);
    }
    if (this.board) {
      const height = land.height(11.5, 11.76) + 2.61;
      const p = rig.project(11.5, 11.76, height);
      this.board.setPosition(p.x, p.y).setVisible(!this.ball && rig.inView(11.5, 11.76, height, 0));
    }
    this.labels.begin(this.board);
    for (const visitor of this.people.values()) {
      this.labels.put(visitor.tag, visitor.speechWidth, visitor.speechHeight);
      visitor.speechWidth = visitor.speechHeight = 0;
    }
    this.balloon.visible = !!this.ball;
    if (this.ball) {
      const { x, y: z, h } = this.ball,
        base = land.height(x, z);
      this.balloon.position.set(x, base + 0.47 + h, z);
      this.balloon.rotation.z = reduced ? 0 : 0.094 * Math.sin(3 * this.clock);
      rings.contact(x, base + 0.036, z, 0.427 + h * 0.052, 0.48 / (1 + h * 0.23));
      rings.add(x, base + 0.042, z, 0.423, 0xffdd58, 0.86, 0, 0, 0.047);
    }
  }
  dispose(): void {
    if (this.stage) setWorldGesture(null);
    this.stage?.dispose();
    this.choice?.dispose();
    this.stage = undefined;
    this.choice = undefined;
    for (const id of this.people.keys()) this.drop(id);
    for (const ride of this.rides.values()) ride.view.dispose();
    this.rides.clear();
    this.track?.geometry.dispose();
    this.track = undefined;
    this.balloon.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    this.red.dispose();
    this.string.dispose();
    this.root.clear();
    trimCastCache();
  }
}
