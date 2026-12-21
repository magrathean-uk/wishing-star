import type * as T from 'three';
import { makeBlock } from './blocks.ts';
import { makeCrafts } from './crafts.ts';
import { makeDecor } from './decor.ts';
import { makeFurniture } from './furniture.ts';
import { makeInteriors } from './interiors.ts';
import { makeTown } from './town.ts';
import { makeToys } from './toys.ts';
import { makeWorkshop } from './workshop.ts';
import { makeYard } from './yard.ts';

/** Unknown models stay visible to the coverage test and the location's
 * missing-model counter. Each recipe owns its silhouette and dimensions. */
export function makeProp(
  type: string,
  w: number,
  h: number,
  variant: number,
  winter: boolean,
  inscription = '',
  distant = false,
): T.Group | null {
  return (
    makeBlock(type) ??
    makeFurniture(type, w, h) ??
    makeTown(type, w, h, winter, inscription, distant) ??
    makeYard(type, winter) ??
    makeToys(type, w, h, variant, winter) ??
    makeInteriors(type, w, h, variant, winter) ??
    makeCrafts(type, w, h, variant, winter) ??
    makeWorkshop(type, variant) ??
    makeDecor(type)
  );
}
