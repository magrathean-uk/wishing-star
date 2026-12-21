// A bounded pool of solid, coloured fragments. The particles have their
// own random sequence, so a different frame rate cannot change loot or AI.
import * as T from 'three';
import { emoteLook } from '../world/emotes.ts';
import { hash2 } from '../../core/cond.ts';
import type { Ev, Game } from '../../core/types.ts';
import type { CameraRig } from './camera.ts';
import { welcome } from './finale.ts';
import { star } from './decoration.ts';
import { clamp, type Land, mix, WATER } from './land.ts';

type Form = 'chip' | 'heart' | 'spark' | 'paper' | 'gem' | 'drop' | 'ring';
type Point = { x: number; y: number; z: number };
interface Bit extends Point {
  form: Form;
  colour: number;
  vx: number;
  vy: number;
  vz: number;
  force: number;
  size: number;
  t: number;
  life: number;
  spin: number;
  home: boolean;
}
interface Comet extends Point {
  vx: number;
  vy: number;
  vz: number;
  t: number;
  life: number;
  colour: number;
}
const HONEY = [0xffbb24, 0xfde986, 0xfff4c0, 0xffffff];
const FROST = [0x7ed6ed, 0xc8eeff, 0xe9ffff];
const SPICE = [0xb3612c, 0x704125, 0xb68056, 0xe0ba72];
const ROCK = [0x4a4152, 0x8a796b, 0xa7a5a0, 0xd4c9b7];
const ROSE = [0xf52b50, 0xff5371, 0xff95a8];
const SEVEN = [0xff6569, 0xffae51, 0xffda43, 0x95ed74, 0x5cdfec, 0x919dff, 0xed8cfa];
const LIMIT = 260;
function heart(): T.BufferGeometry {
  const s = new T.Shape();
  s.moveTo(0, 0.5);
  s.bezierCurveTo(-0.4, 1.37, -1.43, 0.76, -0.77, -0.2);
  s.lineTo(0, -0.98);
  s.lineTo(0.77, -0.2);
  s.bezierCurveTo(1.43, 0.76, 0.4, 1.37, 0, 0.5);
  return new T.ExtrudeGeometry(s, {
    curveSegments: 7,
    depth: 0.1,
    bevelSegments: 1,
    bevelThickness: 0.1,
    bevelSize: 0.05,
  });
}
const simple = (geo: T.BufferGeometry, mat: T.Material) => {
  const mesh = new T.InstancedMesh(geo, mat, LIMIT + 8 * 18);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
};

