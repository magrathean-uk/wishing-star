// The shared place (package 66, D71): the meadow where the players on the list meet as their heroes. The player's own
// hero runs on the story's rules in a visit game (./visit.ts) that is never saved; everyone else is drawn from what
// the server says (./room.ts), moving smoothly between its updates. The HUD (./MeetHud.ts) runs beside this scene.
import Phaser from 'phaser';
import type { Gathering } from '../three/gathering.ts';
import { FUN, endFun, funPose, funThing, startFun, trampolineScale } from '../../core/fun.ts';
import { findTarget } from '../../core/hero.ts';
import { step } from '../../core/step.ts';
import type { Clip, Dir, FunMove, FunRun, Game } from '../../core/types.ts';
import { app, xmasNow } from '../app.ts';
import { art, frameFor, pumpUploads, sweepChars } from '../assets.ts';
import { Sound } from '../audio.ts';
import { Keys } from '../input.ts';
import { net } from '../net.ts';
import { prefersLessMotion, Puppet } from '../puppet.ts';
import { screenText } from '../ui/kit.ts';
import { playEmote } from '../world/emotes.ts';
import { Fx } from '../world/fx.ts';
import { Ground } from '../world/ground.ts';
import { Sky } from '../world/sky.ts';
import { Things } from '../world/things.ts';
import { ballAt, type BallNow } from './keepy.ts';
import { type BallCard, type Card, type In, RoomLink, type SeatCard } from './room.ts';
import { RETRY_MS, sameMeetSession, scheduleMeetRetry } from './retry.ts';
import { keepVisit, MEET, NOON, RACE_BOX, visitGame } from './visit.ts';

const T = 64;
const STEP = 1000 / 60;
const ZOOM = 1.25;
const FUN_BIAS = 48;
/** Allow for the one-second position heartbeat and a little network delay. */
const WALK_STALE_MS = 2500;
/** The room answers every place sent, so about once a second. This much drawn time without a word: the line is dead. */
const QUIET_MS = 5000;
/** a bubble stays this long (seconds) */
export const BUBBLE_SECS = 5;
/** where Space starts Keepy Uppy, the start box and the finish line (as in tools/release/room.js) */
export const STAND = { x: 12.5, y: 14.5 };
/** The clubhouse path meets the door here (tools/map/meet.ts). */
const CLUBHOUSE_DOOR = { x: 20.5, y: 6 };
/** how near the balloon's shadow a player must stand to bat it, and how low it must be (room.js: 1.5 and 2) */
export const REACH = 1.5;
export const LOW = 2;
export const BAT_GAP_MS = 450;
/** the toys with two places, by their place in meet.json's list (room.js: SEAT_OBJECTS) */
export const SHARED_OBJECTS = new Set([123, 124, 126, 127, 128, 129, 130, 131]);
const SEAT_WAIT_MS = 2000;

/** Someone else in the place, as drawn here. */
interface Other {
  id: string;
  label: string;
  hero: string;
  puppet: Puppet | null;
  name: Phaser.GameObjects.Text;
  /** drawn place, and the newest place the server sent */
  x: number;
  y: number;
  tx: number;
  ty: number;
  d: Dir;
  c: string;
  /** receiver time of the latest position */
  posAt: number;
  /** a turn on a swing or the like, run here from its start for the look */
  fun: FunRun | null;
  /** an emote or a cheer playing, and for how long */
  act: string;
  actT: number;
  ribbonT: number;
}

export interface Bubble {
  id: string;
  text: string;
  t: number;
  box: Phaser.GameObjects.Container;
}

const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

function facesClubhouse({ x, y, dir }: { x: number; y: number; dir: Dir }): boolean {
  return dir === 'up' && Math.abs(x - CLUBHOUSE_DOOR.x) <= 1 && y >= CLUBHOUSE_DOOR.y && y <= CLUBHOUSE_DOOR.y + 1.5;
}

export class Meet extends Phaser.Scene {
  link!: RoomLink;
  /** the visit game: the player's own hero on the story's rules; null until the server has said hello */
  g: Game | null = null;
  keys!: Keys;
  fx!: Fx;
  you = '';
  hero = '';
  /** the HUD sets this while the chat line, the menu or a message holds the game's keys */
  frozen = false;
  /** a message for the HUD to show once (the HUD empties it) */
  notes: { kind: string; who?: string; n?: number; reason?: string }[] = [];
  /** typed chat is on (the server says) */
  chatOn = true;
  ball: BallCard | null = null;
  private ballT0 = 0;
  ballNow: BallNow = { x: 0, y: 0, h: 0 };
  best = 0;
  /** the race: 'count' with the time of go, 'run', or '' */
  race = '';
  raceGoAt = 0;
  /** this player is in the race that runs (an older server does not say who is: then everyone is shown the way) */
  racing = false;
  others = new Map<string, Other>();
  bubbles: Bubble[] = [];
  private ground!: Ground;
  private things!: Things;
  private sky!: Sky;
  private puppet: Puppet | null = null;
  private myName: Phaser.GameObjects.Text | null = null;
  private ballImg!: Phaser.GameObjects.Image;
  private ballShadow!: Phaser.GameObjects.Ellipse;
  private ballString!: Phaser.GameObjects.Graphics;
  private board!: Phaser.GameObjects.Text;
  private acc = 0;
  private actClip: Clip | string = 'idle';
  private actT = 0;
  private lastFun: FunRun | null = null;
  private funObj = new Map<number, string>();
  private seatsEnabled = false;
  private seatSequence = 0;
  private pendingSeat: { o: number; n: number; x: number; y: number; dir: Dir; at: number } | null = null;
  private mySeat: { o: number; n: number; slot: 0 | 1; run: FunRun; sent: number } | null = null;
  private seatCards = new Map<string, SeatCard>();
  private seatPhases = new Map<number, number>();
  private myRibbonT = 0;
  private ribbon!: Phaser.GameObjects.Image;
  private ribbons: Phaser.GameObjects.Image[] = [];
  private endedSaid = false;
  /** the line broke and the game is trying to come back by itself (the HUD shows the wait) */
  rejoining = false;
  /** how many times it has tried since the line last held for a while */
  private tries = 0;
  /** this browser remembered the login when the line broke: a sign-out in another tab then stops the later tries too */
  private remembered = false;
  private retryAllowedAt = 0;
  private cancelRetry: (() => void) | null = null;
  /** drawn time since the server last said anything (ms) */
  private quiet = 0;
  /** the server knows visit ids, so a line that is dropped here can always come back */
  private knowsVisits = false;
  private camX = 0;
  private camY = 0;
  /** time spent in our own code this frame, for the frame measure */
  jsMs = 0;

