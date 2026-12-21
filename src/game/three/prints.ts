import * as T from 'three';

// A short trail on loose surfaces. Draw both the heel and the tread as
// one little depression, with its own fading packed-snow lip.
const capacity = 44;
export class Tracks {
  readonly root: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly age = new T.InstancedBufferAttribute(new Float32Array(capacity), 1);
  private readonly obj = new T.Object3D();
  private readonly last = new T.Vector3();
  private count = 0;
  private valid = false;
  private stamped = -10;
  constructor(snow = true) {
    const geo = new T.PlaneGeometry(0.356, 0.568);
    geo.setAttribute('birth', this.age);
    this.age.setUsage(T.DynamicDrawUsage);
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { now: { value: 0 }, snow: { value: snow ? 1 : 0 } },
      vertexShader: `
        attribute float birth;
        uniform float now;
        varying vec2 p;
        varying float fade;
        void main(){
          p=uv*2.-1.;
          fade=1.-smoothstep(2.31,5.462,now-birth);
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }
      `,
      fragmentShader: `
        uniform float snow;
        varying vec2 p;
        varying float fade;
        void main(){
          float heel=length((p-vec2(0.,.39))/vec2(.48,.29));
          float toe=length((p+vec2(0.,.32))/vec2(.60,.432));
          float d=min(heel,toe);
          float lip=smoothstep(.79,1.16,d);
          vec3 shade=mix(vec3(.11,.048,.016),vec3(.052,.117,.233),snow);
          vec3 edge=mix(vec3(.73,.51,.29),vec3(.791,.907,1.),snow);
          vec3 col=mix(shade,edge,lip);
          gl_FragColor=vec4(col,fade*.32*(1.-smoothstep(1.1,1.37,d)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.root = new T.InstancedMesh(geo, mat, capacity);
    this.root.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.root.frustumCulled = false;
    this.root.count = 0;
  }
  walk(t: number, x: number, y: number, z: number, scale = 1, active = true): void {
    this.root.material.uniforms.now!.value = t;
    if (t - this.stamped > 5.47 && this.root.count) this.clear();
    if (!active) {
      this.valid = false;
      return;
    }
    const dx = x - this.last.x,
      dz = z - this.last.z,
      r = Math.hypot(dx, dz);
    if (!this.valid || r > 2.13) {
      this.last.set(x, y, z);
      this.valid = true;
      return;
    }
    if (r < 0.51 * scale) return;
    const side = this.count % 2 ? 1 : -1;
    const tilt = Math.atan2(dx, dz) + side * 0.096;
    const i = this.count++ % capacity;
    const o = this.obj;
    o.position.set(x + (side * 0.14 * scale * dz) / r, y + 0.012, z - (side * 0.14 * scale * dx) / r);
    o.rotation.set(-Math.PI / 2, tilt, 0, 'YXZ');
    o.scale.setScalar(scale);
    o.updateMatrix();
    this.root.setMatrixAt(i, o.matrix);
    this.root.count = Math.min(this.count, capacity);
    this.stamped = t;
    this.age.setX(i, t);
    this.root.instanceMatrix.needsUpdate = this.age.needsUpdate = true;
    this.last.set(x, y, z);
  }
  clear() {
    this.root.count = this.count = 0;
    this.valid = false;
  }
  dispose() {
    this.root.dispose();
    this.root.geometry.dispose();
    this.root.material.dispose();
  }
}
