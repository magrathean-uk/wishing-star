// The island railway in 3D: laid track (rusty and cut short where a bridge is still broken), timber buffer stops
// with padlocks, plank platforms with their signs and lamps, and, while she rides, a steam locomotive and open
// coaches that follow the game's train state along the same rounded curves the rails are laid in.
//
// Cost: the track is baked into a few spatial chunks (one draw each, culled by the focus radius); each station is
// one baked mesh; the train is five draws (engine, instanced coaches, instanced wheelsets, instanced rods, steam).
// Nothing is allocated per frame. Chunk geometry is rebuilt only when a bridge flag changes the line.
import * as T from 'three';
import { heldProp, type ScenicPaint } from './sculpt.ts';
import { CAR_GAP, ENGINE_AHEAD, HOP_SECS, IN_SECS, openStations, rideDistance, trackOpen } from '../../core/train.ts';
import type { Game, RailStation, TrainRt } from '../../core/types.ts';
import type { Land } from './land.ts';
import { steam } from './plumes.ts';
import { Buf } from './railway/kit.ts';
import {
  buildPlatform,
  buildBuffer,
  buildSign,
  type Frame,
  lampExtras,
  lampSpots,
  signExtras,
} from './railway/props.ts';
import { type Lane, place, type Pt } from './railway/route.ts';
import {
  buildBar,
  buildCoach,
  buildEngine,
  buildWheelset,
  COACH_AXLE,
  COACH_FLOOR,
  COACH_R,
  COUPLING_X,
  CON_ROD,
  CRANK,
  CYL_Z,
  DRIVER_R,
  DRIVER_Z,
  GAUGE,
  PONY_R,
  PONY_Z,
  ROD_X,
} from './railway/rolling.ts';
import { addTile, type Side, type Spec } from './railway/track.ts';

export interface Seat {
  x: number;
  y: number;
  z: number;
  yaw: number;
  bench: { dx: number; dy: number; dz: number; yaw: number; weight: number };
}

const CH = 10;
const PRE = 12;
const APPROACH = 7;
const LEAVE_ACC = 1.3;
const LEAVE_DIST = 15;
const SEATS = 5;
const MAX_CARS = 4;
const MAX_WHEELSETS = 3 + 2 * MAX_CARS;
const MAX_BARS = 8;
const PUFFS = 36;
const RAIL_TOP = 0.12;
const DECK_RAIL_TOP = 0.1;
const HOP_LIFT = 0.42;
const TURN_RATE = 7;
const CHIMNEY: [number, number, number] = [0, 1.24, 0.62];

interface TileRec {
  spec: Spec;
  secs: number[];
  station: string;
  flag: string;
  deck: boolean;
  state: number;
  chunk: Chunk;
}
interface EndRec {
  x: number;
  z: number;
  dx: number;
  dz: number;
  flag: string;
  y: number;
}
interface StationRec {
  st: RailStation;
  frame: Frame;
  length: number;
  sx: number;
  sy: number;
  sz: number;
  open: boolean;
  spots: [number, number][];
  lamps: [T.BufferGeometry, T.BufferGeometry];
  mesh: T.Mesh | null;
  cx: number;
  cz: number;
}
interface Chunk {
  tiles: TileRec[];
  ends: EndRec[];
  stations: StationRec[];
  mesh: T.Mesh | null;
  sig: number;
  cx: number;
  cz: number;
  r: number;
}

const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (t: number): number => t * t * (3 - 2 * t);
const X_AXIS = new T.Vector3(1, 0, 0);
const ONE = new T.Vector3(1, 1, 1);

export class Railway {
  readonly root = new T.Group();
  readonly seatAt: (kind: 'hero' | 'npc' | 'animal', key: number) => Seat | null;

  private readonly land: Land;
  private readonly paint: ScenicPaint;
  private readonly winter: boolean;
  private ready = false;
  private dirty = true;
  private chunks: Chunk[] = [];
  private stationsAll: StationRec[] = [];
  private flagNames: string[] = [];
  private flagState: boolean[] = [];
  private secOpen: boolean[] = [];
  private open: string[] = [];
  private bufferGeo: T.BufferGeometry | null = null;
  private signGeo: T.BufferGeometry | null = null;
  private signExtra: [T.BufferGeometry, T.BufferGeometry] | null = null;
  private rw: Game['c']['railway'] | undefined;

  // train
  private readonly engine: T.Mesh;
  private readonly coaches: T.InstancedMesh;
  private readonly wheels: T.InstancedMesh;
  private readonly bars: T.InstancedMesh;
  private readonly puffs: T.InstancedMesh;
  private readonly puffMat: T.ShaderMaterial;
  private readonly geos: T.BufferGeometry[] = [];
  private cur: TrainRt | null = null;
  private lane: Lane = { pts: [], n: 0, pre: 0 };
  private hasPre = false;
  private hasSuf = false;
  private leaving = false;
  private leaveT = 0;
  private prevD = 0;
  private roll = 0;
  private speed = 0;
  private sway = 0;
  private chuff = 0;
  private cool = 0;
  private idleT = 0;
  private live = 0;
  private nextPuff = 0;
  private seed = 7;
  private onStart: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  private onCaptured: TrainRt | null = null;
  private readonly seats: Seat[] = [];
  private readonly seatOn: boolean[] = [];

