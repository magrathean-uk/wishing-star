// Wind grass at 128 px (29 Nov 2026, see docs/DECISIONS.md): shrink the 18 wind grass cels from 192 to 128 px and rebuild their atlas pages.
//   node tools/art/wind-grass-128.ts
// Less shimmer while walking and fewer bytes; nothing at runtime changes, since vegetation.ts sets the display size
// and the 0.90625 origin (174/192 = 116/128) still lands on the same ground line.
// Rewrites art/src/objects/wind_grass_01..18.png (refuses a mix of sizes; already 128 px skips the resize, so a rerun
// only rebuilds the pages), objects-wind.webp/.json in the layout prepare-environment.ts makes (untrimmed 3x3 grid,
// lossless), the shared objects-extra pages, and in index.json only the wind grass size pairs and, if their names
// change, the objects-extra entries, in place. Every other key of index.json stays byte for byte.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { load } from './imgutil.ts';
import { type Sprite, trim, writeAtlas } from './pack.ts';

const root = resolve(import.meta.dirname, '../..');
const sourceObjects = join(root, 'art/src/objects');
const atlasDir = join(root, 'public/assets/atlas');
const from = 192;
const size = 128;
const ids = Array.from({ length: 18 }, (_, i) => `wind_grass_${String(i + 1).padStart(2, '0')}`);

// 1. Sources: 192 -> 128 with lanczos3 (sharp premultiplies alpha, so no dark fringes).
const sizes = await Promise.all(
  ids.map(async (id) => (await sharp(join(sourceObjects, `${id}.png`)).metadata()).width),
);
const resize = sizes.every((w) => w === from);
if (!resize && !sizes.every((w) => w === size))
  throw new Error(`Wind grass sources are a mix of sizes: ${sizes.join(', ')}`);
const frames: Buffer[] = [];
for (const id of ids) {
  const file = join(sourceObjects, `${id}.png`);
  const meta = await sharp(file).metadata();
  if (meta.width !== meta.height) throw new Error(`${id} is not square`);
  let png = readFileSync(file);
  if (resize) {
    png = await sharp(png)
      .ensureAlpha()
      .resize(size, size, { kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toBuffer();
    writeFileSync(file, png);
  }
  frames.push(await sharp(png).ensureAlpha().raw().toBuffer());
}

// 2. objects-wind: cels 01-09 untrimmed in a 3x3 grid, gap 2, edge 2, as prepare-environment.ts lays it out.
const gap = 2;
const edge = 2;
const pageSize = size * 3 + gap * 2 + edge * 2;
const page = Buffer.alloc(pageSize * pageSize * 4);
const windFrames: Record<string, object> = {};
for (let i = 0; i < 9; i++) {
  const x = edge + (i % 3) * (size + gap);
  const y = edge + Math.floor(i / 3) * (size + gap);
  for (let py = 0; py < size; py++)
    frames[i]!.copy(page, ((y + py) * pageSize + x) * 4, py * size * 4, (py + 1) * size * 4);
  windFrames[ids[i]!] = {
    frame: { x, y, w: size, h: size },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w: size, h: size },
    sourceSize: { w: size, h: size },
  };
}
await sharp(page, { raw: { width: pageSize, height: pageSize, channels: 4 } })
  .webp({ lossless: true })
  .toFile(join(atlasDir, 'objects-wind.webp'));
const windJson = {
  frames: windFrames,
  meta: {
    app: 'wishing-star tools/art/prepare-environment.ts',
    version: '1',
    image: 'objects-wind.webp',
    format: 'RGBA8888',
    size: { w: pageSize, h: pageSize },
    scale: '1',
  },
};
writeFileSync(join(atlasDir, 'objects-wind.json'), `${JSON.stringify(windJson, null, 2)}\n`);

// 3. The shared objects-extra pages hold cels 10-18 among other pictures: repack them all, as pack.ts --add-objects does.
const indexFile = join(atlasDir, 'index.json');
const indexText = readFileSync(indexFile, 'utf8');
const index = JSON.parse(indexText) as { objects: string[]; frames: { objects: Record<string, [number, number]> } };
if (`${JSON.stringify(index, null, 2)}\n` !== indexText)
  throw new Error('index.json is not in JSON.stringify layout; refusing to rewrite it');
const prefix = 'objects-extra';
const previous = index.objects.filter((name) => name.startsWith(`${prefix}-`));
const group = new Set<string>();
for (const name of previous)
  for (const key of Object.keys(JSON.parse(readFileSync(join(atlasDir, `${name}.json`), 'utf8')).frames))
    group.add(key);
const sprites: Sprite[] = [];
for (const name of [...group].sort()) sprites.push(trim(name, await load(join(sourceObjects, `${name}.png`))));
const pages = await writeAtlas(sprites, atlasDir, prefix, 'shared');
const stale = new RegExp(`^${prefix}-\\d+\\.(webp|json)$`);
for (const f of readdirSync(atlasDir))
  if (stale.test(f) && !pages.includes(f.replace(/\.\w+$/, ''))) rmSync(join(atlasDir, f));

// 4. index.json in place: the extra pages keep their slot in .objects, only the wind grass pairs change in .frames.
const at = index.objects.indexOf(previous[0]!);
index.objects = [
  ...index.objects.slice(0, at).filter((n) => !previous.includes(n)),
  ...pages,
  ...index.objects.slice(at).filter((n) => !previous.includes(n)),
];
for (const id of ids) {
  if (!index.frames.objects[id]) throw new Error(`${id} is missing from index.json`);
  index.frames.objects[id] = [size, size];
}
writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);
for (const p of ['objects-wind', ...pages])
  if (!existsSync(join(atlasDir, `${p}.webp`))) throw new Error(`${p}.webp was not written`);
console.log(
  `wind grass: ${resize ? 'resized 18 sources to 128 px; ' : ''}objects-wind ${pageSize} px, ${sprites.length} frames on ${pages.join(', ')}`,
);
