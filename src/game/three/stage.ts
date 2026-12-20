// A lazy second canvas under the Phaser UI. It lives for a single World
// scene, including save switches, and follows the same fitted viewport.
import * as T from 'three';
import type { Ev, Game, Pt } from '../../core/types.ts';
import { Collectables } from './collect.ts';
import { Building } from './building.ts';
import { Fishing } from './fishing.ts';
import { Rings } from './rings.ts';
import { Plumes } from './plumes.ts';
import { Stroke } from './stroke.ts';
import { Signals } from './signals.ts';
import { Sparks } from './sparks.ts';
import { Railway } from './railway.ts';
import { Room } from './room.ts';
import { Mooring } from './boat.ts';
import { Atmosphere } from './atmosphere.ts';
import { Players } from './actors.ts';
import { Bridges } from './bridges.ts';
import { CameraRig } from './camera.ts';
import { accessibleWidth, Land, mix } from './land.ts';
import { Lighting } from './lighting.ts';
import { Scenery } from './scenery.ts';
import { ScenicPaint } from './sculpt.ts';
import { Surfaces, Terrain } from './terrain.ts';
import { Meadows } from './wild.ts';
import { Falls } from './falls.ts';
import { Finish } from './finish.ts';
import { Water } from './water.ts';

class Location {
  readonly root = new T.Group();
  readonly land: Land;
  readonly winter: boolean;
  readonly scenery: Scenery;
  readonly terrain: Terrain;
  readonly water: Water | null;
  readonly bridges: Bridges;
  readonly meadows: Meadows;
  readonly air: Atmosphere;
  readonly boat?: Mooring;
  readonly room?: Room;
  readonly falls?: Falls;
  readonly railway?: Railway;
  readonly hiddenInWater: T.Object3D[] = [];
  constructor(land: Land, winter: boolean, textures: Surfaces, paint: ScenicPaint, small: boolean) {
    this.land = land;
    this.winter = winter;
    this.scenery = new Scenery(land, paint, winter);
    this.terrain = new Terrain(land, textures, winter);
    this.meadows = new Meadows(land, paint, winter);
    this.bridges = new Bridges(land, paint.material, winter);
    this.air = new Atmosphere(land, small);
    if (land.area.objects.some((o) => o.type === 'waterfall')) {
      this.falls = new Falls(land, paint.material, winter);
      this.root.add(this.falls.root);
    }
    if (land.room) {
      this.room = new Room(land, paint.material);
      this.root.add(this.room.root);
    }
    if (land.area.id === 'island') {
      this.railway = new Railway(land, paint.material, winter);
      this.root.add(this.railway.root);
      this.boat = new Mooring(paint.material);
      this.root.add(this.boat.root);
    }
    this.water = land.wet ? new Water(land, this.air.rain) : null;
    this.root.add(this.terrain.root, this.scenery.root, this.bridges.root, this.meadows.root, this.air.root);
    if (this.water) this.root.add(this.water.mesh);
    this.hiddenInWater.push(this.terrain.root, this.meadows.root, this.air.root);
  }
  dispose(): void {
    this.scenery.dispose();
    this.terrain.dispose();
    this.bridges.dispose();
    this.meadows.dispose();
    this.air.dispose();
    this.boat?.dispose();
    this.room?.dispose();
    this.railway?.dispose();
    this.falls?.dispose();
    this.water?.dispose();
    this.root.clear();
  }
}

export class Stage {
  private readonly hud: HTMLCanvasElement;
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly rig = new CameraRig();
  private readonly light: Lighting;
  private readonly finish: Finish | null;
  private readonly players = new Players();
  private readonly textures = new Surfaces();
  private readonly paint = new ScenicPaint(this.textures.foliage, this.textures.detail);
  private readonly rings = new Rings();
  private readonly pickups = new Collectables(this.paint.material);
  private readonly building = new Building();
  private readonly fishing = new Fishing(this.paint.material);
  private readonly plumes = new Plumes();
  private readonly stroke = new Stroke();
  private readonly signals = new Signals(this.paint.material);
  private readonly sparks = new Sparks();
  private readonly events: Ev[] = [];
  private readonly cues = new T.Group();
  private readonly observer: ResizeObserver;
  private readonly small = navigator.maxTouchPoints > 1 || navigator.hardwareConcurrency <= 4;
  private space?: Location;
  private time = 0;
  private readonly oldPosition: string;
  private readonly oldZ: string;

