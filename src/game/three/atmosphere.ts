import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import type { Game } from '../../core/types.ts';
import type { CameraRig } from './camera.ts';
import { clamp, type Land } from './land.ts';

// Weather is a visual rhythm of the island clock. It never consumes the
// simulation's random numbers or changes which tiles are walkable.
export function rainfall(g: Game): number {
  if (g.s.xmas || g.rt.cut?.backdrop) return 0;
  const t = g.s.time;
  if (g.s.day % 5 === 3) return clamp((t - 501) / 56) * clamp((684 - t) / 48);
  if (g.s.day % 4 === 2) return clamp((t - 134) / 85) * clamp((376 - t) / 112);
  return 0;
}
const common = `
  varying vec2 uv0;
  varying float weight;
  varying float shade;
  uniform float age;
  uniform float rain;
  uniform float snow;
  uniform float dusk;
  uniform float width;
  uniform vec3 eye;
`;
const fall =
  common +
  `
  attribute vec4 start;
  void main(){
    float range=width*1.52;
    float speed=mix(0.62+start.w*0.5,10.2+start.w*4.1,rain);
    float life=mod(start.y*10.+age*speed,10.);
    vec3 origin=vec3(start.x*256.,10.-life,start.z*224.);
    float drift=sin(age*0.94+start.z*117.)*0.75+sin(age*0.35)*0.49;
    origin.x+=age*0.55+(rain>0.?life*0.145:drift);
    origin.z+=age*0.121+cos(age*0.63+start.y*29.)*0.64;
    // Wrap on a world-space lattice so particles don't move with the eye.
    vec2 centre=eye.xz-vec2(0.54,1.46);
    origin.xz=mod(origin.xz-centre+range*0.5,range)-range*0.5+centre;
    float r=0.009+0.023*start.w;
    vec4 view=modelViewMatrix*vec4(origin,1.);
    bool follow=projectionMatrix[3][3]<0.5;
    float back=follow ? smoothstep(1.65,3.2,-view.z)*(1.-smoothstep(10.,16.,-view.z)) : 1.-smoothstep(58.,72.,-view.z);
    float t=1.-abs(2.*life*0.1-1.);
    float closeUp=follow?0.28:smoothstep(.125,.313,projectionMatrix[0][0]);
    float tail=(0.145+start.w*0.16)*(1.-closeUp*.55);
    view.xy+=position.xy*r*mix(1.,0.,rain) + rain*vec2(position.x*0.009-position.y*tail*0.174,position.y*tail);
    weight=smoothstep(0.,0.38,t)*back*(0.41+start.w*0.49)*max(snow,rain);
    weight*=1.-closeUp*.5;
    shade=start.z;
    uv0=position.xy;
    gl_Position=projectionMatrix*view;
  }
`;
const flakes =
  common +
  `
  void main(){
    float d=length(uv0);
    float a=(1.-smoothstep(0.15,1.,d))*weight;
    vec3 colour=mix(vec3(1.35,1.39,1.43),vec3(0.68,0.83,1.),dusk);
    gl_FragColor=vec4(colour,a*mix(0.89,0.27,rain));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const mote =
  common +
  `
  attribute vec4 start;
  void main(){
    float r=width*1.27;
    vec3 origin=vec3(start.x*156.,0.25+start.w*1.68,start.z*174.);
    origin.x+=sin(age*0.47+start.z*263.)*0.87;
    origin.y+=sin(start.x*41.+age*0.78)*0.22;
    origin.z+=cos(start.y*76.+age*0.31)*0.59;
    origin.xz=mod(origin.xz-eye.xz+r*0.5,r)-r*0.5+eye.xz;
    vec4 view=modelViewMatrix*vec4(origin,1.);
    view.xy+=position.xy*(0.047+start.w*0.11);
    weight=pow(0.5+0.5*cos(age*(1.1+start.y)+start.x*170.),3.)*(0.14+dusk*0.68);
    if(projectionMatrix[3][3]<0.5) weight*=smoothstep(1.6,3.0,-view.z);
    uv0=position.xy;
    shade=start.y;
    gl_Position=projectionMatrix*view;
  }
