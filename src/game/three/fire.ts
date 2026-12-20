// Fires in the hearth and the iron bowls in the hall. Model each flame
// as a tapered volume. A spark uses the same geometry with a short flight.
// All fires in a room share one draw and one clock.
import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import type { LightPoint } from './lighting.ts';

type Flame = [number, number, number, number, number];
export class Fire {
  readonly root = new T.Group();
  private readonly fuel: Flame[] = [];
  private readonly lights: [LightPoint, number][] = [];
  private readonly time = { value: 0 };
  private readonly glow = new T.ShaderMaterial({
    uniforms: { t: this.time },
    vertexShader: `
      uniform float t;
      varying vec3 heat;
      void main(){
        vec3 p=position;
        float f=position.y;
        float count=float(gl_InstanceID);
        float phase=count*27.54;
        float tall=instanceMatrix[1].y;
        bool candle=tall<.24;
        vec3 base=instanceMatrix[3].xyz;
        bool spark=instanceMatrix[0].x<.03;
        float sway=sin(5.4*t+phase)*.35+sin(6.8*t+count*.24)*.23;
        float wake=sin(10.4*t+phase-f*2.4)*.22+sin(7.1*t+.67*phase-f*3.7)*.46;
        if (spark){
          float life=fract(t*(.77+.39*fract(phase))+.141*phase);
          float shine=sin(life*3.14159);
          p*=vec3(.038,.059,.038)*shine;
          p+=vec3(.077*sway,.47+life*life*.86,.025*wake)*tall;
          heat=vec3(1.72,.5,.06)*(1.+shine*.39);
        }else{
          float flex=candle?.35:1.;
          float wave=sway+wake;
          float width=instanceMatrix[0].x;
          p.xz*=width*(1.1-.94*f+wave*.18*f*flex);
          p.x+=flex*f*f*tall*wave*.24;
          p.z+=.05*f*tall*sway;
          p.y*=tall*(1.+flex*(sway*.19+wake*.23));
          float h=clamp(f+abs(position.x)*.43-wake*.13,0.,1.);
          vec3 ember=vec3(1.28,.045,.002);
          vec3 centre=vec3(2.27,.754,.068);
          heat=mix(centre,ember,smoothstep(.164,.861,h));
          heat+=vec3(.173,.066,.021)*sin(3.142*f+.81);
          if(candle) heat+=vec3(.34,.32,.125);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+base,1.);
      }`,
    fragmentShader: `
      varying vec3 heat;
      void main(){
        gl_FragColor=vec4(heat,1.);
        #include <colorspace_fragment>
      }`,
  });
  private flames?: T.InstancedMesh<T.SphereGeometry, T.ShaderMaterial>;

  candle(x: number, y: number, z: number): void {
    this.fuel.push([x, y, z, 0.091, 0.169]);
  }
  add(x: number, y: number, z: number, scale: number, light: LightPoint): void {
    this.lights.push([light, light.power]);
    const bowl = scale > 1;
    for (let k = 0; k < 9; k++) {
      const a = 2.4 * k;
      const r = k === 0 ? 0 : 0.293;
      const u = bowl ? r * Math.cos(a) : (k - 4) * 0.076;
      const v = bowl ? r * Math.sin(a) : 0.047 * Math.sin(a);
      const reach = (0.312 + 0.241 * hash2(k, 8, 66) + 0.124 * (1 - Math.abs(u) * 3)) * scale;
      this.fuel.push([x + u, y, z + v, 0.211 * scale, reach]);
      if (k % 2 === 1) this.fuel.push([x + u * 0.71, y, z + v * 0.64, 0.014, 0.61 * scale]);
    }
  }
  bake(): void {
    const fire = new T.InstancedMesh(
      new T.SphereGeometry(0.5, 10, 10).translate(0, 0.5, 0),
      this.glow,
      this.fuel.length,
    );
    const matrix = new T.Matrix4();
    for (const [n, [x, y, z, width, height]] of this.fuel.entries()) {
      matrix.makeScale(width, height, width).setPosition(x, y, z);
      fire.setMatrixAt(n, matrix);
    }
    fire.name = 'Firelight';
    fire.frustumCulled = false;
    this.flames = fire;
    this.root.add(fire);
  }
  update(t: number, reduced: boolean): void {
    this.time.value = reduced ? 0 : t;
    for (let k = 0; k < this.lights.length; k++) {
      const [light, power] = this.lights[k]!;
      const shift = t + k * 33.241;
      light.power = power * (reduced ? 1 : 1 + 0.053 * Math.cos(shift * 7.5) + 0.032 * Math.sin(shift * 9.48));
    }
  }
  dispose(): void {
    this.flames?.geometry.dispose();
    this.flames?.dispose();
    this.glow.dispose();
    this.root.clear();
  }
}
