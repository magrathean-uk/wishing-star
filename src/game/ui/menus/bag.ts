// The bag (key E) and the chest: the hotbar, the 36 bag slots, the pouch, and a chest beside them when one is open.
import type Phaser from 'phaser';
import { BAG_SLOTS, canPutDown, CHEST_SLOTS, HOTBAR, promised } from '../../../core/bag.ts';
import { count } from '../../../core/cond.ts';
import { findTarget } from '../../../core/hero.ts';
import { siteHint, siteSupplies, trackedSite } from '../../../core/sites.ts';
import { pinned, slotAction } from '../../../core/tidy.ts';
import type { BuildSite, Slot } from '../../../core/types.ts';
import { touchLine } from '../../../data/strings.ts';
import { Sound } from '../../audio.ts';
import { touchState } from '../../input.ts';
import type { UI } from '../../scenes/UI.ts';
import { threeView } from '../../viewMode.ts';
import { H, icon, INK, MENU_METRICS, panel, setIcon, slot, SOFT, text, title, type Txt, W } from '../kit.ts';
import { glint, plusOf } from '../gear.ts';
import { Menu, within } from '../menu.ts';
import { pouchShown } from './pouchlist.ts';
import { register } from '../registry.ts';

const SZ = MENU_METRICS.slotSize;
const PITCH = MENU_METRICS.slotPitch;
const BAG_COLS = 9;
const CHEST_COLS = 8;

type Zone = 'bag' | 'chest';
interface Cell {
  x: number;
  y: number;
  pic: Phaser.GameObjects.Image;
  num: Txt;
}

export class BagMenu extends Menu {
  private chestId: string | null;
  private zone: Zone = 'bag';
  private sel = 0;
  private held: number | null = null;
  private heldZone: Zone = 'bag';
  private bagCells: Cell[] = [];
  private chestCells: Cell[] = [];
  private box: Phaser.GameObjects.Graphics;
  private nameT: Txt;
  private descT: Txt;
  private gemT: Txt;
  private pouchX = 0;
  private pouchObjs: Phaser.GameObjects.GameObject[] = [];
  private pouchKey = '';
  private pageIndex = 0;
  private pageCount = 1;
  private pager: Phaser.GameObjects.Graphics;
  private pageT: Txt;
  private guideT: Txt;
  private extraT: Txt;
  private actionT: Txt;
  private eatT: Txt;
  private nearby?: BuildSite;
  private workButton = false;
  private dragPic: Phaser.GameObjects.Image;
  private dragTo: { zone: Zone; index: number } | null = null;
  private dragFrom: { zone: Zone; index: number } | null = null;
  private message = '';
  private bagX: number;
  private bagY = 250;
  private chestX = 0;

  /** package 71: the numbers 1 to 8 on the bottom row */
  private hotNums: Txt[] = [];
  /** package 74 (I11): the touch Tidy button's box, and a short line in place of the description for a moment */
  private tidyBox = { x: 0, y: 0, w: 0, h: 0 };
  private tidyT: Txt | null = null;
  /** issue 58: the Gear tab beside the title, and a tap on it (the Gear page opens on the next step, as Q does) */
  private gearBox = { x: 0, y: 0, w: 0, h: 0 };
  private gearTap = false;
  private sayT = 0;
  private pinG: Phaser.GameObjects.Graphics;