`;
const fireflies =
  common +
  `
  void main(){
    float q=dot(uv0,uv0);
    float halo=exp(-9.*q)*0.49+exp(-218.*q)*2.;
    gl_FragColor=vec4(mix(vec3(1.9,1.4,0.31),vec3(1.1,1.57,0.74),shade),halo*weight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const mistVertex =
  common +
  `
 attribute vec4 start;
 void main(){
    vec3 centre=vec3(start.x,0.31+start.y*0.48,start.z);
    centre.x+=sin(start.w*43.+age*0.09)*1.23;
    centre.z+=cos(start.x*12.+age*0.14)*0.43;
    vec4 v=modelViewMatrix*vec4(centre,1.);
    v.xy+=position.xy*vec2(3.3+start.w*1.88,0.49+start.y*0.72);
    weight=(0.04+0.1*rain+0.036*snow)*(0.75+0.25*sin(start.w*127.+age*0.5));
    uv0=position.xy;shade=start.y;
    gl_Position=projectionMatrix*v;
 }
`;
const mistFragment =
  common +
  `
  float cloudHash(vec2 p){
    vec3 q=fract(p.xyx*0.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float cloud(vec2 p){
    vec2 s=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(cloudHash(s),cloudHash(s+vec2(1.,0.)),f.x),
               mix(cloudHash(s+vec2(0.,1.)),cloudHash(s+vec2(1.,1.)),f.x),f.y);
  }
  void main(){
    float q=dot(uv0,uv0);
    vec2 base=uv0*vec2(5.,2.)+vec2(shade*130.-age*0.33,age*0.11);
    float body=cloud(base)*0.67+0.33*cloud(base*2.97-vec2(0.,age*0.22));
    float a=weight*(1.-smoothstep(0.,1.,q))*smoothstep(0.19,0.76,body);
    gl_FragColor=vec4(mix(vec3(0.51,0.65,0.76),vec3(0.19,0.33,0.5),dusk),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

type Particles = T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
export class Atmosphere {
  readonly root = new T.Group();
  readonly rain = { value: 0 };
  private readonly uniforms = {
    age: { value: 0 },
    rain: this.rain,
    snow: { value: 0 },
    dusk: { value: 0 },
    width: { value: 18 },
    eye: { value: new T.Vector3() },
  };
  private readonly precipitation: Particles;
  private readonly insects: Particles;
  private readonly mist: Particles;
  private readonly batches: Particles[] = [];
  private readonly small: boolean;
  private readonly land: Land;
  private last = '';
  count = 0;

  constructor(land: Land, small: boolean) {
    this.land = land;
    this.small = small;
    this.precipitation = this.batch(fall, flakes, small ? 1250 : 2920);
    this.insects = this.batch(mote, fireflies, small ? 48 : 114, true);
    this.mist = this.batch(mistVertex, mistFragment, 50);
    this.root.name = 'Air';
    this.mist.renderOrder = 3;
    this.insects.renderOrder = 4;
    this.precipitation.renderOrder = 6;
  }
  private batch(vertexShader: string, fragmentShader: string, count: number, additive = false): Particles {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(count * 4);
    for (let i = 0; i < a.length; i++) a[i] = hash2(i, 1293, 7);
    g.setAttribute('start', new T.InstancedBufferAttribute(a, 4));
    g.instanceCount = count;
    const material = new T.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    });
    const mesh = new T.Mesh(g, material);
    mesh.frustumCulled = false;
    this.batches.push(mesh);
    this.root.add(mesh);
    return mesh;
  }

  private vapour(x: number, z: number, r: number): void {
    const key = Math.floor(x / 4) + '/' + Math.floor(z / 4) + '/' + Math.ceil(r / 4);
    if (this.last === key) return;
    this.last = key;
    const a = this.mist.geometry.getAttribute('start');
    let i = 0;
    for (let j = Math.floor((z - r) / 3); j <= (z + r) / 3; j++)
      for (let k = Math.floor((x - r) / 4); k <= (x + r) / 4; k++) {
        const u = k * 4 + hash2(k, j, 2) * 2,
          v = j * 3 + hash2(k, j, 12) * 2;
        if (!'wqb'.includes(this.land.tile(u, v)) || i === a.count) continue;
        a.setXYZW(i++, u, hash2(k, j, 42), v, hash2(k, j, 3));
      }
    this.mist.geometry.instanceCount = i;
    a.needsUpdate = true;
  }
  update(g: Game, rig: CameraRig, t: number, level: number, reduced: boolean): void {
    this.count = 0;
    // In cutaway rooms this group belongs to the exterior layer.
    this.root.visible = (!this.land.area.indoor || this.land.room) && !reduced;
    if (!this.root.visible) {
      this.rain.value = 0;
      return;
    }
    const u = this.uniforms;
    u.eye.value.copy(rig.look);
    u.age.value = t;
    u.dusk.value = level;
    u.width.value = rig.width;
    u.rain.value = rainfall(g);
    u.snow.value = g.s.xmas ? 1 : 0;
    this.precipitation.visible = u.snow.value > 0 || u.rain.value > 0.01;
    this.precipitation.geometry.instanceCount = Math.round((u.snow.value ? 1430 : 2920) * (this.small ? 0.42 : 1));
    this.insects.visible = !g.s.xmas && level > 0.12;
    this.mist.visible = this.land.wet;
    if (this.mist.visible) this.vapour(rig.look.x, rig.look.z, rig.radius);
    for (const b of this.batches) if (b.visible) this.count += b.geometry.instanceCount;
  }
  dispose(): void {
    for (const b of this.batches) {
      b.material.dispose();
      b.geometry.dispose();
    }
    this.root.clear();
  }
}
