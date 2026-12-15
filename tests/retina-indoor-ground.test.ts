import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { content } from '../src/data/content.ts';
import aliasData from '../src/game/assetAliases.json';

it('ships a complete two-times ground set for every indoor area', async () => {
  const root = resolve(import.meta.dirname, '../public/assets/ground');
  const index = JSON.parse(readFileSync(resolve(root, 'index.json'), 'utf8')) as {
    chunk: number;
    hdChunk: number;
    areas: Record<string, { cw: number; ch: number; hd?: { n?: string } }>;
  };
  expect(index.hdChunk).toBe(index.chunk * 2);
  const rooms = Object.values(content.areas).filter((area) => area.indoor);
  expect(rooms.length).toBeGreaterThan(5);
  for (const { id } of rooms) {
    const room = index.areas[id]!;
    expect(room.hd?.n).toBe(`${id}/n@2`);
    const path = resolve(root, room.hd!.n!);
    const prefix = `ground/${room.hd!.n!}/`;
    const aliases = aliasData.aliases as Record<string, string>;
    const chunks = [
      ...new Set([
        ...readdirSync(path).filter((file) => file.endsWith('.webp')),
        ...Object.keys(aliases)
          .filter((name) => name.startsWith(prefix) && !name.slice(prefix.length).includes('/'))
          .map((name) => name.slice(prefix.length)),
      ]),
    ];
    expect(chunks).toHaveLength(room.cw * room.ch);
    for (let y = 0; y < room.ch; y++) {
      for (let x = 0; x < room.cw; x++) expect(chunks).toContain(`${x}_${y}.webp`);
    }
    for (const chunk of chunks) {
      const target = aliases[prefix + chunk] ?? prefix + chunk;
      const image = await sharp(resolve(root, '..', target)).metadata();
      expect([image.width, image.height]).toEqual([index.hdChunk, index.hdChunk]);
    }
  }
});
