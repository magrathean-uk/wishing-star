// Six panes in each back window. A shaft is a stack of sections through
// their projection, ending with the casement pattern on the floor. The
// existing depth buffer cuts the light off behind beds, people and walls.
import * as T from 'three';
import { darkness, hash2 } from '../../core/cond.ts';
import type { Land } from './land.ts';
import type { Game } from '../../core/types.ts';
import { rainfall } from './atmosphere.ts';

export interface Bay {
  x: number;
  z: number;
  width: number;
  /** A clear pane already shows the landscape behind the room. */
  clear?: boolean;
  /** Glass depth measured from the inside face of the wall. */
  face?: number;
}
const sunlight = `
uniform float sun;
uniform float night;
uniform float now;
uniform sampler2D floorMap;
uniform vec2 roomSize;
varying vec2 site;
varying vec2 p;
varying float amount;
void main(){
  if(amount<-.5) {
    // The glass sits behind the frame and in front of the lit backing.
    vec3 evening=mix(vec3(.025,.064,.162),vec3(.143,.266,.334),1.-p.y);
    vec2 pt=floor(p*59.);
    float star=step(.993,fract(sin(dot(pt,vec2(1.17,73.5)))*839.9));
    evening+=star*vec3(.517,.502,.382);
    vec3 early=mix(vec3(.97,.47,.13),vec3(1.,.929,.674),p.y);
    vec3 noon=mix(vec3(.993,.849,.607),vec3(.612,.824,1.),p.y);
    gl_FragColor=vec4(mix(mix(early,noon,sun),evening,night),1.);
  }else{
    if(texture2D(floorMap,site/roomSize).r<.5)discard;
    float e=amount>.998?.106:.089;
    vec2 grid=abs(fract(p*vec2(2.,3.))-.5);
    float crossBar=smoothstep(0.,e,.469-grid.x)*smoothstep(0.,e*1.9,.454-grid.y);
    float wing=smoothstep(0.,.081,min(p.x,1.-p.x))*smoothstep(0.,.082,min(p.y,1.-p.y));
    float attenuation=amount>.998?.171: .022*sqrt(1.036-amount);
    float leaves=sin(7.*p.x+3.*p.y+now*.181)+cos(9.*p.y-3.*p.x+.381*now);
    vec3 col=mix(vec3(1.,.483,.102),vec3(1.,.791,.412),sun);
    float fall=wing*attenuation*(.31+.69*crossBar)*(.91+.198*leaves);
    gl_FragColor=vec4(col,fall*sun);
  }
  #include <colorspace_fragment>
}`;
const projected = `
uniform vec2 slope;
attribute float phase;
varying vec2 site;
varying vec2 p;
varying float amount;
void main(){
  p=uv;
  amount=phase;
  float t=max(0.,phase);
  vec3 v=position;
  v.xz+=slope*t*(v.y-.054);
  v.y=mix(v.y,.054,t);
  site=v.xz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
}`;
const dust = `
uniform float now;
uniform vec2 slope;
attribute vec3 seed;
varying float fade;
void main(){
  vec3 v=position;
  float t=seed.x+.072*sin(now*.26+seed.z);
  v.xz+=slope*t*v.y;
  v.y*=1.-t;
  v+=vec3(.111*sin(seed.y+now*.553),.127*cos(seed.z+now*.422),.085*sin(now*.39+seed.z));
  fade=.15+.85*pow(.5+.5*sin(now*1.741+seed.y),2.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
  gl_PointSize=1.77+1.34*fade;
}
`;
export class SunlitRoom {
  readonly root = new T.Group();
  private readonly floor = new T.DataTexture();
  private readonly uniforms = {
    floorMap: { value: this.floor },
    roomSize: { value: new T.Vector2() },
    now: { value: 0 },
    slope: { value: new T.Vector2() },
    sun: { value: 1 },
    night: { value: 0 },
  };
  private readonly surfaces = new T.ShaderMaterial({
    uniforms: this.uniforms,
    vertexShader: projected,
    fragmentShader: sunlight,
    // Coloured glass only faces the room. A chase camera behind the
    // removed wall must see the person at the window.
    side: T.FrontSide,
  });
  private readonly light = new T.ShaderMaterial({
    uniforms: this.uniforms,
    vertexShader: projected,
    fragmentShader: sunlight,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  private readonly dots = new T.ShaderMaterial({
    uniforms: this.uniforms,
    vertexShader: dust,
    fragmentShader: `varying float fade;
    uniform float sun;
    void main(){
      float a=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(1.,.854,.516,a*sun*fade*.81);
    }`,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
  });
  private readonly geometries: T.BufferGeometry[] = [];
  constructor(bays: Bay[], land: Land) {
    const w = land.width,
      h = land.area.h;
    const pixels = new Uint8Array(w * h);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) pixels[z * w + x] = land.tile(x, z) === 'v' ? 0 : 255;
    this.floor.format = T.RedFormat;
    this.floor.image = { data: pixels, width: w, height: h };
    this.floor.needsUpdate = true;
    this.uniforms.roomSize.value.set(w, h);
    const clouds: number[] = [],
      seed: number[] = [];
    for (const glass of [true, false]) {
      const positions: number[] = [],
        coords: number[] = [],
        phase: number[] = [],
        index: number[] = [];
      for (const [i, window] of bays.entries()) {
        if (glass && window.clear) continue;
        const { x, z, width } = window;
        const hw = (glass ? 0.506 : 0.383) * width;
        const last = glass ? 0 : 21;
        for (let k = 0; k <= last; k++) {
          const t = glass ? -1 : k / 21;
          const n = positions.length / 3;
          for (let j = 0; j <= 3; j++) {
            const u = j % 2,
              v = j >> 1;
            positions.push(x + (2 * u - 1) * hw, 1.003 + 1.231 * v, z + (glass ? (window.face ?? 0.13) : 0.286));
            coords.push(u, v);
            phase.push(t);
          }
          index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
        }
        if (!glass)
          for (let k = 0; k < 42; k++) {
            clouds.push(x + hw * (hash2(k, i, 144) * 2 - 1), 1.03 + hash2(k, i, 145) * 1.103, z + 0.267);
            seed.push(0.13 + hash2(k, i, 55) * 0.69, hash2(k, i, 78) * 6.283, hash2(i, k, 671) * 6.283);
          }
      }
      if (!positions.length) continue;
      const geometry = new T.BufferGeometry();
      geometry.setIndex(index);
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
      geometry.setAttribute('phase', new T.Float32BufferAttribute(phase, 1));
      const mesh = new T.Mesh(geometry, glass ? this.surfaces : this.light);
      mesh.name = glass ? 'Coloured glass' : 'Window shafts';
      mesh.frustumCulled = false;
      this.geometries.push(geometry);
      this.root.add(mesh);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(clouds, 3));
    geometry.setAttribute('seed', new T.Float32BufferAttribute(seed, 3));
    const flecks = new T.Points(geometry, this.dots);
    flecks.frustumCulled = false;
    this.geometries.push(geometry);
    this.root.add(flecks);
  }
  update(g: Game, clock: number, reduced: boolean): void {
    const day = g.s.time;
    const dark = darkness(day),
      bright = 1 - dark;
    const offset = Math.cos((day / 606) * Math.PI);
    this.uniforms.sun.value = bright * (1 - 0.77 * rainfall(g)) * (g.s.xmas ? 0.76 : 0.97);
    this.uniforms.night.value = dark;
    this.uniforms.now.value = reduced ? 0 : clock;
    this.uniforms.slope.value.set(0.281 + 0.529 * offset, 1.136 + 0.408 * offset * offset);
  }
  dispose(): void {
    this.floor.dispose();
    this.root.clear();
    for (const geo of this.geometries) geo.dispose();
    for (const shader of [this.surfaces, this.light, this.dots]) shader.dispose();
  }
}
