import * as T from 'three';
import { WEB_KNOT } from './features.ts';
import { Flights } from './flights.ts';
import { Crest } from './crest.ts';
import {
  HOP_HIT,
  HOP_TIME,
  HOP_WINDUP,
  RING_REACH,
  RING_SPEED,
  RING_WINDUP,
  SHIELD,
  sheltered,
} from '../../core/bosses.ts';
import { CHASE, CREEPER_BLAST, CREEPER_FUSE, FUSE, STRIKE, WINDUP } from '../../core/mobs.ts';
import type { Ev, Game } from '../../core/types.ts';
import type { Players } from './actors.ts';
import type { CameraRig } from './camera.ts';
import { clamp, type Land, mix, WATER } from './land.ts';
import type { Rings } from './rings.ts';
import { bake, Sculpture } from './sculpt.ts';

function arrow(hostile: boolean): T.BufferGeometry {
  const m = new Sculpture();
  const c = hostile ? 0xfb4b29 : 0xefd681;
  m.box(0xa3693e, 0, 0, -0.05, 0.039, 0.039, 0.82);
  m.box(c, 0, 0, -0.31, 0.032, 0.119, 0.23, true);
  m.box(c, 0, 0, -0.31, 0.119, 0.032, 0.23, true);
  m.point(hostile ? 0xff7b37 : 0xf6eee1, 0, 0, 0.39, 0.081, 0.212).rotation.x = Math.PI / 2;
  return bake(m);
}
function snow(): T.BufferGeometry {
  const m = new Sculpture();
  m.orb(0xf1faff, 0, 0, 0, 0.154);
  return bake(m);
}
type Notice = { id: string; x: number; y: number; z: number; n?: number; label: string; life: number; elapsed: number };
const DURATIONS: Record<string, number> = {
  ringmark: RING_WINDUP + RING_REACH / RING_SPEED + 0.15,
  hopmark: HOP_WINDUP + HOP_TIME,
  thump: 0.39,
  ripple: 0.74,
  bite: 0.71,
  fishjump: 0.82,
  warn: 0.63,
  hitsleft: 0.78,
  word: 1.1,
  zzz: 1.1,
  boom: 0.56,
};
interface Sign {
  sprite: T.Sprite;
  canvas: HTMLCanvasElement;
  texture: T.CanvasTexture;
  last: string;
}
// Lettering is drawn only when it changes. Reuse the same small GPU textures
// for NPC marks, timed warnings, animal sounds and the bow count.
function sign(): Sign {
  const canvas = document.createElement('canvas');
  canvas.width = 396;
  canvas.height = 108;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map: texture, depthWrite: false, depthTest: false, toneMapped: false }),
  );
  sprite.renderOrder = 10;
  return { sprite, canvas, texture, last: '' };
}
function letters(s: Sign, label: string, ink: string): void {
  if (s.last === label + ink) return;
  s.last = label + ink;
  const c = s.canvas.getContext('2d')!;
  c.clearRect(0, 0, 396, 108);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.font = '900 76px "Arial Rounded MT Bold", "Arial", sans-serif';
  c.lineWidth = 16;
  c.strokeStyle = '#24151a';
  c.strokeText(label, 198, 56, 372);
  c.fillStyle = ink;
  c.fillText(label, 198, 54, 372);
  s.texture.needsUpdate = true;
}
const GOLD = '#ffc940',
  WHITE = '#fff9df',
  RED = '#ff603e',
  MINT = '#72eb98',
  SKY = '#72d9ff';

