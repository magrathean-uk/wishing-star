import * as T from 'three';
import { darkness, count } from '../../core/cond.ts';
import type { Game } from '../../core/types.ts';
import { finish } from './rooms/finishes.ts';
import { rainfall } from './atmosphere.ts';
import type { CameraRig } from './camera.ts';
import { clamp, type Land, mix } from './land.ts';

export interface LightPoint {
  x: number;
  y: number;
  z: number;
  power: number;
  radius: number;
  colour?: number;
}

function haloMap(): T.DataTexture {
  const size = 96,
    data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const r = Math.hypot(i - 47.5, j - 47.5) / 48;
      const a = (j * size + i) * 4;
      data[a] = 255;
      data[a + 1] = 255;
      data[a + 2] = 255;
      data[a + 3] = Math.round(255 * clamp(0.68 * Math.exp(-r * r * 110) + 0.32 * Math.exp(-r * r * 6.2)));
    }
  const tex = new T.DataTexture(data, size, size);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const day = new T.Color(0xffe0ae),
  sunset = new T.Color(0xffa65a),
  night = new T.Color(0x93b7ff);
const clear = new T.Color(0xbad5ff),
  blue = new T.Color(0x728cda),
  interior = new T.Color(0xffe7c7);
const floor = new T.Color(0x9b7150),
  coolFloor = new T.Color(0x655984);
const cave = new T.Color(0x151f2f),
  outside = new T.Color(0x729ba8),
  ink = new T.Color(0x101a31);

