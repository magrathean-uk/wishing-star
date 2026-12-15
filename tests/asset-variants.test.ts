import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readAssetVariants } from '../src/game/assetCatalog.ts';

const assets = resolve(import.meta.dirname, '../public/assets');
const raw = JSON.parse(readFileSync(resolve(assets, 'variants/index.json'), 'utf8'));

describe('ground AVIF variants', () => {
  it('ships the measured empty manifest and retains both seasons and cottage fallback', () => {
    expect(readAssetVariants(raw)).toEqual({});
    for (const path of ['ground/cottage/n/0_1.webp', 'ground/island/n/8_9.webp', 'ground/island/s/9_10.webp'])
      expect(existsSync(resolve(assets, path)), path).toBe(true);
  });

  it('rejects unsafe and non-AVIF replacement paths', () => {
    expect(
      readAssetVariants({
        variants: {
          'ground/cottage/n/0_1.webp': '../outside.avif',
          'ground/island/s/9_10.webp': 'immutable/other.webp',
        },
      }),
    ).toEqual({});
  });
});