export class Sparks {
  readonly root = new T.Group();
  private readonly paint = new T.MeshBasicMaterial();
  private readonly pieces = {
    ring: simple(new T.TorusGeometry(1, 0.127, 5, 18), this.paint),
    spark: simple(star(0xffffff, 1).geometry, this.paint),
    heart: simple(heart(), this.paint),
    chip: simple(new T.BoxGeometry(1, 0.48, 2.4), this.paint),
    drop: simple(new T.IcosahedronGeometry(1, 0), this.paint),
    paper: simple(new T.BoxGeometry(1.18, 1.9, 0.12), this.paint),
    gem: simple(new T.OctahedronGeometry(1).scale(0.78, 1.25, 0.78), this.paint),
  };
  private readonly batches = Object.values(this.pieces);
  private readonly bits: Bit[] = [];
  private readonly stars: Comet[] = [];
  private readonly dummy = new T.Object3D();
  private readonly colour = new T.Color();
  private serial = 0;
  constructor() {
    this.root.add(...this.batches);
  }
  get count(): number {
    return this.bits.length + this.stars.length;
  }
  private burst(
    form: Form,
    at: Point,
    n: number,
    colours: number[],
    size: number,
    speed: number,
    up: number,
    force: number,
    life: number,
    home = false,
  ): void {
    const seed = ++this.serial;
    for (let i = 0; i < n && this.bits.length < LIMIT; i++) {
      const angle = hash2(i, seed, 7) * Math.PI * 2;
      const v = speed * (0.33 + hash2(i, seed, 11) * 0.67);
      const spin = hash2(i, seed, 63) * 2 - 1;
      this.bits.push({
        ...at,
        form,
        colour: colours[i % colours.length]!,
        vx: v * Math.sin(angle),
        vz: v * Math.cos(angle),
        vy: up * (0.57 + hash2(i, seed, 3) * 0.74),
        size: size * (0.51 + hash2(i, seed, 13) * 0.65),
        force,
        t: 0,
        life: life * (0.78 + spin * 0.21),
        spin,
        home,
      });
    }
  }
  event(g: Game, land: Land, rig: CameraRig, e: Ev, reduced: boolean): void {
    if (e.t === 'act' && e.kind === 'travel') {
      e = { t: 'fx', id: 'sparkle', n: 2, x: g.s.x, y: g.s.y };
    } else if (e.t === 'reward' && e.kind === 'heart') {
      e = { t: 'fx', id: 'heart', n: 5, x: g.s.x, y: g.s.y };
    } else if (e.t === 'reward' && e.kind === 'secret' && e.id.startsWith('sign:')) {
      e = { t: 'fx', id: 'sparkle', n: 4, x: g.s.x, y: g.s.y };
    }
    if (e.t === 'reward') {
      if (['shard', 'quest', 'hero', 'friend'].includes(e.kind)) {
        this.burst(
          e.kind === 'friend' ? 'heart' : 'spark',
          {
            x: g.s.x + rig.offsetX,
            y: land.height(g.s.x + rig.offsetX, g.s.y + rig.offsetZ) + 1.4,
            z: g.s.y + rig.offsetZ,
          },
          reduced ? 3 : 19,
          e.kind === 'friend' ? ROSE : HONEY,
          0.135,
          1.94,
          2.67,
          5,
          1.5,
        );
      }
      return;
    }
    if (e.t !== 'fx' || (e.area && e.area !== g.s.area)) return;
    const { id, n = 1 } = e;
    const x = e.x + rig.offsetX,
      z = e.y + rig.offsetZ;
    const stage = !!g.rt.cut?.backdrop;
    const water = 'wWqu'.includes(land.tile(x, z));
    const base = water ? WATER : land.height(x, z);
    const at =
      rig.party.active && id === 'confetti' ? { x: welcome.x, y: 2.04, z: welcome.z + 1.11 } : { x, y: base + 0.64, z };
    if (id === 'emote') {
      // Keep the original hero's shape, count, colours, height and timing.
      // Emote definitions use screen pixels at 64 pixels per map tile.
      const effect = emoteLook(e.item ?? g.c.heroes[g.s.hero]?.emote);
      const shape: Form =
        effect.key === 'fx_ring'
          ? 'ring'
          : effect.key === 'fx_heart'
            ? 'heart'
            : effect.key === 'fx_sq'
              ? 'paper'
              : effect.key === 'fx_star'
                ? 'spark'
                : effect.key === 'fx_soft'
                  ? 'gem'
                  : 'drop';
      at.y = base + effect.dy / 64;
      const scale = effect.scale * (shape === 'drop' ? 0.154 : 0.24);
      this.burst(
        shape,
        at,
        reduced ? 3 : effect.n,
        effect.colors,
        scale,
        reduced ? 0.38 : effect.speed / 90,
        reduced ? 0.28 : 0.39 + effect.up / 64,
        reduced ? 0 : (effect.g ?? 45) / 64,
        reduced ? 0.48 : 1.13,
      );
      return;
    }
    if (reduced) {
      if (!['footstep', 'dust', 'ripple', 'hit', 'word', 'hitsleft', 'warn'].includes(id))
        this.burst(
          id === 'heart' ? 'heart' : 'spark',
          at,
          3,
          id === 'heart' ? ROSE : HONEY,
          0.094,
          0.44,
          0.56,
          0,
          0.48,
        );
      return;
    }
    switch (id) {
      case 'hit':
      case 'rubble':
      case 'arrowland': {
        const obj = e.n === undefined ? undefined : land.area.objects[e.n];
        const stone = id === 'rubble' || (obj && g.c.objects[obj.type]?.node?.tool === 'pick');
        at.y = base + (id === 'hit' ? 0.78 : 0.12);
        this.burst('chip', at, stone ? 13 : 9, stone ? ROCK : SPICE, 0.066, 2.7, 2.24, 14, 0.64);
        this.burst('spark', at, 4, HONEY, 0.075, 1.66, 1.15, 7, 0.49);
        break;
      }
      case 'dust':
      case 'sand':
      case 'puff':
      case 'spawn':
      case 'footstep':
        at.y = base + 0.08;
        this.burst(
          'drop',
          at,
          id === 'footstep' ? 3 : 10,
          e.item === 'snow' ? FROST : id === 'spawn' ? ROCK : [0xd7bf95, 0xccbda6, 0xe2d4b7],
          0.042,
          1.1,
          0.9,
          3.8,
          0.51,
        );
        break;
      case 'hitmob':
      case 'block':
      case 'ouch':
      case 'glint':
      case 'dizzy':
        at.y = base + 1.08;
        this.burst('spark', at, 9, id === 'ouch' ? ROSE : id === 'block' ? FROST : HONEY, 0.108, 2.27, 1.7, 5.5, 0.52);
        break;
      case 'pop':
      case 'giveitem':
      case 'pickup':
      case 'craft':
      case 'place':
      case 'sparkle': {
        this.burst('spark', at, 7, HONEY, 0.085, 1.81, 2.5, 5.8, 0.85);
        if (id === 'pop' || id === 'giveitem' || id === 'pickup') {
          const colours = e.item === 'emerald' ? [0x14dc73] : e.item === 'wood' ? SPICE : FROST;
          this.burst('gem', at, Math.min(7, Math.max(n, 1)), colours, 0.149, 1.24, 3.04, 4.6, 0.93, true);
        }
        break;
      }
      case 'forge':
        at.y = base + (n === 2 ? 0.789 : 0.51);
        this.burst('spark', at, 21, [0xff4227, 0xff7313, 0xffbc19, 0xffef99], 0.052, 1.048, 4.41, 5.33, 1.28);
        this.burst('chip', at, 7, ROCK, 0.052, 1.06, 2.68, 7.04, 0.71);
        break;
      case 'bench':
        at.y = base + 1.02;
        this.burst('chip', at, 14, SPICE, 0.075, 1.52, 1.9, 6.99, 0.82);
        this.burst('spark', at, 9, HONEY, 0.072, 0.99, 2.84, 4.61, 0.89);
        break;
      case 'treasure':
        at.y = base + 0.689;
        this.burst('gem', at, 9, [0x2eec8d, 0xffbe38, 0xffe248], 0.131, 0.73, 3.4, 3.68, 1.27, true);
        break;
      case 'heart':
      case 'calm':
        at.y = base + 1.42;
        this.burst('heart', at, e.n ?? 4, id === 'calm' ? [0x66ec8a] : ROSE, 0.134, 0.76, 1.68, 0.81, 1.36);
        break;
      case 'confetti':
        this.burst('paper', at, 54, SEVEN, 0.091, 3.1, 4.92, 5.88, 2.34);
        break;
      case 'shards':
      case 'shootingstar': {
        if (id === 'shootingstar') {
          this.stars.push({ x: x - 8, y: 6, z: z - 1, vx: 12, vy: -2.1, vz: 0.9, t: 0, life: 1.5, colour: 0xffe368 });
          break;
        }
        for (let i = 0; i < Math.min(n, 7); i++) {
          const angle = ((i + 0.39) * Math.PI * 2) / 7;
          this.stars.push({
            x,
            y: stage ? 6.53 : 2.75,
            z: stage ? 56.5 : z,
            vx: Math.cos(angle) * 6.05,
            vy: Math.sin(angle) * 3.25 + 0.68,
            vz: 4.14 - Math.sin(angle) * 1.42,
            t: 0,
            life: 2.34,
            colour: SEVEN[i]!,
          });
        }
        break;
      }
      case 'boom':
      case 'bossburst':
      case 'shardburst':
      case 'light':
      case 'questdone':
      case 'build':
      case 'thump': {
        const boom = id === 'boom';
        at.y = base + (stage && boom ? 6.4 : 0.51);
        if (stage && boom) at.z = 56.5;
        if (boom || id === 'thump' || id === 'build')
          this.burst('chip', at, 24, id === 'build' ? SPICE : ROCK, 0.109, 3.81, 3.44, 9.6, 1.48);
        this.burst(
          'spark',
          at,
          boom ? 55 : 25,
          id === 'bossburst' ? SEVEN : HONEY,
          boom ? 0.183 : 0.125,
          4.67,
          3.85,
          6.2,
          1.45,
        );
        break;
      }
      case 'sprout':
        this.burst('chip', at, 9, [0x82c324, 0xa6e483, 0x69a538], 0.052, 0.93, 1.11, 5.5, 0.54);
        break;
      case 'bite':
      case 'ripple':
      case 'fishjump':
        at.y = WATER + 0.06;
        this.burst('drop', at, id === 'ripple' ? 5 : 15, FROST, 0.04, 1.23, 1.81, 9.4, 0.54);
        break;
      case 'cast':
      case 'night':
      case 'dawn':
      case 'blink':
        at.y = 0.8;
        this.burst('spark', at, 11, id === 'dawn' ? HONEY : FROST, 0.089, 1.7, 1.85, 1.08, 1.37);
        break;
    }
  }

