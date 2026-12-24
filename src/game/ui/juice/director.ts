import type Phaser from 'phaser';
import type { Ev, Game } from '../../../core/types.ts';
import type { WorldScene } from '../../worldScene.ts';
import { createAreaBanner } from './areaBanner.ts';
import { createBagFlight } from './bagFlight.ts';
import { createHudMotion } from './hudMotion.ts';
import { createRewardUi } from './rewardUi.ts';

export interface UiMessage {
  kind: 'banner' | 'toast' | 'card';
  head: string;
  sub: string;
  item?: string | undefined;
  color: number;
}
export interface UiJuiceServices {
  scene: Phaser.Scene;
  world: WorldScene;
}
export interface UiFrame {
  game: Game;
  dt: number;
  reduced: boolean;
  hotbar: readonly { img: Phaser.GameObjects.Image; n: Phaser.GameObjects.Text; id: string; count: number }[];
  hearts: readonly Phaser.GameObjects.Image[];
  dial: Phaser.GameObjects.Image;
  hand: Phaser.GameObjects.Image;
  gemText: Phaser.GameObjects.Text;
}
export interface UiJuiceModule {
  event?(event: Ev, game: Game): void;
  banner?(message: UiMessage, box: Phaser.GameObjects.Container, width: number, height: number): void;
  areaName?(name: Phaser.GameObjects.Text, subtitle: Phaser.GameObjects.Text): void;
  update?(frame: UiFrame): void;
  destroy?(): void;
}
export class UiJuice {
  private readonly modules: UiJuiceModule[];
  private readonly frame: UiFrame;
  private destroyed = false;
  constructor(scene: Phaser.Scene, world: WorldScene, frame: UiFrame) {
    const services = { scene, world };
    this.frame = frame;
    this.modules = [
      createBagFlight(services),
      createRewardUi(services),
      createAreaBanner(services),
      createHudMotion(services),
    ];
  }
  event(event: Ev, game: Game): void {
    for (const module of this.modules) module.event?.(event, game);
  }
  banner(message: UiMessage, box: Phaser.GameObjects.Container, width: number, height: number): void {
    for (const module of this.modules) module.banner?.(message, box, width, height);
  }
  areaName(name: Phaser.GameObjects.Text, subtitle: Phaser.GameObjects.Text): void {
    for (const module of this.modules) module.areaName?.(name, subtitle);
  }
  update(game: Game, dt: number, reduced: boolean): void {
    this.frame.game = game;
    this.frame.dt = dt;
    this.frame.reduced = reduced;
    for (const module of this.modules) module.update?.(this.frame);
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const module of this.modules) module.destroy?.();
  }
}
