import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { cutHash } from '../tools/art/packHd.ts';
import { load } from '../tools/art/imgutil.ts';
import { validateHd } from '../tools/check/validate.ts';

describe('HD standalone forestry validation', () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  async function fixture() {
    const root = mkdtempSync(join(tmpdir(), 'forestry-hd-validation-'));
    roots.push(root);
    const base = join(root, 'public/assets');
    for (const dir of ['hd', 'forestry', 'atlas', 'chars']) mkdirSync(join(base, dir), { recursive: true });
    const original = join(base, 'forestry/pine_crown.webp');
    await sharp({ create: { width: 5, height: 3, channels: 4, background: '#42a043ff' } })
      .webp({ lossless: true })
      .toFile(original);
    await sharp({ create: { width: 10, height: 6, channels: 4, background: '#42a043ff' } })
      .webp({ lossless: true })
      .toFile(join(base, 'hd/crown.webp'));
    const hash = cutHash(await load(original), { x: 0, y: 0, w: 5, h: 3 });
    const index = {
      k: 2,
      pages: {
        'crown-pine': [
          {
            img: 'crown.webp',
            w: 5,
            h: 3,
            persistent: true,
            frames: { __BASE: [0, 0, 5, 3] },
            hash1x: { __BASE: hash },
          },
        ],
      },
    };
    const save = () => writeFileSync(join(base, 'hd/index.json'), JSON.stringify(index));
    save();
    return { root, base, original, index, save };
  }

  it('checks the real original, its pixels and dense dimensions', async () => {
    const fileCache = sharp.cache().files.max;
    sharp.cache({ files: 0 });
    try {
      const { root, base, original } = await fixture();
      expect(await validateHd(root)).toEqual([]);
      await sharp({ create: { width: 5, height: 3, channels: 4, background: '#c00000ff' } })
        .webp({ lossless: true })
        .toFile(original);
      expect(await validateHd(root)).toEqual(
        expect.arrayContaining([expect.stringContaining('redrawn since packing')]),
      );
      await sharp({ create: { width: 2, height: 2, channels: 4, background: '#000000ff' } })
        .webp({ lossless: true })
        .toFile(join(base, 'hd/crown.webp'));
      expect(await validateHd(root)).toEqual(expect.arrayContaining([expect.stringContaining('not 10 x 6')]));
    } finally {
      sharp.cache({ files: fileCache });
    }
  });

  it('names the script that owns the sheet', async () => {
    const { root, index, save } = await fixture();
    const sheet = index.pages['crown-pine'][0]!;
    const named = async (img: string) => {
      sheet.img = img;
      save();
      return (await validateHd(root)).join(' ');
    };
    expect(await named('ellie-0@2-cast-0.webp')).toContain('(node tools/art/retina-world-cast.ts)');
    expect(await named('objects-0@2-extra-building-0-abc.webp')).toContain(
      '(node tools/art/retina-extra-buildings.ts)',
    );
    expect(await named('objects-0@2-0.webp')).toContain('(node tools/art/packHd.ts)');
  });

  it('rejects unknown standalone pages and malformed base frames', async () => {
    const { root, index, save } = await fixture();
    index.pages['crown-pine'][0]!.persistent = false;
    save();
    expect(await validateHd(root)).toEqual(
      expect.arrayContaining([expect.stringContaining('standalone forestry source')]),
    );
    const pages: Record<string, (typeof index.pages)['crown-pine']> = index.pages;
    pages['crown-unrecognised'] = pages['crown-pine']!;
    delete pages['crown-pine'];
    save();
    expect(await validateHd(root)).toEqual(
      expect.arrayContaining([expect.stringContaining('no 1x page of that name')]),
    );
  });
});
