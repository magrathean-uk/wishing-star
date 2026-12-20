// A dark wet margin, reflected sky and tiny expanding rain rings drawn in
// world space. The marked jump window is independent of the irregular bank.
import * as T from 'three';
export function wetSurface() {
  return new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      reflectedMap: { value: null },
      reflectionMatrix: { value: new T.Matrix4() },
      strength: { value: 0 },
    },
    vertexShader: `
      varying vec2 spot;
      varying vec2 world;
      void main(){
        spot=position.xy;
        vec4 v=modelMatrix*vec4(position,1.);
        world=v.xz;
        gl_Position=projectionMatrix*viewMatrix*v;
      }
    `,
    fragmentShader: `
      varying vec2 spot;
      varying vec2 world;
      uniform float time;
      uniform float strength;
      uniform mat4 reflectionMatrix;
      uniform sampler2D reflectedMap;
      vec2 hash(vec2 p){
        return fract(sin(vec2(dot(p,vec2(117.39,207.92)),dot(p,vec2(348.629,123.59))))*27211.1793);
      }
      float ring(vec2 p,float t){
        vec2 seed=hash(floor(p));
        float k=fract(t+seed.x);
        float d=distance(fract(p),.36+.28*seed);
        return cos((d-k*.26)*155.)*(1.-smoothstep(.009,.026,abs(d-k*.26)))*(1.-k);
      }
      void main(){
        vec2 p=world;
        float edge=length(spot)+.053*cos(10.*p.x+7.*p.y)+.019*sin(22.*p.y-p.x)-.021*cos(p.y*34.+p.x*4.);
        if(edge>1.)discard;
        float drops=ring(p*1.85,time*1.05)+ring(p*2.2+.678,time*.87);
        float wave=sin(14.*p.y+sin(1.7*time+p.x*3.))*cos(5.*p.x-1.6*time);
        float shimmer=sin(26.*p.y+2.*wave+.68*time)*cos(2.7*p.x+wave+time);
        vec3 bank=vec3(.125,.071,.033);
        vec3 shallow=vec3(.057,.216,.27);
        vec3 sky=vec3(.482,.762,.83);
        float reflected=clamp(.57-spot.y*.58+.09*wave+.26*shimmer,0.,1.);
        vec3 water=mix(shallow,sky,reflected*.69);
        if (strength>0.){
          vec4 pos=reflectionMatrix*vec4(world.x,.012,world.y,1.);
          vec2 uv=.5+.5*pos.xy/pos.w+vec2(.0016*shimmer,.0018*wave+.0012*shimmer+.01*drops);
          vec3 light=texture2D(reflectedMap,uv).rgb;
          water=mix(water,light,strength)+vec3(.028,.053,.075)*reflected;
        }
        water+=max(0.,drops)*.62;
        water+=vec3(1.3,1.19,.73)*smoothstep(.87,1.,shimmer)*.85;
        water+=.47*smoothstep(.901,.93,edge);
        gl_FragColor=vec4(mix(water,bank,smoothstep(.911,.967,edge)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