  private put(
    form: Form,
    x: number,
    y: number,
    z: number,
    r: number,
    angle: number,
    spin: number,
    colour: number,
    shine: number,
    rig: CameraRig,
  ): void {
    const pool = this.pieces[form];
    if (pool.count >= pool.instanceMatrix.count) return;
    const d = this.dummy;
    d.position.set(x, y, z);
    if (form === 'chip' || form === 'paper' || form === 'gem') d.rotation.set(angle, spin, angle * 0.73);
    else {
      d.quaternion.copy(rig.camera.quaternion);
      d.rotateZ(angle);
    }
    d.scale.setScalar(r);
    d.updateMatrix();
    pool.setMatrixAt(pool.count, d.matrix);
    pool.setColorAt(pool.count++, this.colour.setHex(colour).multiplyScalar(shine));
  }
  update(hero: T.Object3D | undefined, rig: CameraRig, dt: number): void {
    for (const mesh of this.batches) mesh.count = 0;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]!;
      const t = (b.t += dt);
      if (t >= b.life) {
        this.bits[i] = this.bits[this.bits.length - 1]!;
        this.bits.pop();
        continue;
      }
      const q = t / b.life;
      const p = b.home && hero ? clamp((q - 0.23) * 1.299) ** 2 : 0;
      let x = b.x + b.vx * t,
        y = b.y + b.vy * t - 0.5 * b.force * t * t,
        z = b.z + b.vz * t;
      if (p > 0 && hero) {
        x = mix(x, hero.position.x, p);
        y = mix(y, hero.position.y + 0.91, p);
        z = mix(z, hero.position.z, p);
      }
      const r = b.size * Math.min(1, (1 - q) * 3.62) * (b.form === 'ring' ? 1 + 2 * q : 1);
      const spin = b.spin * (b.form === 'heart' ? 0.36 : 1.2 + t * 12);
      this.put(
        b.form,
        x,
        y,
        z,
        r,
        spin,
        b.spin * t * 7,
        b.colour,
        b.form === 'spark' ? 3.02 : b.form === 'chip' ? 0.89 : 1.37,
        rig,
      );
    }
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const a = this.stars[i]!;
      a.t += dt;
      if (a.t >= a.life) {
        this.stars.splice(i, 1);
        continue;
      }
      for (let j = 0; j < 18; j++) {
        const t = a.t - j * 0.016;
        if (t < 0) break;
        const r = (j === 0 ? 0.264 : 0.126 * (1 - j / 18)) * clamp((a.life - a.t) * 2);
        this.put(
          j ? 'drop' : 'spark',
          a.x + a.vx * t,
          a.y + a.vy * t - 1.08 * t * t,
          a.z + a.vz * t,
          r,
          t * 4,
          0,
          a.colour,
          j ? 3 : 7,
          rig,
        );
      }
    }
    for (const mesh of this.batches) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }
  }
  clear(): void {
    this.bits.length = this.stars.length = 0;
    for (const mesh of this.batches) mesh.visible = false;
  }
  dispose(): void {
    this.paint.dispose();
    for (const mesh of this.batches) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.clear();
    this.root.clear();
  }
}