  // scratch (never allocated per frame)
  private readonly pa: Pt = { x: 0, z: 0, dx: 0, dz: 0 };
  private readonly pb: Pt = { x: 0, z: 0, dx: 0, dz: 0 };
  private readonly pc: Pt = { x: 0, z: 0, dx: 0, dz: 0 };
  private readonly mE = new T.Matrix4();
  private readonly mT = new T.Matrix4();
  private readonly mL = new T.Matrix4();
  private readonly qB = new T.Quaternion();
  private readonly qW = new T.Quaternion();
  private readonly qS = new T.Quaternion();
  private readonly qR = new T.Quaternion();
  private readonly eul = new T.Euler();
  private readonly v = new T.Vector3();
  private readonly vs = new T.Vector3();
  private readonly col = new T.Color();
  private readonly pAge = new Float32Array(PUFFS);
  private readonly pLife = new Float32Array(PUFFS);
  private readonly pSize = new Float32Array(PUFFS);
  private readonly pPos = new Float32Array(PUFFS * 3);
  private readonly pVel = new Float32Array(PUFFS * 3);

  constructor(land: Land, paint: ScenicPaint, winter: boolean) {
    this.land = land;
    this.paint = paint;
    this.winter = winter;
    this.root.name = 'railway';
    for (let i = 0; i < SEATS; i++) {
      this.seats.push({ x: 0, y: 0, z: 0, yaw: 0, bench: { dx: 0, dy: 0, dz: 0, yaw: 0, weight: 0 } });
      this.seatOn.push(false);
    }
    this.seatAt = (kind, key) => {
      const R = this.cur;
      if (!R) return null;
      let i = 0;
      if (kind === 'npc') {
        i = R.npcs.indexOf(key) + 1;
        if (i === 0) return null;
      } else if (kind === 'animal') {
        i = R.animals.indexOf(key) + 1;
        if (i === 0) return null;
        i += R.npcs.length;
      }
      return i < SEATS && this.seatOn[i] ? this.seats[i]! : null;
    };

    const eg = buildEngine(winter);
    const cg = buildCoach(winter);
    const wg = buildWheelset();
    const bg = buildBar();
    const pg = new T.PlaneGeometry(2, 2);
    for (const part of [eg, cg, wg, bg]) heldProp(part);
    this.geos.push(eg, cg, wg, bg, pg);
    this.engine = new T.Mesh(eg, paint.material);
    // The train parts opt out of the cutaway. Share the solid scenery
    // shaders already in use for tinted and untinted instanced meshes.
    this.coaches = new T.InstancedMesh(cg, paint.solid, MAX_CARS);
    this.wheels = new T.InstancedMesh(wg, paint.solid, MAX_WHEELSETS);
    this.bars = new T.InstancedMesh(bg, paint.solid, MAX_BARS);
    this.puffMat = steam();
    this.puffs = new T.InstancedMesh(pg, this.puffMat, PUFFS);
    for (const m of [this.engine, this.coaches, this.wheels, this.bars, this.puffs]) {
      m.frustumCulled = false;
      m.visible = false;
      if (m !== this.puffs) m.customDepthMaterial = paint.depth;
      m.castShadow = m !== this.puffs;
      m.receiveShadow = m !== this.puffs;
      this.root.add(m);
    }
    this.engine.matrixAutoUpdate = false;
    this.puffs.renderOrder = 3;
    this.col.setRGB(1, 1, 1);
    for (let i = 0; i < MAX_BARS; i++) this.bars.setColorAt(i, this.col);
    for (let i = 0; i < PUFFS; i++) {
      this.puffs.setColorAt(i, this.col);
      this.pLife[i] = 1;
      this.pAge[i] = 1;
    }
    this.mL.makeScale(0, 0, 0);
    for (let i = 0; i < PUFFS; i++) this.puffs.setMatrixAt(i, this.mL);
  }

  // ------------------------------------------------------------------ layout (once, from the game's content)

  private flagAt(x: number, z: number): string {
    for (const b of this.land.area.barriers) {
      const r = b.rect;
      if (x >= r.x && z >= r.y && x < r.x + r.w && z < r.y + r.h) return b.flag;
    }
    return '';
  }

  private watch(flag: string): void {
    if (flag && !this.flagNames.includes(flag)) this.flagNames.push(flag);
  }

