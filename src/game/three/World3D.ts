// The rules own time and collision. This scene routes the same commands and
// events as World to a different view, leaving the UI and save writer in charge.
import Phaser from 'phaser';
import { Chart } from './chart.ts';
import { PhotoMode, type PhotoEntry } from './photo.ts';
import type { Ev, Game } from '../../core/types.ts';
import { pumpUploads } from '../assets.ts';
import { Sound } from '../audio.ts';
import { saveNow } from '../save.ts';
import { practice, returnToTitle } from '../viewMode.ts';
import { lendThreeParts, type WorldScene } from '../worldScene.ts';
import { say } from '../../core/talk.ts';
import { Keys } from '../input.ts';
import { clickWorld, setWorldGesture } from '../touch.ts';
import { OrbitGesture, WalkingStick } from './gesture.ts';
import { FADE_PLACE, FADE_SCENE } from '../musicplayer.ts';
import { prefersLessMotion } from '../puppet.ts';
import { finish } from './rooms/finishes.ts';
import { footing, stepSound } from '../world/footing.ts';
import { bossSticker } from '../world/cues.ts';
import { type LoopView, playPlace, RuleLoop } from '../world/loop.ts';
import { Fx } from '../world/fx.ts';
import { screenFor } from './screen.ts';
import { Stage } from './stage.ts';
import { Stillness } from './stillness.ts';
import { hasSet } from '../show/album.ts';

export class World3D extends Phaser.Scene implements WorldScene {
  g!: Game;
  keys!: Keys;
  menuOpen = false;
  private readonly thumb = new WalkingStick();
  jsMs = 0;
  private view?: Stage;
  private photo?: PhotoMode;
  private requested = false;
  private readonly loop = new RuleLoop();
  private readonly still = new Stillness();
  private fresh = false;
  private strokes = 0;
  private lastStep = -1;
  private lastConfetti?: { x: number; y: number };
  private shardTick = -1;
  private lightTick = -1;
  private lightDelay = 0;
  private leaving = false;

  constructor() {
    super('World');
  }

