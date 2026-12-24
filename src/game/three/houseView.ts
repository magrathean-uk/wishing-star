// The follow camera cannot always stay out of a house: with the hero at the
// door and the view turned round, the shortest arm still ends indoors. Cutting
// the wall at a depth then leaves slices of it on the screen. Take the
// whole house out of the picture instead, and keep its shadow and its walls
// in the rules exactly as they are.
import type { Vector3, Vector4 } from 'three';

/** Houses made in one piece. Stalls and roofs on posts are open, and the mill and the lighthouse have moving parts. */
const HOUSES =
  /^(?:cottage|cafe|school|villager_house_[ab]|workshop|post_office|bing_house|peppa_house|nanny_nook|dollhouse|greenhouse|heeler_house)$/;
export const oneHouse = (type: string): boolean => HOUSES.test(type);

export interface HousePlot {
  /** the middle of the plot, which is also where the model stands */
  x: number;
  z: number;
  w: number;
  h: number;
  /** the height of the roof above sea level */
  top: number;
}

/** Leave this much air round the walls before a hidden house comes back, so that it never flickers at the edge. */
const CLEAR = 0.3;
const FADE = 0.18;
/** A wall this close to the lens fills the picture even when it does not stand in front of the hero. */
const TOUCH = 0.45;

/** Does the line from the hero to the camera touch the plot? A camera indoors counts too. */
export function blocksArm(plot: HousePlot, from: Vector3, eye: Vector3, margin = 0): boolean {
  let a = 0,
    b = 1;
  const slab = (p: number, q: number, low: number, high: number): boolean => {
    const d = q - p;
    if (Math.abs(d) < 1e-9) return p > low && p < high;
    const t = (low - p) / d,
      u = (high - p) / d;
    a = Math.max(a, Math.min(t, u));
    b = Math.min(b, Math.max(t, u));
    return a < b;
  };
  const w = plot.w / 2 + margin,
    h = plot.h / 2 + margin;
  return (
    slab(from.x, eye.x, plot.x - w, plot.x + w) &&
    slab(from.z, eye.z, plot.z - h, plot.z + h) &&
    slab(from.y, eye.y, -Infinity, plot.top + margin)
  );
}

/** Is the house in the way: between the hero and the camera, or right at the lens? */
const inTheWay = (p: HousePlot, from: Vector3, eye: Vector3, margin = 0): boolean =>
  blocksArm(p, from, eye, margin) || gap(p, eye) < TOUCH + margin;

/** The cut in front of the lens reaches this far. A house beyond it needs no care. */
const NEAR = 3;
const gap = (p: HousePlot, eye: Vector3): number =>
  Math.hypot(
    Math.max(0, Math.abs(eye.x - p.x) - p.w / 2),
    Math.max(0, Math.abs(eye.z - p.z) - p.h / 2),
    Math.max(0, eye.y - p.top),
  );

export class HouseView {
  /** X and Z of the house next to the camera, and in W how far it has faded. Below 0 there is none. */
  private readonly house: Vector4;
  constructor(house: Vector4) {
    this.house = house;
  }
  /** `eye` is left out for every camera that does not follow the hero. */
  update(plots: readonly HousePlot[], from: Vector3, eye: Vector3 | undefined, dt: number, instant: boolean): void {
    const { house } = this;
    if (!eye) {
      house.w = -1;
      return;
    }
    const current = plots.find((p) => house.w >= 0 && p.x === house.x && p.z === house.y);
    // The house that is hidden already keeps its turn, with the wider margin.
    const kept = current && house.w > 0 && inTheWay(current, from, eye, CLEAR) ? current : undefined;
    const blocked = kept ?? plots.find((p) => inTheWay(p, from, eye));
    let next = blocked ?? (house.w > 0 ? current : undefined);
    if (!next) {
      let best = NEAR;
      for (const p of plots) {
        const d = gap(p, eye);
        if (d < best) {
          best = d;
          next = p;
        }
      }
    }
    if (!next) {
      house.w = -1;
      return;
    }
    if (next !== current) house.set(next.x, next.z, 0, 0);
    const step = instant ? 1 : Math.min(Math.max(dt, 0), 0.1) / FADE;
    house.w = blocked ? Math.min(1, house.w + step) : Math.max(0, house.w - step);
  }
}
