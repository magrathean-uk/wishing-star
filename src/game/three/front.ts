import type Phaser from 'phaser';
export { shortcuts } from './controls.ts';
import { previewBuild } from '../viewMode.ts';
import { app, PERSONAL_BROKEN, xmasNow } from '../app.ts';
import { touchState } from '../input.ts';
import { type Txt, outlined, text, W, H } from '../ui/kit.ts';
import { type Page, pages, preview } from './destinations.ts';
import { openCanvas } from './screen.ts';
import { Diorama } from './diorama.ts';
import { ivory, plate } from './hud.ts';
import titleURL from './textures/title.webp?url';
import paperURL from './textures/paper.webp?url';
import facesURL from './textures/faces.webp?url';
import faces from './textures/faces.json';
import items from './textures/items.json';
import itemsURL from './textures/items.webp?url';
import places from './textures/places.json';
import placesURL from './textures/places.webp?url';
import { art } from '../assets.ts';
import postcards from './textures/postcards.json';
import postcardsURL from './textures/postcards.webp?url';

export function startGraphics(): boolean {
  if (openCanvas()) return true;
  if (!previewBuild) return false;
  const el = document.createElement('main');
  el.id = 'graphics-help';
  el.style.cssText =
    'height:100dvh;background:radial-gradient(ellipse at top,#284761,#0e192a 80%);color:#fff1d0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(6px,2vh,19px);text-align:center;padding:0 7%;box-sizing:border-box;';
  const title = document.createElement('img');
  title.src = titleURL;
  title.alt = 'Amelia and the Wishing Star';
  title.style.cssText = 'width:min(82vw,52vh,450px);object-fit:contain';
  const heading = document.createElement('h1');
  heading.style.cssText = 'font:600 clamp(23px,4vh,38px) Fredoka,sans-serif;margin:0';
  heading.textContent = 'The island needs WebGL 2';
  const advice = document.createElement('p');
  advice.style.cssText = 'font:700 clamp(16px,2.7vh,23px)/1.45 Nunito,sans-serif;max-width:32em;margin:0';
  advice.textContent =
    'Try turning on graphics acceleration in your browser, or open the game in another browser that supports WebGL 2.';
  const button = document.createElement('button');
  button.textContent = 'Try again';
  button.style.cssText =
    'border-radius:14px;border:3px solid #edb448;background:#fff0c8;color:#382613;font:600 21px Fredoka,sans-serif;padding:10px 38px;cursor:pointer;';
  button.addEventListener('click', () => window.location.reload());
  el.append(title, heading, advice, button);
  document.getElementById('game')!.append(el);
  button.focus();
  return false;
}

// The three sheets are rendered from the same models as the island.
// Publish their frames together. The first hotbar never needs to wait for
// a large icon download or a second set of classic asset indexes.
const sheets = [
  { key: 'three-faces', url: facesURL, ...faces },
  { key: 'three-items', url: itemsURL, ...items },
  { key: 'three-places', url: placesURL, ...places },
];

