// Add dense forestry sources without changing the original cuts or their alpha.
// Usage: WS_ESR=<local model directory> node tools/art/retina-forestry.ts <empty scratch directory>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { cutHash } from './packHd.ts';
import { load } from './imgutil.ts';

const root = resolve(import.meta.dirname, '../..');
const scratch = process.argv[2] ? resolve(process.argv[2]) : '';
const model = process.env.WS_ESR;
if (!scratch || (existsSync(scratch) && readdirSync(scratch).length))
  throw new Error('Give an empty scratch directory');
if (!model || !existsSync(join(model, 'realesrgan-ncnn-vulkan'))) throw new Error('Set WS_ESR to the local model');
const input = join(scratch, 'input');
const output = join(scratch, 'output');
mkdirSync(input, { recursive: true });
mkdirSync(output, { recursive: true });

const assets = join(root, 'public/assets');
const destination = join(assets, 'hd');
const atlas = join(assets, 'atlas');
const names = ['birch_v1', 'fallen_gum', 'log_hollow', 'log_hollow_snow', 'poinciana', 'treehouse', 'treehouse_snow'];
const crowns = [
  'dark_oak',
  'dark_oak_snow',
  'dark_oak_v1',
  'dark_oak_v1_snow',
  'pine',
  'pine_snow',
  'pine_v1',
  'pine_v1_snow',
];
type Rect = { x: number; y: number; w: number; h: number };
type Sheet = {
  img: string;
  w: number;
  h: number;
  optional?: boolean;
  persistent?: boolean;
  frames: Record<string, [number, number, number, number]>;
  hash1x?: Record<string, string>;
};
type Entry = { page: string; name: string; file: string; rect: Rect; optional: boolean; hash?: string };
const index = JSON.parse(readFileSync(join(destination, 'index.json'), 'utf8')) as {
  k: number;
  pages: Record<string, Sheet[]>;
};
if (index.k !== 2) throw new Error('This bake requires a 2x atlas');
const atlasIndex = JSON.parse(readFileSync(join(atlas, 'index.json'), 'utf8')) as { objects: string[] };
const entries: Entry[] = [];
const pending = new Set(names);
for (const page of atlasIndex.objects) {
  const meta = JSON.parse(readFileSync(join(atlas, `${page}.json`), 'utf8')) as {
    frames: Record<string, { frame: Rect }>;
  };
  const selected = names.filter((name) => pending.has(name) && meta.frames[name]);
  if (!selected.length) continue;
  const original = await load(join(atlas, `${page}.webp`));
  for (const name of selected) {
    const rect = meta.frames[name]!.frame;
    entries.push({
      page,
      name,
      file: join(atlas, `${page}.webp`),
      rect,
      optional: true,
      hash: cutHash(original, rect),
    });
    pending.delete(name);
  }
}
if (pending.size) throw new Error(`Missing original atlas frames: ${[...pending].join(', ')}`);
for (const id of [...crowns, 'notch']) {
  const file = join(assets, 'forestry', id === 'notch' ? 'notch.webp' : `${id}_crown.webp`);
  const info = await sharp(file).metadata();
  if (!info.width || !info.height) throw new Error(`Missing original dimensions: ${file}`);
  const rect = { x: 0, y: 0, w: info.width, h: info.height };
  entries.push({
    page: id === 'notch' ? 'forestry-notch' : `crown-${id}`,
    name: '__BASE',
    file,
    rect,
    optional: false,
    hash: cutHash(await load(file), rect),
  });
}
for (const [number, entry] of entries.entries()) {
  if ((index.pages[entry.page] ?? []).some((sheet) => sheet.frames[entry.name]))
    throw new Error(`${entry.page}/${entry.name} is already dense`);
  const { x, y, w, h } = entry.rect;
  await sharp(entry.file)
    .extract({ left: x, top: y, width: w, height: h })
    .flatten({ background: '#888888' })
    .png()
    .toFile(join(input, `${number}.png`));
}
execFileSync(
  join(model, 'realesrgan-ncnn-vulkan'),
  [
    '-i',
    input,
    '-o',
    output,
    '-n',
    'realesr-animevideov3-x2',
    '-s',
    '2',
    '-m',
    join(model, 'models'),
    '-f',
    'png',
    '-t',
    '160',
    '-j',
    '1:1:1',
  ],
  { stdio: 'inherit' },
);

let resident = 0;
for (const [number, entry] of entries.entries()) {
  const { x, y, w, h } = entry.rect;
  const base = sharp(entry.file).extract({ left: x, top: y, width: w, height: h }).ensureAlpha();
  const original = await base.clone().raw().toBuffer();
  const pixels = await base
    .clone()
    .resize(w * 2, h * 2)
    .raw()
    .toBuffer();
  const alpha = await base
    .clone()
    .extractChannel('alpha')
    .resize(w * 2, h * 2, { kernel: 'nearest' })
    .raw()
    .toBuffer();
  const inferred = await sharp(join(output, `${number}.png`))
    .removeAlpha()
    .raw()
    .toBuffer();
  if (inferred.length !== w * h * 12) throw new Error(`${entry.name}: incorrect reconstruction size`);
  for (let i = 0; i < w * h * 4; i++) {
    for (let c = 0; c < 3; c++) pixels[4 * i + c] = Math.round(pixels[4 * i + c]! * 0.65 + inferred[3 * i + c]! * 0.35);
    pixels[4 * i + 3] = alpha[i]!;
  }
  // Match the original mean colour within every source pixel.
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const source = (py * w + px) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const offsets = [0, 1, w * 2, w * 2 + 1].map((offset) => (py * 4 * w + px * 2 + offset) * 4 + channel);
        const mean = offsets.reduce((sum, offset) => sum + pixels[offset]!, 0) / 4;
        const correction = original[source + channel]! - mean;
        for (const offset of offsets)
          pixels[offset] = Math.max(0, Math.min(255, Math.round(pixels[offset]! + correction)));
      }
    }
  const staged = join(scratch, `forestry-${number}.webp`);
  await sharp(pixels, { raw: { width: w * 2, height: h * 2, channels: 4 } })
    .webp({ lossless: true, exact: true, effort: 6 })
    .toFile(staged);
  const digest = createHash('sha256').update(readFileSync(staged)).digest('hex');
  const image = `${entry.page}@2-forestry-${number}-${digest}.webp`;
  const final = join(destination, image);
  if (existsSync(final)) {
    if (createHash('sha256').update(readFileSync(final)).digest('hex') !== digest)
      throw new Error(`${image}: existing file differs`);
  } else {
    const publishing = join(destination, `.${image}.${process.pid}.tmp`);
    copyFileSync(staged, publishing, 1);
    renameSync(publishing, final);
  }
  const sheet: Sheet = {
    img: image,
    w,
    h,
    frames: { [entry.name]: [0, 0, w, h] },
    hash1x: { [entry.name]: entry.hash! },
    ...(entry.optional ? { optional: true } : { persistent: true }),
  };
  (index.pages[entry.page] ??= []).push(sheet);
  resident += w * h * 16;
  console.log(`${entry.page}/${entry.name}: ${w * 2}x${h * 2}`);
}
const next = join(destination, `.index-forestry-${process.pid}.json`);
writeFileSync(next, `${JSON.stringify(index)}\n`, { flag: 'wx' });
renameSync(next, join(destination, 'index.json'));
console.log(`${entries.length} forestry sources, ${resident} bytes if all resident`);
