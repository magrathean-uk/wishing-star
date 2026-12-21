import * as T from 'three';

export interface Sunlight {
  sun: T.DirectionalLight;
  level: number;
  haze: number;
  rain: number;
  breeze: number;
}

// Single scattering. Sample the same light-space depths that shade the
// ground, from the first opaque surface towards the viewer. A gap in the
// canopy can illuminate the air even where it never lights the ground.
const volume = `
varying vec2 p;
uniform sampler2D sourceDepth;
uniform highp sampler2DShadow occluders;
uniform mat4 worldFromClip;
uniform mat4 lightFromWorld;
uniform vec3 toEye;
uniform vec2 lean;
uniform float breeze;
uniform float wet;
uniform float gold;

float grain(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1334,.1274,.1313));
  q+=dot(q,q.yxz+32.25);
  return fract((q.x+q.y)*q.z);
}
float noiseAt(vec2 p) {
  vec2 f=fract(p), i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
             mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
}
void main(){
  float depth=texture2D(sourceDepth,p).x;
  vec3 start=(worldFromClip*vec4(p*2.-1.,depth*2.-1.,1.)).xyz;
  if(depth>.99999 || start.y>7.5){ gl_FragColor=vec4(0.); return; }
  start+=toEye*max(0.,-.18-start.y)/toEye.y;
  const int samples=14;
  vec3 stepWorld=toEye*min(9.4,(7.51-start.y)/toEye.y)/float(samples);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
  vec3 pos=start+stepWorld*jitter;
  vec3 light=(lightFromWorld*vec4(pos,1.)).xyz;
  vec3 delta=mat3(lightFromWorld)*stepWorld;
  float sum=0.;
  float density=exp2(-.36*pos.y);
  float falloff=exp2(-.36*stepWorld.y);
  for(int i=0;i<samples;i++){
    float lit=texture(occluders,vec3(light.xy,light.z-.00034));
    float fade=smoothstep(0.,.082,min(min(light.x,light.y),min(1.-light.x,1.-light.y)));
    // A broken layer of higher branches. Project along the sun, so
    // shadows and highlights stay anchored as the camera moves.
    vec2 patchUV=pos.xz-pos.y*lean+vec2(breeze*.042,breeze*.018);
    float canopy=noiseAt(patchUV*.375)*.65+noiseAt(patchUV*.987)*.35;
    float opening=smoothstep(.618,.824,canopy);
    float veil=(.008+opening*opening)*density;
    sum+=veil*lit*fade;
    light+=delta;
    pos+=stepWorld;
    density*=falloff;
  }
  float rays=sum*length(stepWorld)*.049;
  rays*=.36+.64*smoothstep(.05,.225,length((p-.5)*vec2(1.6,1.)));
  vec3 tint=mix(vec3(1.,.931,.713),vec3(1.,.698,.356),gold);
  tint=mix(tint,vec3(.633,.808,1.),wet);
  gl_FragColor=vec4(tint*rays,1.);
}
`;

export class Sunbeams {
  private readonly target = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: T.HalfFloatType });
  readonly map = { value: this.target.texture };
  readonly strength = { value: 0 };
  private readonly uniform = {
    sourceDepth: { value: null as T.Texture | null },
    occluders: { value: null as T.Texture | null },
    worldFromClip: { value: new T.Matrix4() },
    lightFromWorld: { value: new T.Matrix4() },
    toEye: { value: new T.Vector3() },
    lean: { value: new T.Vector2() },
    wet: { value: 0 },
    gold: { value: 0 },
    breeze: { value: 0 },
  };
  private readonly material = new T.ShaderMaterial({
    uniforms: this.uniform,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 p;void main(){p=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: volume,
  });
  render(
    r: T.WebGLRenderer,
    picture: T.WebGLRenderTarget,
    screen: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>,
    quad: T.OrthographicCamera,
    camera: T.Camera,
    sky?: Sunlight,
  ): void {
    this.strength.value = 0;
    const shadow = sky?.sun.shadow.map?.depthTexture;
    if (!sky || sky.haze < 0.015 || !shadow?.compareFunction) return;
    const u = this.uniform;
    this.target.setSize(Math.ceil(picture.width / 3), Math.ceil(picture.height / 3));
    u.sourceDepth.value = picture.depthTexture;
    u.occluders.value = shadow;
    u.worldFromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.lightFromWorld.value.copy(sky.sun.shadow.matrix);
    u.toEye.value.setFromMatrixColumn(camera.matrixWorld, 2).normalize();
    const {
      position: s,
      target: { position: centre },
    } = sky.sun;
    u.lean.value.set((s.x - centre.x) / s.y, (s.z - centre.z) / s.y);
    u.wet.value = sky.rain * 0.688;
    u.gold.value = 1 - Math.abs(sky.level * 2 - 1);
    u.breeze.value = sky.breeze;
    this.strength.value = sky.haze;
    screen.material = this.material;
    r.setRenderTarget(this.target);
    r.render(screen, quad);
  }
  dispose() {
    this.material.dispose();
    this.target.dispose();
  }
}
