import * as T from 'three';
import { SHIELD } from '../../core/bosses.ts';
import { WINDUP } from '../../core/mobs.ts';
import type { Mob, Pt } from '../../core/types.ts';
import type { CameraRig } from './camera.ts';
import type { LightPoint } from './lighting.ts';

const brass = '#ffc365',
  ink = '#15131f',
  ice = '#98efff';
function jewels(c: CanvasRenderingContext2D, m: Mob, total: number, alarm: number): void {
  const open = m.phase < SHIELD;
  const metal = alarm ? '#ff7a52' : open ? brass : ice;
  c.clearRect(0, 0, 512, 112);
  const border = (thick: number, colour: string) => {
    c.lineWidth = thick;
    c.strokeStyle = colour;
    c.stroke();
  };
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.beginPath();
  c.roundRect(39, 22, 463, 68, 32);
  c.fillStyle = ink;
  c.fill();
  border(13, ink);
  border(5, brass);
  const n = total,
    step = 365 / n;
  for (let i = 0; i < n; i++) {
    const x = 105 + (i + 0.5) * step;
    const lit = i < m.hp;
    const r = Math.min(23, 0.42 * step);
    const g = c.createLinearGradient(x, 32, x, 81);
    g.addColorStop(0, open ? '#fff9b2' : '#ffc385');
    g.addColorStop(0.4, open ? '#ffca38' : '#ff4856');
    g.addColorStop(1, open ? '#e06707' : '#92112f');
    c.beginPath();
    c.moveTo(x, 32);
    c.lineTo(x + r, 56);
    c.lineTo(x, 80);
    c.lineTo(x - r, 56);
    c.closePath();
    c.fillStyle = lit ? g : '#312d3a';
    c.fill();
    border(2, lit ? '#ffce86' : '#5f4b45');
    if (lit) {
      c.beginPath();
      c.moveTo(x, 34);
      c.lineTo(x, 54);
      c.lineTo(x - r + 4, 56);
      c.closePath();
      c.fillStyle = '#fff3c9';
      c.fill();
    }
  }
  c.beginPath();
  c.arc(57, 56, 46, 0, Math.PI * 2);
  c.fillStyle = alarm ? '#962a24' : open ? '#69381c' : '#173453';
  c.fill();
  border(15, ink);
  border(6, metal);
  if (alarm) {
    c.fillStyle = '#fffadb';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 71px Arial';
    c.fillText(alarm < 0 ? '!' : String(alarm), 57, 59);
  } else if (open) {
    // The sword appears only during the dizzy window when one strike counts.
    c.save();
    c.translate(57, 56);
    c.rotate(0.7);
    c.beginPath();
    c.moveTo(0, -38);
    c.lineTo(10, -22);
    c.lineTo(6, 14);
    c.lineTo(-6, 14);
    c.lineTo(-10, -22);
    c.closePath();
    c.fillStyle = '#fff9ed';
    c.fill();
    c.fillStyle = '#adcde4';
    c.fillRect(0, -22, 6, 36);
    c.fillStyle = brass;
    c.fillRect(-22, 10, 44, 8);
    c.fillRect(-4, 18, 8, 16);
    c.fillRect(-7, 30, 14, 7);
    c.restore();
  } else {
    c.beginPath();
    c.moveTo(57, 22);
    c.lineTo(83, 33);
    c.quadraticCurveTo(84, 74, 57, 88);
    c.quadraticCurveTo(30, 74, 31, 33);
    c.closePath();
    c.fillStyle = '#3787c7';
    c.fill();
    border(5, '#e1fbff');
    c.beginPath();
    c.moveTo(57, 29);
    c.lineTo(77, 37);
    c.quadraticCurveTo(76, 68, 57, 79);
    c.fillStyle = ice;
    c.fill();
  }
}

// Both arenas have one champion. The portrait, the light and the helper
// star track the same interpolated head position, including a mid-air hop.
export class Crest {
  readonly sprite: T.Sprite;
  private readonly texture: T.CanvasTexture;
  private readonly c: CanvasRenderingContext2D;
  private last = '';
  readonly light: LightPoint = { x: 0, y: 0, z: 0, power: 0, radius: 3.95 };
  key = -1;
  pin: Pt | null = null;
  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    this.c = canvas.getContext('2d')!;
    const map = (this.texture = new T.CanvasTexture(canvas));
    map.colorSpace = T.SRGBColorSpace;
    this.sprite = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false }));
    this.sprite.renderOrder = 12;
    this.hide();
  }
  hide(): void {
    this.key = -1;
    this.pin = null;
    this.light.power = 0;
    this.sprite.visible = false;
  }
  show(m: Mob, total: number, rig: CameraRig, x: number, y: number, z: number, time: number, reduced: boolean): void {
    const open = m.phase < SHIELD;
    const alarm = m.fuse > 0 ? Math.ceil(m.fuse) : m.st === WINDUP ? -1 : 0;
    const next = [total, m.hp, open, alarm].join('/');
    if (this.last !== next) {
      jewels(this.c, m, total, alarm);
      this.texture.needsUpdate = true;
      this.last = next;
    }
    this.key = m.k;
    const p = this.sprite;
    const size =
      (total === 9 ? 252 : 217) * (reduced ? 1 : 1 + (alarm ? 0.057 : open ? 0.027 : 0) * Math.sin(time * 9));
    const units = rig.unitsPerPixel(x, z, y);
    const w = size * units;
    p.visible = true;
    p.scale.set(w, (w * 112) / 512, 1);
    const at = rig.project(x, z, y);
    const gap = total === 9 ? 92 : 53;
    const raise = Math.min(gap, at.y - 45);
    const lift = raise * units;
    // Project along the camera's up vector to keep a constant gap at any zoom.
    p.position.set(x, y, z).addScaledVector(this.up.setFromMatrixColumn(rig.camera.matrixWorld, 1), lift);
    this.pin = { x: at.x + size / 2 + 28, y: at.y - raise };
    const q = this.light;
    q.x = x + 0.91;
    q.y = total === 9 ? y - 1.19 : y + 0.36;
    q.z = z + (total === 9 ? 2.31 : 1.18);
    q.power = (total === 9 ? 12 : 6.7) * (alarm ? 1.29 : 1);
    q.colour = alarm ? 0xff7341 : open ? 0xffdc73 : 0x99ceff;
  }
  private readonly up = new T.Vector3();
  dispose(): void {
    this.texture.dispose();
    this.sprite.material.dispose();
    this.sprite.removeFromParent();
  }
}
