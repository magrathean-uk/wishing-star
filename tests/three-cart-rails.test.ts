import { describe, expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import { railPath, HALF_GAUGE } from '../src/game/three/mineRails.ts';

describe('cart tracks in the world', () => {
  for (const id of ['island', 'mine1', 'mine2']) {
    const area = content.areas[id]!;
    const car = area.objects.find((o) => o.type === 'minecart')!;
    const x = car.x + 1,
      z = car.y + 0.5;
    const path = railPath(car.d!);
    it('puts both axles on a straight piece of track in ' + id, () => {
      expect(path[0]![0]).toBeLessThan(-0.54);
      expect(path[1]![0]).toBeGreaterThan(0.54);
      expect(path[0]![1]).toBe(0);
      expect(path[1]![1]).toBe(0);
    });
    it('keeps wheel and sleeper clearance to the next connection in ' + id, () => {
      const rocks = area.objects.filter((o) => o.type === 'rock' || o.type === 'crystal' || o.type === 'torch_stand');
      let clearance = Infinity;
      let wall = false;
      for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i - 1]!,
          [bx, bz] = path[i]!,
          length = Math.hypot(bx - ax, bz - az);
        const nx = (az - bz) / length,
          nz = (bx - ax) / length;
        for (let j = 0; j <= Math.ceil(length * 10); j++) {
          const t = j / Math.ceil(length * 10);
          const px = x + ax + (bx - ax) * t,
            pz = z + az + (bz - az) * t;
          for (const d of [-0.46, 0, 0.46]) {
            if (area.terrain[Math.floor(pz + nz * d)]![Math.floor(px + nx * d)] === 'r') wall = true;
          }
          for (const o of rocks) clearance = Math.min(clearance, Math.hypot(px - o.x - 0.5, pz - o.y - 0.5));
        }
      }
      expect(clearance).toBeGreaterThan(0.51 + HALF_GAUGE + 0.13);
      expect(wall).toBe(false);
      const [dx, dz] = path.at(-1)!;
      if (id === 'mine2') {
        const rail = area.objects.find(
          (o) => o.type === 'rail' && o.x === Math.floor(x + dx) && o.y === Math.floor(z + dz),
        )!;
        expect(rail).toBeDefined();
        expect(z + dz).toBeCloseTo(rail.y + 0.5);
      } else {
        const door = area.doors.find((d) => d.x === Math.floor(x + dx) && d.y === Math.floor(z + dz));
        expect(door?.to).toBe(id === 'island' ? 'mine1' : 'mine2');
      }
    });
  }
});
