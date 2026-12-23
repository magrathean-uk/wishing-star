// Package 89 (G, 28 Nov 2026): the Journal's Quests page. The quests she has going (who gave it, its name, what to do
// next in one line), then the finished ones with a tick. On the right, the chosen quest's hint: Space, a tap on the
// Hint button or a click shows it (and the star then shows the way: she follows that quest). The rules work out every
// line (src/core/questpage.ts); this draws them, and again only when something changed (the Dell laptop, D37).
import type Phaser from 'phaser';
import { starShows } from '../../../core/hints.ts';
import { doneRows, goingRows, offerRows, type QuestHint, questHint, type QuestRow } from '../../../core/questpage.ts';
import type { Game } from '../../../core/types.ts';
import { Sound } from '../../audio.ts';
import type { UI } from '../../scenes/UI.ts';
import { GOLD, icon, INK, setIcon, SOFT, text, title, type Txt } from '../kit.ts';
import { within } from '../menu.ts';

const ROWS = 5;
const ROW_H = 112;
const LX = 60;
const LY = 250;
const LW = 1330;
/** the right-hand card (the Journal's cream panel) and its Hint button */
const RX = 1420;
const RW = 440;
const BX = 1490;
const BY = 830;
const BW = 300;
const BH = 90;

interface Row {
  face: Phaser.GameObjects.Image;
  name: Txt;
  next: Txt;
  num: Txt;
}

export class QuestPage {
  private ui: UI;
  private list: QuestRow[] = [];
  private going = 0;
  private offers = 0;
  sel = 0;
  private top = 0;
  /** the quest whose hint is showing ('' none) */
  private asked = '';
  private hint: QuestHint | null = null;
  private box: Phaser.GameObjects.Graphics;
  private rows: Row[] = [];
  private objs: Phaser.GameObjects.GameObject[] = [];
  private moreT: Txt;
  private cardHead: Txt;
  private cardPic: Phaser.GameObjects.Image;
  private cardText: Txt;
  private cardNote: Txt;
  private btnT: Txt;
  private drawn = '';
  private on = false;

