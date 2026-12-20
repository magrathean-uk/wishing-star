// The old atlas, carried through to the inventory and the pause menu. A
// single piece of printed paper sits below each page's own ink and hit areas.
import type Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;

function jewel(g: G, x: number, y: number, size: number, colour: number, opacity = 1): void {
  g.fillStyle(colour, opacity);
  g.fillTriangle(x - size, y, x, y - size * 1.3, x + size, y);
  g.fillTriangle(x - size, y, x, y + size * 1.3, x + size, y);
}

/** Leave the original Graphics on top. Some pages draw dividers or tabs
 * directly on it, and touch uses that same geometry for the outside edge. */
export function bindPage(g: G, x: number, y: number, w: number, h: number): void {
  const root = g.parentContainer;
  const base = g.scene.add.graphics();
  const sheet = g.scene.add.image(x + w / 2, y + h / 2, 'three-paper').setDisplaySize(w - 24, h - 24);
  root.addAt([base, sheet], root.getIndex(g));
  for (const [pad, dy, alpha] of [
    [9, 10, 0.15],
    [5, 8, 0.26],
    [2, 6, 0.52],
  ] as const)
    base.fillStyle(0x090910, alpha).fillRoundedRect(x - pad, y - pad + dy, w + 2 * pad, h + 2 * pad, 26 + pad);

  const band = (inset: number, colour: number) => {
    base.fillStyle(colour, 1).fillRoundedRect(x + inset, y + inset, w - inset * 2, h - inset * 2, 25 - inset);
  };
  band(-2, 0x100f1a);
  band(0, 0xd2a056);
  band(3, 0x271a15);
  band(5, 0x1b3540);
  band(9, 0xc69450);
  band(11, 0xffdd94);
  // The paper edges disappear under the gilt binding.
  const edge = (inset: number, colour: number, opacity: number, weight: number) =>
    g
      .lineStyle(weight, colour, opacity)
      .strokeRoundedRect(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(4, 24 - inset));
  edge(1, 0xffde94, 0.5, 1.5);
  edge(13, 0x62401b, 0.96, 3);
  edge(16, 0x975220, 0.27, 4);
  edge(20, 0xac6b28, 0.35, 1.25);
  g.lineStyle(1.5, 0xffebc0, 0.84).lineBetween(x + 22, y + 1, x + w - 22, y + 1);
  for (const [cx, cy, dx, dy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ] as const) {
    const corner = (a: number, b: number, col: number) =>
      g.fillStyle(col, 1).fillTriangle(cx + a * dx, cy + b * dy, cx + b * dx, cy + a * dy, cx + a * dx, cy + a * dy);
    corner(10, 46, 0x80512a);
    corner(11, 42, 0xffda86);
    corner(12, 39, 0x244752);
    jewel(g, cx + 19 * dx, cy + 19 * dy, 4.2, 0xffe0a1);
    for (const s of [52, 65]) {
      jewel(g, cx + s * dx, cy + 6 * dy, s === 52 ? 3.6 : 2.1, 0xf7cd82);
      jewel(g, cx + 6 * dx, cy + s * dy, s === 52 ? 3.6 : 2.1, 0xf7cd82);
    }
  }
}

/** Draw the focus frame over paper without moving its tap region. */
export function bookCell(
  g: G,
  x: number,
  y: number,
  w: number,
  h: number,
  selected: boolean,
  fill: number,
  r = 13,
): void {
  g.fillStyle(0x51331d, 0.19).fillRoundedRect(x, y + 3, w, h, r);
  g.fillStyle(selected ? 0x56331e : 0x98704a, selected ? 1 : 0.82).fillRoundedRect(x, y, w, h, r);
  const a = selected ? 6 : 3;
  if (selected) g.fillStyle(0xffbd47, 1).fillRoundedRect(x + 2, y + 2, w - 4, h - 4, r - 2);
  g.fillStyle(selected ? 0xfffbdf : fill, 1).fillRoundedRect(x + a, y + a, w - 2 * a, h - 2 * a, r - a);
  g.lineStyle(selected ? 2 : 1.5, selected ? 0xce8c29 : 0xffffff, selected ? 0.96 : 0.7).strokeRoundedRect(
    x + a + 1,
    y + a + 1,
    w - 2 * a - 2,
    h - 2 * a - 2,
    r - a - 1,
  );
  if (selected) {
    for (const cx of [x + 6, x + w - 6]) {
      jewel(g, cx, y + h / 2, 6, 0x6d3b16);
      jewel(g, cx, y + h / 2, 3, 0xffe399);
    }
  }
}

export function focusRow(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle(0x582705, 0.2).fillRoundedRect(x, y + 4, w, h, 14);
  g.fillStyle(0x55371c, 1).fillRoundedRect(x, y, w, h, 14);
  g.fillStyle(0xffc761, 1).fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 12);
  g.fillStyle(0x183542, 1).fillRoundedRect(x + 5, y + 5, w - 10, h - 10, 9);
  g.lineStyle(1, 0xedbc62, 0.6).strokeRoundedRect(x + 9, y + 9, w - 18, h - 18, 6);
  for (const end of [x + 27, x + w - 27]) jewel(g, end, y + h / 2, 6.5, 0xffcf74);
}

export function headRule(g: G, cx: number, cy: number, start: number, end: number): void {
  for (const dx of [-1, 1]) {
    g.lineStyle(2, 0x98672a, 0.61).lineBetween(cx + dx * start, cy, cx + dx * end, cy);
    jewel(g, cx + start * dx, cy, 5, 0x90602c);
    jewel(g, cx + (start - 16) * dx, cy, 2.5, 0xaf7535);
  }
}
