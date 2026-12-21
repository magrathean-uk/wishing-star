// A distant island skyline anchored to the camera's world direction. Draw
// only blank sky pixels, with no textures, extra lights or reflection pass.
import * as T from 'three';

export class Horizon {
  private readonly weather = new T.Vector2();
  private readonly colour = new T.Color();
  private readonly material = new T.ShaderMaterial({
    depthWrite: false,
    uniforms: { weather: { value: this.weather }, horizon: { value: this.colour } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        vec2 p=position.xy;
        ray=vec3(p.x/projectionMatrix[0][0],p.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
        gl_Position=vec4(p,1.,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec2 weather;
      uniform vec3 horizon;
      float fleck(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float puff(vec2 p){
        vec2 a=floor(p), b=fract(p);
        b=b*b*(3.-2.*b);
        return mix(mix(fleck(a),fleck(a+vec2(1,0)),b.x),
                   mix(fleck(a+vec2(0,1)),fleck(a+vec2(1)),b.x),b.y);
      }
      void main(){
        vec3 dir=normalize(ray);
        float dark=weather.x, rain=weather.y;
        float gold=1.-abs(2.*dark-1.);
        vec3 sky=mix(vec3(.145,.48,.96),vec3(.014,.026,.095),dark);
        sky=mix(sky,vec3(.19,.29,.42)*(1.-.79*dark),rain*.81);
        float y=max(0.,dir.y);
        vec3 c=mix(horizon,sky,smoothstep(-.038,.39,y));
        vec3 sun=normalize(vec3(-.66,.28,-.69));
        float light=clamp(dot(dir,sun),0.,1.);
        c+=vec3(1.,.73,.44)*pow(light,19.)*(.46+.33*gold)*(1.-rain)*(1.-dark);
        c+=vec3(1.,.56,.29)*gold*(1.-smoothstep(.03,.2,y))*.32;
        vec2 winds=dir.xz/max(.06,y+.12);
        float cloud=.65*puff(winds*1.9)+.24*puff(winds*4.1)+.11*puff(winds*8.2);
        c=mix(c,mix(vec3(1.,.96,.88),vec3(.082,.10,.18),dark),smoothstep(.44,.78,cloud)*.78*smoothstep(.01,.14,y));
        vec2 stars=dir.xz/(y+1.)*187.;
        float twinkle=step(.982,fleck(floor(stars)))*(1.-smoothstep(.02,.195,length(fract(stars)-.5)));
        c+=vec3(1.,.88,.68)*twinkle*dark*smoothstep(.045,.15,y)*(1.-rain);
        // Overlapping blue hills, lit on the west edge. Both noise fields
        // are periodic in yaw and meet the mist at the waterline.
        vec2 shore=normalize(dir.xz+vec2(.0001));
        float ridge=.017+.114*puff(shore*5.)+.032*puff(shore*17.)+.006*puff(shore*73.);
        float hill=.011+.068*puff(shore*8.+32.)+.021*puff(shore*21.)+.011*puff(shore*140.);
        vec3 rock=horizon*vec3(.48,.59,.71);
        c=mix(c,rock,.41*(1.-smoothstep(ridge-.003,ridge,y)));
        c=mix(c,rock,.58*(1.-smoothstep(hill-.003,hill,y)));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        // In the direct pass Three applies fog after tone mapping. Use
        // the same colour at the skyline so fully fogged roofs disappear.
        gl_FragColor.rgb=mix(horizon,gl_FragColor.rgb,smoothstep(.0,.057,y));
        #include <colorspace_fragment>
      }`,
  });
  readonly mesh = new T.Mesh(new T.PlaneGeometry(2, 2), this.material);
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.mesh.visible = false;
  }
  update(visible: boolean, sky: T.Color, night: number, rain: number) {
    this.mesh.visible = visible;
    this.colour.copy(sky);
    this.weather.set(night, rain);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
