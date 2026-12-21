import * as T from 'three';
import { spectrum } from '../../show/spectrum.ts';
import { setList, type ConcertClock } from '../../../core/concert.ts';
import { chorus, type Dancer, TAU } from './dance.ts';
import { Confetti } from './confetti.ts';
import { haloMap, texture } from './square.ts';

const palette = [
  [0xffc34a, 0xf79dff, 0xffe595],
  [0x46ead9, 0xff709c, 0x5ddaed],
  [0x59ecfc, 0xff5079, 0xffca54],
];
const rimColour = [0xffbb68, 0x69ebff, 0xff69cd];
const flakes = 204;
const segments = 56;

function colour(i: number, slot: number) {
  return palette[i]![(slot + 3) % 3]!;
}

function lightMap() {
  return texture(128, 128, (c) => {
    const col = c.createLinearGradient(0, 0, 128, 0);
    col.addColorStop(0, 'rgba(255,255,255,0)');
    col.addColorStop(0.21, 'rgba(255,255,255,.7)');
    col.addColorStop(0.5, 'white');
    col.addColorStop(0.79, 'rgba(255,255,255,.7)');
    col.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = col;
    c.fillRect(0, 0, 128, 128);
    c.globalCompositeOperation = 'destination-in';
    const vert = c.createLinearGradient(0, 0, 0, 128);
    vert.addColorStop(0, 'white');
    vert.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = vert;
    c.fillRect(0, 0, 128, 128);
  });
}