export class Signals {
  readonly root = new T.Group();
  readonly captions = new T.Group();
  readonly crest = new Crest();
  private readonly flights = new Flights();
  private readonly signs: Sign[] = [];
  private readonly notices: Notice[] = [];
  private readonly shots: T.Mesh[] = [];
  private readonly arrows = [arrow(false), arrow(true), snow()];
  private readonly mat: T.Material;
  private used = 0;
  private active = 0;
  constructor(mat: T.Material) {
    this.mat = mat;
    this.captions.add(this.crest.sprite);
    this.root.add(this.captions, this.flights.root);
  }
  private label(x: number, y: number, z: number, text: string, ink: string, scale: number, opacity = 1): void {
    if (!text || this.used >= 40) return;
    let s = this.signs[this.used++];
    if (!s) {
      s = sign();
      this.signs.push(s);
      this.captions.add(s.sprite);
    }
    letters(s, text, ink);
    s.sprite.visible = true;
    s.sprite.material.opacity = opacity;
    s.sprite.position.set(x, y, z);
    s.sprite.scale.set((scale * 396) / 108, scale, 1);
  }
  event(g: Game, land: Land, rig: CameraRig, e: Ev): void {
    if (e.t === 'act' && e.kind === 'fish') {
      const i = this.notices.findIndex((v) => v.id === 'bite');
      if (i >= 0) this.notices.splice(i, 1);
    }
    if (e.t !== 'fx' || (e.area && e.area !== g.s.area)) return;
    const life = DURATIONS[e.id];
    if (!life) return;
    const x = e.x + rig.offsetX,
      z = e.y + rig.offsetZ;
    const y = land.height(x, z);
    const label =
      e.id === 'word'
        ? (g.c.strings[e.item ?? ''] ?? '')
        : e.id === 'hitsleft'
          ? e.n + ' left'
          : e.id === 'zzz'
            ? 'z Z'
            : '!';
    if (e.id === 'hitsleft') {
      const old = this.notices.findIndex((v) => v.id === e.id);
      if (old >= 0) this.notices.splice(old, 1);
    }
    if (this.notices.length > 75) this.notices.shift();
    this.notices.push({ id: e.id, x, y, z, n: e.n, elapsed: 0, life, label });
  }
  private transient(players: Players, rings: Rings, dt: number, reduced: boolean): void {
    for (let i = this.notices.length - 1; i >= 0; i--) {
      const a = this.notices[i]!;
      a.elapsed += dt;
      if (a.elapsed >= a.life) {
        this.notices.splice(i, 1);
        continue;
      }
      const u = a.elapsed / a.life;
      const { x, y, z, n } = a;
      switch (a.id) {
        case 'ringmark':
          rings.add(x, y + 0.102, z, n ?? RING_REACH, 0xff892d, 0.78, 0.21, 1, 0.079);
          break;
        case 'hopmark': {
          const r = n ?? HOP_HIT;
          rings.add(x, y + 0.096, z, r, 0xf52f17, 1, 0.5, 1);
          rings.add(x, y + 0.1, z, r * (2.6 - u * 1.6), 0xffc637, 0.94, 0, -1);
          break;
        }
        case 'boom':
        case 'thump':
          if (!reduced)
            rings.add(x, y + 0.147, z, mix(0.38, a.id === 'boom' ? 2.83 : 1.76, u), 0xffebae, 1 - u, 0.11, 2, 0.089);
          break;
        case 'bite':
        case 'ripple':
        case 'fishjump':
          rings.add(
            x,
            WATER + 0.069,
            z,
            0.08 + u * (a.id === 'bite' ? 0.92 : 0.72),
            0xaeefff,
            (1 - u) * 0.91,
            0,
            -1,
            0.036,
          );
          break;
        case 'warn': {
          if (n === this.crest.key) break;
          const head = n !== undefined ? players.at(n) : undefined;
          this.label(
            head?.position.x ?? x,
            (head?.position.y ?? y) + (n ? players.height(n) : 1.64) + 0.4,
            head?.position.z ?? z,
            '!',
            RED,
            0.77,
          );
          break;
        }
        default:
          this.label(
            x,
            y + (a.id === 'word' ? 1.24 : 1.91) + (reduced ? 0 : 0.54 * u),
            z,
            a.label,
            WHITE,
            0.48,
            clamp((1 - u) * 4),
          );
      }
    }
  }