  private layout(g: Game): void {
    const rw = g.c.railway!;
    this.rw = rw;
    const byTile = new Map<number, TileRec[]>();
    const chunks = new Map<number, Chunk>();
    const chunkOf = (x: number, z: number): Chunk => {
      const cx = Math.floor(x / CH);
      const cz = Math.floor(z / CH);
      const k = cz * 1000 + cx;
      let c = chunks.get(k);
      if (!c) {
        c = {
          tiles: [],
          ends: [],
          stations: [],
          mesh: null,
          sig: 0,
          cx: (cx + 0.5) * CH,
          cz: (cz + 0.5) * CH,
          r: CH * 0.72 + 1.5,
        };
        chunks.set(k, c);
        this.chunks.push(c);
      }
      return c;
    };
    const sideOf = (dx: number, dz: number): Side => (dx > 0 ? 1 : dx < 0 ? 3 : dz > 0 ? 2 : 0);
    const add = (x: number, z: number, a: Side, b: Side, sec: number, station: string): void => {
      const lo = Math.min(a, b) as Side;
      const hi = Math.max(a, b) as Side;
      const k = z * 1000 + x;
      let list = byTile.get(k);
      if (!list) byTile.set(k, (list = []));
      let rec = list.find((r) => r.spec.a === lo && r.spec.b === hi);
      if (!rec) {
        const flag = this.flagAt(x + 0.5, z + 0.5);
        this.watch(flag);
        rec = {
          spec: { x, z, a: lo, b: hi },
          secs: [],
          station: '',
          flag,
          deck: this.land.tile(x + 0.5, z + 0.5) === 'b',
          state: 0,
          chunk: chunkOf(x, z),
        };
        list.push(rec);
        rec.chunk.tiles.push(rec);
      }
      if (sec >= 0 && !rec.secs.includes(sec)) rec.secs.push(sec);
      if (station && !rec.station) rec.station = station;
    };
    rw.sections.forEach((sec, si) => {
      this.watch(sec.needs ?? '');
      const p = sec.path;
      const n = p.length / 2;
      for (let i = 0; i < n; i++) {
        const x = p[i * 2]!;
        const z = p[i * 2 + 1]!;
        let bx = i > 0 ? p[i * 2 - 2]! - x : x - p[i * 2 + 2]!;
        let bz = i > 0 ? p[i * 2 - 1]! - z : z - p[i * 2 + 3]!;
        let ax = i < n - 1 ? p[i * 2 + 2]! - x : x - p[i * 2 - 2]!;
        let az = i < n - 1 ? p[i * 2 + 3]! - z : z - p[i * 2 - 1]!;
        bx = Math.sign(bx);
        bz = Math.sign(bz);
        ax = Math.sign(ax);
        az = Math.sign(az);
        add(x, z, sideOf(bx, bz), sideOf(ax, az), si, '');
      }
    });
    const ends: { x: number; z: number; dx: number; dz: number; flag: string }[] = [];
    const endKeys = new Set<string>();
    const addEnd = (x: number, z: number, dx: number, dz: number, flag: string): void => {
      const k = x + ',' + z + ',' + dx + ',' + dz;
      if (endKeys.has(k)) return;
      endKeys.add(k);
      ends.push({ x, z, dx, dz, flag });
    };
    for (const st of rw.stations) {
      const ax = st.axis === 'h' ? 1 : 0;
      const az = 1 - ax;
      for (let i = -2; i <= 2; i++)
        add(st.x + ax * i, st.y + az * i, (ax ? 1 : 0) as Side, (ax ? 3 : 2) as Side, -1, st.id);
      for (const s of [-1, 1]) {
        if (!byTile.has((st.y + az * 3 * s) * 1000 + st.x + ax * 3 * s))
          addEnd(st.x + ax * 2 * s, st.y + az * 2 * s, ax * s, az * s, '');
      }
    }
    // the track stops short of a broken bridge, with a buffer stop on each bank
    for (const sec of rw.sections) {
      const p = sec.path;
      for (let i = 2; i < p.length; i += 2) {
        const was = this.flagAt(p[i - 2]! + 0.5, p[i - 1]! + 0.5);
        const now = this.flagAt(p[i]! + 0.5, p[i + 1]! + 0.5);
        if (!!was === !!now) continue;
        const ox = now ? p[i - 2]! : p[i]!;
        const oz = now ? p[i - 1]! : p[i + 1]!;
        const dx = (now ? p[i]! : p[i - 2]!) - ox;
        const dz = (now ? p[i + 1]! : p[i - 1]!) - oz;
        addEnd(ox, oz, dx, dz, was || now);
      }
    }
    for (const e of ends) {
      const x = e.x + 0.5 + e.dx * 0.3;
      const z = e.z + 0.5 + e.dz * 0.3;
      chunkOf(e.x, e.z).ends.push({ x, z, dx: e.dx, dz: e.dz, flag: e.flag, y: this.land.height(x, z) });
    }
    // stations
    this.bufferGeo = buildBuffer(this.winter);
    this.signGeo = buildSign(this.winter);
    this.signExtra = [signExtras(true), signExtras(false)];
    rw.stations.forEach((st, i) => {
      const length = Math.max(st.plat.w, st.plat.h);
      const cx = st.plat.x + st.plat.w / 2;
      const cz = st.plat.y + st.plat.h / 2;
      const dx = st.x + 0.5 - cx;
      const dz = st.y + 0.5 - cz;
      const l = Math.hypot(dx, dz) || 1;
      const frame: Frame = { cx, cz, yaw: Math.atan2(-dz / l, dx / l) };
      const spots = lampSpots(this.land, frame, length);
      const sx = st.sx + 0.5;
      const sz = st.sy + 0.5;
      const rec: StationRec = {
        st,
        frame,
        length,
        sx,
        sz,
        sy: this.land.height(sx, sz),
        open: false,
        spots,
        lamps: [lampExtras(true, spots), lampExtras(false, spots)],
        mesh: null,
        cx,
        cz,
      };
      const buf = new Buf();
      const plat = buildPlatform(this.land, frame, length, this.winter, 100 + i * 7);
      buf.add(plat, cx, 0, cz, frame.yaw);
      plat.dispose();
      buf.add(this.signGeo!, sx, rec.sy, sz, 0);
      const geo = buf.build();
      if (geo) {
        rec.mesh = new T.Mesh(geo, this.paint.material);
        rec.mesh.customDepthMaterial = this.paint.depth;
        rec.mesh.castShadow = true;
        rec.mesh.receiveShadow = true;
        rec.mesh.name = 'station-' + st.id;
        this.root.add(rec.mesh);
      }
      this.stationsAll.push(rec);
      chunkOf(st.x, st.y).stations.push(rec);
    });
    this.flagState = this.flagNames.map(() => false);
    this.dirty = true;
    this.ready = true;
  }

