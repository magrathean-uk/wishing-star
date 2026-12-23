// Package 90 (D111): the island railway as drawn. The track (the game's rail picture, and a bend warped from it once),
// rusty and stopped short at a broken bridge while that part is shut; a plank platform at each station with a little
// train on its sign; and the train itself: the toy train's engine and open carriages, bigger, rocking on its wheels
// and puffing as it goes, with her (and her friends) sitting in the carriages. Track pieces near the camera come from
// a pool and are refreshed only when the camera moves a tile or the line changes, so nothing is made every frame.
import type Phaser from 'phaser';
import {
  CAR_GAP,
  consistPoint,
  ENGINE_AHEAD,
  HOP_SECS,
  IN_SECS,
  lineKey,
  openStations,
  rideDistance,
  trackOpen,
  trackPoint,
} from '../../core/train.ts';
import type { Game, RailStation, TrainRt } from '../../core/types.ts';
import { worldFrame } from '../assets.ts';
import { drawPicture } from '../picture.ts';
import type { Fx } from './fx.ts';

const T = 64;
/** stored art is 1.5 times screen size */
const ART_SCALE = 1 / 1.5;
/** the train is drawn this much bigger than the toy */
const TRAIN_SCALE = 1.45;
/** where the toy train's picture splits into engine and carriage, and its chimney's top (in its atlas frame) */
const SPLIT = 116;
const CHIMNEY = { x: 38, y: 24 };
/** how high a rider sits up in a carriage, in pixels above the track */
export const SEAT_LIFT = 20;
/** the track and the platforms lie on the ground: under everything that stands, over the bridge decks */
const DEPTH_TRACK = -860;
const DEPTH_PLATFORM = -862;
/** seconds the train takes to pull away after she gets off */
const LEAVE_SECS = 1.8;
const RUST = 0xa07a5a;
const BEND_KEY = 'rail_bend';
const BEND_HD_KEY = 'rail_bend_hd';
const BUFFER_KEY = 'rail_buffer';

/** Source rectangle for a frame whose HD image holds more texels than its logical atlas size. */
export function railSource(frame: {
  cutX: number;
  cutY: number;
  cutWidth: number;
  cutHeight: number;
  source: { width: number; image: { width: number } };
}): { scale: number; x: number; y: number; width: number; height: number } {
  const scale = frame.source.image.width / frame.source.width;
  return {
    scale,
    x: frame.cutX * scale,
    y: frame.cutY * scale,
    width: frame.cutWidth * scale,
    height: frame.cutHeight * scale,
  };
}

/** One piece of track on one tile: straight ('v', 'h') or a bend joining two sides ('es', 'sw', 'wn', 'ne'). */
interface Piece {
  x: number;
  y: number;
  kind: string;
  /** the sections it belongs to (indices); none for a station's own run past its last section */
  secs: number[];
  /** a station's own run: open with its station */
  station: string;
  /** on a bridge's deck: that bridge's flag (not drawn until it is built), or '' */
  bridge: string;
}

/** A point along the route, reused (no allocation per frame). */
const P = { x: 0, y: 0, dx: 0, dy: 0 };

export class RailwayView {
  private scene: Phaser.Scene;
  private fx: Fx;
  private pieces: Piece[] = [];
  /** dead ends of the track and the closed ends at broken bridges: little buffer stops */
  private ends: { x: number; y: number; ang: number; bridge: string }[] = [];
  private pool: Phaser.GameObjects.Image[] = [];
  private used: Phaser.GameObjects.Image[] = [];
  private plats: Phaser.GameObjects.Image[] = [];
  private badges: Phaser.GameObjects.Image[] = [];
  private shut: Phaser.GameObjects.Image[] = [];
  private engine: Phaser.GameObjects.Image | null = null;
  private cars: Phaser.GameObjects.Image[] = [];
  /** what the laid track was laid for: the camera's tile box, the world's revision and the line */
  private box = [0, 0, 0, 0];
  private rev = -1;
  private line = '';
  private laid = false;
  private open: string[] = [];
  private secOpen: boolean[] = [];
  private area = '';
  private puffT = 0;
  private rock = 0;
  /** the ride she just got off, while the train pulls away */
  private leaving: TrainRt | null = null;
  private leaveT = 0;
  private last: TrainRt | null = null;
  /** the drawn distance along the route of her seat this frame (the World puts her and her friends from it) */
  private seatD = 0;
  private ride: TrainRt | null = null;
  /** the ride being drawn (the one under way, or the one pulling away), how see-through, and whether it rolls */
  private drawn: TrainRt | null = null;
  private alpha = 1;
  private moving = false;
  private right = false;
  private texReady = false;
  private bendKey = '';
  private bendSource: Phaser.Textures.TextureSource | null = null;
  private bendX = -1;
  private bendY = -1;