  constructor(ui: UI, chest?: string) {
    // package 71 (D78, G: "no way to swap the buttons on the bottom"): 1 to 8 puts a thing on a bottom button
    const keys = ui.g.c.strings.bag_keys ?? '';
    // package 74 (I11): T tidies the bag, N pins a thing to its bottom button
    const tidy = ui.g.c.strings.bag_tidy_keys ?? '';
    super(
      ui,
      chest
        ? `Arrows: move    Space: move stack across    ${keys}\nR: eat    X: back    E: close`
        : `Arrows: move    Space: pick up or put down    ${keys}\n${tidy}    R: eat    Q: gear    X: back    E: close`,
    );
    // Two centred lines leave every shortcut readable inside the fitted screen.
    this.helpT
      ?.setPosition(W / 2, H - 8)
      .setOrigin(0.5, 1)
      .setAlign('center');
    this.chestId = chest && ui.g.s.chests[chest] ? chest : null;
    const withChest = !!this.chestId;
    // The world is paused while the bag is open. Capture only the offered site,
    // never the shared target record. The simulation rechecks it on confirmation.
    if (!withChest && ui.g.rt.mode === 'play' && !ui.g.rt.fun && !ui.g.rt.train) {
      const target = findTarget(ui.g);
      if (target.kind === 'site') this.nearby = target.site;
    }
    const bagW = BAG_COLS * PITCH + 40;
    const chestW = CHEST_COLS * PITCH + 40;
    const pouchW = 520;
    const total = withChest ? bagW + chestW + 40 : bagW + pouchW + 40;
    const left = Math.round((W - total) / 2);
    this.bagX = left + 20;
    this.menuPage(left, 90, bagW, 740);
    this.add(title(ui, left + 30, 104, 'Bag', 48));
    // the Gear page is the bag's second page (Q, or a tap on its tab)
    if (!chest) {
      this.gearBox = { x: left + 138, y: 104, w: 128, h: 60 };
      if (touchState.shown) {
        // on touch it looks like a button, as Tidy does
        const b = this.gearBox;
        this.g2.fillStyle(0xf7dca0, 1).fillRoundedRect(b.x, b.y, b.w, b.h, 16);
        this.g2.lineStyle(4, 0xb7791f, 1).strokeRoundedRect(b.x, b.y, b.w, b.h, 16);
        this.add(text(ui, b.x + b.w / 2, 112, 'Gear', 34, '#7a4a12').setOrigin(0.5, 0));
      } else this.add(text(ui, left + 150, 114, 'Gear', 36, SOFT));
    }
    this.gemT = this.add(text(ui, left + bagW - 40, 112, '', 38, '#0d6a35').setOrigin(1, 0));
    // package 74 (I11): on touch, a Tidy button beside the title
    if (!chest && touchState.shown) {
      this.tidyBox = { x: left + 290, y: 104, w: 150, h: 60 };
      this.g2.fillStyle(0xf7dca0, 1).fillRoundedRect(this.tidyBox.x, this.tidyBox.y, 150, 60, 16);
      this.g2.lineStyle(4, 0xb7791f, 1).strokeRoundedRect(this.tidyBox.x, this.tidyBox.y, 150, 60, 16);
      this.tidyT = this.add(text(ui, this.tidyBox.x + 75, 112, ui.g.c.strings.touch_tidy ?? 'Tidy', 34, '#7a4a12'));
      this.tidyT.setOrigin(0.5, 0);
    }
    // the top row is the bottom bar of the game: boxed and named, with its button numbers
    this.add(text(ui, this.bagX, 168, ui.g.c.strings.bag_bottom ?? 'Bottom buttons', 30, '#7a4a12'));
    if (withChest) {
      this.chestX = left + bagW + 40;
      this.menuPage(this.chestX, 90, chestW, 740);
      this.add(title(ui, this.chestX + 30, 104, 'Chest', 48));
      this.chestX += 20;
    } else {
      const px = left + bagW + 40;
      this.menuPage(px, 90, pouchW, 740);
      this.add(title(ui, px + 30, 104, 'Pouch', 48));
      this.pouchX = px + 40;
    }
    panel(this.g2, left, 850, total, 135, 0xfff3d0);
    this.pager = this.add(ui.add.graphics());
    const pagerX = withChest ? this.chestX + chestW - 182 : this.pouchX + 320;
    this.pageT = this.add(text(ui, pagerX, 114, '', 32, INK).setOrigin(0.5, 0));
    if (withChest) {
      this.pageCount = Math.max(1, Math.ceil(this.slots('chest').length / CHEST_SLOTS));
      if (this.pageCount > 1) this.add(text(ui, pagerX - 157, 113, 'Shelf', 34, INK).setOrigin(1, 0));
      this.drawPager();
    }
    this.guideT = this.add(text(ui, this.bagX + 6, 675, '', 30, INK));
    this.extraT = this.add(text(ui, this.bagX + 6, 725, '', 27, SOFT));
    this.actionT = this.add(text(ui, this.bagX + 630, 731, '', 29, '#fff8e7').setOrigin(0.5, 0.5));
    this.nameT = this.add(text(ui, left + 40, 861, '', 40));
    this.descT = this.add(text(ui, left + 40, 913, '', 32, SOFT, total - 80));
    this.box = this.add(ui.add.graphics());
    this.root.bringToTop(this.actionT);
    this.eatT = this.add(text(ui, left + total - 129, 917, '', 30, '#fff8e7').setOrigin(0.5, 0.5));
    for (let i = 0; i < BAG_SLOTS; i++) {
      const p = this.bagPos(i);
      this.bagCells.push(this.makeCell(p.x, p.y));
      if (i < HOTBAR) {
        const n = this.add(text(ui, p.x + 8, p.y + 2, String(i + 1), 24, '#7a4a12'));
        n.setStroke('#fff8e7', 5);
        this.hotNums.push(n);
      }
    }
    // the pins go over the pictures
    this.pinG = this.add(ui.add.graphics());
    if (withChest) {
      for (let i = 0; i < CHEST_SLOTS; i++) {
        const p = this.chestPos(i);
        this.chestCells.push(this.makeCell(p.x, p.y));
      }
    }
    // Phaser includes hidden images in a container's bounds.
    this.dragPic = this.add(icon(this.ui, 'stick', W / 2, H / 2, SZ + 8)).setVisible(false);
  }