  private readonly View?: typeof Gathering;
  guests?: Gathering;
  constructor(view?: typeof Gathering) {
    super('Meet');
    this.View = view;
  }

  create(data: { hero?: string; reconnect?: boolean; tries?: number; visit?: string; remembered?: boolean }): void {
    this.remembered = !!data.reconnect && !!data.remembered;
    this.retryAllowedAt = data.reconnect ? performance.now() + 10000 : 0;
    this.rejoining = !!data.reconnect;
    this.tries = data.tries ?? 0;
    this.quiet = 0;
    this.g = null;
    this.others = new Map();
    this.bubbles = [];
    this.notes = [];
    this.frozen = false;
    this.ball = null;
    this.race = '';
    this.racing = false;
    this.puppet = null;
    this.myName = null;
    this.endedSaid = false;
    this.lastFun = null;
    this.funObj.clear();
    this.seatsEnabled = false;
    this.seatSequence = 0;
    this.pendingSeat = null;
    this.mySeat = null;
    this.seatCards.clear();
    this.seatPhases.clear();
    this.ribbons = [];
    this.link = new RoomLink(!!data.reconnect, data.visit);
    this.keys = new Keys(this);
    Sound.init(this);
    Sound.volumes(app.music, app.sound);
    if (this.View) this.guests = new this.View(this.game);
    else this.cameras.main.setBackgroundColor(0x5f9f4c);
    this.hero = data.hero ?? '';
    this.scene.launch('MeetHud', { meet: this });
    this.events.once('shutdown', () => {
      this.cancelRetry?.();
      this.cancelRetry = null;
      this.link.close();
      for (const o of this.others.values()) this.dropOther(o);
      this.others.clear();
      this.guests?.dispose();
      this.guests = undefined;
      this.puppet?.destroy();
      this.puppet = null;
      for (const b of this.bubbles) b.box.destroy();
      this.bubbles = [];
      this.scene.stop('MeetHud');
    });
    if (this.hero) void this.connect(this.hero);
  }

  /** Into the place as `hero`. Resolves false (and the HUD says so) when the server does not answer. */
  async connect(hero: string): Promise<boolean> {
    this.hero = hero;
    const link = this.link;
    const ok = await link.open(hero);
    if (!this.sys.isActive() || this.link !== link || link.ended === 'closed') return false;
    if (!ok) {
      if (this.rejoining && link.ended === 'offline' && this.rejoin()) return false;
      // An older server also calls a rejoin 'replaced' when it only met this player's own dead line.
      const other = link.ended === 'replaced' && (!this.rejoining || this.knowsVisits);
      this.notes.push({ kind: link.ended === 'login' ? 'login' : other ? 'replaced' : 'offline' });
      return false;
    }
    return true;
  }

  /** Wait a little, then come in again as the same visit. False when all the tries are used up. */
  private rejoin(): boolean {
    const wait = RETRY_MS[this.tries];
    if (wait === undefined) return false;
    const tries = this.tries + 1;
    this.rejoining = true;
    this.frozen = true;
    const link = this.link;
    const { id, token } = net;
    let { remembered } = this;
    let alreadyChanged = false;
    try {
      const storedId = localStorage.getItem('ws_player');
      const storedToken = localStorage.getItem('ws_token');
      const same = storedId === id && storedToken === token;
      remembered ||= same;
      alreadyChanged = !!(storedId || storedToken) && !same;
    } catch {
      /* storage is optional */
    }
    this.cancelRetry = scheduleMeetRetry(
      () => {
        if (!this.sys.isActive() || this.link !== link || alreadyChanged) return false;
        try {
          return sameMeetSession(
            id,
            token,
            net,
            { id: localStorage.getItem('ws_player'), token: localStorage.getItem('ws_token') },
            remembered,
          );
        } catch {
          return sameMeetSession(id, token, net, null, remembered);
        }
      },
      () => {
        this.cancelRetry = null;
        this.scene.restart({ hero: this.hero, reconnect: true, tries, visit: link.visit, remembered });
      },
      () => {
        this.cancelRetry = null;
        if (this.sys.isActive() && this.link === link) this.notes.push({ kind: 'replaced' });
      },
      wait,
    );
    return true;
  }

