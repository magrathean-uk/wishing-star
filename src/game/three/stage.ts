// The world shares a fitted viewport with the book cover and hero picker.
import { Horizon } from './horizon.ts';
import { HouseView } from './houseView.ts';
import { Arcade } from './arcade/index.ts';
import { TreeConcert } from './show/stage.ts';
import { PointControl } from './pointer.ts';
import { Preload, Residents } from './preload.ts';
import { Figures } from './figures.ts';
import { Cameo } from './cameo.ts';
import type { SceneQuality } from './quality.ts';
import type { Screen } from './screen.ts';
import * as T from 'three';
import type { AreaDef, Ev, Game, Pt } from '../../core/types.ts';
import { Collectables } from './collect.ts';
import { Beacon } from './beacon.ts';
import { Building } from './building.ts';
import { Fishing } from './fishing.ts';
import { Rings } from './rings.ts';
import type { Gathering } from './gathering.ts';
import { Playground } from './playground.ts';
import { Keepsakes, Portraits } from './portraits.ts';
import { Plumes } from './plumes.ts';
import { Stroke } from './stroke.ts';
import { Signals } from './signals.ts';
import { Sparks } from './sparks.ts';
import { Railway } from './railway.ts';
import { Underground } from './underground.ts';
import { Court } from './court.ts';
import { Room } from './room.ts';
import { Mooring } from './boat.ts';
import { Atmosphere } from './atmosphere.ts';
import { Players } from './actors.ts';
import { Bridges } from './bridges.ts';
import { type Occluder, type Subject, Veils } from './veil.ts';
import { CameraRig, type Framing } from './camera.ts';
import { accessibleWidth, Land, mix } from './land.ts';
import { footing } from '../world/footing.ts';
import { Tracks } from './prints.ts';
import { Starlight } from './starlight.ts';
import { Lighting } from './lighting.ts';
import { Scenery } from './scenery.ts';
import { ScenicPaint } from './sculpt.ts';
import { type Surfaces, Terrain } from './terrain.ts';
import { Meadows } from './wild.ts';
import { Falls } from './falls.ts';
import { behind } from './follow.ts';
import { approaching, hasWarmBudget, type RoomJob, RoomWork } from './streaming.ts';
import { type Finish, type TabletFinish, linkNext } from './finish.ts';
import { Wildlife } from './wildlife.ts';
import { Celebration, gardenCue, type RocketSound } from './celebration.ts';
import { shadowDue, Water } from './water.ts';
import { useMatteLighting } from './matte.ts';

class Location {
  readonly work = new RoomWork();
  readonly residents = new Residents();
  readonly programs: T.WebGLProgram[] = [];
  readonly buffers: T.BufferGeometry[] = [];
  exterior?: T.PerspectiveCamera;
  readonly root = new T.Group();
  readonly land: Land;
  readonly winter: boolean;
  readonly scenery: Scenery;
  readonly play: Playground;
  readonly terrain: Terrain;
  readonly water: Water | null;
  readonly bridges: Bridges;
  readonly meadows: Meadows;
  readonly air: Atmosphere;
  readonly boat?: Mooring;
  readonly beacon?: Beacon;
  readonly wildlife?: Wildlife;
  readonly room?: Room;
  readonly court?: Court;
  readonly keepsakes?: Keepsakes;
  readonly underground?: Underground;
  readonly falls?: Falls;
  readonly railway?: Railway;
  readonly hiddenInWater: T.Object3D[] = [];
  constructor(
    land: Land,
    winter: boolean,
    textures: Surfaces,
    paint: ScenicPaint,
    small: boolean,
    xmas: boolean,
    constrained: boolean,
  ) {
    this.land = land;
    this.winter = winter;
    this.scenery = new Scenery(land, paint, winter, small);
    this.play = new Playground(paint.material);
    this.root.add(this.play.root);
    this.air = new Atmosphere(land, small);
    this.water = land.wet
      ? new Water(land, this.air.rain, textures.wilds, small ? this.scenery : undefined, constrained)
      : null;
    this.terrain = new Terrain(land, textures, winter, this.water?.roads, constrained, small, paint.quality?.fastLight);
    this.meadows = new Meadows(land, paint, winter);
    this.bridges = new Bridges(land, paint, winter);
    if (land.area.objects.some((o) => o.type === 'waterfall')) {
      this.falls = new Falls(land, paint.material, winter, small);
      this.root.add(this.falls.root);
    }
    if (land.rock) {
      this.underground = new Underground(land, paint.material, this.work);
      this.root.add(this.underground.root);
    }
    if (land.room) {
      this.court = new Court(land, textures, xmas, small, this.air.root, this.work);
      this.room = new Room(land, paint.material, this.work);
      this.root.add(this.room.root);
    }
    if (land.area.id === 'cottage') {
      this.keepsakes = new Keepsakes(paint.material);
      this.root.add(this.keepsakes.root);
    }
    if (land.area.id === 'island') {
      this.railway = new Railway(land, paint, winter);
      this.root.add(this.railway.root);
      this.wildlife = new Wildlife(land, paint);
      this.root.add(this.wildlife.root);
      this.boat = new Mooring(paint.material);
      this.root.add(this.boat.root);
    }
    if (land.area.id === 'island' || land.area.id === 'lamp_in') {
      this.beacon = new Beacon(land);
      this.root.add(this.beacon.root);
    }
    this.root.add(this.terrain.root, this.scenery.root, this.bridges.root, this.meadows.root);
    if (!this.court) this.root.add(this.air.root);
    if (this.water) this.root.add(this.water.mesh);
    this.hiddenInWater.push(this.terrain.root, this.meadows.root, this.air.root);
  }
  matches(area: AreaDef, width: number, winter: boolean, xmas: boolean): boolean {
    return (
      this.land.area === area &&
      this.land.width === width &&
      this.winter === winter &&
      (!this.court || this.court.winter === xmas)
    );
  }
  dispose(): void {
    this.work.clear();
    this.residents.dispose();
    this.buffers.length = 0;
    this.programs.length = 0;
    this.exterior = undefined;
    this.scenery.dispose();
    this.play.dispose();
    this.terrain.dispose();
    this.bridges.dispose();
    this.meadows.dispose();
    this.air.dispose();
    this.wildlife?.dispose();
    this.beacon?.dispose();
    this.boat?.dispose();
    this.court?.dispose();
    this.room?.dispose();
    this.keepsakes?.dispose();
    this.underground?.dispose();
    this.railway?.dispose();
    this.falls?.dispose();
    this.water?.dispose();
    this.root.clear();
  }
}

