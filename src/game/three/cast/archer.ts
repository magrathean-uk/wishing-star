import * as T from 'three';
import { clamp, MeshBuilder, smooth } from './kit.ts';

const down = new T.Vector3(0, -1, 0);
const left = new T.Vector3(1, -0.57, 0);
const right = new T.Vector3(-1, 0.25, -0.46);
const up = new T.Vector3(0, 1, 0);

// Solve in torso coordinates. Each hand must actually reach its end of
// the drawn string, even for a hero with short arms and wide shoulders.
export class BowPose {
  private readonly inverse = new T.Quaternion();
  private readonly world = new T.Quaternion();
  private readonly turn = new T.Quaternion();
  private readonly before = new T.Quaternion();
  private readonly direction = new T.Vector3();
  private readonly pole = new T.Vector3();
  private readonly toElbow = new T.Vector3();
  private readonly toHand = new T.Vector3();
  private readonly axis = new T.Vector3();
  private readonly goal = new T.Vector3();
  private readonly mark = new T.Vector3();
  private readonly cord: T.Mesh;
  private readonly shaft: T.Mesh;
  private readonly line = new T.Group();
  constructor(holder: T.Group, mat: T.Material) {
    const geo = new MeshBuilder();
    geo.limb([0, 0, 0], [0, 1, 0], 0.0045, 0.0045, 0xffe9bc, { seg: 4, caps: false, ao: 0 });
    this.cord = new T.Mesh(geo.build('bowstring'), mat);
    this.cord.name = 'upper string';
    const lower = this.cord.clone();
    lower.name = 'lower string';
    const a = new MeshBuilder();
    a.limb([0, 0, 0], [0, 0, 0.89], 0.013, 0.011, 0xd3934c, { seg: 6, caps: false });
    a.box([0, 0.007, 0.081], [0.012, 0.063, 0.153], 0.005, 0xf8efe2);
    a.box([0, 0.007, 0.081], [0.063, 0.012, 0.153], 0.005, 0xc24b39);
    a.blade([0, 0, 0.86], [0, 0, 0.993], 0.05, 0.025, 0xdaeff7);
    this.shaft = new T.Mesh(a.build('nocked arrow'), mat);
    this.shaft.name = 'nocked arrow';
    holder.add(this.line);
    this.line.add(this.cord, lower, this.shaft);
  }

  private solve(
    shoulder: T.Group,
    elbow: T.Group,
    end: T.Vector3,
    bend: T.Vector3,
    l1: number,
    l2: number,
    gain: number,
  ): void {
    const d = clamp(end.length(), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.001);
    const n = this.direction.copy(end).normalize();
    const pole = this.pole.copy(bend).applyQuaternion(this.inverse);
    pole.addScaledVector(n, -pole.dot(n)).normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const first = this.toElbow.copy(n).multiplyScalar(along).addScaledVector(pole, out);
    const second = this.toHand.copy(n).multiplyScalar(d).sub(first).normalize();
    this.turn.setFromUnitVectors(down, first.normalize());
    shoulder.quaternion.slerp(this.turn, gain);
    second.applyQuaternion(this.turn.invert());
    elbow.quaternion.slerp(this.turn.setFromUnitVectors(down, second), gain);
  }

  set(
    swing: boolean,
    ph: number,
    holder: T.Group,
    hips: T.Group,
    spine: T.Group,
    shL: T.Group,
    elL: T.Group,
    shR: T.Group,
    elR: T.Group,
    l1: number,
    l2: number,
    shortBow = false,
  ): void {
    const weight = swing ? smooth(ph / 0.2) * (1 - smooth((ph - 0.72) / 0.26)) : 0;
    const draw = weight * smooth(ph / 0.47) * (1 - smooth((ph - 0.52) / 0.048));
    const reach = l1 + l2;
    const width = shL.position.x;
    const pull = 0.162 + draw * reach * 0.716;
    // Show the short bow in profile at rest. On aim the grip turns
    // into the plane of the shot, just like the player's full bow.
    holder.rotation.set(1.5, shortBow ? 0.86 : 0, 0);
    if (weight > 0.001) {
      this.world.multiplyQuaternions(hips.quaternion, spine.quaternion);
      this.inverse.copy(this.world).invert();
      // +Z is the shot direction. Move the grip just outside the sightline.
      const grip = this.goal
        .set(-0.379, 0.218, 1)
        .normalize()
        .multiplyScalar(reach * 0.984)
        .applyQuaternion(this.inverse);
      this.solve(shL, elL, grip, left, l1, l2, weight);
      this.axis.set(0, 0, 1).applyQuaternion(this.inverse);
      this.mark.copy(grip).addScaledVector(this.axis, -pull);
      this.mark.x += width * 2;
      this.solve(shR, elR, this.mark, right, l1, l2, weight);
      // Counter the lead wrist's rotation, keeping the string in the plane of the shot.
      this.before.copy(this.world).multiply(shL.quaternion).multiply(elL.quaternion).invert();
      holder.quaternion.slerp(this.before, weight);
    }
    this.line.visible = true;
    this.shaft.visible = swing && ph > 0.14 && ph < 0.53;
    this.shaft.position.set(-0.017, 0.033, -pull);
    const length = Math.hypot(0.86, pull - 0.162);
    for (let i = 0; i < 2; i++) {
      const mesh = this.line.children[i]!;
      mesh.position.set(0, 0, -pull);
      mesh.scale.y = length;
      mesh.quaternion.setFromUnitVectors(up, this.axis.set(0, i === 0 ? 0.86 : -0.86, pull - 0.162).normalize());
    }
  }
  hide() {
    this.line.visible = false;
  }
  dispose() {
    this.cord.geometry.dispose();
    this.shaft.geometry.dispose();
    this.line.removeFromParent();
  }
}
