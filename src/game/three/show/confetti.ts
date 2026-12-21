// Short accents on downbeats. One shared texture and one instanced draw.
// Behind the singers, in front of the firs. No full-screen flashes.
import * as T from 'three';
import { ease, TAU } from './dance.ts';
import { texture } from './square.ts';

const cues = [
  [32, 124, 164, 256, 308, 350],
  [36, 124, 244, 292],
  [47, 176, 221, 318, 370],
];
const limit = 94;
function foilMap() {
  const image = texture(384, 128, (c) => {
    c.translate(64, 64);
    // Faceted gold foil.
    for (let i = 0; i < 10; i++) {
      c.beginPath();
      c.moveTo(0, 0);
      for (let j = i; j <= i + 1; j++) {
        const angle = (j * TAU) / 10,
          r = j % 2 ? 24 : 54;
        c.lineTo(Math.sin(angle) * r, -Math.cos(angle) * r);
      }
      c.fillStyle = ['#fffdec', '#ffdd69', '#fffaba', '#f9a43b', '#ffcf42'][i % 5]!;
      c.fill();
    }
    c.translate(128, 0);
    // Thin film with two reflected stage lights.
    const film = c.createRadialGradient(0, 0, 0, 0, 0, 54);
    film.addColorStop(0, 'rgba(108,200,230,.02)');
    film.addColorStop(0.69, 'rgba(123,205,255,.12)');
    film.addColorStop(0.9, 'rgba(192,136,255,.38)');
    film.addColorStop(0.98, '#7dfaff');
    film.addColorStop(1, '#fff');
    c.beginPath();
    c.arc(0, 0, 54, 0, TAU);
    c.fillStyle = film;
    c.fill();
    c.lineCap = 'round';
    for (const [angle, length, size, ink] of [
      [3.73, 0.68, 10, '#fff'],
      [0.33, 1.31, 7, '#ffb9ec'],
      [4.62, 0.22, 6, '#fff4a6'],
    ] as const) {
      c.beginPath();
      c.arc(0, 0, 43, angle, angle + length);
      c.strokeStyle = ink;
      c.lineWidth = size;
      c.stroke();
    }
    // A bright centre with a tapered, translucent tail.
    c.translate(128, 0);
    const streak = c.createLinearGradient(-56, 0, 56, 0);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.67, 'rgba(255,255,255,.62)');
    streak.addColorStop(0.92, '#fff');
    c.fillStyle = streak;
    c.beginPath();
    c.moveTo(-56, 0);
    c.lineTo(37, -14);
    c.lineTo(57, 0);
    c.lineTo(37, 14);
    c.fill();
  });
  image.repeat.set(1 / 3, 1);
  return image;
}

export class Confetti {
  private readonly map = foilMap();
  readonly mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: this.map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    limit,
  );
  private pivot = new T.Object3D();
  private colour = new T.Color();
  private song = -1;
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.select(0);
  }
  private select(song: number) {
    this.song = song;
    this.map.offset.x = song / 3;
    for (let i = 0; i < limit; i++)
      this.mesh.setColorAt(
        i,
        this.colour.set(song === 2 ? [0x77faff, 0xff78c3, 0xffedab, 0xffd7ff][i % 4]! : 0xffffff),
      );
    this.mesh.instanceColor!.needsUpdate = true;
  }
  paint(song: number, b: number, still: boolean) {
    const m = this.mesh;
    m.visible = false;
    if (still) return;
    let since = 10;
    for (const cue of cues[song]!) if (b >= cue) since = b - cue;
    if (since >= 9) return;
    if (this.song !== song) this.select(song);
    const p = this.pivot;
    m.count = 0;
    const count = song === 1 ? 52 : limit;
    for (let i = 0; i < count; i++) {
      const sign = i % 2 ? -1 : 1;
      const v = (i * 0.618034) % 1,
        r = (i * 0.414214) % 1;
      const time = since - (i % 13) * (song === 1 ? 0.205 : 0.082);
      if (time <= 0) continue;
      const depth = -0.94 - (i % 5) * 0.133;
      if (song === 0) {
        const y = 0.29 + (1.72 + v * 0.69) * time - 0.373 * time * time;
        if (y < 0.15) continue;
        const size = (0.095 + 0.134 * r) * ease(time * 4) * ease(y * 2);
        p.position.set(sign * (3.18 - time * (0.19 + 0.94 * r)) + 0.14 * Math.sin(time * 2 + i), y, depth);
        p.rotation.set(0, 0, sign * (i + time * 1.3));
        p.scale.set(size * (0.52 + 0.48 * Math.abs(Math.cos(i + time * 2))), size, 1);
      } else if (song === 1) {
        const life = 3.3 + 2.7 * r;
        if (time >= life) continue;
        const size = (0.127 + 0.337 * v) * ease(time * 3) * ease((life - time) * 4);
        p.position.set(
          sign * (2.82 - 0.5 * time * v) + 0.29 * Math.sin(i + time * 2),
          0.15 + time * (0.41 + 0.39 * v),
          depth,
        );
        p.rotation.set(0, 0, 0.23 * Math.cos(i + time));
        p.scale.set(size, size, 1);
      } else {
        // Opposite banks of streamers sweep past one another in a cross.
        const t = time / (3.8 + 2.4 * r);
        if (t >= 1) continue;
        const a = sign * (0.87 + v * 0.32),
          s = ease(t * 8) * ease((1 - t) * 4);
        p.position.set(a * (3.29 - 6.58 * t), 0.26 + t * (2.27 + 0.92 * v) + 0.21 * Math.sin(t * Math.PI), depth);
        p.rotation.set(0, 0, Math.atan2(2.27 + 0.92 * v + 0.66 * Math.cos(Math.PI * t), -a * 6.58));
        p.scale.set((0.22 + 0.49 * r) * s, (0.113 + 0.15 * v) * s, 1);
      }
      p.updateMatrix();
      m.setMatrixAt(m.count++, p.matrix);
    }
    m.visible = m.count > 0;
    m.instanceMatrix.needsUpdate = true;
  }
}
