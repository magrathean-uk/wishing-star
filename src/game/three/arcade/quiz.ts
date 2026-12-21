import * as T from 'three';
import { QUIZ } from '../../../core/quiz.ts';
import { CARD } from '../../quizLayout.ts';
import type { CastActor } from '../cast.ts';
import { star } from '../decoration.ts';
import { bake, Sculpture } from '../sculpt.ts';
import { clock, deskHeight, slate, supplies, table, wall } from './classroom.ts';
import { Field, type Round } from './field.ts';

type Answer = 'open' | 'picked' | 'yes' | 'no' | 'done';
const edges: Record<Answer, number> = { open: 0x906037, picked: 0xffbd32, yes: 0x279653, no: 0xb03233, done: 0x88684e };
const colours: Record<Answer, number> = {
  open: 0xffefd0,
  picked: 0xffe598,
  yes: 0xc2f2b8,
  no: 0xffc1ac,
  done: 0xd1c7ac,
};
function sign(key: Answer) {
  const m = new Sculpture();
  const colour = edges[key];
  const selected = key === 'picked';
  m.soft(0x4c3022, 0, -0.018, -0.154, 2.508, 0.939, 0.213);
  m.soft(colour, 0, 0, -0.086, 2.495, 0.911, 0.14, selected);
  m.soft(colours[key], 0, 0, -0.029, selected ? 2.372 : 2.405, selected ? 0.766 : 0.813, 0.061);
  for (const side of [-1, 1]) {
    const x = side * 1.09;
    if (key === 'yes') {
      m.between(0x196e47, [x - 0.083, 0.008, 0.02], [x - 0.018, -0.068, 0.02], 0.027);
      m.between(0x196e47, [x - 0.018, -0.068, 0.02], [x + 0.089, 0.083, 0.02], 0.027);
    } else if (key === 'no') {
      for (const d of [-1, 1]) m.between(0xaa2831, [x + d * 0.068, -0.072, 0.02], [x - d * 0.068, 0.072, 0.02], 0.026);
    } else if (selected) {
      m.box(0xc6802d, x, 0, 0.023, 0.129, 0.129, 0.024).rotation.z = Math.PI / 4;
      m.box(0xffdd84, x, 0, 0.041, 0.071, 0.071, 0.017).rotation.z = Math.PI / 4;
    } else {
      for (const y of [-0.347, 0.347]) m.orb(0xb79260, side * 1.117, y, 0.012, 0.022);
    }
  }
  return m;
}

/** Front left seat. Leave the whole middle answer visible to the player. */
export const PUPIL = { x: -2.8, y: 2.7, z: 10.36, height: 1.54 };

