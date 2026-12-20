import * as T from 'three';

// Render illumination in linear light until the very last step. A short,
// separable glow pass gives windows and sparks soft edges without bleeding
// into the text or touch controls, which are on a separate canvas.
const vertexShader = `
varying vec2 p;
void main(){p=position.xy*0.5+0.5;gl_Position=vec4(position.xy,0.,1.);}
`;
const blur = `
varying vec2 p;
uniform sampler2D sceneMap;
uniform vec2 stepUV;
uniform bool pick;
vec3 gather(vec2 uv) {
  vec3 c=texture2D(sceneMap,uv).rgb;
  if(!pick)return c;
  return min(c,vec3(3.6))*smoothstep(0.59,1.35,max(c.r,max(c.g,c.b)));
}
void main(){
  vec3 c=gather(p)*0.227027;
  c+=(gather(p+stepUV*1.384615)+gather(p-stepUV*1.384615))*0.316216;
  c+=(gather(p+stepUV*3.230769)+gather(p-stepUV*3.230769))*0.070270;
  gl_FragColor=vec4(c,1.);
}
`;
const composite = `
varying vec2 p;
uniform sampler2D sceneMap;
uniform sampler2D glowMap;
uniform sampler2D sceneDepth;
uniform vec2 texel;
uniform float scale;
uniform float night;
uniform float motion;
uniform vec2 lens;
float heightAt(vec2 uv) {
  float d=texture2D(sceneDepth,uv).r;
  return lens.x>0. ? lens.x*lens.y/(lens.y+d*(lens.x-lens.y)) : d*lens.y;
}
// Orthographic depth is linear. Sampling opposite sides cancels out a
// continuous slope, while a nearby wall shades the floor at its foot.
float occlusion(vec2 d,float radius,float centre) {
  float unit=lens.x>0.?scale/max(centre,0.1):scale;
  vec2 delta=d*texel*(radius*unit);
  float a=centre-heightAt(p+delta), b=centre-heightAt(p-delta);
  float cut=radius*3.5+0.05;
  a*=1.-smoothstep(cut*0.54,cut,abs(a));
  b*=1.-smoothstep(cut*0.54,cut,abs(b));
  return smoothstep(0.012+radius*0.22,radius*1.75,a+b);
}
void main(){
  float z=heightAt(p);
  float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.06711,0.00583))));
  float t=seed*3.141592;
  vec2 d=vec2(cos(t),sin(t));
  mat2 r=mat2(0.36235,0.93204,-0.93204,0.36235);
  float occ=0.;
  for(int i=0;i<7;i++){
    float k=(float(i)+0.5+0.47*seed)/7.;
    occ+=occlusion(d,0.021+k*k*0.56,z);
    d=r*d;
  }
  vec2 screen=p-vec2(0.5);
  float edge=dot(screen,screen);
  float away=smoothstep(0.275,0.56,abs(screen.y))*motion;
  if(lens.x>0.)away= z>lens.y*.97?0.:max(away,0.84*smoothstep(13.,22.,z));
  vec3 col=texture2D(sceneMap,p).rgb;
  if(away>0.02){
    vec2 b=texel*away*1.48;
    vec3 soft=(texture2D(sceneMap,p+b).rgb+texture2D(sceneMap,p-b).rgb+
               texture2D(sceneMap,p+vec2(-b.x,b.y)).rgb+texture2D(sceneMap,p+vec2(b.x,-b.y)).rgb+
               texture2D(sceneMap,p+vec2(b.x,0.)).rgb+texture2D(sceneMap,p-vec2(b.x,0.)).rgb+
               texture2D(sceneMap,p+vec2(0.,b.y)).rgb+texture2D(sceneMap,p-vec2(0.,b.y)).rgb+2.*col)*0.1;
    col=mix(col,soft,min(.98,away*0.95));
  }
  col*=1.-min(0.46,occ*0.094);
  vec3 shine=texture2D(glowMap,p).rgb;
  col+=shine*(0.23+night*0.18);
  float light=dot(col,vec3(0.228,0.695,0.077));
  vec3 lift=vec3(0.0019,0.0034,0.0052)*(1.-smoothstep(0.,0.27,light));
  col=mix(col,vec3(light),-0.075)+lift*(1.-night*0.42);
  col*=1.-smoothstep(0.056,0.49,edge)*0.34;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(seed-0.5)*0.003;
}
`;

export class Finish {
  private readonly picture: T.WebGLRenderTarget;
  private readonly a: T.WebGLRenderTarget;
  private readonly b: T.WebGLRenderTarget;
  private readonly blur: T.ShaderMaterial;
  private readonly blend: T.ShaderMaterial;
  private readonly screen: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly stepUV = { value: new T.Vector2() };
  private readonly texel = { value: new T.Vector2() };
  private readonly lens = { value: new T.Vector2(0, 129.7) };
  private readonly scale = { value: 1 };
  private readonly night = { value: 0 };
  private readonly motion = { value: 1 };
  private readonly source: { value: T.Texture };
  private readonly pick = { value: false };
  constructor(samples: number) {
    this.picture = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthTexture: new T.DepthTexture(1, 1),
      samples,
      stencilBuffer: false,
    });
    this.a = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
    this.b = this.a.clone();
    this.source = { value: this.picture.texture };
    this.blur = new T.ShaderMaterial({
      vertexShader,
      fragmentShader: blur,
      depthWrite: false,
      depthTest: false,
      uniforms: { sceneMap: this.source, stepUV: this.stepUV, pick: this.pick },
    });
    this.blend = new T.ShaderMaterial({
      vertexShader,
      fragmentShader: composite,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        sceneMap: { value: this.picture.texture },
        glowMap: { value: this.b.texture },
        sceneDepth: { value: this.picture.depthTexture },
        texel: this.texel,
        scale: this.scale,
        lens: this.lens,
        night: this.night,
        motion: this.motion,
      },
    });
    this.screen = new T.Mesh(new T.PlaneGeometry(2, 2), this.blur);
    this.screen.frustumCulled = false;
  }
  render(
    r: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.OrthographicCamera | T.PerspectiveCamera,
    night: number,
    reduced: boolean,
  ): void {
    const { width: w, height: h } = r.domElement;
    if (w !== this.picture.width || h !== this.picture.height) {
      this.picture.setSize(w, h);
      this.a.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      this.b.setSize(this.a.width, this.a.height);
      this.texel.value.set(1 / w, 1 / h);
    }
    if (camera instanceof T.PerspectiveCamera) {
      this.lens.value.set(camera.near, camera.far);
      this.scale.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
    } else {
      this.lens.value.set(0, camera.far - camera.near);
      this.scale.value = w / (camera.right - camera.left);
    }
    this.night.value = night;
    this.motion.value = reduced ? 0 : 1;
    r.setRenderTarget(this.picture);
    r.render(scene, camera);
    this.pick.value = true;
    this.screen.material = this.blur;
    this.source.value = this.picture.texture;
    this.stepUV.value.set(1.55 / this.a.width, 0);
    r.setRenderTarget(this.a);
    r.render(this.screen, this.camera);
    this.pick.value = false;
    this.source.value = this.a.texture;
    this.stepUV.value.set(0, 1.55 / this.a.height);
    r.setRenderTarget(this.b);
    r.render(this.screen, this.camera);
    this.screen.material = this.blend;
    r.setRenderTarget(null);
    r.render(this.screen, this.camera);
  }
  dispose(): void {
    this.picture.dispose();
    this.a.dispose();
    this.b.dispose();
    this.blur.dispose();
    this.blend.dispose();
    this.screen.geometry.dispose();
  }
}