  // ------------------------------------------------------------------ the line's state

  private syncLine(g: Game): void {
    const flags = g.s.flags;
    let changed = false;
    for (let i = 0; i < this.flagNames.length; i++) {
      const on = !!flags[this.flagNames[i]!];
      if (on !== this.flagState[i]) {
        this.flagState[i] = on;
        changed = true;
      }
    }
    if (!changed && !this.dirty) return;
    this.dirty = false;
    const rw = this.rw!;
    this.open = openStations(g);
    this.secOpen.length = 0;
    for (const sec of rw.sections) this.secOpen.push(trackOpen(g, sec, this.open));
    for (const sr of this.stationsAll) sr.open = this.open.includes(sr.st.id);
    for (const c of this.chunks) {
      let sig = 17;
      c.tiles.forEach((t, i) => {
        const laid = !t.flag || !!flags[t.flag];
        const on = t.station
          ? this.open.includes(t.station) || t.secs.some((s) => this.secOpen[s])
          : t.secs.some((s) => this.secOpen[s]);
        t.state = laid ? (on ? 2 : 1) : 0;
        sig = (Math.imul(sig, 31) + t.state * 7 + i) | 0;
      });
      c.ends.forEach((e, i) => {
        sig = (Math.imul(sig, 31) + (this.endShown(e, flags) ? 5 : 3) + i) | 0;
      });
      for (const s of c.stations) sig = (Math.imul(sig, 31) + (s.open ? 11 : 13)) | 0;
      if (sig !== c.sig || !c.mesh) {
        c.sig = sig;
        this.rebuild(c, flags);
      }
    }
  }

  private endShown(e: EndRec, flags: Record<string, number>): boolean {
    return !e.flag || !flags[e.flag];
  }

  private rebuild(c: Chunk, flags: Record<string, number>): void {
    const buf = new Buf();
    for (const t of c.tiles) {
      if (!t.state) continue;
      addTile(buf, this.land, t.spec, { open: t.state === 2, winter: this.winter, deck: t.deck });
    }
    for (const e of c.ends) {
      if (this.endShown(e, flags)) buf.add(this.bufferGeo!, e.x, e.y, e.z, Math.atan2(-e.dx, -e.dz));
    }
    for (const s of c.stations) {
      const k = s.open ? 0 : 1;
      buf.add(this.signExtra![k]!, s.sx, s.sy, s.sz, 0);
      buf.add(s.lamps[k]!, s.frame.cx, 0, s.frame.cz, s.frame.yaw);
      if (!s.open) {
        const x = s.st.x + 0.5;
        const z = s.st.y + 0.5;
        buf.add(this.bufferGeo!, x, this.land.height(x, z), z, s.st.axis === 'h' ? Math.PI / 2 : 0);
      }
    }
    const geo = buf.build();
    if (c.mesh) {
      c.mesh.geometry.dispose();
      if (geo) c.mesh.geometry = geo;
      c.mesh.visible = !!geo;
    } else if (geo) {
      c.mesh = new T.Mesh(geo, this.paint.material);
      c.mesh.receiveShadow = true;
      c.mesh.name = 'rails';
      this.root.add(c.mesh);
    }
  }

  // ------------------------------------------------------------------ per frame

  update(g: Game, x: number, z: number, radius: number, alpha: number, dt: number, reduced: boolean): void {
    if (!g.c.railway || g.s.area !== 'island') {
      this.root.visible = false;
      this.cur = null;
      this.leaving = false;
      this.hideSeats();
      return;
    }
    this.root.visible = true;
    if (!this.ready) this.layout(g);
    this.syncLine(g);
    const all = !(radius > 0);
    for (const c of this.chunks) {
      if (c.mesh) c.mesh.visible = all || Math.hypot(c.cx - x, c.cz - z) < radius + c.r;
    }
    for (const s of this.stationsAll) {
      if (s.mesh) s.mesh.visible = all || Math.hypot(s.cx - x, s.cz - z) < radius + 5;
    }
    this.train(g, clamp01(alpha), Math.min(0.1, Math.max(0, dt)), reduced);
  }

  private hideSeats(): void {
    for (let i = 0; i < SEATS; i++) this.seatOn[i] = false;
  }

  private railY(x: number, z: number): number {
    return this.land.height(x, z) + (this.land.tile(x, z) === 'b' ? DECK_RAIL_TOP : RAIL_TOP);
  }