  update(
    g: Game,
    land: Land,
    rig: CameraRig,
    players: Players,
    rings: Rings,
    time: number,
    alpha: number,
    dt: number,
    reduced: boolean,
  ): void {
    const { s, rt, c } = g;
    this.used = this.active = 0;
    this.crest.hide();
    this.flights.clear();
    // The splash is brief. The mark lasts for the whole catch window,
    // including the extra time in gentle mode, and vanishes on a miss.
    if (rt.mode === 'fishing' && rt.fish?.st === 2) {
      this.label(rt.fish.fx, 0.648, rt.fish.fy, '!', GOLD, 0.648);
      rings.add(rt.fish.fx, WATER + 0.075, rt.fish.fy, 0.286, 0xffcf41, 0.947, 0.1, -1, 0.04);
    }
    const lag = (1 - alpha) / 60;
    if (!rt.cut?.backdrop) {
      if (rt.mode === 'play' && !rt.train) {
        for (const n of rt.npcs) {
          if (!n.mark || n.hidden || n.area !== s.area || (n.mark === 2 && s.opts.helper)) continue;
          const p = players.at(n.k)?.position;
          if (!p) continue;
          const bob = reduced ? 0 : Math.sin(time * 3 + n.k) * 0.059;
          this.label(
            p.x,
            p.y + players.height(n.k) + 0.37 + bob,
            p.z,
            n.mark === 3 ? '◆' : '★',
            n.mark === 1 ? WHITE : n.mark === 2 ? GOLD : MINT,
            n.mark === 3 ? 0.32 : 0.47,
          );
        }
      }
      let protectedNow = false;
      for (const m of rt.mobs) {
        if (m.gone || m.area !== s.area) continue;
        const def = c.mobs[m.id]!;
        const x = mix(m.px, m.x, alpha),
          z = mix(m.py, m.y, alpha),
          y = land.height(x, z);
        const boss = def.role === 'boss';
        const p = players.at(m.k)?.position;
        if (!p && !boss && m.st !== FUSE) continue;
        const top = (p?.y ?? y) + players.height(m.k);
        if (m.st === FUSE && m.fuse > 0 && (def.ai === 'creeper' || def.ai === 'mini')) {
          const k = 1 - clamp(m.fuse / (m.fuseLen ?? (def.ai === 'mini' ? 1.1 : CREEPER_FUSE)));
          rings.add(x, y + 0.117, z, CREEPER_BLAST, 0xff4b21, 1, 0.25 + k * 0.21, 1, 0.099);
          rings.add(x, y + 0.121, z, k * CREEPER_BLAST, 0xffbe3c, 0.97, 0, -1, 0.067);
        }
        if (m.doze || m.calm) {
          this.label(x, top + 0.19, z, m.calm ? '♥' : 'z Z', m.calm ? MINT : WHITE, 0.41);
        } else if (boss && m.st !== 0 && m.hp > 0) {
          const fuse = m.fuse > 0;
          this.crest.show(m, def.hp, rig, x, top, z, time, reduced);
          const attack = m.st === WINDUP || m.st === STRIKE;
          const danger =
            def.ai === 'king'
              ? fuse || (m.phase % SHIELD === 1 && attack)
              : m.phase % SHIELD === 1 && (attack || m.st === CHASE);
          if (danger && sheltered(g, x, z)) protectedNow = true;
        } else if (m.st === WINDUP) {
          rings.add(x, y + 0.11, z, 0.54, 0xf36530, 0.95, 0.15, 1, 0.042);
        }
      }
      const hero = players.at(0);
      if (hero && protectedNow)
        this.label(hero.position.x, hero.position.y + players.height(0) + 0.33, hero.position.z, 'Safe', SKY, 0.48);
      for (const sh of rt.shots) {
        if (sh.area !== s.area) continue;
        const x = sh.x - sh.vx * lag,
          z = sh.y - sh.vy * lag + (sh.kind === 'arrow' ? 0.6 : 0);
        const y = land.height(x, z);
        if (sh.kind === 'ring') {
          rings.add(x, y + 0.164, z, sh.r - RING_SPEED * lag, 0x9cf561, 0.97, 0.04, 2, 0.127);
          continue;
        }
        const geo = this.arrows[sh.kind === 'snowball' ? 2 : sh.hostile ? 1 : 0]!;
        let obj = this.shots[this.active++];
        if (!obj) {
          obj = new T.Mesh(geo, this.mat);
          obj.castShadow = true;
          this.shots.push(obj);
          this.root.add(obj);
        }
        obj.visible = true;
        obj.geometry = geo;
        obj.position.set(x, y + 0.89, z);
        obj.rotation.set(0, Math.atan2(sh.vx, sh.vy), 0);
        if (sh.kind === 'arrow') {
          const web = sh.web === undefined ? null : land.area.objects[sh.web];
          const range = web ? Math.hypot(web.x + 0.5 - x, web.y + 0.5 - z) : 0;
          this.flights.arrow(sh, obj, lag, reduced, range, web ? WEB_KNOT - 0.89 : 0);
        }
      }
    }
    this.flights.show();
    this.transient(players, rings, dt, reduced);
    for (let i = this.used; i < this.signs.length; i++) this.signs[i]!.sprite.visible = false;
    for (let i = this.active; i < this.shots.length; i++) this.shots[i]!.visible = false;
  }
  clear(): void {
    this.crest.hide();
    this.notices.length = 0;
  }
  dispose(): void {
    this.crest.dispose();
    this.flights.dispose();
    for (const geo of this.arrows) geo.dispose();
    for (const s of this.signs) {
      s.texture.dispose();
      s.sprite.material.dispose();
    }
    this.root.clear();
    this.clear();
  }
}