  create(): void {
    this.keys = new Keys(this);
    this.menuOpen = false;
    Sound.init(this);
    Fx.makeTextures(this);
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
    const takeBack = lendThreeParts(this.registry, {
      photo: camera,
      bearing: this.view.rig,
      portraits: this.view.photos,
      speaker: this.view.cameo,
      figures: this.view.figures,
      chart: new Chart(),
      arcade: this.view.arcade,
    });
    this.game.events.on('three-concert-ticket', this.view.offerConcert);
    this.game.events.on(Phaser.Core.Events.PRE_RENDER, this.speaker);
    const picture = this.view.canvas;
    picture.addEventListener('sceneresize', this.still.ask);
    picture.addEventListener('webglcontextrestored', this.still.ask);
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
      takeBack();
      if (this.view) {
        this.game.events.off('three-concert-ticket', this.view.offerConcert);
        this.game.events.off(Phaser.Core.Events.PRE_RENDER, this.speaker);
      }
      picture.removeEventListener('sceneresize', this.still.ask);
      picture.removeEventListener('webglcontextrestored', this.still.ask);
      this.view?.dispose();
      this.view = undefined;
    });
  }

  // The speaker is painted over the picture of the world, so that picture must be of the same frame. The figures of a
  // menu use the same renderer: after them, too, the world is drawn again instead of trusting the browser to keep it.
  private speaker = (): void => {
    const view = this.view;
    if (!view) return;
    const touched = view.cameo.showing || view.strokes !== this.strokes;
    if (this.menuOpen && !this.photo && !this.leaving && !this.fresh && touched) this.draw(1, 0);
    view.renderSpeaker();
    this.strokes = view.strokes;
  };

  private closeCamera = (): void => {
    this.requested = false;
    if (!this.photo) return;
    this.photo.dispose();
    this.photo = undefined;
    this.input.keyboard?.resetKeys();
    this.keys.reset();
    this.game.scene.resume('UI');
    this.loop.restart();
  };
  setGame(g: Game): void {
    this.closeCamera();
    this.g = g;
    g.rt.concertEnabled = hasSet();
    this.registry.set('game', g);
    this.loop.clear();
    this.lastStep = -1;
    this.lastConfetti = undefined;
    this.shardTick = this.lightTick = -1;
    this.lightDelay = 0;
    this.view!.pointer.cancel();
    this.view!.reset();
    this.view!.photos.prefetch(g);
    if (g.rt.mini) Sound.music('mini');
    else this.music(FADE_PLACE);
    Sound.prepareArea();
    this.draw(1, 0);
  }

  private music(fade: number): void {
    playPlace(() => this.g, fade);
  }

  private brighten(): void {
    const { s } = this.g;
    Sound.sfx('glow', 0.9);
    Sound.arp('bell', [0, 4, 7, 12, 16, 19, 24], 0.1, 0.8);
    this.view!.event(this.g, { t: 'fx', id: 'light', x: s.x, y: s.y });
  }

  private handle(ev: Ev): void {
    this.still.ask();
    const { s } = this.g;
    switch (ev.t) {
      case 'sfx':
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
        break;
      case 'fx':
        if (ev.id === 'confetti') this.lastConfetti = { x: ev.x, y: ev.y };
        break;
      case 'reward':
        if (ev.kind === 'shard') this.shardTick = this.g.rt.tick;
        if (ev.kind === 'sticker' && bossSticker(this.g, ev.id)) {
          const at = this.lastConfetti ?? s;
          this.view!.event(this.g, { t: 'fx', id: 'bossburst', x: at.x, y: at.y });
          this.view!.rig.jolt(10);
          Sound.sfx('burst', 0.8);
        }
        break;
      case 'light':
        if (this.lightTick !== this.g.rt.tick) {
          this.lightTick = this.g.rt.tick;
          if (this.shardTick === this.lightTick) this.lightDelay = 1.95;
          else this.brighten();
        }
        break;
      case 'gear':
        if (ev.kind === 'shieldBack' || ev.kind === 'worn') {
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

  private readonly steps: LoopView = {
    input: (input) => {
      const g = this.g;
      if (g.rt.mini) this.view!.arcade.steer(g.rt.mini, input);
      else {
        const rig = this.view!.rig;
        // Ignore a held thumb during a pause, like a held arrow. A real
        // release, loss of focus or change of scene clears the stick.
        if (!this.menuOpen && rig.following && rig.canTurn(g)) this.thumb.apply(input);
        rig.steer(g, input);
      }
      this.view!.pointer.input(g, input);
    },
    stepped: (mini) => {
      if (!practice || !mini || this.g.rt.mini) return false;
      if (mini.st === 2 && !saveNow(this.g, true)) {
        say(this.g, ['say: Could not save your practice score.'], returnToTitle);
        return false;
      }
      this.leaving = true;
      returnToTitle();
      return true;
    },
    event: (ev) => this.handle(ev),
  };

  update(_time: number, delta: number): void {
    this.fresh = false;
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
    Sound.update(g.rt.mode, this.menuOpen, g.rt.cut);
    g.rt.paused = this.menuOpen;
    if (this.loop.holding(delta, this.menuOpen)) {
      this.draw(this.loop.share, 0);
      this.jsMs = performance.now() - start;
      return;
    }
    if (!this.loop.run(g, this.keys, this.menuOpen, delta, this.steps)) return;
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
    if (this.still.due(this.menuOpen, delta)) this.draw(g.rt.paused ? 1 : this.loop.share, dt);
    this.jsMs = performance.now() - start;
  }

  private draw(alpha: number, dt: number): void {
    this.view!.draw(this.g, alpha, dt, prefersLessMotion());
    this.fresh = true;
    // Only world markers follow the lens. The UI shows the full arrow
    // count beside the hotbar, so there is no second label at the feet.
    this.cameras.main.setZoom(this.view!.pixelHeight / 64);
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

  get stepShare(): number {
    return this.loop.share;
  }
  get stepsRun(): number {
    return this.loop.steps;
  }

  counts(): { actors: number; things: number; fx: number } {
    return this.view?.counts() ?? { actors: 0, things: 0, fx: 0 };
  }
}
