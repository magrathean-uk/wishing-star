// Build additive world-object atlas cohorts from the shipped atlas, keeping the source frame metadata.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { content } from '../../src/data/content.ts';
import { crop, load } from './imgutil.ts';
import { type Sprite, writeAtlas } from './pack.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const atlas = join(root, 'public/assets/atlas');
const output = join(atlas, 'area');
const sourceIndex = JSON.parse(readFileSync(join(atlas, 'index.json'), 'utf8')) as {
  items: string[];
  ui: string[];
  objects: string[];
};
type Rect = { x: number; y: number; w: number; h: number };
type SourceFrame = { frame: Rect; spriteSourceSize: Rect; sourceSize: { w: number; h: number }; rotated: boolean };
type SourcePage = { frames: Record<string, SourceFrame> };
const source = new Map<string, { page: string; frame: SourceFrame }>();
for (const page of sourceIndex.objects) {
  const data = JSON.parse(readFileSync(join(atlas, `${page}.json`), 'utf8')) as SourcePage;
  for (const [name, frame] of Object.entries(data.frames)) {
    if (source.has(name) || frame.rotated) throw new Error(`unsupported duplicate or rotated frame: ${name}`);
    source.set(name, { page, frame });
  }
}
const names = [...source.keys()].sort();
const usage = new Map(names.map((name) => [name, new Set<string>()]));
const addFamily = (base: string, owner: string) => {
  // Includes alternate paintings, fence ends, stumps, snow and their combinations.
  for (const name of names) if (name === base || name.startsWith(`${base}_`)) usage.get(name)!.add(owner);
};
for (const area of Object.values(content.areas)) {
  for (const obj of area.objects) {
    const type = content.objects[obj.type];
    if (!type) throw new Error(`unknown object type ${obj.type} in ${area.id}`);
    const base = type.art ?? type.id;
    if (area.id !== 'island') addFamily(base, area.id);
    else {
      // Keep all regions within a generous camera and movement margin across map boundaries.
      const owners = new Set<string>();
      const left = Math.max(0, Math.floor(obj.x) - 24);
      const right = Math.min(area.w - 1, Math.floor(obj.x) + 24);
      for (let y = Math.max(0, Math.floor(obj.y) - 24); y <= Math.min(area.h - 1, Math.floor(obj.y) + 24); y++) {
        for (const region of area.region[y]?.slice(left, right + 1) ?? '') {
          if (region !== ' ') owners.add(`island:${region}`);
        }
      }
      for (const owner of owners) addFamily(base, owner);
    }
  }
  for (const barrier of area.barriers)
    if (barrier.art) addFamily(barrier.art, area.id === 'island' ? 'dynamic' : area.id);
}
// Placement, crops, quest-dependent props and unrecognised future consumers request their frame from this index.
for (const item of Object.values(content.items)) {
  if (item.place) addFamily(item.id === 'bed' ? 'bed_fixed' : item.id, 'dynamic');
  if (item.grows) addFamily(`crop_${item.grows.crop}`, 'dynamic');
}
for (const name of [
  'tree_stump',
  'wall_boards',
  'window_wall',
  'building_props',
  'photo_frame',
  'painting_star',
  'painting_sea',
  'treasure_crown',
])
  addFamily(name, 'dynamic');
for (const name of names) if (usage.get(name)!.size === 0) usage.get(name)!.add('dynamic');

