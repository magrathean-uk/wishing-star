// The look of every menu: cream panels with a warm border, big rounded letters, high contrast.
import type Phaser from 'phaser';
import { threeView } from '../viewMode.ts';
import { bookCell } from '../three/book.ts';
import { art, dropIcon2Wait, frameFor, loadUiFrame, ICON2_MIN, icon2Key, uiPage, wantIcon2 } from '../assets.ts';
import { generatedGraphics } from '../denseCanvas.ts';

export const W = 1920;
export const H = 1080;
/**
 * The UI scene's layers, lowest first. Everything passive (the HUD, key pictures, bubbles, messages, sparkles, the
 * hurt edge, the skip ring) sits below TALK; the things she uses (talk box, rules card, morning card, menu) sit at
 * TALK and above. Only one of those is shown at a time: UI.focus() picks it (G, build 5: "make sure always the
 * element interacting with is on the screen above others").
 */
export const LAYER = {
  bubble: 30,
  msg: 40,
  banner: 45,
  bits: 46,
  edge: 47,
  skip: 48,
  portrait: 49,
  talk: 50,
  talkKey: 51,
  morning: 58,
  card: 60,
  menu: 70,
} as const;
/** Move a panel (a container or an image) so all of it lies inside the W x H UI area. */
export function clampOnScreen(o: Phaser.GameObjects.Container | Phaser.GameObjects.Image): void {
  const b = o.getBounds();
  const dx = b.x < 0 ? -b.x : b.right > W ? W - b.right : 0;
  const dy = b.y < 0 ? -b.y : b.bottom > H ? H - b.bottom : 0;
  if (dx || dy) o.setPosition(o.x + dx, o.y + dy);
}
export const INK = '#3b2a1a';
export const SOFT = '#7a5a35';
export const CREAM = 0xfff8e7;
export const GOLD = 0xf2b84b;
export const BROWN = 0x3b2a1a;
export const SKYBLUE = 0x9ad8ff;
export const GREEN = 0x7be37b;
export const RED = 0xff6a6a;

/** Logical menu dimensions shared by the bag and the menu help line. */
export const MENU_METRICS = { slotSize: 76, slotPitch: 84, slotBorder: 5, touchPadding: 12, helpSize: 28 } as const;

export type Txt = Phaser.GameObjects.Text;

/** Phaser text owns a bitmap. Repaint it when the WebGL buffer changes density, keeping its bounds in game units. */
export function screenText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  str: string,
  style: Phaser.Types.GameObjects.Text.TextStyle,
): Txt {
  const renderer = scene.game.renderer;
  // in quarter steps, rounded up: the buffer follows the window, and a fractional density makes Phaser reallocate
  // the text canvas on every setText (its size check compares a truncated width)
  const density = () => Math.max(1, Math.ceil((renderer.width / W) * 4 - 1e-6) / 4);
  const t = scene.add.text(x, y, str, { ...style, resolution: density() });
  const refresh = () => {
    const next = density();
    if (t.style.resolution !== next) t.setResolution(next);
  };
  renderer.on('resize', refresh);
  t.once('destroy', () => renderer.off('resize', refresh));
  return t;
}

export function text(scene: Phaser.Scene, x: number, y: number, str: string, size = 32, color = INK, wrap = 0): Txt {
  const t = screenText(scene, x, y, str, {
    fontFamily: 'Nunito, sans-serif',
    fontStyle: '700',
    fontSize: `${size}px`,
    color,
    wordWrap: wrap ? { width: wrap, useAdvancedWrap: true } : undefined,
    lineSpacing: 6,
  });
  t.setScrollFactor(0);
  return t;
}
export function title(scene: Phaser.Scene, x: number, y: number, str: string, size = 48, color = INK): Txt {
  const t = screenText(scene, x, y, str, {
    fontFamily: 'Fredoka, Nunito, sans-serif',
    fontStyle: '600',
    fontSize: `${size}px`,
    color,
  });
  t.setScrollFactor(0);
  return t;
}
/**
 * A Done button at the foot of a menu whose Space never closes it (a shop, the crafting table, the jukebox): the
 * arrows reach it after the last choice and Space or a tap on it closes the menu, so a child with only the arrows
 * and Space can always leave. Drawn into `g`, centred on `cx`, with its top at `y`; returns the word.
 */
