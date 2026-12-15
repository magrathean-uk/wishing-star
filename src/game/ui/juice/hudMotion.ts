import { DAY_LEN } from '../../../core/cond.ts';
import type { UiJuiceModule, UiJuiceServices } from './director.ts';

const HOP_SECONDS = 0.2;

/** A four-pixel hop begins and ends at the normal slot position. */
export function hotbarHop(age: number, reduced: boolean): number {
  if (reduced || age < 0 || age >= HOP_SECONDS) return 0;
  return 4 * Math.sin((Math.PI * age) / HOP_SECONDS);
}

/** Small elapsed-time motions, applied after the ordinary HUD has been drawn. */
export function createHudMotion(_services: UiJuiceServices): UiJuiceModule {
  let beat = 0;
  let ownsHeart = false;
  let previousHour = -1;
  let tick = 0;
  let heart: import('phaser').GameObjects.Image | undefined;

  function restoreHeart(): void {
    if (!ownsHeart || !heart) return;
    heart.setScale(1);
    heart.clearTint();
    ownsHeart = false;
  }

  return {
    update(frame) {
      const { game, reduced, dt } = frame;
      const elapsed = Math.max(0, dt);
      const currentHour = Math.floor(((game.s.time % DAY_LEN) / DAY_LEN) * 24);
      if (previousHour >= 0 && currentHour !== previousHour) {
        const forward = (currentHour - previousHour + 24) % 24;
        if (forward === 1 && !reduced) tick = 0.18;
      }
      previousHour = currentHour;
      if (reduced) tick = 0;
      else tick = Math.max(0, tick - elapsed);
      if (tick > 0 && frame.hand.visible) {
        const progress = 1 - tick / 0.18;
        frame.hand.setRotation(frame.hand.rotation + Math.sin(progress * Math.PI) * 0.04);
      }

      const low = game.s.hp > 0 && game.s.hp <= 2 && frame.dial.visible;
      if (!low) {
        restoreHeart();
        beat = 0;
        return;
      }
      heart = frame.hearts[0];
      if (!heart?.visible) {
        restoreHeart();
        return;
      }
      ownsHeart = true;
      if (reduced) {
        heart.setScale(1);
        heart.setTint(0xffefc8);
        return;
      }
      heart.clearTint();
      beat = (beat + elapsed) % 1;
      const pulse = Math.max(0, Math.sin(beat * Math.PI * 2));
      heart.setScale(1 + pulse * 0.035);
    },
    destroy() {
      restoreHeart();
    },
  };
}
