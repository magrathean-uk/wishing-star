import type * as T from 'three';
import type { Game, MiniRt } from '../../../core/types.ts';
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
  private setup: Pick<Round, 'paint' | 'textures' | 'small'>;
  constructor(setup: Pick<Round, 'paint' | 'textures' | 'small'>) {
    this.setup = setup;
  }
  get captions() {
    return this.field?.captions;
  }
  shows(m: MiniRt): boolean {
    return Object.hasOwn(stages, m.game);
  }
  counts() {
    return this.field?.counts();
  }
  display(g: Game, r: T.WebGLRenderer, finish: Finish | null, dt: number, alpha: number, reduced: boolean): boolean {
    const m = g.rt.mini;
    if (this.field && m !== this.field.m) this.dispose();
    if (!m || !this.shows(m)) return false;
    if (!this.field) this.field = new stages[m.game]!({ ...this.setup, g, m });
    this.field.draw(r, finish, dt, alpha, reduced);
    return true;
  }
  dispose() {
    this.field?.dispose();
    this.field = undefined;
  }
}
