import * as T from 'three';
import { FringeIndex, openingLimit, reachesOpening } from './fringe.ts';
import type { ScenicPaint } from './sculpt.ts';

/** Ghosts are drawn after mist, water, tools and sparks, which their depth would hide, and before the signs at 10. */
export const GHOST_ORDER = 9;

/** Only run for a pointer aimed at a character. Match the openings in
 * ScenicPaint in camera space. A leaf card has holes, so it cannot prove a
 * character is hidden. Solid trunks, stone and walls can. */
export function blocksSight(
  ray: T.Raycaster,
  camera: T.Camera,
  batches: Iterable<{ mesh: T.InstancedMesh }>,
  paint: ScenicPaint,
): boolean {
  const hits: T.Intersection[] = [];
  const p = new T.Vector3(),
    focus = paint.focus.value;
  const perspective = camera instanceof T.PerspectiveCamera;
  const offset = (q: T.Vector4) => {
    const scale = perspective && q.z < -0.001 ? q.z / Math.min(p.z, -0.001) : 1;
    return Math.hypot((p.x * scale - q.x) * 1.46, (p.y * scale - q.y) * 0.84);
  };
  const inOpening = (house: boolean) => {
    if (focus.w <= 0) return false;
    if (!house && perspective && p.z > -2.35 && p.z - focus.z > 1.1 && focus.z < -0.5) return true;
    if (p.z - focus.z > 0.15 && offset(focus) < focus.w * 1.29) return true;
    for (let j = 0; j < paint.companionCount.value; j++) {
      const q = paint.companions.value[j]!;
      if (
        p.z - q.z > 0.42 &&
        Math.hypot(
          (p.x * (perspective && q.z < -0.001 ? q.z / Math.min(p.z, -0.001) : 1) - q.x) * 1.11,
          (p.y * (perspective && q.z < -0.001 ? q.z / Math.min(p.z, -0.001) : 1) - q.y) * 0.79,
        ) <
          q.w * 1.29
      )
        return true;
    }
    return false;
  };
  const gone = paint.hiddenHouse.value;
  const placed = new T.Matrix4();
  // In the follow view a thing is solid or a ghost, and nothing has a hole.
  const whole = focus.w > 0 && paint.whole.value;
  const ghost = (mesh: T.InstancedMesh, i: number | undefined): boolean => {
    if (i === undefined) return false;
    mesh.getMatrixAt(i, placed);
    return paint.opacityAt(placed.elements[12], placed.elements[14]) < 0.5;
  };
  const atLens = (mesh: T.InstancedMesh, i: number | undefined): boolean => {
    if (focus.w <= 0 || gone.w < 0 || i === undefined) return false;
    mesh.getMatrixAt(i, placed);
    return Math.hypot(placed.elements[12] - gone.x, placed.elements[14] - gone.y) < 0.01;
  };
  for (const { mesh } of batches) {
    if (!mesh.visible || !mesh.count) continue;
    hits.length = 0;
    mesh.raycast(ray, hits);
    for (const hit of hits) {
      if (hit.uv && hit.uv.x > 0) continue;
      const house = atLens(mesh, hit.instanceId);
      if (house && gone.w > 0.5) continue;
      if (whole) {
        if (ghost(mesh, hit.instanceId)) continue;
        return true;
      }
      p.copy(hit.point).applyMatrix4(camera.matrixWorldInverse);
      if ((hit.uv && hit.uv.y < 0) || !inOpening(house)) return true;
    }
  }
  return false;
}

// An instanced draw normally submits every copy, even when only one tree
// touches the camera. The mirror and player camera each select their own
// visible copies. Follow those with the extra shadow casters. The slot used
// for a chop or shake must follow the matrix and its colour through a swap.
export class InstanceOrder {
  readonly targets: ({ instance: number } | undefined)[] = [];
  private main?: T.Camera;
  private visible = 0;
  private shadow?: T.Camera;
  private casters = 0;
  private saved = -1;
  readonly canopy: boolean;
  clip?: number;
  private readonly old = new T.Matrix4();
  private readonly tint = new T.Color();
  private readonly other = new T.Color();

  constructor(canopy = false) {
    this.canopy = canopy;
  }

