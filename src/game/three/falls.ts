// A sheet over a curved lip with a gravity-shaped descent. At the foot the
// current spreads into the pool and breaks into separate trails of foam.
import * as T from 'three';
import { cascadeSurface, Drift } from './cascade.ts';
import { hash2 } from '../../core/cond.ts';
import { type Land, WATER } from './land.ts';
import { bake, Sculpture, vary } from './sculpt.ts';
import { hex, Kit, leaf, norm, type Vec, tube } from './flora/kit.ts';
import { granite } from './stone.ts';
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
// Short trailing stems with paired leaflets and a second wash of golden tips.
function ivy(k: Kit, x: number, y: number, z: number, length: number, seed: number) {
  const route: Vec[] = [];
  const width: number[] = [];
  const count = 4 + Math.round(9 * length);
  const swing = (hash2(seed, 43) - 0.5) * 0.53;
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      phase = t * 5.61 + seed * 1.173;
    const b: Vec = [
      x + swing * t + 0.071 * Math.sin(phase),
      y - length * t,
      z + 0.075 * Math.sin(phase + 0.31) + 0.153 * Math.sqrt(t),
    ];
    route.push(b);
    width.push(0.017 - 0.012 * t);
    if (i === count) continue;
    for (const side of [-1, 1]) {
      const r = hash2(i, seed, side + 9);
      if (r < 0.11) continue;
      const dir = norm([side * (0.43 + r), -0.63 + r * 0.86, 0.33 + 0.53 * Math.cos(phase * 0.79)]);
      const l = (0.168 + r * 0.126) * (1 - 0.49 * t);
      leaf(
        k.solid,
        b,
        dir,
        norm([side * 0.34, 0.93, 0.16]),
        l,
        l * 0.66,
        hex(0x1a351b),
        hex(r > 0.75 ? 0x94af48 : 0x518644),
        { droop: l * 0.36, fold: 0.24, hint: [0, 0.714, 0.7] },
        0.98,
        k.winter ? 0.41 : 0,
      );
    }
  }
  tube(k.solid, route, width, () => hex(0x4b552a), { sides: 4 });
}

// Layer the gorge behind the lip. Its side opening aligns with the cave
// door on the logical map, so it can be found from either bank.
function gorge(land: Land, winter: boolean, compact: boolean): T.BufferGeometry[] {
  const m = new Sculpture();
  const vines = new Kit('springs', winter);
  vines.solid.compact = compact;
  const at = land.area.objects.find((o) => o.type === 'waterfall')!;
  const door = land.area.doors.find((d) => d.to === 'cave');
  const x = (door?.x ?? at.x + 5) + 0.5 - at.x - 2,
    z = (door?.y ?? at.y + 5) - at.y - 0.41;
  const grow = (id: string, bx: number, by: number, bz: number, s: number, k: number) => {
    const stem = makePlant(id, 1, 1, k, winter, false, compact);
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
      if (i < 5) {
        const shelf = 2.31 + 0.65 * r;
        granite(m, 722 + i, bx, shelf - 0.372, 0.49, 0.943, 0.714, 1.023, 0x495344, winter, 0.99, 2);
        grow('fern', bx, shelf + 0.18, 1.041, 0.793 + 0.34 * r, i);
        for (let j = -1; j <= 1; j++)
          ivy(vines, bx + 0.317 * j, shelf + 0.081, 1.325, 0.541 + hash2(i, s, j + 449) * 1.264, i * 43 + j + 121 * s);
      }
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
    for (let i = 0; i < 3; i++)
      ivy(vines, bx + (i - 1) * 0.158, 2.38 + r * 0.14, z + 0.41, 0.281 + r * 0.429 + (i === 0 ? 0.161 : 0), j * 3 + i);
  }
  // Recess on the opposite bank. Leave the full central tile clear
  // for the breakable rock, its treasure and the hero after mining.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const r = hash2(s, j, 731);
      const bx = -4.5 + s * (1.11 + r * 0.23);
      const bz = 2.42 + j * 0.311;
      const height = 1.13 + 0.43 * r - j * 0.094;
      granite(m, 1873 + j + s * 17, bx, -0.11, bz, 0.593, height, 0.622, 0x4a5055, winter, 0.73, 2);
      granite(
        m,
        2014 + j + s * 9,
        bx - s * 0.189,
        height * 0.451,
        bz,
        0.291 + r * 0.071,
        0.262 + r * 0.19,
        0.361,
        0x555553,
        winter,
        0.77,
      );
      if (j % 2) grow('fern', bx, height * 0.767 - 0.068, bz, 0.474 + r * 0.376, j);
      if (j === 1 || j === 4) ivy(vines, bx, height * 0.793, bz + 0.132, 0.661, 921 + s * 11 + j);
    }
  }
  m.add(vines.group('Cave ivy'));
  for (let i = -2; i <= 2; i++) {
    const r = hash2(i, 167);
    granite(m, 801 + i, i * 0.975, -0.121, -2.59, 1.651, 4.51 + r, 1.633, 0x4a5449, winter, 0.67, 2);
    grow('pine', i * 1.33, 2.824 + r * 0.84, -2.4, 1.34 + r * 0.63, 2 + i);
  }
  m.arch(0x0b1215, x, -0.077, z + 0.223, 1.593, 2.067, 0.192);
  m.arch(0x0c2022, x, 0.031, z + 0.336, 1.378, 1.771, 0.081);
  // The inner vault falls into shadow behind the blue lamps.
  m.arch(0x071116, x, 0.058, z + 0.414, 1.123, 1.623, 0.056);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 11;
      const bx = x + s * 0.704 * Math.cos(a);
      const by = 1.09 + Math.sin(a) * 0.79;
      const voussoir = m.soft(vary(0x536065, i, s, 0.34), bx, by, z + 0.433, 0.236, 0.342, 0.197);
      voussoir.rotation.z = a * s;
    }
    for (let i = 0; i < 3; i++)
      m.soft(vary(0x596062, i, 243 * s, 0.34), x + s * 0.698, 0.207 + i * 0.304, z + 0.426, 0.226, 0.292, 0.277);
  }
  for (let i = 0; i < 4; i++) {
    m.soft(0x535853, x, 0.143 - i * 0.026, z + 0.44 + i * 0.335, 1.286 - 0.125 * i, 0.151, 0.334).rotation.y =
      0.053 * Math.cos(i * 5.63);
  }
  if (!compact) return [bake(m)];
  // On a tablet the gorge can fill more than twice the view. Let each
  // camera (including the reflection and sun) cull the far bank separately.
  // Move whole plants and rocks before baking so nothing is cut at a seam.
  const banks = new Map<number, T.Group>();
  for (const part of m.children.slice()) {
    // The fine foliage is below the water texture's pixel size in a
    // reflection. Keep it in the player's view with the existing light.
    const trim = part.name === 'fern' || part.name === 'Cave ivy';
    const key = 2 * Math.round(part.position.x / 5) + (trim ? 1 : 0);
    let bank = banks.get(key);
    if (!bank) {
      bank = new T.Group();
      if (trim) bank.name = 'Understory';
      banks.set(key, bank);
    }
    bank.add(part);
  }
  return Array.from(banks.values(), (bank) => {
    const geo = bake(bank);
    geo.name = bank.name;
    return geo;
  });
}

