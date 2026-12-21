// The rules store arrows at the sprite's centre, 0.6 tiles above its
// footprint. Reconstruct that footprint only at this rendering boundary.
import * as T from 'three';
import type { Shot } from '../../core/types.ts';
import { BOW } from '../../core/mobs.ts';
import { clamp } from './land.ts';

const capacity = 64;
const vertexShader = `
varying vec2 v;
varying vec3 tint;
void main(){
  vec3 centre=(modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  vec3 tail=(modelViewMatrix*instanceMatrix*vec4(1.,0.,0.,1.)).xyz;
  vec2 d=normalize(centre.xy-tail.xy+vec2(.000001));
  vec3 p=mix(centre,tail,uv.x);
  p.xy+=vec2(d.y,-d.x)*position.y*.344;
  v=vec2(uv.x,position.y*2.);
  tint=instanceColor;
  gl_Position=projectionMatrix*vec4(p,1.);
}`;
const fragmentShader = `
varying vec2 v;
varying vec3 tint;
void main(){
  float u=1.-v.x;
  float head=length(vec2((v.x-.149)*11.,v.y));
  float d=abs(v.y)/(.48+.52*u);
  float mist=exp(-d*d*4.)*.42;
  float shine=exp(-d*d*79.)*.94;
  float glow=(exp(-head*head*2.6)*1.9+exp(-head*head*29.)*5.);
  float tip=smoothstep(.0,.15,v.x);
  vec3 colour=tint*(mist+shine)*u*tip*1.78+mix(tint,vec3(1.),.29)*glow;
  gl_FragColor=vec4(colour,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Flights {
  private readonly geo = new T.PlaneGeometry(1, 1);
  private readonly mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  });
  readonly root = new T.InstancedMesh(this.geo, this.mat, capacity);
  private readonly matrix = new T.Matrix4();
  private readonly tint = new T.Color();
  private readonly start = new WeakMap<Shot, number>();
  constructor() {
    this.root.name = 'Arrow flights';
    this.root.setColorAt(0, this.tint);
    this.root.frustumCulled = false;
    this.root.renderOrder = 5;
    this.clear();
  }
  clear(): void {
    this.root.count = 0;
    this.root.visible = false;
  }
  arrow(sh: Shot, model: T.Mesh, lag: number, reduced: boolean, range = 0, rise = 0): void {
    const speed = Math.hypot(sh.vx, sh.vy);
    if (speed < 0.01) return;
    // A slight arc, with the shaft tangent to it. Never bend the ground
    // path away from the actual hit test or a homing shot's new direction.
    const life = this.start.get(sh) ?? sh.life + 1 / 60;
    this.start.set(sh, life);
    const travelled = (life - sh.life - lag) * speed;
    const span = rise ? Math.max(0.75, travelled + range) : life * speed;
    const u = clamp(travelled / span);
    const arc = sh.hostile ? 0.124 : 0.16;
    const h = 4 * u * (1 - u) * arc + 0.114 * (1 - u) + rise * u;
    const pitch = (4 * (1 - 2 * u) * arc - 0.114 + rise) / span;
    model.position.y += h;
    model.rotation.order = 'YXZ';
    model.rotation.x = -Math.atan(pitch);
    if (this.root.count === capacity) return;
    const i = this.root.count++;
    const length = Math.min(span, reduced ? 1.011 : Math.min(2.89, 1.63 + (0.89 * speed) / BOW.speed));
    const len = length / speed;
    const x = sh.vx * len,
      z = sh.vy * len,
      y = length * pitch;
    const at = model.position;
    this.matrix.set(-x, 0, 0, at.x + x * 0.29, -y, 1, 0, at.y + y * 0.29, -z, 0, 1, at.z + z * 0.29, 0, 0, 0, 1);
    this.root.setMatrixAt(i, this.matrix);
    this.root.setColorAt(i, this.tint.set(sh.hostile ? 0xff6934 : 0x71e8fc));
  }
  show(): void {
    this.root.visible = this.root.count > 0;
    if (this.root.visible) this.root.instanceMatrix.needsUpdate = this.root.instanceColor!.needsUpdate = true;
  }
  dispose(): void {
    this.mat.dispose();
    this.geo.dispose();
    this.root.dispose();
  }
}
