// Record the blade's actual motion. The strip tapers along the last tenth
// of a second, so it still follows a swing that turned towards a nearby foe.
import * as T from 'three';
import type { Game } from '../../core/types.ts';
import { clamp } from './land.ts';

const SAMPLES = 16;
const vertexShader = `
attribute float intensity;
varying vec2 fade;
void main(){
  fade=vec2(intensity,uv.y);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader = `
varying vec2 fade;
void main(){
  float t=fade.x;
  float outer=pow(fade.y,3.);
  float rim=smoothstep(.83,.96,fade.y);
  gl_FragColor=vec4(mix(vec3(1.6,.54,.13),vec3(3.9,2.89,1.4),rim),t*(.43*outer+.45*rim+.08));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Stroke {
  private readonly path = new T.PlaneGeometry(1, 1, 1, SAMPLES - 1);
  private readonly pos = this.path.getAttribute('position');
  private readonly level = new T.BufferAttribute(new Float32Array(SAMPLES * 2), 1);
  private readonly a = new T.Vector3();
  private readonly b = new T.Vector3();
  private readonly history = Array.from({ length: SAMPLES }, () => ({
    start: new T.Vector3(),
    end: new T.Vector3(),
    age: 1,
  }));
  private readonly mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
  });
  readonly root = new T.Mesh(this.path, this.mat);
  private last = 0;
  constructor() {
    this.path.setAttribute('intensity', this.level);
    const uv = this.path.getAttribute('uv');
    for (let i = 0; i < SAMPLES * 2; i++) uv.setY(i, i % 2);
    this.root.frustumCulled = false;
    this.root.renderOrder = 4;
    this.root.visible = false;
  }
  clear(): void {
    for (const v of this.history) v.age = 1;
    this.root.visible = false;
  }
  update(g: Game, hero: T.Object3D | undefined, dt: number, reduced: boolean): void {
    const t = g.rt.swingT;
    if (reduced || !hero || t > this.last) this.clear();
    this.last = t;
    if (!hero || reduced || dt === 0) return;
    for (const v of this.history) v.age += dt;
    const blade = t > 0.069 && t < 0.285 ? hero.getObjectByName('tool') : null;
    if (blade?.visible) {
      const item = blade.children[0] as T.Mesh;
      const sword = item.geometry.name.includes('sword');
      blade.localToWorld(this.a.set(0, sword ? 0.41 : 0.32, 0));
      blade.localToWorld(this.b.set(0, sword ? 0.97 : 0.71, sword ? 0 : 0.16));
      const prev = this.history[0]!;
      if (prev.age > 0.12 || this.b.distanceToSquared(prev.end) > 0.0009) {
        const v = this.history.pop()!;
        v.start.copy(this.a);
        v.end.copy(this.b);
        v.age = 0;
        this.history.unshift(v);
      }
    }
    let rows = 0;
    for (const v of this.history) {
      if (v.age >= 0.13) break;
      const k = clamp(1 - v.age / 0.13);
      this.a.lerpVectors(v.end, v.start, k);
      const i = rows * 2;
      this.pos.setXYZ(i, this.a.x, this.a.y, this.a.z);
      this.pos.setXYZ(i + 1, v.end.x, v.end.y, v.end.z);
      this.level.setX(i, k);
      this.level.setX(i + 1, k);
      rows++;
    }
    this.root.visible = rows > 1;
    if (this.root.visible) {
      this.pos.needsUpdate = this.level.needsUpdate = true;
      this.path.setDrawRange(0, 6 * (rows - 1));
    }
  }
  dispose(): void {
    this.path.dispose();
    this.mat.dispose();
  }
}
