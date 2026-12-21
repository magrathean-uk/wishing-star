// A cue sheet in beats, shared by the choreography, the lights and the camera.
// Keeping the poses a function of the playhead makes a pause or seek exact.
import type * as T from 'three';
import { type Song, entrance, songLength, changeTicks } from '../../../core/concert.ts';
import type { CastActor } from '../cast.ts';
import { atInstrument, Note, rackX, rackZ } from './instruments.ts';
import { Footwork, findLimb, plant } from './walk.ts';

export const TAU = Math.PI * 2;
export function ease(n: number) {
  const t = Math.max(0, Math.min(n, 1));
  return t * t * (3 - 2 * t);
}
// Beat positions measured against the three cuts. Golden has an edit
// at its quiet bridge. Ease back to the downbeat before the last chorus.
export function beatAt(song: Song, time: number) {
  const delay = song.id === 'golden' ? 0.061 + 0.137 * ease((time - 98) / 24) : song.id === 'soda-pop' ? 0.18 : 0;
  return Math.max(0, ((time - delay) * song.bpm) / 60);
}
export function chorus(song: Song, b: number) {
  if (song.id === 'golden') return (b >= 124 && b < 188) || (b >= 256 && b < 355);
  if (song.id === 'soda-pop') return (b >= 36 && b < 74) || (b >= 124 && b < 162) || b >= 244;
  return (b >= 47 && b < 109) || (b >= 176 && b < 244) || b >= 318;
}
function gentle(song: Song, b: number) {
  if (song.id === 'golden') return b < 29 || (b >= 193 && b < 239) || b > 357;
  return song.id === 'takedown' && b >= 244 && b < 282;
}

// Soften the boundaries of a quiet verse over two beats. Switching
// intensity at a single beat moves both the arms and the planted feet.
function softness(song: Song, b: number) {
  const after = (cue: number) => ease((b - cue + 1) / 2);
  if (song.id === 'golden') return 1 - after(29) + after(193) - after(239) + after(357);
  return song.id === 'takedown' ? after(244) - after(282) : 0;
}

// The arms trace a series of poses. Rotations are relative to a hanging arm.
// [upper arm out, reach, elbow bend, forearm out]
const actions = {
  waist: [0.77, 0.1, 1.2, -1.7],
  side: [1.47, 0.12, 0.13, 0.12],
  frame: [1.13, 0.23, 0.4, 2.38],
  heart: [0.31, 0.76, 1.09, -0.84],
  wave: [1.46, 0.08, 0.25, 1.3],
  punch: [0.49, 1.48, 0.13, 0.14],
  sky: [2.26, 0.16, 0.07, 0.22],
  low: [0.48, 0.13, 0.17, 0.06],
  pump: [0.85, 0.72, 1.33, 0.55],
} as const;
type Act = keyof typeof actions;
// One paired pose per beat. Use both sides of the stage as mirrors.
type Figure = [Act, Act][];
const step: Figure = [
  ['waist', 'side'],
  ['heart', 'pump'],
  ['wave', 'waist'],
  ['side', 'low'],
  ['pump', 'heart'],
  ['low', 'wave'],
  ['sky', 'side'],
  ['heart', 'heart'],
];
const switchStep: Figure = [
  ['sky', 'waist'],
  ['sky', 'sky'],
  ['punch', 'punch'],
  ['low', 'side'],
  ['waist', 'sky'],
  ['sky', 'sky'],
  ['side', 'side'],
  ['pump', 'pump'],
];
const waltz: Figure = [
  ['heart', 'heart'],
  ['heart', 'heart'],
  ['side', 'low'],
  ['sky', 'side'],
  ['wave', 'sky'],
  ['side', 'sky'],
  ['low', 'side'],
  ['low', 'low'],
];
const pop: Figure = [
  ['punch', 'waist'],
  ['waist', 'punch'],
  ['heart', 'heart'],
  ['frame', 'frame'],
  ['side', 'waist'],
  ['waist', 'side'],
  ['wave', 'wave'],
  ['pump', 'pump'],
];
const seven: Figure = [
  ['pump', 'punch'],
  ['punch', 'pump'],
  ['pump', 'pump'],
  ['side', 'waist'],
  ['sky', 'low'],
  ['low', 'sky'],
  ['sky', 'sky'],
  ['low', 'low'],
];
const stop: Figure = [['sky', 'sky']];
function phrase(song: Song, b: number): Figure {
  if (b >= beatAt(song, songLength(song)) - 2) return stop;
  if (gentle(song, b)) return waltz;
  if (chorus(song, b)) return song.id === 'takedown' ? seven : song.id === 'soda-pop' ? pop : switchStep;
  return Math.floor(b / 16) % 3 === 2 ? waltz : step;
}

