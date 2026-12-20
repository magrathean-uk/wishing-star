import * as T from 'three';
import type { Actor, Game, Input, Pt } from '../../core/types.ts';
import type { Players } from './actors.ts';
import type { CameraRig } from './camera.ts';
import { type Land, submerged, WATER } from './land.ts';
import type { Scenery } from './scenery.ts';
import type { Rings } from './rings.ts';
import { Walk, clickAt } from './walk.ts';

// Intersect the live orthographic view with the same crowned decks and
// sloping river banks the hero stands on. Coordinates are the 1920px HUD's.
export function floorAt(rig: CameraRig, land: Land, pt: Pt): Pt {
  const dir = rig.camera.getWorldDirection(new T.Vector3());
  const p = new T.Vector3(pt.x / 960 - 1, 1 - pt.y / 540, 0).unproject(rig.camera);
  let height = 0;
  for (let i = 0; i < 5; i++) {
    p.addScaledVector(dir, (height - p.y) / dir.y);
    height = land.height(p.x, p.z);
  }
  return { x: p.x - rig.offsetX, y: p.z - rig.offsetZ };
}

type Cast = Pick<Players, 'at' | 'height'>;
type ScreenCover = Pick<Scenery, 'occludes'>;

function underMouse(g: Game, rig: CameraRig, cast: Cast, pt: Pt, cover: ScreenCover): Actor | 'hero' | null {
  let selected: Actor | 'hero' | null = null;
  let best = Infinity;
  const ray = new T.Raycaster();
  ray.setFromCamera(new T.Vector2(pt.x / 960 - 1, 1 - pt.y / 540), rig.camera);
  const hits: T.Intersection[] = [];
  const hit = (actor?: Actor) => {
    const k = actor?.k ?? 0;
    const model = cast.at(k);
    if (!model) return;
    const { x, y, z } = model.position,
      h = cast.height(k);
    const feet = rig.project(x, z, y),
      crown = rig.project(x, z, y + h);
    const radius = (1920 / rig.width) * T.MathUtils.clamp(h * 0.21, 0.285, 0.48);
    const dy = Math.max(0, crown.y + radius * 0.62 - pt.y, pt.y - feet.y + radius * 0.63);
    const d = Math.hypot(feet.x - pt.x, dy) / radius;
    if (d >= 1) return;
    // The generous touch target includes gaps between arms and feet. Prefer
    // an actual visible face over an overlapping margin, then the nearer one.
    ray.far = Infinity;
    hits.length = 0;
    model.traverseVisible((o) => {
      if (o instanceof T.Mesh) o.raycast(ray, hits);
    });
    let distance = Infinity;
    for (const h of hits) distance = Math.min(distance, h.distance);
    const depth =
      distance === Infinity
        ? new T.Vector3(x, y + h * 0.5, z).sub(ray.ray.origin).dot(ray.ray.direction) - h * 0.21
        : distance;
    const score = distance === Infinity ? rig.camera.far + d : distance;
    if (score >= best) return;
    ray.far = depth - 0.025;
    if (actor && cover.occludes(ray, rig.camera)) return;
    selected = actor ?? 'hero';
    best = score;
  };
  hit();
  for (const group of [g.rt.npcs, g.rt.mobs, g.rt.beasts]) for (const a of group) hit(a);
  return selected;
}

export class PointControl {
  readonly walk = new Walk();
  private building: Pt | null = null;
  private buildSteps = 0;
  cancel() {
    this.walk.clear();
    this.building = null;
  }
  // true asks the existing action key to deal with the click.
  tap(g: Game, rig: CameraRig, cast: Cast, land: Land, pt: Pt, cover: ScreenCover): boolean {
    this.cancel();
    const { rt } = g;
    if (rt.mode === 'build' && rt.build) {
      const tile = floorAt(rig, land, pt);
      const x = Math.floor(tile.x),
        y = Math.floor(tile.y);
      if (x === rt.build.cx && y === rt.build.cy) return true;
      this.building = { x, y };
      this.buildSteps = 0;
      return false;
    }
    if (rt.mode !== 'play' || rt.fun || rt.act || rt.train || rt.look) return true;
    const actor = underMouse(g, rig, cast, pt, cover);
    if (actor === 'hero') return true;
    const dest = actor ? { x: actor.x, y: actor.y, kind: 'actor' as const, actor } : clickAt(g, floorAt(rig, land, pt));
    if (dest) this.walk.request(g, dest);
    return false;
  }
  input(g: Game, keys: Input): void {
    if (this.building) {
      const b = g.rt.build;
      if (
        !b ||
        g.rt.mode !== 'build' ||
        g.rt.paused ||
        keys.act ||
        keys.use ||
        keys.back ||
        keys.mx ||
        keys.my ||
        keys.cmd ||
        ++this.buildSteps > 60 ||
        (b.cx === this.building.x && b.cy === this.building.y)
      )
        this.building = null;
      else if (this.buildSteps % 2) {
        keys.mx = Math.sign(this.building.x - b.cx);
        keys.my = Math.sign(this.building.y - b.cy);
      }
      return;
    }
    this.walk.step(g, keys);
  }
  show(g: Game, land: Land, rings: Rings, reduced: boolean): void {
    const walk = this.walk;
    const goal = walk.marker;
    if (!goal || g.rt.mode !== 'play' || g.rt.paused) return;
    const alpha = walk.aim ? 1 : Math.max(0, 1 - walk.age / 0.45);
    const colour = walk.refused ? 0xff704b : walk.aim?.kind === 'walk' ? 0xffed99 : 0xffc046;
    const t = reduced ? 0 : walk.age;
    const water = land.tile(goal.x, goal.y);
    const y = submerged(water) && water !== 'b' ? WATER : land.height(goal.x, goal.y);
    rings.add(goal.x, y + 0.055, goal.y, 0.33 + 0.05 * Math.cos(t * 9), colour, alpha, 0.135, 0, 0.058);
    rings.add(goal.x, y + 0.058, goal.y, 0.13 + 0.24 * ((t * 1.86) % 1), colour, alpha * 0.45, 0.18, 0, 0.022);
    let x = g.s.x,
      z = g.s.y,
      n = 0;
    for (const p of walk.remaining()) {
      const len = Math.hypot(p.x - x, p.y - z);
      for (let d = 0.48; d < len - 0.29 && n < 28; d += 0.43, n++) {
        const u = x + ((p.x - x) * d) / len,
          v = z + ((p.y - z) * d) / len;
        rings.add(u, land.height(u, v) + 0.057, v, 0.048, colour, 0.85, 1);
      }
      x = p.x;
      z = p.y;
    }
  }
}
