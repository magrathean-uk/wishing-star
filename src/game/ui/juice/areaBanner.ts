import type Phaser from 'phaser';
import { generatedCanvas } from '../../denseCanvas.ts';
import type { UiJuiceModule, UiJuiceServices } from './director.ts';

const RIBBON = 'ui_area_ribbon';
const SWEEP = 0.26;

export function createAreaBanner({ scene }: UiJuiceServices): UiJuiceModule {
  generatedCanvas(scene, RIBBON, 340, 84, (context) => {
    const paint = context.createLinearGradient(0, 0, 340, 0);
    paint.addColorStop(0, 'rgba(56,42,45,0)');
    paint.addColorStop(0.12, 'rgba(59,45,48,0.78)');
    paint.addColorStop(0.5, 'rgba(74,55,49,0.82)');
    paint.addColorStop(0.88, 'rgba(59,45,48,0.78)');
    paint.addColorStop(1, 'rgba(56,42,45,0)');
    context.fillStyle = paint;
    context.beginPath();
    context.moveTo(0, 12);
    context.lineTo(340, 3);
    context.lineTo(331, 72);
    context.lineTo(9, 81);
    context.closePath();
    context.fill();
  });
  const band = scene.add.image(0, 0, RIBBON).setOrigin(0, 0.5).setScrollFactor(0).setVisible(false);
  const glint = scene.add.image(0, 0, 'ui_starbig').setDisplaySize(15, 15).setScrollFactor(0).setVisible(false);
  let name: Phaser.GameObjects.Text | undefined;
  let sub: Phaser.GameObjects.Text | undefined;
  let nameY = 0;
  let subY = 0;
  let age = 0;

  return {
    areaName(heading, subtitle) {
      name = heading;
      sub = subtitle;
      nameY = heading.y;
      subY = subtitle.y;
      age = 0;
      band.setDepth(heading.depth - 0.1);
      glint.setDepth(heading.depth + 0.1);
    },
    update({ dt, reduced }) {
      if (!name || !sub) return;
      age += dt;
      const active = !reduced && name.visible && name.alpha > 0;
      band.setVisible(active);
      glint.setVisible(active && age < SWEEP);
      if (!active) {
        name.setY(nameY);
        sub.setY(subY);
        return;
      }

      const progress = Math.min(1, age / SWEEP);
      const reveal = 1 - (1 - progress) ** 3;
      const width = Math.max(name.displayWidth, sub.displayWidth) + 40;
      const height = sub.text ? Math.max(70, subY - nameY + sub.height + 18) : name.height + 20;
      const left = name.x - width / 2;
      const y = nameY + height / 2 - 9;
      band
        .setPosition(left, y)
        .setDisplaySize(Math.max(1, width * reveal), height)
        .setAlpha(name.alpha * 0.9);
      glint.setPosition(left + width * reveal, nameY - 5).setAlpha(name.alpha * (1 - progress) * 0.75);
      name.setY(nameY + 12 * (1 - reveal));
      sub.setY(subY + 9 * (1 - reveal)).setAlpha(sub.alpha * Math.min(1, Math.max(0, (age - 0.15) / 0.18)));
    },
    destroy() {
      band.destroy();
      glint.destroy();
    },
  };
}
