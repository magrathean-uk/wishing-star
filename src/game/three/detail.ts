import type { Framing } from './camera.ts';
import { HOUSE_TYPES } from './houses.ts';

// Only shapes with a second recipe can enter these batches. Keep the fruit
// on interactive trees, and never swap actors, tools or collision objects.
const buildings = new Set(HOUSE_TYPES);
export const canopyTrees = /^(?:oak|dark_oak|pine|birch|gum_tree|mallee|poinciana)$/;
const smallProps = /^(?:plot_fence|fence|stone_wall|stick_pile|driftwood|mushroom|present_pile)$/;
const lamps =
  /^(?:torch|torch_stand|campfire|garden_light|gate_light|lamp_post|lantern|lantern_string|fairy_lights|pond_lantern)$/;
const reaches = new Map<string, number | 'building' | undefined>();
function reach(type: string, w: number, h: number): number | undefined {
  if (!reaches.has(type)) reaches.set(type, reachOf(type));
  const known = reaches.get(type);
  return known === 'building' ? Math.max(w, h) * 0.5 + 1.25 : known;
}
function reachOf(type: string): number | 'building' | undefined {
  if (canopyTrees.test(type)) return 0;
  if (type === 'great_tree' || type === 'great_tree_lit') return 5;
  if (smallProps.test(type)) return -2;
  if (lamps.test(type)) return -1.4;
  if (buildings.has(type)) return 'building';
  return;
}

export class DistanceDetail {
  private previous = new Map<string, boolean>();
  private current = new Map<string, boolean>();
  private range = 0;
  private eyeX = 0;
  private eyeZ = 0;
  private x = 0;
  private z = 0;
  // Distance to the next switch. Positive values queue the second model
  // for a spare frame, without making a second visible instance.
  prepare = 0;
  begin(frame: Framing, range: number) {
    const old = this.previous;
    old.clear();
    this.previous = this.current;
    this.current = old;
    this.range = range;
    const yaw = (frame.yaw * Math.PI) / 180;
    this.x = frame.x;
    this.z = frame.z;
    this.eyeX = frame.x + Math.sin(yaw) * (frame.distance ?? 0);
    this.eyeZ = frame.z + Math.cos(yaw) * (frame.distance ?? 0);
  }
  distant(type: string, x: number, z: number, w: number, h: number): boolean | undefined {
    this.prepare = 0;
    if (!this.range) return;
    const pad = reach(type, w, h);
    if (pad === undefined) return;
    if (this.range === Infinity) return false;
    // Protect the entire reach of the interaction button even when the
    // camera pulls back on a train or in combat.
    const dx = x - this.x,
      dz = z - this.z;
    const near = dx * dx + dz * dz < (3.85 + Math.max(0, pad)) ** 2;
    const key = type + '/' + x + '/' + z;
    const last = this.previous.get(key);
    const threshold = this.range + pad + (last === undefined ? 0 : last ? -1 : 1);
    const gap = Math.hypot(x - this.eyeX, z - this.eyeZ) - threshold;
    const far = !near && gap > 0;
    this.current.set(key, far);
    if (Math.abs(gap) < 2.8) this.prepare = Math.abs(gap) + 0.01;
    return far;
  }
}