  constructor(scene: Phaser.Scene, fx: Fx) {
    this.scene = scene;
    this.fx = fx;
  }

  /** Find a resident railway picture without treating a generated stand-in as source art. */
  private picturePage(name: string): string | undefined {
    const picture = worldFrame(this.scene, name, 96, 96);
    if (picture.frame === name && this.scene.textures.get(picture.key).has(name)) return picture.key;
    return undefined;
  }

  /** The island's track pieces and station pictures, made once each time she comes out onto the island. */
  private build(g: Game): void {
    this.clear();
    const rw = g.c.railway;
    if (!rw) return;
    const byTile = new Map<number, Piece[]>();
    const add = (x: number, y: number, kind: string, sec: number, station: string, bridge: string) => {
      const k = y * 1000 + x;
      let list = byTile.get(k);
      if (!list) byTile.set(k, (list = []));
      const p = list.find((q) => q.kind === kind);
      if (p) {
        if (sec >= 0 && !p.secs.includes(sec)) p.secs.push(sec);
        if (station && !p.station) p.station = station;
        return;
      }
      const piece: Piece = { x, y, kind, secs: sec >= 0 ? [sec] : [], station, bridge };
      list.push(piece);
      this.pieces.push(piece);
    };
    const isle = g.c.areas.island!;
    // the flag of the bridge over a tile, or ''
    const bridgeAt = (x: number, y: number): string => {
      for (const b of isle.barriers)
        if (x >= b.rect.x && y >= b.rect.y && x < b.rect.x + b.rect.w && y < b.rect.y + b.rect.h) return b.flag;
      return '';
    };
    const side = (dx: number, dy: number): string => (dx > 0 ? 'e' : dx < 0 ? 'w' : dy > 0 ? 's' : 'n');
    const BENDS: Record<string, string> = {
      es: 'es',
      se: 'es',
      sw: 'sw',
      ws: 'sw',
      wn: 'wn',
      nw: 'wn',
      ne: 'ne',
      en: 'ne',
    };
    rw.sections.forEach((sec, si) => {
      const p = sec.path;
      const n = p.length / 2;
      for (let i = 0; i < n; i++) {
        const x = p[i * 2]!;
        const y = p[i * 2 + 1]!;
        // the sides this tile joins: towards the tile before and the tile after (a stop carries straight on)
        const bx = i > 0 ? p[i * 2 - 2]! - x : x - p[i * 2 + 2]!;
        const by = i > 0 ? p[i * 2 - 1]! - y : y - p[i * 2 + 3]!;
        const ax = i < n - 1 ? p[i * 2 + 2]! - x : x - p[i * 2 - 2]!;
        const ay = i < n - 1 ? p[i * 2 + 3]! - y : y - p[i * 2 - 1]!;
        const a = side(bx, by);
        const b = side(ax, ay);
        const kind =
          (a === 'n' || a === 's') && (b === 'n' || b === 's')
            ? 'v'
            : (a === 'e' || a === 'w') && (b === 'e' || b === 'w')
              ? 'h'
              : BENDS[a + b]!;
        add(x, y, kind, si, '', bridgeAt(x, y));
      }
    });
    // each station's straight run, so the train stands on rails at the platform; a buffer stop where it ends
    const has = (x: number, y: number) => byTile.has(y * 1000 + x);
    for (const st of rw.stations) {
      const ax = st.axis === 'h' ? 1 : 0;
      const ay = 1 - ax;
      for (let i = -2; i <= 2; i++) add(st.x + ax * i, st.y + ay * i, st.axis, -1, st.id, '');
      for (const s of [-1, 1]) {
        const x = st.x + ax * 3 * s;
        const y = st.y + ay * 3 * s;
        if (!has(x, y))
          this.ends.push({
            x: st.x + ax * 2.62 * s,
            y: st.y + ay * 2.62 * s,
            ang: st.axis === 'h' ? 90 : 0,
            bridge: '',
          });
      }
    }
    // the track stops short of a broken bridge, with a buffer stop on each bank
    for (const sec of rw.sections) {
      if (!sec.bridge) continue;
      const p = sec.path;
      for (let i = 2; i < p.length; i += 2) {
        const was = bridgeAt(p[i - 2]!, p[i - 1]!);
        const now = bridgeAt(p[i]!, p[i + 1]!);
        if (!!was === !!now) continue;
        // the last tile off the bridge, pulled towards it
        const ox = now ? p[i - 2]! : p[i]!;
        const oy = now ? p[i - 1]! : p[i + 1]!;
        const dx = (now ? p[i]! : p[i - 2]!) - ox;
        const dy = (now ? p[i + 1]! : p[i - 1]!) - oy;
        this.ends.push({
          x: ox + 0.5 + dx * 0.12 - 0.5,
          y: oy + 0.5 + dy * 0.12 - 0.5,
          ang: dx ? 90 : 0,
          bridge: was || now,
        });
      }
    }
    this.texReady = this.makeTextures();
    for (const st of rw.stations) this.makeStation(st);
  }

