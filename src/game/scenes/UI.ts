// The HUD and every menu, drawn over the world at a fixed 1920 x 1080.
import Phaser from 'phaser';
import { buildKeys, placeables } from '../../core/build.ts';
import { count, DAY_LEN } from '../../core/cond.ts';
import { canSkip } from '../../core/cutscene.ts';
import { cropAt } from '../../core/farm.ts';
import { goalLine } from '../../core/goal.ts';
import { arrivalHint } from '../../core/arrival.ts';
import { guideOf } from '../../core/guide.ts';
import { edgeBearing } from '../ui/bearing.ts';
import { findTarget } from '../../core/hero.ts';
import { hintOffer } from '../../core/hints.ts';
import { TAB_PRIZE } from '../../core/quests.ts';
import { cast, charName, fill } from '../../core/talk.ts';
import type { Ev, Game } from '../../core/types.ts';
import { art, prefetchPortrait } from '../assets.ts';
import { PortraitPrefetch } from '../portraitPrefetch.ts';
import { Sound } from '../audio.ts';
import { concertLevel, toggleSpeaker } from '../../core/concert.ts';
import { ConcertStrip } from '../show/controls.ts';
import { type Keys, touchState } from '../input.ts';
import { hotbarHop } from '../ui/juice/hudMotion.ts';
import { prefersLessMotion, Puppet } from '../puppet.ts';
import { autosave, localSaveRetained, saveDeclined } from '../save.ts';
import { MiniView } from '../ui/miniview.ts';
import { visitGreeting } from '../ui/morning.ts';
import type { PhotoEntry } from '../three/photo.ts';
import type { Cameo } from '../three/cameo.ts';
import { Ticket } from '../three/ticket.ts';
import { Compass } from '../three/compass.ts';
import { ivory, plate, satchelSlot } from '../three/hud.ts';
import { threeView, type WorldScene } from '../viewMode.ts';
import { PostMark } from '../ui/postmark.ts';
import { QuizView } from '../ui/quizview.ts';
import { potHint, potOf } from '../../core/pots.ts';
import { HintView } from '../ui/hintview.ts';
import { UiJuice } from '../ui/juice/director.ts';
import { LookView } from '../ui/menus/lookout.ts';
import { lampOn } from '../../core/lamp.ts';
import { shieldMax, worn } from '../ui/gear.ts';
import { stationNear } from '../../core/craft.ts';
import { type Overlay, hasOverlay, makeOverlay } from '../ui/overlays.ts';
import {
  colour,
  CREAM,
  fitSize,
  GOLD,
  H,
  clampOnScreen,
  icon,
  INK,
  LAYER,
  makeUiTextures,
  outlined,
  panel,
  setIcon,
  slot,
  SOFT,
  text,
  title,
  type Txt,
  W,
} from '../ui/kit.ts';
import { hdKey, hdTick } from '../../debug/hdoverlay.ts';
import { bestTool } from '../../core/bag.ts';
import { portraitShown, portraitZoom } from '../portraitFit.ts';

const T = 64;

/**
 * One message: a banner at the top (the few big moments) or a small strip on the right (things gained, short notes).
 * They all share one queue. One shows at a time, with at least GAP seconds of clear screen between two, and never
 * over a talk box, a story scene, a card, a menu or a mini-game.
 */
interface Msg {
  /** 'card': the morning card (a guest has come to stay, or a friend dropped in), in the look of the Tomorrow card */
  kind: 'banner' | 'toast' | 'card';
  /** higher goes first; strips are 0 */
  pri: number;
  head: string;
  sub: string;
  item: string | undefined;
  color: number;
  /** sound and sparkle when a banner lands: 'gold' adds confetti (shards and boss wins only) */
  chime: '' | 'soft' | 'gold';
  /** a strip of things gained: several fold into one strip */
  parts: { item: string; label: string; n: number }[];
  /** "Put it on? Space": the gear the rules are asking about (Space while it shows sends `wear`) */
  wear?: string;
  /** the morning card: who, and the present a visitor brought */
  who?: string;
  gift?: string;
  n?: number;
}
/** The message on screen now. */
interface Shown {
  m: Msg;
  box: Phaser.GameObjects.Container;
  /** seconds left, and seconds shown so far */
  life: number;
  age: number;
  leaving: boolean;
}
/** Seconds of clear screen between two messages. */
const GAP = 1.5;
/** Small strips slide in under the clock. */
const TOAST_Y = 300;
/** The banner lane: below the hearts row, clear of the clock on the right. */
const BANNER_Y = 120;
const CLOCK_LEFT = W - 340;
/** Boss fight lines that come as a big banner (one at a time), with the face of who it is about. */
const BOSS_BANNERS: Record<string, string> = {
  jockey_start: 'face_spider_jockey',
  jockey_off: 'face_skeleton',
  jockey_again: 'face_spider_jockey',
  king_phase0: 'face_creeper_king',
  king_phase1: 'face_creeper_king',
  king_phase2: 'face_creeper_king',
  king_hide: 'face_creeper_king',
  king_again: 'face_creeper_king',
};
/** A pooled screen-space particle. */
interface UBit {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  g: number;
  life: number;
  max: number;
  spin: number;
}
const MAX_BITS = 160;
/** A place name on the screen: 0.4 s in, 1.6 s held, 0.4 s out. */
const NAME_S = 2.4;
/** How long the morning card stays when Space does not close it first. */
const CARD_S = 5;
/**
 * Package 71 (D78, G: "the yellow arrow is too big"): the guide arrow's size on the 1920 x 1080 screen, in pixels across
 * its longest side, and its gentle pulse (a share of that size). With the pulse it stays under 40 pixels. The star over
 * the goal shrinks by the same share of its old size.
 */
export const ARROW_PX = 36;
/** G (22 Nov 2026: "very rapid moving and bounces around"): the pulse is very gentle and slow, and nothing bobs. */
export const ARROW_PULSE = 0.03;
const PULSE_RATE = 2;
const HELP_SHARE = 0.6;
/** Package 78: the red marker at the screen's edge for what hit her from off screen: how wide, and how long it stays. */
export const HIT_PX = 34;
export const HIT_SECS = 1;
/** The signs the objective chip shows for a kind of step when there is no thing to bring. */
const STEP_SIGN: Record<string, string> = {
  talk: 'ui_sign_talk',
  reach: 'ui_sign_go',
  night: 'ui_sign_go',
  sleep: 'ui_sign_go',
  lead: 'ui_sign_go',
  craft: 'ui_sign_make',
  place: 'ui_sign_make',
  defeat: 'ui_sign_fight',
  mini: 'ui_sign_play',
};
/** A picture bubble over someone who is waiting for a thing. */
interface Bubble {
  box: Phaser.GameObjects.Container;
  pic: Phaser.GameObjects.Image;
  n: Txt;
  tick: Phaser.GameObjects.Image;
  item: string;
}

/**
 * Issue 64: tips that name a key, as an iPad says them: the button's own word (the big button says Swing when a mob is
 * in reach; the small one says Bow once she has one).
 */
const TOUCH_TIPS: Record<string, string> = {
  fight_hint: 'Tap Swing when you see it. Then step back.',
  too_high: 'Too high for a sword. Tap Bow to shoot it.',
};

export class UI extends Phaser.Scene {
  world!: WorldScene;
  keys!: Keys;
  overlay: Overlay | null = null;
  private hearts: Phaser.GameObjects.Image[] = [];
  private heartKey = '';
  /** blue shield hearts came back: they bump once */
  private shieldBump = false;
  // the arrow count by the hotbar, when she wears a bow
  private arrowIcon!: Phaser.GameObjects.Image;
  private arrowText!: Txt;
  private arrowsShown = -1;
  private dial!: Phaser.GameObjects.Image;
  private hand!: Phaser.GameObjects.Image;
  private dayText!: Txt;
  private gemText!: Txt;
  private objBox!: Phaser.GameObjects.Graphics;
  private objText!: Txt;
  private objKey = '';
  private nudgeText!: Txt;
  /** the last tip turned into iPad words, and what it became */
  private tipFrom = '';
  private tipTo = '';
  private lastNudge = '';
  private bossNudge = '';
  private hot: { img: Phaser.GameObjects.Image; n: Txt; id: string; count: number }[] = [];
  private hotG!: Phaser.GameObjects.Graphics;
  private hotSel = -1;
  private hotHopAge = 1;
  private hintText!: Txt;
  /** "Not saving here", up for as long as saves keep failing */
  private saveSign!: Phaser.GameObjects.Container;
  private accessibleStatus?: HTMLElement;
  /** package 78: "R: Eat" while the strip shows it (a tap on that end of the strip eats, on touch) */
  private eatLabel = '';
  /** issue 68: the touch layer's word for the big button while "Put it on?" asks ('' when it does not) */
  askWord = '';
  private hintKey = '';
  private arrow!: Phaser.GameObjects.Image;
  private marker!: Phaser.GameObjects.Image;
  /** G (22 Nov 2026): a small house sign by the star on a door, or by the edge arrow, when the goal is inside */
  private houseSign!: Phaser.GameObjects.Image;
  /** package 78: where the last thing that hurt her stood (tiles), and the seconds its edge marker has left */
  private hitFrom = { x: 0, y: 0, left: 0 };
  private hitArrow!: Phaser.GameObjects.Image;
  /** the frames-a-second read-out (the ` key), and seconds until it is written again */
  private fpsText!: Phaser.GameObjects.Text;
  get frameRateShown(): boolean {
    return this.fpsText.visible;
  }
  toggleFrameRate(): void {
    hdKey(this, this.fpsText, !this.fpsText.visible);
  }
  private fpsT = 0;
  /** package 73a (I3): the island from above while she looks out of a telescope or a window */
  private lookView!: LookView;
  // messages: one queue, one on screen at a time
  private msgQ: Msg[] = [];
  private cur: Shown | null = null;
  /** seconds since the last message left the screen */
  private clearT = 99;
  /** for the calm check and the smoke run: how many showed, the most at once, the shortest gap between two */
  readonly msgStats = { shown: 0, now: 0, most: 0, minGap: 99 };
  /** seconds the screen has been free of talk, cutscenes, cards and menus (queued fanfares wait for a short gap) */
  private freeT = 0;
  // dialogue
  private dlg!: Phaser.GameObjects.Container;
  private dlgName!: Txt;
  private dlgText!: Txt;
  private dlgMore!: Phaser.GameObjects.Image;
  private dlgChoices: Txt[] = [];
  /** the talk box itself, redrawn taller when its choices lift it */
  private dlgBox!: Phaser.GameObjects.Graphics;
  private dlgPick!: Phaser.GameObjects.Image;
  private dlgLine = '';
  private dlgSpeaker = '';
  private dlgShown = -1;
  private captionWidth = 0;
  private portrait: Puppet | null = null;
  private portraitId = '';
  private portraitPrefetch!: PortraitPrefetch;
  private portraitHintAge = 0;
  private portraitHintX = Number.NaN;
  private portraitHintY = Number.NaN;
  private portraitHintArea = '';
  private portraitHintFacing = '';
  private dlgRight = false;
  // cards
  private card!: Phaser.GameObjects.Container;
  private cardTitle!: Txt;
  private cardLines!: Txt;
  private cardKey = '';
  // build strip
  private buildBox!: Phaser.GameObjects.Container;
  private buildIcons: Phaser.GameObjects.Image[] = [];
  private buildKey = '';
  private buildText!: Txt;
  private areaBanner!: Txt;
  private lastRegion = '';
  /** place names waiting to show, and seconds left of the one showing */
  private nameQ: { name: string; sub: string }[] = [];
  /** region by its map code, built once (looked up as she walks) */
  private regionByCode: Record<string, { name: string }> = {};
  private nameT = 0;
  /** the last name shown and when, so a place found and a region walked into never say the same name twice */
  private nameSaid = '';
  private nameAt = -99;
  /** the day the morning card was shown: one card a morning */
  private morningDay = -1;
  private areaSub!: Txt;
  private t = 0;
  private extra: Phaser.GameObjects.GameObject[] = [];
  private juice!: UiJuice;
  private mini!: MiniView;
  /** package 73b: the school quiz's board and the Post Office's "new" mark */
  private quiz!: QuizView;
  private postMark!: PostMark;
  /** a hint when she struggles (src/core/hints.ts) */
  private hints!: HintView;
  // the objective chip: a picture, a number, a few words
  private objIcon!: Phaser.GameObjects.Image;
  private objNum!: Txt;
  private objW = 0;
  private objH = 0;
  private objY = 96;
  private bubbles: Bubble[] = [];
  // the journal hint (K) and the hold-X-to-skip ring
  private kIcon!: Phaser.GameObjects.Image;
  private kText!: Txt;
  private kDot!: Phaser.GameObjects.Arc;
  private ticket?: Ticket;
  private skipBox!: Phaser.GameObjects.Container;
  private skipRing!: Phaser.GameObjects.Graphics;
  private skipShown = -1;
  // juice
  private bits: UBit[] = [];
  private bitPool: UBit[] = [];
  private redEdge!: Phaser.GameObjects.Image;
  private objFlash!: Phaser.GameObjects.Graphics;
  private objTick!: Phaser.GameObjects.Image;
  /** seconds the done step's line stays with its tick before the next goal comes */
  private tickHold = 0;
  /** "H: hint", small under the goal line when she has not moved it forward for a while */
  private hintAsk!: Txt;
  private dlgKeys!: Txt;
  // package 46: small pictures of keys, shown the first times they matter and then gone
  private walkHint!: Phaser.GameObjects.Container;
  private walkLabel!: Txt;
  private walkFrom: { x: number; y: number } | null = null;
  private walked = false;
  private spaceCap!: Phaser.GameObjects.Container;
  private hintCap!: Phaser.GameObjects.Container;
  private mIcon!: Phaser.GameObjects.Image;
  private mText!: Txt;
  private hasMap = false;
  private handG!: Phaser.GameObjects.Graphics;
  private handImg!: Phaser.GameObjects.Image;
  private handId = '';
  private compass?: Compass;
  private concert?: ConcertStrip;
  private dialLabel!: Txt;
  private dialLabelDone = false;
  private gemIcon!: Phaser.GameObjects.Image;
  private gemsShown = -1;
  private lastMode = '';
  // package 67: on an iPad (the touch layer shown) the key pictures give way to words and the buttons' own names
  private touchOn = false;
  private walkBehind = false;
  private get clearTop() {
    return this.touchOn && touchState.rowBottom > 0 ? touchState.rowBottom + 14 : 0;
  }
  private cardMore!: Txt;
  private hotNums: Txt[] = [];
  private walkCaps: Phaser.GameObjects.Container[] = [];
  private skipLabel!: Txt;
  private skipX!: Txt;
  private buildDone!: Txt;