  constructor(hud: HTMLCanvasElement) {
    this.hud = hud;
    this.oldPosition = hud.style.position;
    this.oldZ = hud.style.zIndex;
    const renderer = (this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.AgXToneMapping;
    renderer.toneMappingExposure = 1.4;
    this.finish = !this.small && renderer.extensions.has('EXT_color_buffer_float') ? new Finish(4) : null;
    renderer.info.autoReset = false;
    const canvas = renderer.domElement;
    canvas.dataset.world = 'three';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'fixed', pointerEvents: 'none', zIndex: '0' });
    hud.style.position = 'relative';
    hud.style.zIndex = '1';
    hud.parentElement!.appendChild(canvas);
    this.fit();
    this.observer = new ResizeObserver(this.fit);
    this.observer.observe(hud);
    this.observer.observe(hud.parentElement!);
    this.light = new Lighting(this.scene, this.small);
    this.cues.add(
      this.pickups.root,
      this.plumes.mesh,
      this.stroke.root,
      this.rings.root,
      this.building.root,
      this.fishing.root,
      this.sparks.root,
      this.signals.root,
    );
    this.scene.add(this.players.root, this.cues);
    window.addEventListener('wheel', this.wheel, { passive: false });
    window.addEventListener('keydown', this.key);
  }

  private fit = (): void => {
    const rect = this.hud.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const style = this.renderer.domElement.style;
    style.width = rect.width + 'px';
    style.height = rect.height + 'px';
    style.left = rect.x + 'px';
    style.top = rect.y + 'px';
    const px = Math.round(Math.min(rect.width * devicePixelRatio, this.small ? 1280 : 1920) / 16);
    this.renderer.setSize(px * 16, px * 9, false);
  };
  private wheel = (e: WheelEvent): void => {
    if (e.ctrlKey || e.metaKey) return;
    this.rig.zoomBy(T.MathUtils.clamp(e.deltaY * 0.0015, -0.18, 0.18));
    e.preventDefault();
  };
  private key = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (e.key === '+' || e.key === '=') this.rig.zoomBy(-0.09);
    if (e.key === '-' || e.key === '_') this.rig.zoomBy(0.09);
    if (e.key === '0') this.rig.zoomBy(0);
  };
  get pixelHeight(): number {
    return this.rig.pixelHeight;
  }
  reset(): void {
    if (this.space) {
      this.scene.remove(this.space.root);
      this.space.dispose();
      this.space = undefined;
    }
    this.players.dispose();
    this.signals.clear();
    this.sparks.clear();
    this.stroke.clear();
    this.rig.reset();
  }
  event(g: Game, ev: Ev): void {
    if (ev.t === 'shake') this.rig.jolt(ev.amt);
    this.players.event(g, ev);
    if (ev.t === 'fx' || ev.t === 'reward' || ev.t === 'act') this.events.push(ev);
  }
  draw(g: Game, alpha: number, dt: number, reduced: boolean): void {
    const { c, s, rt } = g;
    const area = c.areas[rt.cut?.backdrop ? 'island' : s.area]!;
    const winter = !area.indoor && s.xmas;
    const width = accessibleWidth(g, area);
    if (
      !this.space ||
      this.space.land.area !== area ||
      this.space.winter !== winter ||
      this.space.land.width !== width
    ) {
      this.reset();
      this.space = new Location(new Land(area, width, c.railway), winter, this.textures, this.paint, this.small);
      this.space.hiddenInWater.push(this.cues);
      this.scene.add(this.space.root);
    }
    const { land, terrain, scenery, bridges, water, hiddenInWater } = this.space;
    this.time += dt;
    const rig = this.rig;
    rig.update(g, land, { x: mix(rt.px, s.x, alpha), z: mix(rt.py, s.y, alpha) }, dt, reduced);
    const { x, z } = rig.look;
    terrain.update(x, z, rig.radius);
    const changed = scenery.update(g, rig);
    if (changed && this.space.room) scenery.lights.push(...this.space.room.lights);
    this.space.boat?.update(this.time, reduced, scenery.lights, changed);
    this.space.meadows.update(x, z, rig.width);
    bridges.update(g, dt, reduced, x, z);
    this.space.falls?.update(x, z, this.time, reduced);
    this.space.railway?.update(g, x, z, rig.radius, alpha, dt, reduced);
    this.players.update(g, land, rig, alpha, dt, reduced, this.space.railway?.seatAt);
    this.rings.clear();
    for (const ev of this.events) {
      this.sparks.event(g, land, rig, ev, reduced);
      this.signals.event(g, land, rig, ev);
    }
    this.events.length = 0;
    const hero = this.players.at(0);
    this.stroke.update(g, hero, dt, reduced);
    this.sparks.update(hero, rig, dt);
    this.pickups.update(g, rig, land, this.rings, this.time, reduced);
    this.building.update(g, land, rig, this.rings, this.time, alpha, reduced);
    this.fishing.update(g, hero, this.rings, this.time, reduced);
    this.signals.update(g, land, rig, this.players, this.rings, this.time, alpha, dt, reduced);
    this.rings.show();
    this.light.update(g, land, rig, this.time, scenery.lights);
    this.plumes.update(scenery.chimneys, rig, this.time, this.light.level, winter, reduced);
    this.space.air.update(g, rig, this.time, this.light.level, reduced);
    this.paint.glow.value = 0.53 + 1.95 * this.light.level;
    this.paint.time.value = this.time;
    this.paint.wet.value = this.space.air.rain.value;
    this.paint.breeze.value = reduced ? 0 : 1;
    this.paint.focus.value.set(s.x, land.height(s.x, s.y) + 0.97, s.y, 1).applyMatrix4(rig.camera.matrixWorldInverse);
    this.paint.focus.value.w = rt.cut?.backdrop || rt.train ? 0 : 1;
    // Open small sightlines to nearby enemies and speakers as well. No
    // scene object is removed, so it keeps casting shadows and reappears
    // immediately after they step out from behind it.
    const slots = this.paint.companions.value;
    let count = 0;
    const include = (k: number, r: number) => {
      const p = this.players.at(k)?.position;
      if (!p || count === slots.length) return;
      const centre = slots[count++]!;
      centre.set(p.x, p.y + this.players.height(k) * 0.53, p.z, 1).applyMatrix4(rig.camera.matrixWorldInverse);
      centre.w = r;
    };
    if (!rt.cut?.backdrop && !rt.train) {
      for (const m of rt.mobs) if (!m.doze && !m.calm && Math.hypot(m.x - s.x, m.y - s.y) < 9) include(m.k, 0.87);
      for (const n of rt.npcs) if (n.id === rt.talk?.who || n.mark === 2) include(n.k, 0.92);
    }
    this.paint.companionCount.value = count;
    this.renderer.info.reset();
    if (water) {
      water.update(x, z, rig.width, this.time, this.light.level);
      water.reflect(this.renderer, this.scene, rig.camera, hiddenInWater, this.small ? 1 : 2);
    }
    if (this.finish) this.finish.render(this.renderer, this.scene, rig.camera, this.light.level, reduced);
    else this.renderer.render(this.scene, rig.camera);
  }
  project(x: number, z: number): Pt {
    x += this.rig.offsetX;
    z += this.rig.offsetZ;
    return this.rig.project(x, z, this.space?.land.height(x, z) ?? 0);
  }
  counts(): { actors: number; things: number; fx: number } {
    return {
      actors: this.players.visible,
      things: this.space?.scenery.visible ?? 0,
      fx: (this.space?.air.count ?? 0) + this.sparks.count + this.rings.root.count,
    };
  }
  dispose(): void {
    this.observer.disconnect();
    window.removeEventListener('wheel', this.wheel);
    window.removeEventListener('keydown', this.key);
    this.reset();
    this.rings.dispose();
    this.building.dispose();
    this.pickups.dispose();
    this.fishing.dispose();
    this.signals.dispose();
    this.sparks.dispose();
    this.stroke.dispose();
    this.plumes.dispose();
    this.light.dispose();
    this.paint.dispose();
    this.textures.dispose();
    this.scene.clear();
    this.finish?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.hud.style.position = this.oldPosition;
    this.hud.style.zIndex = this.oldZ;
  }
}
