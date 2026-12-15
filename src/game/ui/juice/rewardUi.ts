import { fill } from '../../../core/talk.ts';
import type Phaser from 'phaser';
import type { UiJuiceModule, UiJuiceServices } from './director.ts';

const RAY_TIME = 1.6;
const HEART_TIME = 0.7;
const COUNT_TIME = 0.5;

export function createRewardUi({ scene }: UiJuiceServices): UiJuiceModule {
  const ray = scene.add.image(0, 0, 'fx_star').setScrollFactor(0).setVisible(false).setTint(0xffe6a0);
  const heartGlow = scene.add.image(0, 0, 'fx_star').setScrollFactor(0).setVisible(false).setTint(0xfff3c0);
  const mainQuestNames: string[] = [];
  let banner: Phaser.GameObjects.Container | undefined;
  let rayAge = RAY_TIME;
  let rayWidth = 0;
  let rayHeight = 0;
  let heartAge = HEART_TIME;
  let countValue: number | undefined;
  let countFrom = 0;
  let countTarget = 0;
  let countAge = COUNT_TIME;

  return {
    event(event, game) {
      if (event.t !== 'reward') return;
      if (event.kind === 'quest') {
        const quest = game.c.quests[event.id];
        if (quest?.kind === 'main') mainQuestNames.push(fill(game, quest.name));
      } else if (event.kind === 'heart') heartAge = 0;
    },
    banner(message, box, width, height) {
      if (message.kind !== 'banner' || message.head !== 'Quest done!') return;
      const index = mainQuestNames.indexOf(message.sub);
      if (index < 0) return;
      mainQuestNames.splice(index, 1);
      banner = box;
      rayWidth = width;
      rayHeight = height;
      rayAge = 0;
    },
    update({ game, dt, reduced, hearts, gemText }) {
      const elapsed = Math.max(0, Math.min(dt, 0.1));
      rayAge += elapsed;
      if (banner?.active && rayAge < RAY_TIME) {
        ray
          .setVisible(banner.visible)
          .setPosition(banner.x, banner.y + rayHeight / 2)
          .setDepth(banner.depth - 0.1)
          .setDisplaySize(rayWidth * 1.28, rayHeight * 2.1)
          .setRotation(reduced ? 0 : rayAge * 0.14)
          .setAlpha(banner.alpha * (reduced ? 0.09 : 0.13) * Math.min(1, (RAY_TIME - rayAge) * 3));
      } else {
        ray.setVisible(false);
        banner = undefined;
      }

      heartAge += elapsed;
      const heart = hearts[Math.ceil(game.s.maxHp / 2) - 1];
      if (!reduced && heartAge < HEART_TIME && heart?.visible) {
        heartGlow
          .setVisible(true)
          .setPosition(heart.x, heart.y)
          .setDepth(heart.depth + 0.1)
          .setDisplaySize(heart.displayWidth * 0.65, heart.displayHeight * 0.65)
          .setAlpha(0.45 * Math.sin((heartAge / HEART_TIME) * Math.PI));
      } else heartGlow.setVisible(false);

      const target = game.s.emeralds;
      if (countValue === undefined || reduced || target < countTarget) {
        countValue = target;
        countTarget = target;
        countAge = COUNT_TIME;
      } else if (target !== countTarget) {
        countFrom = countValue;
        countTarget = target;
        countAge = 0;
      }
      if (countAge < COUNT_TIME) {
        countAge = Math.min(COUNT_TIME, countAge + elapsed);
        countValue = Math.floor(countFrom + (countTarget - countFrom) * (countAge / COUNT_TIME));
        gemText.setText(String(countValue));
      } else countValue = countTarget;
    },
    destroy() {
      ray.destroy();
      heartGlow.destroy();
    },
  };
}
