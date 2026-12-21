// The rules own time and collision. This scene routes the same commands and
// events as World to a different view, leaving the UI and save writer in charge.
import Phaser from 'phaser';
import { Chart } from './chart.ts';
import { PhotoMode, type PhotoEntry } from './photo.ts';
import { isNight } from '../../core/cond.ts';
import { step } from '../../core/step.ts';
import type { Ev, Game } from '../../core/types.ts';
import { pumpUploads } from '../assets.ts';
import { Sound } from '../audio.ts';
import { saveNow } from '../save.ts';
import { practice, returnToTitle } from '../viewMode.ts';
import { say } from '../../core/talk.ts';
import { Keys } from '../input.ts';
import { clickWorld, setWorldGesture } from '../touch.ts';
import { OrbitGesture, WalkingStick } from './gesture.ts';
import { hasTune } from '../music.ts';
import { FADE_PLACE, FADE_SCENE } from '../musicplayer.ts';
import { prefersLessMotion } from '../puppet.ts';
import { finish } from './rooms/finishes.ts';
import { footing, stepSound } from '../world/footing.ts';
import { bossSticker, CoinRun, impactMs, swingPush } from '../world/cues.ts';
import { Fx, Quiver } from '../world/fx.ts';
import { screenFor } from './screen.ts';
import { Stage } from './stage.ts';

const STEP = 1000 / 60;

export class World3D extends Phaser.Scene {
  g!: Game;
  keys!: Keys;
  menuOpen = false;
  private readonly thumb = new WalkingStick();
  jsMs = 0;
  stepsRun = 0;
  private view?: Stage;
  private photo?: PhotoMode;
  private requested = false;
  private acc = 0;
  private lastStep = -1;
  private readonly coins = new CoinRun();
  private stopMs = 0;
  private lastConfetti?: { x: number; y: number };
  private quiver!: Quiver;
  private shardTick = -1;
  private lightTick = -1;
  private lightDelay = 0;
  private leaving = false;
  private lastSound = '';

  constructor() {
    super('World');
  }

  create(): void {
    this.keys = new Keys(this);
    this.menuOpen = false;
    Sound.init(this);
    Fx.makeTextures(this);
    this.quiver = new Quiver(this);
    this.view = new Stage(screenFor(this.game));
    this.view.rocketSound = (rise, hue) => {
      const pan = hue === 0 ? -0.35 : hue === 2 ? 0.31 : 0;
      if (rise) Sound.sfx('whoosh', 0.45, pan, 1.14 + hue * 0.15);
      else {
        Sound.sfx('boom', 0.44, pan, 1.3 + hue * 0.09);
        Sound.sfx('twinkle', 0.63, pan, 0.86 + hue * 0.11);
      }
    };
    const camera: PhotoEntry = { request: () => (this.requested = true) };
    this.registry.set('three-photo', camera);
    this.registry.set('three-bearing', this.view.rig);
    this.registry.set('three-portraits', this.view.photos);
    this.registry.set('three-speaker', this.view.cameo);
    this.registry.set('three-figures', this.view.figures);
    this.registry.set('three-chart', new Chart());
    this.registry.set('three-arcade', this.view.arcade);
    this.game.events.on(Phaser.Core.Events.PRE_RENDER, this.view.renderSpeaker);
    this.setGame(this.registry.get('game') as Game);
    if (!this.scene.isActive('UI')) this.scene.launch('UI');
    const wake = () => Sound.wake();
    let mouse: { id: number; gesture: OrbitGesture; down: PointerEvent } | null = null;
    let orbitX = 0,
      orbitY = 0;
    const enabled = () =>
      !!this.view?.rig.following && !this.photo && !this.leaving && !this.menuOpen && this.view.rig.canTurn(this.g);
    const orbit = (dx: number, dy: number) => {
      orbitX += dx;
      orbitY += dy;
    };
    setWorldGesture({
      enabled,
      orbit,
      thumb: this.thumb,
      cancel: () => {
        orbitX = orbitY = 0;
      },
      tap: (x, y) => this.view!.click(this.g, x, y),
    });
    const click = (event: PointerEvent) => {
      if (this.photo || this.leaving || !this.view || event.pointerType !== 'mouse') return;
      this.view.pointer.cancel();
      // Leave edge HUD and all authored activity controls on their existing path.
      const r = this.game.canvas.getBoundingClientRect();
      const y = (event.clientY - r.top) / r.height;
      if (enabled() && event.button === 0 && event.isPrimary && y > 0.14 && y < 0.86) {
        mouse = { id: event.pointerId, gesture: new OrbitGesture(event.clientX, event.clientY), down: event };
        this.game.canvas.setPointerCapture(event.pointerId);
      } else clickWorld(event, (x, y) => this.view!.click(this.g, x, y));
    };
    const move = (event: PointerEvent) => {
      if (!mouse || mouse.id !== event.pointerId) return;
      if (!enabled()) {
        mouse = null;
        return;
      }
      const delta = mouse.gesture.move(event.clientX, event.clientY);
      if (delta) orbit(...delta);
    };
    const end = (event: PointerEvent) => {
      if (!mouse || mouse.id !== event.pointerId) return;
      const current = mouse;
      mouse = null;
      if (event.type !== 'pointerup') orbitX = orbitY = 0;
      if (event.type === 'pointerup' && enabled() && current.gesture.end(event.clientX, event.clientY))
        clickWorld(current.down, (x, y) => this.view!.click(this.g, x, y));
    };
    const stop = () => {
      mouse = null;
      orbitX = orbitY = 0;
      this.thumb.clear();
      this.view?.pointer.cancel();
    };
    const flushOrbit = () => {
      if (enabled() && (orbitX || orbitY)) this.view!.rig.orbit(orbitX, orbitY);
      orbitX = orbitY = 0;
    };
    this.game.events.on(Phaser.Core.Events.PRE_STEP, flushOrbit);
    this.game.canvas.addEventListener('pointerdown', click);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    this.game.canvas.addEventListener('lostpointercapture', end);
    window.addEventListener('blur', stop);
    this.input.keyboard?.on('keydown', wake);
    this.events.once('shutdown', () => {
      setWorldGesture(null);
      this.game.events.off(Phaser.Core.Events.PRE_STEP, flushOrbit);
      this.game.canvas.removeEventListener('pointerdown', click);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      this.game.canvas.removeEventListener('lostpointercapture', end);
      window.removeEventListener('blur', stop);
      this.input.keyboard?.off('keydown', wake);
      this.closeCamera();
      this.registry.remove('three-photo');
      this.registry.remove('three-bearing');
      this.registry.remove('three-portraits');
      this.registry.remove('three-speaker');
      this.registry.remove('three-figures');
      this.registry.remove('three-chart');
      this.registry.remove('three-arcade');
      if (this.view) this.game.events.off(Phaser.Core.Events.PRE_RENDER, this.view.renderSpeaker);
      this.view?.dispose();
      this.view = undefined;
    });
  }