  /** The server said hello: make the meadow and the player's hero. */
  private enter(w: Extract<In, { t: 'welcome' }>): void {
    if (this.rejoining) this.retryAllowedAt = performance.now() + 10000;
    this.rejoining = false;
    this.knowsVisits = w.visit === true;
    this.you = w.you;
    this.chatOn = w.chat;
    this.best = w.best;
    const g = visitGame(app.content, this.hero, xmasNow(), w.x, w.y);
    g.s.opts.music = app.music;
    g.s.opts.sound = app.sound;
    this.g = g;
    if (!this.guests) {
      this.ground = new Ground(this);
      this.things = new Things(this, g);
      this.fx = new Fx(this);
      this.sky = new Sky(this);
      this.ground.setArea(MEET, g.s.xmas);
      this.things.setArea(MEET);
      this.cameras.main.setZoom(ZOOM).setRoundPixels(false);
      this.cameras.main.setBounds(0, 0, MEET.w * T, MEET.h * T);
      this.camX = g.s.x * T;
      this.camY = g.s.y * T;
      this.puppet = this.makePuppet(this.hero);
      this.ballShadow = this.add.ellipse(0, 0, 46, 18, 0x000000, 0.22).setVisible(false);
      this.ballString = this.add.graphics().setVisible(false);
      const f = frameFor(this, 'heeler_balloon', 64, 64);
      this.ballImg = this.add.image(0, 0, f.key, f.frame).setOrigin(0.5, 1).setVisible(false);
    }
    this.myName = this.nameTag(app.content.strings.meet_you ?? '');
    this.board = this.add
      .text(STAND.x * T - 64, (STAND.y - 4.3) * T, '', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '26px',
        color: '#ffffff',
        stroke: '#3b2a1a',
        strokeThickness: 6,
      })
      .setOrigin(0.5, 1)
      .setDepth((STAND.y - 2) * T);
    this.guests?.enter(this.board, () => !this.frozen && !!this.g && !this.g.rt.fun);
    this.ribbon = this.add.image(0, 0, ribbonTex(this)).setVisible(false).setDepth(90000);
    for (const p of w.players) this.addOther(p);
    this.seatsEnabled = Array.isArray(w.seats);
    for (const seat of w.seats ?? []) this.receiveSeat(seat);
    if (w.ball) this.setBall(w.ball);
    if (w.race?.phase === 'count') {
      this.race = 'count';
      this.raceGoAt = performance.now() + w.race.ms;
    } else if (w.race?.phase === 'run') {
      this.race = 'run';
      this.racing = w.race.ids?.includes(w.you) ?? true;
    }
    this.showBest();
    Sound.music(MEET.music ?? 'day');
    // Space at the stand, under the balloon or in the start box goes to the server, not to the swing
    this.keys.actHook = () => this.space();
  }

  private makePuppet(hero: string): Puppet {
    const c = app.content;
    const id = artOf(hero);
    return new Puppet(this, id, c.chars[hero]?.tall ?? 2);
  }
  private nameTag(label: string): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, label, {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontStyle: '600',
        fontSize: '22px',
        color: '#ffffff',
        stroke: '#23306e',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 1);
  }

  // Leave a visible gap between the two captions even with the longer
  // guest names. Keep a lone rider's name centred.
  private captionX(id: string, x: number, width: number): number {
    const seat = this.seatCards.get(id);
    if (!seat) return x;
    for (const other of this.seatCards.values()) {
      if (other.o !== seat.o || other.id === id) continue;
      const object = this.g?.c.areas.meet?.objects[seat.o];
      const spot = object && this.g?.c.objects[object.type]?.fun;
      if (!object || !spot?.at || !spot.mate) return x;
      const mid = (object.x + (spot.at[0] + spot.mate[0]) / 2) * T;
      const gap = width / 2 + 6;
      const left = seat.slot === 0 ? spot.at[0] <= spot.mate[0] : spot.mate[0] < spot.at[0];
      return left ? Math.min(x, mid - gap) : Math.max(x, mid + gap);
    }
    return x;
  }

  private addOther(p: Card): void {
    const old = this.others.get(p.id);
    if (old) this.dropOther(old);
    const hero = app.content.heroes[p.hero] ? p.hero : 'koala';
    const o: Other = {
      id: p.id,
      label: p.label,
      hero,
      puppet: this.guests ? null : this.makePuppet(hero),
      name: this.nameTag(p.label),
      x: p.x,
      y: p.y,
      tx: p.x,
      ty: p.y,
      d: DIRS.includes(p.d as Dir) ? (p.d as Dir) : 'down',
      c: p.c,
      posAt: performance.now(),
      fun: null,
      act: '',
      actT: 0,
      ribbonT: 0,
    };
    this.others.set(p.id, o);
  }
  private dropOther(o: Other): void {
    o.puppet?.destroy();
    this.guests?.drop(o.id);
    o.name.destroy();
    this.funEnded(o.id);
    this.forgetSeat(o.id);
    for (const b of this.bubbles.filter((x) => x.id === o.id)) b.t = 0;
  }

  private setBall(b: BallCard): void {
    this.ball = b;
    this.ballT0 = performance.now() - b.age;
  }
  private showBest(): void {
    const S = app.content.strings;
    this.board.setText(`${S.meet_keepy ?? ''}\n${(S.meet_best ?? '').replace('{n}', String(this.best))}`);
  }

  private canBat(x: number, y: number): boolean {
    const ball = this.ballNow;
    return (
      ball.h > 0 &&
      ball.h <= LOW &&
      Math.hypot(x - ball.x, y - ball.y) <= REACH &&
      performance.now() - this.ballT0 >= BAT_GAP_MS
    );
  }

  /** Space in play: true when it went to the server (Keepy Uppy or the race) instead of the rules. */
  private space(): boolean {
    const g = this.g;
    if (!g || g.rt.fun) return false;
    const s = g.s;
    if (facesClubhouse(s)) {
      this.notes.push({ kind: 'clubhouse' });
      return true;
    }
    if (this.ball) {
      if (this.canBat(s.x, s.y)) {
        this.link.kick(s.x, s.y, s.dir, g.rt.clip);
        return true;
      }
    } else if (Math.hypot(s.x - STAND.x, s.y - STAND.y) <= 2) {
      this.link.kick(s.x, s.y, s.dir, g.rt.clip);
      this.heroDo('cheer', 0.8);
      return true;
    }
    if (!this.race && this.inBox()) {
      this.link.race();
      return true;
    }
    if (this.seatsEnabled) {
      const target = findTarget(g);
      if (target.objIndex !== undefined && SHARED_OBJECTS.has(target.objIndex) && target.fun?.at && target.fun.mate) {
        if (!this.pendingSeat) {
          const n = ++this.seatSequence;
          this.pendingSeat = { o: target.objIndex, n, x: s.x, y: s.y, dir: s.dir, at: performance.now() };
          this.link.seat(target.objIndex, n);
        }
        return true;
      }
    }
    return false;
  }
  /** What Space does here, for the HUD's hint ('' for none: the rules' own hint is shown). */
  spaceHint(): string {
    const g = this.g;
    if (!g || g.rt.fun) return '';
    const s = g.s;
    if (facesClubhouse(s)) return 'meet_look_clubhouse';
    if (this.ball) {
      if (this.canBat(s.x, s.y)) return 'meet_hit';
    } else if (Math.hypot(s.x - STAND.x, s.y - STAND.y) <= 2) return 'meet_keepy_go';
    if (!this.race && this.inBox()) return 'meet_race_go';
    return '';
  }
  /** Is the player in the race's start box? */
  inBox(): boolean {
    return !!this.g && inBox(this.g.s.x, this.g.s.y);
  }

  private heroDo(clip: Clip | string, secs: number): void {
    this.actClip = clip;
    this.actT = secs;
  }

  private forgetSeat(id: string): void {
    const card = this.seatCards.get(id);
    if (!card) return;
    this.seatCards.delete(id);
    if (![...this.seatCards.values()].some((other) => other.o === card.o)) {
      this.seatPhases.delete(card.o);
      this.things?.pose(card.o, 0, 0, 0, 1);
    }
  }

  private receiveSeat(card: SeatCard): void {
    const g = this.g;
    const object = g?.c.areas.meet?.objects[card.o];
    const type = object && g?.c.objects[object.type];
    const spot = type?.fun;
    const at = card.slot === 0 ? spot?.at : spot?.mate;
    if (!g || !object || !type || !spot || !at || !SHARED_OBJECTS.has(card.o)) return;
    if (card.id === this.you) {
      const pending = this.pendingSeat;
      const target = findTarget(g);
      if (
        !pending ||
        pending.o !== card.o ||
        pending.n !== card.n ||
        performance.now() - pending.at > SEAT_WAIT_MS ||
        this.frozen ||
        g.rt.fun ||
        g.s.x !== pending.x ||
        g.s.y !== pending.y ||
        g.s.dir !== pending.dir ||
        target.objIndex !== card.o
      ) {
        if (pending?.o === card.o && pending.n === card.n) this.pendingSeat = null;
        this.link.seatEnd(card.o, card.n);
        return;
      }
      this.pendingSeat = null;
      startFun(g, { ...spot, at, mate: undefined }, object.x, object.y, type.w ?? 1, type.h ?? 1, card.o);
      this.mySeat = { o: card.o, n: card.n, slot: card.slot, run: g.rt.fun!, sent: performance.now() };
    } else {
      const other = this.others.get(card.id);
      if (!other) return;
      const move = object.type === 'sandbox' ? 'dig' : spot.move;
      this.handle({
        t: 'fun',
        id: card.id,
        m: move,
        o: card.o,
        ax: object.x + at[0],
        ay: object.y + at[1],
        bx: 0,
        by: 0,
        d: 'down',
      });
      if (other.fun) other.fun.secs = Number.POSITIVE_INFINITY;
      this.funObj.delete(card.o);
      other.x = other.tx = object.x + at[0];
      other.y = other.ty = object.y + at[1];
    }
    this.seatCards.set(card.id, card);
    if (!this.seatPhases.has(card.o)) this.seatPhases.set(card.o, performance.now() - card.age);
  }

  // ---------------------------------------------------------------- what the server said
  private handle(m: In): void {
    switch (m.t) {
      case 'welcome':
        this.enter(m);
        break;
      case 'join':
        if (m.id === this.you) break;
        if (!this.others.has(m.id)) this.notes.push({ kind: 'join', who: m.label });
        this.addOther(m);
        break;
      case 'leave': {
        const o = this.others.get(m.id);
        if (!o) break;
        this.notes.push({ kind: 'leave', who: o.label });
        this.dropOther(o);
        this.others.delete(m.id);
        break;
      }
      case 'pos':
        for (const [id, x, y, d, c] of m.p) {
          const o = this.others.get(id);
          if (!o) continue;
          o.tx = x;
          o.ty = y;
          if (DIRS.includes(d as Dir)) o.d = d as Dir;
          o.c = c;
          o.posAt = performance.now();
        }
        break;
      case 'fix':
        if (this.g && !this.g.rt.fun) {
          this.g.s.x = m.x;
          this.g.s.y = m.y;
          this.g.rt.px = m.x;
          this.g.rt.py = m.y;
        }
        break;
      case 'seat':
        this.receiveSeat(m);
        break;
      case 'seat-no':
        if (this.pendingSeat?.o === m.o && this.pendingSeat.n === m.n) {
          this.pendingSeat = null;
          if (m.full) this.notes.push({ kind: 'seat-full' });
        }
        break;
      case 'seat-end': {
        const seat = this.seatCards.get(m.id);
        if (seat?.o !== m.o || seat.n !== m.n) break;
        this.forgetSeat(m.id);
        if (m.id === this.you && this.mySeat?.n === m.n) {
          if (this.g?.rt.fun === this.mySeat.run) endFun(this.g);
          this.mySeat = null;
        } else {
          const other = this.others.get(m.id);
          if (other?.fun?.obj === m.o) other.fun = null;
        }
        break;
      }
      case 'fun': {
        const o = this.others.get(m.id);
        const def = FUN[m.m as FunMove];
        if (!o || !def) break;
        this.funEnded(o.id);
        o.fun = {
          move: m.m as FunMove,
          obj: m.o,
          placed: 0,
          t: 0,
          secs: def.secs,
          x0: o.x,
          y0: o.y,
          ax: m.ax,
          ay: m.ay,
          bx: m.bx,
          by: m.by,
          dir: DIRS.includes(m.d as Dir) ? (m.d as Dir) : 'down',
          friend: 0,
          fpath: null,
          fpi: 0,
          fx: 0,
          fy: 0,
          fx0: 0,
          fy0: 0,
          ft: -1,
          beat: -1,
        };
        if (m.o >= 0) this.funObj.set(m.o, o.id);
        break;
      }
      case 'emo': {
        const o = this.others.get(m.id);
        if (!o || !this.g) break;
        const id = app.content.heroes[o.hero]?.emote;
        const e = this.guests?.emote(this.g, id, o.x, o.y) ?? playEmote(this.fx, id, o.x, o.y);
        o.act = e.clip;
        o.actT = e.secs;
        break;
      }
      case 'say':
        this.bubble(m.id, m.text);
        if (m.id === this.you) this.notes.push({ kind: 'sent', n: m.n });
        break;
      case 'ph':
        this.bubble(m.id, app.content.strings[`meet_ph${m.n + 1}`] ?? '');
        break;
      case 'no':
        this.notes.push({ kind: m.t, n: m.n, reason: m.reason });
        break;
      case 'slow':
      case 'muted':
        this.notes.push({ kind: m.t, n: m.n });
        break;
      case 'chat':
        this.chatOn = m.on;
        if (!m.on) this.notes.push({ kind: 'chatoff' });
        break;
      case 'ball':
        this.setBall(m);
        break;
      case 'hit': {
        const o = this.others.get(m.id);
        if (m.id === this.you) this.heroDo('swing', 0.35);
        else if (o) {
          o.act = 'swing';
          o.actT = 0.35;
        }
        Sound.sfx('pop', 0.6);
        if (this.guests && this.g) this.guests.hit(this.g, this.ballNow);
        else this.fx.play('sparkle', this.ballNow.x, this.ballNow.y - this.ballNow.h, 3);
        break;
      }
      case 'land':
        this.ball = null;
        this.best = m.best;
        this.showBest();
        this.notes.push({ kind: 'land', n: m.n });
        break;
      case 'race':
        if (m.phase === 'count') {
          this.race = 'count';
          this.raceGoAt = performance.now() + (m.ms ?? 3000);
        } else if (m.phase === 'go') {
          this.race = 'run';
          this.racing = m.ids?.includes(this.you) ?? true;
          this.notes.push({ kind: 'go' });
        } else {
          this.race = '';
          this.racing = false;
          const win = m.win ?? '';
          const label = win === this.you ? (app.content.strings.meet_you ?? '') : (this.others.get(win)?.label ?? '');
          this.notes.push({ kind: win ? 'win' : 'nowin', who: label });
          if (win === this.you) this.myRibbonT = 6;
          else {
            const o = this.others.get(win);
            if (o) o.ribbonT = 6;
          }
        }
        break;
      default:
        break;
    }
  }

  /** A chat bubble over a player for 5 seconds (a new one from the same player replaces it). */
  private bubble(id: string, text: string): void {
    if (!text) return;
    for (const b of this.bubbles) if (b.id === id) b.t = 0;
    const style = {
      fontFamily: 'Fredoka, Nunito, sans-serif',
      fontSize: '24px',
      color: '#3b2a1a',
      wordWrap: { width: 300, useAdvancedWrap: true },
      align: 'center',
    } as Phaser.Types.GameObjects.Text.TextStyle;
    const t = screenText(this, 0, 0, text, style).setOrigin(0.5, 1);
    const w = Math.max(60, t.width + 28);
    const h = t.height + 18;
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 0.95).fillRoundedRect(-w / 2, -h - 12, w, h, 14);
    g.fillTriangle(-10, -13, 10, -13, 0, 0);
    g.lineStyle(3, 0x3b2a1a, 0.5).strokeRoundedRect(-w / 2, -h - 12, w, h, 14);
    t.setPosition(0, -21);
    const box = this.add
      .container(0, 0, [g, t])
      .setSize(w, h + 12)
      .setDepth(91000);
    this.bubbles.push({ id, text, t: BUBBLE_SECS, box });
    this.events.emit('chatline', id, text);
  }

  /** The player's own line, from the HUD. */
  say(text: string, n?: number): void {
    this.link.say(text, n);
  }
  phrase(n: number): void {
    this.link.phrase(n);
  }
  labelOf(id: string): string {
    if (id === this.you) return app.content.strings.meet_you ?? '';
    return this.others.get(id)?.label ?? '';
  }
  /** The way out: the line is closed and the title comes back. Nothing was saved. */
  leave(): void {
    this.cancelRetry?.();
    this.cancelRetry = null;
    this.endedSaid = true; // the line ends on purpose here: nothing to say and nothing to come back to
    if (this.mySeat) this.link.seatEnd(this.mySeat.o, this.mySeat.n);
    this.pendingSeat = null;
    this.link.close();
    this.scene.stop('MeetHud');
    this.scene.start('Title');
  }

  private funEnded(id: string): void {
    for (const [obj, who] of this.funObj)
      if (who === id) {
        this.things?.pose(obj, 0, 0, 0, 1);
        this.funObj.delete(obj);
      }
  }

  // ---------------------------------------------------------------- every frame
  update(_time: number, delta: number): void {
    const t0 = performance.now();
    pumpUploads();
    Sound.update();
    const news = this.link.inbox.splice(0);
    for (const m of news) this.handle(m);
    // A line can die without a close. Only frames that were drawn count, and none for more than 0.1 s, so a page in the
    // background or a slow start never looks like silence. Not with an older server: it might not let her back in.
    this.quiet = news.length ? 0 : this.quiet + Math.min(delta, 100);
    if (this.g && this.knowsVisits && this.quiet >= QUIET_MS) this.link.close();
    // the line broke after the hello (the server went, or this player came in on another screen)
    if (this.g && this.link.ended && !this.endedSaid) {
      this.endedSaid = true;
      this.pendingSeat = null;
      if (this.mySeat && this.g.rt.fun === this.mySeat.run) endFun(this.g);
      this.mySeat = null;
      for (const id of this.seatCards.keys()) {
        const other = this.others.get(id);
        if (other) other.fun = null;
        this.forgetSeat(id);
      }
      // Rejoin after an unexpected disconnect. Never compete with a newer login. A line that breaks again within 10 s
      // of coming back uses up the tries that are left.
      if (performance.now() >= this.retryAllowedAt) this.tries = 0;
      if (this.link.ended === 'closed' && this.rejoin()) {
        this.notes.push({ kind: 'rejoin' });
        return;
      }
      this.notes.push({ kind: this.link.ended === 'replaced' ? 'replaced' : 'offline' });
    }
    const g = this.g;
    if (!g || (!this.puppet && !this.guests)) {
      this.jsMs = performance.now() - t0;
      return;
    }
    const dt = Math.min(delta, 100) / 1000;
    // the start box holds still for 3, 2, 1
    const hold = this.frozen || (this.race === 'count' && inBox(g.s.x, g.s.y));
    this.acc += Math.min(delta, 100);
    let n = 0;
    while (this.acc >= STEP && n < 5) {
      const input = this.keys.next(hold);
      this.guests?.steer(g, input, hold);
      if (this.pendingSeat && (input.mx || input.my || input.use || input.fire || input.emote || input.back))
        this.pendingSeat = null;
      step(g, input);
      keepVisit(g);
      for (const ev of g.ev) {
        if (ev.t === 'act' && ev.kind === 'emote') {
          const id = app.content.heroes[g.s.hero]?.emote;
          const e = this.guests?.emote(g, id, g.s.x, g.s.y) ?? playEmote(this.fx, id, g.s.x, g.s.y);
          this.heroDo(e.clip, e.secs);
          this.link.emote();
        } else if (ev.t === 'sfx' && ev.id !== 'coin') Sound.sfx(ev.id, 0.8);
      }
      g.ev.length = 0;
      this.acc -= STEP;
      n++;
    }
    if (n === 5) this.acc = 0;
    // a new turn on a swing or the like: the others are told once
    const fun = g.rt.fun;
    if (this.pendingSeat && t0 - this.pendingSeat.at > SEAT_WAIT_MS) this.pendingSeat = null;
    if (this.mySeat) {
      if (fun !== this.mySeat.run) {
        this.link.seatEnd(this.mySeat.o, this.mySeat.n);
        this.forgetSeat(this.you);
        this.mySeat = null;
      } else if (t0 - this.mySeat.sent >= 1000) {
        this.link.seatLive(this.mySeat.o, this.mySeat.n);
        this.mySeat.sent = t0;
      }
    }
    if (fun && fun !== this.lastFun && fun !== this.mySeat?.run)
      this.link.fun(fun.move, fun.obj, fun.ax, fun.ay, fun.bx, fun.by, fun.dir);
    this.lastFun = fun ?? null;
    this.draw(Math.min(1, this.acc / STEP), dt);
    this.jsMs = performance.now() - t0;
  }

  private draw(alpha: number, dt: number): void {
    const g = this.g!;
    const s = g.s;
    const rt = g.rt;
    const now = performance.now();
    const hx = (rt.px + (s.x - rt.px) * alpha) * T;
    const hy = (rt.py + (s.y - rt.py) * alpha) * T;
    const fun = rt.fun;
    const pose = fun ? funPose(fun, 0) : null;
    if (pose && fun?.move === 'seesaw' && this.mySeat?.run === fun) {
      const phase = (now - this.seatPhases.get(fun.obj)!) / 1000;
      pose.lift = 0.16 * (1 + (this.mySeat.slot ? -1 : 1) * Math.sin((2 * Math.PI * phase) / 1.5));
    }
    const me = this.puppet;
    const guests = this.guests;
    if (me) {
      me.bias = pose ? (fun!.obj >= 0 ? this.things.funBias(fun!.obj, hy, FUN_BIAS) : FUN_BIAS) : 0;
      me.setPos(hx + (pose ? pose.sway * T : 0), hy);
      me.lift(pose ? pose.lift * T : 0, pose ? pose.ang : 0);
    }
    let clip: Clip | string = pose ? pose.clip : rt.clip;
    if (this.actT > 0 && !pose) {
      this.actT -= dt;
      if (rt.clip === 'idle' || (guests && rt.emoteT > 0)) clip = this.actClip;
      else this.actT = 0;
    }
    if (guests) {
      const seat = this.mySeat?.run === fun ? this.mySeat : null;
      const phase = seat ? (now - this.seatPhases.get(seat.o)!) / 1000 : (fun?.t ?? 0);
      guests.place(
        this.you,
        s.hero,
        this.myName!,
        clip,
        s.dir,
        hx / T,
        hy / T,
        fun ?? null,
        seat?.slot ?? -1,
        phase,
        true,
      );
    } else if (me) {
      me.play(clip, s.dir);
      me.update(dt);
      me.setAlpha(pose ? pose.alpha : 1);
      this.fx.setHero(hx, hy);
      this.myName!.setPosition(
        this.captionX(this.you, hx, this.myName!.displayWidth),
        hy - (app.content.chars[s.hero]?.tall ?? 2) * T * 0.9 - 8,
      ).setDepth(90000);
    }
    this.link.place(s.x, s.y, s.dir, typeof clip === 'string' ? clip : 'idle', now);
    // the thing she plays on moves with her
    if (fun && fun.obj >= 0 && this.mySeat?.run !== fun) {
      const m = funThing(fun);
      this.things?.pose(fun.obj, m.dx, m.dy, m.ang, m.sy);
      this.funObj.set(fun.obj, this.you);
    } else this.funEnded(this.you);
    // everyone else: towards the newest place, quickly; a jump of more than 3 tiles is a snap
    const k = Math.min(1, dt * 12);
    for (const o of this.others.values()) {
      const shared = this.seatCards.get(o.id);
      const swingLeap = o.fun?.move === 'swing' && o.c === 'cheer';
      const anchor = shared && !swingLeap ? o.fun : null;
      const x = anchor?.ax ?? o.tx;
      const y = anchor?.ay ?? o.ty;
      const far = Math.hypot(x - o.x, y - o.y);
      const remoteClip = o.c === 'walk' && now - o.posAt > WALK_STALE_MS ? 'idle' : o.c;
      if (anchor || far > 3) {
        o.x = x;
        o.y = y;
      } else {
        o.x += (x - o.x) * k;
        o.y += (y - o.y) * k;
      }
      let op: ReturnType<typeof funPose> | null = null;
      if (o.fun) {
        o.fun.t += dt;
        if (!shared && (o.fun.t >= o.fun.secs || (o.fun.t > 0.4 && remoteClip === 'walk'))) {
          o.fun = null;
          this.funEnded(o.id);
        } else {
          op = funPose(o.fun, 0);
          if (shared && o.fun.move === 'seesaw') {
            const phase = (now - this.seatPhases.get(shared.o)!) / 1000;
            op.lift = 0.16 * (1 + (shared.slot ? -1 : 1) * Math.sin((2 * Math.PI * phase) / 1.5));
          }
          if (o.fun.obj >= 0 && !shared) {
            const m = funThing(o.fun);
            this.things?.pose(o.fun.obj, m.dx, m.dy, m.ang, m.sy);
          }
        }
      }
      const p = o.puppet;
      if (p) {
        p.bias = op ? (o.fun!.obj >= 0 ? this.things.funBias(o.fun!.obj, o.y * T, FUN_BIAS) : FUN_BIAS) : 0;
        p.setPos((o.x + (op ? op.sway : 0)) * T, o.y * T);
        p.lift(op ? op.lift * T : 0, op ? op.ang : 0);
      }
      let oc: string = op ? op.clip : remoteClip === 'walk' || far > 0.08 ? 'walk' : remoteClip;
      if (o.actT > 0) {
        o.actT -= dt;
        if (!op && oc !== 'walk') oc = o.act;
      }
      if (guests) {
        const phase = shared ? (now - this.seatPhases.get(shared.o)!) / 1000 : (o.fun?.t ?? 0);
        guests.place(o.id, o.hero, o.name, oc, o.d, o.x, o.y, o.fun, shared?.slot ?? -1, phase);
      } else if (p) {
        p.play(oc, o.d);
        p.update(dt);
        p.setAlpha(op ? op.alpha : 1);
        const top = o.y * T - (app.content.chars[o.hero]?.tall ?? 2) * T * 0.9 - 8;
        o.name.setPosition(this.captionX(o.id, o.x * T, o.name.displayWidth), top).setDepth(90000);
      }
      if (o.ribbonT > 0) o.ribbonT -= dt;
    }
    if (guests) {
      const ball = this.ball ? ballAt(this.ball, (now - this.ballT0) / 1000, this.ballNow) : undefined;
      for (const b of this.bubbles) if (b.t > 0) guests.speech(b.id, b.box.width, b.box.height);
      guests.draw(g, alpha, dt, prefersLessMotion(), ball, this.race === 'count' && inBox(g.s.x, g.s.y));
      this.drawRibbons(this.myName!.x, this.myName!.y - this.myName!.height - 9, dt);
      this.drawBubbles(hx, hy, dt);
      return;
    }
    for (const [obj, start] of this.seatPhases) {
      const type = g.c.areas.meet?.objects[obj]?.type;
      const phase = (now - start) / 1000;
      if (type === 'seesaw') {
        this.things.pose(obj, 0, 0, -7 * Math.sin((2 * Math.PI * phase) / 1.5), 1);
      } else if (type === 'trampoline') {
        this.things.pose(obj, 0, 0, 0, trampolineScale(phase));
      }
    }
    this.drawRibbons(hx, hy - (app.content.chars[s.hero]?.tall ?? 2) * T * 0.9 - 40, dt);
    this.drawBubbles(hx, hy, dt);
    this.drawBall(now);
    // camera: on her, gently
    const cam = this.cameras.main;
    const ease = 1 - Math.exp(-dt * 8);
    this.camX += (hx - this.camX) * ease;
    this.camY += (hy - 40 - this.camY) * ease;
    cam.centerOn(this.camX, this.camY);
    this.sky.begin(NOON, false, false, s.xmas, 0, dt, cam.scrollX, cam.scrollY, false);
    const reducedMotion = prefersLessMotion();
    this.ground.update(cam, dt, { darkness: this.sky.level, paused: this.frozen, reducedMotion, winter: s.xmas });
    this.things.update(cam, this.frozen ? 0 : dt, s.xmas, (x, y, r) => this.sky.light(x, y, r), reducedMotion);
    this.sky.end();
    this.fx.reduced = reducedMotion;
    this.fx.update(dt);
    if (Math.floor(now / 1000) !== Math.floor((now - dt * 1000) / 1000))
      sweepChars(this, art.chars.sets[artOf(s.hero)]?.group ?? '');
  }

  private drawRibbons(hx: number, top: number, dt: number): void {
    if (this.myRibbonT > 0) this.myRibbonT -= dt;
    const want: [number, number][] = [];
    if (this.myRibbonT > 0) want.push([hx, top]);
    for (const o of this.others.values())
      if (o.ribbonT > 0) {
        if (this.guests) {
          if (o.name.visible) want.push([o.name.x, o.name.y - o.name.height - 9]);
        } else want.push([o.x * T, o.y * T - (app.content.chars[o.hero]?.tall ?? 2) * T * 0.9 - 40]);
      }
    while (this.ribbons.length < want.length) this.ribbons.push(this.add.image(0, 0, ribbonTex(this)).setDepth(90001));
    this.ribbons.forEach((r, i) => {
      const w = want[i];
      r.setVisible(!!w);
      if (w) r.setPosition(w[0], w[1] + Math.sin(performance.now() / 300) * 3);
    });
    this.ribbon.setVisible(false);
  }

  private drawBubbles(hx: number, hy: number, dt: number): void {
    for (const b of this.bubbles) {
      b.t -= dt;
      let x = hx;
      let y = hy - (app.content.chars[this.g!.s.hero]?.tall ?? 2) * T * 0.9 - 36;
      if (b.id !== this.you) {
        const o = this.others.get(b.id);
        if (!o) {
          b.t = 0;
          continue;
        }
        x = o.x * T;
        y = o.y * T - (app.content.chars[o.hero]?.tall ?? 2) * T * 0.9 - 36;
      }
      if (this.guests) {
        const name = b.id === this.you ? this.myName : this.others.get(b.id)?.name;
        if (!name) {
          b.t = 0;
          continue;
        }
        x = name.x;
        y = name.y - name.displayHeight - 8;
        b.box.setVisible(name.visible);
      }
      b.box.setPosition(x, y).setAlpha(Math.min(1, b.t * 2));
    }
    for (const b of this.bubbles.filter((x) => x.t <= 0)) b.box.destroy();
    this.bubbles = this.bubbles.filter((x) => x.t > 0);
  }

  private drawBall(now: number): void {
    const b = this.ball;
    const on = !!b;
    this.ballImg.setVisible(on);
    this.ballShadow.setVisible(on);
    this.ballString.setVisible(on);
    if (!b) return;
    const at = ballAt(b, (now - this.ballT0) / 1000, this.ballNow);
    const x = at.x * T;
    const y = at.y * T;
    const lift = at.h * T;
    const sc = 1.1 + Math.min(0.4, at.h * 0.1);
    this.ballShadow
      .setPosition(x, y)
      .setScale(1 - Math.min(0.5, at.h * 0.12))
      .setDepth(y - 1);
    this.ballImg
      .setPosition(x, y - lift)
      .setScale(sc)
      .setDepth(y + 2000);
    this.ballString
      .clear()
      .lineStyle(2, 0xffffff, 0.7)
      .lineBetween(x, y - lift, x + 4, y - lift + 22)
      .setDepth(y + 1999);
  }
}

function inBox(x: number, y: number): boolean {
  return x >= RACE_BOX.x0 && x < RACE_BOX.x1 && y >= RACE_BOX.y0 && y < RACE_BOX.y1;
}
/** A hero's picture set: the Christmas one when the layer is on and it exists (as in the World scene). */
function artOf(id: string): string {
  return xmasNow() && art.chars.sets[id + '_xmas'] ? id + '_xmas' : id;
}
/** A small rosette for the race's winner, drawn once. */
function ribbonTex(scene: Phaser.Scene): string {
  const key = 'meet_ribbon';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x2f6fd8, 1).fillTriangle(10, 22, 20, 22, 8, 44).fillTriangle(20, 22, 30, 22, 32, 44);
  g.fillStyle(0xf2b84b, 1).fillCircle(20, 18, 17);
  g.fillStyle(0xffe27a, 1).fillCircle(20, 18, 10);
  g.generateTexture(key, 40, 46);
  g.destroy();
  return key;
}
