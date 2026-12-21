import { describe, expect, it } from 'vitest';
import { OrbitGesture } from '../src/game/three/gesture.ts';

describe('orbit gesture ownership', () => {
  it('keeps taps and rejects a release displaced without a move event', () => {
    expect(new OrbitGesture(0, 0).end(5, 5)).toBe(true);
    expect(new OrbitGesture(0, 0).end(0, 20)).toBe(false);
  });
  it('orbits in both axes and never clicks after a drag returns', () => {
    const g = new OrbitGesture(20, 20);
    expect(g.move(24, 24)).toBeNull();
    expect(g.move(35, 40)).toEqual([11, 16]);
    expect(g.move(20, 20)).toEqual([-15, -20]);
    expect(g.end(20, 20)).toBe(false);
  });
});

import { PerspectiveCamera, Vector3 } from 'three';
import { floorAt } from '../src/game/three/pointer.ts';
import type { CameraRig } from '../src/game/three/camera.ts';
import type { Land } from '../src/game/three/land.ts';

describe('perspective floor picking', () => {
  it('round trips points in front of the camera and rejects the sky', () => {
    const camera = new PerspectiveCamera(52, 16 / 9, 0.1, 100);
    camera.position.set(4, 4, 8);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const rig = { camera, offsetX: 0, offsetZ: 0 } as unknown as CameraRig;
    const land = { height: () => 0 } as unknown as Land;
    for (const [x, z] of [
      [0, 0],
      [2, -1],
      [-2, 1],
    ]) {
      const point = new Vector3(x, 0, z).project(camera);
      const result = floorAt(rig, land, { x: (point.x + 1) * 960, y: (1 - point.y) * 540 });
      expect(result.x).toBeCloseTo(x, 6);
      expect(result.y).toBeCloseTo(z, 6);
    }
    const sky = floorAt(rig, land, { x: 960, y: -3000 });
    expect(Number.isFinite(sky.x)).toBe(false);
  });
});