export class Dancer {
  private hips: T.Object3D;
  private pelvis: number;
  private spine: T.Object3D;
  private head: T.Object3D;
  private limbs;
  private walk = new Footwork();
  private note = new Note();
  private actor: CastActor;
  private readonly poses;
  private readonly toe: T.Vector3;
  readonly root: T.Group;
  constructor(actor: CastActor) {
    this.actor = actor;
    this.root = actor.root;
    const joint = (name: string) => actor.root.getObjectByName(name)!;
    this.hips = joint('hips');
    this.pelvis = this.hips.position.y;
    this.spine = joint('spine');
    this.head = joint('head');
    this.limbs = [findLimb(this.root, 'L'), findLimb(this.root, 'R')];
    this.toe = this.root.position.clone();
    this.poses = [
      this.root,
      this.hips,
      this.spine,
      this.head,
      ...this.limbs.flatMap((a) => [a.upper, a.lower, a.hip, a.knee, a.foot]),
    ].map((joint) => ({
      joint,
      position: joint.position.clone(),
      rotation: joint.quaternion.clone(),
      arm: this.limbs.some((l) => l.upper === joint || l.lower === joint),
    }));
  }

  /** Project the centre of the boot sole, including its toe offset. */
  sole(i: number, point: T.Vector3) {
    const { foot, thigh, shin } = this.limbs[i]!;
    const heel = this.pelvis - thigh - shin;
    foot.localToWorld(point.set(0, -heel, heel * 0.375));
    const m = foot.matrixWorld.elements;
    return Math.atan2(m[8], m[10]);
  }

  greet(index: number, t: number, floor: number, reduced: boolean) {
    const a = entrance;
    const side = index === 0 ? 0 : index === 1 ? 1 : -1;
    const moving = t < a.hello - 0.15 || (t > a.unpack && t < a.rig - 0.64) || (t > a.power && t < a.rise + 1.52);
    const speaking =
      t >= a.hello && t < a.lights
        ? 0
        : t >= a.lights && t < a.dedication
          ? 1
          : t >= a.dedication && t < a.unpack
            ? 2
            : -1;
    const hello = t > 2.8 && t < a.hello + 2.4 && index !== 0;
    this.actor.pose(
      moving ? 'walk' : index === speaking ? 'talk' : hello ? 'wave' : t > a.power && t < a.rise ? 'cheer' : 'idle',
      t + index * 0.2,
      t % 1,
      null,
      reduced,
    );
    const place = a.rig + (index === 2 ? 0.3 : 0);
    const crouch = side ? ease((t - place + 0.81) / 0.65) * (1 - ease((t - place - 0.09) / 0.77)) : 0;
    this.walk.walk(this.root, this.hips, this.pelvis, this.limbs, side, t, floor, crouch);
    this.spine.rotation.x += 0.695 * crouch;
    this.head.rotation.x -= 0.344 * crouch;
    if (!side) {
      const thanks = ease((t - a.hello + 0.3) / 0.7) * (1 - ease((t - a.lights + 0.24) / 0.71));
      const look = ease((t - a.rig) / 0.76) * (1 - ease((t - a.power) / 0.55));
      this.head.rotation.x += 0.37 * look + 0.095 * thanks;
      const right = this.limbs[1]!;
      right.upper.rotation.set(-0.57 * thanks - 0.16, -0.45 * thanks, -0.175 - 0.21 * thanks);
      right.lower.rotation.set(-0.13 - 1.71 * thanks, 0, 1.06 * thanks);
    }
  }
  handle(side: number, t: number, when: number, x: number, y: number, z: number, top: number) {
    const carry =
      (1 - ease((t - 2.83) / 0.53) + ease((t - entrance.unpack + 0.53) / 0.53)) * (1 - ease((t - when + 0.75) / 0.55));
    const open = ease((t - when + 0.54) / 0.415) * (1 - ease((t - when) / 0.37));
    for (const limb of this.limbs) {
      if (limb.sign === side) this.walk.grip(limb, x - side * 0.125, top, z - 0.02, carry);
      this.walk.grip(limb, x - side * 0.219, y + 0.589, z - side * limb.sign * 0.189, open);
    }
  }

