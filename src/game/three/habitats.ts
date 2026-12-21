import * as T from 'three';
import type { Land } from './land.ts';

/** Red follows the cinder fields. Green measures the leaf litter under a
 * wood. Blue carries the river's edge a short way up the bank. Alpha holds
 * a soft scorch around the old fires. All four are fixed to the island. */
export function habitats(land: Land): T.DataTexture {
  const { w, h, objects } = land.area;
  const pixels = new Uint8Array(w * h * 4);
  const dab = (x: number, z: number, r: number, amount: number, channel: number) => {
    const fromX = Math.max(0, Math.floor(x - r)),
      fromZ = Math.max(0, Math.floor(z - r));
    const toX = Math.min(w, Math.ceil(x + r)),
      toZ = Math.min(h, Math.ceil(z + r));
    const r2 = r * r;
    for (let j = fromZ; j < toZ; j++)
      for (let i = fromX; i < toX; i++) {
        const d = (x - i) ** 2 + (z - j) ** 2;
        if (d > r2) continue;
        const t = 1 - d / r2;
        const pos = (j * w + i) * 4 + channel;
        pixels[pos] = Math.max(pixels[pos]!, Math.round(amount * t * t * (3 - 2 * t)));
      }
  };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const t = land.tile(i, j);
      const n = 4 * (j * w + i);
      if (t === 'a') pixels[n] = 255;
      if (t === 'd') pixels[n + 1] = 118;
      if (t === 'w' || t === 'W' || t === 'q') dab(i, j, 2.72, 255, 2);
    }
  for (const o of objects) {
    if (['pine', 'dark_oak', 'oak', 'gum_tree', 'birch', 'poinciana'].includes(o.type)) dab(o.x, o.y, 2.23, 245, 1);
    if (o.type === 'burnt_tree' || o.type === 'scorch') dab(o.x, o.y, o.type === 'scorch' ? 2.86 : 1.73, 255, 3);
  }
  const texture = new T.DataTexture(pixels, w, h, T.RGBAFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Layer the smaller, scattered materials over the broad ground textures.
// The two exposures have different orientations to break up repetition.
export const habitatLayers = `
#ifdef ISLAND_SOIL
uniform sampler2D naturalDetails;
uniform sampler2D plainGrass;
uniform sampler2D forestGrass;
varying vec3 lawn;
uniform sampler2D zones;
uniform vec3 garden;
float dampSand=0.;
float charcoal=0.;
void naturalSoil(vec2 p,vec2 fieldUV,vec2 q,vec4 a,vec4 b,float big,float fine,float grit,
    inout vec3 grass,inout vec3 trail,inout vec3 sand,inout vec3 slate,inout vec3 loam){
  vec4 mask=texture2D(zones,q);
  float shore=mask.b;
  vec2 flow=mat2(.761,-.649,.649,.761)*p;
  float scatterField=landNoise(flow*.296);
  float scat=big*.45+fine*.11+scatterField*.44+grit*.39;
  // The original ground baker repeats a 512px sheet across eight 64px tiles.
  // Keep its axes, so the chunky half-tile greens line up with the village blocks.
  vec2 sheet=p*.125;
  vec3 blocks=texture2D(plainGrass,sheet).rgb;
  vec3 deep=texture2D(forestGrass,sheet).rgb;
  float grassLight=dot(grass,vec3(.29,.62,.09));
  float patina=smoothstep(.035,.21,grassLight);
  vec3 meadow=grass*vec3(1.63,1.04,.84)+vec3(.098,.031,.017)*(.395+patina);
  meadow*=mix(vec3(.944,1.,.821),vec3(1.267,1.068,.78),smoothstep(.184,.797,scat));
  grass=mix(grass,meadow, lawn.b);
  trail*=mix(vec3(1.),vec3(1.42,1.33,1.23),lawn.b);
  vec3 turf=blocks*vec3(1.01,.803,.725)*(.84+.294*patina);
  grass=mix(grass,turf,lawn.r*.837*(1.-snowAmount));
  grass=mix(grass,deep*vec3(1.264,1.235,.931),lawn.g*.821);
  if(mask.g>.011){
    vec3 leaves=swatch(naturalDetails,p*.363,vec2(0.,1.))*vec3(.78,.89,.68);
    float cover=mask.g*smoothstep(.087,.67,scat);
    grass=mix(grass,leaves,cover*.793);
    trail=mix(trail,leaves,cover*.286);
  }
  if(a.a>.005) {
    vec3 gritStone=swatch(naturalDetails,flow*.418,vec2(1.,0.));
    float wash=1.-smoothstep(-.196,-.045,spot.y+grit*.019);
    float shell=smoothstep(.414,.914,scat+shore*.317);
    sand=mix(sand*vec3(1.091,1.136,1.04),gritStone,clamp(shell*.59+.19*wash,0.,.841));
    dampSand=(.77*wash+.23*shore)*a.a;
    sand*=mix(vec3(1.),vec3(.47,.56,.61),dampSand);
  }
  if(mask.r>.006){
    vec3 basalt=swatch(naturalDetails,fieldUV*.189,vec2(0.));
    vec3 slag=swatch(naturalDetails,flow*.393,vec2(0.));
    vec3 ash=mix(basalt,slag,smoothstep(.224,.735,scat));
    float seam=1.-smoothstep(.011,.052,ash.r);
    float scorch=mask.a*(.45+.61*big);
    vec3 cinder=mix(slate*vec3(.637,.63,.686),ash*vec3(1.41,1.25,1.28),.755);
    cinder*=mix(vec3(1.22,1.27,1.41),vec3(.61,.379,.31),scorch);
    cinder+=vec3(.117,.033,.008)*smoothstep(.42,.78,scat)*scorch;
    slate=mix(slate,cinder,mask.r);
    charcoal=smoothstep(.147,.73,scorch)*seam*mask.r*b.g*(1.-snowAmount*.87);
    if(garden.z>0.){
      vec2 r=(p-garden.xy)*vec2(.74,1.);
      float bed=(1.-smoothstep(3.07,4.93,length(r)+grit*.94+big*1.21))*garden.z;
      float paving=1.-smoothstep(.77,1.57,min(length(r),abs(r.y)*.94+.46)+grit*.51);
      slate=mix(slate,mix(grass*vec3(.828,1.31,1.14),trail*vec3(1.06,1.16,1.07),paving),bed);
      charcoal*=1.-bed;
    }
  }
  if(b.b>.01 && shore>.015){
    vec3 pebbles=swatch(naturalDetails,flow*.32,vec2(1.));
    loam=mix(loam,pebbles*.79,shore*smoothstep(.165,.664,scat));
  }
}
#endif
`;
