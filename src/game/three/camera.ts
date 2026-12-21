// The camera looks slightly across the map so that pressing Up still takes
// a child towards the top of the screen. A single projection also drives the
// hints, waypoint star, door signs, particles and the multiplayer labels.
import { Follow } from './follow.ts';
import { MathUtils, OrthographicCamera, Vector3 } from 'three';
import { objLive } from '../../core/grid.ts';
import type { AreaDef, Game, Input, MapObj, Pt } from '../../core/types.ts';
import { throughGlass } from './sights.ts';
import { ShortScene } from './shortScenes.ts';
import { Party } from './finale.ts';
import { type Land, mix } from './land.ts';

const DEG = Math.PI / 180;
const ASPECT = 16 / 9;
const FAR = 53;
const clamp = MathUtils.clamp;

export interface Focus {
  x: number;
  z: number;
  /** Yaw of the displayed carriage, including rounded corners. */
  carriage?: number;
  /** Track the live balloon only for visitors playing on the lawn. */
  balloon?: Pt;
}

export interface Framing {
  x: number;
  y: number;
  z: number;
  width: number;
  yaw: number;
  pitch: number;
  /** Horizontal distance to the eye in a perspective shot. */
  distance?: number;
}

// Allow for the highest point of each roof when approaching from the path.
// The lighthouse has its own framing from the beach. No extra view is
// needed over stalls and low platforms.
const roofHeight: Record<string, number> = {
  cottage: 4.46,
  workshop: 4,
  post_office: 4.32,
  school: 4.69,
  cafe: 5.43,
  dollhouse: 5.96,
  nanny_nook: 3.81,
  greenhouse: 3.32,
  heeler_house: 4,
  bing_house: 5.22,
  peppa_house: 5.01,
  treehouse: 5.35,
  villager_house_a: 3.41,
  villager_house_b: 3.41,
  lookout: 5.19,
  mine_mouth: 3.8,
  hall_gate: 3.86,
  windmill: 4.51,
};
const landmarks = new WeakMap<AreaDef, MapObj[]>();
function headroom(g: Game, a: AreaDef, hero: Focus): number {
  let candidates = landmarks.get(a);
  if (!candidates) {
    candidates = a.objects.filter((o) => Object.hasOwn(roofHeight, o.type));
    landmarks.set(a, candidates);
  }
  let extra = 0;
  for (const o of candidates) {
    if (Math.abs(hero.x - o.x) > 10 || Math.abs(hero.z - o.y) > 14) continue;
    const { w = 1, h = 1 } = g.c.objects[o.type]!;
    const front = hero.z - (o.y + h),
      side = hero.x - (o.x + w * 0.5);
    if (front <= -1.9 || front >= 8 || Math.abs(side) >= w * 0.5 + 3.6 || !objLive(g, o)) continue;
    const approach = MathUtils.smoothstep(front, -1.9, 0.43) * (1 - MathUtils.smoothstep(front, 3, 8));
    const centred = 1 - MathUtils.smoothstep(Math.abs(side), w * 0.5 - 0.22, w * 0.5 + 3.6);
    // Distance above the view centre along the screen's vertical axis
    // at the default pitch and yaw. Leave space under the region caption.
    const top = (roofHeight[o.type] - 1.21) * 0.783 + (front + 0.5 * h - 0.7) * 0.581 + (side - 0.25) * 0.223;
    extra = Math.max(extra, approach * centred * clamp(top - 3.204, 0, 3.32));
  }
  return extra;
}

