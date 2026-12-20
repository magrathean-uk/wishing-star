import * as T from 'three';
import type { ScenicPaint } from './sculpt.ts';

// An instanced draw normally submits every copy, even when only one tree
// touches the camera. Keep a run of on-screen copies at the front. Shadow
// casters and water reflections still see the complete set. The slot used
// for a chop or shake must follow the matrix and its colour through a swap.
export class InstanceOrder {
  readonly targets: ({ instance: number } | undefined)[] = [];
  private main?: T.Camera;
  private visible = 0;
  private saved = -1;
  private readonly old = new T.Matrix4();
  private readonly tint = new T.Color();
  private readonly other = new T.Color();

  attach(mesh: T.InstancedMesh): void {
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      if (camera === this.main) {
        this.saved = mesh.count;
        mesh.count = this.visible;
      }
    };
    mesh.onAfterRender = () => {
      if (this.saved >= 0) mesh.count = this.saved;
      this.saved = -1;
    };
  }

  start(camera?: T.Camera): void {
    this.main = camera;
    this.visible = 0;
  }

  include(mesh: T.InstancedMesh, i: number, matrix: T.Matrix4): number {
    const j = this.visible++;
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
  private readonly centre = new T.Vector3();
  private readonly size = new T.Vector3();
  private readonly projected = new T.Vector3();
  private readonly extent = new T.Vector3();
  private readonly overlays = new Map<T.InstancedMesh, T.InstancedMesh>();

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

  update(mesh: T.InstancedMesh, camera: T.Camera, paint: ScenicPaint, order?: InstanceOrder): void {
    let edge = this.overlays.get(mesh);
    if (edge) {
      edge.visible = false;
      edge.count = 0;
    }
    const focus = paint.focus.value;
    const box = mesh.geometry.boundingBox;
    if (!box || !(camera instanceof T.OrthographicCamera)) {
      order?.start();
      order = undefined;
    }
    order?.start(camera);
    if (!mesh.visible || (!focus.w && !order) || !box) return;
    const projection = camera.projectionMatrix.elements;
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
        // Orthographic clip planes in camera space, including view offsets.
        // Leave a margin for the wind displacement applied in the shader.
        if (
          Math.abs(this.projected.x * projection[0] + projection[12]) >
            1 + (this.extent.x + 0.24) * Math.abs(projection[0]) ||
          Math.abs(this.projected.y * projection[5] + projection[13]) >
            1 + (this.extent.y + 0.24) * Math.abs(projection[5])
        )
          continue;
        slot = order.include(mesh, i, this.matrix);
      }
      if (!focus.w) continue;
      let hit = this.crosses(focus);
      for (let j = 0; !hit && j < paint.companionCount.value; j++) hit = this.crosses(paint.companions.value[j]!);
      if (!hit) continue;
      if (!edge) {
        edge = new T.InstancedMesh(mesh.geometry, paint.fringe, mesh.instanceMatrix.count);
        edge.name = 'Sightline';
        edge.layers.set(1); // Leave the water's reflection intact.
        edge.frustumCulled = false;
        edge.receiveShadow = true;
        edge.count = 0;
        edge.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.add(edge);
        this.overlays.set(mesh, edge);
      }
      edge.setMatrixAt(edge.count, this.matrix);
      if (mesh.instanceColor) {
        mesh.getColorAt(slot, this.tint);
        edge.setColorAt(edge.count, this.tint);
      }
      edge.count++;
    }
    if (edge?.count) {
      edge.visible = true;
      edge.instanceMatrix.needsUpdate = true;
      if (edge.instanceColor) edge.instanceColor.needsUpdate = true;
    }
  }

  release(mesh: T.InstancedMesh) {
    const edge = this.overlays.get(mesh);
    if (!edge) return;
    mesh.remove(edge);
    edge.dispose();
    this.overlays.delete(mesh);
  }
}
