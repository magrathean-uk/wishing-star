import * as T from 'three';
import type { CameraRig } from './camera.ts';

// Soft steam facing the camera. Instance RGB carries density, age and seed.
// Both chimney pots and the train can use the same shader and draw order.
export function steam(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { shade: { value: 0 } },
    vertexShader: `
      varying vec2 p;
      varying vec3 effect;
      void main(){
        effect=instanceColor;
        vec4 v=modelViewMatrix*instanceMatrix[3];
        p=uv*2.-1.;
        v.xy+=p*vec2(instanceMatrix[0][0],instanceMatrix[1][1]);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 effect;
      uniform float shade;
      float noiseAt(vec2 v) {
        vec2 i=floor(v),t=fract(v);
        t=t*t*(3.-2.*t);
        vec4 hash=fract(sin(dot(i,vec2(17.49,77.31))+vec4(0.,17.49,77.31,94.8))*4362.61);
        return mix(mix(hash.x,hash.y,t.x),mix(hash.z,hash.w,t.x),t.y);
      }
      void main(){
        float angle=effect.b*5.+effect.g;
        mat2 turn=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
        vec2 v=turn*p*2.+vec2(1.,.24)*effect.b*14.;
        float f=.58*noiseAt(v)+.29*noiseAt(v*2.7+.34*angle)+.13*noiseAt(v*6.1);
        float radius=length(p);
        float opacity=effect.r*(1.-smoothstep(.02,.87,radius+.45*(.5-f)))*(.54+.67*f);
        if(opacity<.004)discard;
        vec3 colour=mix(vec3(.71,.76,.8),vec3(.26,.33,.5),shade);
        gl_FragColor=vec4(colour*(.76+.35*f),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const LIMIT = 128;
export class Plumes {
  private readonly matrix = new T.Matrix4();
  private readonly colour = new T.Color();
  private readonly mat = steam();
  readonly mesh = new T.InstancedMesh(new T.PlaneGeometry(2, 2), this.mat, LIMIT);
  constructor() {
    this.mesh.count = 0;
    this.mesh.setColorAt(0, this.colour);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.name = 'Smoke from chimney pots';
  }
  update(
    chimneys: T.Vector3[],
    cam: Pick<CameraRig, 'inView'>,
    t: number,
    night: number,
    winter: boolean,
    reduced: boolean,
  ): void {
    const mesh = this.mesh;
    mesh.count = 0;
    this.mat.uniforms.shade!.value = night;
    if (!reduced)
      for (const vent of chimneys) {
        const { x, y, z } = vent;
        if (!cam.inView(x, z, y, 0.26)) continue;
        const seed = x * 12.92 + z * 7.77;
        for (let i = 0; i < 10 && mesh.count < LIMIT; i++) {
          const age = (t * 0.324 + seed + i / 10) % 1;
          const u = age * (1.53 + 0.49 * age);
          const curl = t * 1.51 + seed - u * 2.19;
          const r = 0.151 + (0.3 + 0.73 * age) * age;
          const dx = u * (0.32 + 0.078 * Math.sin(curl));
          mesh.setMatrixAt(
            mesh.count,
            this.matrix.makeScale(r, r * 1.24, 1).setPosition(x + dx, y + u, z + 0.144 * u * Math.cos(curl)),
          );
          const k = (1 - age) ** 1.37 * (winter ? 0.245 : 0.135);
          mesh.setColorAt(mesh.count++, this.colour.setRGB(k, age, (i * 0.63 + seed) % 1));
        }
      }
    mesh.visible = mesh.count > 0;
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}
