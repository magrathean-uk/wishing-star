import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { content } from '../src/data/content.ts';

const root = resolve(import.meta.dirname, '../public/assets/atlas');
const read = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const index = read('area-index.json') as {
  opening: string[];
  persistent: { items: string[]; ui: string[] };
  owners: Record<string, string[]>;
  pages: Record<string, { owners: string[]; bytes: number; sha256: string }>;
  frames: Record<string, { page: string; sourcePage: string; sourceFrame: string }>;
};
type Rect = { x: number; y: number; w: number; h: number };
type Frame = { frame: Rect; spriteSourceSize: Rect; sourceSize: { w: number; h: number }; rotated: boolean };
const original = read('index.json') as { items: string[]; ui: string[]; objects: string[] };

describe('area atlas catalogue', () => {
  it('retains every source frame exactly once, including its geometry and reverse ownership', () => {
    const seen = new Set<string>();
    for (const [page, info] of Object.entries(index.pages)) {
      const data = read(`area/${page}.json`) as { frames: Record<string, Frame> };
      const image = readFileSync(join(root, 'area', `${page}.webp`));
      expect(image.length).toBe(info.bytes);
      expect(createHash('sha256').update(image).digest('hex')).toBe(info.sha256);
      for (const owner of info.owners) expect(index.owners[owner]).toContain(page);
      for (const [name, frame] of Object.entries(data.frames)) {
        expect(seen.has(name), name).toBe(false);
        seen.add(name);
        const ref = index.frames[name]!;
        expect(ref.page, name).toBe(page);
        const before = (read(`${ref.sourcePage}.json`) as { frames: Record<string, Frame> }).frames[ref.sourceFrame]!;
        expect(frame.rotated, name).toBe(false);
        expect(frame.frame.w, name).toBe(before.frame.w);
        expect(frame.frame.h, name).toBe(before.frame.h);
        expect(frame.spriteSourceSize, name).toEqual(before.spriteSourceSize);
        expect(frame.sourceSize, name).toEqual(before.sourceSize);
      }
    }
    const source = original.objects.flatMap((page) => Object.keys(read(`${page}.json`).frames));
    expect([...seen].sort()).toEqual(source.sort());
    expect(Object.keys(index.frames).sort()).toEqual(source.sort());
    expect(index.persistent).toEqual({ items: original.items, ui: original.ui });
    expect(index.opening).toContain('cottage');
  });

  it('makes each mapped object available in its area and on its island region', () => {
    for (const area of Object.values(content.areas)) {
      for (const obj of area.objects) {
        const type = content.objects[obj.type]!;
        const name = type.art ?? type.id;
        const frame = index.frames[name];
        if (!frame) continue;
        const region = area.region[Math.floor(obj.y)]?.charAt(Math.floor(obj.x));
        const owner = area.id === 'island' ? `island:${region}` : area.id;
        if (region === ' ' || !region) continue;
        expect(index.owners[owner], `${area.id}/${name}`).toContain(frame.page);
      }
    }
  });

  it('retains procedural cottage, crop, vegetation and railway frames for their live owners', () => {
    const dynamic = index.owners.dynamic!;
    const includes = (owner: string[], name: string) => {
      const frame = index.frames[name];
      expect(frame, name).toBeDefined();
      expect(owner, name).toContain(frame!.page);
    };
    for (const name of ['wall_boards', 'building_props', 'window_wall', 'tree_stump', 'bridge_jetty', 'toy_train'])
      includes(dynamic, name);
    for (const name of Object.keys(index.frames).filter((name) => /^crop_.*_[012]$/.test(name)))
      includes(dynamic, name);
    for (const cel of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18])
      includes(dynamic, `wind_grass_${String(cel).padStart(2, '0')}`);
    const regionCodes = new Set(content.areas.island!.region.join('').replaceAll(' ', '').split(''));
    for (const code of regionCodes) {
      const owner = index.owners[`island:${code}`]!;
      for (const name of ['rail', 'rail_curve', 'grass_tuft', 'grass_tuft_snow']) {
        // World always loads the dynamic owner in addition to the selected area.
        includes([...owner, ...dynamic], name);
      }
    }
  });

  it('keeps selected source pixels unchanged when re-packing', async () => {
    const sample = Object.keys(index.frames).filter((_, i) => i % 43 === 0);
    for (const name of sample) {
      const ref = index.frames[name]!;
      const old = (read(`${ref.sourcePage}.json`) as { frames: Record<string, Frame> }).frames[name]!.frame;
      const next = (read(`area/${ref.page}.json`) as { frames: Record<string, Frame> }).frames[name]!.frame;
      const raw = async (file: string, rect: Rect) =>
        sharp(join(root, file))
          .extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h })
          .ensureAlpha()
          .raw()
          .toBuffer();
      expect(await raw(`area/${ref.page}.webp`, next), name).toEqual(await raw(`${ref.sourcePage}.webp`, old));
    }
  });
});
