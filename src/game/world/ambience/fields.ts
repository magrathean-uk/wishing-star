import { TERRAIN } from '../../../core/grid.ts';
import type { AmbientModule, AmbientServices } from './director.ts';
import { fieldStyle } from './fieldTable.ts';

const TILE = 64;
const CLEAR_RADIUS_SQUARED = (3 * TILE) ** 2;
const CAPACITY = 20;

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

/** A bounded camera-box field, using the shared atlas and no per-frame allocation. */
export function createFields(services: AmbientServices): AmbientModule {
  const pool = services.pool(CAPACITY);
  let clock = 0;
  let treeX = 0;
  let treeY = 0;
  let hasTree = false;

  return {
    enter(game) {
      pool.warm();
      hasTree = false;
      for (const object of game.c.areas[game.s.area]?.objects ?? []) {
        if (object.type !== 'great_tree' && object.type !== 'great_tree_lit') continue;
        treeX = (object.x + 2.5) * TILE;
        treeY = (object.y + 2.5) * TILE;
        hasTree = true;
        break;
      }
    },
    update(c) {
      if (c.dt > 0) clock += Math.min(c.dt, 0.1);
      if (c.stage || c.indoor || c.dark || c.tier === 'still') return;
      const style = fieldStyle(c.region, c.level, c.xmas);
      if (!style) return;
      const view = c.camera.worldView;
      const width = view.right - view.left;
      const height = view.bottom - view.top;
      if (width <= 0 || height <= 0) return;
      const amount = Math.floor(style.count * c.density);
      const area = c.game.c.areas[c.game.s.area];
      if (!area) return;
      for (let i = 0; i < amount; i++) {
        const drift: number = style.kind === 'firefly' || style.kind === 'sea' ? 0 : clock * 8;
        const x =
          c.region === 'W' && hasTree
            ? treeX + wrap(i * 281.73 + drift + c.wind * 18, 576) - 288
            : view.left + wrap(i * 281.73 + drift + c.wind * 18 - view.left, width);
        const y: number =
          c.region === 'W' && hasTree
            ? treeY + wrap(i * 193.39 + drift * 0.7, 576) - 288
            : view.top + wrap(i * 193.39 + drift * 0.7 - view.top, height);
        if (x < view.left || x > view.right || y < view.top || y > view.bottom) continue;
        if ((x - c.heroX) ** 2 + (y - c.heroY) ** 2 < CLEAR_RADIUS_SQUARED) continue;
        if (style.kind === 'sea') {
          const terrain = area.terrain[Math.floor(y / TILE)]?.charAt(Math.floor(x / TILE)) ?? '';
          if (TERRAIN[terrain]?.water !== 'sea') continue;
        }
        const glow = style.kind === 'firefly' || style.kind === 'sea';
        const frame = glow ? 'dot' : style.kind === 'petal' ? 'petal' : style.kind === 'seed' ? 'ember' : 'leaf';
        const image = pool.take(frame);
        if (!image) break;
        const phase = clock * (0.8 + (i % 4) * 0.13) + i * 2.1;
        image
          .setPosition(x + (glow ? Math.sin(phase * 0.4) * 5 : 0), y + (glow ? Math.cos(phase * 0.3) * 4 : 0))
          .setDepth(glow ? 90105 : 90100)
          .setBlendMode(glow ? 'ADD' : 'NORMAL')
          .setTint(style.tint)
          .setScale(glow ? 0.12 : 0.23)
          .setAlpha(glow ? 0.15 + (1 + Math.sin(phase)) * 0.13 : 0.36);
      }
      if (!style.butterflies) return;
      const butterflies = Math.floor(style.butterflies * c.density);
      for (let i = 0; i < butterflies; i++) {
        const x = view.left + wrap(137 + i * 389 + clock * 6 - view.left, width);
        const y = view.top + wrap(227 + i * 277 + Math.sin(clock * 0.7 + i) * 12 - view.top, height);
        if ((x - c.heroX) ** 2 + (y - c.heroY) ** 2 < CLEAR_RADIUS_SQUARED) continue;
        const flap = 0.08 + 0.1 * (1 + Math.sin(clock * 3 + i));
        for (let side = -1; side <= 1; side += 2) {
          const image = pool.take('petal');
          if (!image) return;
          image
            .setPosition(x + side * 2, y)
            .setDepth(90100)
            .setBlendMode('NORMAL')
            .setTint(0xffe9b6)
            .setScale(flap, 0.18)
            .setAlpha(0.42);
        }
      }
    },
  };
}
