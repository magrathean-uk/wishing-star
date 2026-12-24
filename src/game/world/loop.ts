// What the classic view and the 3D view do alike: run the rules at a fixed 60 steps a second, hold for a moment when a
// hit lands, take quick taps, choose the tune of a place and sound what the rules report. Each scene keeps its drawing.
import { isNight } from '../../core/cond.ts';
import { step } from '../../core/step.ts';
import type { Ev, Game, Input } from '../../core/types.ts';
import { Sound } from '../audio.ts';
import type { Keys } from '../input.ts';
import { hasTune } from '../music.ts';
import { CoinRun, impactMs, swingPush } from './cues.ts';

const STEP = 1000 / 60;
/** After a long frame the rules catch up by this many steps at most, and let the rest go. */
const MOST_STEPS = 5;

export interface LoopView {
  /** the view's own part of the input, before the step */
  input?(input: Input): void;
  /** right after a step, with the mini-game that ran in it: true ends the loop at once, and its events are not told */
  stepped?(mini: Game['rt']['mini']): boolean;
  event(ev: Ev): void;
  /** after the events of a step: true when the world has to wait, for the pictures of another area */
  waiting?(): boolean;
}

export class RuleLoop {
  /** steps run in this frame */
  steps = 0;
  private acc = 0;
  private stopMs = 0;
  private lastSound = '';
  private readonly coins = new CoinRun();

  /** how far this frame is between the last step and the next, from 0 to 1 */
  get share(): number {
    return Math.min(1, this.acc / STEP);
  }
  /** Start from this moment: time that has passed is not caught up. */
  restart(): void {
    this.acc = 0;
    this.steps = 0;
  }
  /** Another game: also forget a hold that was running. */
  clear(): void {
    this.restart();
    this.stopMs = 0;
  }

  /** The world holds for two or three frames so a hit lands. True: draw the same moment again and run nothing. */
  holding(delta: number, menuOpen: boolean): boolean {
    this.steps = 0;
    if (this.stopMs <= 0 || menuOpen) return false;
    this.stopMs -= Math.min(delta, 100);
    return true;
  }

  /** Run the steps that are due. False: the view ended the loop, and this frame draws nothing more. */
  run(g: Game, keys: Keys, menuOpen: boolean, delta: number, view: LoopView): boolean {
    this.steps = 0;
    this.acc += Math.min(delta, 100);
    while (this.acc >= STEP && this.steps < MOST_STEPS) {
      const { mini } = g.rt;
      const input = keys.next(menuOpen);
      if (!menuOpen) quickTap(g, keys, input);
      view.input?.(input);
      step(g, input);
      if (view.stepped?.(mini)) return false;
      this.tell(g, view);
      this.acc -= STEP;
      this.steps++;
      if (view.waiting?.()) {
        this.acc = 0;
        break;
      }
    }
    if (this.steps === MOST_STEPS) this.acc = 0;
    return true;
  }

  private tell(g: Game, view: LoopView): void {
    if (!g.ev.length) return;
    this.lastSound = '';
    // (an event can bring another one, which is told in the same step)
    for (const ev of g.ev) {
      this.coins.collect(ev);
      this.stopMs = Math.max(this.stopMs, impactMs(g, ev));
      view.event(ev);
      this.sound(g, ev);
    }
    g.ev.length = 0;
    this.coins.flush(Sound);
  }

  /** The sounds that every view makes for an event of the rules. */
  private sound(g: Game, ev: Ev): void {
    switch (ev.t) {
      case 'sfx': {
        if (ev.id.startsWith('push')) swingPush(Sound, ev.id);
        // (coins sound once for the whole step, see CoinRun)
        if (ev.id === 'coin' || ev.id.startsWith('push')) break;
        this.lastSound = ev.id;
        const dx = (ev.x ?? g.s.x) - g.s.x;
        const dy = (ev.y ?? g.s.y) - g.s.y;
        const volume = Math.max(0, 1 - Math.hypot(dx, dy) / 16);
        if (volume > 0.02) Sound.sfx(ev.id, volume, Math.max(-1, Math.min(1, dx / 12)));
        break;
      }
      case 'fx':
        if (ev.id === 'ripple' && this.lastSound !== 'plop') Sound.sfx('plop', 0.4, 0, 1.3);
        else if (ev.id === 'giveitem') Sound.sfx('give', 0.8);
        else if (ev.id === 'shootingstar') Sound.sfx('twinkle', 0.7);
        else if (ev.id === 'dizzy') Sound.sfx('dizzy', 0.9);
        else if (ev.id === 'thump') Sound.sfx('thump', 0.9);
        else if (ev.id === 'hopmark') Sound.sfx('windup', 0.6);
        break;
      case 'place':
        if (Object.hasOwn(g.c.regions, ev.id)) Sound.cue('place');
        break;
      case 'reward':
        Sound.cue(ev.kind);
        break;
      case 'gear':
        if (ev.kind === 'shieldHurt') Sound.sfx('shield', 0.7);
        break;
      default:
        break;
    }
  }
}

/**
 * A tap can begin and end between two steps, so a held key would miss it. These activities use single choices, squares
 * and lanes. The instruction card takes taps too, so a stale press cannot move a choice.
 */
function quickTap(g: Game, keys: Keys, input: Input): void {
  const { mini, cut } = g.rt;
  if (cut?.concert) input.mx ||= keys.menuTap('x');
  if (mini?.game !== 'quiz' && mini?.game !== 'hide' && mini?.game !== 'minecart') return;
  const x = keys.menuTap('x');
  const y = keys.menuTap('y');
  if (mini.st !== 1) return;
  input.mx ||= x;
  if (mini.game === 'hide') input.my ||= y;
}

/** Music follows the place (D86): the room's tune, or on the island the region's, hushed at night. */
export function placeTune(g: Game): string {
  const area = g.c.areas[g.s.area]!;
  if (area.music && area.id !== 'island') return area.music;
  const code = area.region[Math.floor(g.s.y)]?.charAt(Math.floor(g.s.x));
  const id = Object.values(g.c.regions).find((r) => r.code === code)?.music ?? 'home';
  return isNight(g) && hasTune(`${id}_night`) ? `${id}_night` : id;
}
/** Play the tune of the place she is in from now on. `game` is asked again as she walks. */
export function playPlace(game: () => Game, fade: number): void {
  Sound.snowy(() => game().s.xmas && !game().c.areas[game().s.area]!.indoor);
  Sound.place(() => placeTune(game()), fade);
}
