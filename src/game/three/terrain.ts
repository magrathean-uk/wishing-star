import * as T from 'three';
import LandscapeWorker from './landscape.worker.ts?worker&inline';
import { CHUNK, patchData, type PatchData, type PreparedPatch, type RequestPatch } from './patchData.ts';
import { habitats, habitatLayers } from './habitats.ts';
import { compressedMaps, type CompressedMaps } from './terrainMaps.ts';
import { surfaceKeys, type SurfaceKey } from './terrainCompression.ts';
import { useMatteLighting } from './matte.ts';
import blockGrass from '../../../art/src/ground/blockgrass.png?url';
import blockSnow from '../../../art/src/ground/blockgrass_snow.png?url';
import forestGrass from '../../../art/src/ground/darkgrass.png?url';
import wildURL from './textures/wilds.webp?url';
import { finish } from './rooms/finishes.ts';
import { floorColours, flooring } from './rooms/floor.ts';
import type { Water } from './water.ts';
import { type Land, noise, submerged, WATER } from './land.ts';
import hedgeURL from './textures/hedge.webp?url';
import groundURL from './textures/ground.webp?url';
import foliageURL from './textures/foliage.webp?url';
import detailURL from './textures/materials.webp?url';

import smallGrass from './textures/small/blockgrass.webp?inline';
import smallSnow from './textures/small/blockgrass_snow.webp?inline';
import smallForest from './textures/small/darkgrass.webp?inline';
import smallWilds from './textures/small/wilds.webp?inline';
import smallField from './textures/small/ground.webp?inline';
import smallDetail from './textures/small/materials.webp?inline';
import smallFoliage from './textures/small/foliage.webp?inline';
import smallHedge from './textures/small/hedge.webp?inline';

// The first view can appear before the network returns the terrain. Keep a
// small copy in the module so a failed download never leaves black ground.
function map(loader: T.ImageLoader, url: string, small: string): T.Texture {
  const tex = new T.Texture();
  loader.load(url, (image) => {
    // GPU storage is immutable once allocated. Keep the material's reference
    // but release the small allocation before installing a larger image.
    if (tex.image) tex.dispose();
    tex.image = image;
    tex.needsUpdate = true;
  });
  // The standalone file already embeds the full image.
  if (!url.startsWith('data:'))
    loader.load(small, (image) => {
      if (tex.image) return;
      tex.image = image;
      tex.needsUpdate = true;
    });
  tex.colorSpace = T.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 4;
  return tex;
}

export class Surfaces {
  readonly plain: T.Texture;
  readonly plainSnow: T.Texture;
  readonly forest: T.Texture;
  readonly wilds: T.Texture;
  readonly field: T.Texture;
  readonly detail: T.Texture;
  readonly foliage: T.Texture;
  readonly hedge: T.Texture;
  constructor(manager?: T.LoadingManager, compressed: CompressedMaps = {}) {
    const loader = new T.ImageLoader(manager);
    const surface = (key: SurfaceKey, url: string, small: string, tile = false): T.Texture => {
      const texture = compressed[key] ?? map(loader, url, small);
      if (tile) texture.wrapS = texture.wrapT = T.RepeatWrapping;
      return texture;
    };
    this.plain = surface('blockgrass', blockGrass, smallGrass, true);
    this.plainSnow = surface('blockgrass_snow', blockSnow, smallSnow, true);
    this.forest = surface('darkgrass', forestGrass, smallForest, true);
    this.wilds = surface('wilds', wildURL, smallWilds);
    this.field = surface('ground', groundURL, smallField);
    this.detail = surface('materials', detailURL, smallDetail);
    this.foliage = surface('foliage', foliageURL, smallFoliage);
    this.hedge = surface('hedge', hedgeURL, smallHedge);
  }
  // Try the GPU-native maps alongside the title. Keep the normal pictures
  // available on slower links and when the pack is opened as a local file.
  static async preload(renderer: T.WebGLRenderer, controller: AbortController) {
    const deadline = setTimeout(() => controller.abort(), 1500);
    const gl = renderer.getContext();
    const compressed = await compressedMaps(gl as WebGL2RenderingContext, controller.signal).catch(
      (): CompressedMaps => ({}),
    );
    clearTimeout(deadline);
    const manager = new T.LoadingManager();
    const decoded =
      Object.keys(compressed).length === surfaceKeys.length
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 1000);
            manager.onLoad = () => {
              clearTimeout(timer);
              resolve();
            };
          });
    const textures = new Surfaces(manager, compressed);
    await decoded;
    return textures;
  }
  dispose(): void {
    this.plain.dispose();
    this.plainSnow.dispose();
    this.forest.dispose();
    this.wilds.dispose();
    this.field.dispose();
    this.detail.dispose();
    this.foliage.dispose();
    this.hedge.dispose();
  }
}

