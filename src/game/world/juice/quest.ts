import type { AmbientModule, AmbientServices } from '../ambience/director.ts';

const TILE = 64;
const LIFE = 2;

/** A main story completion gets a little more space than the existing small reward burst. */
export function createQuest({ pool: makePool, fx }: AmbientServices): AmbientModule {
  const pool = makePool(16);
  let age = LIFE;
  let x = 0;
  let y = 0;
  let area = '';
  let ringPending = false;

  return {
    enter() {
      pool.warm();
      age = LIFE;
      ringPending = false;
    },
    event(event, game) {
      if (event.t !== 'reward' || event.kind !== 'quest' || game.c.quests[event.id]?.kind !== 'main') return;
      x = game.s.x * TILE;
      y = game.s.y * TILE;
      area = game.s.area;
      age = 0;
      ringPending = true;
    },
    update(context) {
      if (area !== context.game.s.area) {
        age = LIFE;
        ringPending = false;
        return;
      }
      if (age >= LIFE) return;
      const dt = Math.max(0, Math.min(context.dt, 0.1));
      if (ringPending && dt > 0) {
        ringPending = false;
        if (context.tier !== 'still') fx.mark('fx_ring', x, y, 16, 180, 0.8, 0xffdf78, 0.48);
      }
      age += dt;
      if (context.tier !== 'full' || age >= LIFE || context.stage) return;
      const opacity = Math.min(1, age * 4, (LIFE - age) * 2) * 0.65;
      const count = Math.ceil(16 * context.density);
      for (let i = 0; i < count; i++) {
        const image = pool.take('dot');
        if (!image) break;
        const phase = (i * Math.PI * 2) / 16;
        const drift = (age * 22 + i * 19) % 85;
        image
          .setPosition(x + Math.cos(phase) * (28 + (i % 3) * 12), y - drift)
          .setScale(i % 3 === 0 ? 0.17 : 0.11)
          .setAlpha(opacity)
          .setTint(0xffdf78)
          .setBlendMode(1)
          .setDepth(90110);
      }
    },
  };
}