  /** The bend (warped once from the straight rail picture), the buffer stop and the train. True once all are made. */
  private makeTextures(): boolean {
    const tm = this.scene.textures;
    this.syncRailBend();
    if (!tm.exists(BUFFER_KEY)) {
      const gr = this.scene.make.graphics({ x: 0, y: 0 }, false);
      // a buffer stop seen from above: two wooden posts and a red and white beam
      gr.fillStyle(0x3b2a1a, 1).fillRect(4, 10, 12, 14).fillRect(48, 10, 12, 14);
      gr.fillStyle(0x8a5a2e, 1).fillRect(6, 12, 8, 10).fillRect(50, 12, 8, 10);
      gr.fillStyle(0x3b2a1a, 1).fillRoundedRect(0, 2, 64, 12, 4);
      for (let i = 0; i < 4; i++) gr.fillStyle(i % 2 ? 0xffffff : 0xe63946, 1).fillRect(2 + i * 15, 4, 15, 8);
      gr.generateTexture(BUFFER_KEY, 64, 26);
      gr.destroy();
    }
    // the engine and a carriage, cut from the toy train's picture
    const tp = this.picturePage('toy_train');
    if (tp) {
      const tex = tm.get(tp);
      if (tex.has('toy_train') && !tex.has('train_engine')) {
        const base = tex.get('toy_train');
        tex.add('train_engine', base.sourceIndex, base.cutX, base.cutY, SPLIT, base.cutHeight);
        tex.add('train_car', base.sourceIndex, base.cutX + SPLIT, base.cutY, base.cutWidth - SPLIT, base.cutHeight);
      }
    }
    return !!this.bendKey && !!tp && tm.get(tp).has('train_car');
  }

  /** Select a bend made from the same source density as the straight rail. */
  private syncRailBend(): void {
    const tm = this.scene.textures;
    const page = this.picturePage('rail');
    if (page && tm.exists(page)) {
      const fr = tm.getFrame(page, 'rail');
      const src = fr?.source.image as HTMLImageElement | undefined;
      if (fr && src) {
        if (
          fr.source === this.bendSource &&
          fr.cutX === this.bendX &&
          fr.cutY === this.bendY &&
          tm.exists(this.bendKey)
        )
          return;
        const source = railSource(fr as unknown as Parameters<typeof railSource>[0]);
        const dense = source.scale >= 1.5;
        const key = dense ? BEND_HD_KEY : BEND_KEY;
        this.bendSource = fr.source;
        this.bendX = fr.cutX;
        this.bendY = fr.cutY;
        if (tm.exists(key)) {
          if (key !== this.bendKey) {
            this.bendKey = key;
            this.laid = false;
          }
          return;
        }
        const S = dense ? 192 : 96;
        const inC = document.createElement('canvas');
        inC.width = S;
        inC.height = S;
        const ic = inC.getContext('2d')!;
        drawPicture(ic, src, source.x, source.y, source.width, source.height, 0, 0, S, S);
        const sp = ic.getImageData(0, 0, S, S).data;
        const tex = tm.createCanvas(key, S, S)!;
        const oc = tex.getContext();
        const out = oc.createImageData(S, S);
        const op = out.data;
        // the straight piece bent round the bottom right corner: it joins the bottom edge to the right edge
        for (let oy = 0; oy < S; oy++)
          for (let ox = 0; ox < S; ox++) {
            const dx = S - (ox + 0.5);
            const dy = S - (oy + 0.5);
            const r = Math.hypot(dx, dy);
            const sx = Math.floor(S / 2 + (S / 2 - r));
            const sy = Math.floor((Math.atan2(dy, dx) / (Math.PI / 2)) * S);
            if (sx < 0 || sx >= S || sy < 0 || sy >= S) continue;
            const i = (oy * S + ox) * 4;
            const j = (sy * S + sx) * 4;
            op[i] = sp[j]!;
            op[i + 1] = sp[j + 1]!;
            op[i + 2] = sp[j + 2]!;
            op[i + 3] = sp[j + 3]!;
          }
        oc.putImageData(out, 0, 0);
        tex.refresh();
        this.bendKey = key;
        this.laid = false;
      }
    }
  }

