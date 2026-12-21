// The train uses its own route display while the normal tools are put away.
import type Phaser from 'phaser';
import { openStations, station } from '../../core/train.ts';
import type { Game } from '../../core/types.ts';
import { text, title, type Txt } from '../ui/kit.ts';
import { ivory, plate } from './hud.ts';

export function earlierStop(g: Game) {
  const r = g.rt.train;
  if (r?.phase !== 'ride' || r.leg < 0 || r.requestedStop !== undefined || r.leg + 2 >= r.via.length) return;
  const id = r.via[r.leg + 1]!;
  if (openStations(g).includes(id)) return station(g, id)?.label;
}

export class Ticket {
  private readonly root: Phaser.GameObjects.Container;
  private readonly rail: Phaser.GameObjects.Graphics;
  private readonly caption: Txt;
  private readonly label: Txt;
  private last = '';
  private readonly option: Phaser.GameObjects.Container;
  private readonly optionLabel: Txt;
  constructor(scene: Phaser.Scene, depth: number) {
    const frame = scene.add.graphics();
    plate(frame, 0, 0, 445, 126);
    // Steam engine and brass wheels stamped into the end of the ticket.
    const gold = 0xffcf6b;
    frame.fillStyle(gold, 1).fillRoundedRect(27, 46, 55, 20, 6);
    frame.fillRect(27, 29, 24, 28).fillRect(23, 26, 32, 6).fillRect(65, 34, 11, 14).fillRect(62, 31, 17, 5);
    frame.fillStyle(0x243445).fillRoundedRect(33, 35, 12, 13, 2);
    frame.fillStyle(0xffecb9).fillCircle(68, 23, 3).fillCircle(61, 18, 4);
    for (const x of [36, 56, 76]) {
      frame
        .fillStyle(0x152632)
        .fillCircle(x, 67, 10)
        .fillStyle(gold)
        .fillCircle(x, 67, 8)
        .fillStyle(0x573623)
        .fillCircle(x, 67, 3);
    }
    this.rail = scene.add.graphics();
    this.caption = text(scene, 102, 11, '', 23, '#e7be78');
    this.label = title(scene, 101, 36, '', 35, ivory);
    const action = scene.add.graphics();
    plate(action, 0, 0, 445, 62, false, true);
    this.optionLabel = title(scene, 222, 31, '', 27, ivory).setOrigin(0.5, 0.5);
    this.option = scene.add.container(0, 137, [action, this.optionLabel]).setVisible(false);
    this.root = scene.add
      .container(34, 32, [frame, this.rail, this.caption, this.label, this.option])
      .setDepth(depth)
      .setVisible(false);
  }
  tap(x: number, y: number): boolean {
    return this.root.visible && this.option.visible && x > 22 && x < 488 && y > 163 && y < 242;
  }
  draw(g: Game, covered: boolean, touch: boolean) {
    const ride = g.rt.train;
    const show = !!ride && !covered;
    if (this.root.visible !== show) this.root.setVisible(show);
    if (!ride || !show) return;
    const ending = ride.requestedStop ?? ride.via.length - 1;
    const target = ride.legD[ending] ?? ride.len;
    const progress = Math.round(380 * Math.min(1, ride.d / Math.max(0.01, target)));
    let next = Math.min(ending, Math.max(1, ride.leg + 1));
    while (next < ending && !ride.rev.includes(ride.legD[next]!)) next++;
    const id = ride.via[next] ?? ride.to;
    const key = ride.from + '/' + ride.phase + '/' + id + '/' + progress + '/' + ending + '/' + ride.leg + '/' + touch;
    if (key === this.last) return;
    this.last = key;
    const early = earlierStop(g);
    this.option.setVisible(!!early);
    if (early) {
      const message = (touch ? '' : 'Space   ') + 'Get off at ' + early;
      if (this.optionLabel.text !== message) {
        this.optionLabel.setText(message).setScale(1);
        if (this.optionLabel.width > 415) this.optionLabel.setScale(415 / this.optionLabel.width);
      }
    }
    const stop = station(g, id)?.label ?? id;
    if (stop !== this.label.text) {
      this.label.setText(stop).setScale(1);
      if (this.label.width > 324) this.label.setScale(324 / this.label.width);
    }
    const phrase =
      ride.phase === 'off' ? 'Arriving at' : ride.requestedStop !== undefined ? 'Getting off at' : 'Next stop';
    if (this.caption.text !== phrase) this.caption.setText(phrase);
    const rail = this.rail;
    rail.clear().fillStyle(0x536774).fillRoundedRect(32, 96, 380, 7, 3);
    rail.fillStyle(0xffcb61).fillRoundedRect(32, 96, Math.max(6, progress), 7, 3);
    for (let i = 0; i <= ending; i++) {
      const d = (380 * ride.legD[i]!) / Math.max(0.01, target);
      rail.fillStyle(0x07131e).fillCircle(32 + d, 99, 10);
      rail.fillStyle(d <= progress ? 0xffcf6b : 0xb5c7cc).fillCircle(32 + d, 99, 6.5);
    }
    rail
      .fillStyle(0xffcc61)
      .fillCircle(32 + progress, 99, 10)
      .fillStyle(0xfffbdb)
      .fillCircle(32 + progress, 99, 6);
  }
}
