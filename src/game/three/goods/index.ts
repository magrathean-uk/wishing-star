// One physical model per item. Building pieces and worn gear use the same
// geometry as the island. The caller owns the result, never the primitives.
import * as T from 'three';
import type { ItemDef } from '../../../core/types.ts';
import { parseTool, toolGeo } from '../cast/tools.ts';
import { cuirass, helmet } from '../equipment.ts';
import { modelFor } from '../scenery.ts';
import { bake, heldProp, Sculpture } from '../sculpt.ts';
import { bakery } from './bakery.ts';
import { finds } from './finds.ts';
import { fishModel } from './fish.ts';
import { gardenItem } from './garden.ts';
import { gift } from './gifts.ts';
import { materialItem } from './materials.ts';
import { treasure } from './treasures.ts';

function looseItem(id: string): T.BufferGeometry | null {
  const spec = parseTool(id);
  if (spec) {
    const root = new T.Group();
    const parts = toolGeo(spec);
    const paint = new T.MeshStandardMaterial({ vertexColors: true });
    root.add(new T.Mesh(parts.matte, paint), new T.Mesh(parts.metal, paint));
    if (parts.glow) root.add(new T.Mesh(parts.glow, new T.MeshBasicMaterial({ vertexColors: true })));
    // In the hero's hands the cord and hook are animated separately.
    // Include their resting forms in the miniature, viewed broadside.
    if (spec.kind === 'bow' || spec.kind === 'rod') {
      const lines = new Sculpture();
      if (spec.kind === 'bow') {
        lines.between(0xe7d8ae, [0, -0.86, -0.162], [0, 0.86, -0.162], 0.005);
        root.scale.set(1.38, 1, 1.72);
      } else {
        lines.between(0xe7e0bd, [0, 1.4, 0.19], [0, 0.865, 0.548], 0.005);
        lines.orb(0xe84128, 0, 0.845, 0.548, 0.051, 0.061, 0.051);
        lines.orb(0xffeee8, 0, 0.809, 0.548, 0.052, 0.041, 0.052);
        lines.post(0xbd862e, 0, 0.895, 0.548, 0.013, 0.098);
        root.scale.set(1.49, 1, 1.16);
      }
      root.add(lines);
    }
    const across =
      spec.kind === 'rod' ||
      spec.kind === 'bow' ||
      spec.kind === 'axe' ||
      spec.kind === 'pick' ||
      spec.kind === 'spade';
    root.rotation.set(0, across ? Math.PI * 0.5 : 0, spec.kind === 'bucket' ? 0 : -0.49, 'ZXY');
    return bake(root);
  }
  if (id.endsWith('_helmet')) return bake(helmet(id));
  if (id.endsWith('_armour')) return bake(cuirass(id, null));
  const found = finds(id);
  if (found) return found;
  const model = fishModel(id) ?? bakery(id) ?? gardenItem(id) ?? gift(id) ?? materialItem(id) ?? treasure(id);
  return model ? bake(model) : null;
}

/** Centred in a unit sphere. The caller chooses display size.
 * A pickup at her feet must remain visible through the camera cutaway. */
export function itemModel(item: ItemDef, winter: boolean): T.BufferGeometry | null {
  const p = item.place;
  const piece = p ? modelFor(item.id, p.w ?? 1, p.h ?? 1, 0, winter) : null;
  const geo = piece ? bake(piece) : looseItem(item.id);
  if (!geo) return null;
  const b = geo.boundingSphere!;
  const k = 1 / Math.max(0.001, b.radius);
  geo.translate(-b.center.x, -b.center.y, -b.center.z).scale(k, k, k);
  return heldProp(geo);
}