  constructor() {
    super('UI');
  }
  get g(): Game {
    return this.world.g;
  }

  create(): void {
    this.world = this.scene.get('World') as WorldScene;
    this.keys = this.world.keys;
    makeUiTextures(this);
    // package 60: the ` key (top left of the keyboard) shows a small frames-a-second read-out in the top left corner
    // for G, off by default (not a function key: checklist CT2)
    this.fpsText = this.add
      .text(6, 2, '', {
        fontFamily: 'monospace',
        fontSize: threeView ? '24px' : '20px',
        color: '#ffffff',
        backgroundColor: '#000000a0',
      })
      .setDepth(10000)
      .setVisible(false);
    // backtick again: FPS plus the HD overlay (src/debug/hdoverlay.ts), then off
    // a held key must not cycle the readout at the repeat rate
    this.input.keyboard?.on('keydown-BACKTICK', (e: KeyboardEvent) => {
      if (!e.repeat) hdKey(this, this.fpsText);
    });
    this.lookView = new LookView(this);
    // hearts
    // red hearts, then up to 4 blue shield hearts after them
    for (let i = 0; i < 18; i++)
      this.hearts.push(this.add.image(54 + (i % 10) * 58, 54 + Math.floor(i / 10) * 54, 'ui_heart0').setVisible(false));
    // clock, day, emeralds
    this.dial = this.add.image(W - 68, 68, 'ui_dial').setScale(0.8);
    if (threeView) this.compass = new Compass(this);
    this.hand = this.add
      .image(W - 68, 68, 'ui_hand')
      .setOrigin(0.5, 1)
      .setScale(0.8);
    this.dayText = outlined(this, W - 134, 20, '', 34).setOrigin(1, 0);
    this.gemIcon = this.add.image(W - 154, 94, 'ui_emerald').setScale(0.85);
    this.extra.push(this.gemIcon);
    this.gemText = outlined(this, W - 184, 70, '0', 36).setOrigin(1, 0);
    // objective
    this.objBox = this.add.graphics();
    this.objIcon = this.add.image(64, 196, 'ui_starbig');
    this.objNum = title(this, 102, 170, '', 36, threeView ? '#ffd68a' : '#b3541e');
    this.objText = text(this, 102, 172, '', 32, threeView ? ivory : INK, 520);
    this.nudgeText = outlined(this, 40, 268, '', 30, 620);
    // package 60: "H: help" was faint on grass: the size of the caption, full strength, on a soft dark plate
    this.hintAsk = outlined(this, 40, 268, '', 28).setVisible(false);
    this.hintAsk.setBackgroundColor('#2a1c10cc').setPadding(10, 4, 10, 4);
    // package 68: the words under the goal line sit on the same plate, so they read at night too
    this.nudgeText.setPadding(10, 4, 10, 4);
    // hotbar
    this.hotG = this.add.graphics();
    for (let i = 0; i < 8; i++) {
      const x = W / 2 - 4 * 92 + i * 92 + 46;
      const img = this.add.image(x, H - 70, '__DEFAULT').setVisible(false);
      const n = outlined(this, x + 36, H - 54, '', 24).setOrigin(1, 0);
      this.hot.push({ img, n, id: '', count: 0 });
      const num = outlined(this, x - 34, H - 110, String(i + 1), 20);
      if (threeView) num.setColor('#ffe2a0').setStroke('#191117', 3);
      this.hotNums.push(num);
      this.extra.push(num);
    }
    // package 71 (D78): the bag chooses what is on these buttons; the label says so (hidden with the bar, and on touch,
    // which has its own bag button), above the bar's right end, clear of the hint strip
    const bagCap = outlined(this, W / 2 + 4 * 92, H - 150, this.g.c.strings.hot_bag ?? 'E Bag', 26).setOrigin(1, 0);
    this.hotNums.push(bagCap);
    this.extra.push(bagCap);
    // arrows left, by the hotbar's left end (the hint strip has the right)
    this.arrowIcon = icon(this, 'arrow', W / 2 - 4 * 92 - 96, H - 70, 52)
      .setAngle(-45)
      .setVisible(false);
    this.arrowText = outlined(this, W / 2 - 4 * 92 - 14, H - 70, '', 32)
      .setOrigin(1, 0.5)
      .setVisible(false);
    // hint strip
    this.hintText = outlined(this, W - 40, H - 78, '', 34).setOrigin(1, 0);
    // the bottom left corner is free in both views: the goal, the clock, the hotbar and the touch buttons lie elsewhere
    const signG = this.add.graphics();
    const signT = text(this, 22, 12, this.g.c.strings.not_saving ?? '', 28, threeView ? ivory : INK);
    if (threeView) plate(signG, 0, 0, signT.width + 44, 62);
    else panel(signG, 0, 0, signT.width + 44, 62, 0xfff3b0, 0x3b2a1a, 18);
    this.saveSign = this.add.container(24, H - 86, [signG, signT]).setVisible(false);
    // helper
    this.arrow = this.add.image(0, 0, 'ui_arrow').setVisible(false);
    this.marker = this.add.image(0, 0, 'ui_starbig').setVisible(false);
    this.hitArrow = this.add.image(0, 0, 'ui_arrow').setTint(0xff3b3b).setVisible(false);
    // dialogue
    const dg = this.add.graphics();
    if (threeView) plate(dg, 250, 772, 1420, 268);
    else panel(dg, 250, 772, 1420, 268);
    this.dlgBox = dg;
    const nameG = this.add.graphics();
    if (threeView) plate(nameG, 520, 728, 360, 76, true);
    else panel(nameG, 520, 728, 360, 76, GOLD, 0x3b2a1a, 22);
    this.dlgName = title(this, 700, 742, '', 38, threeView ? '#ffe3a2' : '#3b2a1a').setOrigin(0.5, 0);
    this.dlgText = text(this, 320, 826, '', 40, threeView ? ivory : INK, 1280);
    this.dlgMore = this.add.image(1610, 992, 'ui_arrow').setAngle(90).setScale(0.6);
    this.dlgPick = this.add.image(0, 0, 'ui_arrow').setScale(0.6);
    // a choice says its keys (package 53a)
    this.dlgKeys = text(
      this,
      1640,
      1000,
      this.g.c.strings.choose_keys ?? 'Up and down. Space.',
      28,
      threeView ? '#b9d5d6' : SOFT,
    )
      .setOrigin(1, 1)
      .setVisible(false);
    this.dlg = this.add
      .container(0, 0, [dg, nameG, this.dlgName, this.dlgText, this.dlgMore, this.dlgPick, this.dlgKeys])
      .setVisible(false)
      .setDepth(LAYER.talk);
    for (let i = 0; i < 4; i++) {
      const c = text(this, 420, 0, '', 38, INK);
      this.dlgChoices.push(c);
      this.dlg.add(c);
    }
    // cards (Tomorrow, carried home)
    const cg = this.add.graphics();
    cg.fillStyle(0x10131f, 0.72).fillRect(0, 0, W, H);
    panel(cg, W / 2 - 520, 250, 1040, 560);
    this.cardTitle = title(this, W / 2, 292, '', 64).setOrigin(0.5, 0);
    this.cardLines = text(this, W / 2 - 420, 410, '', 40, INK, 840);
    const more = outlined(this, W / 2, 840, '', 34).setOrigin(0.5, 0);
    more.setText('Space');
    this.cardMore = more;
    this.card = this.add
      .container(0, 0, [cg, this.cardTitle, this.cardLines, more])
      .setVisible(false)
      .setDepth(LAYER.card);
    // build strip
    const bg = this.add.graphics();
    panel(bg, W / 2 - 560, H - 300, 1120, 150);
    this.buildText = text(this, W / 2 - 530, H - 196, '', 26, SOFT);
    // on an iPad there is no B key: a Done word on the strip ends building
    this.buildDone = title(this, W / 2 + 530, H - 204, '', 36, '#b3541e')
      .setOrigin(1, 0)
      .setVisible(false);
    this.buildBox = this.add.container(0, 0, [bg, this.buildText, this.buildDone]).setVisible(false);
    for (let i = 0; i < 9; i++) {
      const im = this.add.image(W / 2 - 480 + i * 96, H - 244, '__DEFAULT').setVisible(false);
      this.buildIcons.push(im);
      this.buildBox.add(im);
    }
    this.areaBanner = outlined(this, W / 2, 150, '', threeView ? 42 : 60)
      .setOrigin(0.5, 0)
      .setAlpha(0);
    // a landmark's view: one short line under its name
    this.areaSub = outlined(this, W / 2, 232, '', threeView ? 28 : 34, threeView ? 820 : 1100)
      .setOrigin(0.5, 0)
      .setAlpha(0);
    for (const r of Object.values(this.g.c.regions)) this.regionByCode[r.code] = r;
    this.juice = new UiJuice(this, this.world, {
      game: this.g,
      dt: 0,
      reduced: false,
      hotbar: this.hot,
      hearts: this.hearts,
      dial: this.dial,
      hand: this.hand,
      gemText: this.gemText,
    });
    this.mini = new MiniView(this);
    this.quiz = new QuizView(this);
    this.postMark = new PostMark(this);
    this.hints = new HintView(this, this.mini);
    this.makeJuice();
    this.makeHints();
    this.makeKeys();
    this.portraitHintAge = 0;
    this.portraitHintX = Number.NaN;
    this.portraitHintY = Number.NaN;
    this.portraitHintArea = '';
    this.portraitHintFacing = '';
    this.portraitPrefetch = new PortraitPrefetch((id) => prefetchPortrait(this, id));
    this.world.events.on('ev', this.onEvent, this);
    this.keys.actHook = () => this.answerAsk();
    if (threeView) {
      const status = document.createElement('div');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      Object.assign(status.style, {
        position: 'absolute',
        width: '1px',
        height: '1px',
        overflow: 'hidden',
        clipPath: 'inset(50%)',
      });
      document.body.appendChild(status);
      this.accessibleStatus = status;
    }
    this.events.once('shutdown', () => {
      this.concert = undefined;
      this.accessibleStatus?.remove();
      this.accessibleStatus = undefined;
      this.portraitPrefetch.cancel();
      this.portrait?.destroy();
      this.portrait = null;
      this.portraitId = '';
      this.juice.destroy();
      this.world.events.off('ev', this.onEvent, this);
      this.keys.actHook = null;
    });
  }

  // ---------------------------------------------------------------- events from the rules

  private onEvent(ev: Ev): void {
    this.juice.event(ev, this.g);
    const g = this.g;
    switch (ev.t) {
      case 'toast': {
        const S = g.c.strings;
        if (ev.kind === 'item') this.gained(ev.item ?? '', ev.text, ev.n ?? 1);
        else if (ev.kind === 'info') {
          if (ev.text === 'fish_away') Sound.sfx('away', 0.8);
          if (BOSS_BANNERS[ev.text]) this.bossBanner(ev.text);
          else if (ev.text !== 'page_done') this.note('', fill(g, S[ev.text] ?? ev.text), 0xe8f4ff);
        } else if (ev.kind === 'step') {
          // the objective chip says it (and flashes); a note only when no quest is on the chip
          if (!g.s.tracked) this.note('', ev.text, 0xfff3b0);
        } else if (ev.kind === 'recipe') this.note(ev.item ?? '', `New recipe: ${ev.text}`, 0xd6efff);
        else if (ev.kind === 'quest') {
          if (ev.item === 'done') this.big('Quest done!', ev.text, undefined, 0xffd24a, 3, 'soft');
          // a new quest that goes on the chip needs no message: the chip itself changes
          else if (fill(g, g.c.quests[g.s.tracked ?? '']?.name ?? '') !== ev.text)
            this.note('', `New quest: ${ev.text}`, 0xc9f2c0);
        } else if (ev.kind === 'heart') this.big('A new heart!', '', 'ui_heart2', 0xff9aa8, 2, 'soft');
        else if (ev.kind === 'shard')
          this.big('A star shard!', `${ev.n ?? g.s.shards} of 7`, 'shard', 0xfff3b0, 5, 'gold');
        else if (ev.kind === 'hero')
          this.big(`${ev.text} can now be your hero!`, 'Swap at the mirror.', undefined, 0xd9c2ff, 2, 'soft');
        // 'mail' is told by the reward event; 'sticker' lands quietly on the K hint
        break;
      }
      case 'reward':
        this.onReward(ev.kind, ev.id);
        break;
      case 'sfx':
        if (ev.id === 'ouch') this.hurtEdge();
        break;
      case 'fx':
        // package 78 and 86: the red mark over whatever hit her (hero.ts hurtHero; a mob's notice or wind-up mark is no hit): remember it for the screen's edge
        if (ev.id === 'warn' && ev.item === 'hit') this.hitFrom = { x: ev.x, y: ev.y, left: HIT_SECS };
        break;
      case 'open':
        this.open(ev.ui, ev.arg);
        break;
      case 'gear':
        if (ev.kind === 'ask' && ev.item) this.ask(ev.item);
        else if (ev.kind === 'shieldBack') this.shieldBump = true;
        // worn, off, upgrade: the rules play the sound; the Gear page and the upgrade menu show it
        break;
      case 'place':
        this.placeFound(ev.id);
        break;
      case 'arrive':
        this.morning({ who: ev.who });
        break;
      case 'visit':
        this.morning({ who: ev.who, gift: ev.gift, n: ev.n });
        break;
      case 'save': {
        const result = autosave(g, ev.site);
        if (result) this.failedSaves = 0;
        else if (result === false && ++this.failedSaves === 2)
          this.note('', 'Could not save here. Try Save now.', 0xfff3b0);
        break;
      }
      case 'act':
        if (ev.kind === 'hug') this.hugHearts();
        break;
      default:
        // 'light' (a region lights up) needs no words: the world shows it, and the shard banner has just said why
        break;
    }
  }

