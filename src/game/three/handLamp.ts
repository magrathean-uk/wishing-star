import * as T from 'three';
import { count, darkness } from '../../core/cond.ts';
import type { Game } from '../../core/types.ts';
import { Fire } from './fire.ts';
import type { Land } from './land.ts';
import { bake, Sculpture } from './sculpt.ts';

export function carryingLight(g: Game, land: Land): boolean {
  return (land.rock || (!land.room && darkness(g.s.time) > 0.32)) && count(g, 'torch') > 0;
}

const drop = 0.287;
const iron = 0x303945,
  bronze = 0xb67930,
  brass = 0xe6ad53;

/** Carry one of the bag's torches in a brass safety lamp. The hook follows
 * the posed hand exactly. The lantern hangs from it under gravity. */
export class HandLamp {
  readonly root = new T.Group();
  readonly centre = new T.Vector3();
  private readonly fire = new Fire();
  private readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private actor?: T.Group;
  private grip?: T.Object3D;
  private readonly mass = new T.Vector3();
  private readonly speed = new T.Vector3();
  private readonly delta = new T.Vector3();
  private readonly axis = new T.Vector3();
  private readonly down = new T.Vector3(0, -1, 0);
  constructor() {
    const body = new Sculpture();
    const y = -drop;
    body.ring(bronze, 0, -0.079, 0, 0.088);
    body.post(brass, 0, -0.151, 0, 0.037, 0.039);
    body.point(iron, 0, y + 0.122, 0, 0.127, 0.099);
    body.post(brass, 0, y + 0.089, 0, 0.121, 0.022);
    body.post(iron, 0, y - 0.112, 0, 0.118, 0.044);
    body.post(iron, 0, y - 0.069, 0, 0.059, 0.053);
    body.post(brass, 0, y - 0.134, 0, 0.127, 0.021);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4 + 0.63;
      body.post(bronze, 0.099 * Math.sin(a), y, 0.099 * Math.cos(a), 0.009, 0.187);
    }
    this.mesh = new T.Mesh(
      bake(body),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.21 }),
    );
    this.fire.candle(0, y - 0.069, 0);
    this.fire.candle(0, y - 0.066, 0.037);
    this.fire.candle(0.049, y - 0.071, -0.023);
    this.fire.candle(-0.046, y - 0.085, 0.026);
    this.fire.candle(0.022, y - 0.093, 0.019);
    this.fire.candle(-0.022, y - 0.093, -0.019);
    this.fire.bake();
    this.root.name = 'Carried light';
    this.root.add(this.mesh, this.fire.root);
    this.root.visible = false;
  }
  detach(): void {
    this.actor = undefined;
    this.grip = undefined;
    this.root.visible = false;
  }
  pose(actor: T.Group, t: number, dt: number, still: boolean): void {
    if (actor !== this.actor) {
      this.actor = actor;
      this.grip = actor.getObjectByName('handL');
      this.root.visible = false;
    }
    const grip = this.grip,
      elbow = grip?.parent,
      shoulder = elbow?.parent;
    if (!grip || !elbow || !shoulder) return;
    // The biped has written this frame's walk and breathing pose first.
    // Keep a little of the arm swing while she holds the hook forward.
    shoulder.rotation.x = -0.704 + 0.211 * shoulder.rotation.x;
    shoulder.rotation.z = 0.47 + 0.112 * shoulder.rotation.z;
    elbow.rotation.x = -0.942 + 0.107 * elbow.rotation.x;
    const pivot = grip.getWorldPosition(this.root.position);
    const delta = this.delta;
    const minimum = actor.matrixWorld.elements[13] + drop + 0.207;
    if (pivot.y < minimum && shoulder.parent) {
      // Lift the arm by its pitch, leaving the hook on the hand. The hand
      // travels on a circle about the shoulder's local X axis. Solve for
      // the required vertical component on that circle, including spine tilt.
      const axis = this.axis.setFromMatrixColumn(shoulder.parent.matrixWorld, 0).normalize();
      delta.setFromMatrixPosition(shoulder.matrixWorld).sub(pivot).negate();
      const y = delta.y - axis.y * delta.dot(axis);
      const forward = axis.x * delta.z - axis.z * delta.x;
      const reach = Math.hypot(y, forward);
      if (reach > 0.001 && forward > 0) {
        const angle = Math.asin(Math.min(1, (y + minimum - pivot.y) / reach));
        shoulder.rotation.x -= Math.min(1.29, angle - Math.atan2(y, forward));
        grip.getWorldPosition(pivot);
      }
    }
    if (still || !this.root.visible || this.mass.distanceToSquared(pivot) > 1.44) {
      this.speed.set(0, 0, 0);
      this.mass.copy(pivot);
    } else if (dt > 0) {
      // Small-angle pendulum, damped relative to the moving grip. Bound
      // each step so a slow frame cannot put the flame through the arm.
      const elapsed = Math.min(0.082, dt);
      const n = Math.ceil(120 * elapsed),
        h = elapsed / n;
      this.mass.y = pivot.y;
      for (let i = 0; i < n; i++) {
        delta.subVectors(this.mass, pivot).clampLength(0, drop * 0.47);
        this.speed.addScaledVector(delta, (-9.81 * h) / drop).multiplyScalar(1 - 3.8 * h);
        this.mass.copy(pivot).add(delta).addScaledVector(this.speed, h);
      }
    }
    delta.subVectors(this.mass, pivot);
    delta.y = 0;
    delta.clampLength(0, drop * 0.47);
    delta.y = -Math.sqrt(drop * drop - delta.lengthSq());
    this.centre.copy(pivot).add(delta);
    this.root.quaternion.setFromUnitVectors(this.down, delta.normalize());
    this.root.rotateY(actor.rotation.y);
    this.root.visible = true;
    this.fire.update(t, still);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.fire.dispose();
    this.root.clear();
    this.root.removeFromParent();
  }
}