export function loadBook(scene: Phaser.Scene, onTitle: boolean): () => boolean {
  for (const { key, url } of sheets) scene.load.image(key, url);
  scene.load.image('three-paper', paperURL);
  if (onTitle) {
    scene.load.image('three_title', titleURL);
    if (previewBuild) scene.load.image('three-postcards', postcardsURL);
  }
  return () => {
    if (sheets.some(({ key }) => !scene.textures.exists(key)) || (onTitle && !scene.textures.exists('three_title')))
      return false;
    for (const { key, names, cell, cols } of sheets) {
      const sheet = scene.textures.get(key);
      for (const [i, name] of names.entries()) {
        sheet.add(name, 0, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
        art.where[name] = key;
      }
    }
    if (onTitle && scene.textures.exists('three-postcards')) {
      const sheet = scene.textures.get('three-postcards');
      const { width, height, cols, names } = postcards;
      for (const [i, name] of names.entries()) {
        sheet.add(name, 0, (i % cols) * width, Math.floor(i / cols) * height, width, height);
      }
    }
    return true;
  };
}

export { World3D } from './World3D.ts';
type G = Phaser.GameObjects.Graphics;
const gold = 0xf6c777;
const centre = 467;
function gem(g: G, x: number, y: number, r: number) {
  g.fillStyle(0xeea84d, 1).fillTriangle(x - r, y, x, y - r, x + r, y);
  g.fillStyle(0xdf8431, 1).fillTriangle(x - r, y, x, y + r, x + r, y);
  g.fillStyle(0xffefc1, 1).fillTriangle(x - r, y, x, y - r, x, y);
}
function line(g: G, x: number, y: number, span: number) {
  g.lineStyle(2, gold, 0.86)
    .lineBetween(x - span, y, x - 18, y)
    .lineBetween(x + 18, y, x + span, y);
  gem(g, x, y, 10);
  for (const side of [-1, 1]) {
    gem(g, x + side * (span + 11), y, 5);
    g.lineStyle(1, gold, 0.41).lineBetween(x + side * 48, y + 5, x + side * (span * 0.76), y + 5);
  }
}
function button(g: G, x: number, y: number, width: number, height: number, selected: boolean) {
  plate(g, x - width / 2, y - height / 2, width, height, selected);
  if (selected)
    for (const side of [-1, 1]) {
      const xx = x + (width / 2 - 37) * side;
      gem(g, xx, y, 11);
      gem(g, xx - 15 * side, y, 4);
    }
}
function shadow(scene: Phaser.Scene, side: boolean) {
  const shade = scene.add.graphics();
  if (side) shade.fillGradientStyle(0x081829, 0x081829, 0x041225, 0x041225, 0.81, 0, 0.86, 0).fillRect(0, 0, 1324, H);
  shade.fillGradientStyle(0x0a1020, 0x0a1020, 0x060914, 0x060914, 0, 0, 0.81, 0.81).fillRect(0, H - 232, W, 232);
  if (!side) shade.fillGradientStyle(0x081127, 0x081127, 0x061021, 0x061021, 0.91, 0.91, 0, 0).fillRect(0, 0, W, 344);
}
function heading(scene: Phaser.Scene, x: number, y: number, words: string, size: number): Txt {
  return scene.add
    .text(x, y, words, {
      fontFamily: 'Georgia, Times New Roman, serif',
      fontStyle: 'bold',
      fontSize: size + 'px',
      color: '#ffe5a6',
      stroke: '#14131a',
      strokeThickness: 5,
      shadow: { offsetX: 0, offsetY: 4, blur: 6, color: '#180f18', fill: true },
    })
    .setOrigin(0.5);
}

class LiveScene {
  private show: Diorama;
  protected scene: Phaser.Scene;
  private readonly ids?: readonly string[];
  constructor(scene: Phaser.Scene, ids?: readonly string[]) {
    this.scene = scene;
    this.ids = ids;
    this.show = new Diorama(scene.game, ids);
    shadow(scene, !ids);
    scene.events.once('shutdown', () => this.show.dispose());
  }
  update(dt: number, sel = 0): void {
    this.show.update(dt, sel);
  }
  protected refreshSeason(): void {
    if (this.show.winter === xmasNow()) return;
    this.show.dispose();
    this.show = new Diorama(this.scene.game, this.ids);
  }
  movePointer(x: number): void {
    this.show.movePointer((x * 2) / W - 1);
  }
}

export class Cover extends LiveScene {
  readonly visits = pages.visits.map((row) => row.label);
  readonly places = pages.places.map((row) => row.label);
  readonly games = pages.games.map((row) => row.label);
  get returning() {
    if (!previewBuild) return -1;
    const url = new URL(location.href);
    const index = pages.games.findIndex((row) => row.visit === url.searchParams.get('games'));
    if (index < 0) return -1;
    url.searchParams.delete('games');
    history.replaceState(history.state, '', url.href);
    return index;
  }
  private readonly card?: Phaser.GameObjects.Image;
  private readonly frame: G;
  private readonly hint: Txt;
  private readonly folio: Txt;
  private activeCard = -1;
  private readonly logo: Phaser.GameObjects.Image | null;
  private readonly caption: Txt;
  private readonly greeting: Txt[] = [];
  private readonly instructions: Txt;
  private top = 0;
  private step = 0;
  private w = 0;
  private count = 0;
  private split = 0;
  private column(index: number): number {
    return this.split ? (index < this.split ? 295 : 819) : centre;
  }
  constructor(scene: Phaser.Scene) {
    super(scene);
    this.logo = scene.textures.exists('three_title')
      ? scene.add.image(centre, 277, 'three_title').setOrigin(0.5)
      : null;
    this.caption = heading(scene, centre, 126, '', 65);
    if (!previewBuild) {
      // Use Nunito / Fredoka for every accent in the original greeting.
      for (const [i, words] of [app.personal.greeting1, app.personal.greeting2].entries()) {
        if (!words) continue;
        const line = scene.add
          .text(1375, i === 0 ? 136 : 225, words, {
            fontFamily: 'Fredoka, Nunito, sans-serif',
            fontStyle: '600',
            fontSize: i === 0 ? '86px' : '56px',
            color: i === 0 ? '#ffe7a0' : '#fff9e7',
            stroke: '#291d30',
            strokeThickness: i === 0 ? 10 : 7,
            shadow: { offsetX: 0, offsetY: 5, blur: 7, color: '#171123', fill: true },
          })
          .setOrigin(0.5);
        line.setScale(Math.min(1, 953 / line.width));
        this.greeting.push(line);
      }
      if (app.personalBroken)
        outlined(scene, W / 2, 20, PERSONAL_BROKEN, 26)
          .setOrigin(0.5, 0)
          .setDepth(9);
    }
    this.folio = outlined(scene, 557, 94, '', 30).setOrigin(0.5).setColor('#ffe8a5');
    if (scene.textures.exists('three-postcards'))
      this.card = scene.add
        .image(1476, 201, 'three-postcards', postcards.names[0])
        .setOrigin(0.5)
        .setDisplaySize(608, 342);
    this.frame = scene.add.graphics();
    this.hint = text(scene, 1476, 402, '', 33, ivory).setOrigin(0.5);

    this.instructions = outlined(scene, W - 46, H - 55, '', 27)
      .setOrigin(1, 0.5)
      .setDepth(8)
      .setColor('#ffe9be');
    document.title = (document.title.startsWith('TEST') ? 'TEST: ' : '') + 'Amelia and the Wishing Star';
  }
  hide(): void {
    this.showCard(null, -1);
    this.logo?.setVisible(false);
    this.caption.setVisible(false);
    this.instructions.setVisible(false);
    for (const line of this.greeting) line.setVisible(false);
  }
  private showCard(page: Page | null, selected: number): void {
    const pick = page ? preview(page, selected) : null;
    this.activeCard = -1;
    this.folio
      .setVisible(page === 'visits' || page === 'places')
      .setText(page === 'places' ? '2   /   2' : '1   /   2');
    this.frame.clear();
    this.card?.setVisible(!!pick);
    this.hint.setVisible(!!pick && !!this.card);
    if (!pick || !this.card) return;
    this.activeCard = selected;
    this.card.setFrame(pick.visit);
    const g = this.frame;
    g.lineStyle(19, 0x120d0c, 0.52).strokeRoundedRect(1167, 29, 618, 398, 10);
    g.lineStyle(13, 0x152532, 1).strokeRoundedRect(1167, 26, 618, 398, 9);
    g.fillStyle(0x152532, 1).fillRect(1162, 372, 628, 52);
    g.lineStyle(2.5, gold, 1).strokeRoundedRect(1162, 21, 628, 408, 13);
    g.lineStyle(1.5, 0xfbe2a6, 0.74).strokeRect(1172, 30, 608, 342);
    g.lineStyle(1, 0xffea9d, 0.68).lineBetween(1174, 424, 1778, 424);
    for (const x of [1171, 1781]) for (const y of [30, 372]) gem(g, x, y, 9);
    this.hint.setText(pick.hint).setScale(1);
    if (this.hint.width > 585) this.hint.setScale(585 / this.hint.width);
  }
  draw(g: G, labels: Txt[], rows: string[], mode: string, selected: number): void {
    this.refreshSeason();
    const menu = mode === 'menu';
    const arcade = mode === 'games';
    const visit = mode === 'visits' || mode === 'places' || mode === 'games';
    this.showCard(visit ? mode : null, selected);
    const large = menu && rows.length <= 4;
    const compact = menu && rows.length <= 3;
    for (const line of this.greeting) line.setVisible(menu);
    const logoWidth = menu ? (large ? 746 : 656) : visit ? 0 : 442;
    this.logo
      ?.setVisible(!visit)
      .setDisplaySize(logoWidth, logoWidth * 0.606)
      .setY(menu ? (compact ? 284 : large ? 241 : 202) : 154);
    this.caption.setVisible(!menu || !this.logo);
    this.caption.setText(
      arcade ? 'Mini-games' : visit ? 'Explore the island' : menu ? 'Amelia and the Wishing Star' : 'Options',
    );
    this.caption
      .setX(visit ? 557 : centre)
      .setY(visit ? 162 : menu ? 241 : 344)
      .setFontSize(menu ? 51 : 64);
    this.step = visit ? (arcade ? 111 : 105) : menu ? (large ? 109 : 104) : 103;
    this.top = visit ? (arcade ? 349 : 291) : menu ? (compact ? 596 : large ? 538 : 461) : 459;
    this.count = rows.length;
    this.split = visit ? Math.ceil(this.count / 2) : 0;
    this.w = menu ? 564 : visit ? 488 : 644;
    g.clear();
    if (!menu) line(g, visit ? 557 : centre, visit ? 222 : 397, 238);
    const guide = visit
      ? 'Arrow keys to choose     Space to play     X to go back'
      : menu
        ? '↑ ↓   Choose      Space   Play      F   Full screen'
        : '← →   Change      Space   Choose      X   Back';
    this.instructions.setText(guide).setVisible(!touchState.shown);
    labels.forEach((l, i) => {
      const value = rows[i];
      l.setVisible(value !== undefined);
      if (value === undefined) return;
      const on = i === selected;
      const y = this.top + (this.split ? i % this.split : i) * this.step;
      button(g, this.column(i), y, this.w, visit ? 94 : 91, on);
      const turn = visit && i === this.split - 1;
      if (turn) {
        const d = mode === 'places' ? -1 : 1;
        const x = this.column(i) + d * 167;
        g.lineStyle(6, gold, 1)
          .lineBetween(x - d * 6, y - 11, x + d * 6, y)
          .lineBetween(x - d * 6, y + 11, x + d * 6, y);
      }
      const change = mode === 'options' && i < 3;
      const maximum = this.w - (change ? 174 : 134);
      l.setOrigin(0.5)
        .setPosition(this.column(i), y)
        .setScale(1)
        .setFontSize(menu ? 44 : visit ? 38 : 40)
        .setColor(on ? '#fff2c4' : turn ? '#ffd782' : ivory)
        .setText(value);
      if (l.width > maximum) l.setScale(maximum / l.width);
      if (change)
        for (const d of [-1, 1]) {
          const x = centre + d * (this.w / 2 - 67);
          g.fillStyle(gold, on ? 1 : 0.76).fillTriangle(x + d * 8, y, x - d * 6, y - 14, x - d * 6, y + 14);
        }
    });
  }
  row(x: number, y: number): number {
    if (this.activeCard >= 0 && x >= 1162 && x <= 1790 && y >= 21 && y <= 429) return this.activeCard;
    const row = Math.round((y - this.top) / this.step);
    const i = row + (this.split && x > 557 ? this.split : 0);
    return Math.abs(x - this.column(i)) <= this.w * 0.5 &&
      row >= 0 &&
      row < (this.split || this.count) &&
      i < this.count &&
      Math.abs(y - this.top - row * this.step) < 46
      ? i
      : -1;
  }
  direction(x: number): number {
    return x < centre ? -1 : 1;
  }
  open(index: number, page: Page): Page | undefined {
    const choice = pages[page][index];
    if (choice?.next) return choice.next;
    const visit = choice?.visit;
    if (!visit) return;
    const url = new URL(location.href);
    url.searchParams.set('visit', visit);
    location.assign(url.href);
  }
}

export class Gallery extends LiveScene {
  readonly name: Txt;
  readonly help: Txt;
  private readonly markers: G;
  private readonly count: number;
  constructor(scene: Phaser.Scene, ids: readonly string[]) {
    super(scene, ids);
    this.count = ids.length;
    const g = scene.add.graphics();
    heading(scene, W / 2, 99, 'Who will you be?', 84);
    line(g, W / 2, 170, 257);
    button(g, 144, 94, 204, 84, false);
    text(scene, 144, 94, '‹  Back', 36, ivory).setOrigin(0.5);
    button(g, W / 2, 905, 624, 96, true);
    this.name = text(scene, W / 2, 905, '', 44, ivory).setOrigin(0.5);
    this.help = outlined(scene, W / 2, H - 54, '←  →   Choose      Space   Play      X   Back', 27)
      .setOrigin(0.5)
      .setColor('#ffe9be');
    this.markers = scene.add.graphics();
  }
  private x(i: number): number {
    return W / 2 + (i - (this.count - 1) * 0.5) * 273;
  }
  focus(i: number, label: string) {
    this.name.setText('Play as ' + label);
    this.markers.clear();
    for (let n = 0; n < this.count; n++) {
      const x = this.x(n);
      if (n === i) line(this.markers, x, 805, 86);
      else this.markers.fillStyle(gold, 0.76).fillCircle(x, 805, 4);
    }
  }
  at(x: number, y: number): number {
    if (x > 42 && x < 246 && y > 49 && y < 139) return -3;
    if (Math.abs(x - W / 2) < 313 && Math.abs(y - 905) < 52) return -2;
    if (y < 210 || y > 825) return -1;
    const i = Math.round((x - W / 2) / 273 + (this.count - 1) * 0.5);
    return i >= 0 && i < this.count ? i : -1;
  }
}
