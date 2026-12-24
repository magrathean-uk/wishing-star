import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  readSurface,
  surfaceKeys,
  surfacePaths,
  surfaceSize,
  type SurfaceKey,
} from '../src/game/three/terrainCompression.ts';
import sources from '../src/game/three/textures/astc/sources.json';

function bytes(key: SurfaceKey) {
  const file = readFileSync('src/game/three/textures/astc/' + key + '.ktx');
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

describe('optional terrain textures', () => {
  it('keeps every mip from each current atlas in a quarter of the original pixel storage', () => {
    let compressed = 0,
      rgba = 0;
    expect(Object.keys(sources)).toHaveLength(surfaceKeys.length);
    for (const [path, digest] of Object.entries(sources)) {
      expect(
        createHash('sha256').update(readFileSync(path)).digest('hex'),
        path + ' changed. Run npm run astc:3d',
      ).toBe(digest);
    }
    for (const key of surfaceKeys) {
      const size = surfaceSize(key);
      const levels = readSurface(key, bytes(key))!;
      expect(levels.length).toBe(1 + Math.floor(Math.log2(size)));
      for (const [i, mip] of levels.entries()) {
        expect(mip.width).toBe(size >> i);
        expect(mip.height).toBe(mip.width);
        expect(mip.data.byteLength).toBe(16 * Math.ceil(mip.width / 4) ** 2);
        compressed += mip.data.byteLength;
        rgba += mip.width * mip.height * 4;
      }
    }
    // Odd dimensions and mips smaller than a single tile need padding.
    expect(compressed / rgba).toBeLessThan(0.252);
  });
  it('rejects truncated headers, missing or malformed levels and the wrong colour profile', () => {
    const data = bytes('hedge');
    for (const n of [0, 15, 63, 64, 65, data.byteLength - 1]) {
      expect(readSurface('hedge', data.slice(0, n))).toBeUndefined();
    }
    expect(readSurface('blockgrass', data)).toBeUndefined();
    for (const at of [0, 12, 28, 48, 56, 64, data.byteLength - 20]) {
      const copy = data.slice(0);
      const v = new DataView(copy);
      v.setUint8(at, v.getUint8(at) ^ 255);
      expect(readSurface('hedge', copy)).toBeUndefined();
    }
  });
  it('accepts only eight local, content-addressed map names', () => {
    const tokens = surfaceKeys.map((_, i) => 'abcdef01234' + i);
    expect(surfacePaths(tokens.join(' '))).toEqual(tokens.map((t, i) => 'assets/terrain-' + i + '-' + t + '.ktx'));
    const whole = surfaceKeys.map((_, i) => String(i).repeat(64));
    expect(surfacePaths(whole.join(' '))).toEqual(whole.map((t) => 'assets/immutable/' + t + '.ktx'));
    for (const bad of [
      [...tokens.slice(1), whole[0]].join(' '),
      '',
      tokens.slice(1).join(' '),
      tokens.join(' ') + ' aa',
      'https://test.invalid',
      tokens.join(' ').replace('abc', '../'),
    ])
      expect(surfacePaths(bad)).toEqual([]);
  });
});
