import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { Bridges, trestle } from '../src/game/three/bridges.ts';
import { Follow } from '../src/game/three/follow.ts';
import { Land } from '../src/game/three/land.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';
import { blocksSight, InstanceOrder, Sightlines } from '../src/game/three/sightline.ts';
import { type Occluder, type Subject, VEILS, Veils } from '../src/game/three/veil.ts';

const island = content.areas.island!;
const land = new Land(island, island.w, content.railway);
const jetty = land.bridges.find((b) => b.x === 84 && b.y === 106)!;
const slots = () => Array.from({ length: VEILS }, () => new T.Vector4());

/** The hero on the jetty with the camera behind her, turned to this side. */
function onTheJetty(x: number, z: number, yaw: number) {
  const g = newGame(content, { hero: 'ellie', seed: 26 });
  Object.assign(g.s, { area: 'island', x, y: z, dir: 'down' });
  const arm = new Follow();
  arm.update(g, land, { x, z }, 1 / 60, true);
  arm.orbit((yaw - arm.yaw) / 0.0062, 0);
  arm.update(g, land, { x, z }, 1 / 60, true);
  const hero: Subject = { x, y: land.height(x, z) + 0.7, z, wide: 0.2, high: 0.55 };
  const tex = new T.Texture();
  const paint = new ScenicPaint(tex, tex, tex);
  const bridges = new Bridges(land, paint, true);
  bridges.update(g, 1, true, x, z);
  const things: Occluder[] = [];
  bridges.occluders(x, z, things);
  return { camera: arm.lens, hero, things, bridges, paint };
}