  private bagPos(i: number): { x: number; y: number } {
    if (i < HOTBAR) return { x: this.bagX + i * PITCH, y: this.bagY - 40 };
    const j = i - HOTBAR;
    return { x: this.bagX + (j % BAG_COLS) * PITCH, y: this.bagY + 70 + Math.floor(j / BAG_COLS) * PITCH };
  }
  private chestPos(i: number): { x: number; y: number } {
    return { x: this.chestX + (i % CHEST_COLS) * PITCH, y: 180 + Math.floor(i / CHEST_COLS) * PITCH };
  }
  private makeCell(x: number, y: number): Cell {
    const pic = this.add(icon(this.ui, 'stick', x + SZ / 2, y + SZ / 2, SZ - 16)).setVisible(false);
    const num = this.add(text(this.ui, x + SZ - 6, y + SZ - 32, '', 28, INK).setOrigin(1, 0));
    num.setStroke('#fff8e7', 6);
    return { x, y, pic, num };
  }

  private slots(z: Zone): (Slot | null)[] {
    return z === 'bag' ? this.g.s.bag : this.g.s.chests[this.chestId!]!;
  }

  /** Column and row of a bag slot, and the first slot of each row. */
  private rowOf(i: number): { row: number; col: number } {
    if (i < HOTBAR) return { row: 0, col: i };
    const j = i - HOTBAR;
    return { row: 1 + Math.floor(j / BAG_COLS), col: j % BAG_COLS };
  }
  private bagIndex(row: number, col: number): number {
    if (row === 0) return Math.min(col, HOTBAR - 1);
    return Math.min(HOTBAR + (row - 1) * BAG_COLS + Math.min(col, BAG_COLS - 1), BAG_SLOTS - 1);
  }

  private move(dx: number, dy: number): void {
    if (this.zone === 'bag') {
      const { row, col } = this.rowOf(this.sel);
      const rows = 1 + Math.ceil((BAG_SLOTS - HOTBAR) / BAG_COLS);
      if (dx) {
        const len = row === 0 ? HOTBAR : BAG_COLS;
        if (this.chestId && dx > 0 && col === len - 1) {
          this.zone = 'chest';
          this.sel = this.offset('chest') + Math.max(0, row - 1) * CHEST_COLS;
        } else this.sel = this.bagIndex(row, (col + dx + len) % len);
      }
      if (dy) this.sel = this.bagIndex((row + dy + rows) % rows, col);
    } else {
      const col = this.sel % CHEST_COLS;
      const start = this.offset('chest');
      const row = Math.floor((this.sel - start) / CHEST_COLS);
      if (dx) {
        if (dx < 0 && col === 0) {
          this.zone = 'bag';
          this.sel = this.bagIndex(Math.min(row + 1, 5), BAG_COLS - 1);
        } else this.sel = start + row * CHEST_COLS + ((col + dx + CHEST_COLS) % CHEST_COLS);
      }
      if (dy) {
        const rows = CHEST_SLOTS / CHEST_COLS;
        if (this.pageCount > 1 && (row + dy < 0 || row + dy >= rows)) this.turnPage(dy);
        this.sel = this.offset('chest') + ((row + dy + rows) % rows) * CHEST_COLS + col;
      }
    }
  }