// The four channels in each mask interpolate independently across tile edges.
// The shader sharpens those weights along a granular, slightly meandering edge.
function masks(land: Land): [T.DataTexture, T.DataTexture] {
  const a = land.area;
  const field = new Uint8Array(a.w * a.h * 4),
    extra = new Uint8Array(field.length);
  for (let j = 0; j < a.h; j++)
    for (let i = 0; i < a.w; i++) {
      const k = (j * a.w + i) * 4;
      const cell = a.terrain[j]![i]!;
      if (cell === 'p' || (land.onTrack(i, j) && 'gGd'.includes(cell))) field[k + 1] = 255;
      else if (cell === 'k' || cell === 't' || cell === 'e') field[k + 2] = 255;
      else if (cell === 's') field[k + 3] = 255;
      else if (cell === 'f') extra[k] = 255;
      else if ('rca'.includes(cell)) extra[k + 1] = 255;
      else if ('mo'.includes(cell) || submerged(cell)) extra[k + 2] = 255;
      else field[k] = 255;
      if (field[k] && land.webLane(i, j)) {
        const wear = noise(i * 0.398, j * 0.494, 119);
        field[k] = 95 + 60 * wear;
        field[k + 1] = 196 - 71 * wear;
      }
      const region = a.region[j]?.[i];
      extra[k + 3] =
        land.area.indoor || region === 'T' || 'mo'.includes(cell)
          ? 0
          : cell === 's'
            ? 38
            : cell === 'd'
              ? 138
              : cell === 'a'
                ? 34
                : 255;
    }
  const texture = (buf: Uint8Array) => {
    const tex = new T.DataTexture(buf, a.w, a.h, T.RGBAFormat);
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  return [texture(field), texture(extra)];
}

const albedo = `
uniform sampler2D grassStone;
uniform sampler2D sandOak;
uniform sampler2D coverMap;
uniform sampler2D otherMap;
uniform vec2 sizeOfMap;
uniform float snowAmount;
varying vec3 spot;
float hashLand(vec2 p) {
  vec3 p3=fract(p.xyx*vec3(0.1031,0.1030,0.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float landNoise(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hashLand(i),hashLand(i+vec2(1.,0.)),f.x),
    mix(hashLand(i+vec2(0.,1.)),hashLand(i+1.),f.x),f.y);
}

// A patch of wet stone and a puddle share the roughness of the underlying
// ground. Use the same reflected view as the river, shifted to this height.
// The position stays fixed as the camera pans. Only the ripples move.
uniform float showers;
uniform float streetTime;
uniform float rainStrength;
uniform mat4 streetMirror;
uniform sampler2D streetFilm;
uniform float waterLine;
float pool=0.;
float damp=0.;
vec2 slosh=vec2(0.);
float rims=0.;
vec3 dropOnStone(vec2 p,float age) {
  vec2 k=floor(p);
  float seed=hashLand(k+1.831);
  float t=fract(seed+age*(.67+.47*seed));
  vec2 d=fract(p)-.5+.39*(vec2(seed,hashLand(k+11.71))-.5);
  float r=length(d);
  float x=r-.28*t;
  float w=smoothstep(.01,.13,t)*(1.-t)*smoothstep(.24,.57,seed);
  return vec3(w*d/max(.025,r)*sin(98.*x)*exp(-abs(x)*41.),
    w*(1.-smoothstep(.004,.025,abs(x))));
}
void rainPatches(vec2 p,vec4 paths,vec3 materials,float grain,float fine,float broad,float shade) {
  float hard=clamp(paths.g+paths.b+materials.r+.24*materials.g,0.,1.);
  float road=hard*showers;
  damp=showers*(.29+.69*hard);
  if(road<.015||spot.y<-.086||spot.y>.23) return;
  float basin=landNoise(p*1.4+3.)*.47+broad*.41+grain*.159;
  basin+=.12*(fine-.46)-.46*(shade-.11)+.07;
  float fill=smoothstep(.546,.596,basin-.147*(1.-showers));
  pool=fill*road;
  if(pool>0.) {
    vec3 splash=dropOnStone(p*1.69,streetTime*1.59)+dropOnStone(p*2.7+39.2,streetTime*1.777);
    slosh=splash.xy;
    rims=splash.z;
  }
}
vec3 roadReflection(float relief) {
  vec4 projected=streetMirror*vec4(spot.x,2.*waterLine-spot.y,spot.z,1.);
  vec2 at=projected.xy/projected.w*.5+.5;
  vec2 border=min(at,1.-at);
  float edge=smoothstep(.0,.065,min(border.x,border.y));
  float crest=landNoise(spot.xz*21.+.28*streetTime)-.5;
  at+=vec2(.008,.021)*vec2(crest,4.1*(relief-.105)+crest*.37)+slosh*vec2(.017,.044);
  // A narrow, soft reflection. The slightest vertical streak catches the
  // light under the lamps. This costs no additional scene pass.
  vec3 reflected=texture2D(streetFilm,at).rgb*.5;
  reflected+=(texture2D(streetFilm,at+vec2(.0018,.009)).rgb+
              texture2D(streetFilm,at-vec2(.0018,.009)).rgb)*.25;
  vec3 sheen=reflected*vec3(.85,.935,1.)*rainStrength;
  return pool*edge*(sheen*.93+rims*vec3(.161,.203,.246));
}
vec3 swatch(sampler2D book,vec2 p,vec2 tile) {
  vec2 f=1.-abs(2.*fract(p*0.5)-1.);
  vec2 uv=tile*0.5+0.005+f*0.49;
  return textureGrad(book,uv,dFdx(p)*0.49,dFdy(p)*0.49).rgb;
}
${flooring}
${habitatLayers}
vec3 soil() {
  vec2 p=spot.xz;
#ifdef LIGHT_SOIL
  // The two masks already blend adjacent tiles. Sample the fine grain
  // once, then only fetch the materials contributing to this fragment.
  vec2 fieldUV=mat2(.926,.378,-.378,.926)*p;
  vec3 base=swatch(grassStone,fieldUV*.325,vec2(0.));
  float fine=smoothstep(.03,.22,base.g);
  vec2 q=(p+(fine-.52)*.23)/sizeOfMap;
  vec4 a=smoothstep(vec4(.08),vec4(.87),texture2D(coverMap,q));
  vec4 b=smoothstep(vec4(.08),vec4(.87),texture2D(otherMap,q));
  vec3 grass=base;
  #ifdef ISLAND_SOIL
    vec4 mask=texture2D(zones,q);
    if(lawn.r>.01)grass=mix(grass,texture2D(plainGrass,p*.125).rgb*vec3(1.,.81,.74),lawn.r*.83);
    if(lawn.g>.01)grass=mix(grass,texture2D(forestGrass,p*.125).rgb*vec3(1.26,1.24,.93),lawn.g*.82);
    grass=mix(grass,base*vec3(1.72,1.14,.78)+vec3(.09,.025,.01),lawn.b);
  #endif
  // Match the normal palette before adding snow. In particular the
  // dark oak path must not turn bright green as the camera settles.
  grass=grass*vec3(.435,.56,.65)+vec3(.007,.016,.019);
  vec3 result=grass*a.r;
  if(a.g>.001)result+=a.g*swatch(grassStone,fieldUV*.247,vec2(1.,0.))*vec3(.46,.57,.65);
  if(a.b>.001)result+=a.b*swatch(grassStone,p*.168,vec2(0.,1.))*vec3(.91,.93,1.);
  if(a.a>.001)result+=a.a*swatch(sandOak,fieldUV*.165,vec2(0.));
  if(b.r>.001)result+=b.r*swatch(sandOak,p*vec2(.127,.179),vec2(1.,0.))*vec3(.44,.59,.74);
  if(b.g>.001){
    vec3 slate=swatch(sandOak,p*.265+spot.y*.21,vec2(0.,1.));
    #ifdef ISLAND_SOIL
      if(mask.r>.006){
        vec3 ash=swatch(naturalDetails,p*.4,vec2(1.,1.));
        float beds=garden.z*(1.-smoothstep(3.,5.,length((p-garden.xy)*vec2(.74,1.))));
        slate=mix(mix(slate,ash*vec3(.66,.55,.54),mask.r),grass,beds);
        charcoal=(1.-smoothstep(.011,.052,ash.r))*mask.r*b.g*(1.-beds);
      }
    #endif
    result+=slate*b.g;
  }
  if(b.b>.001)result+=b.b*swatch(sandOak,fieldUV*.241,vec2(1.));
  result/=max(.01,dot(a,vec4(1.))+dot(b.rgb,vec3(1.)));
  if(snowAmount*b.a>.01){
    vec3 snow=swatch(grassStone,fieldUV*.206,vec2(1.));
    // Windblown drifts settle between cobbles, leaving the travelled
    // centre of roads and the timber of the boardwalk exposed.
    float dust=.7*landNoise(p*.51)+.3*landNoise(p*2.)+.22*(fine-.5);
    float amount=a.r*smoothstep(.10,.48,dust+.13)
      + .93*a.g*smoothstep(.47,.85,dust+.45*a.r)
      + a.b*smoothstep(.63,.94,dust+.5*a.r)
      + .6*a.a+b.g*smoothstep(.57,1.,dust+.14);
    result=mix(result,snow,snowAmount*b.a*min(1.,amount/max(.01,dot(a,vec4(1.))+dot(b.rgb,vec3(1.)))));
  }
  return result*(.93+.12*fine)*mix(1.,.78,showers);
#else
  float fine=landNoise(p*13.4);
  float big=landNoise(p*0.51);
  float grit=landNoise(p*3.)*0.60+fine*0.4-0.5;
  vec2 q=(p+vec2(grit,landNoise(p*2.3)-0.5)*0.42)/sizeOfMap;
  vec4 a=texture2D(coverMap,q);
  vec4 b=texture2D(otherMap,q);
  vec2 r=vec2(0.926,0.378);
  vec2 fieldUV=mat2(r.x,r.y,-r.y,r.x)*p;
  vec3 grass=swatch(grassStone,fieldUV*0.325,vec2(0.));
  vec3 trail=swatch(grassStone,fieldUV*0.247,vec2(1.,0.));
  vec3 stone=swatch(grassStone,p*0.168,vec2(0.,1.));
  vec3 snow=swatch(grassStone,fieldUV*0.206,vec2(1.));
  vec3 sand=swatch(sandOak,fieldUV*0.165,vec2(0.));
  vec3 boards=swatch(sandOak,p*vec2(0.127,0.179),vec2(1.,0.));
  vec3 slate=swatch(sandOak,p*0.265,vec2(0.,1.));
  if(b.g>.025 && abs(spot.y)>.054){
    vec3 n=cross(dFdx(spot),dFdy(spot));
    vec3 w=n*n;
    w=w*w;
    w/=max(1e-20,dot(w,vec3(1.)));
    slate=slate*w.y+swatch(sandOak,spot.xy*.57+spot.z*.093,vec2(0.,1.))*w.z+
      swatch(sandOak,spot.zy*.53+spot.x*.076,vec2(0.,1.))*w.x;
    slate*=mix(vec3(.91,.932,.99),vec3(.403,.592,.241),.36*smoothstep(.14,.62,spot.y)*w.y);
  }
  vec3 loam=swatch(sandOak,fieldUV*0.241,vec2(1.));
  #ifdef ISLAND_SOIL
    naturalSoil(p,fieldUV,q,a,b,big,fine,grit,grass,trail,sand,slate,loam);
  #endif
  // Winter leaves the travelled centres visible. Windblown drifts collect
  // on the edges of roads, walls and lawns.
  float dust=(0.7*big+0.3*landNoise(p*2.)+grit*0.32);
  float cover=snowAmount*b.a;
  float grassy=smoothstep(0.10,0.48,dust+0.13);
  float crust=cover*smoothstep(0.47,0.85,dust+0.45*a.r);
  grass = mix(grass*vec3(0.435,0.56,0.65)+vec3(0.007,0.016,0.019), snow, grassy*cover);
  #ifdef ISLAND_SOIL
    if(snowAmount>.0)grass=mix(grass,texture2D(plainGrass,p*.125).rgb,lawn.r*grassy*cover*.75);
  #endif
  trail = mix(trail*vec3(0.46,0.57,0.65), snow, crust*0.93);
  stone = mix(stone*vec3(0.91,0.93,1.0),snow,smoothstep(0.63,0.94,dust+0.5*a.r)*cover);
  slate = mix(slate,snow,cover*smoothstep(0.57,1.0,dust+0.14));
  sand = mix(sand,snow,cover*0.6);
  vec4 weights=smoothstep(vec4(0.08),vec4(0.87),a);
  vec3 other=smoothstep(vec3(0.08),vec3(0.87),b.rgb);
  float total=dot(weights,vec4(1.0))+dot(other,vec3(1.0));
  vec3 result=(grass*weights.r+trail*weights.g+stone*weights.b+sand*weights.a+
    boards*other.r*vec3(0.44,0.59,0.74)+slate*other.g+loam*other.b)/max(0.01,total);
  #ifdef ROOM_FLOOR
    result=roomFloor(p,boards,fine);
  #endif
  result*=mix(0.85,1.09,big)*(0.94+0.12*fine);
  if(showers>.01) {
    rainPatches(p,weights,other,grit,fine,big,dot(result,vec3(.23,.56,.21)));
    result*=mix(vec3(1.),vec3(.61,.68,.74),damp);
    result*=1.-.274*pool;
  }
  return result;
#endif
}
`;

function surface(
  land: Land,
  images: Surfaces,
  maps: T.DataTexture[],
  garden: T.Vector3,
  winter: boolean,
  wet?: Water['roads'],
): T.MeshStandardMaterial {
  const m = new T.MeshStandardMaterial({ roughness: 0.86, vertexColors: true });
  const floor = land.room ? finish(land.area.id).floor : undefined;
  if (maps[2]) m.defines = { ...m.defines, ISLAND_SOIL: 1 };
  if (floor) {
    m.defines = { ...m.defines, ROOM_FLOOR: 1 };
    m.roughness = floor.style === 'boards' ? 0.71 : 0.47;
  }
  m.onBeforeCompile = (shader) => {
    if (floor) Object.assign(shader.uniforms, floorColours(floor));
    if (maps[2])
      Object.assign(shader.uniforms, {
        plainGrass: { value: winter ? images.plainSnow : images.plain },
        forestGrass: { value: images.forest },
        naturalDetails: { value: images.wilds },
        zones: { value: maps[2] },
        garden: { value: garden },
      });
    Object.assign(shader.uniforms, {
      grassStone: { value: images.field },
      sandOak: { value: images.detail },
      coverMap: { value: maps[0] },
      otherMap: { value: maps[1] },
      sizeOfMap: { value: new T.Vector2(land.area.w, land.area.h) },
      snowAmount: { value: winter ? 1 : 0 },
      waterLine: { value: WATER },
      ...(wet ?? {
        streetFilm: { value: null },
        streetMirror: { value: new T.Matrix4() },
        rainStrength: { value: 0 },
        streetTime: { value: 0 },
        showers: { value: 0 },
      }),
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 spot;
        #ifdef ISLAND_SOIL
          attribute vec3 meadow;
          varying vec3 lawn;
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        spot=position;
        #ifdef ISLAND_SOIL
          lawn=meadow;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + albedo)
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec3 tileColour=soil();
        diffuseColor.rgb*=tileColour;
        float relief=dot(tileColour,vec3(0.16,0.58,0.26));
      `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        vec3 vx=dFdx(-vViewPosition),vy=dFdy(-vViewPosition);
        vec3 du=cross(vy,normal),dv=cross(normal,vx);
        float det=dot(vx,du);
        vec3 delta=sign(det)*(dFdx(relief)*du+dFdy(relief)*dv);
        normal=normalize(abs(det)*normal-mix(.024,.006,pool)*delta);
        if(pool>.0)normal=normalize(normal+pool*vec3(slosh*.28,0.));
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        #ifdef ISLAND_SOIL
          roughnessFactor=mix(roughnessFactor,.35,dampSand);
        #endif
        roughnessFactor=mix(roughnessFactor,.468,damp);
        roughnessFactor=mix(roughnessFactor,.236,pool);
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        if(pool>.01)totalEmissiveRadiance+=roadReflection(relief);
        #ifdef ISLAND_SOIL
          totalEmissiveRadiance+=vec3(.297,.048,.006)*charcoal*(.83+.16*sin(streetTime*1.243+spot.x));
        #endif
      `,
      );
  };
  return m;
}

function mesh({ pos, normals, colors, lawn, indices }: PatchData): T.BufferGeometry {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(normals, 3));
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  if (lawn) g.setAttribute('meadow', new T.BufferAttribute(lawn, 3, true));
  g.setIndex(new T.BufferAttribute(indices, 1));
  g.computeBoundingSphere();
  return g;
}

