// Brass, enamel and dark lacquer. Keep the legacy frame dimensions so the
// same touch zones, item flights and heart animations line up in either view.
import type Phaser from 'phaser';
import { generatedCanvas } from '../denseCanvas.ts';

type G = Phaser.GameObjects.Graphics;
const ink = 0x101c26,
  deep = 0x101721,
  gold = 0xddb16a,
  bright = 0xffdf99,
  shadow = 0x1a130e;
export const ivory = '#fff1cf';
export function plate(g: G, x: number, y: number, w: number, h: number, selected = false, button = false): void {
  const r = button ? 12 : 17;
  const frame = selected ? 0xffc95a : button ? 0xb59765 : 0xcda766;
  g.fillStyle(0x08090d, 0.44).fillRoundedRect(x - 1, y + 3, w + 3, h + 4, r + 1);
  g.fillStyle(shadow, 0.95).fillRoundedRect(x - 1, y - 1, w + 2, h + 2, r + 1);
  g.fillStyle(frame, selected ? 1 : 0.91).fillRoundedRect(x, y, w, h, r);
  const a = selected ? 4 : 2;
  g.fillStyle(ink, 1).fillRoundedRect(x + a, y + a, w - a * 2, h - a * 2, r - a);
  g.fillStyle(selected ? 0x725333 : button ? 0x25343e : 0x1b3139, 0.94).fillRoundedRect(
    x + 5,
    y + 5,
    w - 10,
    h - 10,
    r - 5,
  );
  g.fillStyle(selected ? 0x42281e : deep, selected ? 0.64 : 0.51).fillRoundedRect(
    x + 6,
    y + h * 0.39,
    w - 12,
    h * 0.61 - 6,
    r - 5,
  );
  g.lineStyle(1.5, selected ? bright : gold, selected ? 0.92 : 0.38).strokeRoundedRect(
    x + 6,
    y + 6,
    w - 12,
    h - 12,
    r - 5,
  );
  g.lineStyle(1.5, bright, selected ? 0.96 : 0.56).lineBetween(x + r, y + 1, x + w - r, y + 1);
  if (button) {
    const mid = x + w * 0.5;
    if (selected) {
      g.fillStyle(bright, 1).fillTriangle(mid - 8, y - 3, mid + 8, y - 3, mid, y + 6);
      g.fillStyle(bright, 1).fillTriangle(mid - 8, y + h + 3, mid + 8, y + h + 3, mid, y + h - 6);
    }
    return;
  }
  for (const end of [x + 10, x + w - 10]) {
    g.fillStyle(gold, 0.92).fillRect(end - 1.4, y + h / 2 - 6, 2.8, 12);
    g.fillTriangle(end - 4, y + h / 2, end, y + h / 2 + 4, end + 4, y + h / 2);
    g.fillTriangle(end - 4, y + h / 2, end, y + h / 2 - 4, end + 4, y + h / 2);
  }
}

export function satchelSlot(g: G, x: number, y: number, size: number, selected: boolean): void {
  plate(g, x, y, size, size, selected, true);
}

type Ctx = CanvasRenderingContext2D;
function gild(c: Ctx, top: number, bottom: number): CanvasGradient {
  const rim = c.createLinearGradient(0, top, 0, bottom);
  rim.addColorStop(0, '#fff0bd');
  rim.addColorStop(0.16, '#e6b765');
  rim.addColorStop(0.48, '#a86d39');
  rim.addColorStop(0.69, '#ffe7a0');
  rim.addColorStop(1, '#784224');
  return rim;
}
function jewel(c: Ctx, half: number, shield: boolean): void {
  c.translate(28, 28);
  c.scale(0.92, 0.92);
  const shape = () => {
    c.beginPath();
    c.moveTo(0, 23);
    c.bezierCurveTo(-6, 17, -24, 6, -24, -8);
    c.bezierCurveTo(-24, -21, -9, -25, 0, -13);
    c.bezierCurveTo(9, -25, 24, -21, 24, -8);
    c.bezierCurveTo(24, 6, 6, 17, 0, 23);
    c.closePath();
  };
  shape();
  c.lineWidth = 9;
  c.lineJoin = 'round';
  c.strokeStyle = '#241d1b';
  c.stroke();
  c.lineWidth = 5.5;
  c.strokeStyle = gild(c, -21, 24);
  c.stroke();
  c.fillStyle = '#352631';
  c.fill();
  if (half === 0) return;
  if (half === 1) {
    c.save();
    c.beginPath();
    c.rect(-28, -28, 28, 56);
    c.clip();
    shape();
  }
  const gem = c.createRadialGradient(-10, -13, 0, 0, -3, 28);
  const colours = shield ? ['#a2edff', '#138fc9', '#174883', '#242854'] : ['#ffaca0', '#f53b44', '#c51030', '#71112b'];
  for (let i = 0; i < 4; i++) gem.addColorStop(i / 3, colours[i]!);
  c.fillStyle = gem;
  c.fill();
  c.fillStyle = '#ffffffb5';
  c.beginPath();
  c.ellipse(-13, -13, 5.3, 2.4, -0.6, 0, 2 * Math.PI);
  c.fill();
  if (half === 1) c.restore();
}
function dial(c: Ctx): void {
  c.translate(60, 60);
  const disc = (r: number, colour: string | CanvasGradient) => {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.fill();
  };
  disc(60, '#16181c');
  disc(57, gild(c, -55, 55));
  disc(52, '#442d24');
  const face = c.createLinearGradient(0, -50, 0, 50);
  for (const [point, colour] of [
    [0, '#5295ac'],
    [0.32, '#8ecbd5'],
    [0.47, '#f9ce83'],
    [0.64, '#a2574c'],
    [0.75, '#304069'],
    [1, '#141b39'],
  ] as const)
    face.addColorStop(point, colour);
  disc(50, face);
  c.fillStyle = '#ffeca6';
  c.beginPath();
  c.arc(2, -22, 10, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.arc(-29 + i * 14, 22 + Math.cos(i * 4) * 9, 1.8, 0, Math.PI * 2);
    c.fill();
  }
  c.save();
  for (let i = 0; i < 48; i++) {
    c.fillStyle = i % 4 ? '#614e3b' : '#382311';
    c.fillRect(i % 4 ? -0.67 : -1.41, -49, i % 4 ? 1.35 : 2.82, i % 4 ? 5 : 9);
    c.fillStyle = '#fff0bd';
    c.fillRect(-0.73, -49, 1.47, i % 4 ? 4 : 7);
    c.rotate(Math.PI / 24);
  }
  c.restore();
  disc(9, '#35241c');
  disc(6, gild(c, -5, 5));
}

