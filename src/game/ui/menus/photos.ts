// Browse a pose or a saved picture with the same arrows. Only the middle button changes the save.
import type { PhotoScene, ScenicSpot } from '../../../core/types.ts';
import { PHOTO_SCENES, photoCompanions, scenicSpot } from '../../../core/photos.ts';
import { charName } from '../../../core/talk.ts';
import { PHOTO_SCENERY } from '../../photoScenes.ts';
import { PhotoPrint } from '../photoPrint.ts';
import type { UI } from '../../scenes/UI.ts';
import { GOLD, panel, SOFT, text, title, W } from '../kit.ts';
import { Menu, within } from '../menu.ts';
import { register } from '../registry.ts';

interface Choice {
  scene: PhotoScene;
  cast: string[];
}

export class CottagePhotoMenu extends Menu {
  private choices: Choice[];
  private index = 0;
  private spot?: ScenicSpot;
  private print?: PhotoPrint;
  private caption;
  private action;
  private note;

  constructor(ui: UI, spot?: ScenicSpot) {
    super(ui, 'Left or right: browse    Space: choose    X: back');
    this.spot = spot;
    const photos = this.g.s.photos;
    if (spot) {
      const hero = this.g.s.hero;
      this.choices = photoCompanions(this.g).map((friend) => ({ scene: spot, cast: [hero, friend] }));
      this.choices.push({ scene: spot, cast: [hero] });
    } else {
      this.choices = PHOTO_SCENES.flatMap((scene) => {
        const cast = photos.pictures[scene];
        return cast ? [{ scene, cast }] : [];
      });
      this.index = this.choices.findIndex((p) => p.scene === photos.hung);
    }
    this.add(title(ui, W / 2, 108, spot ? PHOTO_SCENERY[spot].title : 'Your cottage frame', 54).setOrigin(0.5));
    this.caption = this.add(title(ui, W / 2, 706, '', 48).setOrigin(0.5));
    this.note = this.add(text(ui, W / 2, 772, '', 34, SOFT).setOrigin(0.5));
    this.action = this.add(title(ui, W / 2, 885, '', 40).setOrigin(0.5));
    if (this.choices.length > 1) {
      this.add(title(ui, 438, 885, '‹', 60).setOrigin(0.5));
      this.add(title(ui, 1482, 885, '›', 60).setOrigin(0.5));
    }
    this.draw();
  }

  private draw(): void {
    const { scene, cast } = this.choices[this.index]!;
    const scenery = PHOTO_SCENERY[scene];
    const g = this.g2;
    g.clear();
    this.menuPage(218, 46, 1484, 926);
    panel(g, 458, 152, 1004, 524, 0xfff9e5, 0xa26a39, 12);
    this.print?.destroy();
    this.print = new PhotoPrint(this.ui, scene, cast, 480, 174, 960);
    this.add(this.print.root);
    const companion = cast[1];
    const hung = this.g.s.photos.hung === scene;
    let caption = scenery.title;
    if (this.spot) {
      if (companion === 'wolf' || companion === 'cat') caption = companion === 'wolf' ? 'Wolf and me' : 'Cat and me';
      else caption = companion ? 'With ' + charName(this.g, companion) : 'Just me';
    }
    this.caption.setText(caption);
    this.note.setText(
      this.spot
        ? this.g.s.photos.pictures[scene]
          ? 'A new pose replaces your picture here.'
          : 'Keep this pose for your cottage.'
        : this.choices.length === 1
          ? 'Try a pose at the Sandy Bay jetty.'
          : hung
            ? 'Hanging in your cottage'
            : 'Choose this picture for your wall.',
    );
    this.action.setText(this.spot ? 'Take photo' : hung ? 'Done' : 'Hang picture');
    panel(g, 650, 834, 620, 102, 0xffecae, GOLD);
    if (this.choices.length > 1) {
      panel(g, 348, 834, 180, 102);
      panel(g, 1392, 834, 180, 102);
    }
  }

  private browse(by: number): void {
    if (this.choices.length < 2) return;
    this.index = (this.index + by + this.choices.length) % this.choices.length;
    this.draw();
  }

  tap(x: number, y: number): boolean {
    if (within(x, y, 650, 834, 620, 102)) this.tapPick = true;
    else if (within(x, y, 348, 834, 180, 102)) this.browse(-1);
    else if (within(x, y, 1392, 834, 180, 102)) this.browse(1);
    else if (!within(x, y, 218, 46, 1484, 926)) this.done = true;
    return true;
  }

  update(dt: number): void {
    if (this.back()) {
      this.done = true;
      return;
    }
    const nav = this.nav(dt);
    if (nav.x) this.browse(nav.x);
    this.print?.update(dt);
    if (!this.act()) return;
    const { scene, cast } = this.choices[this.index]!;
    if (this.spot) this.keys.send({ c: 'capturePhoto', spot: this.spot, companion: cast[1] });
    else if (scene !== this.g.s.photos.hung) this.keys.send({ c: 'hangPhoto', scene });
    this.done = true;
  }

  close(): void {
    this.print?.destroy();
    super.close();
  }
}

register('scenicPhoto', (ui, id) => (scenicSpot(id) ? new CottagePhotoMenu(ui, id) : null));
register('cottageFrame', (ui) => new CottagePhotoMenu(ui));