  private fillCells(cells: Cell[], list: (Slot | null)[], z: Zone): void {
    const g = this.g;
    const b = this.box;
    if (z === 'bag') {
      // the bottom buttons' box
      b.lineStyle(4, 0xb7791f, 1);
      b.strokeRoundedRect(this.bagX - 8, this.bagY - 48, (HOTBAR - 1) * PITCH + SZ + 16, SZ + 16, 18);
    }
    const start = this.offset(z);
    cells.forEach((c, index) => {
      const i = start + index;
      const s = list[i] ?? null;
      const here = this.zone === z && this.sel === i;
      const isHeld = this.dragFrom
        ? this.dragFrom.zone === z && this.dragFrom.index === i
        : z === this.heldZone && this.held === i;
      const target = this.dragTo?.zone === z && this.dragTo.index === i;
      const useful = s && this.nearby?.needs[s.id];
      slot(
        b,
        c.x,
        c.y,
        SZ,
        here,
        isHeld ? 0xcfe9ff : useful ? 0xd7eed4 : i < HOTBAR && z === 'bag' ? 0xf7dca0 : 0xf3e6c8,
      );
      if (isHeld || target) {
        const a = this.dragFrom;
        const action = a && target ? slotAction(g, this.slots(a.zone), a.index, list, i) : 'none';
        const colour = isHeld ? 0x0974ac : action === 'pinned' || action === 'full' ? 0xbc3620 : 0x148450;
        b.lineStyle(6, colour, 1).strokeRoundedRect(c.x, c.y, SZ, SZ, 13);
      } else if (z === 'bag' && i === g.s.hot) {
        b.lineStyle(5, 0xff7a3a, 1);
        b.strokeRoundedRect(c.x - 3, c.y - 3, SZ + 6, SZ + 6, 16);
      }
      // package 74 (I11): a small pin on a pinned bottom button
      if (z === 'bag' && i < HOTBAR && pinned(g, i)) {
        const p = this.pinG;
        p.lineStyle(4, 0x5a3a1a, 1).lineBetween(c.x + SZ - 10, c.y + 8, c.x + SZ - 20, c.y + 22);
        p.fillStyle(0xe0403a, 1).fillCircle(c.x + SZ - 9, c.y + 6, 10);
        p.lineStyle(2, 0x7a1d1d, 1).strokeCircle(c.x + SZ - 9, c.y + 6, 10);
        p.fillStyle(0xffffff, 0.85).fillCircle(c.x + SZ - 12, c.y + 3, 3);
      }
      if (s && g.c.items[s.id]) {
        setIcon(this.ui, c.pic, s.id, SZ - 16);
        c.pic.setVisible(true).setAlpha(isHeld ? 0.5 : 1);
        const t = s.n > 1 ? String(s.n) : '';
        if (c.num.text !== t) c.num.setText(t);
      } else {
        c.pic.setVisible(false);
        if (c.num.text) c.num.setText('');
      }
    });
  }

  /** The highlight, tap, drag and quick-transfer command all use the
   * absolute chest slot, even when a held item comes from another shelf. */
  private offset(zone: Zone): number {
    return zone === 'chest' ? this.pageIndex * CHEST_SLOTS : 0;
  }

  private drawPager(): void {
    const paged = this.pageCount > 1;
    this.pager.clear();
    this.pageT.setText(paged ? `${this.pageIndex + 1} / ${this.pageCount}` : '');
    if (paged) {
      for (const sign of [-1, 1]) {
        const cx = this.pageT.x + sign * 92;
        const p = this.pager;
        p.fillStyle(0xf7dca0, 1).fillRoundedRect(cx - 39, 105, 78, 62, 16);
        p.lineStyle(4, 0xb7791f, 1).strokeRoundedRect(cx - 39, 105, 78, 62, 16);
        p.fillStyle(0x7a4a12, 1).fillTriangle(cx + sign * 12, 136, cx - sign * 10, 122, cx - sign * 10, 150);
      }
    }
  }

  private drawPouch(): void {
    const g = this.g;
    const ids = Object.keys(g.s.pouch).filter((id) => g.s.pouch[id]! > 0 && g.c.items[id]);
    const fit = 15;
    this.pageCount = ids.length <= fit ? 1 : Math.ceil(ids.length / (fit - 1));
    this.pageIndex = Math.min(this.pageCount - 1, this.pageIndex);
    const key =
      this.pageIndex +
      '/' +
      ids.map((id) => `${id}:${g.s.pouch[id]}:${plusOf(g, id)}`).join(',') +
      Object.values(g.s.gear).join(',');
    if (key === this.pouchKey) return;
    this.pouchKey = key;
    for (const o of this.pouchObjs) o.destroy();
    this.pouchObjs = [];
    const paged = this.pageCount > 1;
    this.drawPager();
    if (!ids.length) {
      this.pouchObjs.push(this.add(text(this.ui, this.pouchX, 200, 'Tools and keys\nwill go here.', 34, SOFT)));
      return;
    }
    const { shown } = pouchShown(ids, fit, this.pageIndex);
    const pitch = Math.max(40, Math.min(60, Math.floor(620 / (paged ? fit - 1 : shown.length))));
    const font = Math.max(24, Math.round(pitch * 0.57));
    const ic = Math.round(pitch * 0.85);
    shown.forEach((id, i) => {
      const y = 186 + i * pitch;
      const n = g.s.pouch[id]!;
      this.pouchObjs.push(this.add(icon(this.ui, id, this.pouchX + ic / 2, y + pitch / 2 - 4, ic)));
      // an upgraded sword or bow glints here too
      for (const o of glint(this.ui, this.pouchX + ic / 2, y + pitch / 2 - 4, ic, plusOf(g, id)))
        this.pouchObjs.push(this.add(o));
      const label = this.add(
        text(
          this.ui,
          this.pouchX + ic + 18,
          y + (pitch - font * 1.3) / 2 - 4,
          `${g.c.items[id]!.name}${n > 1 ? '  x' + n : ''}${Object.values(g.s.gear).includes(id) ? '  ✓ Worn' : ''}`,
          font,
          INK,
        ),
      );
      if (label.width > 440 - ic) label.setScale((440 - ic) / label.width);
      this.pouchObjs.push(label);
    });
  }

