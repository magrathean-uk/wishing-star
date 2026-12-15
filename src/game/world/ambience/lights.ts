import { test } from '../../../core/cond.ts';
import type { Cond, Game } from '../../../core/types.ts';
import type { AmbientContext, AmbientModule, AmbientServices } from './director.ts';

const TILE = 64;
const CLEAR_RADIUS = 3 * TILE;
const EMBERS = 24;
const SMOKE = 12;
const FIRE = new Set(['torch', 'torch_stand', 'campfire', 'mason_fire']);
const CHIMNEYS = new Set(['cottage', 'workshop', 'cafe', 'villager_house_a', 'villager_house_b']);

interface Anchor {
  x: number;
  y: number;
  phase: number;
  ember: boolean;
  smoke: boolean;
  condition?: Cond;
}

/** Small, fixed fields of embers and smoke over the lights already drawn by the world. */
export function createLights(services: AmbientServices): AmbientModule {
  const pool = services.pool(EMBERS + SMOKE);
  let anchors: Anchor[] = [];
  let areaId = '';
  let revision = -1;
  let placedCount = -1;
  let clock = 0;

  function collect(game: Game): void {
    const area = game.c.areas[game.s.area];
    anchors = [];
    areaId = game.s.area;
    revision = game.rt.worldRev;
    placedCount = game.s.placed.length;
    if (!area) return;
    for (const obj of area.objects) {
      const def = game.c.objects[obj.type];
      if (!def?.light) continue;
      const ember = FIRE.has(obj.type);
      const smoke = obj.type === 'campfire' || (!area.indoor && CHIMNEYS.has(obj.type));
      if (!ember && !smoke) continue;
      const w = def.w ?? 1;
      const h = def.h ?? 1;
      anchors.push({
        x: (obj.x + w / 2) * TILE,
        y: (obj.y + h) * TILE - (smoke && !ember ? h * TILE * 0.75 : 48),
        phase: (obj.x * 17 + obj.y * 29) % 97,
        ember,
        smoke,
        condition: obj.if,
      });
    }
    for (const item of game.s.placed) {
      const def = game.c.items[item.item]?.place;
      if (item.area !== areaId || !def?.light || !FIRE.has(item.item)) continue;
      const w = item.rot && item.rot % 2 ? (def.h ?? 1) : (def.w ?? 1);
      const h = item.rot && item.rot % 2 ? (def.w ?? 1) : (def.h ?? 1);
      anchors.push({
        x: (item.x + w / 2) * TILE,
        y: (item.y + h) * TILE - 38,
        phase: item.k % 97,
        ember: true,
        smoke: item.item === 'campfire',
      });
    }
  }

  function visible(x: number, y: number, c: AmbientContext): boolean {
    const view = c.camera.worldView;
    return x >= view.x - 48 && x <= view.right + 48 && y >= view.y - 80 && y <= view.bottom + 48;
  }

  function draw(x: number, y: number, phase: number, smoke: boolean, c: AmbientContext): boolean {
    const duration = smoke ? 3.6 : 1.3;
    const interval = smoke ? 1.2 : 0.65;
    const cycle = (clock + phase * 0.43) % interval;
    const age = cycle / interval;
    const rise = age * duration * (smoke ? 19 : 46);
    const px = x + Math.sin(clock * 1.2 + phase) * (smoke ? 5 : 3) + c.wind * age * (smoke ? 22 : 9);
    const py = y - rise;
    const dx = px - c.heroX;
    const dy = py - c.heroY;
    if (dx * dx + dy * dy < CLEAR_RADIUS * CLEAR_RADIUS) return false;
    const image = pool.take(smoke ? 'soft' : 'ember');
    if (!image) return false;
    image
      .setPosition(px, py)
      .setDepth(smoke ? 90020 : 90105)
      .setBlendMode(smoke ? 'NORMAL' : 'ADD')
      .setTint(smoke ? 0xc1b7ab : 0xffd47a)
      .setScale(smoke ? 0.42 + age * 0.65 : 0.19 + (1 - age) * 0.08)
      .setAlpha((1 - age) * (smoke ? 0.26 : 0.48));
    return true;
  }

  return {
    enter(game) {
      collect(game);
      pool.warm();
    },
    update(c) {
      if (c.dt > 0) clock += c.dt;
      services.sky.setLightMotion(clock, c.tier !== 'still');
      if (c.stage || c.tier === 'still') return;
      if (areaId !== c.game.s.area || revision !== c.game.rt.worldRev || placedCount !== c.game.s.placed.length)
        collect(c.game);
      const emberLimit = Math.floor(EMBERS * c.density);
      const smokeLimit = Math.floor(SMOKE * c.density);
      let embers = 0;
      let smoke = 0;
      for (const anchor of anchors) {
        if (!visible(anchor.x, anchor.y, c) || (anchor.condition && !test(c.game, anchor.condition))) continue;
        if (anchor.ember && embers < emberLimit && draw(anchor.x, anchor.y, anchor.phase, false, c)) embers++;
        if (anchor.smoke && smoke < smokeLimit && draw(anchor.x, anchor.y - 10, anchor.phase, true, c)) smoke++;
        if (embers >= emberLimit && smoke >= smokeLimit) break;
      }
      let torch = (c.game.s.pouch.torch ?? 0) > 0;
      if (c.dark && !torch) {
        for (const slot of c.game.s.bag) {
          if (slot?.id === 'torch') {
            torch = true;
            break;
          }
        }
      }
      if (c.dark && torch && embers < emberLimit) {
        // The carried flame is useful feedback and is the sole exception to the clear area around the hero.
        const image = pool.take('ember');
        if (image) {
          const age = (clock % 0.7) / 0.7;
          image
            .setPosition(c.heroX + 20 + c.wind * age * 4, c.heroY - 74 - age * 38)
            .setDepth(90105)
            .setBlendMode('ADD')
            .setTint(0xffd47a)
            .setScale(0.2)
            .setAlpha((1 - age) * 0.4);
        }
      }
    },
    destroy() {
      anchors = [];
      services.sky.setLightMotion(0, false);
    },
  };
}
