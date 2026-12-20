// Coverage, bounds, budget and determinism checks for makeHouse. Pure data in, report out (no DOM, no GL).
import * as THREE from 'three';
import { makeHouse } from '../src/game/three/houses.ts';
import { DOOR_DX } from '../src/game/three/houses/common.ts';

export interface HouseCase {
  id: string;
  w: number;
  h: number;
}
export interface HouseReport {
  id: string;
  variant: number;
  winter: boolean;
  tris: number;
  meshes: number;
  ms: number;
  size: [number, number, number];
  over: number;
}

/** Every id this module owns, with the footprint the map data gives it. */
export const HOUSE_CASES: readonly HouseCase[] = [
  { id: 'cottage', w: 5, h: 4 },
  { id: 'workshop', w: 5, h: 4 },
  { id: 'post_office', w: 5, h: 4 },
  { id: 'school', w: 6, h: 4 },
  { id: 'cafe', w: 5, h: 4 },
  { id: 'dollhouse', w: 5, h: 4 },
  { id: 'nanny_nook', w: 4, h: 3 },
  { id: 'greenhouse', w: 4, h: 3 },
  { id: 'heeler_house', w: 6, h: 4 },
  { id: 'bing_house', w: 5, h: 4 },
  { id: 'peppa_house', w: 4, h: 4 },
  { id: 'treehouse', w: 4, h: 4 },
  { id: 'villager_house_a', w: 4, h: 4 },
  { id: 'villager_house_b', w: 4, h: 4 },
  { id: 'lighthouse', w: 3, h: 4 },
  { id: 'lookout', w: 3, h: 3 },
  { id: 'mine_mouth', w: 4, h: 3 },
  { id: 'hall_gate', w: 4, h: 3 },
  { id: 'windmill', w: 3, h: 2 },
  { id: 'bandstand', w: 6, h: 2 },
  { id: 'stall', w: 3, h: 2 },
  { id: 'night_stall', w: 3, h: 2 },
  { id: 'market_awning', w: 3, h: 2 },
];
export const NOT_OURS: readonly string[] = [
  'oak',
  'pine',
  'slide',
  'swing_set',
  'well',
  'bush',
  'fence',
  'great_tree',
  'nope',
  '',
];

export const MAX_TRIS = 18000;
/** how far (world units) anything may poke past the footprint rectangle */
export const FOOT_TOL = 0.06;

function fingerprint(g: THREE.Group): string {
  let h = 2166136261;
  let n = 0;
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const a = m.geometry.getAttribute('position');
    const c = m.geometry.getAttribute('color');
    for (let i = 0; i < a.array.length; i += 7) h = Math.imul(h ^ Math.round((a.array[i] as number) * 1000), 16777619);
    for (let i = 0; i < c.array.length; i += 11) h = Math.imul(h ^ Math.round((c.array[i] as number) * 1000), 16777619);
    n += a.count;
  });
  return `${h >>> 0}:${n}`;
}