  constructor(ui: UI, add: <T extends Phaser.GameObjects.GameObject>(o: T) => T) {
    this.ui = ui;
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.objs.push(o);
      return add(o);
    };
    this.box = keep(ui.add.graphics());
    for (let i = 0; i < ROWS; i++) {
      const y = LY + i * ROW_H;
      this.rows.push({
        face: keep(icon(ui, 'stick', LX + 58, y + ROW_H / 2 - 4, 80)),
        name: keep(text(ui, LX + 116, y + 10, '', 34, INK, LW - 330)),
        next: keep(text(ui, LX + 116, y + 54, '', 30, '#8a4a16', LW - 150)),
        num: keep(text(ui, LX + LW - 26, y + 14, '', 30, SOFT).setOrigin(1, 0)),
      });
    }
    this.moreT = keep(text(ui, LX + LW / 2, LY + ROWS * ROW_H + 4, '', 28, SOFT).setOrigin(0.5, 0));
    this.cardHead = keep(title(ui, RX + RW / 2, 280, '', 48).setOrigin(0.5, 0));
    this.cardPic = keep(icon(ui, 'stick', RX + RW / 2, 450, 150));
    this.cardText = keep(text(ui, RX + 28, 560, '', 34, INK, RW - 56));
    this.cardNote = keep(text(ui, RX + 28, 740, '', 28, SOFT, RW - 56));
    this.btnT = keep(text(ui, BX + BW / 2, BY + BH / 2, 'Hint', 42, INK).setOrigin(0.5, 0.5));
    this.show(false);
  }

  get count(): number {
    return this.list.length;
  }

  /** The count line for the page's head: "3 going, 5 done". */
  head(): string {
    const done = this.list.length - this.going - this.offers;
    return `${this.going} going, ${this.offers} on offer, ${done} done`;
  }

  show(on: boolean): void {
    this.on = on;
    for (const o of this.objs) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(on);
    if (on) this.drawn = '';
  }

  /** Work out the rows again (each time the page is opened). */
  load(g: Game): void {
    const going = goingRows(g);
    this.going = going.length;
    const offers = offerRows(g);
    this.offers = offers.length;
    this.list = [...going, ...offers, ...doneRows(g)];
    this.sel = 0;
    this.top = 0;
    this.asked = '';
    this.hint = null;
    this.drawn = '';
  }

  /** Up and down choose a quest; true when Up at the first row leaves the list (back to the tabs). */
  move(dy: number): boolean {
    if (!dy || !this.list.length) return false;
    if (dy < 0 && this.sel === 0) return true;
    this.sel = Math.max(0, Math.min(this.list.length - 1, this.sel + dy));
    return false;
  }

  /** Show the chosen quest's hint (or put it away), and follow that quest so the star shows the way. */
  ask(g: Game): void {
    const r = this.list[this.sel];
    if (!r || r.done || r.offer) return;
    if (this.asked === r.id) {
      this.asked = '';
      this.hint = null;
      return;
    }
    this.asked = r.id;
    this.hint = questHint(g, r.id);
    if (g.s.tracked !== r.id) this.ui.keys.send({ c: 'track', quest: r.id });
    Sound.sfx('pick');
  }

  /** A tap or a click: a row chooses it (a second tap on it, or the Hint button, shows the hint). True when used. */
  tap(g: Game, x: number, y: number): boolean {
    if (within(x, y, BX, BY, BW, BH, 10)) {
      this.ask(g);
      return true;
    }
    if (!within(x, y, LX, LY, LW, ROWS * ROW_H)) return false;
    const at = this.top + Math.floor((y - LY) / ROW_H);
    if (at >= this.list.length) return true;
    if (at === this.sel) this.ask(g);
    else {
      this.sel = at;
      Sound.sfx('tick');
    }
    return true;
  }

  /** Draw again when something on the page changed. `inList`: the pointer is in the list (not on the tabs). */
  draw(g: Game, inList: boolean): void {
    if (!this.on) return;
    this.top = Math.max(0, Math.min(this.sel - 2, this.list.length - ROWS));
    const key = `${this.sel}|${this.top}|${inList}|${this.asked}|${g.s.tracked}|${this.list.length}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const ui = this.ui;
    const b = this.box;
    b.clear();
    for (let i = 0; i < ROWS; i++) {
      const row = this.rows[i]!;
      const r = this.list[this.top + i];
      const y = LY + i * ROW_H;
      row.face.setVisible(!!r && !r.done);
      if (!r) {
        row.name.setText('');
        row.next.setText('');
        row.num.setText('');
        continue;
      }
      const here = inList && this.top + i === this.sel;
      b.fillStyle(here ? GOLD : r.done ? 0xe6dcc4 : 0xd9c59a, 1).fillRoundedRect(LX, y, LW, ROW_H - 10, 18);
      b.fillStyle(r.done ? 0xf6f1e4 : 0xfffdf2, 1).fillRoundedRect(LX + 5, y + 5, LW - 10, ROW_H - 20, 14);
      if (r.done) {
        // a green tick in a circle where the face would be
        const cx = LX + 58;
        const cy = y + ROW_H / 2 - 5;
        b.fillStyle(0x4caf50, 1).fillCircle(cx, cy, 30);
        b.lineStyle(9, 0xffffff, 1).beginPath();
        b.moveTo(cx - 15, cy + 1);
        b.lineTo(cx - 4, cy + 12);
        b.lineTo(cx + 16, cy - 12);
        b.strokePath();
        row.name
          .setText(r.name)
          .setColor(SOFT)
          .setY(y + 30);
        row.next.setText('');
        row.num.setText('Done').setColor('#3f8f43');
        continue;
      }
      setIcon(ui, row.face, r.who ? `face_${r.who}` : 'map', 80);
      row.name
        .setText(`${g.s.tracked === r.id ? '★ ' : ''}${r.name}`)
        .setColor(INK)
        .setY(y + 10);
      row.next.setText(r.next);
      row.num.setText(r.num).setColor(SOFT);
    }
    this.moreT.setText(this.list.length > ROWS ? `${this.sel + 1} of ${this.list.length}` : '');
    this.drawCard(g);
  }

  /** The right-hand card: the chosen quest's hint, or how to ask for it, or "Finished!". */
  private drawCard(g: Game): void {
    const ui = this.ui;
    const b = this.box;
    const r = this.list[this.sel];
    const showBtn = !!r && !r.done && !r.offer;
    this.btnT.setVisible(showBtn);
    if (!r) {
      this.cardHead.setText('');
      this.cardPic.setVisible(false);
      this.cardText.setText('');
      this.cardNote.setText('');
      return;
    }
    this.cardPic.setVisible(true);
    if (r.offer) {
      this.cardHead.setText('On offer');
      setIcon(ui, this.cardPic, r.who ? `face_${r.who}` : 'map', 150);
      this.cardText.setText(r.next);
      this.cardNote.setText('Talk to them to find out more.');
      return;
    }
    if (r.done) {
      this.cardHead.setText('Finished!');
      setIcon(ui, this.cardPic, r.who ? `face_${r.who}` : 'map', 150);
      this.cardText.setText(r.name);
      this.cardNote.setText('Well done!');
      return;
    }
    this.cardHead.setText('Hint');
    const h = this.asked === r.id ? this.hint : null;
    if (h) {
      setIcon(ui, this.cardPic, h.icon || (r.who ? `face_${r.who}` : 'map'), 150);
      this.cardText.setText(h.text);
      this.cardNote.setText(starShows(g, r.id) ? 'The star shows the way.' : '');
    } else {
      setIcon(ui, this.cardPic, r.who ? `face_${r.who}` : 'map', 150);
      this.cardText.setText('Stuck? Ask for a hint!');
      this.cardNote.setText('');
    }
    this.btnT.setText(h ? 'Hide hint' : 'Hint');
    b.fillStyle(0x8a6a45, 1).fillRoundedRect(BX, BY, BW, BH, 22);
    b.fillStyle(GOLD, 1).fillRoundedRect(BX + 5, BY + 5, BW - 10, BH - 10, 18);
  }
}