  /** The way the train comes in and goes on from the platform, along real open track where there is some. */
  private buildLane(g: Game, R: TrainRt): void {
    const rw = g.c.railway!;
    const flags = g.s.flags;
    const pts = R.pts;
    const n = pts.length / 2;
    const first = [pts[2]! - pts[0]!, pts[3]! - pts[1]!];
    const last = [pts[n * 2 - 2]! - pts[n * 2 - 4]!, pts[n * 2 - 1]! - pts[n * 2 - 3]!];
    const take = (station: string, ux: number, uz: number): number[] | null => {
      for (let si = 0; si < rw.sections.length; si++) {
        const sec = rw.sections[si]!;
        if (!this.secOpen[si] || (sec.a !== station && sec.b !== station)) continue;
        const p = sec.path;
        const m = p.length / 2;
        const at = (i: number): [number, number] => {
          const j = sec.a === station ? i : m - 1 - i;
          return [p[j * 2]!, p[j * 2 + 1]!];
        };
        const a = at(0);
        const b = at(1);
        if (b[0] - a[0] !== ux || b[1] - a[1] !== uz) continue;
        const out: number[] = [];
        for (let i = 1; i < Math.min(m, PRE + 1); i++) {
          const t = at(i);
          const f = this.flagAt(t[0] + 0.5, t[1] + 0.5);
          if (f && !flags[f]) break;
          out.push(t[0] + 0.5, t[1] + 0.5);
        }
        if (out.length >= 6) return out;
      }
      return null;
    };
    const pre = take(R.via[0]!, -first[0]!, -first[1]!);
    const suf = take(R.via[R.via.length - 1]!, last[0]!, last[1]!);
    const out: number[] = [];
    if (pre) for (let i = pre.length / 2 - 1; i >= 0; i--) out.push(pre[i * 2]!, pre[i * 2 + 1]!);
    for (let i = 0; i < pts.length; i++) out.push(pts[i]!);
    if (suf) for (let i = 0; i < suf.length; i++) out.push(suf[i]!);
    this.lane = { pts: out, n: out.length / 2, pre: pre ? pre.length / 2 : 0 };
    this.hasPre = !!pre;
    this.hasSuf = !!suf;
  }

  private train(g: Game, alpha: number, dt: number, reduced: boolean): void {
    const R = g.rt.train ?? null;
    if (R) {
      if (R !== this.cur) {
        this.cur = R;
        this.leaving = false;
        this.buildLane(g, R);
        this.faceOk.fill(false);
        this.prevD = Number.NaN;
        this.roll = 0;
      }
    } else if (this.cur && !this.leaving) {
      if (this.cur.phase === 'off') {
        this.leaving = true;
        this.leaveT = 0;
      } else this.cur = null;
    }
    const C = this.cur;
    this.hideSeats();
    if (!C) {
      this.showTrain(false);
      this.stepPuffs(dt, reduced);
      return;
    }
    const lag = (1 - alpha) / 60;
    this.dtNow = dt;
    let d = 0;
    let moving = true;
    if (!R) {
      this.leaveT += dt;
      const sh = 0.5 * LEAVE_ACC * this.leaveT * this.leaveT;
      const fwd = this.hasSuf || C.len < C.pts.length / 2 - 1;
      d = fwd ? C.len + sh : C.len - sh;
      if (sh > LEAVE_DIST) {
        this.cur = null;
        this.leaving = false;
        this.showTrain(false);
        this.stepPuffs(dt, reduced);
        return;
      }
    } else if (R.phase === 'in') {
      const k = clamp01((R.t - lag) / IN_SECS);
      const sh = APPROACH * (1 - k) * (1 - k);
      d = this.hasPre ? -sh : sh;
      moving = k < 1;
    } else if (R.phase === 'on') {
      d = 0;
      moving = false;
    } else if (R.phase === 'ride') {
      d = rideDistance(R, R.rideT - lag);
    } else {
      d = R.len;
      moving = false;
    }
    const L = this.lane;
    const flips = place(L, C, d, 0, this.pa);
    const sgn = flips % 2 ? -1 : 1;
    if (Number.isNaN(this.prevD)) this.prevD = d;
    const step = d - this.prevD;
    this.prevD = d;
    this.roll += Math.max(-1, Math.min(1, step)) * sgn;
    const v = dt > 0 ? Math.abs(step) / dt : 0;
    this.speed += (Math.min(v, 9) - this.speed) * Math.min(1, dt * 8);
    if (!moving) this.speed *= 0.9;
    if (!reduced) this.sway += dt * (4 + this.speed * 0.9);
    const swayK = reduced ? 0 : Math.min(1, this.speed / 3);

    const riders = C.npcs.length + C.animals.length;
    const nCars = Math.min(MAX_CARS, 1 + Math.max(1, riders));
    let wi = 0;
    let bi = 0;
    // ---- the engine
    const eo = ENGINE_AHEAD;
    place(L, C, d, eo + DRIVER_Z[0], this.pa);
    place(L, C, d, eo + DRIVER_Z[1], this.pb);
    this.body(this.pa, this.pb, DRIVER_Z[0], DRIVER_Z[1], this.sway, swayK, 0.7);
    this.mE.compose(this.vs, this.qB, ONE);
    this.engine.matrix.copy(this.mE);
    this.engine.matrixWorldNeedsUpdate = true;
    this.engine.visible = true;
    const pitch = this.eul.x;
    // drivers sit in the body frame (the rods are drawn there); the pony truck follows its own rails
    for (const z of DRIVER_Z) {
      this.v.set(0, DRIVER_R, z).applyMatrix4(this.mE);
      this.setWheel(wi++, this.v.x, this.v.y, this.v.z, this.qB, DRIVER_R, this.roll / DRIVER_R);
    }
    place(L, C, d, eo + PONY_Z, this.pc);
    this.truck(wi++, this.pc, pitch, sgn, PONY_R, this.roll / PONY_R);
    // rods: coupling rod, connecting rod, piston rod and crosshead each side
    const spin = this.roll / DRIVER_R;
    for (const s of [1, -1]) {
      const phi = spin + (s > 0 ? 0 : Math.PI / 2);
      const cphi = Math.cos(phi);
      const sphi = Math.sin(phi);
      const y1 = DRIVER_R + CRANK * cphi;
      const z1 = DRIVER_Z[0] + CRANK * sphi;
      const z2 = DRIVER_Z[1] + CRANK * sphi;
      this.bar(bi++, s * COUPLING_X, y1, z1, 0, 0.022, 0.028, z2 - z1);
      const dz = Math.sqrt(CON_ROD * CON_ROD - CRANK * CRANK * cphi * cphi);
      const zc = z2 + dz;
      this.bar(bi++, s * ROD_X, y1, z2, Math.asin((CRANK * cphi) / CON_ROD), 0.02, 0.034, CON_ROD);
      this.bar(bi++, s * ROD_X, DRIVER_R, zc, 0, 0.012, 0.012, Math.max(0.01, CYL_Z - zc));
      this.bar(bi++, s * ROD_X, DRIVER_R, zc - 0.03, 0, 0.034, 0.04, 0.05);
    }
    // ---- the coaches
    for (let i = 0; i < nCars; i++) {
      const o = -CAR_GAP * i;
      place(L, C, d, o - COACH_AXLE, this.pa);
      const ya = this.railY(this.pa.x, this.pa.z);
      place(L, C, d, o + COACH_AXLE, this.pb);
      const yb = this.railY(this.pb.x, this.pb.z);
      this.body(this.pa, this.pb, -COACH_AXLE, COACH_AXLE, this.sway + i * 1.7, swayK, 0.45, ya, yb);
      this.mT.compose(this.vs, this.qB, ONE);
      this.coaches.setMatrixAt(i, this.mT);
      const yaw = this.eul.y;
      this.seat(i, this.vs.x, this.vs.y + COACH_FLOOR, this.vs.z, yaw + (sgn < 0 ? Math.PI : 0));
      const cushion = this.seats[i]!.bench;
      this.v.set(0, COACH_FLOOR + 0.289, -0.341).applyMatrix4(this.mT);
      cushion.dx = this.v.x - this.vs.x;
      cushion.dy = this.v.y - this.vs.y - COACH_FLOOR;
      cushion.dz = this.v.z - this.vs.z;
      cushion.yaw = yaw;
      cushion.weight = 1;
      for (const z of [-COACH_AXLE, COACH_AXLE]) {
        this.v.set(0, COACH_R, z).applyMatrix4(this.mT);
        this.setWheel(wi++, this.v.x, this.v.y, this.v.z, this.qB, COACH_R, this.roll / COACH_R);
      }
    }
    this.coaches.count = nCars;
    this.coaches.instanceMatrix.needsUpdate = true;
    this.coaches.visible = true;
    this.wheels.count = wi;
    this.wheels.instanceMatrix.needsUpdate = true;
    this.wheels.visible = true;
    this.bars.count = bi;
    this.bars.instanceMatrix.needsUpdate = true;
    if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
    this.bars.visible = true;
    this.seating(g, C, R, lag);
    // ---- steam
    this.v.set(CHIMNEY[0], CHIMNEY[1], CHIMNEY[2]).applyMatrix4(this.mE);
    this.steam(dt, reduced, moving);
    this.stepPuffs(dt, reduced);
  }

