import * as T from 'three';
import type { Sculpture } from '../sculpt.ts';

// A single transparent draw for all the panes. The glint shifts with the
// camera and the spaces between the iron ribs stay open to the landscape.
export class Glazing {
  private readonly index: number[] = [];
  private readonly positions: number[] = [];
  private readonly uv: number[] = [];
  private readonly sunlight = { value: 1 };
  private readonly geometry = new T.BufferGeometry();
  private readonly material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { day: this.sunlight },
    vertexShader: `
      varying vec3 q;
      varying vec2 st;
      varying float reflected;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        reflected=1.-abs(dot(normalMatrix*normal,normalize(eye.xyz)));
        st=uv;
        q=position;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec3 q;
      varying vec2 st;
      varying float reflected;
      uniform float day;
      void main(){
        float ridge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
        float rim=1.-smoothstep(.0,.067,ridge);
        float u=sin((q.x-q.z-q.y*.63)*3.13+reflected*5.);
        float line=smoothstep(.78,.97,u)+.54*(1.-smoothstep(.03,.08,abs(u-.41)));
        float fresnel=.1+.86*pow(clamp(reflected,.0,1.),2.);
        vec3 glass=mix(vec3(.086,.265,.383),vec3(.418,.837,.871),day);
        float a=.124+fresnel*.29+line*.17+rim*.133;
        gl_FragColor=vec4(glass+day*(line*.41+fresnel*.14),a);
        #include <colorspace_fragment>
      }`,
  });

  // Local X spans the bay. The section through each pane runs from (y,z)
  // at its bottom edge to (y2,z2), including the pitched roof lights.
  span(wall: Sculpture, y: number, z: number, y2: number, z2: number): void {
    const start = this.positions.length / 3;
    wall.updateMatrix();
    const pt = new T.Vector3();
    for (let i = 0; i < 4; i++) {
      const u = i % 2,
        v = i >> 1;
      pt.set(u - 0.5, v ? y2 : y, v ? z2 : z).applyMatrix4(wall.matrix);
      this.positions.push(pt.x, pt.y, pt.z);
      this.uv.push(u, v);
    }
    this.index.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  build(): T.Mesh {
    this.geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    this.geometry.setIndex(this.index);
    this.geometry.computeVertexNormals();
    const mesh = new T.Mesh(this.geometry, this.material);
    mesh.name = 'Glazed roof and bays';
    return mesh;
  }
  update(night: number): void {
    this.sunlight.value = 1 - night;
  }
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