  private closeCamera = (): void => {
    this.requested = false;
    if (!this.photo) return;
    this.photo.dispose();
    this.photo = undefined;
    this.input.keyboard?.resetKeys();
    this.keys.reset();
    this.game.scene.resume('UI');
    this.acc = 0;
  };
  setGame(g: Game): void {
    this.closeCamera();
    this.g = g;
    this.registry.set('game', g);
    this.acc = 0;
    this.lastStep = -1;
    this.stopMs = 0;
    this.lastConfetti = undefined;
    this.shardTick = this.lightTick = -1;
    this.lightDelay = 0;
    this.view!.pointer.cancel();
    this.view!.reset();
    if (g.rt.mini) Sound.music('mini');
    else this.music(FADE_PLACE);
    Sound.prepareArea();
    this.draw(1, 0);
  }

  private music(fade: number): void {
    Sound.snowy(() => this.g.s.xmas && !this.g.c.areas[this.g.s.area]!.indoor);
    Sound.place(() => {
      const { s, c } = this.g;
      const area = c.areas[s.area]!;
      if (area.music && s.area !== 'island') return area.music;
      const region = Object.values(c.regions).find(
        (r) => r.code === area.region[Math.floor(s.y)]?.charAt(Math.floor(s.x)),
      );
      const id = region?.music ?? 'home';
      return isNight(this.g) && hasTune(id + '_night') ? id + '_night' : id;
    }, fade);
  }

  private brighten(): void {
    const { s } = this.g;
    Sound.sfx('glow', 0.9);
    Sound.arp('bell', [0, 4, 7, 12, 16, 19, 24], 0.1, 0.8);
    this.view!.event(this.g, { t: 'fx', id: 'light', x: s.x, y: s.y });
  }

