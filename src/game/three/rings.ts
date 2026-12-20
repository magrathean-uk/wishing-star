// A single transparent pass for all ground-level cues. World units are
// tiles. The outer rim of a danger circle is the radius tested by the rules.
import * as T from 'three';

const CAPACITY = 192;
const vertexShader = `
  attribute vec4 params;
  varying vec4 settings;
  varying vec3 tint;
  varying vec2 point;
  void main() {
    tint=instanceColor;
    settings=params;
    point=position.xy;
    vec4 p=instanceMatrix*vec4(position.x,0.,position.y,1.);
    gl_Position=projectionMatrix*modelViewMatrix*p;
  }`;
const fragmentShader = `
  uniform bool hideMarks;
  varying vec4 settings;
  varying vec3 tint;
  varying vec2 point;
  void main() {
    float r=length(point);
    if(settings.w< -3.5){
      float contact=exp(-r*r*3.68)+0.34*exp(-r*r*21.);
      gl_FragColor=vec4(tint,settings.y*contact);
      return;
    }
    if(hideMarks)discard;
    float width=settings.x;
    float opacity=settings.y;
    float fill=settings.z;
    float kind=settings.w;
    float edge=max(.002,fwidth(r));
    float d=(1.-r)/width;
    float ring=smoothstep(-edge,edge,1.-r)*(1.-smoothstep(.56,1.,d));
    float a=atan(point.y,point.x+.000001);
    float sheen=pow(max(0.,cos(a*4.)),18.);
    float embers=0.;
    if(kind>1.5) { // Shock front
      ring+=.62*exp(-abs(d-1.62)*4.)+.45*exp(-abs(d-2.4)*7.);
      embers=2.6*pow(max(0.,cos(a*34.+sin(a*9.))),16.)*exp(-abs(d-1.)*1.7);
    } else if(kind>.5) { // Warning
      float chevron=fract(a*2.54648+.5);
      float tooth=1.-smoothstep(0.,.15,abs(chevron-.5)+abs(d-1.6)*.13);
      ring+=max(tooth,.8*exp(-abs(d-1.1)*8.));
    } else if(kind>-.5) { // Gold inlay
      float dot=pow(max(0.,cos(a*8.)),55.);
      ring+=.5*exp(-abs(d-1.68)*9.)+dot*exp(-abs(d-1.68)*1.95);
    }
    float glow=exp(-abs(d-.5)*1.45);
    float alpha=min(1.,opacity*(ring+.38*glow+fill*step(r,1.)*(.33+.67*r*r)+embers));
    if(alpha<.007)discard;
    vec3 c=tint*(1.+.8*sheen+1.8*glow+embers)+.41*pow(glow,1.8);
    gl_FragColor=vec4(c,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Rings {
  readonly hideMarks = { value: false };
  private readonly mat = new T.ShaderMaterial({
    uniforms: { hideMarks: this.hideMarks },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader,
    fragmentShader,
  });
  private readonly geo = new T.PlaneGeometry(2.4, 2.4);
  private readonly params = new T.InstancedBufferAttribute(new Float32Array(4 * CAPACITY), 4);
  readonly root = new T.InstancedMesh(this.geo, this.mat, CAPACITY);
  private readonly matrix = new T.Matrix4();
  private readonly tint = new T.Color();

  constructor() {
    this.geo.setAttribute('params', this.params);
    this.root.setColorAt(0, this.tint);
    this.root.frustumCulled = false;
    this.root.renderOrder = 3;
    this.root.name = 'Action rings';
    this.clear();
  }
  clear(): void {
    this.root.count = 0;
  }
  add(
    x: number,
    y: number,
    z: number,
    r: number,
    colour: number,
    opacity: number,
    fill = 0,
    kind = 0,
    thickness = 0.06,
  ): void {
    if (this.root.count === CAPACITY || r <= 0.01 || opacity <= 0.01) return;
    const i = this.root.count++;
    this.root.setMatrixAt(i, this.matrix.makeScale(r, 1, r).setPosition(x, y, z));
    this.root.setColorAt(i, this.tint.setHex(colour));
    this.params.setXYZW(i, Math.min(0.21, thickness / r), opacity, fill, kind);
  }
  contact(x: number, y: number, z: number, scale: number, strength = 0.56): void {
    this.add(x, y, z, scale, 0x100d17, strength, 0, -4);
  }
  show(): void {
    this.root.visible = this.root.count > 0;
    if (!this.root.visible) return;
    this.params.needsUpdate = this.root.instanceMatrix.needsUpdate = this.root.instanceColor!.needsUpdate = true;
  }
  dispose(): void {
    this.mat.dispose();
    this.geo.dispose();
    this.root.dispose();
  }
}