  private turnPage(direction: number): void {
    if (this.dragFrom) return;
    this.pageIndex = (this.pageIndex + direction + this.pageCount) % this.pageCount;
    if (this.zone === 'chest') this.sel = this.offset('chest') + (this.sel % CHEST_SLOTS);
    if (this.chestId) this.drawPager();
    Sound.sfx('tick');
  }

  /** Package 71: send the held thing, or the one under the cursor, to bottom button `to` (0 to 7). */
  private toButton(to: number, cur: Slot | null): void {
    if (this.held === null) {
      if (!cur) {
        Sound.sfx('nope');
        return;
      }
      if (this.zone === 'bag' && this.sel === to) return;
      this.held = this.sel;
      this.heldZone = this.zone;
    }
    this.choose('bag', to);
  }

  private cellAt(x: number, y: number): { zone: Zone; index: number } | null {
    for (const zone of ['bag', 'chest'] as const) {
      const cells = zone === 'bag' ? this.bagCells : this.chestCells;
      const pad = (PITCH - SZ) / 2;
      const index = cells.findIndex(
        (c) => x > c.x - pad && x <= c.x + SZ + pad && y > c.y - pad && y <= c.y + SZ + pad,
      );
      if (index >= 0) return { zone, index: this.offset(zone) + index };
    }
    return null;
  }

  private choose(zone: Zone, index: number): void {
    this.sayT = 0;
    this.zone = zone;
    this.sel = index;
    if (this.held === null) {
      if (!this.slots(zone)[index]) {
        Sound.sfx('nope');
        return;
      }
      if (zone === 'bag' && pinned(this.g, index)) {
        this.stays();
        return;
      }
      this.held = index;
      this.heldZone = zone;
      Sound.sfx('pick');
      return;
    }
    const from = this.held;
    const fromZone = this.heldZone;
    this.held = null;
    const action = slotAction(this.g, this.slots(fromZone), from, this.slots(zone), index);
    if (action === 'none') return;
    if (action === 'pinned') {
      this.stays();
      return;
    }
    if (action === 'full') {
      this.stays('That stack is full. Try another space.');
      return;
    }
    if (this.chestId && (fromZone === 'chest' || zone === 'chest'))
      this.keys.send({
        c: 'slotMove',
        chest: this.chestId,
        from,
        to: index,
        fromChest: fromZone === 'chest',
        toChest: zone === 'chest',
      });
    else this.keys.send({ c: 'move', from, to: index });
    Sound.sfx('pick');
  }

  private screenCell(x: number, y: number) {
    const root = this.root;
    return this.cellAt((x - root.x) / root.scaleX, (y - root.y) / root.scaleY);
  }

  drag(x0: number, y0: number, x: number, y: number): void {
    const from = this.screenCell(x0, y0);
    if (!from) return;
    const sl = this.slots(from.zone)[from.index];
    if (!sl || (from.zone === 'bag' && pinned(this.g, from.index))) return;
    this.dragFrom = from;
    this.dragTo = this.screenCell(x, y);
    this.held = null;
    this.sayT = 0;
    setIcon(this.ui, this.dragPic, sl.id, SZ + 8);
    const root = this.root;
    // Keep the picture in view even at the edge. Only the pointer chooses the drop slot.
    const margin = (SZ + 8) / 2;
    const cx = (x - root.x) / root.scaleX;
    const cy = (y - root.y) / root.scaleY - (touchState.shown ? 86 : 58);
    this.dragPic
      .setPosition(Math.max(margin, Math.min(W - margin, cx)), Math.max(margin, Math.min(H - margin, cy)))
      .setVisible(true);
  }