  open(name: string, arg?: string): void {
    if (this.overlay) this.closeOverlay(true);
    if (name === 'build') {
      this.keys.send({ c: 'build', on: true });
      return;
    }
    if (name === 'bag' && !arg) {
      // By a table or furnace, E opens the recipe list (design section 3).
      if (stationNear(this.g, 'table')) name = 'craft';
      else if (stationNear(this.g, 'furnace')) {
        name = 'craft';
        arg = 'furnace';
      }
    }
    if (!hasOverlay(name)) return;
    if (name === 'journal' || name === 'stickers') this.kDot.setVisible(false).setData('on', false);
    const o = makeOverlay(this, name, arg);
    if (!o) return;
    this.overlay = o;
    this.world.menuOpen = true;
    this.keys.clearPresses();
    Sound.sfx('open');
  }
  closeOverlay(quiet = false): void {
    if (!this.overlay) return;
    if (!quiet) Sound.sfx('close', 0.8);
    this.overlay.close();
    this.overlay = null;
    this.world.menuOpen = false;
    this.keys.clearPresses();
    this.keys.reset();
  }

  // ---------------------------------------------------------------- messages

  /** Put a message in the queue: banners first (the highest first), then strips in the order they came. */
  private enqueue(m: Msg): void {
    let i = this.msgQ.length;
    while (i > 0 && this.msgQ[i - 1]!.pri < m.pri) i--;
    this.msgQ.splice(i, 0, m);
    // never a long backlog: the oldest plain strip gives way, then the lowest banner
    if (this.msgQ.length > 5) {
      const old = this.msgQ.findIndex((x) => x.kind === 'toast' && !x.parts.length);
      this.msgQ.splice(old >= 0 ? old : this.msgQ.length - 1, 1);
    }
  }

  /** Something gained. Things gained close together fold into one strip. */
  private gained(item: string, label: string, n: number): void {
    const fresh = this.cur && !this.cur.leaving && this.cur.m.parts.length && this.cur.age < 1.2 ? this.cur : null;
    const m = this.msgQ.find((x) => x.parts.length) ?? fresh?.m;
    if (!m) {
      this.enqueue({
        kind: 'toast',
        pri: 0,
        head: '',
        sub: '',
        item: undefined,
        color: 0xfff8e7,
        chime: '',
        parts: [{ item, label, n }],
      });
      return;
    }
    const same = m.parts.find((x) => x.item === item && x.label === label);
    if (same) same.n += n;
    else m.parts.push({ item, label, n });
    if (fresh && m === fresh.m) {
      this.fillToast(fresh.box, m);
      fresh.life = Math.max(fresh.life, 2.2);
    }
  }

  /** A short note as a small strip. The same note already showing or waiting is not said twice. */
  private note(item: string, label: string, color: number): void {
    if (!label) return;
    if (this.cur?.m.head === label || this.msgQ.some((x) => x.head === label)) return;
    this.enqueue({ kind: 'toast', pri: 0, head: label, sub: '', item: item || undefined, color, chime: '', parts: [] });
  }

  /** A banner for the few big moments: a quest done, a heart, a shard, a new hero, a full journal tab, a boss line. */
  private big(
    head: string,
    sub: string,
    item: string | undefined,
    color: number,
    pri = 1,
    chime: Msg['chime'] = '',
  ): void {
    this.enqueue({ kind: 'banner', pri, head, sub, item, color, chime, parts: [] });
  }

  /**
   * New gear: "Put it on? Space", one quiet strip with its picture, never a card. It goes first in the queue (the
   * question only waits a few seconds) and replaces an older question still waiting.
   */
  private ask(item: string): void {
    this.msgQ = this.msgQ.filter((x) => !x.wear);
    this.enqueue({
      kind: 'toast',
      pri: 6,
      // on an iPad the big button says Wear while this shows (issue 68)
      head: this.touchOn ? 'Put it on? Tap Wear.' : 'Put it on? Space',
      sub: '',
      item,
      color: 0xd6efff,
      chime: '',
      parts: [],
      wear: item,
    });
  }

  /** Space went down in play: when "Put it on? Space" is showing, it puts the gear on and takes the press. */
  private answerAsk(): boolean {
    const c = this.cur;
    const g = this.g;
    // Space closes the morning card (not the press that woke her: it has been up a moment first)
    if (c?.m.kind === 'card' && !c.leaving && !this.overlay && g.rt.mode === 'play' && c.age > 0.5) {
      this.hideMsg(false);
      return true;
    }
    // the board in the Square: Space opens the list of up to 3 jobs (the menu takes one with the accept command)
    if (!this.overlay && g.rt.mode === 'play' && (g.rt.hint === 'board' || g.rt.hint === 'bounty') && !c?.m.wear) {
      this.open('board');
      return true;
    }
    if (!c?.m.wear || c.leaving || this.overlay || g.rt.mode !== 'play' || g.rt.ask !== c.m.wear) return false;
    this.keys.send({ c: 'wear', item: c.m.wear });
    this.hideMsg(false);
    return true;
  }

  /**
   * A boss line as a banner: the first sentence is the heading, the rest goes under it. It goes to the front of the
   * queue, plain strips waiting behind it are dropped, and the same line is never said twice in a row.
   */
  private bossBanner(key: string): void {
    const line = fill(this.g, this.g.c.strings[key] ?? key);
    const cut = line.search(/[.!?] /);
    const head = cut > 0 ? line.slice(0, cut + 1) : line;
    const sub = cut > 0 ? line.slice(cut + 2) : '';
    if (this.cur?.m.head === head || this.msgQ.some((b) => b.head === head)) return;
    this.msgQ = this.msgQ.filter((x) => x.kind === 'banner');
    this.big(head, sub, BOSS_BANNERS[key], 0xffd9a8, 4);
  }

  /** The words and pictures of a strip. */
  private fillToast(box: Phaser.GameObjects.Container, m: Msg): number {
    box.removeAll(true);
    const g = this.add.graphics();
    box.add(g);
    let x = 22;
    let high = 62;
    if (m.parts.length <= 1) {
      const p = m.parts[0];
      const pic = p ? p.item : (m.item ?? '');
      if (pic) {
        box.add(icon(this, pic, x + 20, 31, 42));
        x += 52;
      }
      // package 69: never off the edge: a long line wraps inside the strip
      const t = text(
        this,
        x,
        12,
        p ? `${p.n > 1 ? `${p.n} ` : ''}${p.label}` : m.head,
        28,
        threeView ? ivory : INK,
        620 - x - 24,
      );
      box.add(t);
      x += t.width;
      high = Math.max(62, t.height + 24);
    } else {
      // several things at once: pictures and numbers, no words to read
      const shown = m.parts.slice(0, 5);
      for (const p of shown) {
        if (p.item) {
          box.add(icon(this, p.item, x + 20, 31, 42));
          x += 46;
        }
        const t = text(this, x, 12, String(p.n), 28, threeView ? ivory : INK);
        box.add(t);
        x += t.width + 22;
      }
      if (m.parts.length > shown.length) {
        const t = text(this, x, 12, `+${m.parts.length - shown.length}`, 28, threeView ? ivory : SOFT);
        box.add(t);
        x += t.width + 22;
      }
      x -= 22;
    }
    const w = Math.min(620, x + 24);
    if (threeView) plate(g, 0, 0, w, high);
    else panel(g, 0, 0, w, high, m.color, 0x3b2a1a, 18);
    return w;
  }

  private showMsg(m: Msg): void {
    const st = this.msgStats;
    st.shown++;
    st.now++;
    st.most = Math.max(st.most, st.now);
    if (st.shown > 1) st.minGap = Math.min(st.minGap, this.clearT);
    if (m.kind === 'toast') {
      const box = this.add.container(W + 20, TOAST_Y).setDepth(LAYER.msg);
      const w = this.fillToast(box, m);
      box.setData('w', w);
      // a question stays while the rules wait for the answer
      const life = m.wear ? Math.max(1.5, this.g.rt.ask === m.wear ? this.g.rt.askT : 0) : 2.8;
      this.cur = { m, box, life, age: 0, leaving: false };
      return;
    }
    if (m.kind === 'card') {
      this.showCard(m);
      return;
    }
    const { head, sub, item, color } = m;
    const g = this.add.graphics();
    const advice = threeView && !!item && Object.values(BOSS_BANNERS).includes(item);
    const headT = title(this, 0, 18, head, advice ? 36 : 46, threeView ? '#ffdd92' : undefined).setOrigin(0.5, 0);
    const subT = sub
      ? text(this, 0, advice ? 66 : 82, sub, advice ? 32 : 34, threeView ? ivory : SOFT).setOrigin(0.5, 0)
      : null;
    // as wide as its words, and never over the objective (top left) or the clock (top right); words too long for the
    // widest banner wrap inside it and the banner grows taller (G, 2 Dec 2026: nothing runs past its edge)
    const margin = advice ? 150 : item ? 230 : 100;
    const maximum = advice ? 643 : 760;
    const room = maximum - margin;
    if (headT.width > room) {
      headT.setWordWrapWidth(room, true).setAlign('center');
      subT?.setY(headT.y + headT.height + 8);
    }
    if (subT && subT.width > room) subT.setWordWrapWidth(room, true).setAlign('center');
    const high = Math.max(
      sub ? (advice ? 126 : 150) : 110,
      (subT ? subT.y + subT.height : headT.y + headT.height) + 18,
    );
    const w = Math.max(480, Math.min(maximum, Math.max(headT.width, subT?.width ?? 0) + margin));
    const objRight = this.objKey && this.objBox.visible ? 24 + this.objW + 24 : 0;
    const cx = advice ? 26 + w / 2 : Math.min(CLOCK_LEFT - w / 2, Math.max(W / 2, objRight + w / 2));
    const byTop = advice ? 333 : threeView ? Math.max(28, this.clearTop) : BANNER_Y;
    const off = advice ? 41 : item ? 50 : 0;
    headT.setX(off);
    subT?.setX(off);
    if (threeView) plate(g, -w / 2, 0, w, high, true);
    else panel(g, -w / 2, 0, w, high, color, 0x3b2a1a, 30);
    const parts: Phaser.GameObjects.GameObject[] = [g, headT];
    if (subT) parts.push(subT);
    if (item)
      parts.push(
        item.startsWith('ui_')
          ? this.add.image(-w / 2 + 80, high / 2, item).setScrollFactor(0)
          : icon(this, item, -w / 2 + (advice ? 59 : 80), high / 2, advice ? 72 : 88),
      );
    const box = this.add.container(advice ? -w : cx, advice ? byTop : -180, parts).setDepth(LAYER.banner);
    this.cur = { m, box, life: 2.9, age: 0, leaving: false };
    this.juice.banner(m, box, w, high);
    this.tweens.add({
      targets: box,
      x: cx,
      y: byTop,
      duration: advice ? 260 : 380,
      ease: advice ? 'Cubic.easeOut' : 'Back.easeOut',
    });
    // land: a sparkle round the banner, and the sound the moment deserves
    const by = byTop + high / 2;
    if (m.chime === 'gold') {
      this.sparks(cx, by, 26, [0xfff3b0, 0xffd24a, 0xffffff], 520, 1.1, 'fx_star');
      Sound.arp('bell', [0, 4, 7, 12], 0.09, 0.7);
      // confetti is for shards and boss wins only
      this.confetti(70);
    } else {
      if (!advice) this.sparks(cx, by, 12, [0xffffff, color], 380, 0.8, 'fx_star');
      if (m.chime === 'soft') Sound.arp('bell', [0, 4, 7], 0.07, 0.6);
    }
  }

  /** Take the message off the screen. `now` is for a talk or a scene taking over: nothing may show over those. */
  private hideMsg(now: boolean): void {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    // the clear time is counted from the moment it has slid away
    this.clearT = now ? 0 : -0.26;
    this.msgStats.now--;
    this.tweens.killTweensOf(c.box);
    if (now) {
      c.box.destroy();
      // cut short before she could read it: it comes back afterwards
      if (c.age < 1.2 && !c.leaving) this.msgQ.unshift({ ...c.m, chime: '' });
      return;
    }
    const side = threeView && c.m.item && Object.values(BOSS_BANNERS).includes(c.m.item);
    const out =
      c.m.kind === 'banner' ? (side ? { x: -750 } : { y: -200 }) : c.m.kind === 'card' ? { alpha: 0 } : { x: W + 40 };
    this.tweens.add({ targets: c.box, ...out, duration: 260, ease: 'Quad.easeIn', onComplete: () => c.box.destroy() });
  }

  /** One message at a time, a clear screen between two, and nothing over a talk, a scene, a card or a menu. */
  private updateMsgs(dt: number, held: boolean): void {
    const c = this.cur;
    if (held) {
      this.hideMsg(true);
      this.clearT += dt;
      return;
    }
    if (c) {
      c.age += dt;
      // a question that has been answered (or has run out) goes at once
      if (c.m.wear && this.g.rt.ask !== c.m.wear) c.life = 0;
      // a short stay when others are waiting (a question keeps its time)
      c.life -= this.msgQ.length && !c.m.wear ? dt * 1.3 : dt;
      if (c.m.kind === 'toast') {
        const w = c.box.getData('w') as number;
        c.box.x += (W - w - 30 - c.box.x) * Math.min(1, dt * 12);
      }
      if (c.life <= 0) this.hideMsg(false);
      return;
    }
    this.clearT += dt;
    // a question nobody is waiting on any more is not asked
    this.msgQ = this.msgQ.filter((x) => !x.wear || this.g.rt.ask === x.wear);
    if (!this.msgQ.length || this.clearT < GAP || this.freeT < 0.4) return;
    // a banner would sit on a place name: it waits for the name to go
    if (this.msgQ[0]!.kind !== 'toast' && this.nameT > 0) return;
    this.showMsg(this.msgQ.shift()!);
  }

  // ---------------------------------------------------------------- juice

