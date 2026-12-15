import type { ItemDef } from '../../../core/types.ts';

export type LootRarity = 'common' | 'uncommon' | 'rare' | 'quest';

/** Visual treatment only. Item values and the rules are unchanged. */
export const LOOT_RARITY: Readonly<Record<string, LootRarity>> = {
  gold_ore: 'uncommon',
  gold_ingot: 'uncommon',
  emerald: 'uncommon',
  star_fragment: 'uncommon',
  diamond: 'rare',
  ender_pearl: 'rare',
  shard: 'quest',
  wishing_star: 'quest',
};

export function lootRarity(id: string, item: ItemDef | undefined): LootRarity {
  return LOOT_RARITY[id] ?? (item?.kind === 'key' ? 'quest' : 'common');
}
