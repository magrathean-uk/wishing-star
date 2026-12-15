import type { AmbientModule, AmbientServices } from './director.ts';

const CLOUDS = 3;
const BIRDS = 3;
const FLOCK_INTERVAL = 48;
const FLOCK_START = 35;
const FLOCK_DURATION = 7;
const DEPTH = -1490;

function wrap(value: number, minimum: number, span: number): number {
  return minimum + ((((value - minimum) % span) + span) % span);
}

/** Slow shadows on outdoor ground, using only the shared ambient sprites. */
export function createSkyline(services: AmbientServices): AmbientModule {
  // Each bird uses two small strokes for its wings.
  const pool = services.pool(CLOUDS + BIRDS * 2);
  let clock = 0;
  let flockCycle = -1;
  let flockX = 0;
  let flockY = 0;
  let flockDistance = 0;

  return {
    enter() {
      clock = 0;
      flockCycle = -1;
      pool.warm();
    },
    update(context) {
      if (
        context.stage ||
        context.indoor ||
        context.dark ||
        context.xmas ||
        context.tier !== 'full' ||
        context.level > 0.03
      )
        return;

      const dt = Math.max(0, Math.min(context.dt, 0.1));
      clock += dt;
      const view = context.camera.worldView;
      const width = view.width;
      const height = view.height;
      if (!(width > 0 && height > 0)) return;

      // A world-space lattice wraps at the edge of the camera. Walking across it moves the shadows with the ground.
      const cloudWidth = Math.min(400, width * 0.35);
      const cloudHeight = Math.min(220, height * 0.3);
      const spanX = width + cloudWidth;
      const spanY = height + cloudHeight;
      const drift = clock * 5 + context.wind * 9;
      const count = Math.ceil(CLOUDS * context.density);
      for (let i = 0; i < count; i++) {
        const image = pool.take('soft');
        if (!image) break;
        const x = wrap(i * 467 + drift, view.left - cloudWidth / 2, spanX);
        const y = wrap(i * 313 + 120, view.top - cloudHeight / 2, spanY);
        image
          .setPosition(x, y)
          .setDepth(DEPTH)
          .setBlendMode('MULTIPLY')
          .setTint(0x677784)
          .setScale(cloudWidth / 30, cloudHeight / 30)
          // The soft atlas already carries translucent pixels.
          .setAlpha(0.43);
      }

      const cycle = Math.floor(clock / FLOCK_INTERVAL);
      const phase = clock % FLOCK_INTERVAL;
      if (phase < FLOCK_START || phase >= FLOCK_START + FLOCK_DURATION) return;
      if (flockCycle !== cycle) {
        flockCycle = cycle;
        flockX = view.left - 40;
        flockY = view.top + height * 0.3;
        flockDistance = width + 80;
      }
      const progress = (phase - FLOCK_START) / FLOCK_DURATION;
      for (let i = 0; i < BIRDS; i++) {
        const x = flockX + progress * flockDistance - i * 24;
        const y = flockY + (i % 2) * 16;
        const wing = 0.25 + 0.11 * Math.sin(clock * 5 + i);
        for (let wingIndex = 0; wingIndex < 2; wingIndex++) {
          const side = wingIndex === 0 ? -1 : 1;
          const image = pool.take('streak');
          if (!image) return;
          image
            .setPosition(x + side * 4, y)
            .setDepth(DEPTH + 1)
            .setBlendMode('MULTIPLY')
            .setTint(0x73808a)
            .setScale(0.35, 0.24)
            .setRotation(side * wing)
            .setAlpha(0.24);
        }
      }
    },
  };
}
