// The lamp housing sits 1.35 m in from the back of the lighthouse
// footprint. Its Fresnel beam crosses the bay at dusk. The shaft is a
// volume, so rotating the camera also changes its apparent length.
import * as T from 'three';
import { LAMP_ROOM, lampGlow, lampOn, lampShines } from '../../core/lamp.ts';
import type { Game } from '../../core/types.ts';
import type { CameraRig } from './camera.ts';
import type { Land } from './land.ts';

const ray = `
varying vec3 q;
varying vec3 view;
uniform float strength;
void main() {
  // Integrate light along the view chord of the expanding cone. Rays that
  // graze the outside have a shorter path through the mist.
  float side=max(.023,dot(view.xy,view.xy));
  float entry=-dot(q.xy,view.xy)/side;
  vec3 nearest=q+view*entry;
  float distance=nearest.z;
  float radius=.296+max(0.,distance)*.153;
  float axial=length(nearest.xy)/radius;
  float haze=1.-smoothstep(0.,1.,axial);
  float fade=1.-smoothstep(3.,19.,distance);
  float focus=1.-smoothstep(.05,.77,axial);
  float alpha=(haze*.31+focus*.126)*fade*strength;
  if(distance<0. || alpha<.001)discard;
  gl_FragColor=vec4(mix(vec3(1.,.679,.267),vec3(.754,.858,1.),smoothstep(1.,19.,distance)),alpha);
  #include <colorspace_fragment>
}`;

export class Beacon {
  readonly root = new T.Group();
  private readonly inside: boolean;
  private readonly pane?: T.Mesh<T.CylinderGeometry, T.MeshBasicMaterial>;
  private readonly strength = { value: 0 };
  private readonly power = { value: 0 };
  private readonly ray = new T.Mesh(
    new T.CylinderGeometry(3.32, 0.336, 19, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 9.5),
    new T.ShaderMaterial({
      uniforms: { strength: this.strength },
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: T.FrontSide,
      vertexShader: `
        varying vec3 q;
        varying vec3 view;
        void main(){
          q=position;
          view=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: ray,
    }),
  );
  private readonly flare = new T.Mesh(
    new T.PlaneGeometry(5.7, 5.7),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { brightness: this.power },
      vertexShader: `varying vec2 at;
      void main(){
        at=uv*2.-1.;
        vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);
        v.xy+=position.xy;
        v.z+=.76;
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `varying vec2 at;
      uniform float brightness;
      void main(){
        float r=dot(at,at);
        vec2 axis=abs(at);
        float glint=exp(-12.*r)*exp(-58.*min(axis.x,axis.y));
        float a=brightness*(.49*exp(-r*4.)+.63*exp(-r*25.)+.6*glint);
        gl_FragColor=vec4(1.,.643,.212,a);
        #include <colorspace_fragment>
      }`,
    }),
  );
  constructor(land: Land) {
    this.inside = land.area.id === LAMP_ROOM;
    if (this.inside) {
      // The 2x2 lantern stands one storey above the keeper's bed.
      const lamp = land.area.objects.find((o) => o.type === 'big_lamp')!;
      this.root.position.set(lamp.x + 1, 1.34, lamp.y + 1);
      this.root.name = 'Fresnel lens';
      this.ray.scale.set(0.33, 0.33, 0.294);
    } else {
      const tower = land.area.objects.find((o) => o.type === 'lighthouse')!;
      const x = tower.x + 1.5,
        z = tower.y + 2;
      this.root.position.set(x, land.height(x, z) + 6.614, tower.y + 1.35);
      this.root.name = 'Sandy Bay lamp';
      this.pane = new T.Mesh(
        new T.CylinderGeometry(0.481, 0.481, 0.849, 8, 1, true),
        new T.MeshBasicMaterial({ color: 0xffe6ae }),
      );
      this.pane.position.y = -0.009;
    }
    this.root.visible = false;
    this.root.add(this.ray, this.flare);
    if (this.pane) this.root.add(this.pane);
    this.flare.renderOrder = 6;
    this.ray.renderOrder = 5;
  }
  update(g: Game, rig: CameraRig, time: number, dark: number, rain: number, still: boolean): void {
    const { x, z } = this.root.position;
    this.root.visible =
      (this.inside ? lampOn(g) : lampShines(g)) && Math.hypot(rig.look.x - x, rig.look.z - z) < rig.radius + 14;
    if (!this.root.visible) return;
    const a = still ? 1.17 : time * 0.56 + 0.31;
    const sparkle = 0.5 + 0.5 * Math.cos(a - (rig.framing.yaw * Math.PI) / 180);
    this.power.value = 0.075 + (0.48 + 0.63 * sparkle ** 17) * dark;
    this.strength.value = 0.024 + 0.783 * dark + 0.312 * rain;
    if (this.inside) {
      const glow = lampGlow(g);
      this.power.value = glow * (0.75 + 0.61 * sparkle ** 15);
      this.strength.value = glow * 0.932;
    }
    this.ray.rotation.set(this.inside ? 0.051 : 0.201, a, 0, 'YXZ');
  }
  dispose(): void {
    this.root.clear();
    this.pane?.geometry.dispose();
    this.pane?.material.dispose();
    for (const m of [this.ray, this.flare]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