  private handle(ev: Ev): void {
    const { s, c } = this.g;
    this.coins.collect(ev);
    this.stopMs = Math.max(this.stopMs, impactMs(this.g, ev));
    switch (ev.t) {
      case 'sfx': {
        if (ev.id === 'coin') break;
        if (ev.id.startsWith('push')) {
          swingPush(Sound, ev.id);
          break;
        }
        this.lastSound = ev.id;
        const dx = (ev.x ?? s.x) - s.x;
        const dy = (ev.y ?? s.y) - s.y;
        if (
          ev.id === 'cast' ||
          ev.id === 'night' ||
          ev.id === 'dusk' ||
          ev.id === 'dawn' ||
          ev.id === 'morning' ||
          ev.id === 'lullaby'
        ) {
          const id = ev.id === 'lullaby' ? 'zzz' : ev.id === 'dusk' ? 'night' : ev.id === 'morning' ? 'dawn' : ev.id;
          this.view!.event(this.g, { t: 'fx', id, x: s.x, y: s.y });
        }
        const volume = Math.max(0, 1 - Math.hypot(dx, dy) / 16);
        if (volume > 0.02) Sound.sfx(ev.id, volume, Phaser.Math.Clamp(dx / 12, -1, 1));
        break;
      }
      case 'fx':
        if (ev.id === 'confetti') this.lastConfetti = { x: ev.x, y: ev.y };
        else if (ev.id === 'ripple' && this.lastSound !== 'plop') Sound.sfx('plop', 0.4, 0, 1.3);
        else if (ev.id === 'giveitem') Sound.sfx('give', 0.8);
        else if (ev.id === 'shootingstar') Sound.sfx('twinkle', 0.7);
        else if (ev.id === 'dizzy') Sound.sfx('dizzy', 0.9);
        else if (ev.id === 'thump') Sound.sfx('thump', 0.9);
        else if (ev.id === 'hopmark') Sound.sfx('windup', 0.6);
        break;
      case 'place':
        if (Object.hasOwn(c.regions, ev.id)) Sound.cue('place');
        break;
      case 'reward':
        if (ev.kind === 'shard') this.shardTick = this.g.rt.tick;
        if (ev.kind === 'sticker' && bossSticker(this.g, ev.id)) {
          const at = this.lastConfetti ?? s;
          this.view!.event(this.g, { t: 'fx', id: 'bossburst', x: at.x, y: at.y });
          this.view!.rig.jolt(10);
          Sound.sfx('burst', 0.8);
        }
        Sound.cue(ev.kind);
        break;
      case 'light':
        if (this.lightTick !== this.g.rt.tick) {
          this.lightTick = this.g.rt.tick;
          if (this.shardTick === this.lightTick) this.lightDelay = 1.95;
          else this.brighten();
        }
        break;
      case 'gear':
        if (ev.kind === 'shieldHurt') Sound.sfx('shield', 0.7);
        else if (ev.kind === 'shieldBack' || ev.kind === 'worn') {
          this.view!.event(this.g, { t: 'fx', id: 'sparkle', x: s.x, y: s.y, n: 3 });
        }
        break;
      case 'music':
        if (ev.id) Sound.music(ev.id);
        else this.music(FADE_SCENE);
        break;
      case 'area':
        this.music(FADE_PLACE);
        Sound.prepareArea();
        break;
      case 'flash':
        if (!prefersLessMotion()) this.cameras.main.flash(180, 255, 250, 220);
        break;
    }
    this.view!.event(this.g, ev);
    this.events.emit('ev', ev);
  }

