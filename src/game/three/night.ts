// Winter sky and local weather for the title. All flakes and fireflies live
// in world space, so the lens moves between them during the camera push.
import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { noise } from './land.ts';
import { Sculpture } from './sculpt.ts';

export function evening(snow: boolean): T.Mesh<T.SphereGeometry, T.ShaderMaterial> {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { time: { value: 0 }, winter: { value: snow ? 1 : 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float time;
      uniform float winter;
      float hash(vec2 p){
        vec3 m=fract(vec3(p.xyx)*vec3(.103,.109,.138));
        m+=dot(m,m.yzx+33.33);return fract((m.x+m.y)*m.z);
      }
      float blanket(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      float glints(vec2 p,float size) {
        vec2 cell=floor(p);
        float phase=hash(cell);
        vec2 mid=fract(p)-.12-.76*vec2(hash(cell+64.),hash(cell+89.));
        float r=length(mid);
        float core=1.-smoothstep(.0,size*phase,r);
        float pulse=.79+.21*sin(46.1*phase+time*(.77+phase));
        return (core+0.25*exp(-r*r*160.))*step(.65,phase)*pulse;
      }
      void main(){
        vec3 d=normalize(vDir);
        vec2 q=d.xy/max(.1,-d.z);
        float cloud=blanket(q*8. + time*vec2(.002,-.00012))*.52 + blanket(q*17.)*.28+blanket(q*43.)*.2;
        vec3 horizon=mix(vec3(.43,.175,.116),vec3(.18,.206,.366),winter);
        vec3 blue=mix(vec3(.05,.037,.133),vec3(.026,.062,.159),winter);
        vec3 sky=mix(horizon,blue,smoothstep(-.07,.12,q.y));
        sky=mix(sky,vec3(.004,.009,.037),smoothstep(.04,.3,q.y));
        sky*=.64+cloud*.66;
        float stream=0.23+sin(q.x*6.7+time*.065)*.044+sin(q.x*18.)*.012;
        float silk=exp(-abs(q.y-stream)*19.)*smoothstep(.28,.76,cloud)*winter;
        sky+=vec3(.017,.19,.18)*silk;
        sky+=vec3(.63,.76,1.)*(glints(q*49.,.042)+.42*glints(q*133.,.077))*smoothstep(.04,.15,q.y);
        float dist=distance(q,vec2(.312,.19));
        sky+=vec3(1.,.88,.58)*(.036/(.014+dist*8.)+.53*exp(-dist*24.)+2.5*(1.-smoothstep(.021,.0215,dist)));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new T.Mesh(new T.SphereGeometry(118, 32, 18), mat);
  sky.renderOrder = -8;
  return sky;
}

/** Fine snow drifts and crossing paths with the same material as the island. */
export function meadow(texture: T.Texture, winter: boolean): T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial> {
  const geo = new T.PlaneGeometry(46, 49, 190, 196).rotateX(-Math.PI / 2).translate(0, 0, -14);
  const vertices = geo.getAttribute('position');
  const colours: number[] = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i);
    const c = noise(x * 0.44, z * 0.44, 706);
    const d = noise(x * 1.44, z * 1.44, 1273);
    const lift =
      0.07 * c +
      0.036 * d -
      0.065 +
      (noise(x * 0.275, z * 0.275, 12) - 0.2) *
        Math.max(0, Math.min(Math.abs(x) * 0.085 - 0.29, 1.6), -z * 0.17 - 0.91);
    vertices.setY(i, lift);
    const tone = 0.77 + c * 0.26 + d * 0.1;
    colours.push(tone, tone, tone);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ map: texture, roughness: 0.99, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 lawn;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlawn=position.xz;');
    shader.fragmentShader =
      'varying vec2 lawn;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 grass=lawn*.241;
      vec2 dirt=lawn*.293;
      vec2 p=1.-abs(2.*fract(grass*.5)-1.);
      vec2 q=1.-abs(2.*fract(dirt*.5)-1.);
      vec3 meadow=textureGrad(map,vec2(${winter ? '0.504' : '0.004'})+p*.492,dFdx(grass)*.492,dFdy(grass)*.492).rgb;
      vec3 lane=textureGrad(map,vec2(.505,.005)+q*.49,dFdx(dirt)*.49,dFdy(dirt)*.49).rgb;
      float curl=sin(.76*lawn.y+1.5)*.497+cos(1.9*lawn.y)*.113;
      float band=abs(lawn.x-1.98-curl);
      float path=1.-smoothstep(.37,1.19,band+(lane.r-.2)*.97);
      diffuseColor.rgb*=mix(meadow,lane,(${winter ? '0.52' : '0.97'})*path);
    `,
      );
  };
  m.customProgramCacheKey = () => (winter ? 'frost' : 'grass');
  const mesh = new T.Mesh(geo, m);
  mesh.receiveShadow = true;
  return mesh;
}

export function mountains(): Sculpture {
  const m = new Sculpture();
  for (let layer = 0; layer < 2; layer++)
    for (let i = -17; i <= 17; i++) {
      const x = i * 2.31;
      const z = -32 + layer * 10 + Math.sin(i * 2.28) * 3.77;
      const y = 4 + hash2(i, layer, 9) * 6.4 - layer * 2;
      const width = 5.2 + hash2(i, layer, 10) * 5.21;
      const colour = layer ? 0x22334a : 0x4e5b7d;
      m.point(colour, x, -0.38, z, width, y * 2.08).rotation.z = Math.sin(i) * 0.23;
    }
  return m;
}
export function flurries(snow: boolean): T.Points<T.BufferGeometry, T.ShaderMaterial> {
  const geo = new T.BufferGeometry();
  const seeds = [];
  for (let i = 0; i < (snow ? 1240 : 196); i++) seeds.push(hash2(i, 14, 1), hash2(i, 24, 11), hash2(i, 42, 16));
  geo.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: snow ? T.NormalBlending : T.AdditiveBlending,
    uniforms: { time: { value: 0 }, winter: { value: snow ? 1 : 0 }, size: { value: 1 } },
    vertexShader: `
      uniform float time;
      uniform float winter;
      uniform float size;
      varying float opacity;
      void main(){
        float f=position.x*978.3+position.z*123.6;
        float t=time*(.35+.65*fract(f))+f;
        float x=mix(-8.,8.,position.x)+.65*sin(t*1.4)+.27*cos(t*1.7);
        float y=mix(.18+position.y*3.74+sin(t*1.86)*.37,fract(position.y-t*.131)*7.2-.21,winter);
        float z=mix(-8.,8.24,position.z)+.28*sin(t*1.2);
        vec4 v=modelViewMatrix*vec4(x,y,z,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(size*(2.+fract(f)*3.)*10./-v.z,1.,16.);
        opacity=(.39+.56*fract(f))*mix(.42+.58*sin(t*2.2),.8,winter);
      }
    `,
    fragmentShader: `
      varying float opacity;
      uniform float winter;
      void main(){
        float r=length(gl_PointCoord-.5);
        float alpha=(1.-smoothstep(.03,.48,r))*opacity;
        gl_FragColor=vec4(mix(vec3(3.,1.29,.26),vec3(.68,.795,1.),winter),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const cloud = new T.Points(geo, mat);
  cloud.frustumCulled = false;
  return cloud;
}