/** Throws with a readable list of problems, or returns one report row per id/variant/winter. */
export function checkHouses(): HouseReport[] {
  const problems: string[] = [];
  const rows: HouseReport[] = [];
  const mats = new Set<THREE.Material>();
  for (const id of NOT_OURS) if (makeHouse(id, 3, 3, 0, false) !== null) problems.push(`${id}: expected null`);
  for (const cs of HOUSE_CASES) {
    for (let variant = 0; variant < 3; variant++)
      for (const winter of [false, true]) {
        const tag = `${cs.id} v${variant}${winter ? ' winter' : ''}`;
        const t0 = performance.now();
        const g = makeHouse(cs.id, cs.w, cs.h, variant, winter);
        const ms = performance.now() - t0;
        if (!g) {
          problems.push(`${tag}: null`);
          continue;
        }
        if (g.position.lengthSq() !== 0 || g.rotation.x !== 0 || g.scale.x !== 1)
          problems.push(`${tag}: group not at identity`);
        let tris = 0;
        let meshes = 0;
        g.updateMatrixWorld(true);
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (o === g) return;
          if (!m.isMesh) {
            problems.push(`${tag}: non-mesh child ${o.type}`);
            return;
          }
          meshes++;
          const mat = m.material as THREE.Material;
          if (Array.isArray(m.material)) problems.push(`${tag}: multi material`);
          if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshBasicMaterial))
            problems.push(`${tag}: bad material ${mat.type}`);
          if (mat.transparent || mat.alphaTest > 0) problems.push(`${tag}: transparent material`);
          if ((mat as THREE.MeshStandardMaterial).map) problems.push(`${tag}: material map`);
          mats.add(mat);
          if (m.scale.x < 0 || m.scale.y < 0 || m.scale.z < 0) problems.push(`${tag}: negative scale`);
          const geo = m.geometry;
          const pos = geo.getAttribute('position');
          const nor = geo.getAttribute('normal');
          const col = geo.getAttribute('color');
          if (!nor || !col) problems.push(`${tag}: missing normal/color`);
          for (let i = 0; i < pos.array.length; i++)
            if (!Number.isFinite(pos.array[i] as number)) {
              problems.push(`${tag}: non-finite position`);
              break;
            }
          for (let i = 0; i < col.array.length; i++)
            if (!Number.isFinite(col.array[i] as number)) {
              problems.push(`${tag}: non-finite colour`);
              break;
            }
          const idx = geo.index;
          if (!idx) problems.push(`${tag}: not indexed`);
          else {
            for (let i = 0; i < idx.count; i++)
              if ((idx.array[i] as number) >= pos.count) {
                problems.push(`${tag}: index out of range`);
                break;
              }
            tris += idx.count / 3;
          }
        });
        if (meshes === 0 || meshes > 3) problems.push(`${tag}: ${meshes} meshes`);
        if (tris > MAX_TRIS) problems.push(`${tag}: ${tris} triangles over budget`);
        const bb = new THREE.Box3().setFromObject(g);
        const sz = bb.getSize(new THREE.Vector3());
        const over = Math.max(-bb.min.x - cs.w / 2, bb.max.x - cs.w / 2, -bb.min.z - cs.h / 2, bb.max.z - cs.h / 2);
        if (over > FOOT_TOL)
          problems.push(
            `${tag}: pokes ${over.toFixed(2)} past the ${cs.w}x${cs.h} footprint (x ${bb.min.x.toFixed(2)}..${bb.max.x.toFixed(2)}, z ${bb.min.z.toFixed(2)}..${bb.max.z.toFixed(2)})`,
          );
        if (bb.min.y < -0.02) problems.push(`${tag}: below the floor (${bb.min.y.toFixed(2)})`);
        if (bb.min.y > 0.05) problems.push(`${tag}: floating (${bb.min.y.toFixed(2)})`);
        if (sz.y < 1.5 || sz.y > 8.5) problems.push(`${tag}: odd height ${sz.y.toFixed(2)}`);
        if (cs.id in DOOR_DX && cs.w - 1 < DOOR_DX[cs.id]) problems.push(`${tag}: door offset outside footprint`);
        if (variant === 0 && !winter) {
          const again = makeHouse(cs.id, cs.w, cs.h, 0, false);
          if (!again || fingerprint(again) !== fingerprint(g)) problems.push(`${tag}: not deterministic`);
        }
        if (variant === 1 && makeHouse(cs.id, cs.w, cs.h, 4, winter) === null)
          problems.push(`${tag}: variant 4 should wrap`);
        rows.push({ id: cs.id, variant, winter, tris, meshes, ms, size: [sz.x, sz.y, sz.z], over });
      }
  }
  if (mats.size > 3) problems.push(`more than 3 shared materials in use (${mats.size})`);
  if (problems.length) throw new Error(`house checks failed:\n${problems.join('\n')}`);
  return rows;
}
