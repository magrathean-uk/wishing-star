// A view out of the dollhouse. Paint the surrounding grounds through the
// room camera, on a softer separate layer so even a pine in the foreground
// cannot hide a tap target. An orbit in Photo mode shows real parallax.
import * as T from 'three';
import { darkness, hash2 } from '../../core/cond.ts';
import type { Game } from '../../core/types.ts';
import { rainfall } from './atmosphere.ts';
import { Horizon } from './horizon.ts';
import { granite } from './stone.ts';
import { Rings } from './rings.ts';
import { makePlant } from './flora.ts';
import type { Land } from './land.ts';
import { bake, ScenicPaint, Sculpture, vary } from './sculpt.ts';
import type { Surfaces } from './terrain.ts';
import type { RoomWork } from './streaming.ts';

const ground = `
varying vec2 point;
varying float depth;
uniform vec3 mist;
uniform float openAir;
uniform sampler2D field;
uniform vec4 home;
uniform vec2 door;
uniform float time;
uniform float dark;
uniform float winter;
uniform float shore;
uniform float bend;
uniform float rain;
vec3 tile(vec2 uv,vec2 at){
  return texture2D(field,at*.5+.008+.484*(1.-abs(2.*fract(uv*.5)-1.))).rgb;
}
float hash(vec2 p){return fract(43758.54*sin(dot(p,vec2(13.934,51.09))));}
float noise(vec2 p){
  vec2 a=floor(p),t=smoothstep(0.,1.,fract(p));
  return mix(mix(hash(a),hash(a+vec2(1,0)),t.x),mix(hash(a+vec2(0,1)),hash(a+1.),t.x),t.y);
}
void main(){
  vec2 p=point;
  vec2 fromEdge=abs(p-home.xy)-home.zw;
  float dist=length(max(fromEdge,0.));
  vec2 local=p-door;
  float trail=abs(local.x-bend*max(0.,local.y-.36)*.156);
  vec3 stone=tile(p*.241,vec2(0,1));
  float mottle=noise(p*.5)+.31*noise(p*1.9);
  float d=dist+(mottle-.72)*.74;
  vec3 base;
  if(shore>0.){
    float ripple=sin(p.y*7.+time*2.71+noise(p*3.3)*2.2);
    float line=d+stone.r*.52+.083*ripple;
    float tide=noise(p*vec2(1.35,4.91)+time*.177);
    vec3 water=mix(vec3(.022,.105,.133),vec3(.015,.033,.074),smoothstep(1.,8.,line));
    water+=(.038+.095*smoothstep(.68,.99,tide))*tide*vec3(.39,.82,1.);
    float foam=(1.-smoothstep(.018,.286,abs(line-2.32+.18*sin(p.x*5.+time))))*tide;
    base=mix(stone*.56,water+foam*vec3(.194,.273,.351),smoothstep(1.88,2.35,line));
  }else{
    vec3 grass=tile(mat2(.31,.085,-.085,.31)*p,vec2(0.));
    vec3 dirt=tile(p*.21,vec2(1.,0.));
    vec3 snow=tile(p*.224,vec2(1.));
    grass*=vec3(.46,.71,.82);
    dirt*=vec3(.68,.63,.55);
    vec3 bed=mix(grass,stone*.44,.33*smoothstep(.64,1.19,mottle));
    float path=1.-smoothstep(.59,1.57,trail-.09*mottle+stone.r*.314);
    path*=smoothstep(-1.,.19,local.y);
    base=mix(bed,dirt,path);
    base=mix(base,snow*vec3(.35,.51,.62),winter*(1.-path*.57));
    base*=1.-.39*rain;
    base+=vec3(.098,.039,.006)*exp(-length(local)*1.4);
  }
  float shadow=mix(.18,1.,smoothstep(.04,1.01,dist));
  base*=(.62+.39*mottle)*shadow;
  float falloff=smoothstep(1.45,9.,dist);
  vec3 blue=vec3(.009,.023,.047);
  vec3 colour=mix(base,blue,.18+(.75-.54*openAir)*falloff);
  colour*=mix(vec3(.45,.57,.748)+openAir*vec3(.29,.22,.15),vec3(.096,.185,.343),dark);
  colour=mix(colour,mist,openAir*smoothstep(10.,25.,depth));
  gl_FragColor=vec4(colour,1.);
  #include <colorspace_fragment>
}
`;

