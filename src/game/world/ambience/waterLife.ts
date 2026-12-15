import { TERRAIN, TILE } from '../../../core/grid.ts';
import type { AreaDef } from '../../../core/types.ts';
import type { AmbientModule, AmbientServices, AmbientTier } from './director.ts';

interface Shore {
  x: number;
  y: number;
  horizontal: boolean;
}

const DIRECTIONS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

function waterAt(area: AreaDef, x: number, y: number): string | undefined {
  if (x < 0 || y < 0 || x >= area.w || y >= area.h) return undefined;
  return TERRAIN[area.terrain[y]?.charAt(x) ?? '']?.water;
}

/** Water effects share the world's existing FX and ambient sprite pools. */
export function createWaterLife(services: AmbientServices): AmbientModule {
  const foam = services.pool(12);
  const shores: Shore[] = [];
  let areaId = '';
  let scanX = -1;
  let scanY = -1;
  let clock = 0;
  let nextRipple = 0;
  let nextFish = 6;
  let tier: AmbientTier = 'still';
  let active = false;
  let fishChoice = 0;

  function scanShore(area: AreaDef, cx: number, cy: number): void {
    shores.length = 0;
    scanX = cx;
    scanY = cy;
    // A bounded neighbourhood follows the player and contains at most 12 foam accents.
    for (let y = cy - 6; y <= cy + 6 && shores.length < 12; y++) {
      for (let x = cx - 6; x <= cx + 6 && shores.length < 12; x++) {
        if (area.terrain[y]?.charAt(x) !== 's') continue;
        for (const [dx, dy] of DIRECTIONS) {
          if (waterAt(area, x + dx, y + dy) !== 'sea') continue;
          shores.push({ x: (x + 0.5 + dx * 0.45) * TILE, y: (y + 0.5 + dy * 0.45) * TILE, horizontal: dy !== 0 });
          break;
        }
      }
    }
  }

  return {
    enter(game) {
      areaId = game.s.area;
      scanX = -1;
      scanY = -1;
      shores.length = 0;
      clock = 0;
      nextRipple = 0;
      nextFish = 6;
      fishChoice = 0;
      active = false;
      foam.warm();
    },
    step(x, y, _surface, _direction, game) {
      if (!active || tier === 'still' || game.rt.paused || game.s.area !== areaId || clock < nextRipple) return;
      const area = game.c.areas[areaId];
      if (!area) return;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      for (const [dx, dy] of DIRECTIONS) {
        if (!waterAt(area, tx + dx, ty + dy)) continue;
        services.fx.play('ripple', tx + 0.5 + dx * 0.6, ty + 0.5 + dy * 0.6);
        nextRipple = clock + 0.6;
        return;
      }
    },
    update(context) {
      const area = context.game.c.areas[context.game.s.area];
      tier = context.tier;
      active = !!area && context.game.s.area === areaId && !context.stage && !context.game.rt.paused;
      if (!active || !area || tier === 'still') return;
      const dt = Math.max(0, Math.min(context.dt, 0.1));
      clock += dt;

      const tx = Math.floor(context.heroX / TILE);
      const ty = Math.floor(context.heroY / TILE);
      if (clock >= nextFish && dt > 0) {
        nextFish = clock + 12 + (fishChoice % 3) * 3;
        // Only use nearby visible pond tiles, so jumps never appear through walls or off screen.
        for (let offset = 0; offset < 49; offset++) {
          const index = (fishChoice + offset) % 49;
          const x = tx + (index % 7) - 3;
          const y = ty + Math.floor(index / 7) - 3;
          const px = (x + 0.5) * TILE;
          const py = (y + 0.5) * TILE;
          const view = context.camera.worldView;
          if (waterAt(area, x, y) !== 'pond' || px < view.left || px > view.right || py < view.top || py > view.bottom)
            continue;
          services.fx.play(fishChoice % 2 ? 'ripple' : 'fishjump', x + 0.5, y + 0.5);
          fishChoice++;
          break;
        }
      }
      if (context.indoor) return;
      if (tx !== scanX || ty !== scanY) scanShore(area, tx, ty);
      const view = context.camera.worldView;
      const limit = Math.floor(12 * context.density);
      const alpha = 0.04 + 0.08 * (0.5 + 0.5 * Math.sin((clock * Math.PI) / 2));
      let drawn = 0;
      for (const shore of shores) {
        if (drawn >= limit) break;
        if (shore.x < view.left || shore.x > view.right || shore.y < view.top || shore.y > view.bottom) continue;
        const image = foam.take('streak');
        if (!image) break;
        image
          .setPosition(shore.x, shore.y)
          .setScale(shore.horizontal ? 1.2 : 0.16, shore.horizontal ? 0.16 : 1.2)
          .setTint(0xffffff)
          .setAlpha(alpha)
          .setBlendMode('NORMAL')
          .setDepth(-1499);
        drawn++;
      }
    },
  };
}