  attach(mesh: T.InstancedMesh): void {
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      if (camera === this.main) {
        this.saved = mesh.count;
        mesh.count = this.visible;
        if (this.clip !== undefined) renderer.state.enable(this.clip);
      }
    };
    mesh.onBeforeShadow = (_renderer, _scene, _eye, light) => {
      if (light === this.shadow) {
        this.saved = mesh.count;
        mesh.count = this.casters;
      }
    };
    mesh.onAfterRender = (renderer) => {
      if (this.saved >= 0 && this.clip !== undefined) renderer.state.disable(this.clip);
      this.restore(mesh);
    };
    mesh.onAfterShadow = () => this.restore(mesh);
  }

  private restore(mesh: T.InstancedMesh) {
    if (this.saved >= 0) mesh.count = this.saved;
    this.saved = -1;
  }

  start(camera?: T.Camera, shadow?: T.Camera): void {
    this.clip = undefined;
    this.main = camera;
    this.shadow = shadow;
    this.casters = 0;
    this.visible = 0;
  }

  cast(mesh: T.InstancedMesh, i: number, matrix: T.Matrix4): number {
    return this.move(mesh, i, this.casters++, matrix);
  }
  include(mesh: T.InstancedMesh, i: number, matrix: T.Matrix4): number {
    // A visible tree belongs to both passes. Put it in the shadow range
    // first, then move it to the front without losing the displaced tree.
    const slot = this.shadow ? this.cast(mesh, i, matrix) : i;
    return this.move(mesh, slot, this.visible++, matrix);
  }
  private move(mesh: T.InstancedMesh, i: number, j: number, matrix: T.Matrix4): number {
    if (j === i) return i;
    mesh.getMatrixAt(j, this.old);
    mesh.setMatrixAt(j, matrix);
    mesh.setMatrixAt(i, this.old);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.getColorAt(i, this.tint);
      mesh.getColorAt(j, this.other);
      mesh.setColorAt(j, this.tint);
      mesh.setColorAt(i, this.other);
      mesh.instanceColor.needsUpdate = true;
    }
    const a = this.targets[i],
      b = this.targets[j];
    if (a) a.instance = j;
    if (b) b.instance = i;
    this.targets[i] = b;
    this.targets[j] = a;
    return j;
  }
}

// Instance batches span the whole view. Sorting a transparent batch by its
// centre cannot tell a tree behind the hero from the one in front. Leave the
// original mesh opaque and blend just the narrow strip around each opening,
// after the whole background has written depth. Reuse the instance buffers.
export class Sightlines {
  private readonly matrix = new T.Matrix4();
  private readonly view = new T.Matrix4();
  private readonly tint = new T.Color();
  private readonly shade = new T.Vector3();
  private readonly centre = new T.Vector3();
  private readonly size = new T.Vector3();
  private readonly projected = new T.Vector3();
  private readonly extent = new T.Vector3();
  private readonly frustum = new T.Frustum();
  private readonly bounds = new T.Box3();
  private readonly slices = new Map<T.InstancedMesh, FringeIndex>();
  private readonly overlays = new Map<T.InstancedMesh, T.InstancedMesh>();
  private readonly shells = new Map<T.InstancedMesh, T.InstancedMesh>();
  private planes?: ScenicPaint['planes'];
  private beginEdge = (renderer: T.WebGLRenderer) => {
    if (!this.planes) return;
    renderer.state.enable(this.planes.near);
    renderer.state.enable(this.planes.far);
  };
  private endEdge = (renderer: T.WebGLRenderer) => {
    if (!this.planes) return;
    renderer.state.disable(this.planes.far);
    renderer.state.disable(this.planes.near);
  };

  private crosses(point: T.Vector4): boolean {
    // Half-extents of the shader's widest ellipse, plus moving leaves.
    const { x, y, z } = this.projected;
    const e = this.extent;
    return (
      z + e.z + 0.1 > point.z + 0.15 &&
      Math.abs(x - point.x) <= e.x + 1.18 * point.w + 0.1 &&
      Math.abs(y - point.y) <= e.y + 1.67 * point.w + 0.1
    );
  }

  private crossesPerspective(point: T.Vector4): boolean {
    const p = this.projected,
      e = this.extent;
    if (p.z + e.z + 0.1 <= point.z + 0.15 || point.z >= -0.001) return false;
    const near = p.z + e.z;
    if (near >= -0.001) return true;
    const far = p.z - e.z;
    const a = point.z / near,
      b = point.z / far;
    const x0 = Math.min((p.x - e.x) * a, (p.x - e.x) * b, (p.x + e.x) * a, (p.x + e.x) * b);
    const x1 = Math.max((p.x - e.x) * a, (p.x - e.x) * b, (p.x + e.x) * a, (p.x + e.x) * b);
    const y0 = Math.min((p.y - e.y) * a, (p.y - e.y) * b, (p.y + e.y) * a, (p.y + e.y) * b);
    const y1 = Math.max((p.y - e.y) * a, (p.y - e.y) * b, (p.y + e.y) * a, (p.y + e.y) * b);
    return (
      x0 <= point.x + 1.18 * point.w + 0.3 &&
      x1 >= point.x - 1.18 * point.w - 0.3 &&
      y0 <= point.y + 1.67 * point.w + 0.3 &&
      y1 >= point.y - 1.67 * point.w - 0.3
    );
  }

