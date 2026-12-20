// Party decorations and the last three fireworks. Created only while the
// finale plays. The event script still owns timing, audio and flags.
import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import type { Ev } from '../../core/types.ts';
import { fir, type Party, welcome } from './finale.ts';
import { type Land, clamp } from './land.ts';

const tau = Math.PI * 2;

function tapestry(land: Land) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(512, 512);
  const fade = ctx.createRadialGradient(0, 0, 136, 0, 0, 512);
  fade.addColorStop(0, '#6d1630');
  fade.addColorStop(0.72, '#952239');
  fade.addColorStop(1, '#601027');
  ctx.fillStyle = fade;
  ctx.fillRect(-512, -512, 1024, 1024);
  const gold = '#e3a851';
  const satin = '#ffdf96';
  function stitch(radius: number, ink: string, w: number, dash = 0) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.strokeStyle = ink;
    ctx.setLineDash(dash ? [dash, dash * 0.75] : []);
    ctx.lineWidth = w;
    ctx.stroke();
  }
  function ornament(r: number, n: number, col: string) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i * tau) / (n * 2);
      const d = i % 2 ? r * 0.4 : r;
      ctx.lineTo(Math.sin(a) * d, Math.cos(a) * d);
    }
    ctx.closePath();
    ctx.fill();
  }
  stitch(504, gold, 14, 2);
  stitch(492, satin, 3);
  stitch(455, '#531022', 47);
  stitch(485, gold, 3, 5);
  stitch(475, gold, 4);
  stitch(436, satin, 3);
  stitch(431, gold, 1.5);
  stitch(402, gold, 1.5, 5);
  stitch(225, '#c7773b', 4);
  stitch(212, gold, 2, 4);
  for (let i = 0; i < 72; i++) {
    ctx.rotate(tau / 72);
    ctx.save();
    ctx.translate(0, 455);
    ornament(16, 4, i % 2 ? gold : satin);
    ctx.translate(0, -49);
    if (i % 2 === 1) ornament(12, 5, gold);
    ctx.translate(0, -97);
    if (i % 3 === 1) {
      ornament(87, 6, '#7d192b');
      ornament(69, 6, '#a6343c');
      ornament(26, 6, '#95202b');
    }
    ctx.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const carpet = new T.RingGeometry(0.06, 5.91, 128, 36);
  carpet.rotateX(-Math.PI / 2);
  const pos = carpet.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = fir.x + pos.getX(i),
      z = fir.z + pos.getZ(i);
    pos.setXYZ(i, x, land.height(x, z) + 0.015, z);
  }
  carpet.computeVertexNormals();
  const mesh = new T.Mesh(carpet, new T.MeshStandardMaterial({ map: texture, roughness: 0.87 }));
  mesh.receiveShadow = true;
  return mesh;
}

const SHARDS = [0xff575d, 0xffb134, 0xffdc4c, 0x62ffa1, 0x34eaff, 0x8986ff, 0xff85de].map((c) => new T.Color(c));
const cream = new T.Color(0xffd583);
const warm = new T.Color(0xff8338);
const depth = 18;
const spokes = 104;
const limit = 3 * depth * spokes + 710;
const starShader = {
  vertexShader: `
  attribute vec4 flare;
  varying vec3 tint;
  void main() {
    tint=flare.rgb;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_PointSize=flare.a;
  }`,
  fragmentShader: `
  varying vec3 tint;
  void main(){
    vec2 p=2.*gl_PointCoord-1.;
    float r2=dot(p,p);
    float d=max(0.,1.-sqrt(r2));
    float glint=d*d*d;
    float beam=d*d*exp(-abs(p.x*p.y)*56.);
    gl_FragColor=vec4(tint*(2.15*glint*glint+.28*d*d+.43*beam),1.);
  }`,
};

interface Firework {
  x: number;
  y: number;
  z: number;
  hue: number;
  age: number;
}

