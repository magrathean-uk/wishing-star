import * as T from 'three';
import { type Bay, SunlitRoom } from './window.ts';
import { balcony, compass, deckDetails, towerPanel } from './rooms/coast.ts';
import { kitchen, marketWindow } from './rooms/pantry.ts';
import { crest, textiles, wallpaper } from './rooms/village.ts';
import { drive, masonry, tradeWall } from './rooms/trades.ts';
import { finish } from './rooms/finishes.ts';
import { Glazing } from './rooms/glass.ts';
import { Interior } from './rooms/interior.ts';
import { basket, conservatory } from './rooms/glasshouse.ts';
import { lampGlow, lampOn } from '../../core/lamp.ts';
import { darkness, DAY_LEN } from '../../core/cond.ts';
import type { Game } from '../../core/types.ts';
import { Fire } from './fire.ts';
import { books, flowerBox, painting, runner, sconce, star } from './decoration.ts';
import type { Land } from './land.ts';
import type { LightPoint } from './lighting.ts';
import { bake, Sculpture, vary } from './sculpt.ts';
import { RoomWork } from './streaming.ts';

const dark = 0x422720,
  walnut = 0x73402c,
  pine = 0x945e3c,
  edge = 0xb68551,
  brass = 0xe8b15c;
function windowBay(m: Sculpture, x: number, z: number, w: number, fabric: number): void {
  const y = 1.61;
  m.box(walnut, x, y, z, w + 0.159, 1.415, 0.156);
  m.box(0xffdc95, x, y, z + 0.086, w, 1.264, 0.052, true);
  m.box(0xffb95c, x, 1.219, z + 0.118, w, 0.433, 0.016, true);
  for (let i = -1; i <= 1; i++) m.box(dark, x + i * w * 0.48, y, z + 0.142, 0.059, 1.299, 0.07);
  for (let i = 0; i <= 3; i++) m.box(walnut, x, 1.001 + i * 0.419, z + 0.151, w, 0.044, 0.07);
  m.box(pine, x, 0.949, z + 0.075, w + 0.31, 0.105, 0.37);
  m.box(edge, x, 1.012, z + 0.1, w + 0.334, 0.036, 0.39);
  m.box(brass, x, 2.343, z + 0.228, w + 0.51, 0.048, 0.047);
  for (const s of [-1, 1]) {
    m.orb(brass, x + s * (w / 2 + 0.26), 2.34, z + 0.227, 0.061);
    const u = x + s * w * 0.448;
    for (let i = 0; i < 5; i++) {
      const col = vary(fabric, i, 61, 0.34);
      const pos = u + s * (i - 2) * 0.049;
      m.box(col, pos, 1.969, z + 0.2 + Math.cos(i) * 0.033, 0.074, 0.832, 0.067).rotation.z = -s * 0.192;
      m.box(col, pos + s * 0.013, 1.242, z + 0.198, 0.06, 0.623, 0.071).rotation.z = s * 0.217;
    }
    m.box(brass, u + s * 0.079, 1.545, z + 0.231, 0.269, 0.075, 0.138);
    m.orb(brass, u + s * 0.114, 1.444, z + 0.32, 0.042, 0.096, 0.039);
  }
  flowerBox(m, x, 1.131, z + 0.119, 0.58, 4);
}
function hearth(m: Sculpture, x: number, z: number, fire: Fire): void {
  m.box(0x4d3228, x, 1.072, z, 1.456, 2.358, 0.343);
  for (let i = 0; i < 9; i++) {
    const h = 0.224;
    for (let j = 0; j < 4; j++) {
      if (i < 4 && j > 0 && j < 3) continue;
      m.box(vary(0x99513b, i, j, 0.34), x + (j - 1.5) * 0.383, i * h + h / 2, z + 0.146, 0.366, h - 0.021, 0.316);
    }
  }
  m.box(0x321d1b, x, 0.42, z + 0.176, 0.82, 0.9, 0.1);
  m.box(walnut, x, 1.14, z + 0.19, 1.877, 0.107, 0.561);
  m.box(edge, x, 1.215, z + 0.21, 1.9, 0.048, 0.594);
  for (let i = 0; i < 5; i++) {
    const t = x + (i - 2) * 0.135;
    m.orb(i % 2 ? 0xf6541c : 0xec8129, t, 0.182, z + 0.383, 0.081, 0.06, 0.081, true);
    m.post(0x421b17, t, 0.151, z + 0.397, 0.054, 0.18).rotation.x = Math.PI / 2;
    m.post(iron, t, 0.192, z + 0.495, 0.013, 0.38);
  }
  for (const side of [-1, 1]) {
    const log = m.post(0x411d12, x, 0.217, z + 0.406, 0.049, 0.691);
    log.rotation.z = Math.PI / 2 + side * 0.106;
    m.post(0xc24c21, x + side * 0.333, 0.238, z + 0.41, 0.039, 0.035).rotation.z = Math.PI / 2;
  }
  m.box(iron, x, 0.327, z + 0.495, 0.869, 0.033, 0.036);
  m.box(0x5c4037, x, 0.055, z + 0.218, 1.72, 0.113, 0.761);
  m.add(painting(x, 1.742, z + 0.327, 1.072, 0.788));
  for (const s of [-1, 1]) {
    m.post(0xffdfa3, x + s * 0.627, 1.387, z + 0.284, 0.056, 0.28);
    m.post(0x71422c, x + s * 0.627, 1.54, z + 0.284, 0.008, 0.068);
    fire.candle(x + s * 0.627, 1.545, z + 0.284);
  }
}
const iron = 0x302429;
function shelf(m: Sculpture, x: number, z: number, w: number): void {
  for (let j = 0; j < 2; j++) {
    const y = 1.405 + 0.43 * j;
    books(m, x, y, z + 0.14, w, 0.447, Math.floor(x) + j);
    m.box(pine, x, y - 0.042, z + 0.127, w + 0.112, 0.084, 0.321);
    for (const s of [-1, 1]) m.box(brass, x + s * w * 0.35, y - 0.12, z + 0.083, 0.044, 0.142, 0.16);
  }
}

