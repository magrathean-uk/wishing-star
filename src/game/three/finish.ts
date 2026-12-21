import * as T from 'three';
import { Sunbeams, type Sunlight } from './sunbeams.ts';

// Three discovers uniforms lazily, even after a parallel shader compile.
// Settle one linked program per spare frame. Don't make WebGL block waiting
// on the driver, and ignore programs retired when the player changes area.
export function linkNext(r: T.WebGLRenderer, queue: T.WebGLProgram[]): boolean {
  const shader = queue.at(-1);
  if (!shader) return false;
  const gl = r.getContext();
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (!parallel || !shader.program || !r.info.programs?.includes(shader)) {
    queue.pop();
    return false;
  }
  if (!gl.getProgramParameter(shader.program as WebGLProgram, parallel.COMPLETION_STATUS_KHR)) return false;
  queue.pop();
  shader.getUniforms();
  return true;
}

// Render illumination in linear light until the very last step. A short,
// separable glow pass gives windows and sparks soft edges without bleeding
// into the text or touch controls, which are on a separate canvas.
const vertexShader = `
varying vec2 p;
void main(){p=position.xy*0.5+0.5;gl_Position=vec4(position.xy,0.,1.);}
`;
// A single sample per fragment in the world, followed by a short filter
// along high-contrast edges. A tablet can then smooth foliage as well as
// silhouettes without multisampling all the overlapping leaves. Text and
// controls are on their own canvas and never pass through this filter.
const smoothEdges = `
varying vec2 p;
uniform sampler2D sceneMap;
uniform vec2 stepUV;
uniform float sharpness;
float lightness(vec3 c) {
  float y=dot(c,vec3(.25,.65,.1));
  return sqrt(y/(.32+y));
}
void main(){
  vec3 centre=texture2D(sceneMap,p).rgb;
  vec2 u=stepUV*.62, v=vec2(u.x,-u.y);
  vec3 ne=texture2D(sceneMap,p+u).rgb, sw=texture2D(sceneMap,p-u).rgb;
  vec3 se=texture2D(sceneMap,p+v).rgb, nw=texture2D(sceneMap,p-v).rgb;
  float a=lightness(ne), b=lightness(sw), c=lightness(se), d=lightness(nw);
  float low=min(min(a,b),min(c,d)), high=max(max(a,b),max(c,d));
  float edge=smoothstep(.025,.092,high-low);
  vec3 source=centre;
  vec3 average=(ne+sw+se+nw)*.25;
  if(edge>0.){
    vec2 dir=vec2(a+d-b-c,d+b-a-c);
    float scale=min(abs(dir.x),abs(dir.y))+.035+.025*(a+b+c+d);
    vec2 offset=clamp(dir/scale,-3.,3.)*stepUV*.22;
    vec3 smoothColour=(texture2D(sceneMap,p+offset).rgb+texture2D(sceneMap,p-offset).rgb)*.5;
    centre=mix(centre,mix(smoothColour,average,.56),.96*edge);
  }
  // Restore fine texture before the browser enlarges this picture.
  // Reuse the same four taps, avoid hard silhouettes and keep each
  // channel inside the neighbourhood so snow and eyes have no halos.
  if(sharpness>0.){
    float middle=lightness(source);
    float contrast=max(middle,high)-min(middle,low);
    float gain=sharpness*smoothstep(.005,.04,contrast)*(1.-smoothstep(.12,.44,contrast));
    vec3 dark=min(source,min(min(ne,nw),min(se,sw)));
    vec3 bright=max(source,max(max(ne,nw),max(se,sw)));
    centre=clamp(centre+gain*(source-average),dark,bright);
  }
  gl_FragColor=vec4(centre,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// The snow stage has clean silhouettes and very little overdraw. Use
// hardware coverage there if both attachments share a sample count.
export function stageSamples(gl: WebGL2RenderingContext): number {
  const supported = (format: number): Int32Array | null =>
    gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES);
  const colour = supported(gl.RGBA16F);
  const depth = supported(gl.DEPTH_COMPONENT24);
  return [4, 2].find((n) => colour?.includes(n) && depth?.includes(n)) ?? 0;
}

export class TabletFinish {
  private readonly camera = new T.Camera();
  private readonly picture = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  private readonly stepUV = new T.Vector2();
  readonly sharpness = { value: 0 };
  private readonly quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: smoothEdges,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        sceneMap: { value: this.picture.texture },
        stepUV: { value: this.stepUV },
        sharpness: this.sharpness,
      },
    }),
  );

  constructor() {
    this.quad.frustumCulled = false;
  }
  /** A material compiled for the display cannot be reused in the linear target. */
  prepare(r: T.WebGLRenderer, models: T.Object3D, camera: T.Camera, scene: T.Scene) {
    const before = r.getRenderTarget();
    try {
      r.setRenderTarget(this.picture);
      r.compile(models, camera, scene);
    } finally {
      r.setRenderTarget(before);
    }
  }
  render(r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, samples = 0): void {
    const { width, height } = r.domElement;
    if (samples !== this.picture.samples) {
      // Reuse a single target, releasing multisample storage on exit.
      this.picture.dispose();
      this.picture.samples = samples;
    }
    this.picture.setSize(width, height);
    this.stepUV.set(1 / width, 1 / height);
    const before = r.getRenderTarget();
    // The direct path adds distant mist after tone mapping. In a linear
    // target the same density hides the colours of the far buildings.
    const fog = scene.fog instanceof T.Fog ? scene.fog : null;
    const near = fog?.near ?? 0;
    try {
      r.setRenderTarget(this.picture);
      if (fog) fog.near = near + (fog.far - near) * 0.15;
      r.render(scene, camera);
    } finally {
      if (fog) fog.near = near;
      r.setRenderTarget(before);
    }
    r.render(this.quad, this.camera);
  }
  dispose(): void {
    this.picture.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}

const blur = `
varying vec2 p;
uniform sampler2D sceneMap;
uniform vec2 stepUV;
uniform bool pick;
vec3 gather(vec2 uv) {
  vec3 c=texture2D(sceneMap,uv).rgb;
  return min(c,vec3(3.6))*smoothstep(0.59,1.35,max(c.r,max(c.g,c.b)));
}
void main(){
  // Four bilinear samples integrate the 4 by 4 footprint. A tiny light
  // then crosses pixel boundaries continuously, even at high zoom.
  if(pick) {
    vec2 b=vec2(stepUV.x,-stepUV.y);
    vec3 light=gather(p+stepUV)+gather(p-stepUV)+gather(p+b)+gather(p-b);
    gl_FragColor=vec4(.25*light,1.);
    return;
  }
  // Paired Gaussian weights, sampled between adjacent texels.
  vec3 c=texture2D(sceneMap,p).rgb*0.19648255;
  c+=(texture2D(sceneMap,p+stepUV*1.411765).rgb+texture2D(sceneMap,p-stepUV*1.411765).rgb)*.29690696;
  c+=(texture2D(sceneMap,p+stepUV*3.294118).rgb+texture2D(sceneMap,p-stepUV*3.294118).rgb)*.0944704;
  c+=(texture2D(sceneMap,p+stepUV*5.176471).rgb+texture2D(sceneMap,p-stepUV*5.176471).rgb)*.01038136;
  gl_FragColor=vec4(c,1.);
}
`;
const composite = `
varying vec2 p;
uniform sampler2D sceneMap;
uniform sampler2D glowMap;
uniform sampler2D rays;
uniform float haze;
uniform sampler2D sceneDepth;
uniform vec2 texel;
uniform float scale;
uniform float night;
uniform float motion;
uniform vec2 lens;
uniform float focus;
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
  // Close-up photos. Grow a small aperture disc with actual scene depth.
  // Reject in-focus silhouettes when sampling the background, especially
  // hair and branches at the edge of a face.
  if(focus>0.){
    float coc=smoothstep(.36,3.16,abs(z-focus))*smoothstep(121.,327.,scale);
    if(coc>.05){
      vec3 total=col;
      float sum=1.;
      mat2 spin=mat2(-.73737,-.67549,.67549,-.73737);
      vec2 pt=vec2(cos(t),sin(t));
      float radius=coc*min(11.,scale*.025);
      for(int i=0;i<26;i++){
        pt=spin*pt;
        vec2 q=p+pt*texel*radius*sqrt((float(i)+.5)/26.);
        float nz=heightAt(q);
        float w=1.-smoothstep(.46,1.6,z-nz);
        total+=w*texture2D(sceneMap,q).rgb;
        sum+=w;
      }
      col=total/sum;
    }
  }
  col*=1.-min(0.46,occ*0.094);
  vec3 shine=texture2D(glowMap,p).rgb;
  col+=shine*(0.23+night*0.18);
  if(haze>.001){
    vec2 d=texel*2.94;
    vec3 veil=texture2D(rays,p).rgb*.36+
        (texture2D(rays,p+d).rgb+texture2D(rays,p-d).rgb+
         texture2D(rays,p+vec2(-d.x,d.y)).rgb+texture2D(rays,p+vec2(d.x,-d.y)).rgb)*.16;
    col+=veil*haze;
  }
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
  private readonly shafts = new Sunbeams();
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
  private readonly focus = { value: 0 };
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
        glowMap: { value: this.a.texture },
        rays: this.shafts.map,
        haze: this.shafts.strength,
        sceneDepth: { value: this.picture.depthTexture },
        texel: this.texel,
        scale: this.scale,
        lens: this.lens,
        focus: this.focus,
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
    sky?: Sunlight,
    focus = 0,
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
    this.focus.value = focus;
    this.night.value = night;
    this.motion.value = reduced ? 0 : 1;
    r.setRenderTarget(this.picture);
    r.render(scene, camera);
    this.shafts.render(r, this.picture, this.screen, this.camera, camera, sky);
    this.pick.value = true;
    this.screen.material = this.blur;
    this.source.value = this.picture.texture;
    this.stepUV.value.copy(this.texel.value);
    r.setRenderTarget(this.a);
    r.render(this.screen, this.camera);
    this.pick.value = false;
    this.source.value = this.a.texture;
    this.stepUV.value.set(1 / this.a.width, 0);
    r.setRenderTarget(this.b);
    r.render(this.screen, this.camera);
    this.source.value = this.b.texture;
    this.stepUV.value.set(0, 1 / this.a.height);
    r.setRenderTarget(this.a);
    r.render(this.screen, this.camera);
    this.screen.material = this.blend;
    r.setRenderTarget(null);
    r.render(this.screen, this.camera);
  }
  dispose(): void {
    this.shafts.dispose();
    this.picture.dispose();
    this.a.dispose();
    this.b.dispose();
    this.blur.dispose();
    this.blend.dispose();
    this.screen.geometry.dispose();
  }
}
