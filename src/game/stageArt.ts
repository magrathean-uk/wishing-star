/** Character art used by the title line-up and finale photo. */
export const TITLE_STAGE_CAST = ['ellie', 'bluey', 'bing', 'flop', 'peppa', 'koala'] as const;
export const TITLE_CAST_PAGE = 'title-cast-0';
/** The opening figures are larger, and a window on a 4K screen can be shorter than 1800 lines. */
export const TITLE_STAGE_MIN_LINES = 1440;
export const STAGE_MIN_LINES = 1800;

/** Friends and mobs who are drawn with the pictures of another: the one table for the game and its tools. */
export const VILLAGER_ART: Record<string, string> = {
  villager_1: 'villager_a',
  villager_3: 'villager_a',
  trader: 'villager_a',
  villager_2: 'villager_b',
  villager_trader: 'villager_b',
  mini_creeper: 'creeper',
};

/** Resolve a logical friend to the same drawing used for them in the world. */
export function stageArtId(id: string): string {
  return VILLAGER_ART[id] ?? id;
}

export interface PortraitAtlasSize {
  meta?: { size?: { w: number; h: number } };
}

/** A portrait atlas must have the dimensions its frame coordinates were cut against. */
export function portraitAtlasMatchesSize(atlas: PortraitAtlasSize, width: number, height: number): boolean {
  const size = atlas.meta?.size;
  return width > 0 && height > 0 && size?.w === width && size.h === height;
}
