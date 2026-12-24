import { describe, expect, it } from 'vitest';
import {
  ARC_MAX_SEGMENTS,
  ARC_TOLERANCE,
  arcSegments,
  arcSweep,
  expandArcs,
  installGfxArcs,
} from '../src/game/gfxArcs.ts';

type Pt = { x: number; y: number };

// Path building as Phaser's GraphicsWebGLRenderer does it, for ARC, LINE_TO, MOVE_TO, BEGIN_PATH and CLOSE_PATH.
function paths(cmd: readonly number[]): Pt[][] {
  const out: Pt[][] = [];
  let last: Pt[] | null = null;
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]!;
    if (c === 1) {
      out.length = 0;
      last = null;
    } else if (c === 2) {
      if (last?.length) last.push(last[0]!);
    } else if (c === 4 || c === 5) {
      const p = { x: cmd[++i]!, y: cmd[++i]! };
      if (c === 4 && last) last.push(p);
      else {
        last = [p];
        out.push(last);
      }
    } else if (c === 6) i += 3;
    else if (c === 7) i += 2;
    else if (c === 8 || c === 9) {
      // fill or stroke: nothing to build
    } else if (c === 0) {
      const [x, y, r, s, e0, acw, over] = cmd.slice(i + 1, i + 8) as number[];
      i += 7;
      const e = arcSweep(s!, e0!, Boolean(acw));
      let it = 0;
      if (!last) {
        last = [{ x: x! + Math.cos(s!) * r!, y: y! + Math.sin(s!) * r! }];
        out.push(last);
        it += 0.01;
      }
      while (it < 1 + over!) {
        const a = e * it + s!;
        last.push({ x: x! + Math.cos(a) * r!, y: y! + Math.sin(a) * r! });
        it += 0.01;
      }
      last.push({ x: x! + Math.cos(e + s!) * r!, y: y! + Math.sin(e + s!) * r! });
    } else throw new Error('command ' + c);
  }
  return out;
}

const close = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-9;

