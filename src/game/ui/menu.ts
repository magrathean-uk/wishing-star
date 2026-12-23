// Base for every menu: a dimmed screen, a tidy list of things to destroy on close, and keyboard helpers.
import type Phaser from 'phaser';
import type { Game } from '../../core/types.ts';
import { Sound } from '../audio.ts';
import type { Keys } from '../input.ts';
import { Repeater, touchState } from '../input.ts';
import { prefersLessMotion } from '../puppet.ts';
import type { Sample } from '../three/sample.ts';
import type { Figures } from '../three/figures.ts';
import type { UI } from '../scenes/UI.ts';
import { threeView } from '../viewMode.ts';
import { bindPage } from '../three/book.ts';
import { notePanel, panel, H, LAYER, MENU_METRICS, outlined, W } from './kit.ts';

// A closing panel remains briefly for its exit animation. A new menu clears it first.
const closingMenus = new WeakMap<UI, Menu>();

export abstract class Menu {
  done = false;
  protected ui: UI;
  protected keys: Keys;
  protected root: Phaser.GameObjects.Container;
  protected g2: Phaser.GameObjects.Graphics;
  private rx = new Repeater();
  private ry = new Repeater();
  protected t = 0;
  private closing = false;
  private preview?: Sample;
  /** the key help line at the bottom, for menus whose keys change with the page */
  protected helpT: Phaser.GameObjects.Text | null = null;

  constructor(ui: UI, help = 'Arrows: move    Space: choose    X: back') {
    closingMenus.get(ui)?.destroyRoot();
    this.ui = ui;
    this.keys = ui.keys;
    this.root = ui.add.container(0, 0).setDepth(LAYER.menu);
    this.root.once('destroy', () => {
      if (closingMenus.get(ui) === this) closingMenus.delete(ui);
    });
    if (!prefersLessMotion()) {
      this.root.setPosition(W * 0.03, H * 0.03).setScale(0.94);
      // The panel includes the full-screen shade. Overshooting crops its edges.
      ui.tweens.add({ targets: this.root, x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 160, ease: 'Cubic.easeOut' });
    }
    const dim = ui.add.rectangle(0, 0, W, H, 0x10131f, 0.62).setOrigin(0, 0);
    this.g2 = ui.add.graphics();
    this.root.add([dim, this.g2]);
    if (help) {
      this.helpT = outlined(ui, W / 2, H - 62, help, MENU_METRICS.helpSize).setOrigin(0.5, 0);
      // on an iPad the keys line names keys she does not have: the buttons say Pick and Back instead (package 65)
      if (touchState.shown) this.helpT.setVisible(false);
      this.root.add(this.helpT);
    }
  }
  /**
   * Touch (package 65): a menu may answer a tap in its own panel coordinates and return true. Without
   * it, src/game/touch.ts moves to the row or cell under the finger with the arrow keys and picks it with Space, and
   * a tap outside the menu's panels is X.
   */
  tap?(x: number, y: number): boolean;
  tapAtScreen(x: number, y: number): boolean {
    const panel = this.root;
    const px = (x - panel.x) / panel.scaleX,
      py = (y - panel.y) / panel.scaleY;
    return this.preview?.tap(px, py) || !!this.tap?.(px, py);
  }
  get g(): Game {
    return this.ui.g;
  }
  /** For pages which stay up for the life of this menu. */
  protected menuPage(x: number, y: number, w: number, h: number): void {
    if (!threeView || !this.ui.textures.exists('three-paper')) {
      panel(this.g2, x, y, w, h);
      return;
    }
    notePanel(this.g2, x, y, w, h);
    bindPage(this.g2, x, y, w, h);
  }
  /** A press on a sample turns it for a closer look. Never buy or sell on that press. */
  protected sample(id: string | undefined, dt: number, space: number): void {
    if (!threeView) return;
    if (!this.preview) {
      const figures = this.ui.registry.get('three-figures') as Figures | undefined;
      if (!figures || !id) return;
      this.preview = figures.sample(this.ui, W - space / 2, Math.min(318, space - 20));
      this.add(this.preview.sprite);
    }
    this.preview.update(id, dt);
  }
  protected add<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.root.add(o);
    return o;
  }
  /** One move per press, then a slow repeat while held: -1, 0 or 1 on each axis. */
  protected nav(dt: number): { x: number; y: number } {
    // A tap shorter than a frame is never seen as held, in either view.
    const x = this.rx.step(this.keys.rawX(), dt, this.keys.menuTap('x'));
    const y = this.ry.step(this.keys.rawY(), dt, this.keys.menuTap('y'));
    if (x || y) Sound.sfx('tick');
    return { x, y };
  }
  /** Touch (package 67): a tap that picks the chosen thing; the next act() answers it once, as Space would. */
  protected tapPick = false;
  protected act(): boolean {
    const t = this.tapPick;
    this.tapPick = false;
    return this.keys.menuAct() || t;
  }
  protected back(): boolean {
    return this.keys.menuBack();
  }
  abstract update(dt: number): void;
  private destroyRoot(): void {
    this.ui.tweens.killTweensOf(this.root);
    this.root.destroy(true);
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.preview?.destroy();
    this.ui.tweens.killTweensOf(this.root);
    if (prefersLessMotion()) {
      this.destroyRoot();
      return;
    }
    closingMenus.set(this.ui, this);
    this.ui.tweens.add({
      targets: this.root,
      x: W * 0.03,
      y: H * 0.03,
      scaleX: 0.94,
      scaleY: 0.94,
      alpha: 0,
      duration: 110,
      ease: 'Sine.easeIn',
      onComplete: () => this.destroyRoot(),
    });
  }
}
export type Overlay = Menu;
/** Touch: is (x, y) inside this box, grown by `pad` on every side. */
export const within = (x: number, y: number, bx: number, by: number, bw: number, bh: number, pad = 0): boolean =>
  x >= bx - pad && x <= bx + bw + pad && y >= by - pad && y <= by + bh + pad;
