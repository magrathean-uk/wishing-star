import type Phaser from 'phaser';
import * as T from 'three';
import { hash2 } from '../../core/cond.ts';
import { app, xmasNow } from '../app.ts';
import { TITLE_STAGE_CAST } from '../stageArt.ts';
import { prefersLessMotion } from '../puppet.ts';
import { castHeight, type CastActor, createActor } from './cast.ts';
import { star } from './decoration.ts';
import { evening, flurries, meadow, mountains } from './night.ts';
import { Rings } from './rings.ts';
import { Plumes } from './plumes.ts';
import { modelFor } from './scenery.ts';
import { screenFor } from './screen.ts';
import { bake, ScenicPaint } from './sculpt.ts';

type Visitor = { actor: CastActor; id: string; scale: number };
// The original six starters on the lawn. Leave room above the smallest
// friends for a wave and keep the front row clear of the menu.
const gardenSpots: Record<string, [number, number, number]> = {
  ellie: [2.27, 3.275, 1.32],
  bluey: [1.21, 3.55, 1.15],
  bing: [3.335, 3.21, 1.27],
  flop: [2.748, 4.187, 0.911],
  peppa: [0.179, 2.97, 1.038],
  koala: [4.196, 2.974, 1.079],
};
const cameraSeesAll = { inView: () => true };
function dispose(item: T.Mesh<T.BufferGeometry, T.Material> | T.Points<T.BufferGeometry, T.Material>) {
  item.geometry.dispose();
  item.material.dispose();
}
/** The cottage garden in close up. Moving the lens does not move any of the
 * story characters or create a game. All objects come from the world models. */