  swap(from: number, to: number, fraction: number, reduced: boolean) {
    const t = (fraction * changeTicks) / 60;
    this.actor.pose('walk', t, fraction, null, reduced);
    this.walk.walk(this.root, this.hips, this.pelvis, this.limbs, from, t, 0, 0, to);
  }

  // Keep facial animation on its own clock. Blend only the body joints
  // between the walking pose and the exact beat at the end of a song
  // (or the beat the player left with Next/Previous).
  blendShow(song: Song, b: number, slot: number, reduced: boolean, amount: number) {
    if (amount <= 0) return;
    for (const { joint, position, rotation } of this.poses) {
      position.copy(joint.position);
      rotation.copy(joint.quaternion);
    }
    const weight = 1 - ease(amount);
    this.perform(song, b, slot, reduced, weight);
    // When a track is skipped, lift the hands off the controls before
    // swinging the arms into the first step.
    const leave = atInstrument(song, b, slot);
    const release = weight + (ease((weight - 0.36) / 0.64) - weight) * ease(leave * 1.6);
    for (const { joint, position, rotation, arm } of this.poses) {
      joint.position.lerp(position, weight);
      joint.quaternion.slerp(rotation, arm ? release : weight);
    }
    // Interpolating two bent knees can briefly put a toe through the
    // lacquer. Keep the lower sole above the floor as the weight moves.
    for (let j = 0; j < 2; j++) {
      this.sole(j, this.toe);
      if (this.toe.y < 0.013) this.hips.position.y += 0.013 - this.toe.y;
    }
  }

