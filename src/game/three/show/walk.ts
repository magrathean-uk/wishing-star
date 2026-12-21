import * as T from 'three';
import { changeTicks, entrance } from '../../../core/concert.ts';
import { smooth } from '../cast/kit.ts';

// The singer, her case and the audience share one stage coordinate system.
// Sample the path at the centre of a step to hold the planted foot in place.
export function enter(side: number, t: number, mark: T.Vector3) {
  const a = entrance;
  const approach = smooth((t - (side < 0 ? 0.22 : side > 0 ? 0.11 : 0)) / 2.7);
  const step = smooth((t - a.unpack) / 2.04);
  const join = smooth((t - a.power + 0.1) / 2.1);
  const parked = step * (1 - join);
  const aimed = side ? side * 1.66 + 0.136 : 0.199;
  const initial = side ? side * 5.27 : -3.87;
  const x = initial + (aimed - initial) * approach;
  const z = -1.16 + (side ? 1.49 : 2.06) * approach;
  const arrive = side === 1 ? -1.11 : 1.11;
  const talk = Math.atan2(-0.615 - aimed, 2.58 - z) * 0.76;
  const face = arrive + (talk - arrive) * smooth((approach - 0.6) / 0.4);
  const turn = smooth((t - a.unpack + 0.19) / 1.13);
  const angle = side ? face + (side * 1.46 - face) * turn : face * (1 - step);
  const yaw = angle * (1 - join) - side * 0.19 * join;
  mark.set(
    x * (1 - step) + side * (parked * 2.66 + join * 1.687),
    yaw,
    z * (1 - step) + (side ? -0.05 : 0.587) * parked + (side ? -0.21 : 0.62) * join,
  );
}
function change(from: number, to: number, t: number, mark: T.Vector3) {
  const p = smooth((t * 60) / changeTicks);
  const cross = Math.sin(Math.PI * p);
  const pos = from + (to - from) * p;
  // Outgoing lead takes the inner lane. The singer crossing both sides
  // crosses behind them while the incoming lead moves down the front.
  mark.set(
    pos * 1.687,
    Math.sign(to - from) * 1.24 * cross - pos * 0.19,
    (from === 0 ? 0.62 : -0.21) * (1 - p) +
      (to === 0 ? 0.62 : -0.21) * p +
      (Math.abs(from - to) === 2 ? -0.587 : to === 0 ? 0.369 : -0.108) * cross,
  );
}
type Limb = ReturnType<typeof findLimb>;
export function findLimb(root: T.Group, side: 'L' | 'R') {
  const part = (name: string) => root.getObjectByName(name + side)!;
  const knee = part('knee'),
    foot = part('ankle'),
    lower = part('elbow');
  return {
    sign: side === 'L' ? 1 : -1,
    upper: part('shoulder'),
    lower,
    hip: part('hip'),
    knee,
    foot,
    thigh: -knee.position.y,
    shin: -foot.position.y,
    arm: -lower.position.y,
    wrist: -part('hand').position.y,
  };
}
export function plant({ hip, knee, foot, thigh, shin }: Limb, out: number, down: number, forward: number, yaw: number) {
  const planar = Math.hypot(out, down),
    reach = Math.hypot(planar, forward);
  const bend = Math.acos(Math.max(-1, Math.min(1, (reach * reach - thigh * thigh - shin * shin) / (2 * thigh * shin))));
  const angle = -Math.atan2(forward, planar) - Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend));
  hip.rotation.set(angle, 0, Math.atan2(out, down), 'ZXY');
  knee.rotation.set(bend, 0, 0);
  foot.quaternion.copy(hip.quaternion).multiply(knee.quaternion).invert();
  foot.rotateY(yaw);
}