export const DONE_W = 240;
export const DONE_H = 70;
export function doneButton(
  scene: Phaser.Scene,
  g: Phaser.GameObjects.Graphics,
  cx: number,
  y: number,
  on: boolean,
): Txt {
  g.fillStyle(on ? GOLD : 0xe8d9b5, 1).fillRoundedRect(cx - DONE_W / 2, y, DONE_W, DONE_H, 20);
  g.fillStyle(0xfffdf2, 1).fillRoundedRect(cx - DONE_W / 2 + 6, y + 6, DONE_W - 12, DONE_H - 12, 16);
  return text(scene, cx, y + 16, 'Done', 36, INK).setOrigin(0.5, 0);
}
/** Touch: is (x, y) on the Done button drawn at `cx`, `y` (a little grown, for a finger)? */
export const onDone = (x: number, y: number, cx: number, top: number): boolean =>
  x >= cx - DONE_W / 2 - 8 && x <= cx + DONE_W / 2 + 8 && y >= top - 8 && y <= top + DONE_H + 8;
/**
 * Up or down through `n` choices and the Done after them (Done is choice `n`): Down from the last choice reaches
 * Done and then wraps to the first; Up from the first goes to the last choice, so Done is only ever met at the end.
 */
export function stepDone(sel: number, dy: number, n: number): number {
  if (dy < 0 && sel === 0 && n) return n - 1;
  return (sel + dy + n + 1) % (n + 1);
}

/** White letters with a dark edge, for text that sits straight on the world. */
export function outlined(scene: Phaser.Scene, x: number, y: number, str: string, size = 32, wrap = 0): Txt {
  const t = text(scene, x, y, str, size, '#ffffff', wrap);
  t.setStroke('#2a1c10', 8);
  t.setShadow(0, 3, 'rgba(0,0,0,0.35)', 0, true, false);
  return t;
}

/**
 * Touch (package 65): where panels and slots were drawn into a Graphics, so a tap can find the menu's edge and its
 * cells. Recorded when touch or the island mouse controls are enabled (`drawn.on`); src/game/touch.ts forgets a
 * Graphics' boxes when it is cleared.
 */
export interface DrawnBox {
  x: number;
  y: number;
  w: number;
  h: number;
  slot: boolean;
  on: boolean;
}
export const drawn = { on: false, boxes: new WeakMap<Phaser.GameObjects.Graphics, DrawnBox[]>() };
function note(g: Phaser.GameObjects.Graphics, b: DrawnBox): void {
  const list = drawn.boxes.get(g);
  if (list) list.push(b);
  else drawn.boxes.set(g, [b]);
}

export function notePanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  if (drawn.on) note(g, { x, y, w, h, slot: false, on: false });
}

export function panel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = CREAM,
  border = GOLD,
  r = 28,
): void {
  notePanel(g, x, y, w, h);
  g.fillStyle(0x000000, 0.22);
  g.fillRoundedRect(x + 4, y + 10, w, h, r);
  g.fillStyle(border, 1);
  g.fillRoundedRect(x, y, w, h, r);
  g.fillStyle(fill, 1);
  g.fillRoundedRect(x + 7, y + 7, w - 14, h - 14, Math.max(4, r - 7));
}
export function slot(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  selected = false,
  fill = 0xf3e6c8,
  custom?: (g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, selected: boolean) => void,
): void {
  if (drawn.on) note(g, { x, y, w: size, h: size, slot: true, on: selected });
  if (custom) {
    custom(g, x, y, size, selected);
    return;
  }
  if (threeView) {
    bookCell(g, x, y, size, size, selected, fill);
    return;
  }
  g.fillStyle(selected ? GOLD : 0xb89a6a, 1);
  g.fillRoundedRect(x, y, size, size, 14);
  g.fillStyle(selected ? 0xfffbe8 : fill, 1);
  const inset = MENU_METRICS.slotBorder;
  g.fillRoundedRect(x + inset, y + inset, size - 2 * inset, size - 2 * inset, 10);
}

/** Change a text's colour only when it is different: setColor draws the text again, so never call it every frame. */
export function colour(t: Phaser.GameObjects.Text, c: string): void {
  if (t.style.color !== c) t.setColor(c);
}

/**
 * The texture an icon of this name drawn at size px shows: the 256 px file (icons/) once it is on the GPU and the
 * draw is over ICON2_MIN px, else the 96 px atlas frame (or a stand-in).
 */
export function iconTarget(scene: Phaser.Scene, name: string, size: number): { key: string; frame?: string } {
  if (size > ICON2_MIN && (art.icons2.has(name) || art.faces2.has(name) || !!art.iconsJournal[name])) {
    const key = icon2Key(name);
    if (scene.textures.exists(key)) return { key };
  }
  return frameFor(scene, name, 64, 64);
}
/** What each icon image was last asked to show, so a large picture that lands late goes only where it is still wanted. */
const asked = new WeakMap<Phaser.GameObjects.Image, { name: string; size: number }>();
const baseRequests = new WeakMap<Phaser.GameObjects.Image, string>();
const pending = new WeakSet<Phaser.GameObjects.Image>();
function shown(img: Phaser.GameObjects.Image): boolean {
  let o: { visible: boolean; parentContainer?: Phaser.GameObjects.Container | null } | null | undefined = img;
  for (; o; o = o.parentContainer) if (!o.visible) return false;
  return true;
}
/**
 * Ask for the large file at the end of this frame, and only if the image is on screen then: menus build their
 * pictures hidden and fill them in later, and the hotbar and bag never draw over ICON2_MIN.
 */
