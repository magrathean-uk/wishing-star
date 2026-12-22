// Package 73b (I4): the game's usual "new" mark (the bobbing star people wear when they have something for her) over
// the Post Office door and its counter while post waits. It also keeps the December post's date fresh for the rules.
import type Phaser from 'phaser';
import { postNew } from '../../core/post.ts';
import { postNow } from '../app.ts';
import { outlined } from './kit.ts';
import type { UI } from '../scenes/UI.ts';

const T = 64;
/** Where the mark stands, by area: the Post Office's door on the island, the counter inside (tile, then lift). */
const SPOTS: Record<string, [number, number]> = { island: [93.5, 50.4], post_in: [5.5, 2.2] };

export class PostMark {
  private img: Phaser.GameObjects.Image;
  private t = 0;
  /** seconds to the next look at the date and the post */
  private next = 0;
  private label: Phaser.GameObjects.Text;
  private shown = false;
  waiting = false;

  private readonly ui: UI;

  constructor(ui: UI) {
    this.ui = ui;
    this.label = outlined(ui, 0, 0, 'New post', 28)
      .setBackgroundColor('#172530ed')
      .setPadding(42, 5, 12, 5)
      .setOrigin(0.5)
      .setVisible(false);
    this.img = ui.add.image(0, 0, 'fx_star').setVisible(false).setDisplaySize(30, 30).setTint(0xffdf64);
  }

  update(dt: number, show: boolean): void {
    const g = this.ui.g;
    this.t += dt;
    if ((this.next -= dt) <= 0 || (show && !this.shown)) {
      this.next = 2;
      postNow(g);
      this.waiting = postNew(g);
    }
    this.shown = show;
    const at = SPOTS[g.s.area];
    if (!show || !this.waiting || !at) {
      this.img.setVisible(false);
      this.label.setVisible(false);
      return;
    }
    const world = this.ui.world;
    const p =
      'following' in world && world.following
        ? world.guidePin(at[0], at[1], 0.9)
        : world.toScreen(at[0] * T, at[1] * T);
    const visible = p.x > 0 && p.x < 1920 && p.y > 32 && p.y < 1048;
    const x = Math.max(this.label.width / 2, Math.min(1920 - this.label.width / 2, p.x));
    const y = p.y + Math.sin(this.t * 5) * 4;
    this.label.setVisible(visible).setPosition(x, y);
    this.img.setVisible(visible).setPosition(x - this.label.width / 2 + 22, y);
  }
}
