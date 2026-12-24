// Loading screen: read the art indexes, bring in the small atlases, then show the title.
import Phaser from 'phaser';
import type { loadBook } from '../three/front.ts';
import { loadPersonal } from '../app.ts';
import { BRAND, loadIndexes, loadItems, loadTitleArt, pumpUploads } from '../assets.ts';
import { net, playersUnavailable } from '../net.ts';
import { picturesForCanvas } from '../picture.ts';
import { instruments } from '../three/hud.ts';
import { previewBuild, returnToTitle, threeView, visit } from '../viewMode.ts';
import { H, makeUiTextures, outlined, W } from '../ui/kit.ts';

export class Boot extends Phaser.Scene {
  private ready = false;
  private startInWorld = false;
  private star!: Phaser.GameObjects.Image;
  private readonly book?: typeof loadBook;
  constructor(book?: typeof loadBook) {
    super('Boot');
    this.book = book;
  }
  create(): void {
    picturesForCanvas('gameContext' in this.sys.renderer);
    if (threeView) instruments(this);
    makeUiTextures(this);
    this.cameras.main.setBackgroundColor(0x10131f);
    this.star = this.add.image(W / 2, H / 2 - 40, 'ui_starbig').setScale(2);
    const message = outlined(this, W / 2, H / 2 + 80, 'Loading...', 40).setOrigin(0.5, 0);
    // the page's own plain "Loading..." has done its work (index.html)
    if (typeof document !== 'undefined') document.getElementById('loading')?.remove();
    const finishBook = this.book?.(this, !visit);
    this.load.svg(BRAND.key, BRAND.url, { width: BRAND.size * 2, height: BRAND.size * 2 });
    const branding = new Promise<void>((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      this.load.start();
    });
    const atlases = finishBook ? branding.then(finishBook) : loadIndexes().then((ok) => ok && loadTitleArt(this));
    void Promise.all([branding, atlases, loadPersonal()]).then(async ([, ok]) => {
      if (import.meta.env.MODE === 'three' && visit) {
        // Never fall through to the story while using a visit's slot keys.
        let busy = false;
        try {
          if (ok && !net.on && !playersUnavailable() && (await loadItems(this))) {
            const { openVisit } = await import('../three/visit.ts');
            this.startInWorld = await openVisit(this);
            busy = !this.startInWorld;
          }
        } catch (err) {
          console.error('Visit failed to start', err);
        }
        if (this.startInWorld) this.ready = true;
        else {
          message.setText(busy ? 'This visit is open in another tab.' : 'Could not open this visit.');
          outlined(this, W / 2, H / 2 + 150, 'Tap or press Space to return to the title.', 34).setOrigin(0.5, 0);
          this.game.canvas.addEventListener('pointerup', returnToTitle, { once: true });
          this.input.keyboard?.once('keydown-SPACE', returnToTitle);
          this.input.keyboard?.once('keydown-ENTER', returnToTitle);
          this.input.keyboard?.once('keydown-ESC', returnToTitle);
          this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
            this.game.canvas.removeEventListener('pointerup', returnToTitle),
          );
        }
      } else if (ok) this.ready = true;
      else if (threeView && !previewBuild) {
        // The 3D title sheets failed after Phaser chose the scene classes.
        // Restart once with the original artwork, before opening any slot.
        const classic = new URL(location.href);
        classic.searchParams.set('view', '2d');
        location.replace(classic.href);
      } else {
        message.setText('Could not load the game. Tap anywhere or press Space to try again.');
        const retry = () => location.reload();
        this.game.canvas.addEventListener('pointerup', retry);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.canvas.removeEventListener('pointerup', retry));
        this.input.keyboard?.once('keydown-SPACE', () => location.reload());
      }
    });
  }
  update(_t: number, delta: number): void {
    pumpUploads();
    this.star.angle += delta * 0.12;
    if (this.ready) this.scene.start(this.startInWorld ? 'World' : 'Title');
  }
}