/** Keep a one-chunk margin ready beyond the camera, even when walking diagonally. */
export class Terrain {
  readonly root = new T.Group();
  private readonly maps: T.DataTexture[];
  private readonly mat: T.MeshStandardMaterial;
  private readonly garden = new T.Vector3();
  private readonly land: Land;
  private readonly pieces = new Map<number, T.Mesh>();
  private readonly upcoming = new Set<T.BufferGeometry>();
  private readonly ahead: number[] = [];
  private worker?: Worker;
  private building?: number;
  private requested = 0;
  private fallback = false;
  private prevX = 0;
  private prevZ = 0;
  private last = '';
  private readonly subdivisions: number;
  constructor(
    land: Land,
    textures: Surfaces,
    winter: boolean,
    wet?: Water['roads'],
    constrained = false,
    compact = false,
    fastLight?: { value: boolean },
  ) {
    this.subdivisions = land.room ? 1 : constrained ? 2 : compact ? 3 : 4;
    this.land = land;
    this.maps = masks(land);
    if (land.area.id === 'island') this.maps.push(habitats(land));
    const at = land.area.places.king_garden;
    if (at) this.garden.set(at.x + 0.5, at.y + 0.5, 0);
    this.mat = surface(land, textures, this.maps, this.garden, winter, wet);
    if (constrained) {
      if (!land.room) this.mat.defines = { ...this.mat.defines, LIGHT_SOIL: 1 };
      useMatteLighting(this.mat);
    } else if (fastLight) {
      useMatteLighting(this.mat, fastLight);
    }
    this.root.name = 'Terrain';
  }
  private stopWorker() {
    this.worker?.terminate();
    this.worker = undefined;
    this.building = undefined;
    this.fallback = true;
  }
  private preload() {
    if (this.building !== undefined) {
      if (performance.now() - this.requested < 2500) return;
      this.stopWorker();
    }
    const key = this.ahead.at(-1);
    if (key === undefined) return;
    if (!this.fallback && this.land.area.id === 'island' && typeof Worker !== 'undefined') {
      try {
        if (!this.worker) {
          const worker = (this.worker = new LandscapeWorker());
          worker.onmessage = ({ data: { key, data } }: MessageEvent<PreparedPatch>) => {
            if (worker !== this.worker || key !== this.building) return;
            this.building = undefined;
            // Walking, riding and warping can change the list while it
            // works. Never add a stale or a second copy of a patch.
            const i = this.ahead.indexOf(key);
            if (i < 0 || this.pieces.has(key)) return;
            this.ahead.splice(i, 1);
            this.prepare(key, false, data);
          };
          worker.onerror = (e) => {
            e.preventDefault();
            if (worker === this.worker) this.stopWorker();
          };
          worker.onmessageerror = () => {
            if (worker === this.worker) this.stopWorker();
          };
          worker.postMessage({ map: this.land.snapshot() } satisfies RequestPatch);
        }
        this.building = key;
        this.requested = performance.now();
        this.worker.postMessage({ key, sub: this.subdivisions } satisfies RequestPatch);
        return;
      } catch {
        // A browser may prohibit inline workers. The exact same generator
        // runs locally, still limited to a single spare piece per frame.
        this.stopWorker();
      }
    }
    this.ahead.pop();
    this.prepare(key, false);
  }
  private prepare(key: number, visible: boolean, data?: PatchData): void {
    const piece = new T.Mesh(mesh(data ?? patchData(this.land, key, this.subdivisions)), this.mat);
    piece.receiveShadow = true;
    piece.visible = visible;
    this.root.add(piece);
    this.pieces.set(key, piece);
    if (!visible) this.upcoming.add(piece.geometry);
  }
  // A worker can finish a neighbouring patch before it first enters the
  // frustum. Take it once, while it is still owned by this terrain.
  warm(): T.BufferGeometry | undefined {
    const shape = this.upcoming.values().next().value;
    if (shape) this.upcoming.delete(shape);
    return shape;
  }
  update(x: number, z: number, r: number, restored = false): void {
    this.garden.z = restored ? 1 : 0;
    const dx = x - this.prevX,
      dz = z - this.prevZ;
    this.prevX = x;
    this.prevZ = z;
    const x0 = Math.max(0, Math.floor((x - r) / CHUNK)),
      x1 = Math.floor((x + r) / CHUNK);
    const z0 = Math.max(0, Math.floor((z - r) / CHUNK)),
      z1 = Math.floor((z + r) / CHUNK);
    const range = `${x0}/${x1}/${z0}/${z1}`;
    if (this.last === range) {
      // Spread the next row over quiet frames. Sudden camera jumps still
      // get the whole visible region immediately.
      this.preload();
      return;
    }
    this.last = range;
    this.ahead.length = 0;
    for (const [key, piece] of this.pieces) {
      const i = key % 1000,
        j = Math.floor(key / 1000);
      if (i < x0 - 1 || i > x1 + 1 || j < z0 - 1 || j > z1 + 1) {
        this.root.remove(piece);
        this.upcoming.delete(piece.geometry);
        piece.geometry.dispose();
        this.pieces.delete(key);
      } else {
        piece.visible = i >= x0 && i <= x1 && j >= z0 && j <= z1;
        if (piece.visible) this.upcoming.delete(piece.geometry);
      }
    }
    for (let j = Math.max(0, z0 - 1); j <= z1 + 1 && j * CHUNK < this.land.area.h; j++)
      for (let i = Math.max(0, x0 - 1); i <= x1 + 1 && i * CHUNK < this.land.area.w; i++) {
        const key = j * 1000 + i;
        if (this.pieces.has(key)) continue;
        if (i >= x0 && i <= x1 && j >= z0 && j <= z1) this.prepare(key, true);
        else this.ahead.push(key);
      }
    // First prepare the edge we are about to cross. With no movement,
    // start at the closest edge. A teleport fills its whole view above.
    const step = Math.hypot(dx, dz);
    const lead = step > 0.001 && step < CHUNK ? 1 / step : 0;
    const u = x / CHUNK + lead * dx - 0.5,
      v = z / CHUNK + lead * dz - 0.5;
    const distance = (key: number) => ((key % 1000) - u) ** 2 + (Math.floor(key / 1000) - v) ** 2;
    this.ahead.sort((a, b) => distance(b) - distance(a));
  }
  dispose(): void {
    this.stopWorker();
    this.mat.dispose();
    for (const piece of this.pieces.values()) piece.geometry.dispose();
    this.upcoming.clear();
    this.pieces.clear();
    this.ahead.length = 0;
    for (const t of this.maps) t.dispose();
    this.root.clear();
  }
}
