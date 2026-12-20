import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { WATER } from './land.ts';

// The mesh parameter below the ledge is elapsed time in free fall. Layers
// of aerated water have different speeds and depths so the streams separate.
const froth = `
float hashFalls(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.0973,.1099));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float froth(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hashFalls(i),hashFalls(i+vec2(1.,0.)),f.x),
             mix(hashFalls(i+vec2(0.,1.)),hashFalls(i+1.),f.x),f.y);
}
`;

export function cascadeSurface(age: { value: number }) {
  const m = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.296,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  m.forceSinglePass = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.epoch = age;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float epoch; varying vec2 fallUV;')
      .replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      fallUV=uv;
      float drift=uv.y*18.-epoch*12.;
      float curl=sin(uv.x*83.+uv.y*7.)*.044+sin(drift+uv.x*29.)*.037+sin(drift*1.87+uv.x*53.)*.017;
      transformed.z+=curl;
      transformed.y+=curl*(1.-smoothstep(.14,.39,uv.y))*.73;
      transformed.x+=.025*sin(drift*.51+uv.x*71.)*uv.y;
    `,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `
      #include <common>
      uniform float epoch;
      varying vec2 fallUV;
      ${froth}
    `,
      )
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 q=fallUV;
      float x=q.x;
      float timeFall=q.y-epoch*.86;
      float breakup=smoothstep(.21,.76,q.y);
      float spout=froth(vec2(x*14.6,q.y*1.537));
      float warp=froth(vec2(x*13.2,timeFall*9.5));
      x+=(warp-.5)*(.025+.041*breakup);
      float ribbon=froth(vec2(x*37.,q.y*2.6-epoch*2.48));
      float threads=froth(vec2(x*119.+ribbon*2.4,timeFall*13.));
      float foam=froth(vec2(x*28.,timeFall*23.)+threads*1.26);
      float grain=froth(vec2(x*157.,timeFall*58.)+warp*2.37);
      float aeration=foam*.48+threads*.31+grain*.21;
      float bubbles=froth(vec2(x*237.,timeFall*122.)+foam*.841+warp*.37);
      aeration=mix(aeration,bubbles,.36*breakup);
      float cloud=smoothstep(.47,.77,aeration)*(.27+.73*breakup);
      float white=clamp(.23*spout+.31*ribbon+.26*threads+.12*warp+.34*cloud+.12*breakup,0.,1.);
      float bright=smoothstep(.63,.799,white+grain*.123);
      float edge=smoothstep(.012,.112,min(x,1.-x)+.082*(warp-.44));
      float wash=smoothstep(.52,.801,q.y);
      float sheet=smoothstep(.246,.65,.52*spout+.24*threads+.24*foam);
      float brim=smoothstep(.0,.12,q.y)*(1.-smoothstep(.268,.381,q.y));
      diffuseColor.rgb=mix(vec3(.016,.132,.187),vec3(.65,.9,.98),
                           clamp(white*.93+bright*.14+.14*wash,0.,1.));
      diffuseColor.rgb+=vec3(.224,.243,.29)*bright;
      diffuseColor.rgb*=.812+grain*.23+.52*(bubbles-.35)*breakup;
      diffuseColor.a=edge*min(1.,.88+.18*sheet+wash*.11+brim*.19);
      diffuseColor.a*=1.-smoothstep(.742,.973,q.y+.098*(foam-.5));
    `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3((threads-.5)*.34,(foam-.5)*.21,(ribbon-.5)*.23));
    `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.27,.38,.44)*(.074+bright*.31+wash*.071);
    `,
      );
  };
  return m;
}

// Small overlapping veils disperse from the impact line into the gorge.
export class Drift {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  constructor(age: { value: number }) {
    const source = new T.PlaneGeometry(1, 1);
    const geo = new T.InstancedBufferGeometry();
    geo.setIndex(source.index);
    geo.setAttribute('position', source.getAttribute('position'));
    geo.setAttribute('uv', source.getAttribute('uv'));
    geo.instanceCount = 32;
    const path = new T.InstancedBufferAttribute(new Float32Array(geo.instanceCount * 4), 4);
    for (let i = 0; i < geo.instanceCount; i++) {
      path.setXYZW(i, (hash2(i, 155) - 0.5) * 3.64, hash2(i, 98), hash2(i, 7), hash2(i, 386));
    }
    geo.setAttribute('path', path);
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { epoch: age },
      vertexShader: `
        attribute vec4 path;
        uniform float epoch;
        varying vec2 p;
        varying float opacity;
        varying float seed;
        void main(){
          float t=fract(epoch*(.39+.43*path.w)+path.z);
          vec3 centre=vec3(path.x+sin(path.y*70.)*t*.59,${WATER}+.136+t*(.38+path.y*.85),2.397+t*(.91+path.w));
          vec4 mv=modelViewMatrix*vec4(centre,1.);
          mv.xy+=position.xy*vec2(1.27,.87)*(.56+t*1.53+path.y*.39);
          seed=path.z*31.;
          p=uv*2.-1.;
          opacity=sin(t*3.1415926)*.236;
          gl_Position=projectionMatrix*mv;
        }
      `,
      fragmentShader: `
        uniform float epoch;
        varying vec2 p;
        varying float opacity;
        varying float seed;
        ${froth}
        void main(){
          vec2 coord=p*2.65+vec2(seed,seed-epoch*.47);
          float f=froth(coord)*.71+froth(coord*3.14)*.29;
          float a=opacity*(1.-smoothstep(.01,1.,length(p)))*(.25+f*1.37);
          gl_FragColor=vec4(.73,.86,1.,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new T.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.name = 'Veils of spray';
  }
  dispose() {
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}
