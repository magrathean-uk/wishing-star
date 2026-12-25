// The title: Dad's greeting first, large and festive, then the name of the game and the menu.
import Phaser from 'phaser';
import { previewBuild, viewPreference } from '../viewMode.ts';
import type { Cover } from '../three/front.ts';
import {
  app,
  continueSlot,
  keepMute,
  PERSONAL_BROKEN,
  playerChanged,
  setChristmas,
  setVolume,
  xmasNow,
} from '../app.ts';
import {
  BRAND,
  frameFor,
  hasArt,
  loadAssetVariants,
  loadAreaCatalog,
  loadLegacyObjects,
  loadItems,
  loadWorldCutouts,
  pumpUploads,
} from '../assets.ts';
import { Sound } from '../audio.ts';
import { HdBackdrop } from '../hdBackdrop.ts';
import { Repeater, takeBack, takeDirection, touchState } from '../input.ts';
import {
  homeCopyOn,
  homeNeedsHelp,
  labelOf,
  login,
  logout,
  net,
  playersUnavailable,
  restoreSession,
  retryUpload,
  showCredit,
} from '../net.ts';
import { Puppet } from '../puppet.ts';
import { TITLE_STAGE_CAST } from '../stageArt.ts';
import {
  carryOver,
  acquireSaveSessionLease,
  beginSaveWriter,
  hasPlayerSave,
  hasStoredCopy,
  homeSaveToOffer,
  lastSlot,
  playerSaveStatus,
  playerSyncNeedsReconcile,
  prepareNewSave,
  prepareHomeSlotForContinue,
  readSlot,
  releaseSaveSession,
  slotInfo,
  syncPlayer,
  takeBackHome,
  takeCarryOn,
} from '../save.ts';
import { H, INK, makeUiTextures, outlined, panel, text, title, type Txt, W } from '../ui/kit.ts';
import { creditInPlay, creditLine, openCredit, PlayerPicker } from '../ui/players.ts';
import { heroLabel, SlotsPanel, slotLine } from '../ui/slots.ts';
import { newGameAsks, playRow, playSlot, replaceTarget, WAY_BACK } from '../title-rules.ts';
import { startMeet } from '../meet/index.ts';

/** who, busy, ask and carry are players mode only (D67): the list and password, waiting on the server, "start again?" */
type Mode =
  | 'games'
  | 'visits'
  | 'places'
  | 'menu'
  | 'options'
  | 'saves'
  | 'replace'
  | 'who'
  | 'busy'
  | 'ask'
  | 'carry'
  | 'nogame'
  | 'again';
const OPTIONS = ['Christmas', 'Music', 'Sound', 'Saved games', 'Back'];
/** How long Change player waits for the last play to reach the server before it asks. */
const SEND_WAIT = 5000;
/** A tap on Back in a wait box counts only after this long (ms). */
const WAIT_BACK_MS = 500;

export class Title extends Phaser.Scene {
  /** the menu rows by name: Play, New game (only when a save exists), Options */
  private items: string[] = [];
  private labels: Txt[] = [];
  private sel = 0;
  private mode: Mode = 'menu';
  private slotBox: Phaser.GameObjects.Container | null = null;
  private slotSel = 0;
  /** the Play row's words: the hero and the day of the game it carries on */
  private playText = 'Play';
  private againRows: Txt[] = [];
  /** the words of that question's two answers, No first, and what each does */
  private againWords: [string, string] = ['', ''];
  private againThen: (yes: boolean) => void = () => undefined;
  /** "Is this you?" alone has Yes on top and chosen */
  private yesFirst = false;
  private saves: SlotsPanel | null = null;
  private ry = new Repeater();
  private rx = new Repeater();
  private keysDown = new Set<string>();
  private snow?: Phaser.GameObjects.TileSprite;
  private friends: Puppet[] = [];
  private t = 0;
  private menuBox!: Phaser.GameObjects.Graphics;
  private helpT!: Txt;
  // players mode (D67)
  private picker: PlayerPicker | null = null;
  private askBox: Phaser.GameObjects.Container | null = null;
  /** the menu row New game sits on, kept while the question hides the menu */
  private newRow = 0;
  /** the row the next menu opens on when none is given; used once */
  private backRow = 0;
  private credit: Txt | null = null;
  /** the one line under the menu that says why something did not open */
  private low: Txt | null = null;
  private carrySlot = 0;
  private typedKeys: KeyboardEvent[] = [];
  /** when the wait on screen began (ms) */
  private waitSince = 0;
  private waiting: { alive: boolean; timer?: ReturnType<typeof setTimeout>; cancel: (show: boolean) => void } | null =
    null;
  private waitBox: Phaser.GameObjects.Container | null = null;
  private hdBackdrop: HdBackdrop | null = null;

  private readonly Cover?: typeof Cover;
  private cover?: Cover;
  constructor(cover?: typeof Cover) {
    super('Title');
    this.Cover = cover;
  }

