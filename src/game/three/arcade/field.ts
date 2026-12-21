// A game post supplies the rules and its own clock. Each activity stages the
// ordinary MiniRt in a new space with the island's models, materials and rigs.
import * as T from 'three';
import type { Clip, Game, MiniRt } from '../../../core/types.ts';
import { Glider } from '../../ui/minidraw.ts';
import { dressedActor, type CastActor, createActor, castHeight } from '../cast.ts';
import type { Finish } from '../finish.ts';
import type { Gesture } from '../playground.ts';
import { Rings } from '../rings.ts';
import { modelFor } from '../scenery.ts';
import { bake, type ScenicPaint } from '../sculpt.ts';
import type { Surfaces } from '../terrain.ts';
import { Confetti } from './confetti.ts';
export type Piece = MiniRt['objs'][number];
export interface Round {
  g: Game;
  m: MiniRt;
  paint: ScenicPaint;
  textures: Surfaces;
  small: boolean;
  adventure?: () => boolean;
}
export interface Cue {
  x: number;
  y: number;
  size: number;
  text: string;
  tint: string;
  opacity: number;
}
export class Caption {
  /** Top of a runner in screen space, for keeping directions clear of the hero. */
  crownY?: number;
  /** Highest scoring live archery board beyond each edge of the view. */
  readonly boardLeft = { points: 0, angle: 0 };
  readonly boardRight = { points: 0, angle: 0 };
  prompt = true;
  action = false;
  keyX = 0;
  keyY = 0;
  hintX = 0;
  hintZ = 0;
  x = 960;
  y = 540;
  readonly notes: Cue[] = [];
  used = 0;
  write(text: string, x: number, y: number, size = 34, tint = '#fff5ce', opacity = 1): void {
    if (!text || opacity <= 0) return;
    let note = this.notes[this.used++];
    if (!note) {
      note = { text, x, y, size, tint, opacity };
      this.notes.push(note);
    } else Object.assign(note, { text, x, y, size, tint, opacity });
  }
}

