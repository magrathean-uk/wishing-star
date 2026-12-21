// The line runs from the animated rod eye to the actual tile used by
// stepFishing. A little slack lets the cork dip without pulling the rod down.
import * as T from 'three';
import { fishModel } from './goods/fish.ts';
import type { Game } from '../../core/types.ts';
import { clamp, mix, WATER } from './land.ts';
import type { Rings } from './rings.ts';
import { bake, heldProp, Sculpture } from './sculpt.ts';

function cork(): T.BufferGeometry {
  const c = new Sculpture();
  c.orb(0xe7381d, 0, 0.112, 0, 0.095, 0.102, 0.095, true);
  c.orb(0xfff7e4, 0, 0.055, 0, 0.099, 0.078, 0.099);
  c.post(0x472616, 0, 0.212, 0, 0.014, 0.128);
  c.orb(0xffce5d, 0, 0.277, 0, 0.026, 0.036, 0.026, true);
  return bake(c);
}
export function trout(): T.BufferGeometry {
  return bake(fishModel('trout')!);
}
const COUNT = 13;
export class Fishing {
  readonly root = new T.Group();
  private readonly buoy: T.Mesh;
  private readonly fish: T.Mesh;
  private hooked = 'trout';
  private readonly cord = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 0.83, depthWrite: false }),
  );
  private readonly tip = new T.Vector3();
  private readonly hook = new T.Vector3();
  private readonly attr = new T.BufferAttribute(new Float32Array(COUNT * 3), 3);
  constructor(mat: T.Material) {
    this.buoy = new T.Mesh(heldProp(cork()), mat);
    this.fish = new T.Mesh(heldProp(trout()), mat);
    this.cord.geometry.setAttribute('position', this.attr);
    this.cord.frustumCulled = false;
    this.root.add(this.cord, this.buoy, this.fish);
    this.root.visible = false;
  }
  update(g: Game, hero: T.Object3D | undefined, rings: Rings, t: number, reduced: boolean): void {
    const f = g.rt.fish;
    this.root.visible = !!hero && !!f && f.st < 4;
    if (!this.root.visible || !f || !hero) return;
    const rod = hero.getObjectByName('tool');
    const start = this.tip;
    if (rod?.visible) rod.localToWorld(start.set(0, 1.4, 0.19));
    else start.copy(hero.position).y += 1.37;
    const cast = f.st === 0 ? clamp(1 - f.t * 2) : 1;
    const lift = f.st === 3 ? clamp(1 - f.t / 0.9) : 0;
    const bite = f.st === 2;
    const dip = reduced ? 0 : bite ? Math.sin(t * 26) * 0.042 - 0.053 : Math.sin(t * 4) * 0.021;
    const surface = WATER + 0.04 + dip;
    // Reel towards the rod tip. Bringing a catch straight to her origin
    // passed it through her head, particularly at a short cast.
    const x = mix(mix(start.x, f.fx, cast), start.x, lift);
    const z = mix(mix(start.z, f.fy, cast), start.z, lift);
    const high = reduced ? 0.15 : 0.63;
    const y =
      f.st === 3
        ? Math.min(start.y - 0.41, mix(surface, start.y - 0.49, lift) + 4 * high * lift * (1 - lift))
        : mix(start.y, surface, cast) + 1.7 * cast * (1 - cast);
    this.buoy.visible = f.st < 3;
    this.buoy.position.set(x, y, z);
    this.buoy.rotation.z = reduced ? 0 : Math.cos(t * (bite ? 21 : 2.3)) * (bite ? 0.32 : 0.12);
    this.fish.visible = f.st === 3;
    if (this.fish.visible && f.fish && this.hooked !== f.fish) {
      const next = fishModel(f.fish);
      this.fish.geometry.dispose();
      this.fish.geometry = heldProp(next ? bake(next) : trout());
      this.hooked = f.fish;
    }
    this.fish.position.set(x, y, z);
    const tilt = this.hooked === 'moon_jelly' ? 0 : 1.2;
    this.fish.rotation.set(0.18, reduced ? 0 : 0.55 * Math.sin(t * 15), tilt + (reduced ? 0 : Math.cos(t * 20) * 0.31));
    const hook = this.hook;
    if (this.fish.visible) {
      const size = 1 - clamp((lift - 0.87) / 0.13);
      this.fish.scale.setScalar(size);
      if (this.hooked === 'moon_jelly') hook.set(0, 0.245, 0);
      else hook.set(this.hooked === 'puffer_fish' ? 0.238 : 0.307, 0, 0);
      hook.applyQuaternion(this.fish.quaternion).multiplyScalar(size).add(this.fish.position);
    } else hook.set(x, y + 0.25, z);
    for (let i = 0; i < COUNT; i++) {
      const k = i / (COUNT - 1);
      this.attr.setXYZ(
        i,
        mix(start.x, hook.x, k),
        mix(start.y, hook.y, k) - k * (1 - k) * (f.st === 3 ? 0.17 : 0.51),
        mix(start.z, hook.z, k),
      );
    }
    this.attr.needsUpdate = true;
    if (f.st === 1 || bite) {
      const wave = reduced ? 0.35 : (t * (bite ? 2.6 : 0.79)) % 1;
      rings.add(x, WATER + 0.063, z, 0.11 + wave * 0.47, 0x92efff, 0.88 - wave * 0.78, 0, -1, 0.022);
    }
  }
  dispose(): void {
    this.buoy.geometry.dispose();
    this.fish.geometry.dispose();
    this.cord.geometry.dispose();
    this.cord.material.dispose();
    this.root.clear();
  }
}
