// A sheet over a curved lip with a gravity-shaped descent. At the foot the
// current spreads into the pool and breaks into separate trails of foam.
import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { type Land, WATER } from './land.ts';
import { bake } from './sculpt.ts';
import { makeStone } from './stone.ts';

function curtain(w: number): T.BufferGeometry {
  const nx = 54,
    ny = 32;
  const geo = new T.PlaneGeometry(w, 4, nx, ny);
  const p = geo.getAttribute('position'),
    uv = geo.getAttribute('uv');
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const index = j * (nx + 1) + i;
      const x = (i / nx - 0.5) * w;
      const t = j / ny;
      const drop = Math.max(t - 0.23, 0) / 0.58;
      const run = Math.max(0, t - 0.81) / 0.19;
      const profile = 2.471 - 2.731 * Math.min(drop, 1) ** 2;
      const jitter = 0.071 * Math.sin(x * 7.1) + 0.048 * Math.cos(x * 13.4);
      p.setXYZ(
        index,
        x * (1 + 0.124 * run),
        profile + jitter * (1 - t) + run * 0.036 + Math.sin(t * 8.54) * 0.021,
        2.88 * t + run * 1.08 + jitter + 0.14 * Math.sin(x * 1.7),
      );
      uv.setXY(index, i / nx, t);
    }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
export class Falls {
  readonly root = new T.Group();
  private readonly water: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private readonly rock: T.Mesh;
  private readonly spray: T.InstancedMesh;
  private readonly age = { value: 0 };
  private readonly obj = new T.Object3D();
  constructor(land: Land, material: T.Material, winter: boolean) {
    const site = land.area.objects.find((o) => o.type === 'waterfall')!;
    this.root.position.set(site.x + 2, 0, site.y + 0.41);
    const m = new T.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.24,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    });
    m.onBeforeCompile = (s) => {
      s.uniforms.epoch = this.age;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 face;').replace(
        '#include <begin_vertex>',
        `
          #include <begin_vertex>
          face=uv;
        `,
      );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `
        #include <common>
        uniform float epoch;
        varying vec2 face;
        float fallsNoise(vec2 v) {
          return sin(v.x+cos(v.y*1.82+sin(v.x*2.47))*1.71)*0.52+
                 cos(v.x*3.41-v.y+sin(v.x+v.y*2.53))*0.31+sin(v.y*1.41+v.x*7.54)*0.17;
        }
      `,
        )
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 v=vec2(face.x*57.,face.y*6.-epoch*4.5);
        float layer=fallsNoise(v+0.16*sin(v.y))+0.27*fallsNoise(v*vec2(1.93,2.12));
        float spray=1.-smoothstep(0.018,0.138,abs(face.y-0.806));
        float run=0.55+layer*0.43+0.59*spray+0.24*smoothstep(0.34,0.75,face.y);
        float cover=smoothstep(0.,0.11,min(face.x,1.-face.x)+0.038*layer);
        cover*=1.-smoothstep(0.79,0.99,face.y+0.031*layer);
        diffuseColor.rgb=mix(vec3(0.09,0.31,0.37),vec3(0.87,1.,1.04),clamp(run,0.,1.));
        diffuseColor.a=cover*clamp(run+0.32,0.,1.);
      `,
        );
    };
    this.water = new T.Mesh(curtain(4.19), m);
    this.water.receiveShadow = true;
    this.water.renderOrder = 2;
    const g = new T.Group();
    for (let i = 0; i < 6; i++) {
      const back = makeStone('cliff_face', 1, 1, i, winter)!;
      back.position.set(i - 2.5, 0.22, 0.048);
      back.scale.set(1.31, 1.48, 1.45);
      g.add(back);
      for (const side of [-1, 1]) {
        const wall = makeStone('river_islet', 1, 1, side + 1 + i, winter)!;
        wall.position.set((2.52 + 0.27 * Math.cos(i * 2.76)) * side, 0.16 + 1.97 * (1 - i / 5), i * 0.59);
        wall.scale.set(1.01, 1.54, 1.28);
        g.add(wall);
      }
    }
    this.rock = new T.Mesh(bake(g, -2), material);
    this.rock.castShadow = this.rock.receiveShadow = true;
    this.spray = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 0),
      new T.MeshBasicMaterial({
        color: 0xc8e8ec,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
      136,
    );
    this.spray.renderOrder = 3;
    this.spray.frustumCulled = false;
    this.root.add(this.water, this.rock, this.spray);
  }
  update(x: number, z: number, t: number, reduced: boolean): void {
    this.root.visible = Math.abs(this.root.position.x - x) < 22 && Math.abs(this.root.position.z - z) < 22;
    if (!this.root.visible) return;
    this.age.value = t * (reduced ? 0.2 : 1);
    this.spray.visible = !reduced;
    if (reduced) return;
    const obj = this.obj;
    for (let i = 0; i < this.spray.count; i++) {
      const f = (t * (1.11 + hash2(i, 4)) + hash2(i, 7)) % 1;
      const speed = hash2(i, 92);
      obj.position.set(
        (hash2(i, 14) - 0.5) * 3.85,
        WATER + f * (1 - f) * speed * 2.87,
        2.252 + f * (0.34 + speed * 1.21),
      );
      obj.scale.setScalar((1 - f) * 0.047 * (0.7 + hash2(i, 31)));
      obj.updateMatrix();
      this.spray.setMatrixAt(i, obj.matrix);
    }
    this.spray.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.water.geometry.dispose();
    this.water.material.dispose();
    this.rock.geometry.dispose();
    this.spray.geometry.dispose();
    (this.spray.material as T.Material).dispose();
    this.spray.dispose();
    this.root.clear();
  }
}