export abstract class Field {
  readonly g: Game;
  readonly m: MiniRt;
  readonly small: boolean;
  protected readonly adventure: boolean;
  readonly paint: ScenicPaint;
  readonly textures: Surfaces;
  readonly scene = new T.Scene();
  lens: T.OrthographicCamera | T.PerspectiveCamera = new T.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 104);
  readonly rings = new Rings();
  readonly captions = new Caption();
  readonly effects = new Confetti();
  readonly gl = new Glider();
  readonly previous: number[];
  protected readonly sun = new T.DirectionalLight(0xffe2ae, 2.23);
  readonly sky = new T.HemisphereLight(0xfff6fd, 0xafa3b2, 1.55);
  readonly fill = new T.DirectionalLight(0xb3ddff, 0.72);
  readonly focus = new T.Vector3();
  readonly lightingOffset = new T.Vector3(-6.8, 11.9, 5.1);
  private readonly orbit = new T.Vector3();
  private readonly clip = new T.Vector3();
  private readonly models = new Map<string, T.BufferGeometry>();
  private readonly rigs: CastActor[] = [];
  private readonly assets = new Set<{ dispose: () => void }>();
  protected dt = 0;
  protected t = 0;
  protected reduced = false;
  protected previousScore = 0;
  protected night = 0;
  protected winter = false;
  protected yaw = 0;
  protected pitch = 0;
  protected ticked = false;
  protected distance = 32;
  private lastTime = 0;
  private lastShadow = -1;
  private oldState = 0;
  constructor(round: Round) {
    const { g, m, small, paint, textures } = round;
    this.g = g;
    this.m = m;
    this.paint = paint;
    this.textures = textures;
    this.small = small;
    this.adventure = round.adventure?.() ?? false;
    this.winter = g.s.xmas;
    this.previous = m.n.slice();
    this.lastTime = m.t;
    this.previousScore = m.score;
    const sun = this.sun;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(paint.constrained ? 640 : small ? 1024 : 2048);
    sun.shadow.normalBias = 0.014;
    sun.shadow.bias = -0.00017;
    sun.shadow.radius = 1.92;
    this.shadow(11);
    this.fill.position.set(1, 2, -3);
    this.scene.add(this.effects.root, this.rings.root, sun, sun.target, this.sky, this.fill);
    this.mist(0x8dabc7);
    this.frame(16, 30);
  }
  protected shadow(range: number): void {
    Object.assign(this.sun.shadow.camera, {
      left: -range,
      right: range,
      bottom: -range,
      top: range,
      near: 0.2,
      far: 54,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
  }
  protected mist(color: number, start = 39, end = 74): void {
    this.scene.background = new T.Color(color);
    this.scene.fog = new T.Fog(color, start, end);
  }
  protected sunlight(tint: number, intensity: number, x: number, y: number, z: number): void {
    this.sun.color.setHex(tint);
    this.sun.intensity = intensity;
    this.lightingOffset.set(x, y, z);
  }
  protected perspective(fov: number, near = 0.1) {
    this.lens = new T.PerspectiveCamera(fov, 16 / 9, near, 107);
  }
  protected frame(width: number, pitch: number, x = 0, y = 0, z = 0, yaw = 0) {
    const d = Math.PI / 180;
    this.pitch = pitch * d;
    this.yaw = yaw * d;
    if (this.lens instanceof T.PerspectiveCamera) this.distance = (width * 9) / 32 / Math.tan(this.lens.fov * d * 0.5);
    const a = this.distance * Math.cos(this.pitch);
    this.orbit.set(a * Math.sin(this.yaw), this.distance * Math.sin(this.pitch), a * Math.cos(this.yaw));
    const half = width / 2;
    if (this.lens instanceof T.OrthographicCamera)
      Object.assign(this.lens, { left: -half, right: half, top: (half * 9) / 16, bottom: (-half * 9) / 16 });
    this.lens.updateProjectionMatrix();
    this.track(x, y, z);
  }
  protected track(x: number, y: number, z: number): void {
    this.focus.set(x, y, z);
    this.lens.position.copy(this.focus).add(this.orbit);
    this.lens.lookAt(this.focus);
    this.lens.updateMatrixWorld();
    this.sun.position.set(x, 0, z).add(this.lightingOffset);
    this.sun.target.position.set(x, 0, z);
  }
  /** Call after tracking. Open the scenery just behind the player's centre. */
  protected keepInView(x: number, z: number, radius: number, behind: number) {
    const focus = this.paint.focus.value;
    focus.set(x, 1, z, 1).applyMatrix4(this.lens.matrixWorldInverse);
    focus.z -= behind;
    focus.w = radius;
  }
  protected project(x: number, y: number, z: number) {
    const v = this.clip.set(x, y, z).project(this.lens);
    v.x = 960 * (1 + v.x);
    v.y = 540 * (1 - v.y);
    return v;
  }
  protected mark(x: number, y: number, z: number) {
    const p = this.project(x, y, z);
    this.captions.x = p.x;
    this.captions.y = p.y;
  }
  protected label(text: string, x: number, y: number, z: number, size = 34, tint = '#fff5ce', alpha = 1): void {
    const p = this.project(x, y, z);
    this.captions.write(text, p.x, p.y, size, tint, alpha);
  }
  protected own<A extends { dispose: () => void }>(a: A): A {
    this.assets.add(a);
    return a;
  }

  /** Data models are flattened once. A second fence or friend shares geometry. */
  protected add(model: T.Object3D, x = 0, y = 0, z = 0, scale = 1, yaw = 0, surface = 0): T.Mesh {
    return this.attach(this.own(bake(model, surface)), x, y, z, scale, yaw);
  }
  protected attach(geo: T.BufferGeometry, x: number, y: number, z: number, scale: number, yaw: number): T.Mesh {
    // Opaque by default. Only props that can get between the player
    // and the lens need the softer, blended cutaway.
    const o = new T.Mesh(geo, this.paint.solid);
    o.castShadow = o.receiveShadow = true;
    o.position.set(x, y, z);
    o.scale.setScalar(scale);
    o.rotation.y = yaw;
    this.scene.add(o);
    return o;
  }
  protected prop(id: string, x: number, z: number, scale = 1, yaw = 0, y = 0, variant = 0): T.Mesh {
    const key = id + ':' + variant + ':' + this.winter;
    let geo = this.models.get(key);
    if (!geo) {
      const def = this.g.c.objects[id];
      const model = modelFor(
        id,
        def?.w ?? 1,
        def?.h ?? 1,
        variant,
        this.winter,
        false,
        '',
        this.small,
        this.paint.constrained,
      );
      if (!model) throw Error('Unknown playing field prop ' + id);
      geo = this.own(bake(model));
      this.models.set(key, geo);
    }
    return this.attach(geo, x, y, z, scale, yaw);
  }
  protected cast(id: string, height?: number, hero = false): CastActor {
    const c = this.g.c;
    const body = (c.chars[id] ?? c.animals[id] ?? c.mobs[id])?.body ?? 'biped';
    const a = createActor(dressedActor(id, this.winter), body, hero);
    if (hero) a.root.name = 'player';
    if (height) a.root.scale.setScalar(height / castHeight(id, body));
    this.rigs.push(a);
    this.scene.add(a.root);
    return a;
  }
  protected pose(
    actor: CastActor,
    x: number,
    y: number,
    z: number,
    yaw: number,
    clip: Clip = 'idle',
    phase = 0,
    gesture?: Gesture,
    beat = 0,
    tool: string | null = null,
    time = this.t,
  ) {
    const root = actor.root;
    root.position.set(x, y, z);
    root.rotation.set(0, yaw, 0);
    actor.pose(clip, time, phase, tool, this.reduced, gesture, beat);
  }
  protected value(index: number, jump = 1): number {
    return this.gl.num('n' + index, this.m.n[index]!, jump);
  }
  protected moving(o: Piece, key: 'x' | 'y' | 'a', jump = 1): number {
    return this.gl.field(o, key, o[key], jump);
  }
  protected abstract play(): void;
  protected beforeRender?(renderer: T.WebGLRenderer): void;
  draw(r: T.WebGLRenderer, finish: Finish | null, dt: number, alpha: number, reduced: boolean): void {
    this.prepare(dt, alpha, reduced);
    const limited = this.paint.constrained || this.paint.quality?.fewerShadows;
    if (this.small || limited) {
      // The camera and controls still move every frame. Keep the previous
      // world-space shadow map between updates on high refresh rate tablets.
      const shadow = this.sun.shadow;
      shadow.autoUpdate = false;
      if (!shadow.map || this.t - this.lastShadow >= (limited ? 0.067 : 0.031)) {
        shadow.needsUpdate = true;
        this.lastShadow = this.t;
      }
    } else this.sun.shadow.autoUpdate = true;
    r.info.reset();
    this.beforeRender?.(r);
    if (finish) finish.render(r, this.scene, this.lens, this.night, reduced);
    else r.render(this.scene, this.lens);
  }
  prepare(dt: number, alpha: number, reduced: boolean): void {
    this.reduced = reduced;
    this.dt = dt;
    this.t += dt;
    const m = this.m;
    const reset = this.oldState !== m.st || m.t < this.lastTime;
    const frames = reset ? 1 : Math.max(0, Math.round((m.t - this.lastTime) * 60));
    this.gl.begin(frames, alpha);
    this.ticked = frames > 0;
    this.oldState = m.st;
    this.lastTime = m.t;
    this.rings.clear();
    this.captions.used = 0;
    this.paint.focus.value.w = 0;
    this.play();
    this.previousScore = m.score;
    for (let i = 0; i < m.n.length; i++) this.previous[i] = m.n[i]!;
    this.rings.show();
    this.effects.advance(dt, reduced);
    this.paint.time.value = this.t;
    this.paint.wet.value = 0;
    this.paint.breeze.value = reduced ? 0 : 1;
    this.paint.setCompanions(0);
    this.paint.glow.value = 0.72 + 1.4 * this.night;
  }
  counts() {
    return {
      actors: this.rigs.length,
      things: this.scene.children.length,
      fx: this.rings.root.count + this.effects.root.count,
    };
  }
  dispose() {
    this.rings.dispose();
    this.effects.dispose();
    this.sun.shadow.dispose();
    for (const a of this.rigs) a.dispose();
    for (const a of this.assets) a.dispose();
    this.assets.clear();
    this.rigs.length = 0;
    this.models.clear();
    this.scene.clear();
  }
}