  private showTrain(on: boolean): void {
    this.engine.visible = on;
    this.coaches.visible = on;
    this.wheels.visible = on;
    this.bars.visible = on;
  }

  /**
   * A vehicle's body from two points on the rails (its reference axles, at local z za and zb). Leaves the body
   * quaternion in qB, its origin in vs and Euler angles (pitch x, yaw y) in eul. Rail top is local y = 0.
   */
  private body(
    a: Pt,
    b: Pt,
    za: number,
    zb: number,
    phase: number,
    swayK: number,
    rollAmp: number,
    ya = Number.NaN,
    yb = Number.NaN,
  ): void {
    const y0 = Number.isNaN(ya) ? this.railY(a.x, a.z) : ya;
    const y1 = Number.isNaN(yb) ? this.railY(b.x, b.z) : yb;
    const fx = b.x - a.x;
    const fz = b.z - a.z;
    const hl = Math.hypot(fx, fz) || 1e-6;
    const k = (0 - za) / (zb - za);
    const pitch = Math.atan2(y1 - y0, hl);
    const roll = Math.sin(phase) * 0.012 * rollAmp * swayK;
    this.eul.set(-pitch, Math.atan2(fx, fz), roll, 'YXZ');
    this.qB.setFromEuler(this.eul);
    this.vs.set(a.x + fx * k, y0 + (y1 - y0) * k + Math.abs(Math.sin(phase * 2)) * 0.004 * swayK, a.z + fz * k);
  }

  private setWheel(i: number, x: number, y: number, z: number, q: T.Quaternion, r: number, spin: number): void {
    this.qS.setFromAxisAngle(X_AXIS, spin);
    this.qW.copy(q).multiply(this.qS);
    this.mL.compose(this.v.set(x, y, z), this.qW, this.vsc(GAUGE / 2, r, r));
    this.wheels.setMatrixAt(i, this.mL);
  }

