import type Phaser from 'phaser';
import { threePart } from '../worldScene.ts';
import type { Game } from '../../core/types.ts';
import type { CameraRig } from './camera.ts';
import { touchState } from '../input.ts';
import { compassTextures } from './hud.ts';

const x = 1524,
  y = 67;

export class Compass {
  private readonly rim: Phaser.GameObjects.Image;
  private readonly north: Phaser.GameObjects.Image;
  private readonly rig: CameraRig;
  get adventure() {
    return this.rig.adventure;
  }
  constructor(scene: Phaser.Scene, rig?: CameraRig) {
    compassTextures(scene);
    this.rig = rig ?? threePart(scene.registry, 'bearing')!;
    this.rim = scene.add.image(x, y, 'island-compass').setName('compass');
    this.north = scene.add.image(x, y, 'island-north');
  }
  update(g: Game, hud: boolean) {
    const show = hud && this.rig.canTurn(g);
    this.rim.setVisible(show);
    this.north.setVisible(show);
    if (show) {
      const top = touchState.shown && touchState.lowerCompass ? 215 : y;
      this.rim.y = this.north.y = top;
      this.north.setRotation(this.rig.north);
    }
  }
  toggle(g: Game) {
    if (
      this.rig.canTurn(g) ||
      (g.rt.mode === 'play' && !g.rt.cut && !g.rt.train && !g.rt.build && !g.rt.mini && !g.rt.look)
    )
      this.rig.toggle();
  }
  turn(g: Game, by: -1 | 0 | 1) {
    if (this.rig.canTurn(g)) this.rig.turn(by);
  }
  tap(g: Game, gx: number, gy: number): boolean {
    if (!this.rim.visible || Math.abs(gy - this.rim.y) > 57 || Math.abs(gx - x) > 124) return false;
    this.turn(g, gx < x - 42 ? -1 : gx > x + 42 ? 1 : 0);
    return true;
  }
}
