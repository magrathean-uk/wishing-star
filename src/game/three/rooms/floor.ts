import * as T from 'three';
import type { Floor } from './finishes.ts';

export function floorColours(floor: Floor) {
  const boards = floor.style === 'boards';
  return {
    indoorA: { value: new T.Color(boards ? floor.stain : floor.light) },
    indoorB: { value: new T.Color(boards ? 0 : floor.dark) },
    inlay: { value: new T.Color(boards ? 0 : floor.inset) },
    cellSize: { value: boards ? 1 : floor.size },
    pattern: { value: boards ? 0 : floor.style === 'squares' ? 1 : floor.style === 'diamonds' ? 2 : 3 },
  };
}

// The pattern is anchored to the world so it meets across terrain chunks.
// Use the oak scan for the grain and the worn surface of the ceramic glaze.
export const flooring = `
#ifdef ROOM_FLOOR
uniform vec3 indoorA;
uniform vec3 indoorB;
uniform vec3 inlay;
uniform float cellSize;
uniform float pattern;
vec3 roomFloor(vec2 p,vec3 oak,float fine) {
  if(pattern<.5) {
    float grain=dot(oak,vec3(.35,.5,.15));
    return indoorA*(.13+grain*2.07)+oak*.034;
  }
  vec2 q=p/cellSize;
  if(pattern==2.)q=mat2(.707107,-.707107,.707107,.707107)*q;
  float aa=min(.098,max(.004,length(fwidth(q))*.39));
  vec2 k=floor(q);
  vec2 cell=abs(fract(q)-.5);
  float cut=cell.x+cell.y;
  float corner=pattern>2.5?.793:.951;
  float reach=max(max(cell.x,cell.y),.5+.707107*(cut-corner));
  float joint=1.-smoothstep(.480-aa,.493+aa,reach);
  float gem=smoothstep(corner+.012-aa,corner+.028+aa,cut);
  float edge=(1.-smoothstep(.450-aa,.49+aa,reach))*joint;
  vec3 tile=mix(indoorA,indoorB,mod(k.x+k.y,2.));
  tile*=.89+.175*hashLand(k)+.13*(fine-.5);
  tile*=1.+(joint-edge)*.154;
  vec3 result=mix((indoorA+indoorB)*.174,tile,joint);
  return mix(result,inlay,gem);
}
#endif
`;