/** Boot draws these first, so makeUiTextures leaves the matching IDs alone. */
export function instruments(scene: Phaser.Scene): void {
  for (let i = 0; i <= 2; i++) {
    generatedCanvas(scene, 'ui_heart' + i, 56, 56, (c) => jewel(c, i, false));
    generatedCanvas(scene, 'ui_shield' + i, 56, 56, (c) => jewel(c, i, true));
  }
  generatedCanvas(scene, 'ui_dial', 120, 120, dial);
  generatedCanvas(scene, 'ui_hand', 36, 60, (c) => {
    c.beginPath();
    c.moveTo(18, 7);
    c.lineTo(25, 30);
    c.lineTo(21, 34);
    c.lineTo(20, 60);
    c.lineTo(16, 60);
    c.lineTo(15, 34);
    c.lineTo(11, 30);
    c.closePath();
    c.lineWidth = 3;
    c.strokeStyle = '#261a17';
    c.stroke();
    c.fillStyle = '#a6212c';
    c.fill();
    c.fillStyle = '#ffdaa2';
    c.beginPath();
    c.moveTo(18, 10);
    c.lineTo(18, 30);
    c.lineTo(13, 30);
    c.fill();
  });
}

// A fixed pair of brass tabs, with a needle that follows the north end of
// the map as the camera turns. The dial itself returns to the normal view.
function bezel(c: Ctx) {
  c.translate(113, 54);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const brass = gild(c, -47, 47);
  const face = c.createLinearGradient(0, -42, 0, 44);
  face.addColorStop(0, '#305566');
  face.addColorStop(0.45, '#152f3e');
  face.addColorStop(1, '#0c1725');
  for (const d of [-1, 1]) {
    c.save();
    c.scale(d, 1);
    c.beginPath();
    c.moveTo(24, -22);
    c.quadraticCurveTo(45, -19, 70, -29);
    c.quadraticCurveTo(100, -20, 103, 0);
    c.quadraticCurveTo(100, 20, 70, 29);
    c.quadraticCurveTo(45, 19, 24, 22);
    c.closePath();
    c.fillStyle = face;
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = '#1e1718';
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = brass;
    c.stroke();
    c.beginPath();
    c.moveTo(68, -11);
    c.lineTo(80, 0);
    c.lineTo(68, 11);
    c.lineWidth = 8;
    c.strokeStyle = '#1b1618';
    c.stroke();
    c.lineWidth = 6;
    c.strokeStyle = '#ffdf98';
    c.stroke();
    c.restore();
  }
  const disc = (rad: number, color: string | CanvasGradient) => {
    c.beginPath();
    c.arc(0, 0, rad, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  disc(52, '#19161a');
  disc(49, brass);
  disc(45, '#74401f');
  disc(42, face);
  c.save();
  for (let i = 0; i < 32; i++) {
    c.fillStyle = i % 4 === 0 ? '#fadd96' : '#b9945d';
    c.fillRect(-1, -40, 2, i % 4 === 0 ? 7 : 3.5);
    c.rotate(Math.PI / 16);
  }
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i % 2 ? '#355060' : '#506c79';
    c.beginPath();
    c.moveTo(-5, 0);
    c.lineTo(0, i % 2 ? -20 : -29);
    c.lineTo(5, 0);
    c.closePath();
    c.fill();
    c.rotate(Math.PI / 4);
  }
  c.restore();
}

function pointer(c: Ctx) {
  c.translate(49, 49);
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.moveTo(0, -39);
    c.lineTo(-11, 0);
    c.lineTo(11, 0);
    c.closePath();
    c.strokeStyle = '#251a1b';
    c.lineWidth = 6;
    c.stroke();
    c.strokeStyle = '#ffdf93';
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = i ? '#c4f4ef' : '#ff6e58';
    c.fill();
    c.beginPath();
    c.moveTo(0, -39);
    c.lineTo(11, 0);
    c.lineTo(0, 0);
    c.closePath();
    c.fillStyle = i ? '#6eabbf' : '#bd1e21';
    c.fill();
    c.rotate(Math.PI);
  }
  c.beginPath();
  c.arc(0, 0, 8, 0, Math.PI * 2);
  c.fillStyle = gild(c, -7, 7);
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#321d15';
  c.stroke();
}

export function compassTextures(scene: Phaser.Scene) {
  generatedCanvas(scene, 'island-compass', 226, 108, bezel);
  generatedCanvas(scene, 'island-north', 98, 98, pointer);
}