export class Lighting {
  readonly root = new T.Group();
  readonly sky = new T.HemisphereLight();
  readonly sun = new T.DirectionalLight();
  private readonly bounce = new T.DirectionalLight(0xffe6cb, 0.4);
  private readonly points: T.PointLight[] = [];
  private readonly guide = new T.PointLight(0xffdc9d, 0, 4.8, 1.75);
  private readonly mist = new T.Fog(0x9aaabb, 55, 80);
  private readonly bg = new T.Color();
  private readonly map = haloMap();
  private halos: T.Sprite[] = [];
  private matches: { p: LightPoint; score: number }[] = [];
  private haloCount = 0;
  level = 0;
  rain = 0;
  breeze = 0;
  haze = 0;
  private readonly scene: T.Scene;
  constructor(scene: T.Scene, small: boolean, constrained = false) {
    this.scene = scene;
    this.scene.background = this.bg;
    this.scene.fog = this.mist;
    this.sun.castShadow = true;
    const size = constrained ? 640 : small ? 1024 : 2048;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.bias = -0.00032;
    this.sun.shadow.normalBias = 0.022;
    this.sun.shadow.radius = 2.2;
    const cam = this.sun.shadow.camera;
    cam.near = 1;
    cam.far = 69;
    cam.left = cam.bottom = constrained ? -10 : -16;
    cam.right = cam.top = -cam.left;
    cam.updateProjectionMatrix();
    this.bounce.position.set(4, 3, 9);
    this.root.add(this.sky, this.sun, this.sun.target, this.bounce, this.guide);
    for (let i = 0; i < (constrained ? 1 : small ? 2 : 4); i++) {
      const light = new T.PointLight(0xffad52, 0, 5, 1.85);
      this.root.add(light);
      this.points.push(light);
    }
    scene.add(this.root);
  }
  private halo(p: LightPoint, warmth: number): void {
    let sprite = this.halos[this.haloCount];
    if (!sprite) {
      const mat = new T.SpriteMaterial({
        map: this.map,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: false,
      });
      sprite = new T.Sprite(mat);
      this.halos.push(sprite);
      this.root.add(sprite);
    }
    this.haloCount++;
    sprite.visible = true;
    sprite.position.set(p.x + 0.06, p.y + 0.11, p.z + 0.16);
    sprite.scale.setScalar(Math.min(3.2, p.radius * 0.68));
    sprite.material.color.set(p.colour ?? 0xffac45);
    sprite.material.opacity = warmth;
  }
  update(
    g: Game,
    land: Land,
    rig: CameraRig,
    time: number,
    lights: LightPoint[],
    warmth = 0,
    reduced = false,
    key?: LightPoint,
    flame?: T.Vector3,
  ): void {
    const { s, rt } = g;
    const { x, z } = rig.look;
    const intro = !!rt.cut?.backdrop;
    const indoors = land.room,
      dungeon = land.rock;
    const underGlass = indoors && finish(land.area.id).sky;
    const warm = indoors && !underGlass;
    const dark =
      intro || rig.party.active ? 0.86 : indoors ? 0.107 + darkness(s.time) * 0.31 : dungeon ? 0.78 : darkness(s.time);
    this.level = dark;
    const wet = land.area.indoor ? 0 : rainfall(g);
    const gold = 1 - Math.abs(dark * 2 - 1);
    const dim = 1 - clamp(rt.cut?.dark ?? 0) * 0.94;
    this.rain = wet;
    this.breeze = reduced ? 0 : time;
    this.haze = land.area.indoor || intro ? 0 : (1 - dark * 0.92) * (0.317 + 0.67 * gold + 0.25 * wet) * dim;
    this.sky.color.copy(warm ? interior : clear).lerp(blue, dark);
    this.sky.groundColor.copy(floor).lerp(coolFloor, dark);
    this.sky.intensity = (indoors ? 1.56 : mix(1.69, 0.84, dark)) * dim;
    this.sun.color
      .copy(day)
      .lerp(sunset, gold * 0.83)
      .lerp(night, dark ** 2)
      .lerp(clear, wet * 0.6);
    this.sun.intensity =
      (underGlass ? 1.72 - 0.9 * dark : indoors ? 1.12 : dungeon ? 0.86 : mix(2.21, 0.78, dark)) *
      dim *
      (1 - wet * 0.24);
    this.bounce.intensity = (indoors ? 0.85 : 0.79 - dark * 0.38) * dim;
    this.bounce.color.copy(warm ? interior : clear).lerp(blue, dark);
    // Keep shadow texels stationary as the player walks.
    const sx = Math.floor(x * 2) * 0.5,
      sz = Math.floor(z * 2) * 0.5;
    this.sun.position.set(sx - 15, indoors ? 25 : 21 - 7 * gold, sz - 10);
    this.sun.target.position.set(sx, 0, sz);
    this.bg.copy(indoors || dungeon ? cave : outside).lerp(ink, dark);
    this.mist.color.copy(indoors || dungeon ? cave : clear).lerp(ink, dark);
    this.mist.near = indoors ? 64 : 55;
    this.mist.far = indoors ? 94 : 82 + wet * 1.6;
    if (wet > 0) this.mist.color.lerp(outside, 0.35 * wet);
    if (rig.following) {
      if (!indoors && !dungeon) this.bg.copy(this.mist.color);
    }
    const slow = reduced ? 0 : 0.04 * Math.sin(time * 4.3) + 0.02 * Math.cos(time * 7.3);
    this.guide.position.set(s.x + rig.offsetX, 1.9, s.y + rig.offsetZ + 0.6);
    const torch = dark > 0.02 && !indoors && count(g, 'torch') > 0;
    if (flame) {
      // Bias the light past the cage. An emitter midway between hand and
      // face would bleach the eyes and leave the floor in darkness.
      this.guide.position.set(s.x + rig.offsetX, flame.y, s.y + rig.offsetZ).lerp(flame, 1.66);
      this.guide.position.y += 0.169;
    }
    this.guide.color.setHex(flame ? 0xffbf6f : 0xffdc9d);
    this.guide.intensity = (intro ? 0.5 : indoors ? 1.2 : dark * (torch ? 4.5 : 2.4) + 1.28) * dim;
    if (rt.cut?.backdrop === 'bd_party') {
      this.bounce.intensity += 0.91;
      this.sky.intensity += 0.46;
      this.guide.intensity += 3.37;
    }
    if (rig.party.close || rig.scene.frame) {
      const yaw = (rig.framing.yaw * Math.PI) / 180;
      this.guide.position.set(x + Math.sin(yaw) * 2.3, 2.34, z + Math.cos(yaw) * 2.3);
      this.guide.intensity = rig.party.close ? 10.5 : 2.38 + dark * 7.14;
      this.bounce.intensity += 1.1;
      this.sky.intensity += 0.58;
      this.sun.intensity += 0.77;
    }
    if (warmth > 0) {
      this.guide.intensity += warmth * 9.4;
      this.sun.color.lerp(sunset, warmth * 0.46);
      this.sun.intensity += warmth * 0.81;
      this.mist.color.lerp(sunset, warmth * 0.32);
    }
    this.matches.length = 0;
    this.haloCount = 0;
    const power = 0.33 + dark * 0.81;
    const player = rig.project(s.x, s.y, land.height(s.x, s.y) + 0.97);
    for (const p of lights) {
      const dx = p.x - x,
        dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d > rig.width ** 2 * 0.64) continue;
      if (p.radius > 0) {
        const pt = rig.project(p.x, p.z, p.y);
        const across = rt.cut?.backdrop
          ? 1
          : clamp(Math.hypot(pt.x - player.x, pt.y - player.y) / rig.pixelHeight - 0.72);
        if (across > 0.01) this.halo(p, (power + 0.135 + slow) * dim * across);
      }
      if (p.power > 0) this.matches.push({ p, score: (d + 1) / p.power });
    }
    // Reserve one existing light for the active champion in either arena.
    if (key && key.power > 0) this.matches.push({ p: key, score: 0 });
    this.matches.sort((a, b) => a.score - b.score);
    // Fade the last local light before another lamp takes its place. At
    // the boundary both fixtures still have their permanent warm glow.
    const cutoff = this.matches[this.points.length]?.score;
    for (let i = 0; i < this.points.length; i++) {
      const q = this.points[i]!,
        match = this.matches[i];
      if (!match) {
        q.intensity = 0;
        continue;
      }
      const { p, score } = match;
      const share = cutoff ? T.MathUtils.smoothstep(1 - score / cutoff, 0, 0.24) : 1;
      const dist = Math.hypot(p.x - x, p.z - z);
      q.position.set(p.x, p.y, p.z);
      q.color.set(p.colour ?? 0xffaf51);
      q.intensity = p.power * (power + slow) * (1 - clamp((dist / rig.width) * 3.1 - 1.51)) * dim * share;
      q.distance = Math.max(3.2, p.radius * 1.4);
    }
    for (let i = this.haloCount; i < this.halos.length; i++) this.halos[i]!.visible = false;
  }
  dispose(): void {
    this.sun.shadow.dispose();
    this.map.dispose();
    for (const h of this.halos) h.material.dispose();
    this.scene.remove(this.root);
  }
}
