import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { encodeDense, isLossless } from '../tools/art/dense-portraits.ts';

const dir = 'public/assets/portraits/dense';

describe('the 2x portraits', () => {
  it('ships every page of the index as a lossy file of the promised size, and nothing else', async () => {
    const { k, pages } = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as {
      k: number;
      pages: Record<string, { w: number; h: number }>;
    };
    const files = readdirSync(dir).filter((f) => f !== 'index.json');
    expect(files.sort()).toEqual(
      Object.keys(pages)
        .map((p) => `${p}.webp`)
        .sort(),
    );
    for (const [page, { w, h }] of Object.entries(pages)) {
      const file = readFileSync(join(dir, `${page}.webp`));
      expect(isLossless(file), page).toBe(false);
      const { width, height, hasAlpha } = await sharp(file).metadata();
      expect([width, height, hasAlpha], page).toEqual([w * k, h * k, true]);
    }
  });

  it('keeps the transparency exactly, and refuses a page that suffers', async () => {
    const make = (noise: number) => {
      const data = Buffer.alloc(64 * 64 * 4);
      for (let i = 0; i < 64 * 64; i++) {
        const j = (i * 7919) % 251;
        data[i * 4] = 120 + (j % (noise + 1));
        data[i * 4 + 1] = 90 + ((j * 3) % (noise + 1));
        data[i * 4 + 2] = 60 + ((j * 5) % (noise + 1));
        data[i * 4 + 3] = i % 64 < 8 ? 0 : i % 64 < 16 ? i % 256 : 255;
      }
      return sharp(data, { raw: { width: 64, height: 64, channels: 4 } })
        .webp({ lossless: true, exact: true })
        .toBuffer();
    };
    const calm = await make(2);
    expect(isLossless(calm)).toBe(true);
    const { file, db } = await encodeDense(calm);
    expect(isLossless(file)).toBe(false);
    expect(db).toBeGreaterThan(38);
    await expect(encodeDense(await make(135))).rejects.toThrow(/dB/);
  });
});