  private makeStation(st: RailStation): void {
    const sc = this.scene;
    const fr = worldFrame(sc, 'bridge_jetty', 216, 88);
    const cx = (st.plat.x + st.plat.w / 2) * T;
    const cy = (st.plat.y + st.plat.h / 2) * T;
    const p = sc.add.image(cx, cy, fr.key, fr.frame).setDepth(DEPTH_PLATFORM);
    // three tiles of planks along the track, a little wider than the tiles
    p.setDisplaySize(3 * T + 10, T + 14);
    if (st.axis === 'v') p.setAngle(90);
    this.plats.push(p);
    // a little train on the station's sign board
    const tp = this.picturePage('toy_train');
    if (tp) {
      const b = sc.add
        .image((st.sx + 0.5) * T, (st.sy + 0.5) * T - 30, tp, 'toy_train')
        .setScale(0.2)
        .setDepth((st.sy + 1) * T + 2);
      this.badges.push(b);
    }
    const shut = sc.add
      .image(cx, cy, BUFFER_KEY)
      .setDepth(DEPTH_PLATFORM + 1)
      .setAngle(st.axis === 'v' ? 90 : 0)
      .setVisible(false);
    shut.setData('station', st.id);
    this.shut.push(shut);
  }

  private clear(): void {
    this.unlay();
    for (const img of [...this.plats, ...this.badges, ...this.shut]) img.destroy();
    this.plats.length = 0;
    this.badges.length = 0;
    this.shut.length = 0;
    this.pieces.length = 0;
    this.ends.length = 0;
    this.laid = false;
    this.line = '';
    this.rev = -1;
  }

  /**
   * Where seat `i` (0 hers, then her friends' in turn) is drawn this frame, in world pixels, while the rules have that
   * rider in the train (riding; her friends also while she climbs out). False otherwise.
   */
  seat(i: number, out: { x: number; y: number }): boolean {
    const R = this.ride;
    if (!R || !(R.phase === 'ride' || (i > 0 && R.phase === 'off'))) return false;
    if (i) consistPoint(R, this.seatD, -CAR_GAP * i, P);
    else trackPoint(R.pts, this.seatD, P);
    out.x = P.x * T;
    out.y = P.y * T;
    return true;
  }

  /** How high she is lifted while she climbs in or out (pixels), or 0. */
  hopLift(g: Game, lag: number): number {
    const R = g.rt.train;
    if (!R || (R.phase !== 'on' && R.phase !== 'off')) return 0;
    const k = Math.max(0, Math.min(1, (R.t - lag) / HOP_SECS));
    const seat = R.phase === 'on' ? k : 1 - k;
    return SEAT_LIFT * seat + Math.sin(Math.PI * k) * 22;
  }

  update(g: Game, cam: Phaser.Cameras.Scene2D.Camera, dt: number, still: boolean): void {
    const s = g.s;
    if (s.area !== this.area) {
      this.area = s.area;
      // (a train pulling away is left behind)
      this.leaving = null;
      if (s.area === 'island') this.build(g);
      else this.clear();
    }
    // the art may come a moment after she does: try again until it is all made
    if (!this.texReady && s.area === 'island' && this.makeTextures()) this.build(g);
    if (s.area !== 'island' || !g.c.railway) {
      this.hideTrain();
      this.ride = null;
      return;
    }
    this.syncRailBend();
    // the track near the camera, laid again when the view moves a tile or the world changes (a bridge is built)
    const x0 = Math.floor(cam.worldView.x / T) - 2;
    const y0 = Math.floor(cam.worldView.y / T) - 2;
    const x1 = Math.ceil((cam.worldView.x + cam.worldView.width) / T) + 2;
    const y1 = Math.ceil((cam.worldView.y + cam.worldView.height) / T) + 2;
    const b = this.box;
    if (g.rt.worldRev !== this.rev) {
      this.rev = g.rt.worldRev;
      // the open track and which bridges are built (a bridge may be built before the track to it opens)
      const rw = g.c.railway!;
      let line = lineKey(g);
      for (const sec of rw.sections) if (sec.needs) line += g.s.flags[sec.needs] ? 'b' : '-';
      if (line !== this.line) {
        this.line = line;
        this.laid = false;
        // which stations and sections are open: worked out here, once each time the line changes
        this.open = openStations(g);
        this.secOpen.length = 0;
        for (const sec of rw.sections) this.secOpen.push(trackOpen(g, sec, this.open));
      }
    }
    if (!this.laid || b[0] !== x0 || b[1] !== y0 || b[2] !== x1 || b[3] !== y1) {
      b[0] = x0;
      b[1] = y0;
      b[2] = x1;
      b[3] = y1;
      this.laid = true;
      this.lay(g, x0, y0, x1, y1);
    }
    this.drawTrain(dt, still);
  }

