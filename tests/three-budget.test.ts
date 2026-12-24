import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { startFun } from '../src/core/fun.ts';
import { enterArea } from '../src/core/hero.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { FrameBudget, INTEGRATED_FRAMES, WORLD_FRAMES } from '../src/game/display.ts';
import { CameraRig } from '../src/game/three/camera.ts';
import { TabletFinish } from '../src/game/three/finish.ts';
import { useMatteLighting } from '../src/game/three/matte.ts';
import { hasWarmBudget, ViewBounds } from '../src/game/three/streaming.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';
import { InstanceOrder, Sightlines } from '../src/game/three/sightline.ts';
import { reflectionDue, shadowDue, Water } from '../src/game/three/water.ts';
import { Land, WATER } from '../src/game/three/land.ts';
import { frame, playFrame, Playground } from '../src/game/three/playground.ts';
import { nextSceneWidth } from '../src/game/three/screen.ts';
import { Terrain, type Surfaces } from '../src/game/three/terrain.ts';

describe('3D frame pacing', () => {
  it('limits scenery cutaways to the deepest active target, including a near wall', () => {
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const shader = { ...T.ShaderLib.standard, uniforms: { ...T.ShaderLib.standard.uniforms } };
    paint.fringe.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer);
    const depth = () => shader.uniforms.openingDepth.value;
    paint.focus.value.set(0, 0, -1, 1);
    paint.setCompanions(0);
    expect(depth()).toBeCloseTo(-2.35);
    paint.focus.value.z = -5;
    paint.companions.value[0]!.set(2, 0, -3, 1);
    paint.companions.value[1]!.set(-2, 0.5, -9, 1.4);
    paint.companions.value[3]!.set(0, 1, -17, 1);
    paint.setCompanions(4);
    expect(depth()).toBeCloseTo(-16.58);
    paint.setCompanions(2);
    expect(depth()).toBeCloseTo(-8.58);
    paint.setCompanions(1);
    expect(depth()).toBeCloseTo(-4.85);
    paint.dispose();
    tex.dispose();
  });

  it('uses diffuse lighting on the laptop without losing foliage, sightlines or window light', () => {
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const key = paint.solid.customProgramCacheKey();
    useMatteLighting(paint.solid);
    expect(paint.solid.customProgramCacheKey()).not.toBe(key);
    const shader = { ...T.ShaderLib.standard, uniforms: { ...T.ShaderLib.standard.uniforms } };
    paint.solid.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain('getHemisphereLightIrradiance(');
    // the light chunk goes into the vertex stage, which has no derivatives: each one it names needs a stand-in
    const [before, after] = shader.vertexShader.split('#include <lights_pars_begin>');
    expect(after).toBeDefined();
    for (const name of T.ShaderChunk.lights_pars_begin.match(/\b(?:dFd[xy]|fwidth)\b/g) ?? [])
      expect(before).toContain('#define ' + name + '(');
    expect(shader.vertexShader).toContain('pointLights[ i ].position - mvPosition.xyz');
    expect(shader.fragmentShader).toContain('fillColour + sunColour * shade');
    expect(shader.fragmentShader).toContain('if(receiveShadow)');
    expect(shader.fragmentShader).not.toContain('#include <lights_fragment_begin>');
    expect(shader.fragmentShader).toContain('#undef STANDARD');
    expect(shader.fragmentShader).not.toContain('= specularStrength;');
    expect(shader.fragmentShader.match(/varying vec3 vViewPosition;/g)).toHaveLength(1);
    expect(shader.fragmentShader).toContain('SCENIC_SOLID');
    expect(shader.fragmentShader).toContain('windowLight * warmth');
    expect(shader.uniforms.focus).toBe(paint.focus);
    expect(shader.uniforms.canopy.value).toBe(tex);
    paint.dispose();
    tex.dispose();
  });
  it('reuses a single landscape buffer and restores the camera pass after an interruption', () => {
    const pass = new TabletFinish();
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera();
    scene.fog = new T.Fog(0x789abc, 55, 82);
    const destination = new T.WebGLRenderTarget(10, 10);
    let current = destination;
    const canvas = { width: 1280, height: 720 };
    const scenes: T.WebGLRenderTarget[] = [];
    let interrupted = false;
    const renderer = {
      domElement: canvas,
      getRenderTarget: () => current,
      setRenderTarget: (target: T.WebGLRenderTarget) => {
        current = target;
      },
      render: (obj: T.Object3D) => {
        if (obj === scene) {
          scenes.push(current);
          expect(current).not.toBe(destination);
          expect(current.samples).toBe(0);
          expect([current.width, current.height]).toEqual([canvas.width, canvas.height]);
          if (interrupted) throw Error('lost context');
        } else {
          expect(obj).toBeInstanceOf(T.Mesh);
          expect(current).toBe(destination);
          expect((scene.fog as T.Fog).near).toBe(55);
        }
      },
    } as unknown as T.WebGLRenderer;
    try {
      pass.render(renderer, scene, camera);
      Object.assign(canvas, { width: 960, height: 540 });
      interrupted = true;
      expect(() => pass.render(renderer, scene, camera)).toThrow('lost context');
      expect(current).toBe(destination);
      expect(scene.fog.near).toBe(55);
      interrupted = false;
      pass.render(renderer, scene, camera);
      expect(scenes).toHaveLength(3);
      expect(new Set(scenes).size).toBe(1);
    } finally {
      pass.dispose();
      destination.dispose();
    }
  });

  it('waits out brief interruptions before reducing scene resolution and recovers cautiously', () => {
    const b = new FrameBudget(WORLD_FRAMES);
    const run = (frames: number, ms: number) => Array.from({ length: frames }, () => b.sample(ms)).filter(Boolean);
    expect(run(130, 1000 / 60)).toEqual([]);
    expect(b.sample(700)).toBe(0);
    expect(run(65, 25)).toEqual([]);
    expect(run(125, 25)).toEqual([-1]);
    b.reset();
    expect(run(1200, 1000 / 60)).toEqual([]);
    expect(run(480, 1000 / 60)).toEqual([1]);
    expect(nextSceneWidth(1920, 1920, -1)).toBe(1600);
    expect(nextSceneWidth(1280, 1280, -1)).toBe(1120);
    expect(nextSceneWidth(960, 1920, -1)).toBe(960);
    expect(nextSceneWidth(800, 800, -1)).toBe(800);
    expect(nextSceneWidth(1280, 1360, 1)).toBe(1360);
  });
  it('reserves lower scene resolutions for the constrained GPU without upscaling a narrow view', () => {
    expect(nextSceneWidth(960, 1280, -1, true)).toBe(832);
    expect(nextSceneWidth(832, 1280, -1, true)).toBe(736);
    expect(nextSceneWidth(736, 1280, 1, true)).toBe(832);
    expect(nextSceneWidth(640, 640, -1, true)).toBe(640);
    expect(nextSceneWidth(960, 1280, -1)).toBe(960);
  });
  it('uses the extra steps below tablet resolution only for integrated graphics under load', () => {
    expect(nextSceneWidth(736, 1280, -1, true)).toBe(736);
    expect(nextSceneWidth(736, 1280, -1, true, true)).toBe(640);
    expect(nextSceneWidth(640, 1280, -1, true, true)).toBe(592);
    expect(nextSceneWidth(544, 1280, -1, true, true)).toBe(544);
    expect(nextSceneWidth(544, 1280, 1, true, true)).toBe(592);
    expect(nextSceneWidth(592, 608, 1, true, true)).toBe(608);
    const budget = new FrameBudget(INTEGRATED_FRAMES);
    const measure = (fps: number, seconds: number) =>
      Array.from({ length: fps * seconds }, () => budget.sample(1000 / fps)).filter(Boolean);
    expect(measure(30, 3)).toEqual([-1]);
    budget.reset();
    expect(measure(54, 10)).toEqual([]);
    expect(measure(60, 17)).toEqual([1]);
    budget.reset();
    expect(measure(51, 1)).toEqual([]);
    expect(measure(51, 1)).toEqual([-1]);
    expect(measure(60, 5)).toEqual([]);
    budget.reset();
    expect(measure(60, 1)).toEqual([]);
    expect(budget.sample(90)).toBe(0);
    expect(measure(60, 2)).toEqual([]);
  });
  it.each([WORLD_FRAMES, INTEGRATED_FRAMES])(
    'reacts to sustained 20 fps within a second and forgives a single hitch',
    (timing) => {
      const budget = new FrameBudget(timing);
      for (let i = 0; i < 10; i++) expect(budget.sample(50)).toBe(0);
      expect(budget.sample(700)).toBe(0);
      expect(budget.sample(210)).toBe(0);
      for (let i = 0; i < 15; i++) expect(budget.sample(1000 / 60)).toBe(0);
      const over = Array.from({ length: 20 }, () => budget.sample(50));
      expect(over.filter(Boolean)).toEqual([-1]);
      expect(budget.rate).toBeCloseTo(20);
      budget.reset();
      for (let i = 0; i < 15; i++) expect(budget.sample(1000 / 30 + (i % 2 ? 2 : -2))).toBe(0);
    },
  );
  it('lets the slow laptop draw a main frame between shadow and mirror refreshes', () => {
    expect(shadowDue(0.05, false, true)).toBe(false);
    expect(reflectionDue(0.08, 1, false, true)).toBe(false);
    for (const hz of [60, 30, 24, 20]) {
      let mirror = 0,
        shadow = 0,
        frames = 0;
      for (let i = 1; i <= hz * 2; i++) {
        const now = i / hz;
        const reflected = reflectionDue(now - mirror, 1, shadowDue(now - shadow, false, true), true);
        const shading = shadowDue(now - shadow, reflected, true);
        if (reflected) mirror = now;
        if (shading) shadow = now;
        if (!reflected && !shading) frames++;
        expect(shading && reflected).toBe(false);
        expect(now - mirror).toBeLessThan(0.201);
        expect(now - shadow).toBeLessThan(0.151);
      }
      expect(frames).toBeGreaterThan(0);
    }
  });
  it('draws a continuous water grid out to all four corners while walking and taking a photo', () => {
    const rig = new CameraRig();
    const tex = new T.Texture();
    const water = new Water(new Land(content.areas.island!), { value: 0 }, tex);
    const grid = water.mesh.geometry;
    const entries = grid.index!.array;
    const tiles = new Set<number>();
    // Each concentric draw range contains the same quads, edges and
    // winding as the complete plane, regardless of the zoom.
    for (let i = 0; i < entries.length; i += 6) {
      const a = entries[i]!;
      expect(Array.from(entries.slice(i, i + 6))).toEqual([a, a + 129, a + 1, a + 129, a + 130, a + 1]);
      tiles.add(a);
    }
    expect(tiles.size).toBe(128 * 128);
    const eye = new T.Vector3(),
      point = new T.Vector3();
    for (const pitch of [23, 38.5, 72])
      for (const width of [3.63, 16, 31])
        for (let yaw = -180; yaw < 180; yaw += 7) {
          const pose = { x: 108.5, y: 1.27, z: 11, yaw, width, pitch };
          rig.pose(pose);
          water.update(pose, 0, 0);
          const cells = Math.sqrt(grid.drawRange.count / 6);
          if (width === 16) expect(cells).toBeLessThan(83);
          expect(cells).toBeLessThanOrEqual(128);
          const half = ((cells * 68) / 256) * water.mesh.scale.x;
          rig.camera.getWorldDirection(eye);
          for (const u of [-1, 1])
            for (const v of [-1, 1]) {
              point.set(u, v, 0).unproject(rig.camera);
              point.addScaledVector(eye, (WATER - point.y) / eye.y);
              expect(Math.abs(point.x - water.mesh.position.x)).toBeLessThan(half);
              expect(Math.abs(point.z - water.mesh.position.z)).toBeLessThan(half);
            }
        }
    water.dispose();
    tex.dispose();
  });
  it('selects trees for the reflected camera only when the mirror actually draws', () => {
    const camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 100);
    camera.position.set(8, 9, 2);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const visited: T.Camera[] = [],
      drawn: T.Camera[] = [];
    const water = new Water(new Land(content.areas.island!), { value: 0 }, new T.Texture(), {
      reveal: (view: T.Camera) => {
        visited.push(view);
      },
    });
    const renderer = {
      shadowMap: { autoUpdate: true },
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      render: (_scene: T.Scene, view: T.Camera) => drawn.push(view),
    } as unknown as T.WebGLRenderer;
    const scene = new T.Scene();
    water.mesh.visible = true;
    try {
      expect(water.reflect(renderer, scene, camera, [], 1, true)).toBe(true);
      expect(water.reflect(renderer, scene, camera, [], 1)).toBe(false);
      expect(visited).toHaveLength(1);
      expect(visited[0]).toBe(drawn[0]);
      expect(visited[0]).not.toBe(camera);
      expect(visited[0]!.position.y).toBeCloseTo(WATER * 2 - camera.position.y);
      expect(visited[0]!.layers.isEnabled(1)).toBe(false);
      expect(renderer.shadowMap.autoUpdate).toBe(true);
    } finally {
      water.dispose();
    }
  });
  it('staggers water and shadow renders without starving the mirror on a slower display', () => {
    for (const hz of [120, 60, 50, 30, 24]) {
      let shadow = 0,
        mirror = 0,
        collisions = 0;
      for (let i = 1; i <= hz * 2; i++) {
        const now = i / hz;
        const age = now - shadow;
        const reflected = reflectionDue(now - mirror, 1, shadowDue(age));
        if (reflected) mirror = now;
        if (shadowDue(age, reflected)) {
          if (reflected) collisions++;
          shadow = now;
        }
        expect(now - mirror).toBeLessThan(0.095);
        expect(now - shadow).toBeLessThan(0.095);
      }
      expect(collisions).toBe(0);
    }
    expect(reflectionDue(1 / 30, 2, true)).toBe(true);
  });
  it('distinguishes a steady 30 Hz display from missed frames and preloads on either refresh rate', () => {
    const limited = new FrameBudget(WORLD_FRAMES);
    const steady = Array.from({ length: 960 }, (_, i) => limited.sample(1000 / 30 + (i % 2 ? 0.71 : -0.71)));
    expect(steady.filter(Boolean)).toEqual([1]);
    const overloaded = new FrameBudget(WORLD_FRAMES);
    const mixed = Array.from({ length: 170 }, (_, i) => overloaded.sample(i % 2 ? 50 : 1000 / 60));
    expect(mixed).toContain(-1);
    expect(hasWarmBudget(1 / 60, 3)).toBe(true);
    expect(hasWarmBudget(1 / 60, 10)).toBe(false);
    expect(hasWarmBudget(1 / 30, 10)).toBe(true);
    expect(hasWarmBudget(1 / 30, 23)).toBe(false);
    expect(hasWarmBudget(0, 0)).toBe(false);
  });
  it('clears the foreground of the group shots, including roofs outside the square', () => {
    for (const yaw of [-28, -22, -7, 23, 31]) {
      const b = new ViewBounds({ x: 79, z: 60, y: 0.223, width: 8, yaw, pitch: 15 });
      expect(b.inFront(79, 74, 4, 4)).toBe(true);
      expect(b.inFront(79, 59, 4, 4)).toBe(true);
      expect(b.inFront(79, 54, 3, 3)).toBe(false);
      expect(b.inFront(90, 60, 1, 1)).toBe(yaw > 0);
    }
  });
  it('keeps a crown in the preload area before it enters a moving or orbiting camera', () => {
    const rig = new CameraRig();
    for (const pitch of [23, 38.5, 72])
      for (const width of [9.75, 18, 31])
        for (let yaw = -180; yaw < 180; yaw += 9) {
          const pose = { x: 47, z: 63, y: 1.1, width, yaw, pitch };
          const bounds = new ViewBounds(pose);
          // The streaming key only changes at discrete intervals. Test the last
          // frame in a bucket, including a walk and a slight rotation and zoom.
          rig.pose({
            ...pose,
            x: pose.x + 0.94,
            z: pose.z - 0.9,
            width: width + 0.8,
            yaw: yaw + 3.8,
            pitch: pitch + 2.7,
          });
          const v = new T.Vector3();
          for (const u of [-1, 0, 1])
            for (const t of [-1, 0, 1])
              for (const y of [0, 2, 5.6]) {
                v.set(u, t, 0).unproject(rig.camera);
                const ray = rig.camera.getWorldDirection(new T.Vector3());
                v.addScaledVector(ray, (y - v.y) / ray.y);
                if (bounds.distance('dark_oak', v.x, v.z, 0, 1, 1) > 0)
                  throw Error(JSON.stringify({ yaw, pitch, width, u, t, y }));
              }
        }
  });
  it('clips only close canopies and restores the drawing state for the next mesh', () => {
    const tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex),
      eye = new T.PerspectiveCamera(53, 16 / 9, 0.1, 25),
      geo = new T.BoxGeometry(2, 3, 1.5),
      lines = new Sightlines();
    const calls: number[] = [];
    const renderer = {
      state: { enable: (plane: number) => calls.push(plane), disable: (plane: number) => calls.push(-plane) },
    } as unknown as T.WebGLRenderer;
    const scene = new T.Scene(),
      group = new T.Group();
    const draw = (mesh: T.Mesh, material: T.Material) => {
      mesh.onBeforeRender(renderer, scene, eye, geo, material, group);
      mesh.onAfterRender(renderer, scene, eye, geo, material, group);
    };
    geo.computeBoundingBox();
    paint.focus.value.set(0, 0, -5, 1);
    paint.setCompanions(0);
    paint.useClipPlanes({ getExtension: () => null } as unknown as WebGL2RenderingContext);
    expect(paint.planes).toBeUndefined();
    const ext = { CLIP_DISTANCE0_WEBGL: 12, CLIP_DISTANCE1_WEBGL: 13 };
    paint.useClipPlanes({ getExtension: () => ext } as unknown as WebGL2RenderingContext);
    for (const canopy of [true, false]) {
      const row = new T.InstancedMesh(geo, paint.solid, 1);
      const order = new InstanceOrder(canopy);
      order.attach(row);
      row.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -2.4));
      for (const singleSample of [true, false]) {
        calls.length = 0;
        lines.update(row, eye, paint, order, undefined, singleSample);
        draw(row, paint.solid);
        draw(row.children[0] as T.Mesh, paint.fringe);
        expect(calls).toEqual(canopy && singleSample ? [12, -12, 12, 13, -13, -12] : []);
      }
      row.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -11));
      lines.update(row, eye, paint, order, undefined, true);
      draw(row, paint.solid);
      expect(calls).toEqual([]);
      lines.release(row);
      row.dispose();
    }
    geo.dispose();
    tex.dispose();
    paint.dispose();
  });

  it('keeps the off-screen trees that cast into the picture as the sun or camera moves', () => {
    const tex = new T.Texture(),
      paint = new ScenicPaint(tex, tex, tex),
      lines = new Sightlines();
    const order = new InstanceOrder(),
      geo = new T.BoxGeometry(1, 2, 1);
    geo.computeBoundingBox();
    const X = [10, -10, 0, 6, 4, 16, -8];
    const row = new T.InstancedMesh(geo, paint.solid, X.length);
    order.attach(row);
    const slots = X.map((x, i) => {
      row.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 1, -4));
      row.setColorAt(i, new T.Color(i / 8, 0.5, 1));
      const t = { instance: i };
      order.targets.push(t);
      return t;
    });
    const eye = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 60),
      sun = new T.DirectionalLight();
    const scene = new T.Scene(),
      r = {} as T.WebGLRenderer,
      group = new T.Group();
    const mat = new T.Matrix4(),
      c = new T.Color();
    for (const d of [-1, 1, -1, 1]) {
      sun.position.set(10 * d, 12, 0);
      lines.update(row, eye, paint, order, sun);
      row.onBeforeShadow(r, scene, eye, sun.shadow.camera, geo, paint.depth, group);
      // Trees at 6 and -8 are within or near the protected border. A tree
      // beyond that border can cast a shadow towards only one side.
      expect(row.count).toBeLessThan(X.length);
      for (const [i, x] of X.entries()) {
        if (x * d > 0 || Math.abs(x) <= 6) expect(slots[i]!.instance).toBeLessThan(row.count);
        if (x * d <= -10) expect(slots[i]!.instance).toBeGreaterThanOrEqual(row.count);
      }
      row.onAfterShadow(r, scene, eye, sun.shadow.camera, geo, paint.depth, group);
      expect(row.count).toBe(X.length);
      row.onBeforeRender(r, scene, eye, geo, paint.solid, group);
      expect(row.count).toBe(2);
      row.onAfterRender(r, scene, eye, geo, paint.solid, group);
      for (const [i, t] of slots.entries()) {
        row.getMatrixAt(t.instance, mat);
        row.getColorAt(t.instance, c);
        expect(mat.elements[12]).toBe(X[i]);
        expect(c.r).toBe(i / 8);
      }
    }
    row.dispose();
    geo.dispose();
    tex.dispose();
    paint.dispose();
  });
  it('keeps the far trees ready for shadows and leaves each harvest target with its own tint', () => {
    const tex = new T.Texture();
    const paint = new ScenicPaint(tex, tex, tex);
    const lines = new Sightlines();
    const order = new InstanceOrder();
    const geo = new T.BoxGeometry(1, 2, 1);
    geo.computeBoundingBox();
    const trees = new T.InstancedMesh(geo, paint.solid, 5);
    order.attach(trees);
    const cam = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    const scene = new T.Scene();
    const renderer = {} as T.WebGLRenderer;
    const group = new T.Group();
    const X = [-26, 0, 25, -3, 5.36];
    const targets = X.map((x, i) => {
      trees.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 1, -3));
      trees.setColorAt(i, new T.Color(i / 4, 0, 0.5));
      const target = { instance: i };
      order.targets.push(target);
      return target;
    });
    const matrix = new T.Matrix4();
    const colour = new T.Color();
    for (const x of [0, -25, 25, 85, 0]) {
      cam.position.x = x;
      cam.updateMatrixWorld();
      lines.update(trees, cam, paint, order);
      const shown = X.filter((u) => Math.abs(u - x) <= 5.74);
      for (const eye of [cam, cam.clone()]) {
        trees.onBeforeRender(renderer, scene, eye, geo, paint.solid, group);
        const drawing = [];
        for (let i = 0; i < trees.count; i++) {
          trees.getMatrixAt(i, matrix);
          drawing.push(matrix.elements[12]);
        }
        const expected = eye === cam ? shown : X;
        expect(drawing.sort()).toEqual(expected.map(Math.fround).sort());
        trees.onAfterRender(renderer, scene, eye, geo, paint.solid, group);
        expect(trees.count).toBe(X.length);
      }
      for (const [i, target] of targets.entries()) {
        trees.getMatrixAt(target.instance, matrix);
        trees.getColorAt(target.instance, colour);
        expect(matrix.elements[12]).toBeCloseTo(X[i]!);
        expect(colour.r).toBe(i / 4);
      }
    }
    lines.release(trees);
    trees.dispose();
    geo.dispose();
    paint.dispose();
    tex.dispose();
  });
  it('keeps the landscape opaque and only blends instances in front of a subject', () => {
    const paintMap = new T.Texture();
    const paint = new ScenicPaint(paintMap, paintMap, paintMap);
    const rig = new CameraRig();
    const lines = new Sightlines();
    const geo = new T.BoxGeometry(1, 2, 1);
    geo.computeBoundingBox();
    const group = new T.InstancedMesh(geo, paint.solid, 3);
    group.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 1, 1));
    group.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 1, -1));
    group.setMatrixAt(2, new T.Matrix4().makeTranslation(9, 1, 0));
    expect(paint.solid.transparent).toBe(false);
    expect(paint.fringe.transparent).toBe(true);
    const matrix = new T.Matrix4();
    for (const yaw of [0, 180]) {
      rig.pose({ x: 0, y: 1, z: 0, yaw, width: 21, pitch: 23 });
      paint.focus.value.set(0, 1, 0, 1).applyMatrix4(rig.camera.matrixWorldInverse);
      lines.update(group, rig.camera, paint);
      const overlay = group.children[0] as T.InstancedMesh;
      expect(overlay.count).toBe(1);
      overlay.getMatrixAt(0, matrix);
      expect(matrix.elements[14]).toBe(yaw ? -1 : 1);
      expect(group.count).toBe(3);
    }
    paint.focus.value.w = 0;
    lines.update(group, rig.camera, paint);
    expect(group.children[0]!.visible).toBe(false);
    lines.release(group);
    expect(group.children).toHaveLength(0);
    group.dispose();
    geo.dispose();
    paint.dispose();
    paintMap.dispose();
  });
  it('prepares one adjacent piece per frame and reuses it when crossing the next boundary', () => {
    const land = new Land(content.areas.island!);
    const terrain = new Terrain(land, {} as Surfaces, false);
    const pieces = terrain.root.children;
    terrain.update(41, 41, 4);
    expect(pieces.length).toBe(1);
    for (let i = 1; i <= 8; i++) {
      terrain.update(41, 41, 4);
      expect(pieces.length).toBe(i + 1);
      expect(pieces.filter((p) => p.visible)).toHaveLength(1);
    }
    const ring = new Set(pieces);
    terrain.update(45, 41, 4);
    expect(pieces.filter((p) => p.visible)).toHaveLength(2);
    expect(pieces.every((p) => ring.has(p))).toBe(true);
    terrain.update(126, 91, 15);
    expect(pieces.every((p) => !ring.has(p))).toBe(true);
    for (const part of pieces) {
      const geo = (part as T.Mesh).geometry;
      expect(geo.index!.array).toBeInstanceOf(Uint16Array);
      expect(geo.index!.count % 3).toBe(0);
      expect(geo.index!.array.every((i) => i < geo.getAttribute('position').count)).toBe(true);
    }
    terrain.dispose();
    expect(pieces).toHaveLength(0);
  });
});

