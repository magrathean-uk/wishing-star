import type Phaser from 'phaser';
import type { Dir, Ev, Game } from '../../../core/types.ts';
import type { Puppet } from '../../puppet.ts';
import type { Fx } from '../fx.ts';
import type { Sky } from '../sky.ts';
import { createCave } from './cave.ts';
import { createFields } from './fields.ts';
import { createLights } from './lights.ts';
import { AmbientPool } from './pool.ts';
import { createPrints } from './prints.ts';
import { createShafts } from './shafts.ts';
import { createSkyline } from './skyline.ts';
import { createWaterLife } from './waterLife.ts';
import { createWeather } from './weather.ts';
import { createLoot } from '../juice/loot.ts';
import { createMining } from '../juice/mining.ts';
import { createMobs } from '../juice/mobs.ts';
import { createQuest } from '../juice/quest.ts';

export type AmbientTier = 'full' | 'still';
export interface AmbientContext {
  game: Game;
  camera: Phaser.Cameras.Scene2D.Camera;
  dt: number;
  frameMs: number;
  level: number;
  indoor: boolean;
  dark: boolean;
  region: string;
  stage: boolean;
  heroX: number;
  heroY: number;
  xmas: boolean;
  tier: AmbientTier;
  density: number;
  wind: number;
}
export interface AmbientServices {
  scene: Phaser.Scene;
  fx: Fx;
  sky: Sky;
  actor: (id: number) => Puppet | undefined;
  pool: (capacity: number) => AmbientPool;
}
export interface AmbientModule {
  enter?(game: Game): void;
  event?(event: Ev, game: Game): void;
  step?(x: number, y: number, surface: string, direction: Dir, game: Game): void;
  update?(context: AmbientContext): void;
  cameraNudge?(out: { x: number; y: number }, dt: number): void;
  destroy?(): void;
}

/** Hysteresis uses elapsed frame time, and ignores paused or stalled frames. */
export class AmbientGovernor {
  density = 1;
  private slow = 0;
  private fast = 0;
  private windowTime = 0;
  private windowFrames = 0;
  private windowMs = 0;
  sample(frameMs: number, dt: number): void {
    if (dt <= 0 || !Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return;
    this.windowTime += dt;
    this.windowMs += frameMs;
    this.windowFrames++;
    if (this.windowTime < 0.5) return;
    const average = this.windowMs / this.windowFrames;
    const elapsed = this.windowTime;
    this.windowTime = 0;
    this.windowMs = 0;
    this.windowFrames = 0;
    if (average > 18) {
      this.slow += elapsed;
      this.fast = 0;
      if (this.slow >= 2) {
        this.density = Math.max(0.25, this.density / 2);
        this.slow = 0;
      }
    } else if (average < 16.9) {
      this.fast += elapsed;
      this.slow = 0;
      if (this.fast >= 10) {
        this.density = Math.min(1, this.density * 2);
        this.fast = 0;
      }
    } else {
      this.fast = 0;
      this.slow = 0;
    }
  }
  reset(): void {
    this.density = 1;
    this.fast = 0;
    this.slow = 0;
    this.windowTime = 0;
    this.windowMs = 0;
    this.windowFrames = 0;
  }
}

/** Coordinates area effects without changing the rules or allocating each frame. */
export class AmbientDirector {
  private readonly governor = new AmbientGovernor();
  private readonly pools: AmbientPool[] = [];
  private live = 0;
  private liveLimit = 120;
  private readonly modules: AmbientModule[];
  private readonly nudge = { x: 0, y: 0 };
  private clock = 0;
  private destroyed = false;
  readonly context: AmbientContext;

  constructor(scene: Phaser.Scene, fx: Fx, sky: Sky, actor: (id: number) => Puppet | undefined, game: Game) {
    const services: AmbientServices = {
      scene,
      fx,
      sky,
      actor,
      pool: (capacity) => {
        const pool = new AmbientPool(scene, capacity, () => {
          if (this.live >= this.liveLimit) return false;
          this.live++;
          return true;
        });
        this.pools.push(pool);
        return pool;
      },
    };
    this.modules = [
      createLights(services),
      createCave(services),
      createFields(services),
      createWeather(services),
      createSkyline(services),
      createShafts(services),
      createWaterLife(services),
      createPrints(services),
      createLoot(services),
      createMining(services),
      createMobs(services),
      createQuest(services),
    ];
    this.context = {
      game,
      camera: scene.cameras.main,
      dt: 0,
      frameMs: 0,
      level: 0,
      indoor: false,
      dark: false,
      region: '',
      stage: false,
      heroX: 0,
      heroY: 0,
      xmas: false,
      tier: 'full',
      density: 1,
      wind: 0,
    };
  }
  get density(): number {
    return this.governor.density;
  }
  enter(game: Game): void {
    this.context.game = game;
    for (const module of this.modules) module.enter?.(game);
  }
  event(event: Ev, game: Game): void {
    for (const module of this.modules) module.event?.(event, game);
  }
  step(x: number, y: number, surface: string, direction: Dir, game: Game): void {
    for (const module of this.modules) module.step?.(x, y, surface, direction, game);
  }
  /**
   * Reveal the world after the first load. Area changes never raise the cover (no dark flash), so this is a no-op
   * for them; it only finishes fading a cover that is already up.
   */
  transition(fade: Phaser.GameObjects.Rectangle): void {
    if (fade.alpha <= 0) return;
    fade.scene.tweens.killTweensOf(fade);
    fade.scene.tweens.add({ targets: fade, alpha: 0, duration: 320 });
  }
  cameraNudge(dt: number, reduced: boolean): { x: number; y: number } {
    this.nudge.x = 0;
    this.nudge.y = 0;
    if (dt > 0 && !reduced) for (const module of this.modules) module.cameraNudge?.(this.nudge, dt);
    return this.nudge;
  }
  update(
    dt: number,
    frameMs: number,
    level: number,
    stage: boolean,
    heroX: number,
    heroY: number,
    reduced: boolean,
  ): void {
    const c = this.context;
    const game = c.game;
    const area = game.c.areas[game.s.area]!;
    this.governor.sample(frameMs, dt);
    if (dt > 0) this.clock += dt;
    c.dt = dt;
    c.frameMs = frameMs;
    c.level = level;
    c.indoor = !!area.indoor;
    c.dark = !!area.dark;
    c.region = area.region[Math.floor(game.s.y)]?.charAt(Math.floor(game.s.x)) ?? ' ';
    c.stage = stage;
    c.heroX = heroX;
    c.heroY = heroY;
    c.xmas = game.s.xmas;
    c.tier = reduced ? 'still' : 'full';
    c.density = this.governor.density;
    c.wind = Math.sin(this.clock * 0.13) * 0.65 + Math.sin(this.clock * 0.047) * 0.35;
    this.live = 0;
    this.liveLimit = reduced ? 16 : 120;
    for (const pool of this.pools) pool.begin();
    for (const module of this.modules) module.update?.(c);
    for (const pool of this.pools) pool.end();
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const module of this.modules) module.destroy?.();
    for (const pool of this.pools) pool.destroy();
    this.governor.reset();
  }
}
