import * as T from 'three';
import type { ScenicPaint } from './sculpt.ts';

/** The nearest depth that can survive the camera cut in ScenicPaint. */
export function openingLimit(camera: T.PerspectiveCamera, paint: ScenicPaint) {
  const z = paint.focus.value.z;
  return z < -0.5 ? Math.min(-camera.near, Math.max(-2.35, z + 1.1)) : -camera.near;
}

// A box may straddle the camera or extend behind a passenger. Only the
// section between the camera cut and that passenger can be translucent.
// Enclose the widest ellipse at both ends of this clipped interval.
export function reachesOpening(p: T.Vector3, ex: number, ey: number, far: number, near: number, paint: ScenicPaint) {
  if (near < far || near <= paint.openingDepth.value) return false;
  for (let j = -1; j < paint.companionCount.value; j++) {
    const q = j < 0 ? paint.focus.value : paint.companions.value[j]!;
    const end = q.z + (j < 0 ? 0.15 : 0.42);
    if (near <= end) continue;
    const f = Math.max(far, end) / q.z,
      t = near / q.z;
    const l = q.x - q.w * 1.18,
      r = q.x + q.w * 1.18;
    if (p.x + ex < Math.min(l * t, l * f) || p.x - ex > Math.max(r * t, r * f)) continue;
    const b = q.y - q.w * 1.67,
      u = q.y + q.w * 1.67;
    if (p.y + ey >= Math.min(b * t, b * f) && p.y - ey <= Math.max(u * t, u * f)) return true;
  }
  return false;
}

// A single branch or wall can touch the opening while the rest of a
// large tree or building is nowhere near it. Keep the exact triangles in
// paint order. Only the second, transparent draw uses the shorter list.
const stride = 3 * 96;
export class FringeIndex {
  readonly geometry = new T.BufferGeometry();
  private readonly groups: { centre: T.Vector3; half: T.Vector3 }[] = [];
  private readonly original: T.TypedArray;
  private readonly indices: T.BufferAttribute;
  private readonly view = new T.Matrix4();
  private readonly position = new T.Vector3();
  private readonly active: Uint8Array;
  constructor(source: T.BufferGeometry) {
    const raw = (this.original = source.index!.array);
    for (const [key, attr] of Object.entries(source.attributes)) this.geometry.setAttribute(key, attr);
    this.indices = new T.BufferAttribute(raw.slice(), 1).setUsage(T.DynamicDrawUsage);
    this.geometry.setIndex(this.indices);
    const pos = source.getAttribute('position');
    const box = new T.Box3(),
      p = new T.Vector3();
    for (let i = 0; i < raw.length; i += stride) {
      box.makeEmpty();
      const end = Math.min(i + stride, raw.length);
      for (let j = i; j < end; j++) box.expandByPoint(p.fromBufferAttribute(pos, raw[j]));
      // Wind offsets a branch by at most (0.051,0,0.022) locally.
      this.groups.push({
        centre: box.getCenter(new T.Vector3()),
        half: box.getSize(new T.Vector3()).multiplyScalar(0.5).addScalar(0.09),
      });
    }
    this.active = new Uint8Array(this.groups.length).fill(1);
  }
  update(instance: T.Matrix4, camera: T.PerspectiveCamera, paint: ScenicPaint) {
    const a = this.view.multiplyMatrices(camera.matrixWorldInverse, instance).elements;
    const limit = openingLimit(camera, paint);
    const p = this.position;
    let changed = false;
    for (let i = 0; i < this.groups.length; i++) {
      const { centre, half: h } = this.groups[i]!;
      p.copy(centre).applyMatrix4(this.view);
      const ez = Math.abs(a[2]) * h.x + Math.abs(a[6]) * h.y + Math.abs(a[10]) * h.z;
      const near = Math.min(limit, p.z + ez),
        far = p.z - ez;
      let hit = 0;
      if (near >= far && near > paint.openingDepth.value) {
        const ex = Math.abs(a[0]) * h.x + Math.abs(a[4]) * h.y + Math.abs(a[8]) * h.z;
        const ey = Math.abs(a[1]) * h.x + Math.abs(a[5]) * h.y + Math.abs(a[9]) * h.z;
        if (reachesOpening(p, ex, ey, far, near, paint)) hit = 1;
      }
      if (this.active[i] !== hit) {
        changed = true;
        this.active[i] = hit;
      }
    }
    if (!changed) return;
    const dest = this.indices.array;
    let count = 0;
    for (let i = 0; i < this.active.length; ) {
      if (!this.active[i]) {
        i++;
        continue;
      }
      const first = i * stride;
      while (this.active[i]) i++;
      const end = Math.min(i * stride, this.original.length);
      dest.set(this.original.subarray(first, end), count);
      count += end - first;
    }
    this.geometry.setDrawRange(0, count);
    if (count) {
      this.indices.clearUpdateRanges();
      this.indices.addUpdateRange(0, count);
      this.indices.needsUpdate = true;
    }
  }
  dispose() {
    // These attributes still belong to the solid mesh.
    for (const key of Object.keys(this.geometry.attributes)) this.geometry.deleteAttribute(key);
    this.geometry.dispose();
  }
}
