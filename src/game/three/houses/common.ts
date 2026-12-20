// Shared recipe plumbing: footprint geometry, door offsets from the map data, palettes per variant.
import { type C, hex, Kit } from './kit.ts';
import { P, type RoofS } from './parts.ts';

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
export function pick<T>(v: number, a: readonly T[]): T {
  return a[((v % a.length) + a.length) % a.length];
}

export interface Look {
  plaster: C;
  roof: RoofS;
  door: C;
  trim: C;
  shutter: C;
  curtain: C;
}
const roofOf = (kind: RoofS['kind'], base: C, alt: C, snow: number, tw = 0.26, th = 0.17, moss?: C): RoofS => ({
  kind,
  base,
  alt,
  tw,
  th,
  snow,
  moss,
});
export function lookFor(v: number, snow: number, set: 'warm' | 'cool' | 'rust' = 'warm'): Look {
  const sets: Record<string, Look[]> = {
    warm: [
      {
        plaster: P.cream,
        roof: roofOf('scallop', P.slate, P.slateAlt, snow, 0.3, 0.2),
        door: P.berry,
        trim: P.timber,
        shutter: P.pine,
        curtain: hex(0x8a3a30),
      },
      {
        plaster: P.ochre,
        roof: roofOf('scallop', P.tile, P.tileAlt, snow, 0.3, 0.2),
        door: P.pine,
        trim: P.timberDark,
        shutter: P.berry,
        curtain: hex(0xd9c79a),
      },
      {
        plaster: P.sage,
        roof: roofOf('scallop', P.slateWarm, P.slateAlt, snow, 0.3, 0.2, P.moss),
        door: P.indigo,
        trim: P.timber,
        shutter: P.indigo,
        curtain: hex(0xcfa06a),
      },
    ],
    cool: [
      {
        plaster: P.mist,
        roof: roofOf('scallop', P.slate, P.slateAlt, snow, 0.3, 0.2),
        door: P.berry,
        trim: P.timberGrey,
        shutter: P.indigo,
        curtain: hex(0xe2d3b0),
      },
      {
        plaster: P.linen,
        roof: roofOf('scallop', P.slateWarm, P.slateAlt, snow),
        door: P.indigo,
        trim: P.timberDark,
        shutter: P.berry,
        curtain: hex(0x8a3a30),
      },
      {
        plaster: P.rose,
        roof: roofOf('scallop', P.slate, P.slateAlt, snow, 0.3, 0.2),
        door: P.pine,
        trim: P.timber,
        shutter: P.pine,
        curtain: hex(0xe2d3b0),
      },
    ],
    rust: [
      {
        plaster: P.ochre,
        roof: roofOf('scallop', P.tile, P.tileAlt, snow),
        door: P.pine,
        trim: P.timber,
        shutter: P.pineDeep,
        curtain: hex(0xe2d3b0),
      },
      {
        plaster: P.rose,
        roof: roofOf('scallop', P.tile, P.tileAlt, snow, 0.3, 0.2, P.moss),
        door: P.indigo,
        trim: P.timberDark,
        shutter: P.berry,
        curtain: hex(0xd9c79a),
      },
      {
        plaster: P.cream,
        roof: roofOf('scallop', P.tileAlt, P.tile, snow),
        door: P.berry,
        trim: P.timber,
        shutter: P.pine,
        curtain: hex(0x8a3a30),
      },
    ],
  };
  return sets[set][((v % 3) + 3) % 3];
}