export class Falls {
  readonly root = new T.Group();
  readonly water: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private readonly rock: T.Mesh;
  private readonly gorge: T.Mesh[];
  private readonly spray: T.InstancedMesh;
  private readonly age = { value: 0 };
  private readonly drift = new Drift(this.age);
  private readonly obj = new T.Object3D();
  constructor(land: Land, material: T.Material, winter: boolean, compact = false) {
    const site = land.area.objects.find((o) => o.type === 'waterfall')!;
    this.root.position.set(site.x + 2, 0, site.y + 0.41);
    const m = cascadeSurface(this.age);
    this.water = new T.Mesh(curtain(4.19), m);
    this.water.name = 'Waterfall';
    this.water.receiveShadow = true;
    this.water.renderOrder = 2;
    const g = new Sculpture();
    // Every side slab rests on a footing below water. Keep the lip
    // lower than the stream and the western treasure alcove accessible.
    for (let i = 0; i < 7; i++) {
      granite(g, 901 + i, (i - 3) * 0.727, 0.3, -0.625, 1.033, 2.125, 1.148, 0x414d55, winter, 0.32, 2);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const r = hash2(i, s, 35);
        const bx = s * (2.681 + 0.13 * Math.cos(i * 2.753));
        const top = 2.94 - i * 0.411 + 0.268 * r;
        const bz = i * 0.628;
        granite(g, 889 + i + 90 * s, bx, -0.269, bz, 1.084, top + 0.19, 1.121, 0x45494b, winter, 0.721, 2);
        granite(
          g,
          911 + i + s * 6,
          bx - 0.297 * s,
          top * 0.599,
          bz + 0.21,
          0.64 + r * 0.284,
          0.55 + 0.424 * r,
          0.736,
          0x484a42,
          winter,
          0.876,
          2,
        );
        for (let j = 0; j < 5; j++) {
          const a = hash2(j, i, 432 + s),
            q = i * 5 + j;
          const size = 0.103 + 0.231 * a;
          granite(
            g,
            1016 + q + 54 * s,
            bx - s * (0.447 + 0.38 * hash2(i, j, 42)),
            0.483 - i * 0.102,
            bz + 0.44,
            size,
            size * 1.18,
            size * 0.94,
            0x373f4b,
            winter,
            0.431,
          );
        }
      }
    }
    for (let i = 0; i < 9; i++) {
      const r = hash2(i, 192);
      const x = (i - 4) * 0.482;
      const rad = 0.084 + r * 0.302;
      granite(
        g,
        1716 + i,
        x,
        2.31 - 0.164 * r,
        0.441,
        rad,
        rad * (i === 2 ? 1.56 : 1),
        rad * 1.12,
        0x383f42,
        false,
        0.42,
      );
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
    this.gorge = gorge(land, winter, compact).map((geometry) => {
      const bank = new T.Mesh(geometry, material);
      bank.name = 'Gorge';
      bank.castShadow = geometry.name !== 'Understory';
      bank.receiveShadow = true;
      if (!bank.castShadow) bank.layers.set(1);
      return bank;
    });
    this.root.add(this.drift.mesh, this.water, this.rock, this.spray, ...this.gorge);
  }
  update(x: number, z: number, t: number, reduced: boolean, radius = 10): void {
    // Include both shoulders of the gorge in a wide or rotated photo.
    const range = radius + 13;
    this.root.visible = Math.abs(this.root.position.x - x) < range && Math.abs(this.root.position.z - z) < range;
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
    this.drift.dispose();
    this.water.geometry.dispose();
    this.water.material.dispose();
    this.rock.geometry.dispose();
    for (const bank of this.gorge) bank.geometry.dispose();
    this.spray.geometry.dispose();
    (this.spray.material as T.Material).dispose();
    this.spray.dispose();
    this.root.clear();
  }
}
