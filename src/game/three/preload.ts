import * as T from 'three';
import { linkNext } from './finish.ts';
import type { RoomJob } from './streaming.ts';
import { createActor, dressedActor, type CastActor } from './cast.ts';
import { activeSpot } from '../../core/island.ts';
import type { AreaDef, Game } from '../../core/types.ts';

// WebGLRenderer uploads a visible mesh's attributes before testing the
// material. An invisible material submits no triangles, so even a dense
// tree can be staged without shading its leaves. The tiny isolated target
// keeps the active image safe. If the renderer ever defers these uploads,
// a normal draw will still initialise all its own buffers.
export class Preload {
  private readonly target = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: T.SRGBColorSpace });
  private readonly blank = new T.BufferGeometry();
  private readonly proxy = new T.Mesh(this.blank, new T.MeshBasicMaterial({ visible: false }));
  private readonly camera = new T.Camera();
  constructor() {
    this.proxy.frustumCulled = false;
  }
  upload(renderer: T.WebGLRenderer, geometry: T.BufferGeometry): void {
    const previous = renderer.getRenderTarget();
    this.proxy.geometry = geometry;
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(this.proxy, this.camera);
    } finally {
      this.proxy.geometry = this.blank;
      renderer.setRenderTarget(previous);
    }
  }
  *shapes(renderer: T.WebGLRenderer, root: T.Object3D, includeHidden = false): RoomJob {
    const shapes = new Set<T.BufferGeometry>();
    const collect = (o: T.Object3D) => {
      // Hands may have empty tool slots. Never stage a placeholder.
      if (o instanceof T.Mesh && o.geometry.attributes.position?.count) shapes.add(o.geometry);
    };
    if (includeHidden) root.traverse(collect);
    else root.traverseVisible(collect);
    let vertices = 0;
    for (const shape of shapes) {
      this.upload(renderer, shape);
      vertices += shape.getAttribute('position').count;
      // The driver can accept many uploads in a few ms and then stall
      // on the next draw. Limit the amount queued as well as CPU time.
      if (vertices >= 13000) {
        vertices = 0;
        if (yield 'frame') return;
      } else if (yield) return;
    }
  }
  // A photograph has different lights to the world. Give its shaders
  // time to link while we upload the backdrop and the posed characters.
  *prime(renderer: T.WebGLRenderer, scene: T.Scene, lens: T.Camera): RoomJob {
    const programs: T.WebGLProgram[] = [];
    if (renderer.extensions.has('KHR_parallel_shader_compile')) {
      const before = new Set(renderer.info.programs);
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(this.target);
        renderer.compile(scene, lens);
      } finally {
        renderer.setRenderTarget(previous);
      }
      for (const p of renderer.info.programs ?? []) if (!before.has(p)) programs.push(p);
      if (yield 'frame') return;
    }
    yield* this.shapes(renderer, scene);
    // Never spin on a driver. The normal draw handles a late program.
    for (let i = 0; programs.length && i < 12; i++) {
      linkNext(renderer, programs);
      if (yield 'frame') return;
    }
  }
  dispose(): void {
    this.proxy.material.dispose();
    this.blank.dispose();
    this.target.dispose();
  }
}

// Keep at most three shared designs with the one nearby room. Actual
// positions, poses and the decision about who is present still come from
// the simulation only after the door opens.
export class Residents {
  private readonly people: CastActor[] = [];

  *prepare(g: Game, area: AreaDef, renderer: T.WebGLRenderer, preload: Preload): RoomJob {
    if (yield) return;
    for (const person of Object.values(g.c.chars)) {
      if (person.id === g.s.hero || person.role === 'hostile' || person.role === 'animal') continue;
      const spot = activeSpot(g, person);
      if (!spot || !area.places[spot.at]) continue;
      const design = createActor(dressedActor(person.id, g.s.xmas), person.body ?? 'biped', false);
      this.people.push(design);
      if (yield) return;
      yield* preload.shapes(renderer, design.root, true);
      if (this.people.length >= 3 || (yield)) return;
    }
  }

  dispose(): void {
    for (const actor of this.people) actor.dispose();
    this.people.length = 0;
  }
}