  cancelDrag(): void {
    this.dragPic.setVisible(false);
    this.dragFrom = this.dragTo = null;
  }

  drop(x0: number, y0: number, x1: number, y1: number): boolean {
    this.cancelDrag();
    const from = this.screenCell(x0, y0);
    const to = this.screenCell(x1, y1);
    if (!from) return false;
    if (!to || !this.slots(from.zone)[from.index]) return true;
    this.held = from.index;
    this.heldZone = from.zone;
    this.choose(to.zone, to.index);
    return true;
  }

  /** Package 74: a pinned thing stays put: a "no" and a short line saying so. */
  private stays(
    message = touchState.shown ? 'Pinned. Hold the button to unpin it.' : 'Pinned. Press N on that button to unpin it.',
  ): void {
    this.message = message;
    Sound.sfx('nope');
    this.held = null;
    this.sayT = 2;
  }

  /** Package 74 (I11): sort the bag. */
  private tidy(): void {
    this.held = null;
    this.keys.send({ c: 'tidy' });
  }

  /** Package 74 (I11): pin or unpin the thing on bottom button i. */
  private pin(i: number): boolean {
    if (i < 0 || i >= HOTBAR || !this.g.s.bag[i]) {
      Sound.sfx('nope');
      return false;
    }
    this.held = null;
    this.sayT = 0;
    this.keys.send({ c: 'pin', slot: i });
    return true;
  }

  private doWork(): void {
    if (!this.nearby || !this.workButton || this.done) return;
    this.workButton = false;
    this.held = null;
    this.keys.send({ c: 'site', id: this.nearby.id });
    this.done = true;
  }

  // Slots and the green action button handle touch directly. The only extra
  // button a child needs is a way to put a stack back, then leave the bag.
  get touchBackOnly(): string {
    return this.held === null ? 'Close' : 'Cancel';
  }

  private quick(): void {
    const s = this.slots(this.zone)[this.sel];
    if (!s) return;
    this.held = null;
    if (!this.chestId) {
      if (this.g.c.items[s.id]?.heal) this.keys.send({ c: 'eat', slot: this.sel });
      else Sound.sfx('nope');
      return;
    }
    if (this.zone === 'bag' && pinned(this.g, this.sel)) {
      this.stays();
      return;
    }
    const toChest = this.zone === 'bag';
    const dst = this.slots(toChest ? 'chest' : 'bag');
    // Match addTo's order. Show the shelf the stack went to, even
    // when it filled an existing pile on an earlier shelf.
    const match = dst.findIndex((b) => b?.id === s.id && b.n < (this.g.c.items[s.id]?.stack ?? 99));
    const target = match >= 0 ? match : dst.indexOf(null);
    if (target < 0) {
      this.stays(toChest ? 'Chest full. Pick a stack to swap.' : 'Bag full. Pick a stack to swap.');
      return;
    }
    if (toChest) {
      this.pageIndex = Math.floor(target / CHEST_SLOTS);
      this.drawPager();
    }
    this.keys.send({ c: 'chest', chest: this.chestId, from: this.sel, toChest });
  }

  /** Touch: the Gear tab (issue 58) and the Tidy button (package 74). Elsewhere the menu's own taps work as before. */
  tap(x: number, y: number): boolean {
    if (this.pageCount > 1) {
      for (const dir of [-1, 1]) {
        if (within(x, y, this.pageT.x + 92 * dir - 39, 105, 78, 62, 10)) {
          this.turnPage(dir);
          return true;
        }
      }
    }
    if (this.eatT.text && within(x, y, this.eatT.x - 92, 881, 184, 72, 8)) {
      this.quick();
      return true;
    }
    if (this.actionT.text && within(x, y, this.bagX + 521, 695, 218, 72, 8)) {
      if (this.workButton) this.doWork();
      else this.quick();
      return true;
    }
    const cell = this.cellAt(x, y);
    if (cell) {
      this.choose(cell.zone, cell.index);
      return true;
    }
    const gb = this.gearBox;
    if (gb.w && within(x, y, gb.x, gb.y, gb.w, gb.h, MENU_METRICS.touchPadding)) {
      this.gearTap = true;
      return true;
    }
    const b = this.tidyBox;
    if (!this.tidyT || !within(x, y, b.x, b.y, b.w, b.h, MENU_METRICS.touchPadding)) return false;
    this.tidy();
    return true;
  }

