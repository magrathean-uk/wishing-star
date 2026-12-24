// Shared recipe plumbing: footprint geometry and door offsets from the map data.
import { Kit } from './kit.ts';

/** door tile x offset (tiles from the footprint's left edge) per building type, read from src/data/map/island.json */
export const DOOR_DX: Record<string, number> = {
  cottage: 2,
  workshop: 1,
  post_office: 2,
  school: 2,
  cafe: 2,
  dollhouse: 2,
  nanny_nook: 1,
  greenhouse: 1,
  heeler_house: 2,
  bing_house: 2,
  peppa_house: 1,
  treehouse: 0,
  villager_house_a: 1,
  villager_house_b: 1,
  lighthouse: 1,
  lookout: 1,
  windmill: 1,
};
/** centre of the door tile(s) in the house frame (x relative to the footprint centre) */
export function doorX(type: string, w: number, fallbackDx?: number): number {
  const dx = DOOR_DX[type] ?? fallbackDx ?? Math.floor((w - 1) / 2);
  return dx + 0.5 - w / 2;
}

export interface Ctx {
  k: Kit;
  w: number;
  h: number;
  v: number;
  winter: boolean;
  type: string;
  /** front wall z, back wall z, side x limits for a body that leaves a strip for steps and eaves */
  zFront: number;
  zBack: number;
  snow: number;
  seedOff: number;
}
export function ctx(type: string, w: number, h: number, v: number, winter: boolean): Ctx {
  const seed = hashStr(type) * 3 + v * 101 + 1;
  return {
    k: new Kit(seed),
    w,
    h,
    v,
    winter,
    type,
    zFront: h / 2 - 0.5,
    zBack: -h / 2 + 0.3,
    snow: winter ? 0.66 : 0,
    seedOff: hashStr(type) % 50,
  };
}
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}
