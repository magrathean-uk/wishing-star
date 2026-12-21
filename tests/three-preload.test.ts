import { describe, it, expect, vi } from 'vitest';
import { content } from '../src/data/content.ts';
import { Elevation, Land } from '../src/game/three/land.ts';
import { patchData, type PreparedPatch, type RequestPatch } from '../src/game/three/patchData.ts';
import { Terrain, type Surfaces } from '../src/game/three/terrain.ts';

const pool = vi.hoisted(() => ({ current: undefined as undefined | TestWorker }));
class TestWorker {
  map?: Elevation;
  jobs: number[] = [];
  ready?: PreparedPatch;
  onmessage?: (message: { data: PreparedPatch }) => void;
  onerror?: (event: Event) => void;
  terminated = false;
  constructor() {
    pool.current = this;
  }
  postMessage(req: RequestPatch) {
    if ('map' in req) {
      const { area, cells, width } = structuredClone(req.map);
      this.map = new Elevation(area, width, cells);
    } else {
      this.jobs.push(req.key);
      this.ready = { key: req.key, data: patchData(this.map!, req.key, req.sub) };
    }
  }
  deliver() {
    this.onmessage?.({ data: this.ready! });
  }
  terminate() {
    this.terminated = true;
  }
}
vi.mock('../src/game/three/landscape.worker.ts?worker&inline', () => ({
  get default() {
    return TestWorker;
  },
}));

describe('island terrain streaming', () => {
  it('makes the same vertices at an island edge, a cliff and the river without gameplay state', () => {
    const land = new Land(content.areas.island!);
    const { area, width, cells } = structuredClone(land.snapshot());
    expect(Object.keys(area).sort()).toEqual(['h', 'id', 'indoor', 'region', 'terrain', 'w']);
    const grid = new Elevation(area, width, cells);
    for (const key of [9013, 8, 4004])
      for (const sub of [2, 3, 4]) {
        const expected = patchData(land, key, sub);
        const result = patchData(grid, key, sub);
        for (const name of ['pos', 'normals', 'colors', 'lawn', 'indices'] as const) {
          expect(Buffer.compare(Buffer.from(result[name]!.buffer), Buffer.from(expected[name]!.buffer))).toBe(0);
        }
      }
  });
  it('orders the next patch by movement, rejects late replies and never blocks a jump', () => {
    vi.stubGlobal('Worker', TestWorker);
    const terrain = new Terrain(new Land(content.areas.island!), {} as Surfaces, false);
    try {
      terrain.update(39, 42, 4);
      terrain.update(41, 42, 4);
      terrain.update(41, 42, 4);
      terrain.update(41, 42, 4);
      const worker = pool.current!;
      expect(worker.jobs).toEqual([3004]);
      terrain.update(47, 42, 4);
      const n = terrain.root.children.length;
      expect(terrain.root.children.filter((x) => x.visible)).toHaveLength(2);
      worker.deliver();
      expect(terrain.root.children).toHaveLength(n);
      terrain.update(47, 42, 4);
      terrain.update(122, 87, 4);
      const after = terrain.root.children.slice();
      worker.deliver();
      expect(terrain.root.children).toEqual(after);
      terrain.update(122, 87, 4);
      const before = terrain.root.children.length;
      worker.deliver();
      expect(terrain.root.children).toHaveLength(before + 1);
      terrain.update(122, 87, 4);
      worker.onerror?.(new Event('error'));
      expect(worker.terminated).toBe(true);
      terrain.update(122, 87, 4);
      expect(terrain.root.children).toHaveLength(before + 2);
      terrain.dispose();
      worker.deliver();
      expect(terrain.root.children).toHaveLength(0);
    } finally {
      terrain.dispose();
      vi.unstubAllGlobals();
    }
  });
});
