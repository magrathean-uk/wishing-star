import * as T from 'three';
import type { Ev } from '../../core/types.ts';
import { clamp } from './land.ts';

// A faceted, double-sided cut star. The inner and outer bevels catch
// highlights at different times as the pendant turns above her head.
function pendant(): T.BufferGeometry {
  const xyz: number[] = [],
    colours: number[] = [];
  const v = new T.Color();
  const ring = (i: number, r: number, z: number) => {
    const a = (i * Math.PI) / 5;
    const size = i % 2 ? r * 0.48 : r;
    return [Math.sin(a) * size, Math.cos(a) * size, z];
  };
  const facet = (a: number[], b: number[], c: number[], tint: number) => {
    xyz.push(...a, ...b, ...c);
    v.setHex(tint);
    for (let k = 0; k < 3; k++) colours.push(v.r, v.g, v.b);
  };
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const j = i + 1,
        a = ring(i, 1, 0),
        b = ring(j, 1, 0);
      const c = ring(i, 0.84, 0.092 * sign),
        d = ring(j, 0.84, 0.092 * sign);
      const e = ring(i, 0.72, 0.079 * sign),
        f = ring(j, 0.72, 0.079 * sign);
      const h = ring(i, 0.39, 0.205 * sign),
        k = ring(j, 0.39, 0.205 * sign);
      const bright = i % 2;
      facet(a, b, c, bright ? 0xffea79 : 0xe8861d);
      facet(c, b, d, bright ? 0xffffc9 : 0xffbc34);
      facet(c, d, e, 0x9a4418);
      facet(e, d, f, bright ? 0xffba38 : 0xffd056);
      facet(e, f, h, bright ? 0xfffbda : 0xffc944);
      facet(h, f, k, bright ? 0xffdd73 : 0xffae10);
      facet(h, k, [0, 0, sign * 0.32], bright ? 0xffffeb : 0xfff391);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  return geo;
}

const uvVert = `
  varying vec2 local;
  void main(){
    local=uv*2.-1.;
    gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`;

const haloFrag = `
  varying vec2 local;
  uniform float age, intensity;
  void main(){
    float r=length(local);
    float a=atan(local.y,local.x+1e-6);
    float rays=pow(max(0.,cos(a*7.+age*1.1)),10.)*.8;
    rays+=pow(max(0.,cos(a*11.-age*2.31)),30.)*.42;
    float veil=exp(-r*4.52)*1.34+exp(-r*r*6.1)*rays;
    float w=abs(r-.244);
    veil+=.57*(1.-smoothstep(.0,.006,w))*(.5+.5*cos(14.*a+age*3.));
    veil+=.79*exp(-81.*abs(r-.282))*pow(max(0.,cos(a*28.-age*2.1)),7.);
    gl_FragColor=vec4(vec3(1.55,.821,.215),veil*intensity*(1.-smoothstep(.8,1.,r)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const rippleFrag = `
  varying vec2 local;
  uniform float age, intensity, wide;
  void main(){
    float r=length(local);
    float a=atan(local.y,local.x+1e-6);
    float aa=max(fwidth(r),.003);
    float edge=.88-r;
    float arc=1.-smoothstep(0.,aa+.008,abs(edge));
    float point=pow(max(0.,cos(a*14.+age*.52)),11.);
    float disc=exp(-max(0.,edge)*11.)*smoothstep(-.05,.03,edge);
    float tracery=pow(max(0.,cos(34.*a+age*4.1)),8.);
    float stars=(1.-smoothstep(0.,.017+aa,abs(edge-.051)))*tracery;
    float second=(1.-smoothstep(0.,aa+.005,abs(edge-.092)));
    float shine = arc*.68+stars+disc*(.85+point)+.36*second+exp(-12.*abs(edge))*.4;
    vec3 col=mix(vec3(1.4,.65,.095),vec3(.73,1.36,.883),wide*clamp(edge*6.,0.,1.));
    gl_FragColor=vec4(max(vec3(.1),col),shine*intensity*(1.-smoothstep(.97,1.,r)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function veil(size: number, frag: string) {
  return new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { age: { value: 0 }, intensity: { value: 1 }, wide: { value: 0 } },
      vertexShader: uvVert,
      fragmentShader: frag,
    }),
  );
}

