import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import aliasData from '../src/game/assetAliases.json';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/game/hdAtlas.ts', () => ({ syncHd: () => undefined, hdForget: () => undefined }));

const aliases = aliasData.aliases as Record<string, string>;
const hashes = aliasData.canonicalSha256 as Record<string, string>;
const assetRoot = resolve(import.meta.dirname, '../public/assets');

afterEach(() => vi.unstubAllGlobals());

describe('shared asset aliases', () => {
  it('keeps each canonical image at the verified hash and leaves no stale duplicate', () => {
    const targets = new Set(Object.values(aliases));
    expect([...targets].sort()).toEqual(Object.keys(hashes).sort());
    for (const target of targets) {
      const bytes = readFileSync(resolve(assetRoot, target));
      expect(createHash('sha256').update(bytes).digest('hex'), target).toBe(hashes[target]);
    }
    for (const [name, target] of Object.entries(aliases)) {
      expect(aliases[target]).toBeUndefined();
      expect(existsSync(resolve(assetRoot, name)), `${name} was regenerated; review the alias`).toBe(false);
      expect(existsSync(resolve(assetRoot, target))).toBe(true);
    }
  });

  it('fetches canonical ground and face URLs and leaves unrelated URLs alone', async () => {
    const fetcher = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['fixture']) }));
    const image = { width: 1, height: 1 };
    vi.stubGlobal('fetch', fetcher);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => image),
    );
    const { BASE, getBitmap } = await import('../src/game/assets.ts');
    for (const source of Object.keys(aliases)) {
      expect(await getBitmap(BASE + source)).toBe(image);
      expect(fetcher).toHaveBeenLastCalledWith(BASE + aliases[source]);
    }
    const other = BASE + 'ground/water.webp';
    expect(await getBitmap(other)).toBe(image);
    expect(fetcher).toHaveBeenLastCalledWith(other);
    expect(await getBitmap('https://example.test/assets/ground/mine2/n/0_3.webp')).toBe(image);
    expect(fetcher).toHaveBeenLastCalledWith('https://example.test/assets/ground/mine2/n/0_3.webp');
  });
});