const down = new T.Vector3(0, -1, 0);
export class Footwork {
  private here = new T.Vector3();
  private then = new T.Vector3();
  private target = new T.Vector3();
  private reach = new T.Vector3();
  private pole = new T.Vector3();
  private point = new T.Vector3();
  private aim = new T.Quaternion();
  private elbow = new T.Quaternion();
  private roll = new T.Quaternion();
  walk(
    root: T.Group,
    hips: T.Object3D,
    pelvis: number,
    limbs: Limb[],
    side: number,
    t: number,
    floor: number,
    crouch: number,
    to?: number,
  ) {
    const changeover = to !== undefined;
    const at = (time: number, mark: T.Vector3) => (changeover ? change(side, to, time, mark) : enter(side, time, mark));
    const mark = this.here;
    at(t, mark);
    root.position.set(mark.x, floor + 0.013, mark.z);
    root.rotation.set(0, mark.y, 0);
    at(t + 0.13, this.then);
    at(t - 0.13, this.target);
    const pace = Math.min(1, this.target.distanceTo(this.then) * 2.3);
    const rate = changeover ? 3.33 : 3.14;
    const sway = Math.sin(Math.PI * t * rate);
    const tuck = (limbs[0]!.thigh + limbs[0]!.shin) * (1 - Math.cos(0.958 * crouch));
    const dip = 0.011 + tuck + pace * (0.031 + 0.055 * sway * sway);
    const away = 0.034 * pace * sway;
    hips.rotation.set(0, 0, 0);
    hips.position.set(away, pelvis - dip, -0.098 * crouch);
    for (const limb of limbs) {
      const sign = limb.sign,
        leg = limb.hip.position.x;
      const beat = (t * rate + (sign < 0 ? 1 : 0)) % 2;
      const time = t + (0.5 - beat + 2 * smooth(beat - 1)) / rate;
      const dst = this.then;
      at(time, dst);
      const stride = leg + sign * (0.027 + 0.021 * crouch);
      const dx = dst.x - mark.x + Math.cos(dst.y) * stride,
        dz = dst.z - mark.z - Math.sin(dst.y) * stride;
      const lift = 0.146 * pace * Math.max(0, -sign * sway) ** 2;
      const stepOn = !changeover && !side && sign === 1 ? smooth((t - entrance.rig - 0.39) / 1.07) : 0;
      const press = stepOn * (1 - smooth((t - entrance.power) / 0.69));
      const height = 0.137 * press + 0.11 * Math.sin(stepOn * Math.PI);
      const forward = dx * Math.sin(mark.y) + dz * Math.cos(mark.y) + 0.098 * crouch + 0.223 * press;
      plant(
        limb,
        dx * Math.cos(mark.y) - dz * Math.sin(mark.y) - leg - away,
        limb.thigh + limb.shin - dip - lift - height,
        forward,
        dst.y - mark.y,
      );
    }
  }

  // Reach a handle in world space. Solve the elbow in the shoulder's
  // parent frame, bending behind the wrist and away from the jacket.
  grip(limb: Limb, x: number, y: number, z: number, amount: number, fingertip = false) {
    if (!amount) return;
    const { upper, lower, arm, sign } = limb;
    // Cases sit in the palm. A key meets the end of the middle finger.
    const wrist = fingertip ? limb.wrist * (147 / 112) : limb.wrist * 1.096;
    const dir = this.target.set(x, y, z);
    upper.parent!.worldToLocal(dir);
    dir.sub(upper.position);
    const length = Math.max(0.001, Math.min(arm + wrist - 0.0001, dir.length()));
    dir.normalize();
    const along = (arm * arm + length * length - wrist * wrist) / (2 * length);
    const offset = Math.sqrt(Math.max(0, arm * arm - along * along));
    const outward = fingertip ? this.pole.set(sign * 0.67, 0.28, -0.44) : this.pole.set(sign * 0.47, -0.08, -1);
    outward.addScaledVector(dir, -outward.dot(dir)).normalize();
    const elbow = this.point.copy(dir).multiplyScalar(along).addScaledVector(outward, offset);
    const forearm = this.reach.copy(dir).multiplyScalar(length).sub(elbow).normalize();
    const a = this.aim.setFromUnitVectors(down, elbow.normalize());
    upper.quaternion.slerp(a, amount);
    forearm.applyQuaternion(a.invert());
    const q = this.elbow.setFromUnitVectors(down, forearm);
    if (fingertip) q.multiply(this.roll.setFromAxisAngle(down, -sign * 1.08));
    lower.quaternion.slerp(q, amount);
  }
}