  private makeJuice(): void {
    const mk = (key: string, draw: (g: Phaser.GameObjects.Graphics) => void, w: number, h: number) => {
      if (this.textures.exists(key)) return;
      const gr = this.make.graphics({ x: 0, y: 0 }, false);
      draw(gr);
      gr.generateTexture(key, w, h);
      gr.destroy();
    };
    // a soft red edge, drawn small and stretched to the screen
    mk(
      'ui_redge',
      (g) => {
        for (let i = 0; i < 40; i++) {
          const a = ((40 - i) / 40) ** 2.2 * 0.5;
          g.lineStyle(2, 0xff2a3a, a).strokeRect(i, i, 480 - 2 * i, 270 - 2 * i);
        }
      },
      480,
      270,
    );
    mk(
      'ui_tick',
      (g) => {
        g.fillStyle(0x3b2a1a, 1).fillCircle(24, 24, 23);
        g.fillStyle(0x5cc85c, 1).fillCircle(24, 24, 19);
        g.lineStyle(7, 0xffffff, 1).beginPath().moveTo(13, 25).lineTo(21, 33).lineTo(36, 15).strokePath();
      },
      48,
      48,
    );
    this.redEdge = this.add
      .image(0, 0, 'ui_redge')
      .setOrigin(0, 0)
      .setDisplaySize(W, H)
      .setAlpha(0)
      .setDepth(LAYER.edge)
      .setVisible(false);
    this.objFlash = this.add.graphics().setAlpha(0);
    this.objTick = this.add.image(0, 0, 'ui_tick').setVisible(false);
    // the signs the objective chip uses for a kind of step: a gold disc with one plain shape
    const sign = (key: string, draw: (g: Phaser.GameObjects.Graphics) => void) =>
      mk(
        key,
        (g) => {
          g.fillStyle(0x3b2a1a, 1).fillCircle(32, 32, 32);
          g.fillStyle(0xffd24a, 1).fillCircle(32, 32, 27);
          g.fillStyle(0x3b2a1a, 1);
          draw(g);
        },
        64,
        64,
      );
    sign('ui_sign_talk', (g) => {
      g.fillRoundedRect(14, 16, 36, 24, 9).fillTriangle(22, 38, 34, 38, 20, 50);
      g.fillStyle(0xffd24a, 1).fillCircle(24, 28, 3).fillCircle(32, 28, 3).fillCircle(40, 28, 3);
    });
    sign('ui_sign_go', (g) => {
      g.fillRect(14, 27, 22, 10).fillTriangle(34, 16, 52, 32, 34, 48);
    });
    sign('ui_sign_make', (g) => {
      g.fillRoundedRect(16, 15, 30, 14, 4);
      g.lineStyle(7, 0x3b2a1a, 1).lineBetween(31, 29, 31, 50);
    });
    sign('ui_sign_fight', (g) => {
      g.lineStyle(7, 0x3b2a1a, 1).lineBetween(21, 43, 45, 17).lineBetween(17, 33, 31, 47);
      g.fillCircle(17, 47, 5);
    });
    sign('ui_sign_play', (g) => {
      const pts = Array.from({ length: 10 }, (_v, i) => ({
        x: 32 + Math.cos((i / 10) * Math.PI * 2 - Math.PI / 2) * (i % 2 ? 9 : 20),
        y: 33 + Math.sin((i / 10) * Math.PI * 2 - Math.PI / 2) * (i % 2 ? 9 : 20),
      }));
      g.fillPoints(pts, true);
    });
    // a house with an open door: the goal is inside (G, 22 Nov 2026)
    sign('ui_sign_door', (g) => {
      g.fillTriangle(10, 31, 32, 12, 54, 31).fillRect(16, 30, 32, 21);
      g.fillStyle(0xffd24a, 1).fillRoundedRect(27, 36, 10, 15, { tl: 5, tr: 5, bl: 0, br: 0 });
    });
    this.houseSign = this.add.image(0, 0, 'ui_sign_door').setVisible(false);
    // the bubble over someone who is waiting for a thing
    mk(
      'ui_want',
      (g) => {
        g.fillStyle(0x3b2a1a, 1).fillRoundedRect(0, 0, 84, 76, 22).fillTriangle(12, 70, 34, 70, 8, 92);
        g.fillStyle(0xfffdf2, 1).fillRoundedRect(5, 5, 74, 66, 18).fillTriangle(17, 68, 30, 68, 13, 83);
      },
      84,
      94,
    );
  }

  /** The journal hint by the clock (it sparkles when a sticker lands) and the hold-X-to-skip ring for story scenes. */
  private makeHints(): void {
    this.kIcon = icon(this, 'sticker_book', W - 64, 180, 52);
    this.kText = outlined(this, W - 104, 162, 'K', 30).setOrigin(1, 0);
    this.kDot = this.add
      .circle(W - 40, 158, 9, 0xffd24a)
      .setStrokeStyle(3, 0x3b2a1a)
      .setVisible(false);
    this.extra.push(this.kIcon, this.kText);
    if (threeView) this.ticket = new Ticket(this, LAYER.skip);
    this.skipRing = this.add.graphics();
    const label = outlined(this, -44, -20, 'Hold X to skip', 28).setOrigin(1, 0);
    const x = title(this, 0, -19, 'X', 28, '#3b2a1a').setOrigin(0.5, 0);
    this.skipLabel = label;
    this.skipX = x;
    // top right: the HUD is away during a scene, and the talk box has the bottom of the screen
    this.skipBox = this.add
      .container(W - 76, 76, [label, this.skipRing, x])
      .setDepth(LAYER.skip)
      .setVisible(false);
  }

  /**
   * Package 46: keys as small pictures, not words. The arrow keys before her first step, Space under the first talk
   * boxes and beside every action hint, M beside K once she has Dad's map, the number of the slot to pick when an
   * animal wants what she carries, the tool she will use beside the hotbar, and a one-word label on the clock.
   */
  private makeKeys(): void {
    const wk = [keyCap(this, 'up'), keyCap(this, 'left'), keyCap(this, 'down'), keyCap(this, 'right')];
    this.walkCaps = wk;
    wk[0]!.setPosition(0, -60);
    wk[1]!.setPosition(-66, 0);
    wk[3]!.setPosition(66, 0);
    this.walkLabel = outlined(this, 0, 36, threeView ? 'Walk or click' : 'Walk', 30).setOrigin(0.5, 0);
    this.walkHint = this.add
      .container(W / 2, H - 270, [...wk, this.walkLabel])
      .setDepth(LAYER.msg)
      .setVisible(false);
    this.spaceCap = keyCap(this, 'Space', 128).setPosition(1500, 990).setDepth(LAYER.talkKey).setVisible(false);
    this.hintCap = keyCap(this, 'Space', 128).setDepth(5).setVisible(false);
    this.mIcon = icon(this, 'dads_map', W - 214, 180, 52).setVisible(false);
    this.mText = outlined(this, W - 254, 162, 'M', 30)
      .setOrigin(1, 0)
      .setVisible(false);
    const hx = W / 2 + 4 * 92 + 22;
    this.handG = this.add.graphics();
    slot(this.handG, hx, H - 112, 84, false, undefined, threeView ? satchelSlot : undefined);
    this.handG.setVisible(false);
    this.handImg = this.add.image(hx + 42, H - 70, '__DEFAULT').setVisible(false);
    this.dialLabel = outlined(this, W - 68, 117, 'Time', 26)
      .setOrigin(0.5, 0)
      .setAlpha(0);
  }

  /** Mum's hug: the hearts empty and fill again one by one, with a sparkle each. */
  private hugHearts(): void {
    const n = Math.ceil(this.g.s.maxHp / 2);
    for (let i = 0; i < n; i++) {
      const h = this.hearts[i];
      if (!h) continue;
      h.setTexture('ui_heart0');
      this.time.delayedCall(250 + i * 110, () => {
        h.setTexture('ui_heart2');
        this.tweens.add({ targets: h, scale: { from: 1.5, to: 1 }, duration: 260, ease: 'Back.easeOut' });
        if (this.dial.visible) this.sparks(h.x, h.y, 5, [0xff8fa6, 0xffffff], 160, 0.5, 'fx_heart');
        if (i === n - 1) this.heartKey = '';
      });
    }
  }

  /** The key pictures, every frame. */
  private drawKeys(playing: boolean): void {
    const g = this.g;
    const s = g.s;
    const rt = g.rt;
    const hud = this.dial.visible;
    const pro = s.quests.prologue;
    const early = !!pro && !pro.done;
    // the arrow keys, from her first free moment until she has walked a little
    if (!this.walked && early && playing && !this.overlay && hud && s.area === 'cottage') {
      if (!this.walkFrom) this.walkFrom = { x: s.x, y: s.y };
      if (Math.hypot(s.x - this.walkFrom.x, s.y - this.walkFrom.y) > 1.5) {
        this.walked = true;
        this.tweens.add({ targets: this.walkHint, alpha: 0, duration: 400 });
      } else this.walkHint.setVisible(true).setY(H - 270 + Math.sin(this.t * 3) * 4);
    } else if (!this.walked) this.walkHint.setVisible(false);
    // Space under the first talk boxes (the prologue's talks)
    const talk = rt.talk;
    const typed = !!talk && this.focus() === 'talk' && talk.shown >= talk.text.length && !talk.choices;
    this.spaceCap.setVisible(typed && early && (pro?.step ?? 0) <= 4 && !this.touchOn);
    if (this.spaceCap.visible) this.spaceCap.setScale(1 + Math.sin(this.t * 5) * 0.04);
    // M beside K, once she has the map; it jumps in when Dad hands it over
    const map = count(g, 'dads_map') > 0;
    if (map && !this.hasMap) {
      this.hasMap = true;
      if (hud) {
        this.tweens.add({
          targets: [this.mIcon, this.mText],
          scale: { from: 1.8, to: 1 },
          duration: 500,
          ease: 'Back.easeOut',
          onComplete: () => fitSize(this.mIcon, 52),
        });
        this.sparks(W - 214, 180, 12, [0xfff3b0, 0xffd24a, 0xffffff], 300, 0.8, 'fx_star');
      }
    }
    this.mIcon.setVisible(hud && this.hasMap);
    this.mText.setVisible(hud && this.hasMap && !this.touchOn);
    // beside the hotbar: the sword she wears, always (package 60: it changed to the axe by a tree and back, which
    // read as the slot changing by itself; the right tool is used by itself, so she never has to pick one)
    const tool = s.gear?.sword || (bestTool(g, 'sword') ?? '');
    if (tool !== this.handId) {
      this.handId = tool;
      if (tool) setIcon(this, this.handImg, tool, 60);
    }
    this.handG.setVisible(hud && !!tool);
    this.handImg.setVisible(hud && !!tool);
    // the clock says what it is, once
    if (!this.dialLabelDone && hud && playing && early) {
      this.dialLabelDone = true;
      this.dialLabel.setAlpha(1);
      this.tweens.add({ targets: this.dialLabel, alpha: 0, delay: 5000, duration: 800 });
    }
    if (!hud) this.dialLabel.setAlpha(0);
  }

  /** A sticker landed: no banner, only a sparkle on the K hint and a dot that stays until she looks. */
  private kSparkle(): void {
    this.kDot.setVisible(this.dial.visible);
    this.kDot.setData('on', true);
    if (!this.dial.visible) return;
    this.tweens.killTweensOf(this.kIcon);
    const sc = this.kIcon.scale;
    this.tweens.add({
      targets: this.kIcon,
      scale: { from: sc * 1.5, to: sc },
      duration: 420,
      ease: 'Back.easeOut',
      onComplete: () => fitSize(this.kIcon, 52),
    });
    this.sparks(W - 64, 180, 12, [0xfff3b0, 0xffd24a, 0xffffff], 300, 0.8, 'fx_star');
  }

