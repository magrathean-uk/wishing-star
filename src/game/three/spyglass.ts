// Brass sight over the live world. The cut-out really is transparent,
// so parallax, birds, waves, lamps and the weather keep moving behind it.
import type Phaser from 'phaser';
import { text, title, W, H } from '../ui/kit.ts';
import { lensRadius as R, lensX as X, lensY as Y, sight } from './sights.ts';
import { plate } from './hud.ts';

const key = 'three-spyglass';
const tau = Math.PI * 2;
function brass(c: CanvasRenderingContext2D) {
  c.save();
  c.translate(X, Y);
  const night = c.createRadialGradient(-980, -213, 60, -770, 0, 1297);
  night.addColorStop(0, 'rgba(33,61,70,.95)');
  night.addColorStop(0.54, 'rgba(12,32,52,.975)');
  night.addColorStop(1, 'rgba(4,12,25,.967)');
  c.fillStyle = night;
  c.beginPath();
  c.rect(-X, -Y, W, H);
  c.arc(0, 0, R, 0, tau);
  c.fill('evenodd');
  // Pink reflected against the lower brass, a cold glint at the top.
  const alloy = c.createLinearGradient(-R * 0.656, -R, R * 0.653, R);
  for (const [i, v] of [
    '#6a3d1d',
    '#fee6a5',
    '#bf7d3d',
    '#ffeaba',
    '#a75a2c',
    '#7d351a',
    '#f6c980',
    '#704120',
  ].entries())
    alloy.addColorStop(i / 7, v);
  const shade = c.createRadialGradient(0, 0, R * 0.44, 0, 0, R);
  shade.addColorStop(0, 'rgba(5,17,28,0)');
  shade.addColorStop(0.78, 'rgba(5,17,28,.09)');
  shade.addColorStop(0.96, 'rgba(4,10,20,.27)');
  shade.addColorStop(1, 'rgba(5,12,17,.66)');
  c.fillStyle = shade;
  c.beginPath();
  c.arc(0, 0, R, 0, tau);
  c.fill();
  const rim = (offset: number, stroke: string | CanvasGradient, w: number) => {
    c.lineWidth = w;
    c.strokeStyle = stroke;
    c.beginPath();
    c.arc(0, 0, R + offset, 0, tau);
    c.stroke();
  };
  rim(27, '#070e14', 59);
  rim(24, alloy, 49);
  rim(23, '#33231b', 35);
  rim(24, '#102b39', 31);
  rim(51, alloy, 2);
  rim(58, 'rgba(231,189,99,.45)', 1.5);
  rim(-2, 'rgba(5,12,17,.79)', 8);
  rim(-6, 'rgba(255,224,168,.39)', 2);
  c.save();
  for (let i = 0; i < 160; i++) {
    c.fillStyle = i % 5 ? '#c19660' : '#ffdd9d';
    const length = i % 10 ? (i % 5 ? 9 : 16) : 24;
    c.fillRect(-1.5, R + 11, 3, length);
    c.rotate(tau / 160);
  }
  c.restore();
  c.save();
  for (let i = 0; i < 8; i++) {
    c.translate(0, R + 25);
    c.fillStyle = '#21191b';
    c.beginPath();
    c.arc(0, 0, 13, 0, tau);
    c.fill();
    c.fillStyle = alloy;
    c.beginPath();
    c.arc(0, 0, 10, 0, tau);
    c.fill();
    c.fillStyle = '#fee299';
    c.fillRect(-5, -6, 6, 4);
    c.strokeStyle = '#674329';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-5, 5);
    c.lineTo(5, -5);
    c.stroke();
    c.translate(0, -R - 25);
    c.rotate(Math.PI / 4);
  }
  c.restore();
  c.restore();
}

export const atlas = { x: 70, y: 277, w: 692, h: 519 };
export function eyepiece(sc: Phaser.Scene, box: Phaser.GameObjects.Container, id: string) {
  if (!sc.textures.exists(key)) {
    const texture = sc.textures.createCanvas(key, W, H)!;
    brass(texture.getContext());
    texture.refresh();
  }
  box.add(sc.add.image(0, 0, key).setOrigin(0));
  const place = sight(id);
  const { x, y, w, h } = atlas;
  const g = sc.add.graphics(),
    cx = x + w / 2;
  box.add(g);
  plate(g, x - 12, y - 12, w + 24, h + 24);
  for (const side of [-1, 1]) {
    g.lineStyle(2, 0xe5b36a, 0.86).lineBetween(cx + side * 41, 113, cx + side * 205, 113);
    const px = cx + side * 220;
    g.fillStyle(0xf4be72, 1).fillTriangle(px + side * 12, 113, px, 107, px, 119);
  }
  for (const a of [0, Math.PI / 2]) {
    const dx = Math.cos(a) * 23,
      dy = Math.sin(a) * 23;
    g.fillStyle(0xffde8e, 1).fillTriangle(cx - dx, 113 - dy, cx + 0.267 * dy, 113 - 0.267 * dx, cx + dx, 113 + dy);
    g.fillStyle(0xd28a3f, 1).fillTriangle(cx - dx, 113 - dy, cx - 0.267 * dy, 113 + 0.267 * dx, cx + dx, 113 + dy);
  }
  box.add(title(sc, cx, 191, place.label, 62, '#ffdf9d').setOrigin(0.5));
  g.fillStyle(0xf5c670).fillCircle(cx - 109, 888, 14);
  g.fillStyle(0x901f26).fillCircle(cx - 109, 888, 8);
  box.add(text(sc, cx + 24, 888, 'You are here', 34, '#ffefce').setOrigin(0.5));
  return atlas;
}