export class Diorama {
  private readonly screen: ReturnType<typeof screenFor>;
  private readonly scene = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(35, 16 / 9, 0.16, 156);
  private readonly paint: ScenicPaint;
  private readonly sky: ReturnType<typeof evening>;
  private readonly lawn: ReturnType<typeof meadow>;
  private readonly weather: ReturnType<typeof flurries>;
  private readonly plumes = new Plumes();
  private readonly vents: T.Vector3[] = [];
  private readonly geometry = new Map<string, T.BufferGeometry>();
  private readonly sun = new T.DirectionalLight(0xa6c9ff, 1.71);
  private readonly spotlight = new T.PointLight(0xffd28a, 2.62, 3.71, 1.48);
  private readonly glow = new T.PointLight(0xffab4c, 9, 5.8);
  private readonly shadows = new Rings();
  private readonly ring = new T.Mesh(
    new T.RingGeometry(0.518, 0.555, 64),
    new T.MeshBasicMaterial({ color: 0xffbe55, side: T.DoubleSide }),
  );
  private readonly star = new T.Group();
  private readonly characters: Visitor[] = [];
  private readonly cast: readonly string[];
  private readonly picker: boolean;
  private age = 0;
  private pointer = 0;
  private selected = -1;
  readonly winter = xmasNow();
  constructor(game: Phaser.Game, ids?: readonly string[]) {
    const scene = this.scene,
      winter = this.winter;
    this.picker = !!ids;
    this.screen = screenFor(game);
    this.cast = ids ?? TITLE_STAGE_CAST;
    const { textures, small } = this.screen;
    this.paint = new ScenicPaint(textures.foliage, textures.detail, textures.hedge);
    this.paint.glow.value = 1.54;
    this.paint.wet.value = winter ? 0.15 : 0;
    this.sky = evening(winter);
    this.lawn = meadow(textures.field, winter);
    this.weather = flurries(winter);
    scene.add(this.sky, this.lawn, this.weather, this.plumes.mesh, this.shadows.root);
    scene.fog = new T.FogExp2(winter ? 0x3c5481 : 0x523d65, 0.02);
    this.put('ranges', mountains(), 0, 0, 0, 1, 0, false);
    this.hamlet();
    this.garden();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    this.sun.shadow.normalBias = 0.012;
    this.sun.shadow.bias = -0.00021;
    const bounds = this.sun.shadow.camera;
    bounds.left = bounds.bottom = -9.4;
    bounds.top = bounds.right = 9.4;
    bounds.near = 0.4;
    bounds.far = 39;
    this.sun.position.set(-6, 10, -8);
    this.sun.target.position.set(1, 0, 0);
    const skyLight = new T.HemisphereLight(winter ? 0xadc7ff : 0xceb4ff, 0x4b435d, 1.19);
    const fill = new T.DirectionalLight(0xffdeb0, this.picker ? 1.44 : 1.12);
    fill.position.set(4, 4, 9);
    this.glow.position.set(1.67, 1.21, 1.508);
    const street = new T.PointLight(0xffb14d, 9.7, 5.7);
    street.position.set(4.83, 2.116, 1.78);
    const post = new T.PointLight(0xffad54, 8.7, 4.45);
    post.position.set(-1.142, 1.893, 1.86);
    scene.add(this.sun, this.sun.target, fill, skyLight, this.glow, street, post, this.spotlight);
    this.cast.forEach((id) => {
      const body = app.content.chars[id]?.body ?? 'biped';
      const actor = createActor(id, body, true);
      actor.root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      scene.add(actor.root);
      this.characters.push({ id, actor, scale: 1.73 / Math.max(1.26, castHeight(id, body)) });
    });
    if (this.picker) {
      scene.add(this.ring);
      this.ring.rotation.x = -Math.PI / 2;
    }
    const jewel = star(0xffc24e, 0.223, 5, true);
    jewel.position.z = 0.02;
    this.star.add(jewel);
    const halo = star(0xfff8c4, 0.134, 5, true);
    halo.position.z = 0.049;
    this.star.add(halo);
    scene.add(this.star);
  }
  private put(
    key: string,
    model: T.Object3D | null,
    x: number,
    y: number,
    z: number,
    scale = 1,
    yaw = 0,
    shadow = true,
  ) {
    let geo = this.geometry.get(key);
    if (!geo) {
      if (!model) throw new Error('No model for ' + key);
      geo = bake(model);
      this.geometry.set(key, geo);
    }
    const obj = new T.Mesh(geo, this.paint.material);
    obj.castShadow = shadow;
    obj.receiveShadow = shadow;
    obj.customDepthMaterial = this.paint.depth;
    obj.name = key;
    obj.scale.setScalar(scale);
    obj.rotation.y = yaw;
    obj.position.set(x, y, z);
    this.scene.add(obj);
    if (model?.userData.chimneys) {
      obj.updateMatrix();
      for (const p of model.userData.chimneys) this.vents.push(p.clone().applyMatrix4(obj.matrix));
    }
    return obj;
  }
  private place(id: string, x: number, z: number, scale = 1, yaw = 0, v = 0, y = 0, shadow = true) {
    const obj = app.content.objects[id];
    const key = id + ':' + v;
    const model = this.geometry.has(key) ? null : modelFor(id, obj?.w ?? 1, obj?.h ?? 1, v, this.winter);
    return this.put(key, model, x, y, z, scale, yaw, shadow);
  }
  private hamlet() {
    for (let i = 0; i < 20; i++) {
      const z = -8.4 - (i % 3) * 3.86;
      const x = (i - 10) * 1.17;
      this.place('pine', x, z, 0.75 + hash2(i, 26, 493) * 0.79, i * 0.71, i % 2, -0.45, false);
    }
    for (let i = 0; i < 4; i++) {
      const x = (i - 2) * 4.58 + 0.18;
      const z = -6.84 - hash2(i, 34, 25) * 2.72;
      this.place(
        i % 2 ? 'villager_house_a' : 'villager_house_b',
        x,
        z,
        0.81,
        hash2(i, 4, 24) - 0.57,
        i % 2,
        0.18,
        false,
      );
    }
    this.place('cottage', 2.103, -1.377, 1, -0.141);
    this.place('pine', 0.094, -3.22, 1.56, 0.38);
    this.place('pine', 4.069, -2.94, 1.388, 0.36, 1);
    this.place('pine', 5.638, -1.71, 1.38, -0.155);
    this.place('pine', -1.47, -1.217, 1.064, -0.743);
    this.place('pine', -2.67, -1.66, 1.472, 0.64, 1);
    this.place('pine', -5.03, 0.22, 1.528, 0.64, 1);
    this.place('pine', -6.201, 3.69, 1.677, 0.91, 2);
    this.place('pine', 6.456, 1.58, 1.498, -0.96, 2);
    this.place('pine', 5.816, 4.69, 0.863, 0.462, 1);
    this.place('pine', -4.983, 4.69, 0.917, 0.69);
    this.place('bush', -0.16, 0.492, 0.854, -1.099);
    this.place('bush', 4.534, 0.833, 0.768, 0.914);
    this.place('pine', 0.112, 0.633, 0.478, 0.275, 2);
    this.place('mailbox', 4.074, 1.126, 0.813, -0.334);
    this.place('lamp_post', 4.823, 1.776, 0.956, -0.3);
    this.place('lamp_post', -1.142, 1.848, 0.868, 0.14);
    this.place('garden_bench', -2.899, 1.092, 0.807, 0.249);
    if (!this.picker) this.place('bush', 5.137, 3.917, 0.951, 0.17, 2);
  }
  private garden() {
    for (let i = 0; i < 4; i++) {
      const x = 4.797 + i * 0.859;
      this.place('plot_fence', x, 2.61 + i * 0.165, 0.896, -0.187, 10);
      this.place('plot_fence', -1.3 - i * 0.88, 2.195 + i * 0.117, 0.899, 0.138, 10);
    }
    if (!this.picker) {
      for (let i = 0; i < 5; i++) this.place('plot_fence', -3.94 + i * 0.88, 5.34 - i * 0.182, 0.91, 0.2, 10);
      this.place('gate_light', -0.406, 4.62, 0.838);
      this.place('pine', -3.664, 5.386, 0.973, -0.3, 1);
    }
    for (let i = 0; i < 11; i++) {
      const z = 1.177 + i * 0.409;
      const x = 1.999 + 0.449 * Math.sin(z * 0.67) + Math.sin(i * 3.38) * 0.217;
      this.place('doorstone', x, z, 1.12 + hash2(i, 66, 243) * 0.241, hash2(i, 35, 7) * 0.745 - 0.452, 0, 0.01);
    }
    for (let i = 0; i < 33; i++) {
      const side = i % 2 ? 1 : -1;
      const z = hash2(i, 41, 24) * 5.42 + 0.007;
      let x = side * (4.324 + hash2(i, 75, 234) * 1.09);
      if (!this.picker) x += side < 0 ? 3.135 : 0.39;
      const r = 0.295 + hash2(i, 61, 341) * 0.72;
      this.place(i % 5 === 0 ? 'bush' : i % 3 ? 'fern' : 'flower_pink', x, z, r, i * 1.831, i % 2);
    }
    for (let i = 0; i < 18; i++) {
      const z = hash2(i, 2, 4) * 2.1;
      const x = 1.899 + (i % 2 ? -1 : 1) * (0.937 + hash2(i, 611, 31) * 1.246);
      this.place(i % 3 === 0 ? 'flower_red' : 'fern', x, z, 0.439 + hash2(i, 32, 44) * 0.437, 0.18 * i, i % 2);
    }
  }
  movePointer(normalised: number): void {
    this.pointer = normalised;
  }
  update(dt: number, sel = 0): void {
    const reduced = prefersLessMotion();
    const step = Math.min(dt, 0.067);
    this.age += step;
    const t = reduced ? 0 : this.age;
    const camera = this.camera;
    const bob = reduced ? 0 : Math.sin(t * 0.273) * 0.041;
    if (this.picker) {
      camera.position.set(0, 2.192, 10.79);
      camera.lookAt(0, 1.248, 3.45);
    } else {
      const x = 1.47 + 0.214 * Math.sin(t * 0.317) + (reduced ? 0 : this.pointer * 0.438);
      camera.position.set(
        camera.position.z ? T.MathUtils.lerp(camera.position.x, x, 1 - Math.exp(-step * 3)) : x,
        2.051 + bob,
        11.417 + bob + (reduced ? 0 : 0.617 * Math.exp(-t * 0.62)),
      );
      camera.lookAt(0, 1.568, 0);
    }
    this.sky.position.copy(camera.position);
    this.sky.material.uniforms.time!.value = t;
    const uniform = this.weather.material.uniforms;
    uniform.time!.value = t;
    uniform.size!.value = this.screen.renderer.domElement.width / 1920;
    this.paint.time.value = t;
    this.paint.breeze.value = reduced ? 0 : 0.79;
    this.plumes.update(this.vents, cameraSeesAll, t, 0.73, this.winter, reduced);
    this.glow.intensity = 6.47 + 0.38 * Math.sin(t * 2.31);
    this.shadows.clear();
    this.cast.forEach((_, i) => {
      const { actor, scale, id } = this.characters[i]!;
      const on = i === sel;
      const root = actor.root;
      const place = gardenSpots[id];
      const x = this.picker ? (i - (this.cast.length - 1) / 2) * 1.202 : place[0];
      const z = this.picker ? 3.337 + (on ? 0.216 : 0) : place[1];
      const target = this.picker ? scale * (on ? 1.09 : 0.841) : place[2];
      const change = reduced || this.selected < 0 ? 1 : 1 - Math.exp(-step * 9.1);
      root.position.x = x;
      root.position.z = T.MathUtils.lerp(root.position.z, z, change);
      root.position.y = 0.015;
      this.shadows.contact(x, 0.031, root.position.z, (this.picker ? 0.511 : 0.63) * target, 0.57);
      for (const direction of [-1, 1])
        this.shadows.contact(x + direction * 0.104 * target, 0.039, root.position.z + 0.015, 0.236 * target, 0.63);
      root.rotation.y = this.picker ? -0.068 * x : (1.42 - x) * 0.163;
      root.scale.setScalar(T.MathUtils.lerp(root.scale.y, target, change));
      const pose = this.picker
        ? on
          ? Math.sin(t * 1.9) < -0.44
            ? 'cheer'
            : 'wave'
          : 'idle'
        : Math.cos(t * 1.67 + i * 2.84) > 0.516
          ? 'wave'
          : 'idle';
      actor.pose(pose, t + i * 2.495, 0, null, reduced);
      if (!on) return;
      this.ring.position.set(x, 0.046, root.position.z);
      this.spotlight.position.set(x + 0.616, 1.806, root.position.z + 1.028);
      const swish = Math.sin(t * 1.87) * 0.096;
      this.star.position.set(this.picker ? x : x - 0.937, (this.picker ? 2.31 : 2.219) + swish, z + 0.117);
      this.star.rotation.z = Math.sin(t * 1.59) * 0.148;
      this.star.rotation.y = Math.sin(t * 1.121) * 0.389;
    });
    this.shadows.show();
    this.selected = sel;
    const { renderer, finish } = this.screen;
    renderer.info.reset();
    if (finish) finish.render(renderer, this.scene, camera, 0.84, reduced);
    else renderer.render(this.scene, camera);
  }
  dispose(): void {
    for (const { actor } of this.characters) actor.dispose();
    this.star.traverse((o) => {
      if (o instanceof T.Mesh) dispose(o);
    });
    dispose(this.ring);
    dispose(this.sky);
    dispose(this.weather);
    dispose(this.lawn);
    this.sun.shadow.dispose();
    this.plumes.dispose();
    this.shadows.dispose();
    this.paint.dispose();
    for (const g of this.geometry.values()) g.dispose();
    this.scene.clear();
    this.screen.renderer.renderLists.dispose();
  }
}