describe('things between the camera and the hero', () => {
  it('knows a post, its cap, its lantern and its rope rings as one thing, down to the foot', () => {
    for (const winter of [false, true]) {
      const { geometry, pieces } = trestle(jetty, true, winter);
      const at = geometry.getAttribute('position'),
        uv = geometry.getAttribute('uv'),
        anchor = geometry.getAttribute('anchor');
      const posts = pieces.filter((p) => !p.hangsOn);
      expect(posts).toHaveLength(8);
      for (const p of posts) {
        let low = Infinity,
          high = -Infinity;
        for (let i = 0; i < at.count; i++) {
          const near = Math.hypot(at.getX(i) - p.x, at.getZ(i) - p.z) < 0.107;
          const mine = Math.hypot(anchor.getX(i) - p.x, anchor.getZ(i) - p.z) < 1e-5 && anchor.getY(i) === 1;
          if (mine) {
            low = Math.min(low, at.getY(i));
            high = Math.max(high, at.getY(i));
          } else if (near && at.getY(i) > 0.79) expect.fail('a loose piece on top of the post at ' + p.x + '/' + p.z);
        }
        expect(low).toBeLessThan(-0.8);
        expect(high).toBeGreaterThan(0.8);
      }
      // No view may cut a hole into a bridge, neither into the planks nor into the rail.
      for (let i = 0; i < uv.count; i++) if (uv.getY(i) >= 0) expect.fail('vertex ' + i + ' can be cut');
      for (const rope of pieces.filter((p) => p.hangsOn))
        for (const post of rope.hangsOn!) expect(posts).toContain(post);
      geometry.dispose();
    }
  });

  it('turns the post in front of the hero into a ghost with its ropes, and leaves the others', () => {
    const { camera, hero, things } = onTheJetty(85, 107, 2.6);
    const out = slots();
    const n = new Veils().update(things, camera, [hero], 1 / 60, true, out);
    const ghosts = out.slice(0, n);
    const isGhost = (o: { x: number; z: number }) => ghosts.some((v) => Math.hypot(v.x - o.x, v.y - o.z) < 0.01);
    const posts = things.filter((o) => !o.hangsOn);
    // G's picture of 24 December: this one stood right in front of her, without its lantern.
    const lantern = posts.find((o) => Math.hypot(o.x - 86, o.z - 106) < 0.1)!;
    expect(isGhost(lantern)).toBe(true);
    expect(posts.filter(isGhost)).toHaveLength(1);
    for (const rope of things.filter((o) => o.hangsOn)) expect(isGhost(rope)).toBe(rope.hangsOn!.some(isGhost));
    for (const v of ghosts) expect(v.z).toBeLessThan(0.5);
  });

  it('never leaves a rope in the air, wherever the camera is', () => {
    const veils = new Veils();
    let seen = 0;
    for (const z of [107, 110, 113])
      for (let a = 0; a < 360; a += 15) {
        const { camera, hero, things } = onTheJetty(85, z, (a * Math.PI) / 180);
        const out = slots();
        const n = veils.update(things, camera, [hero], 1 / 60, true, out);
        const opacity = (o: { x: number; z: number }) =>
          out.slice(0, n).find((v) => Math.hypot(v.x - o.x, v.y - o.z) < 0.01)?.z ?? 1;
        for (const rope of things.filter((o) => o.hangsOn)) {
          const posts = rope.hangsOn!.map(opacity);
          expect(opacity(rope), `rope at ${rope.z}, camera at ${a}`).toBe(Math.min(...posts));
        }
        if (n) seen++;
      }
    expect(seen).toBeGreaterThan(2);
  });

  it('fades in steps, waits before it comes back and forgets everything for a photograph', () => {
    const { camera, hero, things } = onTheJetty(85, 107, 2.6);
    const veils = new Veils();
    const out = slots();
    const most = () => Math.min(1, ...out.slice(0, n).map((v) => v.z));
    let n = veils.update(things, camera, [hero], 0.05, false, out);
    expect(most()).toBeCloseTo(0.75);
    for (let i = 0; i < 6; i++) n = veils.update(things, camera, [hero], 0.05, false, out);
    const ghost = most();
    expect(ghost).toBeLessThan(0.5);
    const away: Subject = { ...hero, x: hero.x + 60 };
    n = veils.update(things, camera, [away], 0.05, false, out);
    expect(most()).toBe(ghost);
    for (let i = 0; i < 30; i++) n = veils.update(things, camera, [away], 0.05, false, out);
    expect(n).toBe(0);
    n = veils.update(things, camera, [hero], 1, true, out);
    expect(n).toBeGreaterThan(0);
    expect(veils.update(things, camera, [], 0.05, false, out)).toBe(0);
  });

  it('keeps a wall solid beside her, and clears one that fills the lens', () => {
    const camera = new T.PerspectiveCamera(53, 16 / 9, 0.1, 30);
    camera.updateMatrixWorld();
    const wall = new T.BoxGeometry(1.4, 3, 0.3);
    const thing = (x: number, z: number): Occluder => ({
      x,
      z,
      geometry: wall,
      matrix: new T.Matrix4().makeTranslation(x, 0, z),
    });
    const hero: Subject = { x: 0, y: 0, z: -5, wide: 0.2, high: 0.55 };
    const out = slots();
    const test = (...o: Occluder[]) => new Veils().update(o, camera, [hero], 0, true, out);
    expect(test(thing(1.6, -4))).toBe(0);
    expect(test(thing(0, -7))).toBe(0);
    expect(test(thing(0, -3))).toBe(1);
    const alone = out[0]!.z;
    expect(test(thing(0, -3), thing(0.1, -3.5), thing(-0.1, -4))).toBe(3);
    expect(out[0]!.z).toBeLessThan(alone);
    // The rock that she is about to strike is no obstacle to itself.
    const rock: Subject = { ...hero, z: -3, self: { x: 0, z: -3 } };
    expect(new Veils().update([thing(0, -3)], camera, [{ ...hero, x: 9 }, rock], 0, true, out)).toBe(0);
    expect(test(thing(-1, -1))).toBe(1);
    expect(out[0]!.z).toBe(0);
    wall.dispose();
  });

  it('spares integrated graphics: a thicket goes at once and is looked at in every third frame', () => {
    const camera = new T.PerspectiveCamera(53, 16 / 9, 0.1, 30);
    camera.updateMatrixWorld();
    const wall = new T.BoxGeometry(1.4, 3, 0.3);
    const row = [-2.6, -3, -3.4, -3.8].map((z, i) => ({
      x: i * 0.2,
      z,
      geometry: wall,
      matrix: new T.Matrix4().makeTranslation(i * 0.2, 0, z),
    }));
    const hero: Subject = { x: 0, y: 0, z: -5, wide: 0.2, high: 0.55 };
    const out = slots();
    const usual = new Veils().update(row, camera, [hero], 0, true, out);
    expect(usual).toBe(4);
    expect(out[0]!.z).toBeGreaterThan(0);
    const veils = new Veils(true);
    expect(veils.update(row, camera, [hero], 0, true, out)).toBe(4);
    for (let i = 0; i < 4; i++) expect(out[i]!.z).toBe(0);
    // Between two looks the fading goes on towards the same goal.
    const later = new Veils(true);
    let n = later.update(row, camera, [hero], 0.05, false, out);
    const first = out[0]!.z;
    n = later.update(row, camera, [{ ...hero, x: 50 }], 0.05, false, out);
    expect(n).toBe(4);
    expect(out[0]!.z).toBeLessThan(first);
    wall.dispose();
  });

  it('leaves a ghost out of the solid draw of a tablet or laptop, and draws nothing for one that is gone', () => {
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const geometry = new T.BoxGeometry(1, 3, 1);
    geometry.computeBoundingBox();
    const mesh = new T.InstancedMesh(geometry, paint.solid, 3);
    for (const [i, x] of [-1, 0, 1].entries()) mesh.setMatrixAt(i, new T.Matrix4().setPosition(x, 0, -4 - i));
    const camera = new T.PerspectiveCamera(53, 16 / 9, 0.1, 30);
    camera.updateMatrixWorld();
    const order = new InstanceOrder();
    order.attach(mesh);
    const lines = new Sightlines();
    paint.focus.value.set(0, 0, -7, 1);
    paint.setCompanions(0);
    paint.whole.value = true;
    paint.veilCount.value = 1;
    for (const [opacity, ghosts] of [
      [0.3, 1],
      [0, 0],
    ] as const) {
      paint.veils.value[0]!.set(0, -5, opacity, 0);
      lines.update(mesh, camera, paint, order, undefined, true);
      const edge = mesh.children.find((o) => o.name === 'Sightline') as T.InstancedMesh;
      expect(edge.visible ? edge.count : 0).toBe(ghosts);
      const renderer = { state: { enable() {}, disable() {} } } as unknown as T.WebGLRenderer;
      const none = undefined as never;
      mesh.onBeforeRender(renderer, none, camera, none, none, none);
      const solid = mesh.count;
      const at = new T.Matrix4();
      const drawn = Array.from({ length: solid }, (_, i) => {
        mesh.getMatrixAt(i, at);
        return at.elements[14];
      });
      mesh.onAfterRender(renderer, none, camera, none, none, none);
      expect(drawn.sort()).toEqual([-4, -6]);
      expect(mesh.count).toBe(3);
    }
    lines.release(mesh);
    mesh.dispose();
    geometry.dispose();
    paint.dispose();
    tex.dispose();
  });

  it('draws only ghosts a second time in the follow view, and lets a tap through them', () => {
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const geometry = new T.BoxGeometry(1, 3, 1);
    geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(48), 2));
    geometry.computeBoundingBox();
    const mesh = new T.InstancedMesh(geometry, paint.solid, 2);
    mesh.setMatrixAt(0, new T.Matrix4().setPosition(0, 0, -3));
    mesh.setMatrixAt(1, new T.Matrix4().setPosition(4, 0, -6));
    mesh.updateMatrixWorld(true);
    mesh.computeBoundingSphere();
    const camera = new T.PerspectiveCamera(53, 16 / 9, 0.1, 30);
    camera.updateMatrixWorld();
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1));
    const lines = new Sightlines();
    paint.focus.value.set(0, 0, -6, 1);
    paint.setCompanions(0);
    paint.whole.value = true;
    lines.update(mesh, camera, paint);
    expect(mesh.children.filter((o) => o.visible)).toHaveLength(0);
    // Whole or not at all: a solid thing has no opening to look through.
    expect(blocksSight(ray, camera, [{ mesh }], paint)).toBe(true);
    paint.veils.value[0]!.set(0, -3, 0.3, 0);
    paint.veilCount.value = 1;
    lines.update(mesh, camera, paint);
    const drawn = mesh.children.filter((o) => o.visible) as T.InstancedMesh[];
    expect(drawn.map((o) => o.count)).toEqual([1, 1]);
    expect(drawn.map((o) => o.name).sort()).toEqual(['Ghost depth', 'Sightline']);
    expect(blocksSight(ray, camera, [{ mesh }], paint)).toBe(false);
    lines.release(mesh);
    expect(mesh.children).toHaveLength(0);
    mesh.dispose();
    geometry.dispose();
    paint.dispose();
    tex.dispose();
  });
});
