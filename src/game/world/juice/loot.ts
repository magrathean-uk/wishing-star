import type { AmbientContext, AmbientModule, AmbientServices } from '../ambience/director.ts';
import { lootRarity, type LootRarity } from './lootRarity.ts';

const TILE = 64;
const MAX_DROPS = 10;
const MAX_SCANNED = 512;
const MAX_IMAGES = 20;
const COLOUR: Record<LootRarity, number> = {
  common: 0xfff4dc,
  uncommon: 0xb2eed5,
  rare: 0xffdf8a,
  quest: 0xb8e4ff,
};

type Drop = AmbientContext['game']['s']['drops'][number];

/** A fixed-size pool gives visible drops a quiet ground glow and special finds a soft beam. */
export function createLoot(services: AmbientServices): AmbientModule {
  const pool = services.pool(MAX_IMAGES);
  const visible: Drop[] = [];
  let clock = 0;
  let collapseX = 0;
  let collapseY = 0;
  let collapseAge = 1;
  let tier: AmbientContext['tier'] = 'full';

  return {
    enter(game) {
      visible.length = 0;
      collapseAge = 1;
      if (game.s.drops) pool.warm();
    },
    event(event, game) {
      if (event.t !== 'fx' || event.id !== 'pickup' || !event.item || tier !== 'full') return;
      if (lootRarity(event.item, game.c.items[event.item]) === 'common') return;
      collapseX = event.x * TILE;
      collapseY = event.y * TILE;
      collapseAge = 0;
    },
    update(context) {
      tier = context.tier;
      const dt = Math.max(0, Math.min(context.dt, 0.1));
      clock += dt;
      collapseAge += dt;
      if (context.stage) return;
      const { game, camera } = context;
      const drops = game.s.drops;
      if (!drops) return;
      const view = camera.worldView;
      visible.length = 0;
      // Bound the work even if a save contains an unusually large pile of drops.
      for (let i = 0; i < drops.length && i < MAX_SCANNED && visible.length < MAX_DROPS; i++) {
        const drop = drops[i]!;
        if (drop.area !== game.s.area) continue;
        const x = drop.x * TILE;
        const y = drop.y * TILE;
        if (x < view.left - 48 || x > view.right + 48 || y < view.top - 96 || y > view.bottom + 48) continue;
        visible.push(drop);
      }

      for (const drop of visible) {
        const rarity = lootRarity(drop.id, game.c.items[drop.id]);
        const image = pool.take('soft');
        if (!image) break;
        image
          .setTexture('ambient-atlas', 'soft')
          .setPosition(drop.x * TILE, drop.y * TILE + 1)
          .setScale(1.9, 0.58)
          .setTint(COLOUR[rarity])
          .setBlendMode(1)
          .setAlpha(rarity === 'common' ? 0.55 : 0.8)
          .setDepth(drop.y * TILE - 2);
      }

      for (let i = 0; i < visible.length; i++) {
        const drop = visible[i]!;
        const rarity = lootRarity(drop.id, game.c.items[drop.id]);
        if (rarity === 'common') continue;
        const image = pool.take('shaft');
        if (!image) break;
        const pulse = tier === 'full' ? 0.7 + 0.08 * Math.sin(clock * 1.3 + i) : 0.7;
        image
          .setTexture('ambient-atlas', 'shaft')
          .setPosition(drop.x * TILE, drop.y * TILE - 44)
          .setScale(0.7, 2.5)
          .setTint(COLOUR[rarity])
          .setBlendMode(1)
          .setAlpha(pulse)
          .setDepth(drop.y * TILE - 1);
      }

      if (tier !== 'full') {
        collapseAge = 1;
        return;
      }
      // Spare slots show one slow glint or the short pickup sparkle, without exceeding the pool cap.
      if (collapseAge < 0.45) {
        const image = pool.take('dot');
        image
          ?.setTexture('ambient-atlas', 'dot')
          .setPosition(collapseX, collapseY - 25 * collapseAge)
          .setScale(0.32 * (1 - collapseAge / 0.45))
          .setTint(0xffe7a8)
          .setBlendMode(1)
          .setAlpha(0.65 * (1 - collapseAge / 0.45))
          .setDepth(collapseY + 1);
      } else {
        for (let i = 0; i < visible.length; i++) {
          const drop = visible[i]!;
          if (lootRarity(drop.id, game.c.items[drop.id]) === 'common') continue;
          const phase = (clock + i * 0.73) % 2.8;
          if (phase >= 0.5) continue;
          const image = pool.take('dot');
          if (!image) break;
          image
            .setTexture('ambient-atlas', 'dot')
            .setPosition(drop.x * TILE + 12, drop.y * TILE - 36)
            .setScale(0.18)
            .setTint(COLOUR[lootRarity(drop.id, game.c.items[drop.id])])
            .setBlendMode(1)
            .setAlpha(0.5 * Math.sin((phase / 0.5) * Math.PI))
            .setDepth(drop.y * TILE + 1);
        }
      }
    },
  };
}