  /** "Hold X to skip" with a ring that fills, while a story scene that may be skipped is playing. */
  private drawSkip(): void {
    const g = this.g;
    // (package 90: a train ride may be skipped the same way)
    this.ticket?.draw(g, !!this.overlay, this.touchOn);
    const on = !this.overlay && ((!!g.rt.cut && canSkip(g)) || (!!g.rt.train && g.rt.train.phase !== 'off'));
    if (on !== this.skipBox.visible) {
      this.skipBox.setVisible(on);
      // on the train the clock still shows, so the ring sits low on the right, where the hint strip would be
      this.skipBox.setPosition(W - 76, g.rt.train ? (threeView ? (this.touchOn ? 77 : H - 76) : H - 150) : 76);
      this.skipShown = -1;
    }
    if (!on) return;
    const v = Math.round((g.rt.skip ?? 0) * 40) / 40;
    if (!this.touchOn) {
      const ride = g.rt.train;
      const early =
        ride &&
        ride.phase === 'ride' &&
        ride.leg >= 0 &&
        ride.leg + 2 < ride.via.length &&
        ride.requestedStop === undefined;
      const label = !threeView && early ? 'Space: get off at next station    Hold X to skip' : 'Hold X to skip';
      if (label !== this.skipLabel.text) this.skipLabel.setText(label);
    }
    if (v === this.skipShown) return;
    this.skipShown = v;
    const r = this.skipRing;
    r.clear();
    r.fillStyle(0x3b2a1a, 1).fillCircle(0, 0, 30);
    r.fillStyle(0xfff8e7, 1).fillCircle(0, 0, 25);
    if (v > 0) {
      r.lineStyle(8, 0xffb000, 1).beginPath();
      r.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + v * Math.PI * 2, false).strokePath();
    }
  }

  private onReward(kind: string, id: string): void {
    const g = this.g;
    if (kind === 'sticker') {
      this.kSparkle();
      // a boss is beaten (its sticker lands only then): confetti, as for a shard
      if (id === 'mob_spider_jockey' || id === 'mob_creeper_king') this.confetti(70);
    } else if (kind === 'mail') this.note('mailbox', 'Post! Look in your mailbox.', 0xfff8e7);
    else if (kind === 'secret') {
      if (id.startsWith('page:')) {
        // a journal tab is full: one banner, with the prize the rules have just given
        const page = id.slice(5);
        const prize = TAB_PRIZE[page];
        const what = prize?.item
          ? `a ${g.c.items[prize.item]?.name ?? prize.item}`
          : `${prize?.emeralds ?? 0} emeralds`;
        this.big(
          `${page.charAt(0).toUpperCase()}${page.slice(1)} page full!`,
          `Your prize: ${what}.`,
          prize?.item ?? 'emerald',
          0xffb3d1,
          3,
          'soft',
        );
      } else if (id.startsWith('sign:')) this.note('', fill(g, g.c.strings.sign_found ?? ''), 0xe8f4ff);
    } else if (kind === 'step') this.stepDone();
  }

  /** Quest step done: the tracker flashes and a green tick pops by it. */
  private stepDone(): void {
    if (!this.dial.visible || !this.objKey || this.g.rt.cut || this.g.rt.talk || this.g.rt.card) return;
    this.tickHold = 0.9;
    // package 68: a count that has just filled shows full for a second ("Spiders 3 of 3")
    const m = /^(.*?)(\d+) of (\d+)$/.exec(this.objNum.text);
    if (m && Number(m[2]) < Number(m[3])) {
      this.objNum.setText(`${m[1]}${m[3]} of ${m[3]}`);
      this.layoutObjective();
      this.tickHold = 1;
    }
    const w = this.objW;
    this.objFlash.clear().fillStyle(0xffffff, 1).fillRoundedRect(24, this.objY, w, this.objH, 22);
    this.tweens.killTweensOf(this.objFlash);
    this.objFlash.setAlpha(0.85);
    this.tweens.add({ targets: this.objFlash, alpha: 0, duration: 450, ease: 'Quad.easeOut' });
    this.tweens.killTweensOf(this.objTick);
    this.objTick
      .setVisible(true)
      .setPosition(24 + w, this.objY + 4)
      .setScale(0)
      .setAlpha(1);
    this.tweens.add({ targets: this.objTick, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: this.objTick,
      alpha: 0,
      delay: 600,
      duration: 250,
      onComplete: () => this.objTick.setVisible(false),
    });
    this.sparks(24 + w, this.objY + 4, 8, [0x7be37b, 0xffffff, 0xffd24a], 260, 0.6, 'fx_star');
  }

  /** She got hurt: a soft red edge for a moment (the shake comes from the rules). Not while her hearts are full. */
  private hurtEdge(): void {
    // her armour took the whole hit: the shake and her flinch say enough (fun panel 7)
    if (this.g.s.hp >= this.g.s.maxHp) return;
    this.tweens.killTweensOf(this.redEdge);
    this.redEdge.setVisible(true).setAlpha(prefersLessMotion() ? 0.3 : 0.6);
    this.tweens.add({
      targets: this.redEdge,
      alpha: 0,
      duration: 420,
      ease: 'Quad.easeIn',
      onComplete: () => this.redEdge.setVisible(false),
    });
  }

  private bit(key: string, x: number, y: number): UBit | null {
    let b = this.bitPool.pop();
    if (!b) {
      if (this.bits.length >= MAX_BITS) return null;
      b = { img: this.add.image(0, 0, key).setDepth(LAYER.bits), vx: 0, vy: 0, g: 0, life: 0, max: 1, spin: 0 };
    }
    b.img.setTexture(key).setPosition(x, y).setVisible(true).setAlpha(1).setAngle(0);
    this.bits.push(b);
    return b;
  }

  /** A burst of screen-space sparkles. */
  private sparks(x: number, y: number, n: number, colors: number[], speed: number, life: number, key: string): void {
    if (prefersLessMotion()) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const b = this.bit(key, x, y);
      if (!b) return;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.75);
      b.vx = Math.cos(a) * sp;
      b.vy = Math.sin(a) * sp * 0.7 - 80;
      b.g = 500;
      b.life = b.max = life * (0.7 + Math.random() * 0.6);
      b.spin = (Math.random() - 0.5) * 600;
      b.img.setScale(0.5 + Math.random() * 0.6).setTint(colors[Math.floor(Math.random() * colors.length)]!);
    }
  }

  /** Confetti falling over the whole screen. */
  private confetti(n: number): void {
    if (prefersLessMotion()) n = Math.ceil(n / 2);
    const colors = [0xff5a5a, 0xffd24a, 0x5ac8ff, 0x7be37b, 0xc78bff, 0xffffff];
    for (let i = 0; i < n; i++) {
      const b = this.bit('fx_sq', Math.random() * W, -20 - Math.random() * 260);
      if (!b) return;
      b.vx = (Math.random() - 0.5) * 160;
      b.vy = 160 + Math.random() * 220;
      b.g = 120;
      b.life = b.max = 2.6 + Math.random() * 0.8;
      b.spin = (Math.random() - 0.5) * 700;
      b.img.setScale(0.9 + Math.random() * 0.8, 0.6 + Math.random() * 0.5).setTint(colors[i % colors.length]!);
    }
  }

  private updateJuice(dt: number): void {
    const g = this.g;
    const rt = g.rt;
    // queues wait while a menu, a card, a talk, a cutscene or a mini-game has the screen, then for a short gap
    const held = this.held();
    this.freeT = held ? 0 : this.freeT + dt;
    this.updateMsgs(dt, held);
    // the emerald counter bumps when it goes up
    const gems = g.s.emeralds;
    if (gems > this.gemsShown && this.gemsShown >= 0 && this.dial.visible) {
      this.tweens.killTweensOf([this.gemText, this.gemIcon]);
      this.tweens.add({ targets: this.gemText, scale: { from: 1.4, to: 1 }, duration: 320, ease: 'Back.easeOut' });
      this.tweens.add({ targets: this.gemIcon, scale: { from: 1.25, to: 0.85 }, duration: 320, ease: 'Back.easeOut' });
      this.sparks(W - 154, 94, 6, [0x7be37b, 0xffffff], 220, 0.5, 'fx_star');
    }
    this.gemsShown = gems;
    // mini-games: a whoosh going in (confetti is kept for shards and boss wins)
    if (rt.mode !== this.lastMode) {
      if (rt.mode === 'mini') Sound.sfx('whoosh', 0.8);
      this.lastMode = rt.mode;
    }
    // pooled bits
    const bits = this.bits;
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]!;
      b.life -= dt;
      b.vy += b.g * dt;
      b.img.x += b.vx * dt;
      b.img.y += b.vy * dt;
      b.img.angle += b.spin * dt;
      b.img.setAlpha(Math.min(1, (b.life / b.max) * 2.5));
      if (b.life <= 0) {
        b.img.setVisible(false);
        bits[i] = bits[bits.length - 1]!;
        bits.pop();
        this.bitPool.push(b);
      }
    }
  }

  /** Something she needs to read or watch has the screen. */
  private held(): boolean {
    const rt = this.g.rt;
    return !!this.overlay || !!rt.card || !!rt.talk || !!rt.cut || rt.mode === 'mini' || rt.mode === 'talk';
  }

  /**
   * The one thing she is using now, which alone is shown and takes the keys: the open menu, else a card from the
   * rules, else the talk box, else the morning card. One that arrives while another is open waits hidden until that
   * one closes (the rules stand still under a menu, so a talk begun there, such as Grandad's line when the sword is
   * made at his bench, waits unread). Everything passive sits below LAYER.talk and is held by held() meanwhile.
   */
  focus(): 'menu' | 'card' | 'talk' | 'morning' | '' {
    const rt = this.g.rt;
    if (this.overlay) return 'menu';
    if (rt.card) return 'card';
    if (rt.talk) return 'talk';
    if (this.cur?.m.kind === 'card') return 'morning';
    return '';
  }

  // ---------------------------------------------------------------- every frame

  update(_time: number, delta: number): void {
    const dt = delta / 1000;
    const g = this.g;
    const s = g.s;
    const rt = g.rt;
    this.t += dt;
    if (this.fpsText.visible && (this.fpsT -= dt) <= 0) {
      this.fpsT = 0.5;
      hdTick(this, this.fpsText);
    }
    const keys = this.keys;
    if (touchState.shown !== this.touchOn || (this.touchOn && this.walkBehind !== !!this.compass?.adventure))
      this.touchWords(touchState.shown);
    Sound.volumes(concertLevel(rt.cut?.concert, s.opts.music), s.opts.sound);
    if (!this.overlay && !rt.cut && s.flags.finalePending) this.open('finale');
    if (this.overlay) {
      this.overlay.update(dt);
      if (this.overlay?.done) this.closeOverlay();
    } else this.hotkeys();
    const playing = rt.mode === 'play' || rt.mode === 'fishing' || rt.mode === 'build';
    // a cutscene or a mini-game has the whole screen: no objective chip, no hotbar
    // (a menu has its own screen too: nothing of the HUD shows through its dimmed edges)
    this.hudVisible(
      !rt.cut &&
        rt.mode !== 'cut' &&
        rt.mode !== 'mini' &&
        !(threeView && (rt.talk || rt.train || rt.look)) &&
        !this.overlay,
    );
    this.drawHearts();
    this.drawSaveSign();
    // clock
    this.compass?.update(g, this.dial.visible);
    this.hand.setRotation((s.time / DAY_LEN) * Math.PI * 2 - Math.PI * 0.5 + Math.PI * 0.02);
    const day = `Day ${s.day}`;
    if (this.dayText.text !== day) this.dayText.setText(day);
    const gems = String(s.emeralds);
    if (this.gemText.text !== gems) this.gemText.setText(gems);
    this.tickHold = Math.max(0, this.tickHold - dt);
    this.postMark.update(dt, playing && !this.overlay && !this.screenBusy());
    const objectiveIcon = this.drawObjective();
    const reduced = prefersLessMotion();
    this.drawHotbar(this.overlay ? 0 : dt, reduced);
    this.juice.update(g, this.overlay ? 0 : dt, reduced);
    this.drawArrows();
    // hint strip
    // while "Put it on? Space" shows, Space means that and nothing else
    const asking = (!!this.cur?.m.wear || this.cur?.m.kind === 'card') && !this.cur?.leaving;
    this.askWord = asking && this.cur?.m.wear && !this.overlay && rt.mode === 'play' ? 'Wear' : '';
    // the key is a picture beside the word (package 46)
    // package 74 (I8): on a swing, Space pushes
    const hk = rt.fun?.move === 'swing' && rt.fun.leap === undefined ? 'push' : rt.hint;
    const word = asking
      ? ''
      : rt.mode === 'build'
        ? 'Place'
        : threeView && rt.mode === 'fishing'
          ? rt.fish?.st === 2 && !this.overlay
            ? 'Catch'
            : ''
          : playing && !this.overlay && hk
            ? this.hintWord(hk, rt.hintObj)
            : '';
    // package 69: hearts low and food in the bag: "R: Eat" beside the Space word (or alone)
    const eat = !asking && rt.mode === 'play' && !this.overlay && rt.eatHint ? (g.c.strings.r_eat ?? 'R: Eat') : '';
    const hint = word && eat ? `${word}    ${eat}` : word || eat;
    this.eatLabel = eat;
    if (hint !== this.hintKey) {
      this.hintKey = hint;
      // (package 68: on a dark plate, as "H: help" is, so it reads at night)
      this.hintText
        .setText(hint)
        .setPadding(8, 2, 8, 2)
        .setBackgroundColor(hint ? '#2a1c10cc' : '#00000000');
      this.hintCap.setPosition(W - 40 - this.hintText.width - 82, H - 58);
    }
    // The touch dock shows a separate food button whenever both actions are available.
    if (threeView) this.hintText.setVisible(this.dial.visible && !this.touchOn);
    this.hintCap.setVisible(!!word && this.dial.visible && !this.touchOn);
    this.drawKeys(playing);
    this.drawHelper(playing && !this.overlay);
    this.drawHit(dt, playing && !this.overlay);
    this.drawBubbles(rt.mode === 'play' && !this.overlay && !rt.cut);
    this.drawSkip();
    const show = rt.cut?.concert;
    if (show && !this.overlay) {
      (this.concert ??= new ConcertStrip(this, touchState.shown, charName(g, 'you'), rt.cut?.id === 'finale')).update(
        show,
        !concertLevel(show, s.opts.music),
      );
    } else if (this.concert) {
      this.concert.destroy();
      this.concert = undefined;
    }
    this.lookView.update(g, dt);
    if (!threeView) this.updatePortraitHint(dt);
    this.drawTalk(dt);
    this.drawCard();
    this.drawBuild();
    this.drawRegion(dt);
    this.mini.update(dt);
    this.quiz.update(dt);
    this.hints.update(dt, objectiveIcon);
    this.updateJuice(dt);
    void keys;
  }

  private hudVisible(v: boolean): void {
    if (this.dial.visible === v) return;
    for (const o of [
      this.dial,
      this.hand,
      this.dayText,
      this.gemText,
      this.objBox,
      this.objIcon,
      this.objNum,
      this.objText,
      this.hotG,
      this.hintText,
      this.nudgeText,
    ])
      o.setVisible(v);
    for (const o of this.extra) (o as Phaser.GameObjects.Image).setVisible(v);
    if (this.touchOn) for (const o of [this.kText, ...this.hotNums]) o.setVisible(false);
    for (const h of this.hot) {
      h.img.setVisible(v && !!h.id);
      h.n.setVisible(v);
    }
    this.heartKey = '';
    this.arrowsShown = -2;
    if (!v) {
      this.arrowIcon.setVisible(false);
      this.arrowText.setVisible(false);
    }
    // the chip's picture and number only when there is a goal to show
    this.objIcon.setVisible(v && !!this.objText.text);
    this.objNum.setVisible(v && !!this.objText.text);
    this.kDot.setVisible(v && !!this.kDot.getData('on'));
    if (!v) for (const h of this.hearts) h.setVisible(false);
  }

  /** Keys that open things, when nothing is open. */
  /**
   * Package 67: the touch layer came or went. On an iPad the key pictures go: a prompt says the word alone or the
   * button's own name, the M and K labels by the map and journal go (the pictures answer a tap) and so do the hotbar's
   * numbers. A laptop never comes here unless it has a touch screen and is touched.
   */
  private touchWords(on: boolean): void {
    this.touchOn = on;
    const S = this.g.c.strings;
    for (const c of this.walkCaps) c.setVisible(!on);
    this.walkBehind = !!this.compass?.adventure;
    this.walkLabel.setText(
      on
        ? this.walkBehind
          ? 'Left thumb to walk  ·  Right thumb to look'
          : 'Drag on the left to walk'
        : threeView
          ? 'Walk or click'
          : 'Walk',
    );
    const hud = this.dial.visible;
    this.kText.setVisible(hud && !on);
    for (const n of this.hotNums) n.setVisible(hud && !on);
    this.cardMore.setText(on ? (S.touch_ok ?? 'OK') : 'Space');
    this.dlgKeys.setText((on ? S.touch_choose : S.choose_keys) ?? '');
    this.skipLabel.setText(on ? (S.touch_hold_skip ?? '') : 'Hold X to skip');
    this.skipX.setVisible(!on);
    this.buildDone.setText(on ? (S.touch_done ?? '') : '').setVisible(on);
    this.buildKey = '';
    this.hintAsk.setText('');
  }

  /** A tap during a mini-game, from src/game/touch.ts: true when the school quiz took it (an answer card, or a tap while it runs). */
  miniTap(x: number, y: number): boolean {
    return this.quiz.tap(x, y);
  }

  /**
   * Package 67: a tap on the play screen (1920 x 1080), from src/game/touch.ts. Answers the key to press for the HUD
   * thing under the finger ('' for nothing): the journal and map pictures, the Help word, and in building the strip's
   * pictures (tap one to choose it, tap the chosen one to turn it) and its Done word.
   */
  hudTap(x: number, y: number): string {
    const g = this.g;
    const near = (o: Phaser.GameObjects.Image | Txt, pad: number) =>
      o.visible && Phaser.Geom.Rectangle.Inflate(o.getBounds(), pad, pad).contains(x, y);
    if (g.rt.mode === 'build' && this.buildBox.visible) {
      if (near(this.buildDone, 16)) return 'KeyB';
      const list = placeables(g);
      const sel = g.rt.build?.sel ?? 0;
      const first = Math.max(0, Math.min(sel - 4, list.length - 9));
      for (let i = 0; i < this.buildIcons.length; i++) {
        const im = this.buildIcons[i]!;
        if (!im.visible || Math.abs(x - im.x) > 46 || Math.abs(y - im.y) > 50) continue;
        if (first + i === sel) return 'KeyR';
        this.keys.send({ c: 'bsel', d: first + i - sel });
        return 'done';
      }
      return '';
    }
    if (g.rt.train && this.ticket && !this.overlay) return this.ticket.tap(x, y) ? 'Space' : 'done';
    if (g.rt.mode !== 'play' || this.overlay || !this.dial.visible) return '';
    if (
      this.touchOn &&
      this.objText.text === g.c.strings.touch_goal_bed_down &&
      goalLine(g)?.text === g.c.strings.goal_bed_down &&
      near(this.objText, 16)
    )
      return 'KeyB';
    if (threeView && !touchState.shown) {
      if (near(this.handImg, 10) || near(this.hotNums.at(-1)!, 9)) return 'KeyE';
      if (near(this.objText, 10)) return 'KeyQ';
      if (near(this.dial, 8)) return 'KeyP';
    }
    if (this.compass?.tap(g, x, y)) return 'done';
    if (near(this.kIcon, 20)) return 'KeyK';
    if (near(this.mIcon, 20)) return 'KeyM';
    if (near(this.hintAsk, 12)) return 'KeyH';
    // package 78: a tap on "R: Eat" (the right end of the strip) eats, as R does
    if (this.eatLabel && this.hintText.visible) {
      const b = Phaser.Geom.Rectangle.Inflate(this.hintText.getBounds(), 16, 16);
      const w = b.width * (this.eatLabel.length / Math.max(1, this.hintKey.length));
      if (x >= b.right - w - 16 && x <= b.right && y >= b.y && y <= b.bottom) return 'KeyR';
    }
    if (
      threeView &&
      !touchState.shown &&
      ((this.hintText.text && near(this.hintText, 12)) ||
        (this.hintCap.visible && Math.abs(x - this.hintCap.x) < 70 && Math.abs(y - this.hintCap.y) < 37))
    )
      return 'Space';
    return '';
  }

  private failedSaves = 0;

  /** The note about a failed save goes after a moment. This stays with the HUD until a save works again. */
  private drawSaveSign(): void {
    // Save now in the pause menu sends no event, so ask whether the last save was kept
    if (this.failedSaves && localSaveRetained() && !saveDeclined(this.g)) this.failedSaves = 0;
    this.saveSign.setVisible(this.failedSaves >= 2 && this.dial.visible);
  }

  get photoMode(): PhotoEntry | undefined {
    return threeView && this.g.rt.mode === 'play' && !this.g.rt.cut && !this.g.rt.talk
      ? this.registry.get('three-photo')
      : undefined;
  }
  private hotkeys(): void {
    const g = this.g;
    const k = this.keys;
    const mode = g.rt.mode;
    if (k.take('KeyF')) this.scale.toggleFullscreen();
    if (g.rt.cut?.concert) {
      if (k.take('KeyM')) toggleSpeaker(g.rt.cut.concert, g.s.opts.music);
      if (k.takeAny('KeyP', 'Escape')) this.open('pause');
      k.takeAny('KeyV', 'KeyE', 'KeyQ', 'KeyK', 'KeyB', 'KeyC', 'BracketLeft', 'BracketRight', 'Comma', 'Period');
      k.takeDigit();
      return;
    }
    if (this.compass) {
      if (k.take('KeyV')) this.compass.toggle(g);
      if (k.takeAny('BracketLeft', 'Comma')) this.compass.turn(g, -1);
      if (k.takeAny('BracketRight', 'Period')) this.compass.turn(g, 1);
    }
    if (threeView && k.take('KeyC') && this.photoMode) {
      this.photoMode.request();
      return;
    }
    if ((g.rt.look || mode === 'fishing') && k.take('Escape')) {
      k.backNextStep();
      return;
    }
    if (mode === 'build') {
      if (k.take('KeyP')) {
        this.open('pause');
        return;
      }
      for (const c of buildKeys(k, g.rt.build?.sel ?? 0)) k.send(c);
      return;
    }
    // package 90: on the train no menu opens (Escape still pauses)
    if (mode !== 'play' || g.rt.train) {
      // package 68: Escape in a talk does nothing (it opened the pause menu, which read as a lost talk); P still does
      // package 69: on a mini-game's start or end card and on a question, Escape is the kind answer ("Not now")
      if ((mode === 'mini' || (mode === 'talk' && g.rt.talk?.choices)) && k.take('Escape')) k.send({ c: 'back' });
      if (mode === 'talk') k.take('Escape');
      if (k.takeAny('KeyP', 'Escape') && (mode === 'talk' || mode === 'card' || !!g.rt.train)) this.open('pause');
      k.takeAny('KeyE', 'KeyQ', 'KeyM', 'KeyK', 'KeyB');
      k.takeDigit();
      return;
    }
    const d = k.takeDigit();
    if (d >= 0) k.send({ c: 'hot', i: d });
    if (k.take('KeyE')) this.open('bag');
    else if (k.take('KeyQ')) this.open('quests');
    else if (k.take('KeyM')) this.open('map');
    else if (k.take('KeyK')) this.open('journal');
    // package 68: Escape closes the help card she asked for with H (the pause menu waits for the next press)
    else if (g.rt.help.show?.asked && k.take('Escape')) k.send({ c: 'hint' });
    else if (k.takeAny('KeyP', 'Escape')) this.open('pause');
    else if (k.take('KeyB')) k.send({ c: 'build', on: true });
  }

  /** Red hearts, then the blue shield hearts her armour gives (at most 4), in the same row. */
  private drawHearts(): void {
    const g = this.g;
    const s = g.s;
    const sMax = shieldMax(g);
    const sh = Math.min(s.shield ?? 0, sMax);
    const key = `${s.hp}/${s.maxHp}/${sh}/${sMax}`;
    if (key === this.heartKey || !this.dial.visible) return;
    const grew = this.heartKey !== '' && Number(this.heartKey.split('/')[0]) < s.hp;
    this.heartKey = key;
    const n = Math.ceil(s.maxHp / 2);
    const m = Math.ceil(sMax / 2);
    for (let i = 0; i < this.hearts.length; i++) {
      const h = this.hearts[i]!;
      h.setVisible(i < n + m);
      if (i < n) h.setTexture('ui_heart' + Math.max(0, Math.min(2, s.hp - i * 2)));
      else if (i < n + m) h.setTexture('ui_shield' + Math.max(0, Math.min(2, sh - (i - n) * 2)));
    }
    if (grew)
      this.tweens.add({
        targets: this.hearts.slice(0, n),
        scale: { from: 1.35, to: 1 },
        duration: 260,
        ease: 'Back.easeOut',
      });
    if (this.shieldBump && m) {
      this.shieldBump = false;
      this.tweens.add({
        targets: this.hearts.slice(n, n + m),
        scale: { from: 1.35, to: 1 },
        duration: 260,
        ease: 'Back.easeOut',
      });
    }
  }

  /** A small arrow count by the hotbar, only when she wears a bow. */
  private drawArrows(): void {
    const g = this.g;
    const on = this.dial.visible && !!worn(g).bow;
    const n = on ? count(g, 'arrow') : -1;
    if (n === this.arrowsShown) return;
    this.arrowsShown = n;
    this.arrowIcon.setVisible(on);
    this.arrowText.setVisible(on).setText(on ? String(n) : '');
    if (on) {
      // A stack can stop at 99 whilst the bag holds hundreds of arrows.
      this.arrowText.setColor(n === 0 ? '#ff9888' : '#ffffff');
      this.arrowIcon.x = this.arrowText.x - this.arrowText.displayWidth - 36;
    }
  }

  /** The objective chip: a picture (the thing to bring, or a sign for the kind of step), a number, a few words. */
  /** The word on the hint strip. Package 47b: the fish board and the cup shelf are stalls that only show a page. */
  private hintWord(hint: string, obj: number): string {
    const g = this.g;
    if (hint === 'stall' && obj >= 0) {
      const d = g.c.areas[g.s.area]?.objects[obj]?.d;
      if (d === 'fishboard' || d === 'cups') return g.c.strings['hint:sign'] ?? 'Read';
    }
    // package 73b: her greenhouse pot says Plant, Pick or Look
    const pot = hint === 'grow' && obj >= 0 ? g.c.areas[g.s.area]?.objects[obj] : undefined;
    if (pot && potOf(pot)) {
      const h = potHint(g, potOf(pot));
      return g.c.strings[h === 'plant' ? 'hint:grow' : `hint:grow_${h}`] ?? hint;
    }
    // package 73a: the lamp says "Light" while it is off, nothing once it is on
    if (hint === 'lamp' && lampOn(g)) return '';
    return g.c.strings['hint:' + hint] ?? hint;
  }

  /** A talk, a scene or a card (the rules' or a morning card) has the screen: the goal line and the star wait. */
  private screenBusy(): boolean {
    const rt = this.g.rt;
    return !!rt.talk || !!rt.cut || !!rt.card || (this.cur?.m.kind === 'card' && !this.cur.leaving);
  }

  private layoutObjective(): void {
    this.objNum.setY(this.objY + 14);
    this.objIcon.setY(this.objY + 40);
    const right = 24 + 720 - 26;
    const left = 102;
    this.objNum.setWordWrapWidth(right - left, true);
    const countWidth = this.objNum.text ? this.objNum.width : 0;
    const inlineX = left + (countWidth ? countWidth + 14 : 0);
    const stacked = right - inlineX < 240;
    const x = stacked ? left : inlineX;
    const y = stacked ? this.objNum.y + this.objNum.height + 6 : this.objY + 16;
    this.objText.setPosition(x, y).setWordWrapWidth(Math.min(520, right - x), true);

    this.objW = Math.max(left + countWidth, x + this.objText.width) - 24 + 26;
    const bottom = Math.max(this.objY + 58, this.objNum.y + this.objNum.height, y + this.objText.height);
    this.objH = bottom - this.objY + 18;
    this.objBox.clear();
    if (threeView) plate(this.objBox, 24, this.objY, this.objW, this.objH);
    else panel(this.objBox, 24, this.objY, this.objW, this.objH, CREAM, GOLD, 22);
    if (this.objFlash.alpha > 0)
      this.objFlash.clear().fillStyle(0xffffff, 1).fillRoundedRect(24, this.objY, this.objW, this.objH, 22);
    if (this.objTick.visible) this.objTick.setPosition(24 + this.objW, this.objY + 4);
    this.moveObjectiveHints();
  }

  private moveObjectiveHints(): void {
    this.nudgeText.setY(this.objY + (this.objText.text ? this.objH + 16 : 0));
    this.hintAsk.setY(this.nudgeText.y);
  }

  private drawObjective(): string {
    const g = this.g;
    // The goal line (package 53a, rule in core/goal.ts): hidden while a talk, a scene or a card has the screen, so it
    // moves on only once the step's talk has closed and nothing ever covers it. When a step is done in plain play,
    // the old line stays a moment with its tick, then the new one comes.
    const heartCount = Math.ceil(g.s.maxHp / 2) + Math.ceil(shieldMax(g) / 2);
    const y = 96 + Math.max(0, Math.ceil(Math.min(this.hearts.length, heartCount) / 10) - 1) * 54;
    const moved = y !== this.objY;
    if (moved) {
      this.objY = y;
      this.tweens.killTweensOf(this.objIcon);
    }
    const busy = this.screenBusy();
    const goal = busy ? null : goalLine(g);
    let line = '';
    let num = '';
    let pic = '';
    if (goal) {
      line = goal.text;
      num = goal.num;
      const st = goal.step;
      if (this.touchOn && st?.t === 'sleep' && line === g.c.strings.goal_bed_down)
        line = g.c.strings.touch_goal_bed_down ?? line;
      if (goal.den) pic = 'ui_sign_fight';
      else if (goal.inside) pic = 'ui_sign_door';
      else if (!st) pic = 'ui_sign_talk';
      // In the close camera the item to place belongs beside the goal, clear of the character.
      else if (
        st.t === 'fetch' ||
        st.t === 'deliver' ||
        (st.t === 'place' && 'following' in this.world && this.world.following)
      )
        pic = st.item;
      else if (st.t === 'grow') pic = st.crop;
      else if (st.t === 'fish') pic = st.kind ?? 'fishing_rod';
      else pic = STEP_SIGN[st.t] ?? 'ui_sign_go';
    }
    if (busy) {
      this.tickHold = 0;
      this.objTick.setVisible(false);
    }
    const hold = this.tickHold > 0 && this.objKey !== '';
    const key = hold ? this.objKey : `${pic}|${num}|${line}`;
    if (key !== this.objKey) {
      const first = this.objKey === '';
      const sameStep = this.objKey.endsWith(`|${line}`) && this.objKey.startsWith(`${pic}|`);
      this.objKey = key;
      if (!sameStep) this.objTick.setVisible(false);
      const show = !!line && this.dial.visible;
      this.objBox.clear();
      this.objIcon.setVisible(show);
      this.objNum.setText(num).setVisible(show);
      this.objText.setText(line);
      if (line && this.accessibleStatus)
        this.accessibleStatus.textContent = `Objective: ${line}${num ? ` ${num}` : ''}`;
      if (line) {
        if (pic.startsWith('ui_')) this.objIcon.setTexture(pic).setScale(0.8);
        else setIcon(this, this.objIcon, pic, 54);
        this.layoutObjective();
        this.tweens.killTweensOf(this.objIcon);
        this.objIcon.setY(this.objY + 40);
        if (!first && !prefersLessMotion())
          this.tweens.add({
            targets: this.objIcon,
            y: { from: this.objY + 37, to: this.objY + 40 },
            duration: 220,
            ease: 'Quad.easeOut',
          });
      } else this.moveObjectiveHints();
    } else if (moved) {
      if (this.objText.text) this.layoutObjective();
      else this.moveObjectiveHints();
    }
    let nudge = g.rt.nudgeT > 0 ? g.rt.nudge : '';
    // on an iPad a tip names the button she will tap, not a key (issue 64)
    if (nudge && this.touchOn) nudge = this.touchTip(nudge);
    if (!nudge && !busy && !this.overlay && this.dial.visible && g.rt.mode === 'play' && !g.rt.help.show?.asked)
      nudge = arrivalHint(g, this.touchOn, this.postMark?.waiting);
    if (nudge !== this.lastNudge) {
      this.lastNudge = nudge;
      this.bossNudge = '';
      for (const k in BOSS_BANNERS)
        if (nudge && fill(g, g.c.strings[k] ?? k) === nudge) {
          this.bossNudge = nudge;
          this.bossBanner(k);
        }
    }
    // a boss line shows as a banner: while that banner is up, it is not said again under the objective
    if (nudge && nudge === this.bossNudge && this.cur && nudge.startsWith(this.cur.m.head)) nudge = '';
    if (this.nudgeText.text !== nudge)
      this.nudgeText.setText(nudge).setBackgroundColor(nudge ? '#2a1c10cc' : '#00000000');
    // "H: hint" only when nothing else is said under the goal line
    const offer = !nudge && !!this.objText.text && this.dial.visible && hintOffer(g);
    if (offer && !this.hintAsk.text)
      this.hintAsk.setText((this.touchOn ? g.c.strings.touch_help : g.c.strings.hint_key) ?? 'H: help');
    this.hintAsk.setVisible(offer);
    // A tick briefly holds the previous step's picture.
    return this.objIcon.visible && !hold ? pic : '';
  }

  /** A tip as an iPad says it (TOUCH_TIPS), worked out once each time the tip changes. */
  private touchTip(tip: string): string {
    if (tip !== this.tipFrom) {
      this.tipFrom = tip;
      this.tipTo = tip;
      for (const k in TOUCH_TIPS) if (tip === fill(this.g, this.g.c.strings[k] ?? k)) this.tipTo = TOUCH_TIPS[k]!;
    }
    return this.tipTo;
  }

  /**
   * Somebody is waiting for a thing: a small picture bubble over them shows it (with the number when it is more
   * than one, and a green tick once she has enough). At most three at a time, only in play.
   */
  private drawBubbles(show: boolean): void {
    const g = this.g;
    const s = g.s;
    let used = 0;
    if (show) {
      const zoom = this.world.cameras.main.zoom;
      for (const qid in s.quests) {
        if (used >= 3) break;
        const q = s.quests[qid]!;
        const st = q.done ? undefined : g.c.quests[qid]?.steps[q.step];
        if (st?.t !== 'deliver') continue;
        const who = cast(g, st.to);
        const n = g.rt.npcs.find((m) => m.id === who && m.area === s.area && !m.hidden);
        if (!n) continue;
        const tall = g.c.chars[who]?.tall ?? 2;
        const follow = 'following' in this.world && this.world.following;
        const p = this.world.toScreen(n.x * T, n.y * T, follow ? tall : 0);
        const x = p.x + (follow ? 42 : 46 * zoom);
        const y = p.y - (follow ? 0 : tall * T * zoom) - 30;
        if (x < 60 || x > W - 60 || y < 150 || y > H - 200) continue;
        let b = this.bubbles[used];
        if (!b) {
          const bg = this.add.image(0, 0, 'ui_want').setOrigin(0.1, 1);
          const pic = icon(this, st.item, 34, -56, 50);
          const num = title(this, 70, -44, '', 26, '#3b2a1a').setOrigin(1, 0);
          num.setStroke('#fffdf2', 6);
          const tick = this.add.image(72, -84, 'ui_tick').setScale(0.6);
          b = {
            box: this.add.container(0, 0, [bg, pic, num, tick]).setDepth(LAYER.bubble),
            pic,
            n: num,
            tick,
            item: '',
          };
          this.bubbles.push(b);
        }
        const need = st.n ?? 1;
        if (b.item !== st.item) {
          b.item = st.item;
          setIcon(this, b.pic, st.item, 50);
        }
        const label = need > 1 ? String(need) : '';
        if (b.n.text !== label) b.n.setText(label);
        b.tick.setVisible(count(g, st.item) >= need);
        b.box.setVisible(true).setPosition(x, y + Math.sin(this.t * 3 + used) * 4);
        used++;
      }
    }
    for (let i = used; i < this.bubbles.length; i++) this.bubbles[i]!.box.setVisible(false);
  }

  private drawHotbar(dt: number, reduced: boolean): void {
    const s = this.g.s;
    if (s.hot !== this.hotSel) {
      if (this.hotSel >= 0 && this.dial.visible) Sound.sfx('tick', 0.7);
      this.hotHopAge = this.hotSel >= 0 && this.dial.visible && !reduced ? 0 : 1;
      this.hotSel = s.hot;
    }
    const wasMoving = this.hotHopAge < 0.2;
    this.hotHopAge = Math.min(1, this.hotHopAge + Math.max(0, dt));
    const hop = hotbarHop(this.hotHopAge, reduced);
    if (wasMoving || hop > 0 || this.hotG.getData('selection') !== s.hot) {
      this.hotG.setData('selection', s.hot);
      this.hotG.clear();
      for (let i = 0; i < 8; i++)
        slot(
          this.hotG,
          W / 2 - 4 * 92 + i * 92 + 4,
          H - 112 - (i === s.hot ? hop : 0),
          84,
          i === s.hot,
          undefined,
          threeView ? satchelSlot : undefined,
        );
    }
    for (let i = 0; i < 8; i++) {
      const sl = s.bag[i];
      const h = this.hot[i]!;
      const offset = i === s.hot ? hop : 0;
      h.img.setY(H - 70 - offset);
      h.n.setY(H - 54 - offset);
      this.hotNums[i]?.setY(H - 110 - offset);
      const id = sl ? sl.id : '';
      const n = sl ? sl.n : 0;
      if (id !== h.id) {
        h.id = id;
        h.img.setVisible(!!id && this.dial.visible);
        if (id) setIcon(this, h.img, id, 60);
      }
      if (n !== h.count) {
        h.count = n;
        h.n.setText(n > 1 ? String(n) : '');
      }
    }
  }

  /** A single fixed destination. The map and hints show the walkable route to it. */
  private drawHelper(show: boolean): void {
    const g = this.g;
    const goal = g.rt.target;
    this.arrow.setVisible(false);
    this.marker.setVisible(false);
    this.houseSign.setVisible(false);
    if (!show || !goal || !g.s.opts.helper || this.screenBusy() || g.rt.den) return;
    const guide = guideOf(g);
    // In a room, point at the exit leading to the goal. Never project
    // coordinates from another area onto the current floor.
    const door = goal.area === g.s.area ? null : guide.door;
    if (goal.area !== g.s.area && !door) return;
    const dest = door ?? goal;
    const x = dest.x + 0.5;
    const y = dest.y + 0.5;
    if (!door && !g.rt.targetUp && Math.hypot(x - g.s.x, y - g.s.y) < 1.1) return;
    const p = this.world.toScreen(x * T, y * T);
    const house = !!door && guide.house;
    const up = door ? (house ? 0.9 : 0) : g.rt.targetUp;
    const badge = threeView ? (this.world as { bossPin?: { x: number; y: number } }).bossPin : null;
    const follow = 'following' in this.world && this.world.following ? this.world : null;
    const pin = badge ?? follow?.guidePin(x, y, up);
    const sx = pin?.x ?? p.x;
    const sy = pin?.y ?? p.y - (up > 0 ? up * T * this.world.cameras.main.zoom + 34 : 46);
    if (sx > 64 && sx < W - (house ? 94 : 64) && sy > 78 && sy < H - 177 && p.y < H - 118) {
      this.marker.setVisible(true).setPosition(sx, sy).setScale(HELP_SHARE);
      if (house)
        this.houseSign
          .setVisible(true)
          .setPosition(sx + 50, sy + 10)
          .setScale(0.75);
      return;
    }
    const edge = edgeBearing(follow?.edgePoint(x, y) ?? p, W, H);
    const size = ARROW_PX / (Math.max(this.arrow.width, this.arrow.height) || 64);
    this.arrow
      .setVisible(true)
      .setPosition(edge.x, edge.y)
      .setRotation(edge.angle)
      .setScale(size * (1 + Math.sin(this.t * PULSE_RATE) * ARROW_PULSE));
    if (house)
      this.houseSign
        .setVisible(true)
        .setPosition(edge.x - Math.cos(edge.angle) * 52, edge.y - Math.sin(edge.angle) * 52)
        .setScale(0.7);
  }

  /**
   * Package 78: a small red arrow at the screen's edge, pointing at what hurt her, for a second, when that thing is not
   * on the screen (when it is, its own red mark over it says enough). No bigger than the guide arrow.
   */
  private drawHit(dt: number, show: boolean): void {
    const h = this.hitFrom;
    if (h.left <= 0 || !show) {
      this.hitArrow.setVisible(false);
      if (!show) h.left = 0;
      return;
    }
    h.left -= dt;
    const p = this.world.toScreen(h.x * T, h.y * T);
    if (h.left <= 0 || (p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H)) {
      this.hitArrow.setVisible(false);
      return;
    }
    const me = this.world.toScreen(this.g.s.x * T, this.g.s.y * T);
    const ang = Math.atan2(p.y - me.y, p.x - me.x);
    const m = 60;
    const cx = W / 2;
    const cy = H / 2;
    const k = Math.min((cx - m) / Math.abs(Math.cos(ang) || 1e-6), (cy - m) / Math.abs(Math.sin(ang) || 1e-6));
    const size = HIT_PX / (Math.max(this.hitArrow.width, this.hitArrow.height) || 64);
    this.hitArrow
      .setVisible(true)
      .setPosition(cx + Math.cos(ang) * k, cy + Math.sin(ang) * k)
      .setRotation(ang)
      .setScale(size)
      .setAlpha(Math.min(1, h.left / 0.3));
  }

  /** Hint one actionable speaker only after she has been still in clear play for half a second. */
  private updatePortraitHint(dt: number): void {
    const { s, rt } = this.g;
    const moved =
      s.area !== this.portraitHintArea ||
      s.dir !== this.portraitHintFacing ||
      s.x !== this.portraitHintX ||
      s.y !== this.portraitHintY;
    this.portraitHintArea = s.area;
    this.portraitHintFacing = s.dir;
    this.portraitHintX = s.x;
    this.portraitHintY = s.y;
    const idle =
      !moved && dt > 0 && dt <= 0.1 && rt.mode === 'play' && !rt.paused && !this.held() && !this.cur && !this.overlay;
    if (!idle) {
      this.portraitHintAge = 0;
      this.portraitPrefetch.hint(null, false);
      return;
    }
    this.portraitHintAge += dt;
    if (this.portraitHintAge < 0.5) return;
    this.portraitHintAge = 0;
    const target = findTarget(this.g);
    const actor = target.kind === 'npc' ? rt.npcs.find((npc) => npc.k === target.k && npc.area === s.area) : undefined;
    this.portraitPrefetch.hint(actor ? this.worldArt(actor.id) : null, true);
  }

  private drawTalk(dt: number): void {
    const g = this.g;
    // only while the talk is the thing she is using (it waits under a menu or a card, unseen)
    const talk = this.focus() === 'talk' ? g.rt.talk : null;
    if (!talk) {
      if (this.dlg.visible) {
        this.dlg.setVisible(false);
        this.portrait?.setVisible(false);
        this.dlgLine = '';
        this.dlgSpeaker = '';
      }
      return;
    }
    this.dlg.setVisible(true);
    const caption = threeView && !talk.who && !talk.choices && g.rt.cut?.id === 'finale';
    const changed = talk.text !== this.dlgLine || talk.who !== this.dlgSpeaker || caption !== !!this.captionWidth;
    if (changed) {
      // Measure once so the first letters stay still as the line appears.
      this.captionWidth = caption ? Math.min(1420, this.dlgText.setText(talk.text).width + 200) : 0;
      this.dlgText.setPosition(caption ? (W - this.captionWidth) / 2 + 70 : 320, caption ? 808 : 826);
      this.dlgMore.setX(caption ? (W + this.captionWidth) / 2 - 62 : 1610);
      this.dlgLine = talk.text;
      this.dlgSpeaker = talk.who;
      if (this.accessibleStatus)
        this.accessibleStatus.textContent = `${talk.who ? `${charName(g, talk.who)}: ` : ''}${talk.text}`;
      this.dlgShown = -1;
      const who = talk.who;
      this.dlgName.setText(who ? charName(g, who) : '');
      this.dlgName.setVisible(!!who);
      const plate = this.dlg.list[1] as Phaser.GameObjects.Graphics;
      plate.setVisible(!!who);
      // the portrait and the name stand on the side of the screen the speaker is on
      this.dlgRight = !!who && this.speakerRight(who);
      const shift = this.dlgRight ? W - 880 - 520 : 0;
      plate.setX(shift);
      this.dlgName.setX(700 + shift);
      const id = who && !threeView ? this.worldArt(who) : '';
      if (id !== this.portraitId) {
        this.portrait?.destroy();
        this.portrait = null;
        this.portraitId = id;
        if (id) {
          const tall = g.c.chars[who]?.tall ?? g.c.mobs[who]?.tall ?? 2;
          // drawn from the portrait page (enlarged from the masters), not the small world frames enlarged
          const p = new Puppet(this, id, tall, true, true);
          p.zoom = portraitZoom(tall, art.chars.sets[id]);
          // behind the box, so the box hides the body and the head and shoulders stand clear above it
          p.sprite.setDepth(LAYER.portrait);
          this.portrait = p;
        }
      }
    }
    const shown = Math.floor(talk.shown);
    if (shown !== this.dlgShown) {
      this.dlgShown = shown;
      this.dlgText.setText(talk.text.slice(0, shown));
    }
    const done = talk.shown >= talk.text.length;
    this.dlgMore
      .setVisible(done && !talk.choices)
      .setY((caption ? 835 : 992) + (prefersLessMotion() ? 0 : Math.sin(this.t * 7) * 6));
    const choices = done ? talk.choices : null;
    // the choices stay inside the box (its bottom is 1040): rows close up a little, then the whole box lifts. On an
    // iPad each row is a finger high (issue 41: 84 is 44 CSS pixels on the smallest iPad), so the box lifts more.
    const top = 826 + this.dlgText.height + 18;
    const n = choices?.length ?? 0;
    const row = n ? (this.touchOn ? 84 : Math.max(46, Math.min(54, (1026 - top) / n))) : 54;
    const lift = caption ? -142 : n ? Math.max(0, top + n * row - 1026) : 0;
    if (this.dlg.y !== -lift || (caption && changed)) {
      this.dlg.setY(-lift);
      // the box grows by as much as it lifts: its bottom stays at 1040 and every choice sits inside it
      this.dlgBox.clear();
      if (caption) plate(this.dlgBox, (W - this.captionWidth) / 2, 772, this.captionWidth, 268 + lift);
      else if (threeView) plate(this.dlgBox, 250, 772, 1420, 268 + lift);
      else panel(this.dlgBox, 250, 772, 1420, 268 + lift);
    }
    for (let i = 0; i < this.dlgChoices.length; i++) {
      const c = this.dlgChoices[i]!;
      const label = choices?.[i];
      c.setVisible(!!label);
      if (label) {
        c.setText(label).setPosition(420, top + i * row);
        colour(c, threeView ? (i === talk.pick ? '#ffcd6b' : ivory) : i === talk.pick ? '#b3541e' : INK);
      }
    }
    this.dlgPick.setVisible(!!choices);
    this.dlgKeys.setVisible(!!choices);
    if (choices) this.dlgPick.setPosition(376, top + 26 + talk.pick * row);
    if (threeView && talk.who) {
      const cameo = this.registry.get('three-speaker') as Cameo | undefined;
      cameo?.queue(g, talk.who, this.dlgRight, 775 - lift, this.t, !done, prefersLessMotion());
    } else if (this.portrait) {
      const p = this.portrait;
      // feet below the box top so head and shoulders (or all of a small animal) show above it
      const body = p.bodyPx;
      const above = portraitShown(body);
      p.setVisible(true);
      p.setPos(this.dlgRight ? W - 400 : 400, 772 - above + body - lift);
      p.playDialogue('idle', 'down', talk, talk.who);
      p.update(dt);
      // Cut at the box top: a wide body must not protrude beside the box or below its rounded corners.
      p.cropBelow(772 - lift);
    }
  }

  /** Is the speaker to the right of the one listening (or of the middle of the screen)? */
  private speakerRight(who: string): boolean {
    const g = this.g;
    const s = g.s;
    const rt = g.rt;
    const heroId = s.hero;
    // TalkRt.who is already the resolved speaker. A stand-in is a separate person, not the chosen hero.
    const isHero = who === 'you' || who === heroId;
    const at = (id: string): { x: number; y: number } | null => {
      const a = rt.cut?.actors[id];
      if (a) return a;
      const n =
        rt.npcs.find((m) => m.k === rt.talk?.npc && m.id === id) ??
        rt.npcs.find((m) => m.id === id && m.area === s.area);
      return n ?? null;
    };
    const other = isHero
      ? (rt.npcs.find((m) => m.k === rt.talk?.npc) ?? Object.values(rt.cut?.actors ?? {})[0] ?? null)
      : null;
    const me = isHero ? { x: s.x, y: s.y } : at(who);
    const them = isHero ? other : { x: s.x, y: s.y };
    if (!me) return false;
    if (them && Math.abs(me.x - them.x) > 0.3) return me.x > them.x;
    return this.world.toScreen(me.x * T, me.y * T).x > W / 2;
  }
  private worldArt(id: string): string {
    if (this.g.s.xmas && art.chars.sets[id + '_xmas']) return id + '_xmas';
    const alias: Record<string, string> = {
      villager_1: 'villager_a',
      villager_3: 'villager_a',
      trader: 'villager_a',
      villager_2: 'villager_b',
      villager_trader: 'villager_b',
      mini_creeper: 'creeper',
    };
    return alias[id] ?? id;
  }

  private drawCard(): void {
    const card = this.focus() === 'card' ? this.g.rt.card : null;
    if (!card) {
      if (this.card.visible) this.card.setVisible(false);
      this.cardKey = '';
      return;
    }
    const key = card.title + card.lines.join('|');
    if (key !== this.cardKey) {
      this.cardKey = key;
      this.cardTitle.setText(card.title);
      this.cardLines.setText(card.lines.map((l) => (card.kind === 'tomorrow' ? '★  ' + l : l)).join('\n\n'));
      this.card.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: this.card, alpha: 1, duration: 300 });
    }
  }

  private drawBuild(): void {
    const b = this.g.rt.build;
    if (!b) {
      if (this.buildBox.visible) this.buildBox.setVisible(false);
      this.buildKey = '';
      return;
    }
    this.buildBox.setVisible(true);
    const list = placeables(this.g);
    // the strip is drawn again only when the choice or the list changed (the Dell laptop, D37)
    const ripe = cropAt(this.g, b.cx, b.cy)?.ripe;
    const key = `${ripe}|${b.sel}|${list.join(',')}`;
    if (key === this.buildKey) return;
    this.buildKey = key;
    const first = Math.max(0, Math.min(b.sel - 4, list.length - 9));
    for (let i = 0; i < this.buildIcons.length; i++) {
      const im = this.buildIcons[i]!;
      const id = list[first + i];
      im.setVisible(!!id);
      if (id) {
        setIcon(this, im, id, first + i === b.sel ? 84 : 58);
        im.setAlpha(first + i === b.sel ? 1 : 0.7);
      }
    }
    const name = ripe ? 'Ready to pick' : list[b.sel] ? this.g.c.items[list[b.sel]!]!.name : 'Nothing to place';
    // on an iPad the footer names the small button as it reads (issue 63): Pick up, and building goes on
    const label = this.touchOn
      ? `${name}    Pick up: back in your bag`
      : `${name}    Arrows: move   Space: place   X: pick up   R: turn   B: done`;
    if (this.buildText.text !== label) this.buildText.setText(label);
  }

  /** A place name fades in, stays a moment and fades out, without stopping play. Names queue: one at a time. */
  private showName(name: string, sub = ''): void {
    const n = name.charAt(0).toUpperCase() + name.slice(1);
    // the same name is not said twice in a row (a region walked into and found in the same moment)
    if (n === this.nameSaid && this.t - this.nameAt < 8) return;
    this.nameSaid = n;
    this.nameAt = this.t;
    const last = this.nameQ[this.nameQ.length - 1];
    if (last?.name !== n) this.nameQ.push({ name: n, sub });
    if (this.nameQ.length > 2) this.nameQ.shift();
  }

  /** The rules found a place (a region or a landmark): its name shows, and a landmark's view line under it. */
  private placeFound(id: string): void {
    const g = this.g;
    const lm = g.c.landmarks?.[id];
    const name = lm?.name ?? g.c.regions[id]?.name ?? '';
    if (!name) return;
    const line = lm?.find.kind === 'view' ? (lm.find.line ?? '') : '';
    this.showName(fill(g, name), line ? fill(g, line) : '');
  }

  /**
   * The morning card: a guest has come to stay, or a friend dropped in with a present. One a morning, through the
   * one message queue, never with a banner of its own.
   */
  private morning(c: { who: string; gift?: string; n?: number }): void {
    const day = this.g.s.day;
    if (!c.who || this.morningDay === day) return;
    this.morningDay = day;
    this.msgQ = this.msgQ.filter((x) => x.kind !== 'card');
    this.enqueue({
      kind: 'card',
      pri: 5,
      head: '',
      sub: '',
      item: undefined,
      color: CREAM,
      chime: '',
      parts: [],
      who: c.who,
      gift: c.gift,
      n: c.n,
    });
  }

  /** The morning card itself: the face, a line, and for a visitor the present (it is in her bag already). */
  private showCard(m: Msg): void {
    const g = this.g;
    const S = g.c.strings;
    const who = m.who ?? '';
    const name = charName(g, who);
    const gift = m.gift ? g.c.items[m.gift] : undefined;
    const n = m.n ?? 1;
    const line = (gift ? S.morning_visit! : S.morning_arrive!).replace('{name}', () => name);
    const greeting = visitGreeting(g, who, m.gift, n);
    // package 89: a friend who comes to stay plays with her all day
    const what = gift
      ? S.morning_gift!.replace('{gift}', () => (n > 1 ? `${n} ${gift.names ?? `${gift.name}s`}` : gift.name))
      : g.s.stay?.who === who
        ? (g.c.strings.stay_card ?? '')
        : '';
    const gr = this.add.graphics();
    const w = 880;
    const h = greeting ? 510 : gift ? 420 : 380;
    panel(gr, -w / 2, 0, w, h);
    const parts: Phaser.GameObjects.GameObject[] = [gr];
    parts.push(title(this, 0, 26, S.morning_title!, 56).setOrigin(0.5, 0));
    parts.push(this.add.circle(-w / 2 + 150, 215, 92, 0xfff8e7).setStrokeStyle(6, GOLD));
    parts.push(icon(this, `face_${who}`, -w / 2 + 150, 215, 150));
    parts.push(text(this, -w / 2 + 280, 160, line, 42, INK, w - 320));
    if (greeting) parts.push(text(this, -w / 2 + 280, 235, fill(g, greeting), 32, INK, w - 320));
    if (gift && m.gift) {
      const giftY = greeting ? 390 : 300;
      parts.push(icon(this, m.gift, -w / 2 + 320, giftY, 76));
      parts.push(text(this, -w / 2 + 380, giftY - 24, what, 36, '#b3541e', w - 420));
    } else if (what) parts.push(text(this, -w / 2 + 280, 262, what, 36, '#b3541e', w - 320));
    const ok = this.touchOn ? (this.g.c.strings.touch_ok ?? 'OK') : 'Space';
    parts.push(text(this, w / 2 - 36, h - 58, ok, 30, SOFT).setOrigin(1, 0));
    const box = this.add
      .container(W / 2, 140, parts)
      .setDepth(LAYER.morning)
      .setAlpha(0);
    clampOnScreen(box);
    this.cur = { m, box, life: CARD_S, age: 0, leaving: false };
    this.tweens.add({ targets: box, alpha: 1, duration: 300 });
    Sound.arp('bell', [0, 4, 7], 0.07, 0.6);
  }

  /**
   * The name of a region shows for a moment each time she walks into it. Finding places is the rules' work: the
   * name of a place she finds for the first time comes with the 'place' event (placeFound).
   */
  private drawRegion(dt: number): void {
    if (threeView) {
      this.areaBanner.setVisible(!this.overlay);
      this.areaSub.setVisible(!this.overlay);
      if (this.overlay) return;
    }
    const g = this.g;
    const s = g.s;
    const a = g.c.areas[s.area]!;
    const code = a.region[Math.floor(s.y)]?.charAt(Math.floor(s.x)) ?? ' ';
    const play = g.rt.mode === 'play';
    if (code !== this.lastRegion && code !== ' ') {
      const first = this.lastRegion === '';
      this.lastRegion = code;
      const r = this.regionByCode[code];
      if (r && !first && play) this.showName(r.name);
    }
    if (this.nameT > 0) {
      this.nameT -= dt;
      // a talk or a scene began: the name goes at once
      if (!play && g.rt.mode !== 'fishing' && g.rt.mode !== 'build') {
        this.nameT = 0;
        this.tweens.killTweensOf([this.areaBanner, this.areaSub]);
        this.areaBanner.setAlpha(0);
        this.areaSub.setAlpha(0);
      }
    } else if (this.nameQ.length && play && this.cur?.m.kind !== 'card') {
      // In combat, the overhead space belongs to the attack or recovery symbol.
      if (
        threeView &&
        g.rt.mobs.some((m) => m.area === s.area && !m.gone && m.st !== 0 && g.c.mobs[m.id]?.role === 'boss')
      ) {
        this.nameQ.length = 0;
        return;
      }
      this.nameT = NAME_S;
      const next = this.nameQ.shift()!;
      // under a banner when one is up, so the two never sit on each other
      const y = this.cur?.m.kind === 'banner' ? 300 : threeView ? Math.max(18, this.clearTop) : 150;
      this.areaBanner.setText(next.name).setAlpha(0).setY(y);
      this.areaSub
        .setText(next.sub)
        .setAlpha(0)
        .setY(y + (threeView ? 54 : 82));
      // package 68: never over the goal line: it moves right of the goal chip when the two would meet
      const half = Math.max(this.areaBanner.width, this.areaSub.width) / 2;
      const chip = threeView && y === 18 ? 370 : this.objText.text && this.dial.visible ? 24 + this.objW + 30 : 0;
      const x = Math.min(W - 360 - half, Math.max(W / 2, chip + half));
      this.areaBanner.setX(x);
      this.areaSub.setX(x);
      // too long to fit beside it: under the goal line and its words instead
      if (chip && x - half < chip) {
        this.areaBanner.setX(W / 2).setY(y + 170);
        this.areaSub.setX(W / 2).setY(y + 252);
      }
      this.juice.areaName(this.areaBanner, this.areaSub);
      this.tweens.killTweensOf([this.areaBanner, this.areaSub]);
      const fade = { alpha: 1, duration: 400, yoyo: true, hold: 1600 };
      this.tweens.add({ targets: this.areaBanner, ...fade });
      if (next.sub) this.tweens.add({ targets: this.areaSub, ...fade, hold: 2400 });
    }
  }
}

/** A small picture of a key: a cream cap on a dark base, with a word, a number or an arrow on it (package 46). */
function keyCap(scene: Phaser.Scene, label: string, w = 64, h = 58): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(0x3b2a1a, 1).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 11);
  g.fillStyle(0xfffdf2, 1).fillRoundedRect(-w / 2 + 3, -h / 2, w - 6, h - 6, 9);
  const parts: Phaser.GameObjects.GameObject[] = [g];
  const a = 13;
  const cy = -3;
  g.fillStyle(0x3b2a1a, 1);
  if (label === 'up') g.fillTriangle(0, cy - a, -a, cy + a * 0.7, a, cy + a * 0.7);
  else if (label === 'down') g.fillTriangle(0, cy + a, -a, cy - a * 0.7, a, cy - a * 0.7);
  else if (label === 'left') g.fillTriangle(-a, cy, a * 0.7, cy - a, a * 0.7, cy + a);
  else if (label === 'right') g.fillTriangle(a, cy, -a * 0.7, cy - a, -a * 0.7, cy + a);
  else if (label) parts.push(title(scene, 0, -h / 2 + 8, label, 28, '#3b2a1a').setOrigin(0.5, 0));
  return scene.add.container(0, 0, parts);
}