  /** Another game was loaded: forget this one's line and train. */
  reset(): void {
    this.clear();
    this.area = '';
    this.leaving = null;
    this.last = null;
    this.ride = null;
    this.drawn = null;
    this.hideTrain();
  }

  /** Every laid piece back to the pool. */
  private unlay(): void {
    for (const img of this.used) {
      img.setVisible(false);
      this.pool.push(img);
    }
    this.used.length = 0;
  }

  private take(): Phaser.GameObjects.Image {
    const img = this.pool.pop() ?? this.scene.add.image(0, 0, '__DEFAULT');
    this.used.push(img);
    return img.setVisible(true).setAlpha(1).setAngle(0).setTint(0xffffff).setFlipX(false).setScale(1);
  }

  private lay(g: Game, x0: number, y0: number, x1: number, y1: number): void {
    this.unlay();
    const open = this.open;
    const secOpen = this.secOpen;
    const railPage = this.picturePage('rail');
    const bend = this.bendKey && this.scene.textures.exists(this.bendKey);
    for (const p of this.pieces) {
      if (p.x < x0 || p.y < y0 || p.x > x1 || p.y > y1) continue;
      const on = p.station
        ? open.includes(p.station) || p.secs.some((i) => secOpen[i])
        : p.secs.some((i) => secOpen[i]);
      // over a bridge that is not built yet there is nothing to lay the rails on
      if (p.bridge && !g.s.flags[p.bridge]) continue;
      const straight = p.kind === 'v' || p.kind === 'h';
      if (!railPage && (straight || !bend)) continue;
      const img = this.take();
      if (straight || !bend) {
        if (railPage) img.setTexture(railPage, 'rail');
        img.setAngle(p.kind === 'h' || p.kind === 'es' || p.kind === 'wn' ? 90 : 0);
      } else {
        img.setTexture(this.bendKey);
        img.setAngle(p.kind === 'es' ? 0 : p.kind === 'sw' ? 90 : p.kind === 'wn' ? 180 : 270);
      }
      // a hair over a tile, so neighbouring pieces meet without a seam
      img.setDisplaySize(T + 1, T + 1);
      img.setPosition((p.x + 0.5) * T, (p.y + 0.5) * T).setDepth(DEPTH_TRACK);
      if (!on) img.setTint(RUST).setAlpha(0.8);
    }
    for (const e of this.ends) {
      if (e.x < x0 - 1 || e.y < y0 - 1 || e.x > x1 + 1 || e.y > y1 + 1) continue;
      // a broken bridge's buffer stops go once it is built
      if (e.bridge && g.s.flags[e.bridge]) continue;
      const img = this.take().setTexture(BUFFER_KEY);
      img
        .setPosition((e.x + 0.5) * T, (e.y + 0.5) * T)
        .setAngle(e.ang)
        .setDepth((e.y + 0.6) * T);
    }
    for (const sh of this.shut) sh.setVisible(!open.includes(sh.getData('station') as string));
  }

  private hideTrain(): void {
    this.engine?.setVisible(false);
    for (const c of this.cars) c.setVisible(false);
  }