export class School extends Field {
  private teacher: CastActor;
  private pupil: CastActor | null = null;
  private gaze = 0;
  private second: T.Mesh;
  private pendulum: T.Mesh;
  private stands: T.Mesh[] = [];
  private answers = new Map<Answer, T.BufferGeometry>();
  private award: T.Mesh[] = [];
  private cheer = 0;
  constructor(r: Round) {
    super(r);
    this.perspective(29);
    this.frame(16, 10, 0, 3.02, 0);
    this.shadow(this.adventure ? 15 : 10);
    this.mist(0xf2ce90);
    this.sunlight(0xffefcf, 1.73, -5.9, 8.93, 8.92);
    this.fill.position.set(7, 2.2, 5);
    this.fill.intensity = 0.49;
    this.sky.intensity = 1.31;
    const light = new T.PointLight(0xffd390, 16.02, 8.26, 2);
    light.position.set(-5.01, 5.62, 2.244);
    this.scene.add(light);
    this.add(wall()).castShadow = false;
    this.add(slate());
    this.add(table(), 0, 0, 0, 1, 0, -1);
    this.add(supplies());
    const seconds = new Sculpture();
    seconds.box(0xb0432f, 0, 0.204, 0.003, 0.032, 0.748, 0.059);
    seconds.orb(0xa83326, 0, -0.187, 0.014, 0.063);
    this.second = this.add(seconds, clock.x, clock.y, clock.z + 0.563);
    const weight = new Sculpture();
    weight.post(0xb28749, 0, -0.42, 0, 0.031, 1.01);
    weight.orb(0xffc357, 0, -0.886, 0, 0.192, 0.192, 0.084);
    weight.orb(0xbd763b, 0, -0.886, 0.058, 0.131, 0.131, 0.042);
    this.pendulum = this.add(weight, clock.x, clock.y - 0.524, clock.z + 0.177);
    this.teacher = this.cast('teacher', 4.12);
    this.prop('toy_rocket', -3.61, 7.944, 0.662, 0.346, deskHeight);
    // The desk, chalkboard and three touch targets share their original projection.
    if (this.adventure) this.pupil = this.cast(this.g.s.hero, PUPIL.height, true);

    // Sizes are chosen for the projected rectangle. Unproject the centre
    // of each touch target onto the front face, preserving keyboard and
    // pointer placement even at a different screen resolution.
    for (const key of ['open', 'picked', 'yes', 'no', 'done'] as const)
      this.answers.set(key, this.own(bake(sign(key))));
    for (const [i, x] of CARD.xs.entries()) {
      const v = new T.Vector3(x / 960 - 1, 1 - (CARD.y + CARD.h / 2) / 540, 0.5).unproject(this.lens);
      const eye = this.lens.position;
      v.sub(eye)
        .multiplyScalar((5.14 - eye.z) / v.z)
        .add(eye);
      const plate = this.attach(this.answers.get('open')!, v.x, v.y, v.z, 1, 0);
      plate.name = 'answer-' + i;
      plate.rotation.x = -0.312;
      this.stands.push(plate);
      const marker = this.add(star(0xffcd4e, 0.239, 5, true), v.x, v.y, v.z + 0.146);
      marker.rotation.x = -0.31;
      this.award.push(marker);
    }
  }
  play() {
    const m = this.m,
      q = m.quiz;
    const playing = m.st === 1 && !!q;
    this.second.rotation.z = playing ? (-Math.PI * 2 * m.t) / QUIZ.time : 0;
    this.pendulum.rotation.z = this.reduced ? 0 : 0.126 * Math.sin(this.t * Math.PI);
    const correct = playing && q.picked === q.right;
    if (m.score > this.previousScore) {
      this.cheer = 0.88;
      const p = this.stands[q!.right]!.position;
      this.effects.burst(p.x, p.y + 0.29, p.z + 0.271, 21, 2.32, 0xffcc48);
    }
    this.cheer = Math.max(0, this.cheer - this.dt);
    this.pose(
      this.teacher,
      -6.369,
      0.728,
      0.931,
      0.337,
      m.st === 0 ? 'wave' : this.cheer > 0 || m.st === 2 ? 'cheer' : 'idle',
    );
    if (this.pupil) {
      // Look toward the highlighted answer: +x is the screen's right, and a smaller yaw from
      // facing the board (PI) turns the head toward +x.
      const want = 0.37 + (playing ? (q.pick - 1) * 0.24 : 0);
      this.gaze += (want - this.gaze) * (1 - Math.exp(-this.dt * 9));
      const clip = m.st === 2 ? 'cheer' : 'idle';
      this.pose(this.pupil, PUPIL.x, PUPIL.y, PUPIL.z, Math.PI - this.gaze, clip, 0, undefined, 0, null, this.t * 0.8);
    }
    for (const [i, plate] of this.stands.entries()) {
      let key: Answer = 'open';
      if (playing)
        key =
          q.picked < 0 ? (q.pick === i ? 'picked' : 'open') : q.right === i ? 'yes' : q.picked === i ? 'no' : 'done';
      plate.geometry = this.answers.get(key)!;
      this.award[i]!.visible = !playing && (m.st === 0 || i < m.stars);
    }
    if (playing) {
      const at = this.stands[correct ? q.right : q.pick]!.position;
      this.mark(at.x, at.y, at.z);
    }
  }
}