describe('gfxArcs', () => {
  it('counts chords from radius and sweep within the tolerance', () => {
    expect(arcSegments(0, 50)).toBe(1);
    expect(arcSegments(Math.PI / 2, 12)).toBe(7);
    expect(arcSegments(Math.PI / 2, 24)).toBe(9);
    expect(arcSegments(Math.PI * 2, 1)).toBe(16);
    expect(arcSegments(Math.PI * 2, 100000)).toBe(ARC_MAX_SEGMENTS);
    for (const r of [0.5, 2, 6, 12, 24, 53, 120, 400]) {
      for (const sweep of [0.3, Math.PI / 2, Math.PI, Math.PI * 2]) {
        const n = arcSegments(sweep, r);
        const err = r * (1 - Math.cos(sweep / n / 2));
        if (n < ARC_MAX_SEGMENTS) expect(err).toBeLessThanOrEqual(ARC_TOLERANCE + 1e-12);
        expect(n).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('keeps the start, the end, the direction and the path joins of every arc', () => {
    const rounded = [
      1,
      7,
      0xffffff,
      1,
      5,
      22,
      10,
      4,
      108,
      10,
      0,
      108,
      22,
      12,
      -Math.PI / 2,
      0,
      0,
      0,
      4,
      120,
      50,
      0,
      108,
      50,
      12,
      0,
      Math.PI / 2,
      0,
      0,
      2,
      8,
    ];
    const circle = [1, 0, 50, 50, 20, 0, Math.PI * 2, 0, 0, 2, 8];
    const slice = [1, 5, 60, 60, 0, 60, 60, 53, Math.PI * 1.98, Math.PI * 2.24, 0, 0, 2, 9];
    const ccw = [1, 6, 4, 0, 1, 0, 10, 10, 30, Math.PI, Math.PI / 2, 1, 0.05, 9];
    const twoArcs = [1, 0, 0, 0, 10, 0, Math.PI, 0, 0, 0, 0, 0, 10, Math.PI, 0, 1, 0, 8];
    for (const cmd of [rounded, circle, slice, ccw, twoArcs]) {
      const before = paths(cmd);
      const after = paths(expandArcs(cmd, [], 2)!);
      expect(after.length).toBe(before.length);
      for (let p = 0; p < before.length; p++) {
        const a = before[p]!;
        const b = after[p]!;
        expect(close(a[0]!, b[0]!)).toBe(true);
        expect(close(a[a.length - 1]!, b[b.length - 1]!)).toBe(true);
        expect(b.length).toBeLessThan(a.length);
      }
    }
  });

  it('places every point on the original curve in the same order', () => {
    const cmd = [1, 0, 0, 0, 30, 0.4, 5.1, 0, 0, 8];
    const pts = paths(expandArcs(cmd, [], 1)!)[0]!;
    let prev = -Infinity;
    for (const p of pts) {
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(30, 9);
      let a = Math.atan2(p.y, p.x);
      if (a < 0.4 - 1e-9) a += Math.PI * 2;
      expect(a).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = a;
    }
  });

  it('copies other commands, follows SCALE and leaves buffers without arcs alone', () => {
    expect(expandArcs([1, 3, 0, 0, 10, 10], [], 1)).toBeNull();
    expect(expandArcs([99, 0, 0, 0, 10, 0, 1, 0, 0], [], 1)).toBeNull();
    const small = expandArcs([0, 0, 0, 10, 0, Math.PI / 2, 0, 0], [], 1)!.length;
    const big = expandArcs([14, 17, 4, 4, 0, 0, 0, 10, 0, Math.PI / 2, 0, 0, 15], [], 1)!.length;
    expect(big).toBeGreaterThan(small + 2);
  });

  it('keeps the joins of a wide see-through stroke close together', () => {
    const arc = [0, 0, 0, 26, 0, Math.PI / 2, 0, 0];
    const solid = expandArcs([6, 14, 0xffffff, 1, ...arc], [], 1)!.length;
    const glow = expandArcs([6, 14, 0xffffff, 0.45, ...arc], [], 1)!.length;
    expect(glow).toBeGreaterThan(solid);
    // 14 px wide over a quarter turn: 7 px x pi / 2 at half-pixel joins is 22 chords, never more than Phaser's 100
    expect((glow - 4) / 3 - 1).toBeGreaterThanOrEqual(22);
    expect((glow - 4) / 3 - 1).toBeLessThanOrEqual(100);
  });

  it('steps over a stroked triangle (six words) to reach the arc after it', () => {
    const tri = [11, 0, 0, 1, 0, 0, 1];
    const out = expandArcs([...tri, 0, 10, 10, 5, 0, Math.PI, 0, 0], [], 1)!;
    expect(out).not.toBeNull();
    expect(out.slice(0, 7)).toEqual(tri);
    expect(out[7]).toBe(4);
  });

  it('draws the expanded words, puts the real buffer back and redoes the points when the words change', () => {
    const seen: unknown[][] = [];
    class Graphics {
      commandBuffer: unknown[] = [];
      scaleX = 1;
      scaleY = 1;
      renderWebGL(_r: unknown, src: Graphics, _context?: unknown) {
        seen.push(src.commandBuffer.slice());
      }
    }
    installGfxArcs({ GameObjects: { Graphics } } as never);
    const g = new Graphics();
    const draw = () =>
      g.renderWebGL({ width: 3840, projectionWidth: 1920 } as never, g, {
        camera: { matrix: { a: 1, b: 0, c: 0, d: 1 } },
      } as never);
    g.commandBuffer = [1, 0, 0, 0, 12, 0, Math.PI * 2, false, 0, 8];
    const real = g.commandBuffer;
    draw();
    expect(g.commandBuffer).toBe(real);
    expect(seen[0]![1]).toBe(4);
    expect(seen[0]!.includes(0)).toBe(true); // a LINE_TO x of 0 is fine; there is no ARC id left at a command slot
    draw();
    expect(seen[1]).toEqual(seen[0]);
    g.commandBuffer[4] = 40;
    draw();
    expect(seen[2]!.length).toBeGreaterThan(seen[0]!.length);
    g.commandBuffer = [1, 3, 0, 0, 5, 5];
    draw();
    expect(seen[3]).toEqual([1, 3, 0, 0, 5, 5]);
  });
});