describe('3D rides', () => {
  it('keeps the two swing seats solid while allowing a cutaway in the support frame', () => {
    const g = newGame(content);
    const map = content.areas.island!;
    const i = map.objects.findIndex((o) => o.type === 'swing_set');
    const toy = map.objects[i]!;
    enterArea(g, 'island', toy.x + 1, toy.y + 2.5, 'up');
    startFun(g, content.objects[toy.type]!.fun!, toy.x, toy.y, 3, 2, i);
    const mat = new T.MeshStandardMaterial();
    const play = new Playground(mat);
    play.update(g, new Land(map), 1, false);
    const parts = play.root.children[0]!.children as T.Mesh[];
    expect(parts).toHaveLength(3);
    const cutaways = parts.map((part) => part.geometry.getAttribute('uv').getY(0) >= 0);
    expect(cutaways).toEqual([false, false, true]);
    play.dispose();
    mat.dispose();
  });
  it.each(['peppa_in', 'island'])('keeps engine and both riders together in %s', (area) => {
    const g = newGame(content);
    const map = content.areas[area]!;
    const i = map.objects.findIndex((o) => o.type === 'toy_train');
    const toy = map.objects[i]!,
      def = content.objects[toy.type]!;
    enterArea(g, area, toy.x + 1, toy.y + 1.5, 'up');
    startFun(g, def.fun!, toy.x, toy.y, 2, 1, i);
    const r = g.rt.fun!;
    const land = new Land(map),
      mat = new T.MeshStandardMaterial(),
      play = new Playground(mat);
    const a = frame(),
      b = frame();
    expect(Math.sign(r.bx)).toBe(area === 'island' ? 1 : -1);
    for (const [dx, dz] of [
      [r.bx, r.by],
      [0, 2],
      [0, -1],
    ] as const) {
      r.bx = dx;
      r.by = dz;
      r.t = r.secs * 0.5;
      r.ft = r.t;
      play.update(g, land, 1, false);
      const train = play.root.children[0]!;
      playFrame(a, g, r, false, r.t, 0, 0, false);
      playFrame(b, g, r, true, r.t, 0, 0, false);
      const direction = new T.Vector3(1, 0, 0).applyQuaternion(train.quaternion);
      expect(direction.x).toBeCloseTo(dx / Math.hypot(dx, dz));
      expect(direction.z).toBeCloseTo(dz / Math.hypot(dx, dz));
      for (const [seat, offset] of [
        [a, 0.55],
        [b, -0.28],
      ] as const) {
        expect(seat.x).toBeCloseTo(train.position.x + direction.x * offset);
        expect(seat.z).toBeCloseTo(train.position.z + direction.z * offset);
        expect(Math.sin(seat.yaw!)).toBeCloseTo(direction.x);
        expect(Math.cos(seat.yaw!)).toBeCloseTo(direction.z);
      }
    }
    play.dispose();
    mat.dispose();
  });
});