  private readonly sc = new T.Vector3();
  private vsc(x: number, y: number, z: number): T.Vector3 {
    return this.sc.set(x, y, z);
  }

  /** An axle that follows its own rails (the pony truck). */
  private truck(i: number, p: Pt, pitch: number, sgn: number, r: number, spin: number): void {
    const y = this.railY(p.x, p.z) + r;
    this.eul.set(pitch, Math.atan2(p.dx * sgn, p.dz * sgn), 0, 'YXZ');
    this.qR.setFromEuler(this.eul);
    this.setWheel(i, p.x, y, p.z, this.qR, r, spin);
  }

  /** A rod: a bar from (x, y, z) in the engine's frame, tilted about X, scaled to its section and length. */
  private bar(i: number, x: number, y: number, z: number, tilt: number, sx: number, sy: number, len: number): void {
    this.qS.setFromAxisAngle(X_AXIS, tilt);
    this.mL.compose(this.v.set(x, y, z), this.qS, this.vsc(sx, sy, len));
    this.mT.multiplyMatrices(this.mE, this.mL);
    this.bars.setMatrixAt(i, this.mT);
    const k = i % 4;
    this.col.setRGB(k === 0 ? 1.3 : 1, k === 0 ? 1.05 : 1, k === 0 ? 0.65 : 1);
    this.bars.setColorAt(i, this.col);
  }

  private seat(i: number, x: number, y: number, z: number, yaw: number): void {
    if (i >= SEATS) return;
    const s = this.seats[i]!;
    s.x = x;
    s.y = y;
    s.z = z;
    // riders turn round (rather than snap) when the train turns back at a station
    if (!this.faceOk[i]) {
      this.faceOk[i] = true;
      this.face[i] = yaw;
    } else {
      const df = Math.atan2(Math.sin(yaw - this.face[i]!), Math.cos(yaw - this.face[i]!));
      const mx = TURN_RATE * this.dtNow;
      this.face[i] = this.face[i]! + Math.max(-mx, Math.min(mx, df));
    }
    s.yaw = this.face[i]!;
    this.seatOn[i] = false;
    // (made available by seating(), once the phase is known)
    this.carSeat[i * 4] = x;
    this.carSeat[i * 4 + 1] = y;
    this.carSeat[i * 4 + 2] = z;
    this.carSeat[i * 4 + 3] = this.face[i]!;
  }
  private readonly carSeat = new Float32Array(SEATS * 4);

  /** Centre a sightline on every carriage through bends. A circle around
   * the hero alone would let the cottage cover the engine or the last car. */
  reveal(camera: T.Camera, focus: T.Vector4, slots: T.Vector4[]): number {
    if (!this.engine.visible || !this.root.visible) return 0;
    const engine = this.engine.matrix.elements;
    focus.set(engine[12]!, engine[13]! + 0.74, engine[14]!, 1).applyMatrix4(camera.matrixWorldInverse);
    focus.w = 1.44;
    const n = Math.min(slots.length, this.coaches.count);
    for (let i = 0; i < n; i++) {
      const car = slots[i]!,
        j = i * 4;
      car
        .set(this.carSeat[j]!, this.carSeat[j + 1]! + 0.53, this.carSeat[j + 2]!, 1)
        .applyMatrix4(camera.matrixWorldInverse);
      car.w = 1.38;
    }
    return n;
  }
  private readonly face: number[] = [0, 0, 0, 0, 0];
  private readonly faceOk: boolean[] = [false, false, false, false, false];
  private dtNow = 0;

  /** Which riders are in their seats now, and the little hop while they climb in or out. */
  private seating(g: Game, C: TrainRt, R: TrainRt | null, lag: number): void {
    if (!R) return;
    const n = 1 + C.npcs.length + C.animals.length;
    const cs = this.carSeat;
    const phase = R.phase;
    if (phase === 'on' && this.onCaptured !== R) {
      this.onCaptured = R;
      for (let i = 1; i < n; i++) {
        const k = i <= C.npcs.length ? C.npcs[i - 1]! : C.animals[i - 1 - C.npcs.length]!;
        let ax = cs[i * 4]!;
        let az = cs[i * 4 + 2]!;
        if (i <= C.npcs.length) {
          for (const a of g.rt.npcs)
            if (a.k === k) {
              ax = a.x;
              az = a.y;
            }
        } else {
          for (const a of g.rt.beasts)
            if (a.k === k) {
              ax = a.x;
              az = a.y;
            }
        }
        this.onStart[i * 2] = ax;
        this.onStart[i * 2 + 1] = az;
      }
    }
    for (let i = 0; i < n && i < SEATS; i++) {
      const s = this.seats[i]!;
      if (phase === 'ride' || (i > 0 && phase === 'off')) {
        this.seatOn[i] = true;
        continue;
      }
      let k = -1;
      let x0 = 0;
      let z0 = 0;
      let x1 = cs[i * 4]!;
      let z1 = cs[i * 4 + 2]!;
      let into = true;
      if (phase === 'on') {
        k = clamp01((R.t - lag - i * 0.07) / (HOP_SECS - 0.2));
        if (i === 0) {
          x0 = R.x0;
          z0 = R.y0;
        } else {
          x0 = this.onStart[i * 2]!;
          z0 = this.onStart[i * 2 + 1]!;
        }
      } else if (phase === 'off' && i === 0) {
        k = clamp01((R.t - lag) / HOP_SECS);
        const to = this.rw!.stations.find((q) => q.id === R.to);
        x0 = x1;
        z0 = z1;
        x1 = to?.px ?? x1;
        z1 = to?.py ?? z1;
        into = false;
      }
      if (k < 0) continue;
      const e = ease(k);
      s.bench.weight = into ? e : 1 - e;
      const px = x0 + (x1 - x0) * e;
      const pz = z0 + (z1 - z0) * e;
      const floor = cs[i * 4 + 1]!;
      const ground = this.land.height(px, pz);
      s.x = px;
      s.z = pz;
      s.y = (into ? ground + (floor - ground) * e : floor + (ground - floor) * e) + Math.sin(Math.PI * k) * HOP_LIFT;
      s.yaw = cs[i * 4 + 3]!;
      this.seatOn[i] = true;
    }
  }