  perform(song: Song, b: number, slot: number, reduced: boolean, release?: number) {
    const slow = gentle(song, b),
      lead = slot === 0,
      broad = chorus(song, b);
    const soft = softness(song, b);
    const amount = reduced ? 0.22 : 1 - 0.35 * soft;
    const playing = atInstrument(song, b, slot);
    const tall = ease((this.pelvis - 1.04) / 0.146);
    const end = ease(b - beatAt(song, songLength(song)) + 2);
    const bounce = 0.5 + 0.5 * Math.cos(b * TAU);
    const u = b;
    const sway = Math.sin(Math.PI * u),
      shift = Math.sin(Math.PI * u * 0.5);
    const t = (b * 60) / song.bpm;
    if (release === undefined)
      this.actor.pose(lead || broad ? 'talk' : 'idle', t + slot * 0.103 + 0.37, (b * 0.5) % 1, null, reduced);
    const baseX = (at: number) => {
      const reach = atInstrument(song, at, slot);
      return slot * ((1.81 - 0.124 * amount * Math.cos((at * TAU) / 16)) * (1 - reach) + (rackX + 0.055) * reach);
    };
    const baseZ = (at: number) => {
      if (lead) return 0.48 + 0.14 * amount * Math.cos((at * TAU) / 16);
      const reach = atInstrument(song, at, slot);
      // Step sideways first, then approach the stand from behind.
      const step = reach * reach;
      return (-0.21 + 0.165 * amount * Math.sin((at * TAU) / 16)) * (1 - step) + (rackZ - 0.469) * step;
    };
    const x = baseX(u),
      z = baseZ(u);
    const jump = (b % 8) - 7.35;
    const hop = !slow && !reduced && broad && jump > 0 && jump < 0.65 ? 0.56 * (jump / 0.65) * (1 - jump / 0.65) : 0;
    this.root.position.set(x, hop + 0.015, z);
    // On the half-time bridge the backing pair turn out and back.
    const turn =
      !lead && !slow && !reduced ? slot * TAU * (ease((b - 69) / 2) + ease((b - 157) / 2) + ease((b - 307) / 2)) : 0;
    const heading = -slot * 0.19 + turn;
    const freedom = 1 - 0.89 * playing;
    const twist = amount * 0.16 * shift * freedom;
    this.root.rotation.set(0, heading + twist, 0);
    const dx = 0.054 * amount * shift * freedom;
    const dip =
      (0.028 + 0.054 * bounce) * amount * (1 - 0.65 * end) * (1 - playing) +
      (0.032 + 0.087 * tall + 0.018 * bounce * amount) * playing;
    this.hips.position.set(dx, this.pelvis - 0.018 - dip, 0);
    this.hips.rotation.set(0, 0, 0);
    this.spine.rotation.set(
      0.054 + 0.06 * bounce * amount + (0.11 + 0.09 * tall) * playing,
      0.15 * amount * sway * freedom,
      -0.12 * amount * shift * freedom,
    );
    this.head.rotation.set(
      -0.13 + 0.063 * amount * Math.sin(b * TAU - 0.55) + playing * (0.06 + 0.17 * Math.cos((b * TAU) / 8)),
      -0.17 * amount * sway + 0.057 * slot,
      0.074 * amount * shift,
    );
    const beat = u + 0.47 - slot * 0.075;
    const k = Math.floor(beat);
    const smooth = ease((beat - k) * (1.42 - 0.42 * soft));
    const index = (k: number, fig: Figure) => ((k % fig.length) + fig.length) % fig.length;
    const a = phrase(song, k - 1),
      c = phrase(song, k);
    const ready = ease(playing * 2),
      reach = ease((playing - 0.44) / 0.35);
    for (const limb of this.limbs) {
      const { sign, upper, lower, hip, thigh, shin } = limb;
      const side = sign * (slot === -1 ? -1 : 1) > 0 ? 0 : 1;
      const old = actions[a[index(k - 1, a)]![side]];
      const goal = actions[c[index(k, c)]![side]];
      const angle = (j: number) => {
        const blended = old[j]! + (goal[j]! - old[j]!) * smooth;
        return blended * amount + actions.low[j]! * (1 - amount);
      };
      upper.rotation.set(-angle(1) * (1 - ready) - 0.57 * ready, 0, sign * (angle(0) * (1 - ready) + 0.21 * ready));
      lower.rotation.set(-angle(2) * (1 - ready) - 1.57 * ready, 0, sign * (angle(3) * (1 - ready) - 0.22 * ready));
      if (reach > 0) {
        this.note.set(slot, sign, b, reduced);
        const key = this.note.target;
        this.walk.grip(
          limb,
          key.x,
          key.y + 0.224 * (1 - ease((playing - 0.78) / 0.19)) + 0.087 * ease((release ?? 0) / 0.33),
          key.z,
          reach,
          true,
        );
      }

      // Two-link inverse kinematics. Shift weight between planted feet, lift
      // just the free ankle and counter-rotate the shoe so its sole stays flat.
      const lift = Math.max(0, -sign * sway) ** 2 * amount * (1 - end) * (1 - 0.92 * playing);
      // Choose each heel's stage mark halfway through its planted beat.
      // Only change that mark while the toe is in the air.
      const gait = u + (sign < 0 ? 1 : 0);
      const step = gait % 2,
        landing = u - step + 0.5;
      const at = landing + 2 * ease(step - 1);
      const yaw = this.root.rotation.y,
        leg = hip.position.x;
      const sideTravel = baseX(at) - x,
        walk = baseZ(at) - z;
      const out =
        (leg + 0.062 * sign) * Math.cos(twist) -
        leg -
        dx +
        0.052 * lift * sign +
        sideTravel * Math.cos(yaw) -
        walk * Math.sin(yaw);
      const down = thigh + shin - dip - 0.018 - 0.108 * lift;
      const forward =
        (leg + 0.062 * sign) * Math.sin(twist) +
        lift * (broad ? 0.17 : 0.074) +
        sideTravel * Math.sin(yaw) +
        walk * Math.cos(yaw);
      plant(limb, out, down, forward, -twist);
    }
  }
}