type Spot = { x: number; z: number; size: number; angle: number; y: number };
const waterTowers = new Set(['lighthouse_in', 'lamp_in', 'keeper_in', 'beacon_in']);
const grey = 0x565860;
export class Court {
  readonly winter: boolean;
  private readonly target: T.WebGLRenderTarget;
  private readonly scene = new T.Scene();
  private readonly horizon = new Horizon();
  private readonly mist = new T.Fog(0xbad5ff, 80, 115);
  private readonly moon = new T.Color(0x101a31);
  private readonly showers = new T.Color(0x729ba8);
  private readonly shade = new Rings();
  private readonly paint: ScenicPaint;
  private readonly mat: T.ShaderMaterial;
  private readonly ambient = new T.HemisphereLight(0xb2d8ff, 0x473e56, 1.2);
  private readonly sun = new T.DirectionalLight(0xffe6c5, 1);
  private readonly bits: T.Mesh[] = [];
  private readonly instanced: T.InstancedMesh[] = [];
  private readonly last = new T.Matrix4();
  private readonly lens = new T.Matrix4();
  private clock = -100;
  private night = -1;

  constructor(land: Land, book: Surfaces, winter: boolean, small: boolean, weather: T.Group, work: RoomWork) {
    this.winter = winter;
    this.target = new T.WebGLRenderTarget(small ? 384 : 608, small ? 216 : 342, { colorSpace: T.SRGBColorSpace });
    this.target.texture.name = 'Beyond the walls';
    this.paint = new ScenicPaint(book.foliage, book.detail, book.hedge);
    const w = land.width,
      h = land.area.h,
      id = land.area.id;
    const seed = Array.from(id).reduce((k, s) => (k * 11 + s.charCodeAt(0)) % 65437, 0);
    const random = (i: number, j: number) => hash2(i, j, seed);
    const door = land.area.doors.find((d) => d.to === 'island' && d.y === h - 1);
    const x0 = door ? door.x + 0.5 : w * 0.5;
    const shore = waterTowers.has(id);
    const high = id === 'keeper_in' || id === 'lamp_in' || id === 'tree_in';
    const bend = random(0, 9) > 0.5 ? 1 : -1;
    this.mat = new T.ShaderMaterial({
      vertexShader: `varying vec2 point;varying float depth;void main(){
        point=(modelMatrix*vec4(position,1.)).xz;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        depth=-eye.z;
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: ground,
      uniforms: {
        field: { value: book.field },
        mist: { value: this.mist.color },
        openAir: { value: 0 },
        time: { value: 0 },
        dark: { value: 0 },
        rain: { value: 0 },
        winter: { value: winter ? 1 : 0 },
        shore: { value: shore ? 1 : 0 },
        bend: { value: bend },
        home: { value: new T.Vector4(w / 2, h / 2, w / 2 - 0.93, h / 2 - 0.99) },
        door: { value: new T.Vector2(x0, h - 0.91) },
      },
    });
    const floor = new T.Mesh(new T.PlaneGeometry(168, 168), this.mat);
    floor.rotation.x = -Math.PI / 2;
    const level = high ? -3.37 : -0.617;
    floor.position.set(w / 2, level, h / 2);
    this.bits.push(floor);
    this.scene.background = new T.Color(0x11243a);
    this.scene.fog = this.mist;
    this.scene.add(this.horizon.mesh);
    this.sun.position.set(-4, 8, -3);
    this.scene.add(floor, this.sun, this.ambient, weather, this.shade.root);
    work.add(this.grounds(land, x0, bend, level, seed, !!door, shore));
  }
  private *grounds(land: Land, x0: number, bend: number, level: number, seed: number, door: boolean, shore: boolean) {
    const w = land.width,
      h = land.area.h,
      id = land.area.id,
      winter = this.winter;
    const random = (i: number, j: number) => hash2(i, j, seed);
    const parts = new Sculpture();
    const path = (z: number) => x0 + bend * Math.max(0, z - h + 0.55) * 0.156;
    const locations = new Map<string, Spot[]>();
    const plant = (kind: string, x: number, z: number, size: number, key: number, y = level) => {
      const tree = kind === 'pine' || kind === 'oak';
      this.shade.contact(x + 0.18 * size, level + 0.022, z + 0.19 * size, size * (tree ? 2.46 : 0.918), 0.765);
      const points = locations.get(kind) ?? [];
      points.push({ x, z, y, size, angle: random(key, 41) * 6.28 });
      locations.set(kind, points);
    };
    if (door) {
      const wood = id === 'tree_in' || shore;
      const len = wood ? 20 : 13;
      for (let i = 0; i < len; i++) {
        const z = h + 0.35 + i * (wood ? 0.313 : 0.507);
        const x = wood ? x0 : path(z);
        if (wood) {
          parts.soft(vary(0x875533, i, 6), x, -0.454, z, 1.39, 0.166, 0.296);
          if (i % 4 === 0)
            for (const s of [-1, 1]) {
              parts.post(0x6f4627, x + 0.689 * s, -0.962, z, 0.087, 2.19);
              parts.post(0xbb8e59, x + 0.689 * s, 0.008, z, 0.102, 0.107);
            }
        } else {
          const rock = parts.soft(vary(0x756761, i, 5), x, -0.525, z, 0.96 + random(i, 9) * 0.46, 0.149, 0.481);
          rock.rotation.y = (random(i, 4) - 0.5) * 0.146;
          if (winter) parts.soft(0xc0d3dd, x, -0.431, z, rock.scale.x * 0.89, 0.053, 0.389);
        }
      }
    }
    if (shore) {
      for (let i = 0; i < 144; i++) {
        if (i % 16 === 0) yield;
        const angle = i * 2.4,
          radius = 1 + random(i, 1) * 3.45,
          x = w / 2 + (w / 2 - 1 + radius) * Math.sin(angle),
          z = h / 2 + (h / 2 - 1 + radius) * Math.cos(angle);
        if (Math.abs(x - x0) < 1.27 && z > h - 1) continue;
        const size = 0.31 + random(i, 19) * 0.664;
        granite(
          parts,
          i + 71,
          x,
          level - 0.138,
          z,
          size,
          size * 0.61,
          size * 0.78,
          vary(grey, i, 44, 0.56),
          winter,
          0.16,
        );
        this.shade.contact(x + 0.13, level + 0.018, z + 0.09, size * 1.37, 0.81);
      }
    } else {
      // Loose clumps of pine and deciduous canopy, narrower at the door.
      for (let i = 0; i < 72; i++) {
        const a = i * 2.4,
          r = 2 + random(i, 2) * 10;
        const x = w / 2 + (w / 2 + r) * Math.sin(a),
          z = h / 2 + (h / 2 + r) * Math.cos(a);
        if (z > h * 0.48 && Math.abs(x - path(z)) < 3.13) continue;
        const k = 0.76 + random(i, 18) * 0.47;
        plant(i % 4 === 0 || id === 'tree_in' ? 'oak' : 'pine', x, z, k, i, level - 0.144);
      }
      for (const side of [-1, 1]) {
        const x = side < 0 ? 0.235 : w - 0.235;
        for (let i = 0; i < h; i++) {
          const z = i + 0.38 + random(i, 1) * 0.21;
          plant('bush', x + random(i, 8) * side * 0.48, z, 0.64 + random(i, 4) * 0.58, i, level - 0.065);
          if (!winter && i % 2 === 1) plant('flower_bed', x + 0.513 * side, z, 0.94, i + 3);
        }
        for (let i = 0; i < 6; i++) {
          const z = h + 0.44 + i * 0.714;
          const p = path(z) + (1.023 + random(i, 0) * 0.22) * side;
          plant('bush', p, z, 0.481 + random(i, 2) * 0.31, i, level - 0.066);
          if (!winter && i % 2 === 0) plant('flower_bed', p + 0.44 * side, z, 0.94, i);
        }
        for (let i = 0; i < 15; i++) {
          const z = h + 0.864 + i * 0.875;
          const x = path(z) + side * 2.55;
          parts.post(0x67452e, x, level + 0.327, z, 0.078, 0.74);
          parts.post(winter ? 0xe3eff2 : 0xaa8651, x, level + 0.715, z, 0.095, 0.086);
          if (i > 0) {
            for (const dy of [0.273, 0.575])
              parts.between(0x745139, [x, level + dy, z], [x - bend * 0.137, level + dy, z - 0.886], 0.103, true);
          }
        }
      }
    }

    this.shade.show();
    const mat = new T.Matrix4(),
      node = new T.Object3D();
    for (const [kind, points] of locations) {
      yield;
      const source = makePlant(kind, 1, 1, seed % 5, winter);
      if (!source) continue;
      const mesh = new T.InstancedMesh(bake(source), this.paint.material, points.length);
      mesh.name = kind + ' outside';
      for (const [i, spot] of points.entries()) {
        node.position.set(spot.x, spot.y, spot.z);
        node.rotation.y = spot.angle;
        node.scale.setScalar(spot.size);
        mesh.setMatrixAt(i, mat.compose(node.position, node.quaternion, node.scale));
      }
      this.scene.add(mesh);
      this.instanced.push(mesh);
      this.bits.push(mesh);
    }
    yield;
    const fixed = new T.Mesh(bake(parts), this.paint.material);
    this.bits.push(fixed);
    this.scene.add(fixed);
  }

  // The grounds use their own lights, materials and colour space. The
  // room shader warm-up cannot prepare these programs on its own.
  prepare(renderer: T.WebGLRenderer, camera: T.Camera): void {
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.target);
      renderer.compile(this.scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  view(renderer: T.WebGLRenderer, camera: T.Camera, g: Game, time: number, reduced: boolean): T.Texture {
    const dark = darkness(g.s.time),
      rain = rainfall(g);
    const step = reduced ? 0.5 : 1 / 24;
    if (
      time >= this.clock &&
      time - this.clock < step &&
      Math.abs(dark - this.night) < 0.02 &&
      this.last.equals(camera.matrixWorldInverse) &&
      this.lens.equals(camera.projectionMatrix)
    )
      return this.target.texture;
    this.last.copy(camera.matrixWorldInverse);
    this.lens.copy(camera.projectionMatrix);
    this.clock = time;
    this.night = dark;
    // At eye level the player can see past the last row of trees. Fade
    // the ground and sea into the same sky as the walk outside.
    const close = camera instanceof T.PerspectiveCamera;
    this.mat.uniforms.openAir!.value = close ? 1 : 0;
    this.mist.near = close ? 10 : 80;
    this.mist.far = close ? 25 : 115;
    this.mist.color
      .setHex(0xbad5ff)
      .lerp(this.moon, dark)
      .lerp(this.showers, 0.35 * rain);
    this.horizon.update(close, this.mist.color, dark, rain);
    this.ambient.intensity = (this.winter ? 0.461 : 0.642) * (1 - dark * 0.76) * (close ? 1.54 : 1);
    this.sun.intensity = (this.winter ? 0.351 : 0.638) * (1 - dark * 0.91) * (1 - rain * 0.41) * (close ? 1.7 : 1);
    this.sun.color.setHex(dark > 0.45 ? 0x9fbbff : 0xffecce);
    this.paint.time.value = time;
    this.paint.breeze.value = reduced ? 0 : 0.62;
    this.paint.wet.value = rain;
    this.mat.uniforms.time!.value = reduced ? 0 : time;
    this.mat.uniforms.dark!.value = dark;
    this.mat.uniforms.rain!.value = rain;
    const old = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, camera);
    } finally {
      renderer.setRenderTarget(old);
    }
    return this.target.texture;
  }

  dispose(): void {
    this.horizon.dispose();
    this.target.dispose();
    this.shade.dispose();
    this.paint.dispose();
    this.mat.dispose();
    for (const inst of this.instanced) inst.dispose();
    for (const b of this.bits) b.geometry.dispose();
    this.scene.clear();
  }
}
