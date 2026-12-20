// The line runs from the animated rod eye to the actual tile used by
// stepFishing. A little slack lets the cork dip without pulling the rod down.
import * as T from 'three';
import type { Game } from '../../core/types.ts';
import { clamp, mix, WATER } from './land.ts';
import type { Rings } from './rings.ts';
import { bake, Sculpture } from './sculpt.ts';

function cork(): T.BufferGeometry {
  const c = new Sculpture();
  c.orb(0xe7381d, 0, 0.112, 0, 0.095, 0.102, 0.095, true);
  c.orb(0xfff7e4, 0, 0.055, 0, 0.099, 0.078, 0.099);
  c.post(0x472616, 0, 0.212, 0, 0.014, 0.128);
  c.orb(0xffce5d, 0, 0.277, 0, 0.026, 0.036, 0.026, true);
  return bake(c);
}
export function trout(): T.BufferGeometry {
  const c = new Sculpture();
  c.orb(0x358591, 0, 0, 0, 0.305, 0.13, 0.093);
  c.orb(0xfee1c4, 0, -0.045, 0, 0.274, 0.092, 0.089);
  for (const side of [-1, 1]) {
    c.orb(0xff956c, -0.32, side * 0.07, 0, 0.115, 0.062, 0.023).rotation.z = -side * 0.58;
    c.orb(0x18242b, 0.195, 0.031, 0.068 * side, 0.021);
    c.orb(0xff896a, 0.012, -0.042, 0.09 * side, 0.076, 0.043, 0.025).rotation.z = 0.52;
    for (let i = 0; i < 5; i++)
      c.orb(0xf29b49, 0.096 - i * 0.061, 0.032 + 0.012 * Math.sin(i * 2), 0.088 * side, 0.014);
  }
  return bake(c);
}
const COUNT = 13;
export class Fishing {
  readonly root = new T.Group();
  private readonly buoy: T.Mesh;
  private readonly fish: T.Mesh;
  private readonly cord = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 0.83, depthWrite: false }),
  );
  private readonly tip = new T.Vector3();
  private readonly attr = new T.BufferAttribute(new Float32Array(COUNT * 3), 3);
  constructor(mat: T.Material) {
    this.buoy = new T.Mesh(cork(), mat);
    this.fish = new T.Mesh(trout(), mat);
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
    const x = mix(mix(start.x, f.fx, cast), hero.position.x, lift);
    const z = mix(mix(start.z, f.fy, cast), hero.position.z, lift);
    const y = mix(start.y, surface, cast) + 1.7 * cast * (1 - cast) + lift * (7.7 - 6.6 * lift);
    this.buoy.visible = f.st < 3;
    this.buoy.position.set(x, y, z);
    this.buoy.rotation.z = reduced ? 0 : Math.cos(t * (bite ? 21 : 2.3)) * (bite ? 0.32 : 0.12);
    this.fish.visible = f.st === 3;
    this.fish.position.set(x, y, z);
    this.fish.rotation.set(0.18, 0.55 * Math.sin(t * 15), 1.2 + Math.cos(t * 20) * 0.31);
    for (let i = 0; i < COUNT; i++) {
      const k = i / (COUNT - 1);
      this.attr.setXYZ(
        i,
        mix(start.x, x, k),
        mix(start.y, y + (f.st === 3 ? 0.26 : 0.25), k) - k * (1 - k) * 0.51,
        mix(start.z, z, k),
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
