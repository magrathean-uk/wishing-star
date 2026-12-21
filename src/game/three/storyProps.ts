// Attach props to the moving joints. Their lifetime is the shot, including
// when the player skips it, changes rooms, or leaves for the title.
import * as T from 'three';
import type { Game } from '../../core/types.ts';
import type { Players } from './actors.ts';
import { type CastActor, createActor } from './cast.ts';
import { bake, Sculpture } from './sculpt.ts';

function shorts() {
  const s = new Sculpture();
  const blue = 0x247dc1,
    cream = 0xffecb9;
  s.orb(blue, 0, 0.139, -0.021, 0.155, 0.103, 0.139);
  s.post(cream, 0, 0.104, -0.015, 0.154, 0.038);
  for (const side of [-1, 1]) {
    s.post(blue, side * 0.105, 0.233, -0.031, 0.082, 0.147).rotation.z = -side * 0.26;
    s.post(cream, side * 0.124, 0.298, -0.031, 0.085, 0.023).rotation.z = -side * 0.26;
    s.post(0x154269, side * 0.129, 0.309, -0.031, 0.065, 0.019).rotation.z = -side * 0.26;
    s.orb(cream, side * 0.023, 0.12, 0.142, 0.028, 0.013, 0.012).rotation.z = side * 0.31;
    s.between(cream, [0, 0.117, 0.143], [side * 0.027, 0.068, 0.158], 0.007);
  }
  return s;
}
function banana() {
  const s = new Sculpture();
  for (let i = 0; i <= 10; i++) {
    const u = i / 5 - 1;
    s.orb(
      i === 0 ? 0x834524 : 0xffc414,
      u * 0.31,
      u * u * 0.191,
      0,
      0.092 - Math.abs(u) * 0.047,
      0.099 - Math.abs(u) * 0.041,
      0.088 - Math.abs(u) * 0.039,
    );
  }
  s.between(0xd99a21, [0.305, 0.187, 0], [0.354, 0.288, 0], 0.035);
  s.orb(0x57351e, 0.36, 0.288, 0, 0.036, 0.02, 0.037);
  return s;
}
export class StoryProps {
  private rider?: CastActor;
  private accessory?: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private scene = '';
  update(g: Game, cast: Players, time: number, reduced: boolean) {
    const c = g.rt.cut;
    if (this.scene !== c?.id) {
      if (this.scene) this.dispose();
      if (!c) return;
      this.scene = c.id;
    }
    if (!c) return;
    const t = reduced ? 0 : time;
    if (this.scene === 'surprise_jockey') {
      const mount = c.actors.chicken;
      if (!mount) return;
      const body = cast.at(mount.k)?.getObjectByName('body');
      if (!body) return;
      if (!this.rider) {
        this.rider = createActor('zombie', 'biped', false);
        this.rider.root.name = 'Little rider';
        this.rider.root.scale.setScalar(0.65);
        this.rider.root.traverse((o) => {
          if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true;
        });
        // Start seated even if the bird comes on screen partway through its trot.
        this.rider.pose('idle', t - 0.4, 0, null, true, 'see', 0);
      }
      const m = this.rider;
      if (m.root.parent !== body) body.add(m.root);
      m.pose('idle', t, 0, null, reduced, 'see', 0);
      const hips = m.root.getObjectByName('hips')!;
      m.root.position.set(0, 0.21 - 0.65 * hips.position.y, -0.123);
      m.root.rotation.y = 0.077 * Math.sin(t * 4.3);
    } else if (this.scene === 'picnic') {
      const duck = c.actors.duck;
      if (!duck || duck.clip === 'walk') return;
      const head = cast.at(duck.k)?.getObjectByName('head');
      if (!head) return;
      this.prop(head, shorts).rotation.z = 0.15 + 0.14 * Math.cos(t * 5.2);
    } else if (this.scene === 'surprise_stampede') {
      const runner = Object.values(c.actors)[0];
      if (!runner || runner.hidden) {
        if (this.accessory) this.accessory.visible = false;
        return;
      }
      const fruit = this.prop(cast.root, banana);
      fruit.position.set(runner.x + 0.98, 1.06 + 0.156 * Math.sin(t * 9.1), runner.y + 0.1);
      fruit.rotation.set(0.16, 0.08, 0.17 * Math.cos(t * 7.6));
    }
  }
  private prop(parent: T.Object3D, build: () => Sculpture) {
    if (!this.accessory) {
      this.accessory = new T.Mesh(bake(build()), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 }));
      this.accessory.castShadow = true;
      this.accessory.name = build.name;
    }
    if (this.accessory.parent !== parent) parent.add(this.accessory);
    return this.accessory;
  }
  dispose() {
    this.rider?.root.removeFromParent();
    this.rider?.dispose();
    this.rider = undefined;
    this.accessory?.removeFromParent();
    this.accessory?.geometry.dispose();
    this.accessory?.material.dispose();
    this.accessory = undefined;
    this.scene = '';
  }
}
