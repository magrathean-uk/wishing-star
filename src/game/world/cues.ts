import type { Ev, Game } from '../../core/types.ts';
import type { Sound } from '../audio.ts';

const RUN = [0, 2, 4, 7, 9, 12, 14, 16];

/** Group the sound and item messages from a single simulation step. An
 * emerald or ticket toast carries the amount, even for a single coin sound. */
export class CoinRun {
  private pending = false;
  private amount = 0;

  collect(ev: Ev): void {
    if (ev.t === 'sfx' && ev.id === 'coin') this.pending = true;
    if (ev.t === 'toast' && ev.kind === 'item' && (ev.item === 'emerald' || ev.item === 'ticket'))
      this.amount += ev.n ?? 1;
  }

  flush(sound: Pick<typeof Sound, 'sfx' | 'arp'>): void {
    if (this.amount > 1) {
      const notes = Math.min(RUN.length, 1 + Math.ceil(Math.log2(this.amount)));
      sound.arp('coin', RUN.slice(0, notes), 0.065, 0.8);
    } else if (this.amount === 1 || this.pending) sound.sfx('coin');
    this.amount = 0;
    this.pending = false;
  }
}

export function bossSticker(g: Game, id: string): boolean {
  return id.startsWith('mob_') && g.c.mobs[id.slice(4)]?.role === 'boss';
}

/** Both views hold the picture and skip this much real time. The next
 * simulation step must not catch up the period spent on the impact. */
export function impactMs(g: Game, ev: Ev): number {
  if (ev.t === 'sfx' && ev.id === 'ouch') return 34;
  if (ev.t === 'fx' && ev.id === 'hitmob') return 50;
  if (ev.t === 'reward') {
    if (ev.kind === 'shard') return 70;
    if (ev.kind === 'sticker' && bossSticker(g, ev.id)) return 90;
  }
  return 0;
}

/** Each good push on the swing raises both sounds. */
export function swingPush(sound: Pick<typeof Sound, 'sfx'>, id: string): void {
  const n = Number(id.slice(4)) || 1;
  sound.sfx('windup', 0.7, 0, 0.8 + 0.25 * n);
  sound.sfx('whoosh', 0.6, 0, 0.9 + 0.12 * n);
}
