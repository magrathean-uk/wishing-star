// Package 90 (G, 28 Nov 2026, D111): "train ride should go all around ... train line grows as we fix bridges."
// The island railway, by hand: the stations (each beside the signpost of its place, named as the signpost is) and the
// sections of track between them. A section that crosses a broken bridge stays shut until that bridge is built.
// The track itself is laid round the trees and houses by tools/map/railway.ts into src/data/map/railway.json.
// Gum Tree Grove and Creeper Crater are not on the line: no walkable way leads in (webs and the crater's rim), so a
// train must not take her there either.

import type { MapObj, RailClear } from '../core/types.ts';

export interface StationHint {
  id: string;
  /** the signpost place it stands near; its label names the station */
  sign: string;
  /** the place to stand near, when not the signpost (home: by her cottage door) */
  near?: string;
}
export interface SectionHint {
  a: string;
  b: string;
  /** the flag that opens it (a bridge is built) */
  needs?: string;
  /** that bridge's barrier id */
  bridge?: string;
}

/** The order the station list shows them in: home and the Square first, then round the west and the east. */
export const STATIONS: StationHint[] = [
  { id: 'home', sign: 'sign_home', near: 'ellie_home' },
  { id: 'town', sign: 'sign_square' },
  { id: 'bay', sign: 'sign_bay' },
  { id: 'heeler', sign: 'sign_heeler' },
  { id: 'bing', sign: 'sign_bing' },
  { id: 'peppa', sign: 'sign_peppa' },
  { id: 'forest', sign: 'sign_forest' },
  { id: 'plains', sign: 'sign_plains' },
];

export const SECTIONS: SectionHint[] = [
  { a: 'home', b: 'town' },
  { a: 'home', b: 'bay' },
  { a: 'bay', b: 'heeler' },
  { a: 'heeler', b: 'bing', needs: 'slinky_bridge', bridge: 'slinky_gap' },
  { a: 'bing', b: 'home', needs: 'site_footbridge', bridge: 'footbridge' },
  { a: 'town', b: 'peppa', needs: 'site_north_bridge', bridge: 'north_bridge' },
  { a: 'peppa', b: 'forest', needs: 'site_raft', bridge: 'raft' },
  { a: 'forest', b: 'plains' },
  { a: 'plains', b: 'town', needs: 'site_east_bridge', bridge: 'east_bridge' },
];

/**
 * The island's map objects with what the railway tool cleared off the stations' ground applied: moved a little way
 * or left out. One helper for the game's content and the ground baker, so the painted ground (shadows) agrees.
 */
export function applyClear<O extends MapObj>(objs: O[], clear: RailClear[] | undefined): O[] {
  if (!clear?.length) return objs;
  const by = new Map(clear.map((c) => [c.id, c]));
  const out: O[] = [];
  for (const o of objs) {
    const c = by.get(o.id);
    if (!c) out.push(o);
    else if (c.x !== undefined && c.y !== undefined) out.push({ ...o, x: c.x, y: c.y });
  }
  return out;
}