function askLater(scene: Phaser.Scene, img: Phaser.GameObjects.Image): void {
  if (pending.has(img)) return;
  pending.add(img);
  scene.events.once('postupdate', () => {
    pending.delete(img);
    const a = asked.get(img);
    if (!a || !img.active || !img.scene) return;
    const land = () => {
      const b = asked.get(img);
      if (b && b.name === a.name && img.active && img.scene) setIcon(img.scene, img, b.name, b.size);
    };
    const base = uiPage(a.name);
    if (base && !scene.textures.exists(base) && baseRequests.get(img) !== base) {
      baseRequests.set(img, base);
      void loadUiFrame(scene, a.name).then((ok) => {
        if (baseRequests.get(img) !== base) return;
        if (ok) {
          baseRequests.delete(img);
          land();
        } else if (img.active && img.scene) {
          // The same card may still be open when the connection returns.
          scene.time?.delayedCall(2000, () => {
            if (baseRequests.get(img) !== base) return;
            baseRequests.delete(img);
            land();
          });
        }
      });
    }
    if (a.size <= ICON2_MIN || !shown(img)) return;
    if (wantIcon2(scene, a.name, land, img)) land();
  });
}

/** An item, object or UI picture fitted into a square. */
export function icon(scene: Phaser.Scene, name: string, x: number, y: number, size: number): Phaser.GameObjects.Image {
  const f = iconTarget(scene, name, size);
  const img = scene.add.image(x, y, f.key, f.frame).setScrollFactor(0);
  setIcon(scene, img, name, size);
  return img;
}
/**
 * Show name at size px. Called on every redraw: the target is worked out first and the texture changes only when it
 * differs from what the image shows, so the large picture never flips back to the atlas frame and in again.
 */
export function setIcon(scene: Phaser.Scene, img: Phaser.GameObjects.Image, name: string, size: number): void {
  const f = iconTarget(scene, name, size);
  if (img.texture !== scene.textures.get(f.key) || (f.frame !== undefined && img.frame.name !== f.frame))
    img.setTexture(f.key, f.frame);
  // the 96 and 256 px canvases differ in width: fit after every swap
  fitSize(img, size);
  const logical = art.iconsJournalLogical[name];
  if (logical && img.texture.key === icon2Key(name)) {
    const scale = size / Math.max(...logical);
    img.setDisplaySize(logical[0] * scale, logical[1] * scale);
  }
  // an image that moved on to another item stops waiting for the old one's file
  const was = asked.get(img);
  if (was && was.name !== name) {
    baseRequests.delete(img);
    dropIcon2Wait(was.name, img);
  }
  asked.set(img, { name, size });
  const base = uiPage(name);
  if (
    (base && !scene.textures.exists(base)) ||
    (size > ICON2_MIN &&
      f.frame !== undefined &&
      (art.icons2.has(name) || art.faces2.has(name) || !!art.iconsJournal[name]))
  )
    askLater(scene, img);
}
export function fitSize(img: Phaser.GameObjects.Image, size: number): void {
  const m = Math.max(img.width, img.height) || size;
  img.setScale(size / m);
}