export class Starlight {
  readonly root = new T.Group();
  private readonly seal = new T.Group();
  private readonly star = new T.Mesh(
    pendant(),
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.26,
      metalness: 0.28,
      emissive: 0xff9e24,
      emissiveIntensity: 0.46,
      flatShading: true,
    }),
  );
  private readonly halo = veil(7.4, haloFrag);
  private readonly wave = veil(2, rippleFrag);
  private readonly pins = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: 0xfff498 }),
    7,
  );
  private readonly pin = new T.Object3D();
  private elapsed = 0;
  private region = false;
  private reduced = false;
  private worn = 0;
  private duration = 1;
  warmth = 0;
  focus = 0;
  constructor() {
    this.root.name = 'Starlight';
    this.star.name = 'Wishing star';
    this.wave.name = 'Circle of light';
    this.wave.rotation.x = -Math.PI / 2;
    this.pins.frustumCulled = false;
    this.pins.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.seal.add(this.halo, this.star, this.pins);
    this.root.add(this.seal, this.wave);
    this.clear();
  }
  event(ev: Ev, shards: number): void {
    const region = ev.t === 'fx' && ev.id === 'light';
    if (!region && !(ev.t === 'reward' && ev.kind === 'shard')) return;
    this.root.visible = true;
    this.region = region;
    this.elapsed = 0;
    this.duration = region ? 2.05 : 1.94;
    this.worn = Math.max(1, Math.min(7, shards));
  }
  tick(dt: number, reduced: boolean) {
    if (!this.root.visible) return;
    this.elapsed += dt;
    if (this.elapsed >= this.duration) return this.clear();
    this.reduced = reduced;
    const u = this.elapsed / this.duration;
    const fade = T.MathUtils.smoothstep(u, 0, 0.15) * (1 - T.MathUtils.smoothstep(u, 0.55, 1));
    this.warmth = fade * (reduced ? 0.27 : this.region ? 1 : 0.66);
    this.focus = reduced ? 0 : fade * (this.region ? 0.048 : 0.138);
  }
  pose(camera: T.Camera, x: number, y: number, z: number, height: number) {
    if (!this.root.visible) return;
    const { elapsed: t, region, reduced } = this;
    const u = t / this.duration;
    const rise = 1 - (1 - clamp(u / 0.237)) ** 3;
    const end = T.MathUtils.smoothstep(u, 0.739, 1);
    const still = reduced ? 0 : t;
    const show = reduced ? 1 : rise * (1 - end);
    this.root.position.set(x, y, z);
    this.wave.visible = !reduced;
    if (!reduced) {
      const advance = 1 - (1 - u) ** 1.63;
      const r = 0.28 + advance * (region ? 10.47 : 3.12);
      this.wave.position.y = 0.072;
      this.wave.scale.setScalar(r);
      const uni = this.wave.material.uniforms;
      uni.intensity!.value = (1 - T.MathUtils.smoothstep(u, 0.14, region ? 0.98 : 0.69)) * (region ? 0.92 : 0.63);
      uni.age!.value = t;
      uni.wide!.value = region ? 1 : 0;
    }
    this.seal.visible = !region;
    if (region) return;
    this.seal.quaternion.copy(camera.quaternion);
    this.seal.position.y = height + (reduced ? 0.874 : 0.552 + 0.622 * rise + 0.084 * Math.sin(t * 5.2) + 0.73 * end);
    this.seal.scale.setScalar(0.848 * show);
    this.star.rotation.y = reduced ? 0.226 : (1 - rise) * 3.3 + Math.sin(t * 3.9) * 0.39 - end * 3.1;
    this.star.rotation.z = 0.027 + Math.sin(still * 3.2) * 0.127;
    this.halo.position.z = -0.39;
    this.halo.material.uniforms.age!.value = still;
    this.halo.material.uniforms.intensity!.value = reduced ? 0.24 : 0.97 - end * 0.88;
    this.pins.count = this.worn;
    for (let i = 0; i < this.worn; i++) {
      const a = (i * Math.PI * 2) / 7 + still * 0.39;
      const r = 1.138 + Math.sin(still * 5.8 + i * 2.89) * 0.052;
      this.pin.position.set(Math.sin(a) * r, Math.cos(a) * r, 0.041);
      this.pin.rotation.set(0, still * 2.3, -a);
      this.pin.scale.set(0.049, 0.131, 0.052);
      this.pin.updateMatrix();
      this.pins.setMatrixAt(i, this.pin.matrix);
    }
    this.pins.instanceMatrix.needsUpdate = true;
  }
  clear() {
    this.root.visible = false;
    this.warmth = this.focus = 0;
  }
  dispose() {
    this.clear();
    this.pins.dispose();
    for (const mesh of [this.star, this.wave, this.halo, this.pins]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