export class CameraRig {
  readonly follow = new Follow();
  private readonly wide = new OrthographicCamera(-10, 10, 5.625, -5.625, 0.3, 130);
  adventure = false;
  following = false;
  get camera() {
    return this.following ? this.follow.lens : this.wide;
  }
  /** Local display preferences follow this browser, independently of the story slot. */
  configure(mode: string | null) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem('ws-camera');
      const prefs = JSON.parse(localStorage.getItem('ws-view-controls') ?? '{}');
      if ([0, 1, 2].includes(prefs?.range)) this.follow.changeRange(prefs.range);
      if ([0, 1, 2].includes(prefs?.dragSpeed)) this.follow.dragSpeed = prefs.dragSpeed;
      this.follow.autoTurn = prefs?.autoTurn !== false;
    } catch {
      /* Storage can be unavailable. */
    }
    this.adventure = mode === 'adventure' || (mode !== 'overhead' && saved !== 'overhead');
  }
  adjust(control: 'range' | 'dragSpeed' | 'autoTurn', by: number) {
    const f = this.follow;
    if (control === 'range') f.changeRange((f.range + by + 3) % 3);
    else if (control === 'dragSpeed') f.dragSpeed = (f.dragSpeed + by + 3) % 3;
    else f.autoTurn = !f.autoTurn;
    const { range, dragSpeed, autoTurn } = f;
    try {
      localStorage.setItem('ws-view-controls', JSON.stringify({ range, dragSpeed, autoTurn }));
    } catch {
      /* The choice still applies to this session. */
    }
  }
  toggle() {
    this.adventure = !this.adventure;
    this.follow.reset();
    this.turns = 0;
    this.moving = false;
    try {
      localStorage.setItem('ws-camera', this.adventure ? 'adventure' : 'overhead');
    } catch {
      /* Optional preference. */
    }
  }
  orbit(dx: number, dy: number) {
    if (this.following) this.follow.orbit(dx, dy);
  }
  readonly look = new Vector3();
  readonly scene = new ShortScene();
  readonly party = new Party();
  private readonly cursor = new Vector3();
  private targetWidth = 20;
  private moving = false;
  private pitch = 43;
  private yaw = 17;
  private manual = 1;
  private turns = 0;
  private shake = 0;
  width = 20;
  /** A warp, unlike a walk, has no shared fringe of nearby scenery. */
  jumped = false;
  gardenLift = 0;
  // The opening is staged at the real square so a flash can illuminate the
  // same decorated tree she visits later. Script coordinates remain intact.
  offsetX = 0;
  offsetZ = 0;
  get focusDistance(): number {
    return this.following ? this.camera.position.distanceTo(this.look) : FAR - this.camera.near;
  }
  get pixelHeight(): number {
    if (this.following) return 1080 / this.focusDistance;
    return (1920 / this.width) * Math.cos(this.pitch * DEG);
  }
  get radius(): number {
    return this.following ? 26 : this.width * 0.78 + 4;
  }

  // The north end of the needle follows the actual projection, including the
  // foreshortening and the automatic camera moves at the tree and on the coast.
  get north(): number {
    if (this.following) return this.bearing;
    const a = this.yaw * DEG;
    return Math.atan2(Math.sin(a), Math.sin(this.pitch * DEG) * Math.cos(a));
  }
  get bearing(): number {
    return this.yaw * DEG;
  }
  get quarter(): number {
    return this.turns;
  }
  canTurn(g: Game): boolean {
    const { rt } = g;
    return (
      (g.s.area === 'island' || g.s.area === 'meet' || this.following) &&
      rt.mode === 'play' &&
      !rt.mini &&
      !rt.build &&
      !rt.train &&
      !rt.fun &&
      !rt.cut &&
      !rt.talk &&
      !rt.card &&
      !rt.look
    );
  }
  turn(by: -1 | 0 | 1): void {
    if (this.following) {
      this.follow.turn(by);
      return;
    }
    if (!by) this.zoomBy(0);
    else this.turns = (this.turns + by + 4) % 4;
  }
  // Keyboard and stick point along the new screen axes. Mouse routes are
  // already in world coordinates and are applied separately, after this.
  steer(g: Game, input: Pick<Input, 'mx' | 'my' | 'facing'>): void {
    if (this.following && this.canTurn(g)) {
      this.follow.steer(input);
      return;
    }
    if (!this.turns || !this.canTurn(g) || (!input.mx && !input.my)) return;
    const { mx, my } = input;
    if (this.turns === 1) {
      input.mx = my;
      input.my = -mx;
    } else if (this.turns === 2) {
      input.mx = -mx;
      input.my = -my;
    } else {
      input.mx = -my;
      input.my = mx;
    }
  }
  zoomBy(n: number): void {
    if (this.following) {
      this.follow.zoomBy(n);
      return;
    }
    if (n === 0) this.turns = 0;
    this.manual = n === 0 ? 1 : clamp(this.manual * Math.exp(n), 0.58, 1.38);
  }
  jolt(force: number): void {
    this.shake = Math.min(0.18, Math.max(this.shake, force * 0.011));
  }
  reset(): void {
    this.follow.reset();
    this.following = false;
    this.turns = 0;
    this.gardenLift = 0;
    this.moving = false;
    this.shake = 0;
  }
  update(g: Game, land: Land, hero: Focus, dt: number, reduced: boolean, focus = 0, alpha = 1): void {
    const { s, rt } = g;
    this.party.arrange(g, alpha);
    this.scene.arrange(g, alpha, reduced);
    const stage = !!rt.cut?.backdrop;
    this.offsetX = stage ? 69.5 : 0;
    this.offsetZ = stage ? 53 : 0;
    const a = land.area;
    const live =
      this.adventure && !rt.cut && !rt.look && !rt.build && !rt.mini && !this.party.active && !this.scene.frame;
    if (live) {
      this.following = true;
      this.jumped = this.follow.update(g, land, hero, dt, reduced);
      this.look.copy(this.follow.pivot);
      this.yaw = this.follow.yaw / DEG;
      this.pitch = this.follow.pitch / DEG;
      this.width = 18;
      this.moving = false;
      this.shake = 0;
      return;
    }
    this.following = false;
    if (a.id !== 'island' && a.id !== 'meet') this.turns = 0;
    const orbit = this.turns && !rt.look && !rt.cut && !rt.train && !rt.fun && rt.mode !== 'fishing' && !rt.build;
    // Rotate the small amount of headroom with the view. Special cameras
    // and boss encounters can still choose their own focal points below.
    const theta = orbit ? (this.turns * Math.PI) / 2 : 0;
    let x = hero.x - 0.25 * Math.cos(theta) - 0.7 * Math.sin(theta),
      z = hero.z + 0.25 * Math.sin(theta) - 0.7 * Math.cos(theta),
      y = 1.21;
    let width = 16.8,
      pitch = 38.5,
      yaw = 21;
    if (land.room) {
      const w = land.width;
      pitch = 42;
      yaw = 12;
      width = Math.max(12.45, Math.min(22.5, Math.max((a.h + 2.95) * 1.39, w + 1.85)));
      x = w / 2;
      z = a.h / 2 + 0.36;
      y = 0.88;
    } else if (land.rock) {
      width = a.id === 'cave' ? 14.9 : a.id === 'hall' ? 19 : 16.2;
      pitch = a.id === 'cave' ? 43 : 42;
      yaw = a.id === 'hall' ? 6 : 14;
      if (a.id === 'cave' && this.manual >= 0.95) {
        x = 5.4;
        z = 4.37;
        y = 0.81;
      } else if (a.id.startsWith('mine')) {
        const edge = width * this.manual;
        x = clamp(x, edge * 0.376, a.w - edge * 0.376);
        z = clamp(z, edge * 0.28, a.h - edge * 0.213);
      }
    }
    if (rt.look) {
      ({ x, y, z, width, yaw, pitch } = throughGlass(rt.look, reduced));
    } else if (this.scene.frame) {
      ({ x, y, z, width, pitch, yaw } = this.scene.frame);
    } else if (this.party.frame) {
      ({ x, y, z, width, pitch, yaw } = this.party.frame);
    } else if (stage) {
      const sneaking = rt.cut?.backdrop === 'bd_creep';
      const broken = rt.cut?.backdrop === 'bd_boom';
      const intruder = rt.cut?.actors.creeper;
      x = 79.5 + (sneaking && intruder ? clamp(intruder.x - 10, 0, 6) * 0.42 : 0);
      z = sneaking ? 59.12 : 57.87;
      y = broken ? 3.94 : sneaking ? 1.42 : 1.34;
      width = broken ? 22.5 : sneaking ? 13.75 : 19.9;
      pitch = broken ? 35 : sneaking ? 26 : 31;
      yaw = broken ? -5 : sneaking ? 21 : 5;
    } else if (rt.cut?.cam) {
      width = 21;
      x = rt.cut.cam.x;
      z = rt.cut.cam.y;
    } else if (rt.fun && !land.room && !reduced) {
      const show = MathUtils.smoothstep(Math.min(rt.fun.t, rt.fun.secs - rt.fun.t), 0, 0.55);
      width = mix(width, 11.5, show);
      pitch = mix(pitch, 28.5, show);
      y = mix(y, 1.06, show);
      z += show * 0.46;
    } else if (rt.mode === 'fishing' && rt.fish && !reduced) {
      // Move in on the float during the cast. A north or south cast needs
      // a wider side angle so the child's head cannot cover the bite.
      const f = rt.fish;
      const cast = f.st === 0 ? MathUtils.smoothstep(0.5 - f.t, 0, 0.5) : 1;
      const reach = Math.hypot(f.fx - hero.x, f.fy - hero.z);
      x = mix(x, (hero.x + f.fx) * 0.5, cast);
      z = mix(z, (hero.z + f.fy) * 0.5, cast);
      y = mix(y, 0.84, cast);
      pitch = mix(pitch, 32, cast);
      yaw = mix(yaw, Math.abs(f.fy - hero.z) > Math.abs(f.fx - hero.x) ? 45 : 17, cast);
      width = mix(width, Math.max(9.45, 7.74 + reach * 1.63), cast);
    } else if (rt.train) {
      // Keep the whole train in view, including the additional coaches
      // when the player takes friends and pets to the next station.
      const passengers = rt.train.npcs.length + rt.train.animals.length;
      width = 11.36 + Math.max(0, passengers - 1) * 1.65;
      pitch = 38;
      yaw = 21;
      x = hero.x;
      z = hero.z;
      y = 0.952;
    } else if (rt.build) {
      x = rt.build.cx + 0.5;
      z = rt.build.cy + 0.5;
      yaw = 4;
      pitch = 60;
    } else if (!land.room) {
      if (a.id === 'island' && !orbit) {
        // Give the bend in the river a little headroom as the falls come into view.
        const view = 1 - MathUtils.smoothstep(Math.hypot(hero.x - 107.1, hero.z - 9.89), 2.41, 10.5);
        width += 1.51 * view;
        yaw -= view * 15.9;
        pitch -= view * 6.36;
        x -= 1.481 * view;
        z -= 2.267 * view;
        y += 0.318 * view;
        // At Sandy Bay the light sits six storeys up. Lift the composition
        // from the shore, tapering off on the inland side of the tower.
        const coast =
          (1 - MathUtils.smoothstep(Math.hypot(hero.x - 96.5, hero.z - 105), 3.6, 10.5)) *
          MathUtils.smoothstep(hero.z, 100, 103.3) *
          MathUtils.smoothstep(this.manual, 0.68, 1);
        width += 6.429 * coast;
        yaw -= 9.37 * coast;
        pitch -= 5.18 * coast;
        y += 2.149 * coast;
        z -= 1.704 * coast;
        // A manual close-up takes precedence. Ease the extra space away
        // at the coast and falls, where the view already widens.
        const lift = headroom(g, a, hero) * (1 - coast) * (1 - view) * MathUtils.smoothstep(this.manual, 0.72, 1);
        width += 1.745 * lift;
        y += 0.596 * lift;
        z -= 0.251 * lift;
      }
      // Make room above the King's garden for the sky display. Movement
      // and the compass continue to track the hero throughout.
      if (!reduced && this.gardenLift > 0) {
        const amount = this.gardenLift * MathUtils.smoothstep(this.manual, 0.677, 1);
        width += amount * 3.31;
        y += amount * 1.227;
        pitch -= amount * 10.9;
      }
      const nearTree =
        a.id === 'island' && !land.rock ? Math.max(0, 1 - Math.hypot(hero.x - 79.5, hero.z - 60) / 7) : 0;
      if (nearTree > 0 && !orbit) {
        width += 4 * nearTree;
        y += 2.26 * nearTree;
        z -= 1.51 * nearTree;
        pitch -= 3.8 * nearTree;
      }
      const boss = rt.mobs.find(
        (m) => !m.gone && m.area === s.area && g.c.mobs[m.id]?.role === 'boss' && Math.hypot(m.x - x, m.y - z) < 15,
      );
      if (boss) {
        const head = (g.c.mobs[boss.id]?.tall ?? 2) * 0.5;
        width = clamp(
          Math.max(width, Math.abs(boss.y - z) * 1.72 + 9 + head, Math.abs(boss.x - x) * 1.5 + 7),
          width,
          30,
        );
        x = mix(x, boss.x, 0.48);
        z = mix(z, boss.y, 0.48);
        y = 0.9 + head * 0.46;
      }
    }
    if (orbit) yaw += this.turns * 90;
    if (focus && !rt.look && !reduced && !rt.build && !rt.train && !stage && !this.party.active && !this.scene.frame) {
      x = mix(x, hero.x, focus * 4.23);
      z = mix(z, hero.z, focus * 4.19);
      width *= 1 - focus;
      y += focus * 2.23;
      pitch -= focus * 19;
    }
    this.targetWidth =
      stage || rt.look || this.party.active || this.scene.frame
        ? width
        : Math.min(31, width * (rt.train ? Math.max(this.manual, 0.86) : this.manual));
    if (land.room) {
      // Zoomed-in rooms should pan, yet keep the exit visible at ordinary zoom.
      const span = Math.max(0, (width - this.targetWidth) * 0.61);
      x += clamp(hero.x - x, -span, span);
      z += clamp(hero.z - z, -span, span);
    }
    this.jumped = Math.hypot(x - this.look.x, z - this.look.z) > 16;
    const snap = !!rt.look || this.party.cut || this.scene.cut || !this.moving || this.jumped;
    const follow = snap ? 1 : 1 - Math.exp(-dt * (reduced ? 24 : rt.cut ? 5 : 11.5));
    const change = snap || reduced ? 1 : 1 - Math.exp(-dt * (stage ? 3.6 : 5));
    this.look.x = mix(this.look.x, x, follow);
    this.look.z = mix(this.look.z, z, follow);
    this.look.y = mix(this.look.y, y, change);
    this.width = mix(this.width, this.targetWidth, change);
    this.pitch = mix(this.pitch, pitch, change);
    // Turn through the nearer arc, including the crossing from west to north.
    const angle = ((yaw - this.yaw + 900) % 360) - 180;
    this.yaw = ((this.yaw + change * angle + 540) % 360) - 180;
    this.moving = true;
    this.align();
    if (this.shake > 0.0005 && !reduced) {
      this.camera.position.x += Math.sin(rt.tick * 1.8) * this.shake;
      this.camera.position.y += Math.cos(rt.tick * 2.42) * this.shake;
      this.shake *= Math.exp(-11 * dt);
    } else this.shake = 0;
    this.camera.updateMatrixWorld();
  }
  get framing(): Framing {
    const { x, y, z } = this.look;
    return {
      x,
      y,
      z,
      yaw: this.yaw,
      pitch: this.pitch,
      width: this.width,
      ...(this.following ? { distance: this.follow.distance } : {}),
    };
  }
  pose({ x, y, z, yaw, pitch, width, distance }: Framing): void {
    this.following = distance !== undefined;
    this.look.set(x, y, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.width = width;
    this.align();
    this.camera.updateMatrixWorld();
  }
  private align(): void {
    const cam = this.wide;
    cam.right = this.width * 0.5;
    cam.left = -cam.right;
    cam.top = cam.right / ASPECT;
    cam.bottom = -cam.top;
    cam.updateProjectionMatrix();
    const a1 = this.yaw * DEG,
      a2 = this.pitch * DEG;
    const reach = FAR * Math.cos(a2);
    cam.position.set(
      this.look.x + reach * Math.sin(a1),
      this.look.y + FAR * Math.sin(a2),
      this.look.z + reach * Math.cos(a1),
    );
    cam.lookAt(this.look);
  }
  unitsPerPixel(x: number, z: number, y: number): number {
    if (!this.following) return this.width / 1920;
    const depth = -this.cursor.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse).z;
    return Math.max(0.1, depth) / (540 * this.camera.projectionMatrix.elements[5]);
  }
  /** Unforeshortened direction for the edge arrow. A destination behind
   * the hero still points down when the eye can see the ground there. */
  edge(x: number, z: number): Pt {
    const dx = x - this.look.x,
      dz = z - this.look.z,
      c = Math.cos(this.bearing),
      s = Math.sin(this.bearing);
    const side = dx * c - dz * s,
      back = dx * s + dz * c;
    const k = 4096 / Math.max(0.0001, Math.hypot(side, back));
    return { x: 960 + side * k, y: 540 + back * k };
  }
  project(x: number, z: number, height: number): Pt {
    if (this.following) {
      const point = this.cursor.set(x, height, z).applyMatrix4(this.camera.matrixWorldInverse);
      // After the perspective divide a point behind the eye would be
      // mirrored onto the playfield. Put it on its true compass bearing.
      if (point.z >= -this.camera.near) return this.edge(x, z);
    }
    const v = this.cursor.set(x, height, z).project(this.camera);
    return { x: (v.x + 1) * 960, y: (1 - v.y) * 540 };
  }
  inView(x: number, z: number, y: number, padding = 0.17): boolean {
    const v = this.cursor.set(x, y, z).project(this.camera);
    return v.z >= -1 && v.z <= 1 && Math.abs(v.x) < 1 + padding && Math.abs(v.y) < 1 + padding * 1.8;
  }
}
