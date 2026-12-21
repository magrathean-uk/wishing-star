// Storybook houses for the Three.js world. makeHouse() returns a Group at the origin, based on y=0, centred on
// the footprint (x + w/2, z + h/2), front (+z) towards the viewer, or null when the id is not ours.
import type * as THREE from 'three';
import { ctx } from './houses/common.ts';
import { familyHome, workshop } from './houses/gable.ts';
import { hallGate, mineMouth } from './houses/cave.ts';
import { bandstand, marketAwning, nightStall, stall } from './houses/market.ts';
import { lighthouse, lookout, windmill } from './houses/special.ts';
import { dollhouse } from './houses/dollhouse.ts';
import { greenhouse, heelerHouse, treehouse } from './houses/more.ts';
import { cafe, nannyNook } from './houses/round.ts';
import { school, villager, postOffice } from './houses/homes.ts';

type Recipe = (c: ReturnType<typeof ctx>, detail: string) => void;
const RECIPES: Record<string, Recipe> = {
  cottage: familyHome,
  cafe,
  school,
  villager_house_a: villager,
  villager_house_b: villager,
  workshop,
  post_office: postOffice,
  bing_house: familyHome,
  peppa_house: familyHome,
  nanny_nook: nannyNook,
  dollhouse,
  greenhouse,
  heeler_house: heelerHouse,
  treehouse,
  lighthouse,
  lookout,
  windmill,
  mine_mouth: mineMouth,
  hall_gate: hallGate,
  stall,
  night_stall: nightStall,
  market_awning: marketAwning,
  bandstand,
};

export const HOUSE_TYPES: readonly string[] = Object.keys(RECIPES);

export function makeHouse(
  type: string,
  w: number,
  h: number,
  variant: number,
  winter: boolean,
  detail = '',
  constrained = false,
): THREE.Group | null {
  const r = RECIPES[type];
  if (!r) return null;
  const v = ((Math.trunc(variant) % 3) + 3) % 3;
  const c = ctx(type, w, h, v, winter);
  c.k.constrained = constrained;
  r(c, detail);
  return c.k.build(type);
}
