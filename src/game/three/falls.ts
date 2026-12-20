// A sheet over a curved lip with a gravity-shaped descent. At the foot the
// current spreads into the pool and breaks into separate trails of foam.
import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { type Land, WATER } from './land.ts';
import { bake, Sculpture, vary } from './sculpt.ts';
import { makeStone, granite } from './stone.ts';
import { makePlant } from './flora.ts';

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
// Layer the gorge behind the lip. Its side opening aligns with the cave
// door on the logical map, so it can be found from either bank.
function gorge(land: Land, winter: boolean): T.BufferGeometry {
  const m = new Sculpture();
  const at = land.area.objects.find((o) => o.type === 'waterfall')!;
  const door = land.area.doors.find((d) => d.to === 'cave');
  const x = (door?.x ?? at.x + 5) + 0.5 - at.x - 2,
    z = (door?.y ?? at.y + 5) - at.y - 0.41;
  const grow = (id: string, bx: number, by: number, bz: number, s: number, k: number) => {
    const stem = makePlant(id, 1, 1, k, winter);
    if (!stem) return;
    stem.position.set(bx, by, bz);
    stem.scale.setScalar(s);
    stem.rotation.y = k * 2.514;
    m.add(stem);
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const r = hash2(i, s, 320),
        bx = s * (2.83 + i * 0.92);
      const h = 3.82 + r * 2.35;
      granite(m, i + 451, bx, -0.216, -0.76, 1.514, h, 2.03, 0x595957, winter, 0.86);
      if (i % 2 || s < 0) grow(i % 4 === 1 ? 'pine' : 'birch', bx, h * 0.611, -0.712, 0.72 + r * 0.42, i % 3);
      if (s < 0 || i > 3) grow('fern', bx, 1.79 + r, 1.001, 0.99 + r * 0.61, i % 4);
    }
    for (let j = 0; j < 5; j++) {
      const bx = x + s * (0.921 + 0.145 * Math.cos(j * 3.22));
      granite(m, 238 + j, bx, 0.205 + j * 0.369, z - 0.077, 0.619, 0.446, 0.572, 0x655d48, winter, 0.658);
      if (j % 2 === 0) grow('fern', bx + 0.175 * s, 0.26 + j * 0.379, z + 0.214, 0.481 + 0.37 * hash2(j, s), j % 4);
    }
    for (let i = 0; i < 4; i++) {
      const dx = s * (0.66 + i * 0.13);
      const h = 0.214 + 0.142 * hash2(i, s);
      const bz = z + 0.711 + 0.163 * Math.cos(i * 2.73);
      m.post(0xc9e7ca, x + dx, h * 0.489, bz, 0.03, h);
      m.orb(0x68e4c4, x + dx, h, bz, 0.098, 0.076, 0.093, true);
    }
  }
  for (let j = 0; j < 6; j++) {
    const r = hash2(j, 14);
    const bx = x + (j - 2.5) * 0.389;
    granite(m, 524 + j, bx, 2.19 - r * 0.139, z - 0.151, 0.616, 0.381 + r * 0.399, 0.782, 0x5b564e, winter, 0.872);
    grow(j % 2 ? 'bush' : 'fern', bx, 2.44, z - 0.306, 0.566 + 0.329 * r, j % 4);
    for (let i = 0; i < 5; i++) {
      const bz = z + 0.436 + i * 0.018;
      m.orb(
        vary(0x4b6332, i, j, 0.509),
        bx + 0.079 * Math.sin(i * 2.954),
        2.439 - i * (0.063 + 0.115 * r),
        bz,
        0.09,
        0.153,
        0.049,
      ).rotation.z = (i % 2 === 0 ? 1 : -1) * 0.918;
    }
  }
  m.arch(0x0b1215, x, -0.077, z + 0.223, 1.593, 2.067, 0.192);
  m.arch(0x102b30, x, 0.031, z + 0.341, 1.291, 1.698, 0.085, true);
  for (let i = 0; i < 4; i++) {
    m.soft(0x535853, x, 0.143 - i * 0.026, z + 0.44 + i * 0.335, 1.286 - 0.125 * i, 0.151, 0.334).rotation.y =
      0.053 * Math.cos(i * 5.63);
  }
  return bake(m);
}

export class Falls {
  readonly root = new T.Group();
  private readonly water: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private readonly rock: T.Mesh;
  private readonly gorge: T.Mesh;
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
    this.gorge = new T.Mesh(gorge(land, winter), material);
    this.gorge.castShadow = this.gorge.receiveShadow = true;
    this.root.add(this.water, this.rock, this.spray, this.gorge);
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
    this.gorge.geometry.dispose();
    this.spray.geometry.dispose();
    (this.spray.material as T.Material).dispose();
    this.spray.dispose();
    this.root.clear();
  }
}