const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** A cutaway built from exposed floor edges. Round towers, the dollhouse
 * partitions and the cottage extensions all use the very same rule. */
export class Room {
  readonly interior: Interior;
  readonly root = new T.Group();
  readonly lights: LightPoint[] = [];
  sunlight?: SunlitRoom;
  private readonly meshes: T.Mesh[] = [];
  private fire?: Fire;
  private glass?: Glazing;
  private greatLamp?: LightPoint;
  private readonly motion: ((t: number) => void)[] = [];
  private clock?: { hour: T.Mesh; minute: T.Mesh; bob?: T.Mesh };
  constructor(land: Land, material: T.Material, pending?: RoomWork) {
    this.interior = new Interior(land.width, land.area.h);
    const work = pending ?? new RoomWork();
    work.add(this.furnish(land, material));
    if (!pending) work.advance();
  }
  private *furnish(land: Land, material: T.Material) {
    const { area: a, width: w } = land;
    const id = a.id;
    const home = id === 'cottage';
    const profile = finish(id);
    const { paper, cloth, dark, walnut, pine, edge } = profile;
    const baker = id === 'vh1_in';
    const pantry = baker || id === 'cafe_in';
    const greenhouse = id === 'green_in';
    const trade = ['mill_in', 'workshop_in', 'vh3_in', 'vh4_in'].includes(id);
    const brick = id === 'workshop_in' || id === 'vh4_in';
    const tower = ['lamp_in', 'lighthouse_in', 'keeper_in'].includes(id);
    const deck = ['tree_in', 'lookout_in', 'beacon_in'].includes(id);
    if (greenhouse) this.glass = new Glazing();
    const bays: Bay[] = [];
    const walls = this.interior;
    const northTrim = walls.lower[0]!,
      trim = new Sculpture();
    const light = (x: number, y: number, z: number, power: number, radius: number) => {
      const item = { x, y, z, power, radius, colour: 0xffb964 };
      this.lights.push(item);
      return item;
    };
    const moving = (model: Sculpture, name: string, x: number, y: number, z: number) => {
      const mesh = new T.Mesh(bake(model), material);
      mesh.position.set(x, y, z);
      mesh.name = name;
      mesh.receiveShadow = true;
      this.meshes.push(mesh);
      if (z < 1.72) walls.hang(0, mesh);
      else this.root.add(mesh);
      return mesh;
    };
    for (let j = 0; j < a.h; j++) {
      for (let i = 0; i < w; i++) {
        const at = land.tile(i, j);
        if (at === 'v') continue;
        const door = a.doors.find((d) => d.x === i && d.y === j);
        for (let k = 0; k < 4; k++) {
          const [dx, dz] = directions[k]!;
          if (land.tile(i + dx, j + dz) !== 'v') continue;
          const x = i + 0.5 + dx * 0.5,
            z = j + 0.5 + dz * 0.5;
          const north = k === 0,
            side = k === 1 || k === 3;
          const open = door && (k === 2 || north);
          const wallH = open ? 0 : north ? 2.66 : side ? Math.max(0.29, 2.47 - (j - 1) * 0.414) : 0.152;
          const p = new Sculpture();
          p.position.set(x, 0, z);
          p.rotation.y = (-Math.PI / 2) * k;
          // All local fronts face inward, so bevels catch the window light.
          p.box(dark, 0, -0.32, -0.036, 1.051, 0.624, 0.218);
          p.box(pine, 0, -0.118, -0.102, 1.04, 0.153, 0.304);
          p.box(0x291916, 0, -0.574, -0.081, 1.023, 0.063, 0.343);
          // The exit sticks one tile out from the south wall. Its two
          // short returns must disappear with the door when the camera
          // looks in, or they frame the hero between two tall posts.
          const face = door && j === a.h - 1 && side ? 2 : k;
          walls.lower[face]!.add(p);
          if (!deck && !greenhouse) walls.panel(face, p, wallH, !!open, profile);
          if (open) {
            for (let n = 0; n < 3; n++)
              p.box(vary(pine, n, 19), 0, -0.087 - n * 0.127, -0.241 - 0.203 * n, 1.048, 0.161, 0.241);
            continue;
          }
          if (deck) {
            balcony(p, profile, north, side, wallH);
            continue;
          }
          if (greenhouse && this.glass) {
            conservatory(p, this.glass, north, wallH, i, j);
            if (north && i % 2 === 0) {
              bays.push({ x, z, width: 1.91, clear: true });
              if (i % 4 === 2) {
                const plant = moving(basket(i), 'Hanging basket', x - 0.38, 2.95, z + 0.775);
                this.motion.push((t) => {
                  plant.rotation.z = 0.041 * Math.sin(t * 1.17 + i);
                });
                light(x + 0.43, 2.36, z + 0.21, 4, 1.1);
              }
            }
            continue;
          }
          p.box(vary(paper, i, j, 0.063), 0, wallH * 0.5, -0.104, 1.018, wallH, 0.24);
          const rail = Math.min(0.814, wallH);
          for (let b = 0; b < 6; b++)
            p.box(vary(walnut, b + i, j, 0.21), -0.416 + b / 6, rail / 2, 0.034, 0.159, rail, 0.069);
          for (const u of [0.063, rail - 0.024]) p.box(pine, 0, u, 0.073, 1.039, 0.077, 0.092);
          p.box(dark, 0, wallH, -0.051, 1.041, 0.136, 0.336);
          p.box(edge, 0, wallH + 0.074, -0.05, 1.06, 0.024, 0.351);
          if (wallH > 1.4) {
            p.box(walnut, 0, wallH - 0.17, 0.043, 1.02, 0.096, 0.098);
            for (let b = 0; b < 5; b++)
              p.box(vary(paper, i, j + 48, 0.29), -0.4 + b / 5, (wallH + rail) / 2, 0.021, 0.029, wallH - rail, 0.012);
          }
          if (side || i % 3 === 1 || i === w - 2) {
            p.box(walnut, 0.462, wallH / 2, 0, 0.111, wallH + 0.173, 0.255);
            p.box(dark, 0.462, 0.19, 0.023, 0.148, 0.368, 0.288);
            p.box(brass, 0.462, 0.366, 0.047, 0.154, 0.033, 0.298);
          }
          if (brick) masonry(p, wallH, i, j, id === 'vh4_in');
          else if (!home) wallpaper(p, id, i, j, wallH);
          if (tower) towerPanel(p, id, i, j, north, wallH);
          if (north && trade) tradeWall(p, bays, id, x, z, i, j, light);
          else if (north && pantry) {
            if (i % 4 === 2 && i > 2) {
              marketWindow(p, profile);
              bays.push({ x, z, width: 1.203, face: 0.18 });
              for (const s of [-1, 1]) {
                const lamp = new Sculpture();
                lamp.position.set(x + s * 1.028, 1.756, z + 0.134);
                lamp.scale.setScalar(0.734);
                sconce(lamp, 0, 0, 0);
                northTrim.add(lamp);
                light(lamp.position.x, 1.796, z + 0.418, 2.7, 1.104);
              }
            }
          } else if (north && !tower && !crest(p, id, i) && (!home || (i >= 9 && (i < 11 || i > 13)))) {
            if (i % 4 === 2 && !door) {
              windowBay(northTrim, x, z, 1.124, cloth);
              bays.push({ x, z, width: 1.124 });
              light(x, 1.67, z + 0.5, 6, 0);
            } else if (i % 4 === 0) {
              sconce(northTrim, x, 1.92, z + 0.103);
              light(x, 2, z + 0.475, 5.6, 1.57);
            }
          }
          if (side && j === 2 && wallH > 1.95) {
            const wall = new Sculpture();
            wall.position.copy(p.position);
            wall.rotation.y = p.rotation.y;
            sconce(wall, 0, 1.46, 0.132);
            walls.lower[k]!.add(wall);
            light(x - 0.55 * dx, 1.58, z, 5, 1.33);
          }
        }
        if (door && j === a.h - 1) {
          const mat = runner(1.18, 0.76, cloth);
          mat.position.set(i + 0.5, 0, j + 0.122);
          trim.add(mat);
          const arrow = star(0xfbc46e, 0.135, 5, true);
          arrow.rotation.x = -Math.PI / 2;
          arrow.position.set(i + 0.5, 0.069, j + 0.12);
          trim.add(arrow);
        }
      }
      yield;
    }
    if (id === 'workshop_in' || id === 'mill_in') drive(northTrim, moving, this.motion, id === 'mill_in');
    textiles(trim, id, moving, this.motion);
    if (pantry) kitchen(trim, baker);
    if (deck) {
      deckDetails(trim, id, w);
      if (id !== 'tree_in') for (const x of [1.141, w - 1.141]) light(x, 2.1, 1.55, 5.617, 1.836);
    }
    if (id === 'lighthouse_in') compass(trim, 5.5, 4.422, 1.946);
    if (id === 'keeper_in') {
      const rug = runner(3.34, 2.43, 0x2b5976);
      rug.position.set(5.331, 0, 4.697);
      trim.add(rug);
    }
    if (id === 'lamp_in') compass(trim, 5, 4, 1.636);
    if (this.glass) this.root.add(this.glass.build());
    if (id === 'lamp_in') {
      const lamp = a.objects.find((o) => o.type === 'big_lamp')!;
      this.greatLamp = light(lamp.x + 1, 1.34, lamp.y + 1, 0, 0);
    }
    if (home) {
      const bay = { x: 1.989, z: 1.023, width: w === a.w ? 1.613 : 1.216 };
      windowBay(northTrim, bay.x, bay.z, bay.width, cloth);
      bays.push(bay);
      this.fire = new Fire();
      hearth(northTrim, 3.4, 0.854, this.fire);
      shelf(northTrim, 5, 1.05, 1.316);
      sconce(northTrim, 5.943, 2.082, 1.103);
      sconce(northTrim, 8.531, 1.896, 1.088);
      light(2.43, 1.744, 1.664, 6, 0);
      const flicker = light(3.376, 0.616, 1.691, 8, 1.693);
      this.fire.add(3.4, 0.184, 1.206, 0.91, flicker);
      this.fire.bake();
      walls.hang(0, this.fire.root);
      light(5.945, 2.185, 1.55, 7, 1.58);
      light(8.56, 1.96, 1.58, 4, 1.42);
      const rug = runner(3.84, 2.64, 0x87363a);
      rug.position.set(5.47, 0, 5.305);
      trim.add(rug);
      const mat = runner(1.057, 2.36, 0x285458);
      mat.position.set(1.505, 0, 3.19);
      trim.add(mat);
      // Twinkling stars on a silk cord.
      let last: [number, number, number] = [1, 2.55, 1.362];
      for (let j = 1; j <= 22; j++) {
        const f = j / 22;
        const v: [number, number, number] = [1 + 8 * f, 2.55 - Math.abs(Math.sin(f * 4 * Math.PI)) * 0.173, 1.371];
        northTrim.between(dark, last, v, 0.013);
        const sparkle = star(j % 3 ? 0xffb348 : 0xe56338, 0.068, 5, true);
        sparkle.position.set(v[0], v[1] - 0.052, v[2]);
        northTrim.add(sparkle);
        last = v;
      }
    }
    // Both painted faces tell the time of day in the save.
    if (home || id === 'school_in') {
      const clock = new Sculpture();
      clock.ring(brass, 0, 0, 0, 0.36);
      clock.post(0xf4d491, 0, 0, 0, 0.34, 0.088).rotation.x = Math.PI / 2;
      if (home) clock.soft(0x682e26, 0, -0.38, -0.079, 0.341, 0.792, 0.1);
      else clock.post(dark, 0, 0, -0.082, 0.418, 0.094).rotation.x = Math.PI / 2;
      for (let n = 0; n < 12; n++) {
        const a = (n * Math.PI) / 6;
        const stroke = clock.box(
          0x682e26,
          0.291 * Math.sin(a),
          0.291 * Math.cos(a),
          0.056,
          0.018,
          n % 3 ? 0.034 : 0.072,
          0.019,
        );
        stroke.rotation.z = -a;
      }
      clock.orb(brass, 0, 0, 0.112, 0.038, 0.038, 0.018);
      if (home) {
        clock.position.set(1.111, 1.422, 3.32);
        clock.rotation.y = Math.PI / 2;
      } else clock.position.set(8, 2.155, 1.275);
      walls.lower[home ? 3 : 0]!.add(clock);
      const motor = new T.Group();
      motor.position.copy(clock.position);
      motor.rotation.copy(clock.rotation);
      walls.hang(home ? 3 : 0, motor);
      const part = (s: Sculpture, id: string) => {
        const mesh = new T.Mesh(bake(s), material);
        mesh.name = id;
        this.meshes.push(mesh);
        motor.add(mesh);
        return mesh;
      };
      const arm = (length: number, width: number, z: number) => {
        const hand = new Sculpture();
        hand.box(iron, 0, 0.5 * length, z, width, length + 0.025, 0.018);
        return hand;
      };
      const pendulum = new Sculpture();
      pendulum.post(brass, 0, -0.318, -0.013, 0.016, 0.638);
      pendulum.orb(brass, 0, -0.635, -0.011, 0.09, 0.1, 0.026);
      this.clock = {
        hour: part(arm(0.164, 0.047, 0.074), 'Hour hand'),
        minute: part(arm(0.24, 0.023, 0.094), 'Minute hand'),
        bob: home ? part(pendulum, 'Pendulum') : undefined,
      };
    }
    if (bays.length) {
      this.sunlight = new SunlitRoom(bays, land);
      this.root.add(this.sunlight.root);
    }
    yield;
    yield* walls.build(this.root, material, this.meshes, profile);
    if (trim.children.length) {
      yield;
      const art = new T.Mesh(bake(trim), material);
      art.name = 'Trim and textiles';
      art.receiveShadow = true;
      this.meshes.push(art);
      this.root.add(art);
    }
  }
  update(g: Game, t: number, reduced: boolean): void {
    this.sunlight?.update(g, t, reduced);
    this.fire?.update(t, reduced);
    this.glass?.update(darkness(g.s.time));
    if (this.greatLamp) {
      const strength = lampOn(g) ? lampGlow(g) : 0;
      this.greatLamp.power = 17 * strength;
      this.greatLamp.radius = 4.6 * strength;
    }
    for (const move of this.motion) move(reduced ? 0 : t);
    if (!this.clock) return;
    // The island day starts at six in the morning.
    const time = 6 + (24 * g.s.time) / DAY_LEN;
    this.clock.hour.rotation.z = (-Math.PI * time) / 6;
    this.clock.minute.rotation.z = -Math.PI * 2 * time;
    if (this.clock.bob) this.clock.bob.rotation.z = reduced ? 0 : Math.sin(t * Math.PI) * 0.157;
  }
  dispose(): void {
    this.glass?.dispose();
    this.fire?.dispose();
    this.sunlight?.dispose();
    for (const m of this.meshes) m.geometry.dispose();
    this.root.clear();
  }
}