export class Stage {
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  readonly rig = new CameraRig();
  private readonly horizon = new Horizon();
  private readonly light: Lighting;
  private readonly finish: Finish | null;
  private readonly tabletFinish: TabletFinish | null;
  private readonly players = new Players();
  private readonly textures: Surfaces;
  private readonly paint: ScenicPaint;
  private readonly rings = new Rings();
  private party?: Celebration;
  private garden?: Celebration;
  rocketSound?: RocketSound;
  private readonly star = new Starlight();
  private readonly snow = new Tracks();
  private readonly sand = new Tracks(false);
  private readonly pickups: Collectables;
  private readonly building = new Building();
  private readonly fishing: Fishing;
  private readonly plumes = new Plumes();
  private readonly stroke = new Stroke();
  private readonly signals: Signals;
  readonly arcade: Arcade;
  private concert?: TreeConcert;
  private waitingConcert?: TreeConcert;
  private ticket = false;
  private warmStep = 0;
  readonly offerConcert = () => {
    this.ticket = true;
    this.warmStep = 0;
  };
  readonly photos: Portraits;
  readonly figures: Figures;
  readonly pointer = new PointControl();
  readonly cameo = new Cameo();
  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }
  /** Goes up whenever anything is drawn with the renderer, also a figure or a portrait for a menu. */
  get strokes(): number {
    return this.renderer.info.render.frame;
  }
  readonly renderSpeaker = (): void => this.cameo.draw(this.renderer);
  private readonly sparks = new Sparks();
  private readonly events: Ev[] = [];
  private readonly cues = new T.Group();
  private readonly small: boolean;
  private readonly constrained: boolean;
  private readonly quality: SceneQuality;
  private space?: Location;
  private game?: Game;
  private time = 0;
  private lastShadow = -1;
  private readonly houseView: HouseView;
  private houseTime = 0;
  private readonly veils: Veils;
  private readonly occluders: Occluder[] = [];
  private readonly spot = new T.Vector3();
  private readonly subjects: Subject[] = [];
  /** which thing on the map a companion opening belongs to, if it is one */
  private readonly own: Subject['self'][] = [];
  private readonly guests?: Gathering;
  constructor(screen: Screen, guests?: Gathering) {
    this.guests = guests;
    this.rig.configure(new URLSearchParams(window.location.search).get('camera'));
    if (guests) this.scene.add(guests.root);
    this.renderer = screen.renderer;
    this.figures = new Figures(this.renderer, screen.textures.foliage);
    this.finish = screen.finish;
    this.tabletFinish = screen.tabletFinish;
    this.small = screen.small;
    if (this.small && !guests) this.preload = new Preload();
    this.constrained = screen.constrained;
    this.veils = new Veils(this.constrained);
    this.quality = screen.quality;
    if (this.constrained) {
      this.rig.follow.lens.far = 20.5;
      this.rig.follow.lens.updateProjectionMatrix();
    }
    this.textures = screen.textures;
    this.paint = new ScenicPaint(
      this.textures.foliage,
      this.textures.detail,
      this.textures.hedge,
      this.constrained,
      this.quality,
    );
    this.houseView = new HouseView(this.paint.hiddenHouse.value);
    if (this.small && this.tabletFinish) this.paint.useClipPlanes(this.renderer.getContext());
    for (const surface of [
      this.paint.material,
      this.paint.solid,
      this.paint.fringe,
      this.paint.shell,
      this.paint.foliage,
    ])
      useMatteLighting(surface, this.constrained ? undefined : this.quality.fastLight);
    this.arcade = new Arcade({
      adventure: () => this.rig.adventure,
      paint: this.paint,
      textures: this.textures,
      small: this.small,
    });
    this.photos = new Portraits(this.renderer, this.paint);
    this.pickups = new Collectables(this.paint.material);
    this.fishing = new Fishing(this.paint.material);
    this.signals = new Signals(this.paint.material);
    this.light = new Lighting(this.scene, this.small, this.constrained);
    this.cues.add(
      this.snow.root,
      this.sand.root,
      this.star.root,
      this.pickups.root,
      this.plumes.mesh,
      this.stroke.root,
      this.rings.root,
      this.building.root,
      this.fishing.root,
      this.sparks.root,
      this.signals.root,
    );
    this.scene.add(this.players.root, this.cues, this.horizon.mesh);
    window.addEventListener('wheel', this.wheel, { passive: false });
    window.addEventListener('keydown', this.key);
  }

  // A zoom is kept, so take it only while the player looks at the world and
  // sees it move. Behind a menu, a talk or a card it would surprise her later.
  // The chase camera holds its own distance on the train.
  private get zoomOpen(): boolean {
    const rt = this.game?.rt;
    if (!rt) return true;
    if (rt.paused || rt.talk || rt.card || rt.cut || rt.mini || rt.look) return false;
    return !(this.rig.following && rt.train);
  }
  private wheel = (e: WheelEvent): void => {
    if (e.ctrlKey || e.metaKey) return;
    if (this.zoomOpen) this.rig.zoomBy(T.MathUtils.clamp(e.deltaY * 0.0015, -0.18, 0.18));
    e.preventDefault();
  };
  private key = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement || !this.zoomOpen) return;
    if (e.key === '+' || e.key === '=') this.rig.zoomBy(-0.09);
    if (e.key === '-' || e.key === '_') this.rig.zoomBy(0.09);
    if (e.key === '0') this.rig.zoomBy(0);
  };
  get pixelHeight(): number {
    return this.rig.pixelHeight;
  }
  // At most one detached location. The telescope and a trip indoors
  // can both reuse the island, including its uploaded terrain and trees.
  private behindGlass?: Location;
  private doorway?: Location;
  private lastApproach = 0;
  private compiled = false;
  private readonly preload?: Preload;
  private actorPrograms?: T.Mesh<T.PlaneGeometry, T.Material[]>;

  private prepare(model: T.Object3D): void {
    if (this.tabletFinish) this.tabletFinish.prepare(this.renderer, model, this.rig.camera, this.scene);
    else this.renderer.compile(model, this.rig.camera, this.scene);
  }

  // Queue the exact program variants while the first frame loads. On
  // integrated graphics a first glimpse of the falls can otherwise block
  // input for hundreds of milliseconds. Never add these models to the scene.
  private prepareEffects(space: Location): void {
    if (!this.small || !this.renderer.extensions.has('KHR_parallel_shader_compile')) return;
    if (!this.actorPrograms) {
      // Keep the normal and foreground fade variants of both cast finishes
      // alive across doors. A metal tool can fade before it is first seen.
      this.actorPrograms = new T.Mesh(new T.PlaneGeometry(), [
        new T.MeshStandardMaterial({ vertexColors: true }),
        new T.MeshStandardMaterial({ vertexColors: true, transparent: true }),
        new T.MeshPhongMaterial({ vertexColors: true }),
        new T.MeshPhongMaterial({ vertexColors: true, transparent: true }),
      ]);
      this.prepare(this.actorPrograms);
      this.prepare(this.signals.flights.root);
      this.prepare(this.plumes.mesh);
    }
    // The first post in front of the hero must not wait for a new program.
    this.prepare(space.bridges.root);
    if (space.falls) this.prepare(space.falls.water);
  }
  private makeLocation(g: Game, area: AreaDef, width: number, winter: boolean) {
    const next = new Location(
      new Land(area, width, g.c.railway),
      winter,
      this.textures,
      this.paint,
      this.small,
      g.s.xmas,
      this.constrained,
    );
    next.hiddenInWater.push(this.cues);
    return next;
  }
  // The island is parked, with no ticking clocks or simulation. Seed the
  // view in the direction of the exit, then upload nearby track and ground
  // that the camera may never have seen on the way in.
  private *returnView(g: Game, room: AreaDef, island: Location, preload: Preload): RoomJob {
    const exit = room.doors.find((d) => d.to === island.land.area.id);
    if (!exit) return;
    const count = island.scenery.reserve(
      g,
      {
        x: exit.tx + 0.5,
        z: exit.ty + 0.5,
        y: 1.2,
        yaw: (behind[exit.dir] * 180) / Math.PI,
        pitch: 14,
        width: 16,
        distance: 5.25,
      },
      this.quality.detailDistance,
    );
    yield;
    // Cap speculative work even in the busiest village.
    for (let i = 0; i < Math.min(32, count); i++) {
      const geometry = island.scenery.warm();
      if (geometry) preload.upload(this.renderer, geometry);
      yield;
    }
    yield* preload.shapes(this.renderer, island.terrain.root);
    if (island.railway) yield* preload.shapes(this.renderer, island.railway.root);
    yield* preload.shapes(this.renderer, island.meadows.root);
    yield* preload.shapes(this.renderer, island.scenery.root);
  }
  // Keep one unmounted room on approach. Do the geometry and the graphics
  // driver work on separate spare frames. No visitors, simulation or save.
  private prepareDoor(g: Game): boolean {
    if (
      !this.small ||
      this.guests ||
      this.behindGlass ||
      !this.rig.following ||
      g.rt.mode !== 'play' ||
      g.rt.train ||
      g.rt.fun
    )
      return false;
    const door = approaching(g, this.doorway?.land.area.id);
    if (!door) {
      // Taking a few steps back at the bridge used to rebuild the same
      // furnished room on each pass. Still keep at most one spare room.
      if (this.doorway && this.time - this.lastApproach > 3) {
        this.doorway.dispose();
        this.doorway = undefined;
      }
      return false;
    }
    this.lastApproach = this.time;
    const area = g.c.areas[door.to]!;
    const width = accessibleWidth(g, area);
    if (!this.doorway?.matches(area, width, false, g.s.xmas)) {
      this.doorway?.dispose();
      this.doorway = this.makeLocation(g, area, width, false);
      if (this.doorway.keepsakes) this.doorway.work.add(this.doorway.keepsakes.prepare(g, this.photos, this.preload));
      if (this.preload) {
        this.doorway.work.add(this.doorway.residents.prepare(g, area, this.renderer, this.preload));
        this.doorway.work.add(this.doorway.scenery.furnish(g));
      }
      this.compiled = false;
      return true;
    }
    if (this.compiled) {
      const room = this.doorway;
      if (linkNext(this.renderer, room.programs)) return true;
      // Batch small props, with one large shape at most per frame.
      if (room.buffers.length && this.preload) {
        const until = performance.now() + 2;
        let vertices = 0;
        do {
          const geometry = room.buffers.pop()!;
          this.preload.upload(this.renderer, geometry);
          vertices += geometry.getAttribute('position').count;
        } while (room.buffers.length && vertices < 13000 && performance.now() < until);
        return true;
      }
      if (room.exterior && room.court && !room.programs.length) {
        room.court.view(this.renderer, room.exterior, g, this.time, true);
        room.exterior = undefined;
        return true;
      }
      return false;
    }
    if (!this.doorway.work.ready) {
      this.doorway.work.advance(3);
      return true;
    }
    this.compiled = true;
    this.doorway.terrain.update(door.tx + 0.5, door.ty + 0.5, 6);
    const geometries = new Set<T.BufferGeometry>();
    this.doorway.root.traverse((o) => {
      if (o instanceof T.Mesh && o.geometry.attributes.position?.count > 0) geometries.add(o.geometry);
    });
    const size = (b: T.BufferGeometry) => b.getAttribute('position').count;
    this.doorway.buffers.push(...[...geometries].sort((a, b) => size(a) - size(b)));
    if (this.renderer.extensions.has('KHR_parallel_shader_compile')) {
      const before = new Set(this.renderer.info.programs);
      this.prepare(this.doorway.root);
      if (this.doorway.court) {
        const lens = new T.PerspectiveCamera(58, 16 / 9, 0.1, 110);
        lens.position.set(door.tx + 0.5, 3.4, door.ty + 5);
        lens.lookAt(door.tx + 0.5, 1.1, door.ty - 1);
        lens.updateMatrixWorld();
        this.doorway.exterior = lens;
        this.doorway.court.prepare(this.renderer, lens);
      }
      // A torch can be awarded as the player crosses the threshold.
      if (this.doorway.land.rock) this.prepare(this.players.lamp().root);
      for (const shader of this.renderer.info.programs ?? []) {
        if (!before.has(shader)) this.doorway.programs.push(shader);
      }
    }
    return true;
  }
  private location(g: Game, area: AreaDef): Location {
    const { s, rt } = g;
    const winter = !area.indoor && s.xmas;
    const width = accessibleWidth(g, area);
    const current = this.space;
    if (current?.matches(area, width, winter, s.xmas)) return current;

    const other = this.behindGlass;
    const through = !!rt.look && current?.land.area.id === s.area && current.land.area.indoor;
    const back = !rt.look && !rt.cut?.backdrop && current?.land.area.id === 'island' && other?.land.area === area;
    const walking = this.small && !this.guests && !rt.look && !rt.cut?.backdrop;
    const inside = walking && current?.land.area.id === 'island' && area.indoor;
    const outside =
      walking && current?.land.area.indoor && area.id === 'island' && other?.matches(area, width, winter, s.xmas);
    let next: Location | undefined;
    if (this.doorway?.matches(area, width, winter, s.xmas)) {
      next = this.doorway;
      this.doorway = undefined;
    }
    if (current && (through || back || inside || outside)) {
      this.scene.remove(current.root);
      this.doorway?.dispose();
      this.doorway = undefined;
      if (!next && other?.matches(area, width, winter, s.xmas)) next = other;
      else other?.dispose();
      if (inside || outside) current.scenery.suspend();
      if (inside && this.preload) current.work.add(this.returnView(g, area, current, this.preload));
      // The telescope can also resume the island halfway through a preview.
      if (next?.land.area.id === 'island') next.work.clear();
      if (outside) {
        // Stepping straight back through this door should be as cheap
        // as leaving. The normal approach distance retires the room.
        this.behindGlass = undefined;
        this.doorway = current;
        this.compiled = true;
        this.lastApproach = this.time;
      } else {
        this.behindGlass = current;
      }
      this.clearActors(!through && !back && !rt.cut ? g : undefined);
    } else {
      this.reset(current && !this.guests && !rt.look && !rt.cut ? g : undefined);
    }
    next ??= this.makeLocation(g, area, width, winter);
    // A direct visit or a fast crossing may arrive before the last
    // spare frame. Never show a half-built interior.
    next.work.advance();
    next.programs.length = 0;
    next.buffers.length = 0;
    next.exterior = undefined;
    this.scene.add(next.root);
    return next;
  }
  reset(arriving?: Game): void {
    this.doorway?.dispose();
    this.doorway = undefined;
    this.behindGlass?.dispose();
    this.behindGlass = undefined;
    if (this.space) {
      this.scene.remove(this.space.root);
      this.space.dispose();
      this.space = undefined;
    }
    this.clearActors(arriving);
  }
  private clearActors(arriving?: Game): void {
    this.ticket = false;
    this.waitingConcert?.dispose();
    this.waitingConcert = undefined;
    this.concert?.dispose();
    this.concert = undefined;
    this.arcade.dispose();
    this.players.reset(arriving);
    this.signals.clear();
    this.sparks.clear();
    this.stroke.clear();
    this.snow.clear();
    this.sand.clear();
    this.star.clear();
    this.party?.dispose();
    this.party = undefined;
    this.garden?.dispose();
    this.garden = undefined;
    this.rig.reset();
  }
  bossPin(g: Game): Pt | null {
    const { crest } = this.signals;
    const target = g.rt.target;
    if (!crest.pin || !target || !g.rt.targetUp || target.area !== g.s.area) return null;
    const m = g.rt.mobs.find((m) => m.k === crest.key && !m.gone);
    return m && Math.hypot(target.x + 0.5 - m.x, target.y + 0.5 - m.y) < 0.25 ? crest.pin : null;
  }
  event(g: Game, ev: Ev): void {
    if (ev.t === 'shake') this.rig.jolt(ev.amt);
    if (ev.t === 'act' && ev.kind === 'defeat') this.rig.jolt(3);
    if (ev.t === 'reward' && ev.kind === 'quest') this.rig.jolt(4);
    if (ev.t === 'reward' && ev.kind === 'shard') this.rig.jolt(9);
    this.players.event(g, ev);
    if (
      ev.t === 'fx' ||
      ev.t === 'reward' ||
      ev.t === 'act' ||
      (ev.t === 'open' && ev.ui === 'chest') ||
      (ev.t === 'sfx' && (ev.id === 'smelt' || ev.id === 'craft'))
    )
      this.events.push(ev);
  }
  // The photo camera can pan, change pitch and turn a full circle. Refresh
  // the static instance lists without ticking actors or any gameplay clocks.
  private viewScenery(g: Game, dt: number, reduced: boolean, photo = false): boolean {
    const { terrain, scenery, bridges, room, underground, boat, meadows, falls } = this.space!;
    const rig = this.rig;
    const { x, z } = rig.look;
    terrain.update(x, z, rig.radius, !!g.s.flags.king_friend);
    const range = photo ? Infinity : rig.following ? this.quality.detailDistance : 0;
    const changed = scenery.update(g, rig, this.guests?.separate, range);
    if (changed && room) scenery.lights.push(...room.lights);
    if (changed && underground) scenery.lights.push(...underground.lights);
    boat?.update(this.time, reduced, scenery.lights, changed);
    meadows.update(x, z, rig.width, rig.following && !photo ? rig.camera.position : undefined, photo);
    bridges.update(g, dt, reduced, x, z);
    falls?.update(x, z, this.time, reduced, rig.radius);
    return changed;
  }
  draw(g: Game, alpha: number, dt: number, reduced: boolean): void {
    const started = performance.now();
    this.game = g;
    const { c, s, rt } = g;
    this.quality.scene = 'other';
    if (rt.cut?.concert) {
      this.quality.scene = 'concert';
      this.concert ??= this.waitingConcert ?? new TreeConcert(g);
      this.waitingConcert = undefined;
      this.ticket = false;
      this.concert.draw(
        this.renderer,
        this.tabletFinish,
        rt.cut.concert,
        rt.paused ? 0 : alpha,
        reduced,
        this.quality.concertSamples,
      );
      this.events.length = 0;
      return;
    }
    if (this.concert) {
      this.concert.dispose();
      this.concert = undefined;
      this.lastShadow = -1;
      this.rig.reset();
    }
    if (this.ticket && !rt.paused && rt.cut?.id !== 'encore') this.ticket = false;
    if (
      this.ticket ||
      (rt.concertEnabled &&
        rt.cut?.id === 'finale' &&
        c.cutscenes.finale?.acts.some((act, i) => i >= rt.cut!.i && act.a === 'concert'))
    ) {
      if (!this.ticket || this.warmStep++ >= 5) {
        this.waitingConcert ??= new TreeConcert(g);
        this.waitingConcert.warm(this.renderer, this.tabletFinish);
      }
    } else if (this.waitingConcert) {
      this.waitingConcert.dispose();
      this.waitingConcert = undefined;
    }
    // A game has its own scene. The next frame of the island decides about its ghosts again.
    this.paint.whole.value = false;
    this.paint.veilCount.value = 0;
    if (this.arcade.display(g, this.renderer, this.finish, dt, alpha, reduced)) {
      this.quality.scene = 'arcade';
      this.events.length = 0;
      return;
    }
    this.quality.scene = 'world';
    // While looking through a telescope use the real outdoor scene. No
    // player, area or fog-of-war state is changed by the distant camera.
    const area = c.areas[rt.look || rt.cut?.backdrop ? 'island' : s.area]!;
    this.players.root.visible = !rt.look;
    this.cues.visible = !rt.look;
    const next = this.location(g, area);
    const entering = next !== this.space;
    if (entering) this.lastShadow = -1;
    this.space = next;
    const { land, scenery, winter } = this.space;
    this.time += dt;
    const rig = this.rig;
    if (rt.cut?.id !== 'finale') for (const ev of this.events) this.star.event(ev, s.shards);
    this.star.tick(dt, reduced);
    if (this.garden?.finished || (this.garden && rt.cut)) {
      this.garden.dispose();
      this.garden = undefined;
    }
    if (!this.garden && this.events.some((e) => gardenCue(g, e))) {
      const at = area.places.king_garden;
      if (at) {
        this.garden = Celebration.garden(at.x + 0.5, at.y + 0.5);
        this.cues.add(this.garden.root);
      }
    }
    const centre = area.places.king_garden;
    rig.gardenLift =
      this.garden && centre ? this.garden.headroom(Math.hypot(s.x - centre.x - 0.5, s.y - centre.y - 0.5)) : 0;
    const focus = { x: mix(rt.px, s.x, alpha), z: mix(rt.py, s.y, alpha), balloon: this.guests?.ball };
    // Place the train exactly once. Both the passenger and the chase camera
    // use the rendered seat through bends, reversing and early stops.
    const riding = rig.adventure && rt.train ? this.space.railway : undefined;
    if (riding) riding.update(g, focus.x, focus.z, 26, alpha, dt, reduced);
    const seat = riding?.seatAt('hero', 0);
    rig.update(
      g,
      land,
      seat ? { x: seat.x, z: seat.z, carriage: seat.yaw } : focus,
      dt,
      reduced,
      this.star.focus,
      alpha,
    );
    const celebrating = rig.party.active || !!rt.cut?.backdrop;
    if (celebrating && !this.party) {
      this.party = new Celebration(land);
      this.cues.add(this.party.root);
      this.star.clear();
    } else if (!celebrating && this.party) {
      this.party.dispose();
      this.party = undefined;
    }
    const { x, z } = rig.look;
    this.space.keepsakes?.update(g, this.photos);
    for (const ev of this.events) {
      scenery.impacts.hit(g, ev, reduced);
      const pulse = scenery.chests.event(g, land, ev, reduced);
      if (pulse) this.sparks.event(g, land, rig, pulse, reduced);
    }
    scenery.chests.update(dt, reduced);
    const changed = this.viewScenery(g, dt, reduced);
    scenery.impacts.update(dt, reduced);
    this.space.underground?.update(this.time, reduced, rig.following);
    this.space.room?.update(g, this.time, reduced);
    if (!this.guests) this.space.play.update(g, land, alpha, reduced);
    if (this.space.railway) {
      if (celebrating || rig.scene.frame) this.space.railway.root.visible = false;
      else if (!riding) this.space.railway.update(g, x, z, rig.radius, alpha, dt, reduced);
    }
    this.rings.clear();
    scenery.friends.draw(s.x, s.y, this.time, reduced, this.rings);
    if (this.guests) this.guests.update(g, land, rig, this.paint.material, this.rings, alpha, dt, reduced);
    else this.players.update(g, land, rig, alpha, dt, reduced, this.rings, this.space.railway?.seatAt);
    for (const ev of this.events) {
      if (rig.party.active && this.party?.event(ev)) continue;
      this.sparks.event(g, land, rig, ev, reduced);
      this.signals.event(g, land, rig, ev);
    }
    const pixels = this.renderer.domElement.width / rig.width;
    if (rig.party.active) this.party?.update(dt, rig.party, reduced, pixels);
    this.garden?.update(dt, undefined, reduced, pixels, this.rocketSound);
    this.events.length = 0;
    const hero = this.guests?.hero ?? this.players.at(0);
    const surface =
      hero && rt.mode === 'play' && rt.clip === 'walk' && !rt.fun && !rt.train && !land.area.indoor && !reduced
        ? footing(rt.under, winter)
        : '';
    const feet = hero?.position ?? rig.look;
    this.snow.walk(this.time, feet.x, feet.y, feet.z, 0.88, surface === 'snow');
    this.sand.walk(this.time, feet.x, feet.y, feet.z, 0.86, surface === 'sand' || surface === 'mud');
    this.star.pose(rig.camera, feet.x, feet.y, feet.z, this.players.height(0));
    this.stroke.update(g, hero, dt, reduced);
    this.sparks.update(hero, rig, dt);
    this.pickups.update(g, rig, land, this.rings, this.time, reduced);
    this.building.update(g, land, rig, this.rings, this.time, alpha, reduced);
    this.fishing.update(g, hero, this.rings, this.time, reduced);
    if (!this.guests) this.signals.update(g, land, rig, this.players, this.rings, this.time, alpha, dt, reduced);
    this.light.update(
      g,
      land,
      rig,
      this.time,
      scenery.lights,
      this.party?.warmth ?? Math.max(this.star.warmth, (this.garden?.warmth ?? 0) * 0.77),
      reduced,
      this.signals.crest.light,
      this.players.flame,
    );
    this.plumes.update(scenery.chimneys, rig, this.time, this.light.level, winter, reduced);
    this.space.air.update(g, rig, this.time, this.light.level, reduced);
    this.space.beacon?.update(g, rig, this.time, this.light.level, this.light.rain, reduced);
    this.space.wildlife?.update(g, rig, this.rings, dt, this.light.level, this.light.rain, reduced);
    this.pointer.show(g, land, this.rings, reduced);
    this.rings.show();
    this.paint.glow.value = 0.53 + 1.95 * this.light.level;
    this.paint.time.value = this.time;
    this.paint.wet.value = land.room ? 0 : this.space.air.rain.value;
    this.paint.breeze.value = reduced ? 0 : 1;
    if (entering) this.prepareEffects(next);
    this.render(g, reduced);
    // Leave time for the HUD, the GPU and input. A 30 Hz display has
    // spare CPU time too, even though every delivered frame takes 33 ms.
    if (!changed && hasWarmBudget(dt, performance.now() - started)) {
      if (this.behindGlass && !this.behindGlass.work.ready) this.behindGlass.work.advance(2);
      else if (!this.prepareDoor(g)) {
        const geometry = scenery.warm() ?? next.terrain.warm();
        if (geometry && this.preload) this.preload.upload(this.renderer, geometry);
      }
    }
  }
  // Reproject the last live frame. The simulation, animation mixers,
  // particle emitters and water clock all stay frozen while composing.
  frame(): Framing {
    return this.rig.following ? { ...this.rig.framing, distance: undefined, pitch: 26, width: 11.5 } : this.rig.framing;
  }
  subject(): Framing {
    const model = this.players.at(0);
    if (!model) return this.frame();
    const h = this.players.height(0),
      feet = model.position;
    return {
      x: feet.x,
      z: feet.z,
      y: feet.y + h * 0.555,
      yaw: T.MathUtils.radToDeg(model.rotation.y) - 16,
      width: T.MathUtils.clamp(h * 3.1, 3.68, 7.4),
      pitch: this.space?.land.area.indoor ? 31 : 23,
    };
  }
  still(g: Game, pose: Framing, reduced: boolean, save = false): HTMLCanvasElement {
    const before = this.rig.framing;
    const canvas = this.renderer.domElement;
    const { width, height } = canvas;
    const hidden = this.paint.hiddenHouse.value.clone();
    try {
      if (save && width !== 1920) this.renderer.setSize(1920, 1080, false);
      this.rig.pose(pose);
      this.players.clearFades();
      this.viewScenery(g, 0, reduced, true);
      this.signals.captions.visible = false;
      this.rings.hideMarks.value = true;
      this.render(g, reduced, true);
      if (!save) return canvas;
      // The renderer normally discards its colour buffer on presentation.
      // Copy synchronously before restoring the live dimensions.
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d')!.drawImage(canvas, 0, 0);
      return copy;
    } finally {
      this.rig.pose(before);
      // The photo shows every house. The live view goes on with the one that was faded out.
      this.paint.hiddenHouse.value.copy(hidden);
      this.signals.captions.visible = true;
      this.rings.hideMarks.value = false;
      if (save && width !== 1920) this.renderer.setSize(width, height, false);
    }
  }
  /**
   * Behind the hero, whatever hides her or somebody she deals with becomes a ghost as a whole. The overhead view keeps
   * its openings in trees and roofs, and asks only for the posts of the bridges. A photograph shows everything.
   */
  private veil(rig: CameraRig, s: Game['s'], photo: boolean, dt: number, instant: boolean, count: number): void {
    const { paint, subjects, occluders } = this;
    const { scenery, bridges, land } = this.space!;
    const following = rig.following && !photo;
    paint.whole.value = following;
    subjects.length = occluders.length = 0;
    if (!photo && paint.focus.value.w > 0) {
      const at = (this.guests?.hero ?? this.players.at(0))?.position;
      const height = this.players.height(0);
      const x = at?.x ?? s.x,
        z = at?.z ?? s.y;
      subjects.push({
        x,
        y: (at?.y ?? land.height(s.x, s.y)) + height * 0.52,
        z,
        wide: 0.2,
        high: height * 0.4,
      });
      bridges.occluders(x, z, occluders);
      if (following) {
        // A house that houseView hides stays in the list, or it would flash up solid as it changes hands.
        for (const o of scenery.occluders) occluders.push(o);
        for (let i = 0; i < count; i++) {
          const q = paint.companions.value[i]!;
          this.spot.set(q.x, q.y, q.z).applyMatrix4(rig.camera.matrixWorld);
          subjects.push({
            x: this.spot.x,
            y: this.spot.y,
            z: this.spot.z,
            wide: q.w * 0.3,
            high: q.w * 0.4,
            self: this.own[i],
          });
        }
      }
    }
    paint.veilCount.value = this.veils.update(occluders, rig.camera, subjects, dt, instant, paint.veils.value);
    bridges.veil();
  }
  private render(g: Game, reduced: boolean, photo = false): void {
    const { c, rt, s } = g;
    const rig = this.rig;
    const { land, water, hiddenInWater } = this.space!;
    this.space!.room?.interior.view(rig.following && !photo ? rig.camera.position : undefined);
    const fog = this.scene.fog;
    if (fog instanceof T.Fog) {
      const close = rig.following && !photo;
      fog.near = close ? 10 : land.room ? 64 : 55;
      fog.far = close ? (this.constrained ? 19 : land.room ? 26 : 24) : land.room ? 94 : 82 + this.light.rain * 1.6;
      this.horizon.update(close && !land.area.indoor, fog.color, this.light.level, this.light.rain);
    }
    const person = this.guests?.hero ?? this.players.at(0);
    const anchor = person?.position;
    this.paint.focus.value
      .set(anchor?.x ?? s.x, (anchor?.y ?? land.height(s.x, s.y)) + this.players.height(0) * 0.53, anchor?.z ?? s.y, 1)
      .applyMatrix4(rig.camera.matrixWorldInverse);
    this.paint.focus.value.w = rt.look || rt.cut?.backdrop || rt.train || rig.party.active || rig.scene.frame ? 0 : 1;
    const elapsed = this.time - this.houseTime;
    this.houseView.update(
      this.space!.scenery.houses,
      rig.follow.pivot,
      rig.following && !photo && this.paint.focus.value.w > 0 ? rig.camera.position : undefined,
      elapsed,
      reduced || rig.jumped,
    );
    this.houseTime = this.time;
    // Open small sightlines to nearby enemies and speakers as well. No
    // scene object is removed, so it keeps casting shadows and reappears
    // immediately after they step out from behind it.
    const slots = this.paint.companions.value;
    let count = 0;
    this.own.length = 0;
    const include = (k: number, r: number) => {
      const p = this.players.at(k)?.position;
      if (!p || count === slots.length) return;
      const centre = slots[count++]!;
      centre.set(p.x, p.y + this.players.height(k) * 0.53, p.z, 1).applyMatrix4(rig.camera.matrixWorldInverse);
      centre.w = r;
    };
    if (rt.train && this.space?.railway) {
      count = this.space.railway.reveal(rig.camera, this.paint.focus.value, slots);
    } else if (!rt.look && !rt.cut?.backdrop && !rig.party.active && !rig.scene.frame) {
      // The pickaxe reaches ore diagonally, including behind the crater
      // rim. Keep a small opening over the same node Space will strike.
      if (!photo && rt.mode === 'play' && rt.hint === 'mine') {
        const ore = land.area.objects[rt.hintObj];
        if (ore && c.objects[ore.type]?.node?.verb === 'mine') {
          const u = ore.x + 0.5,
            v = ore.y + 0.5;
          const def = c.objects[ore.type]!;
          this.own[count] = { x: ore.x + (def.w ?? 1) / 2, z: ore.y + (def.h ?? 1) / 2 };
          const centre = slots[count++]!;
          centre.set(u, land.height(u, v) + 0.59, v, 1).applyMatrix4(rig.camera.matrixWorldInverse);
          centre.z += 0.276;
          centre.w = 0.766;
        }
      }
      for (const m of rt.mobs) {
        if (m.doze || m.calm || m.gone || m.area !== s.area) continue;
        if (c.mobs[m.id]?.role === 'boss') include(m.k, Math.max(1.42, this.players.height(m.k) * 0.51));
        else if (Math.hypot(m.x - s.x, m.y - s.y) < 9) include(m.k, 0.92);
      }
      for (const n of rt.npcs) if (n.id === rt.talk?.who || n.mark === 2) include(n.k, 0.92);
      if (!photo && !rig.following)
        count = this.space!.bridges.reveal(s.x, s.y, rig.camera.matrixWorldInverse, slots, count);
      // Open the trees over kit boards and the crater rim over buried
      // treasure. Only live clues and completed digs are in this list.
      if (!photo)
        for (const target of this.space!.scenery.sightTargets) {
          if (count === slots.length) break;
          const distance = Math.hypot(target.x - s.x, target.z - s.y);
          if (distance >= 7) continue;
          this.own[count] = { x: target.x, z: target.z };
          const centre = slots[count++]!;
          centre.set(target.x, target.y, target.z, 1).applyMatrix4(rig.camera.matrixWorldInverse);
          centre.z += target.w;
          centre.w = Math.max(0.001, Math.min(1.223, (7 - distance) * 0.54));
        }
    }
    this.paint.setCompanions(count);
    this.veil(rig, s, photo, elapsed, reduced || rig.jumped, count);
    this.renderer.info.reset();
    const shadow = this.light.sun.shadow;
    const managed = this.small || this.quality.fewerShadows;
    const fresh = photo || rig.jumped || (managed && this.lastShadow < 0);
    const shadowAge = this.time - this.lastShadow;
    const forceShadow = fresh || !shadow.map;
    const limited = this.quality.fewerShadows || (rig.following && this.renderer.domElement.width <= 960);
    const refreshShadow = managed && (forceShadow || shadowDue(shadowAge, false, limited));
    let reflected = false;
    if (water) {
      water.update(rig.framing, this.time, this.light.level);
      // A mirror should see the whole tree even if it blocks the player.
      const cut = this.paint.focus.value.w;
      this.paint.focus.value.w = 0;
      try {
        reflected = water.reflect(
          this.renderer,
          this.scene,
          rig.camera,
          hiddenInWater,
          rig.following ? 0 : this.small ? 1 : 2,
          fresh,
          refreshShadow,
        );
      } finally {
        this.paint.focus.value.w = cut;
      }
    }
    rig.camera.layers.enable(1);
    // The direct and photographic views may have multisampled coverage
    // at subpixel edges. Keep the whole fade for those views.
    this.space!.scenery.reveal(
      rig.camera,
      refreshShadow && !photo ? this.light.sun : undefined,
      !!this.tabletFinish && !photo,
    );
    // Shadows are stable in world space between updates. Keep the live
    // scene and controls at display rate. Refresh after a warp or a photo
    // immediately and leave the other scenes' renderer settings untouched.
    shadow.autoUpdate = !managed;
    if (managed) {
      if (forceShadow || shadowDue(shadowAge, reflected, limited)) {
        shadow.needsUpdate = true;
        this.lastShadow = photo ? -1 : this.time;
      }
    }
    const court = this.space?.court,
      backdrop = this.scene.background;
    if (court) this.scene.background = court.view(this.renderer, rig.camera, g, this.time, reduced);
    const fast = this.quality.fastLight;
    const old = fast.value;
    if (photo && !this.constrained) fast.value = false;
    try {
      if (this.finish)
        this.finish.render(
          this.renderer,
          this.scene,
          rig.camera,
          this.light.level,
          reduced,
          this.light,
          photo || rig.party.close || rig.scene.frame ? rig.focusDistance : 0,
        );
      // Switching between the display and a linear target forces WebKit
      // to compile new versions of every lit material at a doorway. Keep
      // the same pipeline across areas and adaptive resolution changes.
      else if (this.tabletFinish && !photo) this.tabletFinish.render(this.renderer, this.scene, rig.camera);
      else this.renderer.render(this.scene, rig.camera);
    } finally {
      fast.value = old;
      if (court) this.scene.background = backdrop;
    }
  }
  click(g: Game, x: number, y: number): boolean {
    return !!this.space && this.pointer.tap(g, this.rig, this.players, this.space.land, { x, y }, this.space.scenery);
  }

  project(x: number, z: number, rise = 0): Pt {
    x += this.rig.offsetX;
    z += this.rig.offsetZ;
    return this.rig.project(x, z, (this.space?.land.height(x, z) ?? 0) + rise);
  }
  guidePin(x: number, z: number, rise: number): Pt {
    const p = this.project(x, z, rise);
    p.y -= rise ? 34 : 46;
    const actor = this.players.at(0)?.position;
    if (actor && Math.abs(p.x - 960) < 135 && p.y < 886) {
      const crown = this.rig.project(actor.x, actor.z, actor.y + this.players.height(0));
      p.y = Math.min(p.y, crown.y - 72);
    }
    return p;
  }
  counts(): { actors: number; things: number; fx: number } {
    if (this.concert) return this.concert.counts();
    return (
      this.arcade.counts() ?? {
        actors: this.players.visible,
        things: this.space?.scenery.visible ?? 0,
        fx: (this.space?.air.count ?? 0) + this.sparks.count + this.rings.root.count,
      }
    );
  }
  dispose(): void {
    window.removeEventListener('wheel', this.wheel);
    window.removeEventListener('keydown', this.key);
    this.reset();
    this.players.dispose();
    this.preload?.dispose();
    if (this.actorPrograms) {
      for (const m of this.actorPrograms.material) m.dispose();
      this.actorPrograms.geometry.dispose();
    }
    this.snow.dispose();
    this.star.dispose();
    this.sand.dispose();
    this.rings.dispose();
    this.building.dispose();
    this.pickups.dispose();
    this.fishing.dispose();
    this.signals.dispose();
    this.sparks.dispose();
    this.stroke.dispose();
    this.plumes.dispose();
    this.light.dispose();
    this.photos.clear();
    this.cameo.dispose();
    this.figures.dispose();
    this.horizon.dispose();
    this.paint.dispose();
    this.scene.clear();
    this.renderer.renderLists.dispose();
  }
}