  update(_time: number, delta: number): void {
    if (this.leaving) return;
    if (this.requested) {
      this.requested = false;
      if (
        !this.photo &&
        !this.menuOpen &&
        this.view &&
        this.g.rt.mode === 'play' &&
        !this.g.rt.cut &&
        !this.g.rt.look &&
        !this.g.rt.talk
      ) {
        this.view.pointer.cancel();
        this.game.events.emit('three-photo-open');
        this.input.keyboard?.resetKeys();
        this.keys.reset();
        this.game.scene.pause('UI');
        Sound.update(this.g.rt.mode, true);
        this.quiver.draw(this.g, 0, 0, true, 0);
        this.photo = new PhotoMode(this.view, this.g, this.game.canvas, this.closeCamera);
      }
    }
    if (this.photo) {
      this.photo.update(delta / 1000);
      return;
    }
    const start = performance.now();
    const g = this.g;
    pumpUploads();
    Sound.update(g.rt.mode, this.menuOpen);
    this.stepsRun = 0;
    g.rt.paused = this.menuOpen;
    if (this.stopMs > 0 && !this.menuOpen) {
      this.stopMs -= Math.min(delta, 100);
      this.draw(Math.min(1, this.acc / STEP), 0);
      this.jsMs = performance.now() - start;
      return;
    }
    this.acc += Math.min(delta, 100);
    while (this.acc >= STEP && this.stepsRun < 5) {
      const lastGame = g.rt.mini;
      const input = this.keys.next(this.menuOpen);
      // A tap can begin and end between simulation steps. These three
      // activities use discrete choices, squares and lanes. Consume taps
      // on the instruction card too, so a stale press cannot move a choice.
      if (
        !this.menuOpen &&
        lastGame &&
        (lastGame.game === 'quiz' || lastGame.game === 'hide' || lastGame.game === 'minecart')
      ) {
        const x = this.keys.menuTap('x');
        const y = this.keys.menuTap('y');
        if (lastGame.st === 1) {
          input.mx ||= x;
          if (lastGame.game === 'hide') input.my ||= y;
        }
      }
      if (lastGame) this.view!.arcade.steer(lastGame, input);
      else {
        const rig = this.view!.rig;
        // Ignore a held thumb during a pause, like a held arrow. A real
        // release, loss of focus or change of scene clears the stick.
        if (!this.menuOpen && rig.following && rig.canTurn(g)) this.thumb.apply(input);
        rig.steer(g, input);
      }
      this.view!.pointer.input(g, input);
      step(g, input);
      if (practice && lastGame && !g.rt.mini) {
        if (lastGame.st === 2 && !saveNow(g, true)) {
          say(g, ['say: Could not save your practice score.'], returnToTitle);
        } else {
          this.leaving = true;
          returnToTitle();
          return;
        }
      }
      this.lastSound = '';
      for (const ev of g.ev) this.handle(ev);
      if (g.ev.length) this.coins.flush(Sound);
      g.ev.length = 0;
      this.acc -= STEP;
      this.stepsRun++;
    }
    if (this.stepsRun === 5) this.acc = 0;
    const dt = this.menuOpen ? 0 : Math.min(delta, 100) / 1000;
    if (this.lightDelay > 0 && (this.lightDelay -= dt) <= 0) this.brighten();
    const stride = Math.floor(g.rt.ct * 4.8);
    if (!this.menuOpen && g.rt.mode === 'play' && g.rt.clip === 'walk' && stride !== this.lastStep) {
      const { s } = g,
        area = g.c.areas[s.area]!;
      const surface = footing(g.rt.under, s.xmas && !area.indoor);
      const floor = area.indoor && g.rt.under === 'f' ? finish(s.area).floor : undefined;
      const carpet = s.placed.some((p) => {
        if (p.area !== s.area || s.x < p.x || s.y < p.y) return false;
        if (p.item.startsWith('carpet_')) return s.x < p.x + 1 && s.y < p.y + 1;
        return (p.item === 'rug' || p.item.endsWith('_rug')) && s.x < p.x + 2 && s.y < p.y + 2;
      });
      const step = stepSound(g.rt.under, floor && floor.style !== 'boards' ? 'stone' : surface, carpet);
      Sound.sfx(step, stride % 2 ? 0.68 : 0.58, stride % 2 ? 0.055 : -0.055, stride % 2 ? 1.04 : 0.97);
      if (!carpet && surface !== 'stone' && surface !== 'wood') {
        this.view!.event(g, { t: 'fx', id: 'footstep', x: s.x, y: s.y, item: surface });
      }
    }
    this.lastStep = g.rt.clip === 'walk' ? stride : -1;
    this.draw(g.rt.paused ? 1 : this.acc / STEP, dt);
    this.jsMs = performance.now() - start;
  }

  private draw(alpha: number, dt: number): void {
    this.view!.draw(this.g, alpha, dt, prefersLessMotion());
    // HUD marker heights use this zoom. Their XY always uses project().
    const zoom = this.view!.pixelHeight / 64;
    this.cameras.main.setZoom(zoom);
    const { rt } = this.g;
    const feet = this.view!.heroFeet();
    // The HUD shares the 1920 x 1080 screen. Undo the World camera's
    // zoom on the projected coordinate before it draws the arrow counter.
    this.quiver.draw(
      this.g,
      960 + (feet.x - 960) / zoom,
      540 + (feet.y - 540) / zoom,
      !!(rt.cut?.backdrop || rt.look || rt.mini),
      dt,
    );
  }

  get bossPin() {
    return this.view?.bossPin(this.g) ?? null;
  }
  toScreen(x: number, y: number, rise = 0): { x: number; y: number } {
    return this.view!.project(x / 64, y / 64, rise);
  }
  get following() {
    return this.view?.rig.following ?? false;
  }
  guidePin(x: number, z: number, rise: number) {
    return this.view!.guidePin(x, z, rise);
  }
  edgePoint(x: number, z: number) {
    return this.view!.rig.edge(x, z);
  }

  counts(): { actors: number; things: number; fx: number } {
    return this.view?.counts() ?? { actors: 0, things: 0, fx: 0 };
  }
}
