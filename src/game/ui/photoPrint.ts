// The live pose, the print in the cottage and the finale use the same saved cast and staging.
import type Phaser from 'phaser';
import { threeView } from '../viewMode.ts';
import type { Portraits } from '../three/portraits.ts';
import type { PhotoScene } from '../../core/types.ts';
import { frameFor, loadUiFrame } from '../assets.ts';
import { PHOTO_SCENERY } from '../photoScenes.ts';
import { Puppet } from '../puppet.ts';
import type { UI } from '../scenes/UI.ts';
import { stageArtId } from '../stageArt.ts';
import { icon } from './kit.ts';

const WIDTH = 1080;
const HEIGHT = 540;
let count = 0;

export class PhotoPrint {
  readonly root: Phaser.GameObjects.Container;
  private figures: Puppet[] = [];
  private removePrint?: () => void;

  constructor(ui: UI, scene: PhotoScene, cast: readonly string[], x: number, y: number, width: number) {
    this.root = ui.add.container(x, y).setScale(width / WIDTH);
    const studio = threeView ? (ui.registry?.get('three-portraits') as Portraits | undefined) : undefined;
    if (studio) {
      const key = 'three_print_' + ++count;
      const canvas = ui.textures.createCanvas(key, WIDTH, HEIGHT);
      if (canvas) {
        canvas.context.drawImage(studio.capture(ui.g, scene, cast), 0, 0);
        canvas.refresh();
        this.root.add(ui.add.image(0, 0, key).setOrigin(0));
        this.removePrint = () => ui.textures.remove(key);
        return;
      }
    }
    const scenery = PHOTO_SCENERY[scene];
    if (scenery.backdrop) {
      this.root.add(ui.add.rectangle(0, 0, WIDTH, HEIGHT, scenery.sky).setOrigin(0));
      const image = ui.add.image(0, 0, '__DEFAULT').setOrigin(0).setVisible(false);
      this.root.add(image);
      const paint = () => {
        const frame = frameFor(ui, scenery.art, WIDTH, HEIGHT);
        if (!frame.frame) return;
        image.setTexture(frame.key, frame.frame);
        const scale = WIDTH / image.width;
        // Keep the star at the top of the print and trim the empty foreground below the party.
        image
          .setScale(scale)
          .setCrop(0, 0, image.width, HEIGHT / scale)
          .setVisible(true);
      };
      paint();
      if (!image.visible) {
        void loadUiFrame(ui, scenery.art).then((loaded) => {
          if (loaded && image.active) paint();
        });
      }
    } else {
      const g = ui.add.graphics();
      this.root.add(g);
      g.fillStyle(scenery.sky).fillRect(0, 0, WIDTH, HEIGHT);
      g.fillStyle(0xfff0c3).fillCircle(874, 94, 40);
      g.fillStyle(scenery.ground).fillRect(0, 269, WIDTH, HEIGHT - 269);
      if (scene === 'jetty_photo') {
        for (let i = 0; i < 16; i++)
          g.fillStyle(0xaae1e7).fillRoundedRect(26 + ((i * 149) % 977), 288 + ((i * 71) % 145), 38, 4, 2);
        g.fillStyle(0x89684e).fillRect(390, 409, 22, 61).fillRect(897, 409, 22, 61);
        for (let i = 0; i < 9; i++) g.fillStyle(0xbd8a67).fillRoundedRect(357 + i * 80, 397, 78, 36, 3);
      } else {
        g.fillStyle(0xa7c78e).fillEllipse(267, 271, 530, 116);
        g.fillStyle(scenery.ground).fillEllipse(699, 281, 640, 130);
      }
      this.root.add(icon(ui, scenery.art, 220, 284, 218));
    }
    const [hero, ...friends] = cast;
    const row = scene === 'great_tree' ? [...friends.slice(0, 2), hero!, ...friends.slice(2)] : cast;
    const centre = scenery.backdrop ? WIDTH / 2 : 685;
    const spread = Math.min(WIDTH - 80, row.length * 225);
    row.forEach((id, i) => {
      const tall = ui.g.c.chars[id]?.tall ?? ui.g.c.animals[id]?.tall ?? 2;
      const p = new Puppet(ui, stageArtId(id), tall, true, 'stage');
      p.zoom = Math.min(row.length > 3 ? 1.65 : 2.2, 300 / (64 * tall));
      p.setPos(centre - spread / 2 + (spread * (i + 0.5)) / row.length, scenery.backdrop ? 510 : 420);
      p.play('cheer', 'down');
      this.root.add([p.shadow, p.sprite]);
      this.figures.push(p);
    });
  }

  update(dt: number): void {
    for (const p of this.figures) p.update(dt);
  }

  destroy(): void {
    for (const p of this.figures) p.destroy();
    this.root.destroy(true);
    this.removePrint?.();
    this.removePrint = undefined;
  }
}
