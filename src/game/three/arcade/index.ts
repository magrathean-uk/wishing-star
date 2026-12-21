import type * as T from 'three';
import { steerFromView } from '../follow.ts';
import type { Game, MiniRt, Input } from '../../../core/types.ts';
import type { Finish } from '../finish.ts';
import { PuddleJump } from './puddles.ts';
import { Hide } from './hiding.ts';
import { Race } from './race.ts';
import { Claw } from './claw.ts';
import { Snow } from './snow.ts';
import { Minecart } from './minecart.ts';
import { Archery } from './archery.ts';
import { School } from './quiz.ts';
import { Balloon } from './balloon.ts';
import type { Field, Round } from './field.ts';

export const stages: Readonly<Record<string, new (round: Round) => Field>> = {
  keepy: Balloon,
  targets: Archery,
  minecart: Minecart,
  snowball: Snow,
  claw: Claw,
  race: Race,
  hide: Hide,
  puddles: PuddleJump,
  quiz: School,
};
export class Arcade {
  private field?: Field;
  private setup: Pick<Round, 'paint' | 'textures' | 'small' | 'adventure'>;
  constructor(setup: Pick<Round, 'paint' | 'textures' | 'small' | 'adventure'>) {
    this.setup = setup;
  }
  get captions() {
    return this.field?.captions;
  }
  shows(m: MiniRt): boolean {
    return Object.hasOwn(stages, m.game);
  }
  steer(m: MiniRt, input: Input) {
    if (this.field instanceof Race && this.field.m === m && this.setup.adventure?.() && m.st === 1) {
      steerFromView(input, this.field.courseYaw);
    }
  }
  counts() {
    return this.field?.counts();
  }
  display(g: Game, r: T.WebGLRenderer, finish: Finish | null, dt: number, alpha: number, reduced: boolean): boolean {
    const m = g.rt.mini;
    if (this.field && m !== this.field.m) this.dispose();
    if (!m || !this.shows(m)) return false;
    if (!this.field) {
      this.field = new stages[m.game]!({ ...this.setup, g, m });
      // The first splash, confetti burst and other hidden props need
      // programs too. Queue them while the instructions are on screen.
      if (!finish && r.extensions.has('KHR_parallel_shader_compile')) {
        r.compile(this.field.scene, this.field.lens);
      }
    }
    this.field.draw(r, finish, dt, alpha, reduced);
    return true;
  }
  dispose() {
    this.field?.dispose();
    this.field = undefined;
  }
}