// Merge the smallest ownership sets first where that introduces the least pixel overfetch.
// Frames are still indexed to their actual owners on each output page after packing.
const clusters = names.map((name) => ({
  names: [name],
  owners: new Set(usage.get(name)!),
  pixels: source.get(name)!.frame.frame.w * source.get(name)!.frame.frame.h,
}));
while (clusters.length > 14) {
  let best = Number.POSITIVE_INFINITY;
  let pair: [number, number] = [0, 1];
  for (let i = 0; i < clusters.length; i++) {
    const left = clusters[i]!;
    for (let j = i + 1; j < clusters.length; j++) {
      const right = clusters[j]!;
      const leftOnly = [...left.owners].filter((owner) => !right.owners.has(owner)).length;
      const rightOnly = [...right.owners].filter((owner) => !left.owners.has(owner)).length;
      const total = left.pixels + right.pixels;
      // A very large group becomes many pages with mixed owners. Keep groups near atlas page size.
      const overflow = Math.max(0, total - 2048 * 2048 * 1.5);
      const cost = left.pixels * rightOnly + right.pixels * leftOnly + overflow * 4;
      if (cost < best) {
        best = cost;
        pair = [i, j];
      }
    }
  }
  const [i, j] = pair;
  const left = clusters[i]!;
  const right = clusters[j]!;
  left.names.push(...right.names);
  for (const owner of right.owners) left.owners.add(owner);
  left.pixels += right.pixels;
  clusters.splice(j, 1);
}
clusters.sort((a, b) => a.names[0]!.localeCompare(b.names[0]!));
const decoded = new Map<string, Awaited<ReturnType<typeof load>>>();
const pages: Record<string, { owners: string[]; bytes: number; sha256: string }> = {};
const frames: Record<string, { page: string; sourcePage: string; sourceFrame: string }> = {};
mkdirSync(output, { recursive: true });
let groupNo = 0;
for (const group of clusters) {
  const sprites: Sprite[] = [];
  for (const name of group.names) {
    const entry = source.get(name)!;
    let image = decoded.get(entry.page);
    if (!image) {
      image = await load(join(atlas, `${entry.page}.webp`));
      decoded.set(entry.page, image);
    }
    const { frame, spriteSourceSize: pos, sourceSize } = entry.frame;
    sprites.push({
      name,
      img: crop(image, { x0: frame.x, y0: frame.y, x1: frame.x + frame.w, y1: frame.y + frame.h }),
      sx: pos.x,
      sy: pos.y,
      srcW: sourceSize.w,
      srcH: sourceSize.h,
    });
  }
  const prefix = `cohort-${String(groupNo++).padStart(3, '0')}`;
  const written = await writeAtlas(sprites, output, prefix);
  for (const page of written) {
    const path = join(output, `${page}.webp`);
    const data = JSON.parse(readFileSync(join(output, `${page}.json`), 'utf8')) as SourcePage;
    pages[page] = {
      owners: [...new Set(Object.keys(data.frames).flatMap((name) => [...usage.get(name)!]))].sort(),
      bytes: statSync(path).size,
      sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
    };
    for (const name of Object.keys(data.frames))
      frames[name] = { page, sourcePage: source.get(name)!.page, sourceFrame: name };
  }
}
// The railway is generated from route data rather than area.objects. Its rail may appear anywhere on the island,
// so retain its packed page across every island region without rebuilding the encoded atlas.
const islandOwners = [...new Set(content.areas.island!.region.join('').replaceAll(' ', '').split(''))]
  .filter(Boolean)
  .map((code) => `island:${code}`);
for (const name of ['rail', 'rail_curve']) {
  const page = frames[name]?.page;
  if (!page) throw new Error(`missing procedural railway frame: ${name}`);
  pages[page]!.owners = [...new Set([...pages[page]!.owners, ...islandOwners])].sort();
}
const owners: Record<string, string[]> = {};
for (const [page, entry] of Object.entries(pages)) for (const owner of entry.owners) (owners[owner] ??= []).push(page);
const result = {
  version: 1,
  source: 'atlas/index.json',
  directory: 'atlas/area',
  persistent: { items: sourceIndex.items, ui: sourceIndex.ui },
  opening: ['cottage'],
  marginTiles: 24,
  dynamicOwner: 'dynamic',
  pages,
  owners,
  frames,
};
writeFileSync(join(atlas, 'area-index.json'), `${JSON.stringify(result, null, 2)}\n`);
console.log(
  `area cohorts: ${names.length} frames, ${Object.keys(pages).length} pages, ${clusters.length} owner groups`,
);
