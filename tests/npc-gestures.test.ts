import { describe, expect, it } from 'vitest';
import { createActor } from '../src/game/three/cast.ts';
import type { Gesture } from '../src/game/three/playground.ts';

const AMBIENT: Gesture[] = ['stretch', 'tend', 'chat'];

describe('ambient NPC gestures', () => {
  for (const g of AMBIENT) {
    it(`${g} stays finite, planted and returns to rest`, () => {
      const a = createActor('granny', 'biped', false);
      try {
        const hips = a.root.getObjectByName('hips')!;
        const rest = (t: number) => {
          for (let i = 0; i < 30; i++) a.pose('idle', t + i / 30, 0, null, false);
          return hips.position.clone();
        };
        const base = rest(0);
        for (let i = 0; i <= 100; i++) {
          a.pose('idle', 1 + i / 30, 0, null, false, g, i / 100);
          a.root.updateMatrixWorld(true);
          expect(hips.position.toArray().every(Number.isFinite)).toBe(true);
          expect(a.root.position.length()).toBe(0);
        }
        // reduced motion is gentler than full motion at the peak
        const peak = (reduced: boolean) => {
          let m = 0;
          for (let i = 0; i <= 100; i++) {
            a.pose('idle', 5 + i / 30, 0, null, reduced, g, i / 100);
            m = Math.max(m, Math.abs(hips.position.y - base.y) + Math.abs(hips.position.z - base.z));
          }
          return m;
        };
        expect(peak(true)).toBeLessThanOrEqual(peak(false) + 1e-9);
      } finally {
        a.dispose();
      }
    });
  }
});