  // ------------------------------------------------------------------ steam

  private rnd(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 8) / 16777216;
  }

  private puff(x: number, y: number, z: number, size: number, up: number, life: number): void {
    const i = this.nextPuff;
    this.nextPuff = (i + 1) % PUFFS;
    this.pAge[i] = 0;
    this.pLife[i] = life;
    this.pSize[i] = size;
    this.pPos[i * 3] = x;
    this.pPos[i * 3 + 1] = y;
    this.pPos[i * 3 + 2] = z;
    this.pVel[i * 3] = (this.rnd() - 0.5) * 0.12 - 0.16;
    this.pVel[i * 3 + 1] = up * (0.8 + this.rnd() * 0.4);
    this.pVel[i * 3 + 2] = (this.rnd() - 0.5) * 0.12 - 0.03;
    this.live++;
  }

  /** A chuff each quarter turn of the drivers (at most ten a second), a gentle wisp while standing. */
  private steam(dt: number, reduced: boolean, moving: boolean): void {
    this.cool -= dt;
    const q = Math.floor(this.roll / DRIVER_R / (Math.PI / 2));
    const crossed = q !== this.chuff;
    this.chuff = q;
    const px = this.v.x;
    const py = this.v.y;
    const pz = this.v.z;
    const sz = 0.132 / (1 + this.speed * 0.061);
    if (moving && this.speed > 0.4) {
      if (crossed && this.cool <= 0) {
        this.cool = reduced ? 0.22 : 0.1;
        this.puff(px, py, pz, sz * (this.winter ? 1.15 : 1), 0.5, 1.25);
      }
    } else {
      this.idleT -= dt;
      if (this.idleT <= 0) {
        this.idleT = reduced ? 1.4 : 0.7;
        this.puff(px, py, pz, 0.121, 0.56, 1.83);
      }
    }
  }

  private stepPuffs(dt: number, reduced: boolean): void {
    if (this.live <= 0) {
      this.puffs.visible = false;
      return;
    }
    this.puffs.visible = true;
    let live = 0;
    const grow = reduced ? 0.7 : 1.1;
    for (let i = 0; i < PUFFS; i++) {
      const life = this.pLife[i]!;
      let age = this.pAge[i]!;
      if (age >= life) {
        this.mL.makeScale(0, 0, 0);
        this.puffs.setMatrixAt(i, this.mL);
        continue;
      }
      age += dt;
      this.pAge[i] = age;
      const t = age / life;
      if (t >= 1) {
        this.mL.makeScale(0, 0, 0);
        this.puffs.setMatrixAt(i, this.mL);
        continue;
      }
      live++;
      const p = this.pPos;
      const vv = this.pVel;
      p[i * 3] = p[i * 3]! + vv[i * 3]! * dt;
      p[i * 3 + 1] = p[i * 3 + 1]! + vv[i * 3 + 1]! * dt;
      p[i * 3 + 2] = p[i * 3 + 2]! + vv[i * 3 + 2]! * dt;
      vv[i * 3 + 1] = vv[i * 3 + 1]! * (1 - dt * 0.5);
      const size = this.pSize[i]! * (1 + grow * Math.sqrt(t) * 3.14);
      this.mL.compose(
        this.v.set(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!),
        this.qS.identity(),
        this.vsc(size, size * 0.9, size),
      );
      this.puffs.setMatrixAt(i, this.mL);
      this.col.setRGB((1 - t) ** 1.3 * 0.89, t, (i * 0.344) % 1);
      this.puffs.setColorAt(i, this.col);
    }
    this.live = live;
    this.puffs.instanceMatrix.needsUpdate = true;
    if (this.puffs.instanceColor) this.puffs.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------ release

  dispose(): void {
    this.root.removeFromParent();
    for (const c of this.chunks) c.mesh?.geometry.dispose();
    for (const s of this.stationsAll) {
      s.mesh?.geometry.dispose();
      s.lamps[0].dispose();
      s.lamps[1].dispose();
    }
    this.bufferGeo?.dispose();
    this.signGeo?.dispose();
    this.signExtra?.[0].dispose();
    this.signExtra?.[1].dispose();
    for (const g of this.geos) g.dispose();
    this.coaches.dispose();
    this.wheels.dispose();
    this.bars.dispose();
    this.puffs.dispose();
    this.puffMat.dispose();
    this.root.clear();
    this.chunks.length = 0;
    this.stationsAll.length = 0;
    this.ready = false;
    this.cur = null;
  }
}
