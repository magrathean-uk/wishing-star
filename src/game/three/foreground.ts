import { MathUtils, Mesh, type Material, type Object3D, type Vector3 } from 'three';
import type { Follow } from './follow.ts';

/** Follow the line from the camera to the visible part of the hero.
 * A short pet at our feet, or a friend beside us, should stay solid. */
export function foregroundOpacity(view: Follow, feet: Vector3, height: number): number {
  const { pivot, lens, distance } = view;
  if (distance < 0.1) return 1;
  const dx = feet.x - pivot.x,
    dz = feet.z - pivot.z;
  const ex = (lens.position.x - pivot.x) / distance,
    ez = (lens.position.z - pivot.z) / distance;
  const along = dx * ex + dz * ez;
  if (along <= -0.12 || along > distance + 1) return 1;
  const t = Math.min(1, along / distance);
  const side = Math.abs(dx * ez - dz * ex);
  const span = Math.min(1.2, height * 0.31) + 0.28 * (1 - t);
  if (side >= span) return 1;
  const line = MathUtils.lerp(pivot.y, lens.position.y, t);
  const smooth = MathUtils.smoothstep;
  const cover =
    smooth(along, -0.12, 0.14) *
    (1 - smooth(side, span * 0.38, span)) *
    smooth(feet.y + height - line + (1 - t) * 0.9, -0.25, 0.42) *
    (1 - smooth(feet.y - line, -0.15, 0.34));
  return 1 - cover * 0.86;
}

interface Part {
  part: Mesh;
  source: Material;
  copy: Material;
  shadow: boolean;
}

/** Two actors can share every material. Keep temporary translucent copies
 * local to one actor, and put the originals back as soon as it passes. */
export class ActorFade {
  private copies?: Map<Material, Material>;
  private parts?: Part[];
  private amount = 1;

  set(root: Object3D, amount: number) {
    if (amount > 0.998) amount = 1;
    if (amount === this.amount) return;
    if (!this.parts || !this.copies) {
      const parts: Part[] = [];
      const copies = new Map<Material, Material>();
      root.traverse((part) => {
        if (!(part instanceof Mesh) || Array.isArray(part.material)) return;
        const source: Material = part.material;
        let copy = copies.get(source);
        if (!copy) {
          copy = source.clone();
          copy.transparent = true;
          copies.set(source, copy);
        }
        parts.push({ part, source, copy, shadow: part.castShadow });
      });
      this.parts = parts;
      this.copies = copies;
    }
    if (amount === 1 || this.amount === 1) {
      for (const { part, source, copy, shadow } of this.parts) {
        part.material = amount === 1 ? source : copy;
        part.castShadow = amount === 1 && shadow;
      }
    }
    if (amount < 1) for (const [source, copy] of this.copies) copy.opacity = source.opacity * amount;
    this.amount = amount;
  }

  dispose() {
    if (this.copies) for (const copy of this.copies.values()) copy.dispose();
  }
}