  create(): void {
    makeUiTextures(this);
    Sound.init(this);
    Sound.volumes(app.music, app.sound);
    if (!homeCopyOn()) Sound.music('festive');
    this.friends = [];
    this.labels = [];
    this.slotBox = null;
    this.saves = null;
    this.cover = this.Cover ? new this.Cover(this) : undefined;
    if (!this.cover) {
      const cam = this.cameras.main;
      cam.setBackgroundColor(0x16204a);
      if (hasArt('bd_title')) {
        const f = frameFor(this, 'bd_title', W, H);
        const image = this.add.image(0, 0, f.key, f.frame).setOrigin(0, 0).setDisplaySize(W, H);
        this.hdBackdrop = new HdBackdrop(this, image);
        this.hdBackdrop.show('bd_title', W, H);
      } else {
        const g = this.add.graphics();
        g.fillGradientStyle(0x16204a, 0x16204a, 0x3a4f9a, 0x3a4f9a, 1).fillRect(0, 0, W, H);
        g.fillStyle(0xf4f7ff, 1).fillEllipse(W / 2, H + 120, W * 1.5, 520);
        for (let i = 0; i < 70; i++)
          g.fillStyle(0xffffff, 0.3 + ((i * 37) % 60) / 100).fillCircle((i * 263) % W, (i * 149) % 560, 1.5 + (i % 3));
      }
      if (!this.textures.exists('title_snow')) {
        const tex = this.textures.createCanvas('title_snow', 256, 256)!;
        const c = tex.getContext();
        c.fillStyle = '#fff';
        for (let i = 0; i < 22; i++) {
          c.globalAlpha = 0.5 + ((i * 37) % 50) / 100;
          c.beginPath();
          c.arc((i * 89) % 256, (i * 151) % 256, 2 + (i % 3), 0, Math.PI * 2);
          c.fill();
        }
        tex.refresh();
      }
      this.snow = this.add.tileSprite(0, 0, W, H, 'title_snow').setOrigin(0, 0).setAlpha(0.85);
    }
    // the Magrathean logo as on the website (the white mark, then "Magrathean UK"), a faint watermark in the bottom
    // left corner: clear of the menu, the iPad buttons and the credit line (bottom right) and a test window's tag
    // (top left); still pictures, so no frame cost
    if (this.textures.exists(BRAND.key)) {
      const cy = H - 24 - BRAND.size / 2;
      // a soft dark copy under the mark and a shadow under the words keep it readable on the snow
      this.add
        .image(18, cy + 2, BRAND.key)
        .setOrigin(0, 0.5)
        .setDisplaySize(BRAND.size, BRAND.size)
        .setTint(0x1b2440)
        .setAlpha(BRAND.alpha * 0.6)
        .setDepth(9);
      this.add
        .image(16, cy, BRAND.key)
        .setOrigin(0, 0.5)
        .setDisplaySize(BRAND.size, BRAND.size)
        .setAlpha(BRAND.alpha)
        .setDepth(9);
      const font = {
        fontFamily: 'Nunito, sans-serif',
        fontStyle: '700',
        fontSize: '28px',
        color: '#ffffff',
        shadow: { offsetX: 0, offsetY: 2, color: '#1b2440', blur: 6, fill: true },
      };
      const name = this.add
        .text(16 + BRAND.size + 2, cy, 'Magrathean', font)
        .setOrigin(0, 0.5)
        .setAlpha(BRAND.alpha)
        .setDepth(9);
      this.add
        .text(name.x + name.width + 7, cy, 'UK', font)
        .setOrigin(0, 0.5)
        .setAlpha(BRAND.alpha * 0.8)
        .setDepth(9);
    }
    if (!this.cover) {
      // Dad's greeting: Hungarian, large and festive, first on the screen
      const g1 = this.add
        .text(W / 2, 96, app.personal.greeting1, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontStyle: '600',
          fontSize: '112px',
          color: '#ffe27a',
          stroke: '#8a2a1a',
          strokeThickness: 14,
        })
        .setOrigin(0.5, 0);
      g1.setShadow(0, 8, 'rgba(0,0,0,0.35)', 0, true, false);
      const g2 = this.add
        .text(W / 2, 236, app.personal.greeting2, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontStyle: '600',
          fontSize: '68px',
          color: '#ffffff',
          stroke: '#8a2a1a',
          strokeThickness: 10,
        })
        .setOrigin(0.5, 0);
      g1.setScale(0.2).setAlpha(0);
      g2.setAlpha(0);
      this.tweens.add({ targets: g1, scale: 1, alpha: 1, duration: 700, ease: 'Back.easeOut' });
      this.tweens.add({ targets: g2, alpha: 1, y: { from: 270, to: 236 }, duration: 500, delay: 600 });
      this.tweens.add({
        targets: g1,
        angle: { from: -1.2, to: 1.2 },
        duration: 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      // the public copy always shows the game's own title
      const name = 'Amelia and the Wishing Star';
      // the browser tab carries the game's name too; a test window keeps its mark
      document.title = `${document.title.startsWith('TEST') ? 'TEST: ' : ''}${name}`;
      const logo = title(this, W / 2, 372, name, 76, '#ffffff')
        .setOrigin(0.5, 0)
        .setAlpha(0);
      logo.setStroke('#23306e', 12);
      const star = this.add
        .image(W / 2 - logo.width / 2 - 70, 420, 'ui_starbig')
        .setScale(1.5)
        .setAlpha(0);
      this.tweens.add({ targets: [logo, star], alpha: 1, duration: 500, delay: 1000 });
      this.tweens.add({ targets: star, angle: 360, duration: 6000, repeat: -1 });
      // Dad's personal.json is there but has a mistake: one small plain line for him (review 55; the console says where)
      if (app.personalBroken)
        outlined(this, W / 2, 20, PERSONAL_BROKEN, 26)
          .setOrigin(0.5, 0)
          .setDepth(9);
      // the six friends she can start as, idling (nobody on the title is a still picture)
      TITLE_STAGE_CAST.forEach((id, i) => {
        const c = app.content.chars[id]!;
        const p = new Puppet(this, id, c.tall ?? 2, true, 'stage');
        p.zoom = 2.1;
        p.setPos(W / 2 - 650 + i * 260, H - 60);
        p.sprite.setDepth(5);
        this.friends.push(p);
      });
    }
    // menu: Play, New game (only when there is a game to carry on), Options
    this.menuBox = this.add.graphics().setDepth(8);
    for (let i = 0; i < (this.cover?.visits.length ?? OPTIONS.length); i++)
      this.labels.push(
        text(this, W / 2, 0, '', 46)
          .setOrigin(0.5, 0)
          .setDepth(9),
      );
    this.helpT = outlined(this, W / 2, H - 46, '', 26)
      .setOrigin(0.5, 0)
      .setDepth(9);
    this.picker = null;
    this.askBox = null;
    this.credit = null;
    this.low = null;
    this.typedKeys = [];
    if (playersUnavailable()) this.noGame();
    else if (net.on) this.startPlayers();
    else if (homeCopyOn()) this.startHome();
    else {
      this.enter('menu');
      const returning = this.cover?.returning ?? -1;
      if (returning >= 0) this.enter('games', returning);
    }
    this.keysDown.clear();
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      Sound.wake();
      if (!e.repeat) this.keysDown.add(e.code);
      if (this.mode === 'who' && this.picker?.step === 'pass') this.typedKeys.push(e);
    });
    // the mouse (players mode): Phaser's own mouse input is off, so the canvas is listened to here
    const canvas = this.game.canvas;
    const at = (e: PointerEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
    };
    const onMove = (e: PointerEvent) => {
      const [x, y] = at(e);
      if (this.cover && e.pointerType === 'mouse') {
        this.cover.movePointer(x);
        if (this.previewTap(x, y, false)) {
          canvas.style.cursor = 'pointer';
          return;
        }
      }
      const i = this.mode === 'who' ? (this.picker?.rowAt(x, y) ?? -1) : -1;
      if (i >= 0 && i !== this.picker!.sel) this.picker!.move(i - this.picker!.sel);
      canvas.style.cursor = i >= 0 || this.onCredit(x, y) || this.onWaitBack(x, y) ? 'pointer' : '';
    };
    const onDown = (e: PointerEvent) => {
      const [x, y] = at(e);
      if (this.cover && (e.button !== 0 || e.pointerType === 'touch')) return;
      if (this.onCredit(x, y)) openCredit();
      else if (this.selectWaitBackAt(x, y)) return;
      else if (this.mode === 'again') {
        // a finger is answered by the touch layer
        if (e.button === 0 && e.pointerType !== 'touch') this.selectAnswerAt(x, y);
      } else if (this.mode === 'who') {
        const row = this.picker?.rowAt(x, y) ?? -1;
        if (row < 0) return;
        if (row !== this.picker!.sel) this.picker!.move(row - this.picker!.sel);
        this.keysDown.add('Enter');
      } else if (this.cover) this.previewTap(x, y);
    };
    if (net.on || this.cover) {
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerdown', onDown);
    }
    this.events.once('shutdown', () => {
      this.cover = undefined;
      this.hdBackdrop?.destroy();
      this.hdBackdrop = null;
      const cancel = this.waiting?.cancel;
      this.endWait();
      cancel?.(false);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.style.cursor = '';
      this.picker?.destroy();
      this.picker = null;
      this.input.keyboard!.removeAllListeners('keydown');
      for (const p of this.friends) p.destroy();
      this.saves?.destroy();
      this.saves = null;
    });
  }

  private hasSave(): boolean {
    if (net.on) return hasPlayerSave(app.content);
    return [1, 2, 3].some((n) => slotInfo(app.content, n));
  }

  private noGame(message?: string): void {
    this.busy();
    this.mode = 'nogame';
    const S = app.content.strings;
    outlined(this, W / 2, H / 2 + 120, message ?? S.pl_offline ?? '', 40)
      .setOrigin(0.5, 0)
      .setDepth(9);
    this.helpT.setText((touchState.shown ? S.pl_retry_touch : S.pl_retry) ?? '');
  }

  /** Home copy: a slot with nothing in the browser is asked of the server's copy first (package 80, D87). */
  private startHome(): void {
    this.busy();
    void takeBackHome(app.content).then((n) => {
      if (!this.sys.isActive()) return;
      // Wait for the incoming slot's mute before starting the title score.
      const slot = playSlot(this.saved(), lastSlot());
      const raw = slot && readSlot(slot);
      if (raw) {
        try {
          const opts = JSON.parse(raw)?.opts;
          if (opts) keepMute(opts);
        } catch {
          // A damaged copy still gets the recovery menu below.
        }
      }
      Sound.volumes(app.music, app.sound);
      Sound.music('festive');
      if (homeNeedsHelp()) {
        outlined(
          this,
          W / 2,
          app.personalBroken ? 98 : 58,
          'Save copy needs help. Use Options, Saved games, Keep a copy.',
          25,
        )
          .setOrigin(0.5, 0)
          .setDepth(9);
      }
      if (n) {
        outlined(this, W / 2, app.personalBroken ? 58 : 20, app.content.strings.home_back ?? '', 30)
          .setOrigin(0.5, 0)
          .setDepth(9);
      }
      this.enter('menu');
    });
  }

  // ---------------------------------------------------------------- players mode (D67)

  /** The credit line is under the pointer (on the list and the title, where it can be clicked). */
  private onCredit(x: number, y: number): boolean {
    if (!this.credit?.visible) return false;
    return this.credit.getBounds().contains(x, y);
  }

  /** Who plays: the list, the password again, or (still logged in) the server's save and then the menu. */
  private startPlayers(): void {
    creditInPlay(this.game);
    if (showCredit() || !net.id || !net.token) this.credit = creditLine(this, false).setDepth(30);
    this.openPlayer();
  }

  private openPlayer(): void {
    if (!net.id || !net.token) {
      this.showPicker(net.id || undefined);
      return;
    }
    if (net.leftOver) {
      this.askIsThisYou();
      return;
    }
    const wait = this.beginWait('Opening your saved game...', (show) => {
      if (show) this.showPicker();
    });
    const finish = (r: 'ok' | 'login' | 'offline' | 'busy') => {
      if (!wait.alive) return;
      this.endWait();
      if (r === 'login') return this.showPicker(net.id);
      if (r === 'busy') {
        this.enter('menu');
        this.showSaveBusy();
        return;
      }
      const S = app.content.strings;
      // No answer and no game on this device: do not create a game that could outcount the real one.
      if (r === 'offline' && !this.hasSave()) {
        this.noGame();
        return;
      }
      outlined(this, 40, 30, (S.pl_playing ?? '').replace('{who}', labelOf(net.id)), 30).setDepth(9);
      if (takeCarryOn() && this.hasSave()) return this.play();
      this.carrySlot = homeSaveToOffer(app.content);
      if (this.carrySlot) this.ask('carry');
      else this.enter('menu');
    };
    wait.timer = setTimeout(() => finish('offline'), 20000);
    void syncPlayer(() => wait.alive).then(finish, () => finish('offline'));
  }

  /**
   * On a class iPad the sign-in of the child before is still here on a fresh page. Yes is one press for the child whose
   * device it is, and the next child does not walk into someone else's game.
   */
  private askIsThisYou(): void {
    this.askNoFirst(
      'Is this you?',
      ['Yes, this is me', 'No, change player'],
      (yes) => {
        if (!yes) {
          void this.notMe();
          return;
        }
        net.leftOver = false;
        this.openPlayer();
      },
      labelOf(net.id),
      true,
    );
  }
  /** The same way out as Change player, but this page has not read the server yet, and only then can it send a save. */
  private async notMe(): Promise<void> {
    const askAgain = () => this.openPlayer();
    if (playerSaveStatus() === 'pending') {
      const wait = this.beginWait('Sending the last game...', (show) => {
        if (show) askAgain();
      });
      await syncPlayer(() => wait.alive);
      if (!wait.alive) return;
      this.endWait();
    }
    await this.changePlayer(askAgain);
  }

  /** One visible, cancellable wait; late network replies must not change the scene or its session. */
  private beginWait(message: string, back: (show: boolean) => void, signingIn = false): NonNullable<Title['waiting']> {
    this.busy();
    if (signingIn) this.picker?.setWaiting(true);
    else {
      this.picker?.destroy();
      this.picker = null;
    }
    const box = this.add.container(0, 0).setDepth(40);
    const g = this.add.graphics();
    g.fillStyle(0x10131f, 0.72).fillRect(0, 0, W, H);
    panel(g, W / 2 - 440, 400, 880, 300);
    box.add(g);
    box.add(title(this, W / 2, 450, message, 50).setOrigin(0.5, 0));
    box.add(text(this, W / 2, 610, touchState.shown ? '▶ Back' : '▶ Back (X or Esc)', 42, '#b3541e').setOrigin(0.5, 0));
    this.waitBox = box;
    const wait: NonNullable<Title['waiting']> = { alive: true, cancel: back };
    this.waiting = wait;
    this.waitSince = performance.now();
    this.keysDown.clear();
    this.typedKeys.length = 0;
    return wait;
  }

  private endWait(): void {
    if (!this.waiting) return;
    this.waiting.alive = false;
    clearTimeout(this.waiting.timer);
    this.waiting = null;
    this.waitBox?.destroy(true);
    this.waitBox = null;
  }

  private onWaitBack(x: number, y: number): boolean {
    return !!this.waiting && x >= W / 2 - 250 && x <= W / 2 + 250 && y >= 590 && y <= 680;
  }

  selectWaitBackAt(x: number, y: number): boolean {
    if (!this.onWaitBack(x, y)) return false;
    // The second tap of a double tap on the answer before it lands here too, and must not take that answer back.
    if (performance.now() - this.waitSince > WAIT_BACK_MS) this.keysDown.add('Escape');
    return true;
  }

  private cancelWait(): void {
    const cancel = this.waiting?.cancel;
    this.endWait();
    cancel?.(true);
  }

  private busy(): void {
    this.mode = 'busy';
    this.cover?.hide();
    this.items = [];
    this.helpT.setText('');
    this.menuBox.clear();
    for (const l of this.labels) l.setVisible(false);
  }

  private showPicker(id?: string): void {
    this.busy();
    this.mode = 'who';
    this.picker ??= new PlayerPicker(this, 20);
    this.picker.setWaiting(false);
    if (id) this.picker.askPassword(id);
    else this.picker.backToList();
    this.credit?.setVisible(true);
  }

  private async sendPassword(): Promise<void> {
    const p = this.picker!;
    const id = net.players[p.sel]!.id;
    const password = p.typed;
    const previous = { id: net.id, token: net.token };
    const back = (timedOut = false, show = true) => {
      restoreSession(previous.id, previous.token);
      if (!show) return;
      this.showPicker();
      if (timedOut) this.picker!.say(app.content.strings.pl_offline ?? '');
    };
    const wait = this.beginWait('Signing in...', (show) => back(false, show), true);
    wait.timer = setTimeout(() => {
      if (!wait.alive) return;
      this.endWait();
      back(true);
    }, 20000);
    const r = await login(id, password, () => wait.alive);
    if (!wait.alive) return;
    if (r === 'ok') {
      await playerChanged(() => wait.alive);
      if (!wait.alive) return;
      this.endWait();
      Sound.sfx('pick');
      this.scene.restart();
      return;
    }
    this.endWait();
    Sound.sfx('nope');
    this.showPicker(id);
    const S = app.content.strings;
    this.picker!.say(
      (r === 'wrong' ? S.pl_wrong : r === 'locked' ? S.pl_locked : r === 'day' ? S.pl_day : S.pl_offline) ?? '',
    );
  }

  /** The last play may still be on its way: signing out drops it, so give it a moment, then ask. */
  private async changePlayer(back?: () => void): Promise<void> {
    if (playerSaveStatus() !== 'pending') return this.signOut();
    const row = this.sel;
    const stay =
      back ??
      (() => {
        this.backRow = row;
        this.enter('menu');
      });
    // With no answer from the server at the start nothing is being sent, so there is nothing to wait for.
    if (!playerSyncNeedsReconcile()) {
      const wait = this.beginWait('Sending your game...', (show) => {
        if (show) stay();
      });
      retryUpload();
      const until = performance.now() + SEND_WAIT;
      while (wait.alive && playerSaveStatus() === 'pending' && performance.now() < until)
        await new Promise((resolve) => setTimeout(resolve, 100));
      if (!wait.alive) return;
      this.endWait();
      if (playerSaveStatus() !== 'pending') return this.signOut();
    }
    this.askNoFirst(
      'Change player now?',
      ['No, stay here', 'Yes, change player'],
      (yes) => {
        if (yes) void this.signOut();
        else stay();
      },
      'Your last play is only saved on this device.',
    );
  }

  private async signOut(): Promise<void> {
    this.busy();
    logout();
    await playerChanged();
    this.scene.restart();
  }

  /** A yes or no question on a small panel: start again (replacing the save) or carry on a home-copy save. */
  private ask(what: 'ask' | 'carry'): void {
    this.busy();
    this.mode = what;
    const S = app.content.strings;
    const box = this.add.container(0, 0).setDepth(20);
    const g = this.add.graphics();
    g.fillStyle(0x10131f, 0.7).fillRect(0, 0, W, H);
    panel(g, W / 2 - 520, 330, 1040, 360);
    box.add(g);
    const line = what === 'ask' ? (S.pl_new_ask ?? '') : (S.pl_carry ?? '');
    box.add(title(this, W / 2, 380, line, 50).setOrigin(0.5, 0));
    if (what === 'carry')
      box.add(
        text(this, W / 2, 470, `${S.pl_carry_sub ?? ''}  ${slotLine(this.carrySlot, true)}`, 34, INK).setOrigin(0.5, 0),
      );
    const yn = touchState.shown ? S.pl_yes_no_touch : S.pl_yes_no;
    box.add(text(this, W / 2, 600, yn ?? '', 32, '#7a5a35').setOrigin(0.5, 0));
    this.askBox = box;
  }
  private answer(yes: boolean): void {
    this.askBox?.destroy(true);
    this.askBox = null;
    if (this.mode === 'carry') {
      const wait = this.beginWait('Preparing your saved game...', (show) => {
        if (show) this.ask('carry');
      });
      void carryOver(this.carrySlot, yes, () => wait.alive).then((saved) => {
        if (!wait.alive) return;
        this.endWait();
        // Never offer a fresh game after a failed transfer. Retry must reread
        // both sides in case another device has already filled the destination.
        if (!saved && yes) this.noGame('Could not carry on this game.');
        else this.enter('menu');
      });
    } else if (yes) {
      this.startHeroSelect(1, false, true);
    } else this.enter('menu', Math.max(0, this.items.indexOf('New game')));
  }

  private enter(mode: Mode, sel = this.backRow): void {
    this.mode = mode;
    this.sel = sel;
    this.backRow = 0;
    if (mode === 'menu') this.items = this.hasSave() ? ['Play', 'New game', 'Options'] : ['Play', 'Options'];
    if (mode === 'menu' && previewBuild && this.cover)
      this.items.splice(this.items.length - 1, 0, 'Explore the island', 'Mini-games');
    if (mode === 'menu') this.playText = this.playLabel();
    if (mode === 'menu' && net.on) {
      this.items = this.hasSave()
        ? ['Continue', 'Play together', 'New game', 'Options', 'Change player']
        : ['Play', 'Play together', 'Options', 'Change player'];
    }
    this.helpT.setText(
      mode === 'options'
        ? 'Up and down: choose    Left and right: change    Space: go    X: back'
        : 'Up and down: choose    Space: go    F: full screen',
    );
    this.drawMenu();
  }

  private rows(): string[] {
    if (this.mode === 'visits' && this.cover) return this.cover.visits;
    if (this.mode === 'games' && this.cover) return this.cover.games;
    if (this.mode === 'places' && this.cover) return this.cover.places;
    if (this.mode === 'menu') return this.items.map((r) => (r === 'Play' || r === 'Continue' ? this.playText : r));
    const xmas = app.christmas === 'auto' ? 'Auto' : app.christmas === 'on' ? 'On' : 'Off';
    // on an iPad the two ends of a number row say what a tap there does (issue 54: left is down, right is up)
    const vol = (name: string, v: number) =>
      touchState.shown ? `${name}:  -   ${Math.round(v * 10)} of 10   +` : `${name}:  ${Math.round(v * 10)} of 10`;
    return [
      `Christmas:  ${xmas}`,
      vol('Music', app.music),
      vol('Sound', app.sound),
      // players mode: one save on the server, so no slots to look at (D67)
      ...(net.on ? [] : ['Saved games']),
      'Back',
    ];
  }

  previewTap(x: number, y: number, act = true): boolean {
    if (!this.cover) return false;
    if (this.mode === 'saves' && this.saves) {
      if (act) this.saves.tap(x, y);
      return true;
    }
    if (this.mode === 'replace') {
      if (act) this.selectReplacementAt(x, y);
      return true;
    }
    if (
      this.mode !== 'menu' &&
      this.mode !== 'options' &&
      this.mode !== 'visits' &&
      this.mode !== 'places' &&
      this.mode !== 'games'
    )
      return false;
    const i = this.cover.row(x, y);
    if (i < 0) return false;
    if (i !== this.sel) {
      this.sel = i;
      this.drawMenu();
    }
    if (act) {
      Sound.wake();
      if (this.mode === 'options' && i < 3) this.change(this.cover.direction(x));
      else this.keysDown.add('Enter');
    }
    return true;
  }
  private drawMenu(): void {
    const rows = this.rows();
    if (this.cover) {
      this.cover.draw(this.menuBox, this.labels, rows, this.mode, this.sel);
      return;
    }
    // on an iPad every row is a finger high (issue 41: 84 is 44 CSS pixels on the smallest iPad)
    const step = this.mode === 'menu' || touchState.shown ? 84 : 70;
    const size = this.mode === 'menu' ? 46 : 40;
    const h = 72 + rows.length * step;
    const top = this.mode === 'menu' ? 520 : 500;
    this.menuBox.clear();
    panel(this.menuBox, W / 2 - 300, top, 600, h);
    this.labels.forEach((l, i) => {
      const label = rows[i];
      l.setVisible(label !== undefined);
      if (label === undefined) return;
      l.setFontSize(size).setPosition(W / 2, top + 36 + i * step);
      l.setText(`${i === this.sel ? '▶ ' : ''}${label}`);
      l.setColor(i === this.sel ? '#b3541e' : INK);
    });
  }

  /** A tap on one of the three rows of the replace dialog chooses it; Go then starts the new game there. */
  selectReplacementAt(x: number, y: number): void {
    if (this.mode !== 'replace' || x < W / 2 - 460 || x > W / 2 + 460) return;
    const row = Math.floor((y - 410) / 110);
    if (row < 0 || row > WAY_BACK || y > 410 + row * 110 + 96) return;
    this.slotSel = row;
    Sound.sfx('tick');
    this.showSlots();
  }

  /** Every slot is full: which game should the new one replace? */
  private showSlots(): void {
    this.slotBox?.destroy(true);
    const box = this.add.container(0, 0).setDepth(20);
    const g = this.add.graphics();
    g.fillStyle(0x10131f, 0.7).fillRect(0, 0, W, H);
    panel(g, W / 2 - 520, 250, 1040, 670);
    box.add(g);
    box.add(title(this, W / 2, 280, 'Which game should go?', 54).setOrigin(0.5, 0));
    for (let n = 1; n <= 4; n++) {
      const y = 300 + n * 110;
      const chosen = n - 1 === this.slotSel;
      g.fillStyle(chosen ? 0xf2b84b : 0xe8d9b5, 1).fillRoundedRect(W / 2 - 460, y, 920, 96, 20);
      g.fillStyle(0xfffdf2, 1).fillRoundedRect(W / 2 - 454, y + 6, 908, 84, 16);
      box.add(
        text(
          this,
          W / 2 - 420,
          y + 24,
          n > 3 ? (app.content.strings.title_new_keep ?? '') : `${n}.  ${slotLine(n)}`,
          38,
          chosen ? '#b3541e' : INK,
        ),
      );
    }
    const keys = touchState.shown ? 'Go: choose    Back: no' : 'Up and down: choose    Space: go    X: back';
    box.add(text(this, W / 2, 850, keys, 30, '#7a5a35').setOrigin(0.5, 0));
    this.slotBox = box;
  }

  /** Change the Options row under the pointer by one step. */
  private change(by: number): void {
    if (this.sel === 0) {
      const order: ('auto' | 'on' | 'off')[] = ['auto', 'on', 'off'];
      setChristmas(order[(order.indexOf(app.christmas) + by + 3) % 3]!);
    } else if (this.sel === 1) setVolume('music', app.music + by * 0.1);
    else if (this.sel === 2) setVolume('sound', app.sound + by * 0.1);
    else return;
    Sound.volumes(app.music, app.sound);
    Sound.sfx('pick');
    this.drawMenu();
  }

  /** Play: carry on with the newest game, or start a new one when there is none. */
  private play(): void {
    const slot = net.on ? (this.hasSave() ? 1 : 0) : playSlot(this.saved(), lastSlot());
    if (!slot) this.newGame();
    else if (!this.playSlot(slot)) Sound.sfx('nope');
  }

  private playSlot(n: number): boolean {
    const wait = this.beginWait('Opening your saved game...', (show) => {
      if (show) this.enter('menu');
    });
    void acquireSaveSessionLease(n).then(async (owned) => {
      if (!wait.alive) {
        if (owned) releaseSaveSession(owned);
        return;
      }
      if (!owned) {
        this.endWait();
        this.enter('menu');
        this.showSaveBusy();
        return;
      }
      if (!(await prepareHomeSlotForContinue(n, app.content, owned, () => wait.alive)) || !wait.alive) {
        releaseSaveSession(owned);
        return;
      }
      const g = continueSlot(n);
      if (!g) {
        releaseSaveSession(owned);
        this.endWait();
        this.noGame();
        return;
      }
      if (!this.cover) {
        void loadAreaCatalog();
        void loadAssetVariants();
      }
      const ok = await loadItems(this);
      if (!wait.alive) {
        releaseSaveSession(owned);
        return;
      }
      this.endWait();
      if (!ok) {
        releaseSaveSession(owned);
        this.noGame();
        return;
      }
      beginSaveWriter(n);
      this.registry.set('save-session', owned);
      this.registry.set('game', g);
      this.scene.start('World');
    });
    return true;
  }

  private showSaveBusy(): void {
    this.sayLow('This game is open in another tab. Close it before playing.');
  }
  private sayLow(line: string): void {
    this.low?.destroy();
    this.low = outlined(this, W / 2, H - 120, line, 26)
      .setOrigin(0.5, 0)
      .setDepth(30);
  }
  /** Play together's files are not there. A tab from before an update asks for old ones until it is opened again. */
  private meadowMissing(): void {
    if (!this.sys.isActive()) return;
    Sound.sfx('nope');
    this.enter('menu');
    this.sayLow('Play together did not open. Close the game, then open it again.');
  }

  private startHeroSelect(n: number, replaceExisting = false, confirmedOverwrite = false): void {
    const wait = this.beginWait('Preparing a new game...', (show) => {
      if (show) this.enter('menu');
    });
    void acquireSaveSessionLease(n).then(async (owned) => {
      if (!wait.alive) {
        if (owned) releaseSaveSession(owned);
        return;
      }
      if (!owned) {
        this.endWait();
        this.enter('menu');
        this.showSaveBusy();
        return;
      }
      if (!(await prepareHomeSlotForContinue(n, app.content, owned, () => wait.alive)) || !wait.alive) {
        releaseSaveSession(owned);
        return;
      }
      this.endWait();
      if (!replaceExisting && !confirmedOverwrite && slotInfo(app.content, n)) {
        releaseSaveSession(owned);
        this.startHome();
        return;
      }
      // Back on the hero screen must leave Play on the game it had: startNew stores the slot when the game begins.
      prepareNewSave(n, false);
      this.registry.set('slot', n);
      this.registry.set('save-session', owned);
      beginSaveWriter(n);
      this.scene.start('HeroSelect');
    });
  }

  private saved(): number[] {
    return [1, 2, 3].filter((n) => slotInfo(app.content, n));
  }

  /** "Play: Ellie, day 5": which game Play carries on (players mode keeps its own row). */
  private playLabel(): string {
    const n = net.on ? (this.hasSave() ? 1 : 0) : playSlot(this.saved(), lastSlot());
    const info = n ? slotInfo(app.content, n) : null;
    const row = playRow(
      net.on && info ? 'Continue: {hero}, day {day}' : app.content.strings.title_play,
      info ? heroLabel(info.hero) : undefined,
      info?.day,
    );
    return info ? `${row}, ${info.shards} ${info.shards === 1 ? 'shard' : 'shards'}` : row;
  }

  /** With a game saved and a slot free she is asked first (No is chosen); with none saved it goes straight on. */
  private confirmNew(): void {
    this.newRow = Math.max(0, this.items.indexOf('New game'));
    const S = app.content.strings;
    this.askNoFirst(S.title_new_ask ?? '', [S.title_new_no ?? '', S.title_new_yes ?? ''], (yes) => {
      if (yes) this.newGame(false);
      else this.enter('menu', this.newRow);
    });
  }
  /** A question with its two answers as rows: No is on top and chosen, or Yes with `yesFirst`. */
  private askNoFirst(
    line: string,
    words: [string, string],
    then: (yes: boolean) => void,
    sub = '',
    yesFirst = false,
  ): void {
    this.busy();
    this.mode = 'again';
    this.sel = 0;
    this.yesFirst = yesFirst;
    this.againWords = words;
    this.againThen = then;
    const box = this.add.container(0, 0).setDepth(20);
    const g = this.add.graphics();
    g.fillStyle(0x10131f, 0.7).fillRect(0, 0, W, H);
    panel(g, W / 2 - 520, 330, 1040, 420);
    box.add(g);
    box.add(title(this, W / 2, 380, line, 50).setOrigin(0.5, 0));
    if (sub) box.add(text(this, W / 2, 446, sub, 32, INK).setOrigin(0.5, 0));
    this.againRows = words.map((s, i) => {
      const t = text(this, W / 2, 500 + i * 100, s, 46).setOrigin(0.5, 0);
      box.add(t);
      return t;
    });
    this.helpT.setText(`Up and down: choose    Space: go${yesFirst ? '' : '    X: no'}`);
    this.askBox = box;
    this.drawAgain();
  }
  private drawAgain(): void {
    this.againWords.forEach((s, i) => {
      this.againRows[i]!.setText(`${i === this.sel ? '▶ ' : ''}${s}`).setColor(i === this.sel ? '#b3541e' : INK);
    });
  }

  /** A mouse click on one of the two answers. */
  private selectAnswerAt(x: number, y: number): void {
    const row = this.againRows.findIndex(
      (_, i) => Math.abs(x - W / 2) < 500 && y >= 480 + i * 100 && y < 580 + i * 100,
    );
    if (row < 0) return;
    Sound.wake();
    this.sel = row;
    this.drawAgain();
    this.keysDown.add('Enter');
  }

  /** A new game takes the first empty slot; she is asked first when a game is saved, and chooses one when all are full. */
  private newGame(ask = true): void {
    if (net.on) {
      if (this.hasSave()) {
        this.ask('ask');
        return;
      }
      this.startHeroSelect(1);
      return;
    }
    if (ask && newGameAsks(this.saved())) {
      this.confirmNew();
      return;
    }
    const empty = [1, 2, 3].find((n) => !slotInfo(app.content, n) && !hasStoredCopy(n));
    if (empty) {
      this.startHeroSelect(empty);
      return;
    }
    this.mode = 'replace';
    this.slotSel = WAY_BACK;
    this.showSlots();
  }

  update(_time: number, delta: number): void {
    const dt = delta / 1000;
    this.t += dt;
    pumpUploads();
    this.hdBackdrop?.show('bd_title', W, H);
    Sound.update();
    // on an iPad the key line goes (package 67): the buttons say Go and Back; a "try again" line stays, in their words
    // (an iPad has no keys before its first tap either, when the touch buttons are not up yet)
    const touch = touchState.shown || touchState.device;
    const keyLine =
      (!touch && (!this.cover || this.mode === 'again' || this.mode === 'replace')) || this.mode === 'nogame';
    if (this.helpT.visible !== keyLine) this.helpT.setVisible(keyLine);
    this.cover?.update(dt);
    this.snow?.setTilePosition(Math.sin(this.t * 0.5) * 30, -this.t * 50);
    for (const p of this.friends) {
      p.play(Math.floor(this.t / 3) % this.friends.length === this.friends.indexOf(p) ? 'wave' : 'idle', 'down');
      p.update(dt);
    }
    const kb = this.input.keyboard!;
    const down = (...codes: number[]) => codes.some((c) => kb.addKey(c, true, false).isDown);
    const K = Phaser.Input.Keyboard.KeyCodes;
    const y = this.ry.step(
      (down(K.DOWN, K.S) ? 1 : 0) - (down(K.UP, K.W) ? 1 : 0),
      dt,
      this.cover ? takeDirection(this.keysDown, 'y') : 0,
    );
    const x = this.rx.step(
      (down(K.RIGHT, K.D) ? 1 : 0) - (down(K.LEFT, K.A) ? 1 : 0),
      dt,
      this.cover ? takeDirection(this.keysDown, 'x') : 0,
    );
    // Slot actions can finish in a touch callback between updates, including while Play opens its wait box.
    if (this.saves?.done) {
      this.saves.destroy();
      this.saves = null;
      if (this.mode === 'saves') this.enter('options', 3);
    }
    if (this.mode === 'busy') {
      if (this.waiting && takeBack(this.keysDown)) {
        Sound.sfx('tick');
        this.cancelWait();
      }
      this.keysDown.clear();
      this.typedKeys.length = 0;
      return;
    }
    if (this.mode === 'who' && this.picker?.step === 'pass') {
      // the credit is for everyone but her own entry: not on her password step (D68)
      const forHer = net.players[this.picker.sel]?.id === 'hero';
      if (this.credit && this.credit.visible === forHer) this.credit.setVisible(!forHer);
      // typing: every letter is a letter of the password (F, X, W and S too)
      this.keysDown.clear();
      for (const e of this.typedKeys.splice(0)) {
        const k = this.picker.key(e);
        if (k === 'typed') Sound.sfx('tick');
        else if (k === 'back') {
          Sound.sfx('tick');
          this.picker.backToList();
        } else if (k === 'send') {
          void this.sendPassword();
          break;
        }
      }
      return;
    }
    const act = this.keysDown.delete('Space') || this.keysDown.delete('Enter');
    const back = takeBack(this.keysDown);
    if (this.keysDown.delete('KeyF')) this.scale.toggleFullscreen();
    this.keysDown.clear();
    if (this.mode === 'who') {
      if (this.credit && !this.credit.visible) this.credit.setVisible(true);
      if (y) {
        this.picker!.move(y);
        Sound.sfx('tick');
      }
      if (act) {
        Sound.sfx('pick');
        if (this.picker!.guest) {
          const guest = new URL('play/', window.location.href);
          if (viewPreference) guest.searchParams.set('view', viewPreference);
          window.location.assign(guest);
        } else if (this.picker!.open) void this.sendPassword();
        else this.picker!.askPassword(net.players[this.picker!.sel]!.id);
      }
      return;
    }
    if (this.mode === 'nogame') {
      if (act) {
        Sound.sfx('pick');
        if (playersUnavailable()) window.location.reload();
        else this.scene.restart();
      }
      return;
    }
    if (this.mode === 'ask' || this.mode === 'carry') {
      if (act || back) {
        Sound.sfx(act ? 'pick' : 'tick');
        this.answer(act);
      }
      return;
    }
    if (this.mode === 'again') {
      if (y) {
        this.sel = 1 - this.sel;
        Sound.sfx('tick');
        this.drawAgain();
      }
      if (back && this.yesFirst) {
        // Back can be a second press meant for the box before this one. It must not sign her out by itself.
        this.sel = 1;
        Sound.sfx('tick');
        this.drawAgain();
      } else if (act || back) {
        const yes = act && this.sel === (this.yesFirst ? 0 : 1);
        Sound.sfx(act ? 'pick' : 'tick');
        this.askBox?.destroy(true);
        this.askBox = null;
        this.againThen(yes);
      }
      return;
    }
    if (this.mode === 'saves') {
      this.saves!.update({ x, y, act, back });
      return;
    }
    if (this.mode === 'replace') {
      if (y) {
        this.slotSel = (this.slotSel + y + 4) % 4;
        Sound.sfx('tick');
        this.showSlots();
      }
      if (back || act) {
        this.slotBox?.destroy(true);
        this.slotBox = null;
        const slot = replaceTarget(this.slotSel);
        if (act && slot) {
          Sound.sfx('pick');
          this.startHeroSelect(slot, true);
        } else this.enter('menu', Math.max(0, this.items.indexOf('New game')));
      }
      return;
    }
    const rows = this.rows();
    if (y) {
      this.sel = (this.sel + y + rows.length) % rows.length;
      Sound.sfx('tick');
      this.drawMenu();
    }
    if (this.mode === 'visits' || this.mode === 'places' || this.mode === 'games') {
      const arcade = this.mode === 'games';
      if (x) {
        const half = Math.ceil(rows.length / 2);
        this.sel = (this.sel + half) % rows.length;
        Sound.sfx('tick');
        this.drawMenu();
      }
      if (back || (act && this.sel === rows.length - 1))
        this.enter('menu', this.items.indexOf(arcade ? 'Mini-games' : 'Explore the island'));
      else if (act) {
        Sound.sfx('pick');
        const next = this.cover?.open(this.sel, this.mode);
        if (next) this.enter(next);
      }
      return;
    }
    if (this.mode === 'options') {
      if (x) this.change(x);
      const backRow = rows.length - 1;
      if (back || (act && this.sel === backRow)) this.enter('menu', this.items.indexOf('Options'));
      else if (act && this.sel === 3 && !net.on) {
        Sound.sfx('pick');
        this.mode = 'saves';
        this.cover?.hide();
        this.saves = new SlotsPanel(this, 20, null, null, (n) => this.playSlot(n));
      } else if (act) this.change(1);
      return;
    }
    if (!act) return;
    Sound.sfx('pick');
    const name = this.items[this.sel]!;
    if (name === 'Play' || name === 'Continue') this.play();
    else if (name === 'Explore the island' && this.cover) this.enter('visits');
    else if (name === 'Mini-games' && this.cover) this.enter('games');
    else if (name === 'New game') this.newGame();
    else if (name === 'Change player') void this.changePlayer();
    else if (name === 'Play together') {
      this.busy();
      if (this.cover) {
        void import('../three/gathering.ts').then(
          ({ Gathering }) => {
            if (this.sys.isActive()) startMeet(this, Gathering);
          },
          () => this.meadowMissing(),
        );
        return;
      }
      void loadAssetVariants();
      void Promise.all([loadLegacyObjects(this), loadItems(this), loadWorldCutouts(this, xmasNow())]).then(
        ([objects, items]) => {
          if (!this.sys.isActive()) return;
          if (objects && items) startMeet(this);
          else this.meadowMissing();
        },
      );
    } else this.enter('options');
  }
}
