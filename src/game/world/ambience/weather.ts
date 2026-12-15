import { TERRAIN, TILE } from '../../../core/grid.ts';
import type { AmbientContext, AmbientModule, AmbientServices } from './director.ts';

const FLAKES = 14;
const SPARKLES = 4;

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

/** A foreground snow layer and small, occasional details around the player. */
export function createWeather(services: AmbientServices): AmbientModule {
  const pool = services.pool(FLAKES + SPARKLES + 1);
  let clock = 0;
  let drift = 0;
  let stillTime = 0;
  let previousX = Number.NaN;
  let previousY = Number.NaN;

  function reset(): void {
    clock = 0;
    drift = 0;
    stillTime = 0;
    previousX = Number.NaN;
    previousY = Number.NaN;
    services.sky.setWind(0);
  }

  function snowGround(context: AmbientContext, x: number, y: number): boolean {
    const area = context.game.c.areas[context.game.s.area];
    const code = area?.terrain[Math.floor(y / TILE)]?.charAt(Math.floor(x / TILE)) ?? '';
    return !!TERRAIN[code]?.walk && code !== 'b' && code !== 'f';
  }

  return {
    enter(game) {
      reset();
      const area = game.c.areas[game.s.area];
      if (game.s.xmas && !area?.indoor && !area?.dark) pool.warm();
    },
    update(context) {
      const { camera, heroX, heroY, tier } = context;
      if (!context.xmas || context.indoor || context.dark || context.stage || tier === 'still') {
        reset();
        return;
      }
      pool.warm();
      const dt = Math.max(0, Math.min(context.dt, 0.1));
      clock += dt;
      const gustPhase = clock % 16;
      const gust = gustPhase >= 12 && gustPhase < 14 ? Math.sin(((gustPhase - 12) / 2) * Math.PI) : 0;
      drift += (context.wind * 3 + gust * 22) * dt;
      services.sky.setWind(drift);

      const moved = Number.isFinite(previousX) && Math.hypot(heroX - previousX, heroY - previousY) > 0.1;
      if (moved) stillTime = 0;
      else stillTime += dt;
      previousX = heroX;
      previousY = heroY;

      const view = camera.worldView;
      const width = Math.max(1, view.width);
      const height = Math.max(1, view.height);
      const count = Math.ceil(FLAKES * context.density);
      for (let i = 0; i < count; i++) {
        const x = view.left + wrap(i * 173 + Math.sin(clock * 0.45 + i) * 16 + drift - view.left * 0.3, width);
        const y = view.top + wrap(i * 113 + clock * (17 + (i % 4) * 3) - view.top * 0.3, height);
        const image = pool.take('soft');
        if (!image) break;
        image
          .setPosition(x, y)
          .setScale(0.24 + (i % 4) * 0.07)
          .setAlpha(0.35)
          .setTint(0xffffff)
          .setBlendMode(0)
          .setDepth(90502);
      }

      for (let i = 0; i < SPARKLES; i++) {
        const x = heroX + Math.cos(i * 2.2) * (70 + i * 10);
        const y = heroY + Math.sin(i * 2.2) * (45 + i * 7);
        const phase = (clock + i * 1.37) % 5;
        if (phase >= 0.8 || !snowGround(context, x, y)) continue;
        const image = pool.take('flake');
        if (!image) break;
        image
          .setPosition(x, y)
          .setScale(0.2)
          .setAlpha(0.35 * Math.sin((phase / 0.8) * Math.PI))
          .setTint(0xe8f5ff)
          .setBlendMode(1)
          .setDepth(90105);
      }

      const breathPhase = (stillTime - 2.5) % 2.5;
      if (stillTime >= 2.5 && breathPhase < 0.8) {
        const image = pool.take('soft');
        image
          ?.setPosition(heroX + 9 + breathPhase * 8, heroY - 32 - breathPhase * 9)
          .setScale(0.22 + breathPhase * 0.2)
          .setAlpha(0.45 * (1 - breathPhase / 0.8))
          .setTint(0xffffff)
          .setBlendMode(0)
          .setDepth(90105);
      }
    },
    destroy: reset,
  };
}
