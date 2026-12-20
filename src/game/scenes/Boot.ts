// Loading screen: read the art indexes, bring in the small atlases, then show the title.
import Phaser from 'phaser';
import { loadPersonal } from '../app.ts';
import { BRAND, loadIndexes, loadItems, loadTitleArt, pumpUploads } from '../assets.ts';
import { net, playersUnavailable } from '../net.ts';
import { instruments } from '../three/hud.ts';
import { threeView, visit } from '../viewMode.ts';
import { H, makeUiTextures, outlined, W } from '../ui/kit.ts';

export class Boot extends Phaser.Scene {
  private ready = false;
  private startInWorld = false;
  private star!: Phaser.GameObjects.Image;
  private readonly logo?: string;
  constructor(logo?: string) {
    super('Boot');
    this.logo = logo;
  }
  create(): void {
    if (threeView) instruments(this);
    makeUiTextures(this);
    this.cameras.main.setBackgroundColor(0x10131f);
    this.star = this.add.image(W / 2, H / 2 - 40, 'ui_starbig').setScale(2);
    const message = outlined(this, W / 2, H / 2 + 80, 'Loading...', 40).setOrigin(0.5, 0);
    if (this.logo && !visit) this.load.image('three_title', this.logo);
    this.load.svg(BRAND.key, BRAND.url, { width: BRAND.size * 2, height: BRAND.size * 2 });
    const branding = new Promise<void>((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      this.load.start();
    });
    const indexes = loadIndexes();
    const atlases = indexes.then(() => (this.logo ? true : loadTitleArt(this)));
    void Promise.all([branding, atlases, loadPersonal()]).then(async ([, ok]) => {
      if (ok && import.meta.env.MODE === 'three' && visit && !net.on && !playersUnavailable()) {
        const { openVisit } = await import('../three/visit.ts');
        if (await loadItems(this)) this.startInWorld = await openVisit(this);
      }
      if (ok) this.ready = true;
      else {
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