export class Celebration {
  readonly root = new T.Group();
  readonly cloth: ReturnType<typeof tapestry>;
  private readonly pos = new T.BufferAttribute(new Float32Array(limit * 3), 3).setUsage(T.DynamicDrawUsage);
  private readonly flare = new T.BufferAttribute(new Float32Array(limit * 4), 4).setUsage(T.DynamicDrawUsage);
  private readonly points = new T.Points(
    new T.BufferGeometry(),
    new T.ShaderMaterial({
      ...starShader,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  );
  private readonly shells: Firework[] = [];
  private spent = 0;
  private lit = -1;
  private size = 1;
  private count = 0;
  private serial = 0;
  warmth = 0;
  constructor(land: Land) {
    this.cloth = tapestry(land);
    this.points.geometry.setAttribute('position', this.pos);
    this.points.geometry.setAttribute('flare', this.flare);
    this.points.visible = false;
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    this.root.add(this.cloth, this.points);
  }
  private mote(x: number, y: number, z: number, tint: T.Color, size: number, glow: number) {
    if (this.count >= limit || glow < 0.004) return;
    const n = this.count++;
    this.pos.setXYZ(n, x, y, z);
    this.flare.setXYZW(n, tint.r * glow, tint.g * glow, tint.b * glow, Math.max(1.55, size * this.size));
  }
  // Three spherical shells in the same order and direction as the quest
  // script. Sample each ember's trajectory backwards to form its tail.
  private burst(f: Firework, reduced: boolean) {
    const t = f.age;
    const colour = SHARDS[f.hue]!;
    if (reduced) {
      this.mote(f.x, f.y, f.z, colour, 1.85, clamp(1 - t));
      return;
    }
    const shock = Math.exp(-t * 9);
    this.warmth = Math.max(this.warmth, shock * 0.73);
    this.mote(f.x, f.y, f.z, colour, 6, shock * 1.7);
    this.mote(f.x, f.y, f.z, cream, 1.35, shock * 4);
    for (let i = 0; i < spokes; i++) {
      const angle = i * 2.399963 + f.hue;
      const up = (2 * (i + 0.5)) / spokes - 1;
      const radius = Math.sqrt(1 - up * up);
      const dx = Math.sin(angle) * radius,
        dz = Math.cos(angle) * radius;
      const sample = hash2(i, f.hue, 144);
      const mag = 3.62 * (0.52 + 0.51 * Math.sqrt(sample));
      const length = 0.9 + sample * 0.82;
      const a = clamp(4 * (length - t));
      if (!a) continue;
      const lit = a * (0.8 + 0.2 * Math.cos(i * 3 + t * 31));
      const tint = i % 6 === 0 ? cream : colour;
      for (let n = 0; n < depth; n++) {
        const age = t - n * 0.016;
        if (age <= 0) break;
        const reach = mag * (1 - Math.exp(-age * 2.77));
        const x = f.x + dx * reach + age * age * 0.23;
        const y = f.y + up * reach - age * age * 1.56;
        const z = f.z + dz * reach;
        const fade = (1 - n / depth) ** 2;
        if (n === 0) this.mote(x, y, z, tint, 0.62, 0.41 * lit);
        this.mote(
          x,
          y,
          z,
          n < 3 ? tint : i % 3 === 0 ? warm : tint,
          n === 0 ? 0.19 : 0.128,
          lit * fade * (n === 0 ? 2.9 : 0.69),
        );
      }
    }
  }
  private kindle(reduced: boolean) {
    if (this.lit > 2.9) return;
    if (!reduced)
      for (let i = 0; i < 7; i++) {
        for (let k = 0; k < 49; k++) {
          const t = (this.lit < 0 ? this.spent : 0.6 + this.lit) - k * 0.006;
          if (t < 0 || t > 0.62) continue;
          const u = clamp(t / 0.6);
          const angle = (i * tau) / 7 + u * 3.76;
          const radius = Math.sin(u * Math.PI) * 2.87 + 0.16 * (1 - u);
          const x = fir.x + radius * Math.cos(angle);
          const y = 1.2 + (fir.y - 1.2) * u;
          const z = fir.z + (welcome.z - fir.z) * (1 - u) + radius * Math.sin(angle);
          this.mote(x, y, z, SHARDS[i]!, k < 3 ? 0.36 : 0.24, (1 - k / 49) ** 2 * (k === 0 ? 3.25 : 0.62));
        }
      }
    if (this.lit < 0) return;
    const time = this.lit;
    this.warmth = Math.min(1, Math.exp(-time * 0.78)) * (reduced ? 0.21 : 0.85);
    if (reduced) return;
    const fade = clamp((2.76 - time) * 1.66);
    this.mote(fir.x, fir.y, fir.z + 0.16, cream, 5.84, 1.76 * fade * Math.exp(-time * 2));
    for (let i = 0; i < 107; i++) {
      const q = hash2(i, 8781);
      const age = time * (0.61 + q * 0.53);
      const r = 2.5 * (1 - Math.exp(-age * 1.52));
      const a = i * 2.39996;
      const y = fir.y - age * age * 2.73 + Math.sin(i) * r * 0.42;
      const x = fir.x + (r + 0.13) * Math.cos(a);
      const z = fir.z + (r + 0.13) * Math.sin(a);
      const f = fade * clamp(y - 0.35) * (0.73 + 0.49 * Math.sin(time * 11 + i * 2.36));
      this.mote(x, y, z, i % 3 === 0 ? SHARDS[i % 7]! : cream, 0.16 + q * 0.146, f);
    }
  }
  event(ev: Ev): boolean {
    if (ev.t !== 'fx') return false;
    switch (ev.id) {
      case 'sparkle':
        this.lit = 0;
        return true;
      case 'light':
        return true;
      case 'boom': {
        const i = this.serial++;
        this.shells.push({
          x: ev.x + (i === 1 ? 2.58 : i === 2 ? -2.15 : 0),
          y: i === 2 ? 4.08 : 4.14,
          z: ev.y + 1.26,
          hue: i === 0 ? 6 : i === 1 ? 4 : 2,
          age: 0,
        });
        return true;
      }
      default:
        return false;
    }
  }
  update(dt: number, party: Party, reduced: boolean, pixels: number) {
    this.spent += dt;
    if (this.lit >= 0) this.lit += dt;
    this.size = pixels;
    this.count = 0;
    this.warmth = 0;
    if (!party.close) {
      this.kindle(reduced);
      for (const f of this.shells) {
        f.age += dt;
        this.burst(f, reduced);
      }
    }
    this.points.visible = this.count > 0;
    if (this.count === 0) return;
    for (const attr of [this.pos, this.flare]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.count * attr.itemSize);
      attr.needsUpdate = true;
    }
    this.points.geometry.setDrawRange(0, this.count);
  }
  dispose() {
    this.root.removeFromParent();
    this.cloth.geometry.dispose();
    this.cloth.material.map!.dispose();
    this.cloth.material.dispose();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