export class HouseLights {
  private lamps: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
  private pools: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
  private shadows: T.InstancedMesh;
  private sole = new T.Vector3();
  private neon = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ toneMapped: false }),
    segments,
  );
  private snow = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: haloMap(), depthWrite: false, transparent: true, blending: T.AdditiveBlending }),
    flakes,
  );
  private confetti = new Confetti();
  private pivot = new T.Object3D();
  private tint = new T.Color();
  private song = -1;
  private blending = false;
  private rim: T.DirectionalLight;
  constructor(scene: T.Scene, rim: T.DirectionalLight) {
    this.rim = rim;
    const halo = this.snow.material.map!,
      beam = lightMap();
    const splash = (map: T.Texture, size: number, alpha: number) => {
      const mat = new T.MeshBasicMaterial({
        map,
        blending: T.AdditiveBlending,
        opacity: alpha,
        transparent: true,
        depthWrite: false,
      });
      const quad = new T.Mesh(new T.PlaneGeometry(size, size), mat);
      scene.add(quad);
      return quad;
    };
    const star = splash(halo, 1.85, 0.71);
    star.position.set(0, 4.03, -5.43);
    star.material.color.set(0xffbd5b);
    const fan = new T.PlaneGeometry(2.41, 5.7);
    const a = fan.attributes.position!;
    // Rotate from the narrow end of a beam suspended above the stage.
    for (let i = 0; i < a.count; i++) {
      if (a.getY(i) > 0) a.setX(i, a.getX(i) * 0.05);
      a.setY(i, a.getY(i) - 2.85);
    }
    for (let i = 0; i < 6; i++) {
      const quad = new T.Mesh(
        fan,
        new T.MeshBasicMaterial({
          map: beam,
          blending: T.AdditiveBlending,
          depthWrite: false,
          transparent: true,
          opacity: 0.46,
        }),
      );
      const x = (i < 3 ? -1 : 1) * (1.73 + (i % 3) * 0.96);
      quad.position.set(x, 4.08, -1.63);
      scene.add(quad);
      this.lamps.push(quad);
    }
    for (let i = 0; i < 3; i++) {
      const p = splash(halo, 2.78, 0.39);
      p.rotation.x = -Math.PI / 2;
      this.pools.push(p);
    }
    // Three dancers with two shoes each, the listener and two pairs of
    // equipment. One draw for every contact, even on the rising platform.
    this.shadows = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0x100925, map: halo, opacity: 0.86, transparent: true, depthWrite: false }),
      14,
    );
    this.shadows.renderOrder = 2;
    this.shadows.count = 0;
    scene.add(this.confetti.mesh);
    for (const cloud of [this.snow, this.neon, this.shadows]) {
      cloud.frustumCulled = false;
      cloud.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(cloud);
    }
  }
  count() {
    return (
      flakes +
      (this.confetti.mesh.visible ? this.confetti.mesh.count : 0) +
      (this.neon.visible ? segments + this.lamps.length : 0)
    );
  }
  contact(p: T.Vector3, height: number, width: number, length: number, angle = 0) {
    const stamp = this.pivot;
    stamp.position.set(p.x, height + 0.011, p.z);
    stamp.rotation.set(0, angle, 0);
    stamp.scale.set(width, 1, length);
    stamp.updateMatrix();
    this.shadows.setMatrixAt(this.shadows.count++, stamp.matrix);
    this.shadows.instanceMatrix.needsUpdate = true;
  }
  floor(i: number, dancer: Dancer, h: number) {
    if (!i) this.shadows.count = 0;
    const p = dancer.root.position;
    this.pools[i]!.position.set(p.x, h + 0.0105, p.z);
    this.contact(p, h, 1.12, 0.88);
    for (let j = 0; j < 2; j++) {
      const angle = dancer.sole(j, this.sole);
      const strength = Math.min(1, 1 - (this.sole.y - h - 0.018) / 0.125);
      if (strength > 0) this.contact(this.sole, h, 0.35 * strength, 0.53 * strength, angle);
    }
  }

  paint(clock: ConcertClock, b: number, still: boolean, h: number, on: number, running: number, fade: number) {
    const { song, from = song } = clock;
    const indexChanged = song !== this.song;
    const recolour = indexChanged || fade < 1 || this.blending;
    this.blending = fade < 1;
    this.song = song;
    if (recolour) {
      this.rim.color.set(rimColour[from]!).lerp(this.tint.set(rimColour[song]!), fade);
      for (let j = 0; j < 3; j++) {
        const paint = this.pools[j]!.material.color;
        paint.set(colour(from, j)).lerp(this.tint.set(colour(song, j)), fade);
        this.lamps[j]!.material.color.copy(paint);
        this.lamps[j + 3]!.material.color.copy(paint);
        this.tint.copy(paint).multiplyScalar(0.66);
        for (let k = j; k < segments; k += 3) this.neon.setColorAt(k, this.tint);
      }
      this.neon.instanceColor!.needsUpdate = true;
    }
    const bins = still || clock.countIn || clock.entrance !== undefined ? undefined : spectrum(clock);
    const pulse = still ? 0.5 : 0.5 + 0.5 * Math.cos(TAU * b);
    const phase = still ? 0 : running;
    this.neon.visible = on > 0;
    this.neon.position.y = h;
    this.neon.scale.y = Math.max(0.001, on);
    const lift = !still && chorus(setList[song]!, b);
    for (let i = 0; i < this.lamps.length; i++) {
      const light = this.lamps[i]!;
      const aim = (i < 3 ? 1 : -1) * (0.08 + 0.23 * (i % 3));
      light.rotation.z = aim + 0.28 * Math.sin(phase * 0.37 + i * 2.4);
      light.material.opacity = on * ((lift ? 0.68 : 0.48) + 0.12 * pulse);
      light.visible = on > 0;
    }
    for (let i = 0; i < 3; i++) {
      const p = this.pools[i]!;
      p.material.opacity = on * (0.52 + 0.12 * pulse);
    }
    const dummy = this.pivot;
    dummy.rotation.set(0, 0, 0);
    for (let j = 0; j < segments; j++) {
      const w = j / (segments - 1);
      // Give the low notes more space across the strip. Keep the moving
      // wave as a soft base and as a fallback for silent play.
      const wave = (0.5 + 0.5 * Math.sin(j * 0.57 + phase * 0.94)) * (0.5 + 0.5 * Math.cos(j * 0.81 - phase * 0.94));
      let level = wave;
      if (bins) {
        const index = 1 + Math.floor(w * w * (bins.length * 0.55));
        const energy = Math.max(bins[index]!, bins[index + 1]!) / 255;
        level = 0.37 * wave + 0.63 * energy * energy;
      }
      const h = 0.082 + 0.133 * pulse + level * (lift ? 1.47 : 0.85);
      dummy.position.set((w - 0.5) * 6.38, h * 0.5, -1.175);
      dummy.scale.set(0.068, h, 0.072);
      dummy.updateMatrix();
      this.neon.setMatrixAt(j, dummy.matrix);
    }
    this.neon.instanceMatrix.needsUpdate = true;
    this.confetti.paint(song, b, still);
    if (still && !indexChanged) return;
    for (let i = 0; i < flakes; i++) {
      // Most snow is behind the performers so their faces stay clear.
      const size = 0.032 + (i % 11) * 0.014;
      const z = i % 12 === 0 ? 0.95 : -1.3 - (i % 19) * 0.25;
      dummy.position.set(
        Math.sin(i * 3.427) * 5.87 + 0.22 * Math.sin(i + phase * 0.26),
        5.54 - ((i * 13.479 + phase * (0.15 + 0.012 * (i % 8))) % 6.5),
        z,
      );
      dummy.scale.setScalar(z > 0 ? 0.031 : size);
      dummy.updateMatrix();
      this.snow.setMatrixAt(i, dummy.matrix);
    }
    this.snow.instanceMatrix.needsUpdate = true;
  }
}
