import * as T from 'three';
import { createActor, type CastActor } from './cast.ts';
import type { Rings } from './rings.ts';
import { bake } from './sculpt.ts';

export function golemFigure(): T.Group {
  // The bag, building ghost and portrait use a still of the very same rig.
  const actor = createActor('snow_golem', 'biped', false);
  actor.pose('idle', 0.72, 0, null, true);
  const g = new T.Group();
  g.add(new T.Mesh(bake(actor.root), new T.MeshStandardMaterial({ vertexColors: true })));
  actor.dispose();
  return g;
}

/** Placed friends are furniture in the save. They occupy one tile and
 * greet the hero three tiles from their feet, like the original puppet. */
export class SnowFriends {
  readonly root = new T.Group();
  private readonly live = new Map<number, { actor: CastActor; frame: number }>();
  place(key: number, x: number, y: number, z: number, frame: number): void {
    let item = this.live.get(key);
    if (!item) {
      const actor = createActor('snow_golem', 'biped', false);
      actor.root.name = 'Snow friend';
      actor.root.traverse((o) => {
        if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true;
      });
      this.root.add(actor.root);
      item = { actor, frame };
      this.live.set(key, item);
    }
    item.frame = frame;
    item.actor.root.position.set(x, y, z);
  }
  trim(frame: number) {
    for (const [k, friend] of this.live)
      if (friend.frame !== frame) {
        friend.actor.root.removeFromParent();
        friend.actor.dispose();
        this.live.delete(k);
      }
  }
  draw(x: number, z: number, time: number, reduced: boolean, rings: Rings) {
    for (const [k, { actor }] of this.live) {
      const p = actor.root.position;
      // The old feet are 8px above the bottom of the 64px tile.
      const dx = x - p.x,
        dz = z - (p.z + 0.5 - 8 / 64);
      const near = dx * dx + dz * dz < 9;
      actor.pose(near ? 'wave' : 'idle', time + (k % 7) * 0.811, 0, null, reduced);
      rings.contact(p.x, p.y + 0.038, p.z, 0.457, 0.53);
    }
  }
  dispose() {
    this.trim(-1);
  }
}