  /** Touch (package 74): a long press on a bottom button pins or unpins the thing on it. */
  hold(x: number, y: number): boolean {
    for (let i = 0; i < HOTBAR; i++) {
      const c = this.bagCells[i]!;
      if (x >= c.x && x <= c.x + SZ && y >= c.y && y <= c.y + SZ) {
        this.zone = 'bag';
        this.sel = i;
        return this.pin(i);
      }
    }
    return false;
  }

  update(dt: number): void {
    if (this.done) return;
    if (this.keys.take('KeyB') && this.workButton) {
      this.doWork();
      return;
    }
    this.t += dt;
    const g = this.g;
    const n = this.nav(dt);
    if (n.x || n.y) this.move(n.x, n.y);
    const list = this.slots(this.zone);
    const cur = list[this.sel] ?? null;
    // G is no direction key, so it reaches this line in both views. Take it first: a press made while she
    // holds a stack must not wait and put another one down later.
    if (
      this.keys.take('KeyG') &&
      !this.chestId &&
      this.zone === 'bag' &&
      this.held === null &&
      !this.dragFrom &&
      canPutDown(g, this.sel) &&
      !pinned(g, this.sel)
    ) {
      this.keys.send({ c: 'drop', slot: this.sel });
      this.done = true;
      return;
    }
    if (this.act()) {
      if (this.chestId && this.held === null) this.quick();
      else this.choose(this.zone, this.sel);
    }
    if (this.pageCount > 1) {
      if (this.keys.take('PageDown')) this.turnPage(1);
      if (this.keys.take('PageUp')) this.turnPage(-1);
    }
    // 1 to 8: the thing picked up (or under the cursor) goes to that bottom button, swapping what was there
    const digit = this.keys.takeDigit();
    if (digit >= 0) this.toButton(digit, cur);
    if (!this.chestId && this.keys.take('KeyT')) this.tidy();
    if (this.keys.take('KeyN')) this.pin(this.zone === 'bag' ? this.sel : -1);
    if (this.zone === 'bag' && this.keys.take('KeyR')) {
      const d = cur ? g.c.items[cur.id] : undefined;
      if (d?.heal) {
        this.held = null;
        this.keys.send({ c: 'eat', slot: this.sel });
      } else Sound.sfx('nope');
    }
    if (this.back()) {
      if (this.held !== null) this.held = null;
      else this.done = true;
    }
    if (this.keys.take('KeyE')) this.done = true;
    const gearTap = this.gearTap;
    this.gearTap = false;
    if (!this.chestId && (gearTap || (this.held === null && this.keys.take('KeyQ')))) {
      this.held = null;
      this.ui.open('gear');
      return;
    }

    this.box.clear();
    this.pinG.clear();
    this.fillCells(this.bagCells, g.s.bag, 'bag');
    if (this.chestId) this.fillCells(this.chestCells, this.slots('chest'), 'chest');
    const s = this.slots(this.zone)[this.sel] ?? null;
    const d = s ? g.c.items[s.id] : undefined;
    this.sample(s?.id, dt, this.bagX - 20);
    this.nameT.setText(d && s ? `${s.n > 1 ? s.n + ' ' : ''}${s.n > 1 ? (d.names ?? d.name + 's') : d.name}` : 'Empty');
    this.sayT = Math.max(0, this.sayT - dt);
    const touch = touchState.shown;
    const site = this.nearby ?? trackedSite(g);
    const offer = this.nearby && siteHint(g, this.nearby);
    // Food belongs to the selected item, work to the nearby site. They
    // can both be available, including when the first stack is an apple.
    const food = d?.heal && !this.chestId && s;
    const full = g.s.hp >= g.s.maxHp;
    const reserved = food && (site?.needs[food.id] || count(g, food.id) <= promised(g, food.id));
    const canEat = food && !full && !reserved && !this.dragFrom;
    this.eatT.setText(canEat ? (touch ? 'Eat' : 'R  Eat') : '');
    if (canEat) {
      this.box.fillStyle(0x176747, 1).fillRoundedRect(this.eatT.x - 92, 881, 184, 72, 18);
      this.box.lineStyle(4, 0x11472f, 1).strokeRoundedRect(this.eatT.x - 92, 881, 184, 72, 18);
    }
    this.workButton = !!offer && offer !== 'needs' && !this.dragFrom;
    const verb = g.c.strings['hint:' + offer];
    const button = this.workButton
      ? `${touch ? '' : 'B  '}${verb}${site?.id === 'cart_track' ? ' track' : ''}`
      : s && this.chestId
        ? this.zone === 'bag'
          ? 'Store'
          : 'Take'
        : '';
    this.actionT.setText(button);
    if (button) {
      this.box.fillStyle(0x176747, 1).fillRoundedRect(this.bagX + 521, 695, 218, 72, 18);
      this.box.lineStyle(4, 0x11472f, 1).strokeRoundedRect(this.bagX + 521, 695, 218, 72, 18);
    }
    // the mouse reaches the menus only in the 3D view: Classic has the keys
    const byKeys = !touch && !threeView;
    const tap = touch ? 'Tap' : byKeys ? 'Press Space on' : 'Click';
    let guide = button ? `${tap} two spots or drag to swap.` : `${tap} an item, then its new spot. Or drag it.`;
    let extra = this.chestId ? 'Swap even when both are full.' : 'Fix and Build use items straight from your bag.';
    if (byKeys) {
      guide = this.chestId ? 'Press Space to move a stack across.' : `${tap} an item, then its new spot.`;
      if (this.chestId) extra = 'Press 1 to 8 to swap with a bottom button.';
    }
    if (this.chestId && this.pageCount > 1)
      extra = touch ? 'Tap the arrows to change shelves.' : 'Change shelves with Page Up and Page Down.';
    if (site && !this.chestId) {
      const missing = offer === 'needs';
      const name = site.id === 'cart_track' ? 'the track' : site.name;
      if (this.workButton) {
        guide = `${verb} ${name}`;
        extra = `Use ${siteSupplies(g, site)}.`;
      } else if (missing) {
        extra = `Find ${siteSupplies(g, site, true)} more.`;
      } else if (site.id === 'cart_track' || (s && site.needs[s.id])) {
        extra = `Take ${siteSupplies(g, site)} to the star.`;
      }
    }
    if (this.dragFrom) {
      const a = this.dragFrom;
      const b = this.dragTo;
      const action = b && slotAction(g, this.slots(a.zone), a.index, this.slots(b.zone), b.index);
      guide =
        action === 'full'
          ? 'That stack is full.'
          : action === 'pinned'
            ? 'This one is pinned.'
            : action === 'swap'
              ? 'Let go to swap these two.'
              : action === 'stack'
                ? 'Let go to join the stacks.'
                : action === 'move'
                  ? 'Let go to put it here.'
                  : 'Drag to a new spot.';
    }
    const lineWidth = button ? 500 : 747;
    this.guideT.setText(guide).setScale(Math.min(1, lineWidth / Math.max(1, this.guideT.width)));
    this.extraT.setText(extra).setScale(Math.min(1, lineWidth / Math.max(1, this.extraT.width)));
    let detail = touch ? touchLine(d?.desc ?? '') : (d?.desc ?? '');
    if (this.chestId && s) detail = 'Store or take a stack, or swap it with another one.';
    else if (s && site?.needs[s.id])
      detail = this.nearby
        ? 'These can stay here. The job takes what it needs.'
        : 'Go to the star. Choose Fix or Build. These can stay here.';
    else if (d?.grows) detail = 'Move seeds to a bottom button to plant them on your farm.';
    else if (d?.heal)
      detail = full
        ? 'Your hearts are full.'
        : reserved
          ? 'Keep this for your quest.'
          : 'Choose Eat to get hearts back.';
    else if (!detail && d?.place) detail = 'You can build with this at home.';
    else if (!detail && !s) detail = 'You can move an item here.';
    if (!detail && !touch && !this.chestId && canPutDown(g, this.sel) && !pinned(g, this.sel))
      detail = 'Press G to leave this stack on the ground.';
    if (!detail)
      detail = touch ? 'Hold a bottom button to pin or unpin it.' : 'Press N to pin or unpin a bottom button.';
    this.descT.setText(
      this.sayT > 0
        ? this.message
        : this.held !== null
          ? `${tap} a new spot to move it. ${tap} the same spot to cancel.`
          : detail,
    );
    if (this.workButton && !this.sayT && this.held !== null && s && site?.needs[s.id]) {
      const pick = byKeys ? 'press Space on' : tap.toLowerCase();
      this.descT.setText(`Choose ${verb} to use these here. Or ${pick} a new spot to move them.`);
    }
    this.descT.setScale(canEat ? Math.min(1, (this.eatT.x - 116 - this.descT.x) / Math.max(1, this.descT.width)) : 1);
    this.gemT.setText(`${g.s.emeralds} emeralds`);
    if (!this.chestId) this.drawPouch();
  }
}

register('bag', (ui) => new BagMenu(ui));
register('chest', (ui, arg) => new BagMenu(ui, arg));
