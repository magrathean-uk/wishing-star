import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { surfaceKeys, surfacePaths } from '../src/game/three/terrainCompression.ts';
import { addTerrain } from '../tools/preview/terrain.ts';
import { immutableManifest } from '../tools/release/sw-manifest.ts';

let out: string;
beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), 'hosted-terrain-'));
  writeFileSync(join(out, 'index.html'), '<html><head><title>TEST</title></head></html>');
});
afterEach(() => rmSync(out, { recursive: true, force: true }));
const offered = () =>
  /<meta name="star-terrain" content="([^"]*)">/.exec(readFileSync(join(out, 'index.html'), 'utf8'))![1]!;

it('offers the terrain maps of a hosted game under names that its cache accepts', async () => {
  await addTerrain('.', out, ['index.html'], true);
  const paths = surfacePaths(offered());
  expect(paths).toHaveLength(surfaceKeys.length);
  expect(Object.keys(immutableManifest({}, out)).sort()).toEqual([...paths].sort());
});
it('keeps the short names of the previews', async () => {
  await addTerrain('.', out);
  const paths = surfacePaths(offered());
  expect(paths).toHaveLength(surfaceKeys.length);
  expect(paths.every((p) => /^assets\/terrain-\d-[a-f0-9]{12}\.ktx$/.test(p) && existsSync(join(out, p)))).toBe(true);
});