  update(
    mesh: T.InstancedMesh,
    camera: T.Camera,
    paint: ScenicPaint,
    order?: InstanceOrder,
    sun?: T.DirectionalLight,
    singleSample = false,
  ): void {
    const whole = paint.whole.value && paint.focus.value.w > 0;
    this.planes = !whole && singleSample && camera instanceof T.PerspectiveCamera ? paint.planes : undefined;
    let edge = this.overlays.get(mesh);
    if (edge) {
      edge.visible = false;
      edge.count = 0;
      const shell = this.shells.get(edge);
      if (shell) shell.visible = false;
    }
    const focus = paint.focus.value;
    const box = mesh.geometry.boundingBox;
    if (!box || !(camera instanceof T.OrthographicCamera || camera instanceof T.PerspectiveCamera)) {
      order?.start();
      order = undefined;
    }
    order?.start(camera, sun?.shadow.camera);
    if (!mesh.visible || (!focus.w && !order) || !box) return;
    const perspective = camera instanceof T.PerspectiveCamera;
    const trim = !whole && singleSample && perspective && order && !mesh.name.startsWith('windmill-');
    const limit = trim ? openingLimit(camera, paint) : 0;
    if (perspective) this.frustum.setFromProjectionMatrix(camera.projectionMatrix);
    const projection = camera.projectionMatrix.elements;
    const sx = Math.abs(projection[0]),
      sy = Math.abs(projection[5]);
    if (sun && order)
      this.shade.subVectors(sun.target.position, sun.position).transformDirection(camera.matrixWorldInverse);
    box.getCenter(this.centre);
    const { x, y, z } = box.getSize(this.size).multiplyScalar(0.5);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, this.matrix);
      this.view.multiplyMatrices(camera.matrixWorldInverse, this.matrix);
      this.projected.copy(this.centre).applyMatrix4(this.view);
      const a = this.view.elements;
      this.extent.set(
        Math.abs(a[0]) * x + Math.abs(a[4]) * y + Math.abs(a[8]) * z,
        Math.abs(a[1]) * x + Math.abs(a[5]) * y + Math.abs(a[9]) * z,
        Math.abs(a[2]) * x + Math.abs(a[6]) * y + Math.abs(a[10]) * z,
      );
      let slot = i;
      if (order) {
        if (perspective) {
          this.bounds.min.copy(this.projected).sub(this.extent).addScalar(-0.3);
          this.bounds.max.copy(this.projected).add(this.extent).addScalar(0.3);
          // A tree entirely inside the camera cutaway would discard every
          // pixel in both passes. Keep it in the light's list only. Boxes
          // already contain the maximum wind displacement.
          const inside = !whole && focus.w > 0 && focus.z < -0.5 && this.bounds.min.z > Math.max(-2.35, focus.z + 1.1);
          if (inside || !this.frustum.intersectsBox(this.bounds)) {
            // A whole grove may share this batch. Keep the hidden trees
            // which actually reach the shadow map, including wind motion.
            if (
              sun?.shadow
                .getFrustum()
                .intersectsBox(this.bounds.copy(box).applyMatrix4(this.matrix).expandByScalar(0.32))
            )
              order.cast(mesh, i, this.matrix);
            continue;
          }
          // Clip large sprays of leaves before shading them. Keep walls
          // and props on their exact original seams and depth values.
          if (trim && order.canopy && focus.w && this.bounds.max.z > limit) order.clip = paint.planes?.near;
          // The solid draw would throw every point of a ghost away again.
          // Leave it out, and keep its shadow.
          if (!whole || paint.opacityAt(this.matrix.elements[12]!, this.matrix.elements[14]!) >= 1)
            slot = order.include(mesh, i, this.matrix);
          else if (sun) slot = order.cast(mesh, i, this.matrix);
        } else {
          // Orthographic clip planes in camera space, including view offsets.
          // Leave a margin for the wind displacement applied in the shader.
          const px = this.projected.x * projection[0] + projection[12],
            py = this.projected.y * projection[5] + projection[13];
          const offX = Math.abs(px) - 1 - this.extent.x * sx;
          const offY = Math.abs(py) - 1 - this.extent.y * sy;
          if (offX > 0.24 * sx || offY > 0.24 * sy) {
            // Sunlight is parallel. Beyond a generous border a tree can only
            // shade the picture if the light travels back towards it on every
            // axis it is outside. Keep the full up-sun reach, even at dusk.
            if (
              sun &&
              (offX <= 1.8 * sx || px * projection[0] * this.shade.x < 0) &&
              (offY <= 1.8 * sy || py * projection[5] * this.shade.y < 0)
            )
              order.cast(mesh, i, this.matrix);
            continue;
          }
          slot = order.include(mesh, i, this.matrix);
        }
      }
      if (!focus.w) continue;
      if (whole) {
        const opacity = paint.opacityAt(this.matrix.elements[12]!, this.matrix.elements[14]!);
        if (opacity >= 1 || opacity <= 0) continue;
      } else if (trim) {
        const e = this.extent,
          p = this.projected;
        if (!reachesOpening(p, e.x + 0.3, e.y + 0.3, p.z - e.z - 0.3, Math.min(limit, p.z + e.z + 0.3), paint))
          continue;
      } else {
        let hit = perspective ? this.crossesPerspective(focus) : this.crosses(focus);
        for (let j = 0; !hit && j < paint.companionCount.value; j++)
          hit = perspective
            ? this.crossesPerspective(paint.companions.value[j]!)
            : this.crosses(paint.companions.value[j]!);
        if (!hit) continue;
      }
      if (!edge) {
        edge = new T.InstancedMesh(mesh.geometry, paint.fringe, mesh.instanceMatrix.count);
        edge.name = 'Sightline';
        if (order?.canopy) {
          edge.onBeforeRender = this.beginEdge;
          edge.onAfterRender = this.endEdge;
        }
        edge.layers.set(1); // Leave the water's reflection intact.
        edge.frustumCulled = false;
        edge.receiveShadow = true;
        edge.count = 0;
        edge.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.add(edge);
        this.overlays.set(mesh, edge);
      }
      edge.setMatrixAt(edge.count, this.matrix);
      // A single shader covers plain walls and coloured leaves. Switching
      // between them for the first time must not stall a moving camera.
      if (mesh.instanceColor) mesh.getColorAt(slot, this.tint);
      else this.tint.setRGB(1, 1, 1);
      edge.setColorAt(edge.count, this.tint);
      edge.count++;
    }
    if (edge?.count) {
      // A ghost blends over the water and the mist that are behind it.
      edge.renderOrder = whole ? GHOST_ORDER : 0;
      if (whole) this.shell(mesh, edge, paint);
      edge.geometry = mesh.geometry;
      if (trim && edge.count === 1 && (mesh.geometry.index?.count ?? 0) > 3 * 960) {
        let slice = this.slices.get(mesh);
        if (!slice) {
          slice = new FringeIndex(mesh.geometry);
          this.slices.set(mesh, slice);
        }
        edge.getMatrixAt(0, this.matrix);
        slice.update(this.matrix, camera, paint);
        edge.geometry = slice.geometry;
        if (!edge.geometry.drawRange.count) return;
      }
      edge.visible = true;
      edge.instanceMatrix.needsUpdate = true;
      if (edge.instanceColor) edge.instanceColor.needsUpdate = true;
    }
  }

  /** The depth of the ghosts, just before their colour. */
  private shell(mesh: T.InstancedMesh, edge: T.InstancedMesh, paint: ScenicPaint): void {
    let shell = this.shells.get(edge);
    if (!shell) {
      shell = new T.InstancedMesh(mesh.geometry, paint.shell, 0);
      shell.name = 'Ghost depth';
      shell.layers.set(1);
      shell.frustumCulled = false;
      shell.receiveShadow = true;
      shell.renderOrder = GHOST_ORDER - 0.1;
      shell.instanceMatrix = edge.instanceMatrix;
      mesh.add(shell);
      this.shells.set(edge, shell);
    }
    shell.instanceColor = edge.instanceColor;
    shell.count = edge.count;
    shell.visible = true;
  }

  release(mesh: T.InstancedMesh) {
    const edge = this.overlays.get(mesh);
    if (!edge) return;
    const shell = this.shells.get(edge);
    if (shell) {
      // Its instance buffers belong to the coloured ghost.
      mesh.remove(shell);
      shell.dispose();
      this.shells.delete(edge);
    }
    mesh.remove(edge);
    edge.dispose();
    this.overlays.delete(mesh);
    this.slices.get(mesh)?.dispose();
    this.slices.delete(mesh);
  }
}