/** Small drawn pictures the HUD needs before any art exists. */
export function makeUiTextures(scene: Phaser.Scene): void {
  const mk = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    generatedGraphics(scene, key, w, h, draw);
  };
  const heart = (g: Phaser.GameObjects.Graphics, color: number, half: boolean, edge = 0x3b1a1a, hole = 0x6a3a3a) => {
    g.fillStyle(edge, 1);
    g.fillCircle(17, 18, 15).fillCircle(39, 18, 15).fillTriangle(3, 24, 53, 24, 28, 52);
    g.fillStyle(hole, 1);
    g.fillCircle(17, 18, 11).fillCircle(39, 18, 11).fillTriangle(8, 24, 48, 24, 28, 46);
    if (color) {
      g.fillStyle(color, 1);
      if (half) {
        g.fillCircle(17, 18, 11);
        g.fillTriangle(8, 24, 28, 24, 28, 46);
      } else g.fillCircle(17, 18, 11).fillCircle(39, 18, 11).fillTriangle(8, 24, 48, 24, 28, 46);
      g.fillStyle(0xffffff, 0.55);
      g.fillCircle(13, 13, 4);
    }
  };
  mk('ui_heart2', 56, 56, (g) => heart(g, 0xff4a5e, false));
  mk('ui_heart1', 56, 56, (g) => heart(g, 0xff4a5e, true));
  mk('ui_heart0', 56, 56, (g) => heart(g, 0, false));
  // shield hearts: blue, from armour; they take hits before the red ones
  mk('ui_shield2', 56, 56, (g) => heart(g, 0x4aa8ff, false, 0x10264a, 0x34507a));
  mk('ui_shield1', 56, 56, (g) => heart(g, 0x4aa8ff, true, 0x10264a, 0x34507a));
  mk('ui_shield0', 56, 56, (g) => heart(g, 0, false, 0x10264a, 0x34507a));
  // damage: a small sword on a gold disc, for the Gear page and the upgrade menu
  mk('ui_dmg', 64, 64, (g) => {
    g.fillStyle(0x3b2a1a, 1).fillCircle(32, 32, 32);
    g.fillStyle(0xffd24a, 1).fillCircle(32, 32, 27);
    g.lineStyle(7, 0x3b2a1a, 1).lineBetween(21, 43, 45, 17).lineBetween(17, 33, 31, 47);
    g.fillStyle(0x3b2a1a, 1).fillCircle(17, 47, 5);
  });
  mk('ui_emerald', 44, 52, (g) => {
    g.fillStyle(0x0d5a2a, 1).fillPoints(
      [
        { x: 22, y: 0 },
        { x: 44, y: 14 },
        { x: 44, y: 38 },
        { x: 22, y: 52 },
        { x: 0, y: 38 },
        { x: 0, y: 14 },
      ],
      true,
    );
    g.fillStyle(0x2ecc71, 1).fillPoints(
      [
        { x: 22, y: 6 },
        { x: 38, y: 17 },
        { x: 38, y: 35 },
        { x: 22, y: 46 },
        { x: 6, y: 35 },
        { x: 6, y: 17 },
      ],
      true,
    );
    g.fillStyle(0xa8f5c4, 1).fillPoints(
      [
        { x: 22, y: 10 },
        { x: 32, y: 18 },
        { x: 22, y: 24 },
        { x: 12, y: 18 },
      ],
      true,
    );
  });
  mk('ui_arrow', 64, 64, (g) => {
    g.fillStyle(0x3b2a1a, 1).fillTriangle(60, 32, 14, 4, 14, 60);
    g.fillStyle(0xffd24a, 1).fillTriangle(52, 32, 20, 13, 20, 51);
  });
  mk('ui_starbig', 72, 72, (g) => {
    const pts = (r1: number, r2: number) =>
      Array.from({ length: 10 }, (_v, i) => ({
        x: 36 + Math.cos((i / 10) * Math.PI * 2 - Math.PI / 2) * (i % 2 ? r2 : r1),
        y: 36 + Math.sin((i / 10) * Math.PI * 2 - Math.PI / 2) * (i % 2 ? r2 : r1),
      }));
    g.fillStyle(0x3b2a1a, 1).fillPoints(pts(36, 17), true);
    g.fillStyle(0xffd24a, 1).fillPoints(pts(29, 13), true);
    g.fillStyle(0xfff3b0, 1).fillPoints(pts(16, 8), true);
  });
  mk('ui_dial', 120, 120, (g) => {
    g.fillStyle(0x3b2a1a, 1).fillCircle(60, 60, 60);
    g.fillStyle(0x8fd3ff, 1)
      .slice(60, 60, 53, Math.PI * 1.02, Math.PI * 1.98, false)
      .fillPath();
    g.fillStyle(0xffb86b, 1)
      .slice(60, 60, 53, Math.PI * 1.98, Math.PI * 2.24, false)
      .fillPath();
    g.fillStyle(0x2a3a7a, 1)
      .slice(60, 60, 53, Math.PI * 0.24, Math.PI * 0.86, false)
      .fillPath();
    g.fillStyle(0xffc98a, 1)
      .slice(60, 60, 53, Math.PI * 0.86, Math.PI * 1.02, false)
      .fillPath();
    g.fillStyle(0xfff8e7, 1).fillCircle(60, 60, 26);
  });
  mk('ui_hand', 36, 60, (g) => {
    g.fillStyle(0x3b2a1a, 1).fillTriangle(18, 0, 34, 30, 2, 30).fillRect(12, 26, 12, 30);
    g.fillStyle(0xff5a5a, 1).fillTriangle(18, 8, 27, 26, 9, 26);
  });
  mk('ui_px', 4, 4, (g) => g.fillStyle(0xffffff, 1).fillRect(0, 0, 4, 4));
}
