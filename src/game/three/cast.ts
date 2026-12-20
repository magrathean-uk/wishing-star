// The cast factory: createActor(id, body, hero) builds an animated, merged-geometry actor.
//
//  - root is based at the feet and faces +Z. The lead owns root.position / root.rotation.y; only children animate.
//  - pose(clip, time, phase, tool, reduced) is allocation free. `time` is continuous seconds (idle, walk, talk, wave, fish,
//    cheer, hop, dizzy, calm, sleep, look); `phase` is 0..1 elapsed for one-shot clips (swing, attack, hurt).
//  - Geometry is cached per (id, body, hero) with a reference count; a few released designs stay warm so mobs that
//    spawn and despawn do not rebuild. Materials and tool geometry are shared and freed with the last actor.
//  - dispose() is safe to call twice and never frees what another actor still uses.
import type * as THREE from 'three';
import type { Gesture } from './playground.ts';
import type { BodyType, Clip } from '../../core/types.ts';
import { assembleBiped, type ActorImpl } from './cast/biped.ts';
import {
  assembleBird,
  assembleBlob,
  assembleQuad,
  assembleSpider,
  buildBird,
  buildBlob,
  buildQuad,
  buildSpider,
} from './cast/beasts.ts';
import { buildEllieParts } from './cast/ellie.ts';
import { acquireShared, releaseShared, type Mats } from './cast/kit.ts';
import { buildLookParts } from './cast/people.ts';
import { heightFor, specFor } from './cast/roster.ts';

export interface CastActor {
  root: THREE.Group;
  pose(
    clip: Clip,
    time: number,
    phase: number,
    tool: string | null,
    reduced: boolean,
    gesture?: Gesture,
    beat?: number,
  ): void;
  dispose(): void;
}

interface Entry {
  key: string;
  make: (mats: Mats, geos: THREE.BufferGeometry[]) => ActorImpl;
  geos: Set<THREE.BufferGeometry> | null;
  refs: number;
  tris: number;
  draws: number;
}

const live = new Map<string, Entry>();
const warm: Entry[] = [];
const WARM_MAX = 6;

function freeEntry(e: Entry): void {
  if (e.geos) for (const g of e.geos) g.dispose();
  e.geos = null;
}

function entryFor(id: string, body: BodyType, hero: boolean): Entry {
  const key = `${id}|${body}|${hero ? 1 : 0}`;
  const hit = live.get(key);
  if (hit) return hit;
  const wi = warm.findIndex((w) => w.key === key);
  if (wi >= 0) {
    const e = warm.splice(wi, 1)[0]!;
    live.set(key, e);
    return e;
  }
  const spec = specFor(id, body, hero);
  let make: Entry['make'];
  switch (spec.fam) {
    case 'ellie': {
      const parts = buildEllieParts();
      make = (m, g) => assembleBiped(parts, m, g);
      break;
    }
    case 'biped': {
      const parts = buildLookParts(spec.look);
      make = (m, g) => assembleBiped(parts, m, g);
      break;
    }
    case 'quad': {
      const parts = buildQuad(spec.look);
      make = (m, g) => assembleQuad(parts, m, g);
      break;
    }
    case 'bird': {
      const parts = buildBird(spec.look);
      make = (m, g) => assembleBird(parts, m, g);
      break;
    }
    case 'blob': {
      const parts = buildBlob(spec.look);
      make = (m, g) => assembleBlob(parts, m, g);
      break;
    }
    default: {
      const parts = buildSpider(spec.look);
      make = (m, g) => assembleSpider(parts, m, g);
    }
  }
  const e: Entry = { key, make, geos: null, refs: 0, tris: 0, draws: 0 };
  live.set(key, e);
  return e;
}

function release(e: Entry): void {
  e.refs--;
  if (e.refs > 0) return;
  live.delete(e.key);
  warm.push(e);
  while (warm.length > WARM_MAX) freeEntry(warm.shift()!);
}

/** Frees every warm (idle) design. Call on scene teardown if you want the memory back at once. */
export function trimCastCache(): void {
  while (warm.length) freeEntry(warm.pop()!);
}

/** Natural model height in world units for an id (Ellie 1.65). The lead may scale root to the data's `tall`. */
export function castHeight(id: string, body: BodyType): number {
  return heightFor(id, body);
}

/** Stats for the budget report: triangles and draw calls of a fresh actor of this design. */
export function castStats(id: string, body: BodyType, hero: boolean): { tris: number; draws: number } {
  const a = createActor(id, body, hero);
  const e = live.get(`${id}|${body}|${hero ? 1 : 0}`)!;
  const r = { tris: e.tris, draws: e.draws };
  a.dispose();
  return r;
}

export function createActor(id: string, body: BodyType, hero: boolean): CastActor {
  const mats = acquireShared();
  const e = entryFor(id, body, hero);
  e.refs++;
  const geos: THREE.BufferGeometry[] = [];
  const impl = e.make(mats, geos);
  if (!e.geos) {
    e.geos = new Set(geos);
    // the dizzy-star and tool geometries are shared elsewhere and must not be freed with this design
    for (const g of [...e.geos]) if (g.name === 'dizzy' || g.name.startsWith('tool.')) e.geos.delete(g);
    e.tris = impl.tris;
    e.draws = impl.draws;
  }
  let dead = false;
  return {
    root: impl.root,
    pose(clip, time, phase, tool, reduced, gesture, beat) {
      if (dead) return;
      impl.pose(clip, time, phase, tool, reduced, gesture, beat);
    },
    dispose() {
      if (dead) return;
      dead = true;
      impl.dispose();
      release(e);
      releaseShared();
    },
  };
}