  /**
   * Where the train is this frame, worked out before anyone is drawn so the World can seat her from it. Once a frame,
   * before `update`.
   */
  prepare(g: Game, dt: number, lag: number): void {
    const R = g.rt.train ?? null;
    if (R) {
      this.last = R;
      this.leaving = null;
    } else if (this.last) {
      // she has got off: the train pulls away
      this.leaving = this.last;
      this.leaveT = 0;
      this.last = null;
    }
    this.ride = R;
    const tr = R ?? this.leaving;
    this.drawn = tr && g.s.area === 'island' ? tr : null;
    if (!this.drawn || !tr) return;
    this.alpha = 1;
    this.moving = true;
    if (R) {
      if (R.phase === 'in') {
        // it rolls in from up the line and slows to a stop at the platform
        const k = Math.max(0, Math.min(1, (R.t - lag) / IN_SECS));
        this.seatD = -(1 - k) * (1 - k) * 7;
        this.alpha = Math.min(1, k * 2.5);
        this.moving = k < 1;
      } else if (R.phase === 'on' || R.phase === 'off') {
        this.seatD = R.phase === 'on' ? 0 : R.len;
        this.moving = false;
      } else this.seatD = rideDistance(R, R.rideT - lag);
      return;
    }
    // ...up the line, fading as it goes
    this.leaveT += dt;
    const k = Math.min(1, this.leaveT / LEAVE_SECS);
    this.seatD = tr.len + k * k * 6;
    this.alpha = 1 - Math.max(0, (k - 0.5) * 2);
    if (k >= 1) {
      this.leaving = null;
      this.drawn = null;
    }
  }

  /** The engine and carriages, rocking on the rails and puffing. */
  private drawTrain(dt: number, still: boolean): void {
    const tr = this.drawn;
    const tp = this.picturePage('toy_train');
    if (!tr || !tp || !this.scene.textures.get(tp).has('train_car')) {
      this.hideTrain();
      return;
    }
    const d = this.seatD;
    const alpha = this.alpha;
    const moving = this.moving;
    const riders = tr.npcs.length + tr.animals.length;
    const nCars = 1 + Math.max(1, riders);
    while (this.cars.length < nCars) this.cars.push(this.scene.add.image(0, 0, tp, 'train_car').setOrigin(0.5, 0.92));
    if (!this.engine) this.engine = this.scene.add.image(0, 0, tp, 'train_engine').setOrigin(0.5, 0.92);
    if (this.engine.texture !== this.scene.textures.get(tp)) this.engine.setTexture(tp, 'train_engine');
    if (!still && moving) this.rock += dt * 9;
    const scale = ART_SCALE * TRAIN_SCALE;
    // the engine leads (or pushes from the back once the train has turned back at a station); its picture faces left
    consistPoint(tr, d, ENGINE_AHEAD, P);
    const faceRight = P.dx > 0.5 ? true : P.dx < -0.5 ? false : this.right;
    this.right = faceRight;
    const bob = moving ? Math.abs(Math.sin(this.rock)) * 2.5 : 0;
    const ex = P.x * T;
    const ey = P.y * T;
    this.engine
      .setScale(scale)
      .setFlipX(faceRight)
      .setPosition(ex, ey + 18 - bob)
      .setDepth(ey + 3)
      .setAlpha(alpha)
      .setVisible(true);
    // puffs from the chimney: quicker while it rolls
    this.puffT -= dt;
    if (!still && this.puffT <= 0 && alpha > 0.5) {
      this.puffT = moving ? 0.32 : 0.9;
      const cx = (CHIMNEY.x - SPLIT / 2) * scale * (faceRight ? -1 : 1);
      const cy = (CHIMNEY.y - this.engine.frame.realHeight * 0.92) * scale;
      this.fx.burst('fx_soft', ex + cx, ey + 18 + cy, moving ? 2 : 1, 0xf4f4f4, 30, 0.9, {
        up: 55,
        scale: 0.55,
        grow: 1.4,
        depth: ey + 4,
      });
    }
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]!;
      if (i >= nCars) {
        car.setVisible(false);
        continue;
      }
      if (car.texture !== this.scene.textures.get(tp)) car.setTexture(tp, 'train_car');
      if (i) consistPoint(tr, d, -CAR_GAP * i, P);
      else trackPoint(tr.pts, d, P);
      const r = P.dx > 0.5 ? true : P.dx < -0.5 ? false : faceRight;
      const cy = P.y * T;
      const cb = moving ? Math.abs(Math.sin(this.rock + i * 1.3)) * 2 : 0;
      car
        .setScale(scale)
        .setFlipX(r)
        .setPosition(P.x * T, cy + 18 - cb)
        .setDepth(cy + 2)
        .setAlpha(alpha)
        .setVisible(true);
    }
  }
}
