// Build a persistent 2x copy of the item atlas from its exact original cuts.
// Usage: WS_ESR=<local model> node tools/art/retina-items.ts <empty scratch directory> [--replace]
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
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

const atlas = join(root, 'public/assets/atlas/items-0.webp');
const source = await load(atlas);
const meta = JSON.parse(readFileSync(join(root, 'public/assets/atlas/items-0.json'), 'utf8')) as {
  frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>;
};
const frames = Object.entries(meta.frames).sort(([a], [b]) => a.localeCompare(b));
const destination = join(root, 'public/assets/hd');
const index = JSON.parse(readFileSync(join(destination, 'index.json'), 'utf8')) as {
  k: number;
  pages: Record<string, { img: string; frames: Record<string, unknown> }[]>;
};
if (index.k !== 2 || frames.length !== 224) throw new Error('Unexpected item atlas');
if (process.argv.includes('--replace')) {
  const old = (index.pages['items-0'] ?? []).filter((image) => image.img.startsWith('items-0@2-items-'));
  if (old.length !== 1) throw new Error('Expected one previous item atlas');
  index.pages['items-0'] = index.pages['items-0']!.filter((image) => image !== old[0]);
}
for (const [name] of frames)
  if ((index.pages['items-0'] ?? []).some((image) => image.frames[name]))
    throw new Error(`${name} already has dense art`);
for (const [i, [, { frame }]] of frames.entries())
  await sharp(atlas)
    .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
    .flatten({ background: '#888888' })
    .png()
    .toFile(join(input, `${i}.png`));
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

// Reproduce the original dense cuts over transparent pixels, then restore the source atlas's padding.
const composites: OverlayOptions[] = [];
const occupied = new Uint8Array(source.w * source.h);
const placed: Record<string, [number, number, number, number]> = {};
const hashes: Record<string, string> = {};
for (const [i, [name, { frame }]] of frames.entries()) {
  const { x, y, w, h } = frame;
  const base = sharp(atlas).extract({ left: x, top: y, width: w, height: h }).ensureAlpha();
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
  const inferred = await sharp(join(output, `${i}.png`))
    .removeAlpha()
    .raw()
    .toBuffer();
  if (inferred.length !== w * h * 12) throw new Error(`${name}: incorrect reconstruction size`);
  for (let pixel = 0; pixel < w * h * 4; pixel++) {
    for (let c = 0; c < 3; c++)
      pixels[4 * pixel + c] = Math.round(pixels[4 * pixel + c]! * 0.65 + inferred[3 * pixel + c]! * 0.35);
    pixels[4 * pixel + 3] = alpha[pixel]!;
  }
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const sourcePixel = (py * w + px) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const offsets = [0, 1, w * 2, w * 2 + 1].map((offset) => (py * 4 * w + px * 2 + offset) * 4 + channel);
        const correction =
          original[sourcePixel + channel]! - offsets.reduce((sum, offset) => sum + pixels[offset]!, 0) / 4;
        for (const offset of offsets)
          pixels[offset] = Math.max(0, Math.min(255, Math.round(pixels[offset]! + correction)));
      }
    }
  const dense = await sharp(pixels, { raw: { width: w * 2, height: h * 2, channels: 4 } })
    .png()
    .toBuffer();
  composites.push({ input: dense, left: x * 2, top: y * 2 });
  for (let row = y; row < y + h; row++) occupied.fill(1, row * source.w + x, row * source.w + x + w);
  placed[name] = [x, y, w, h];
  hashes[name] = cutHash(source, frame);
}
const staged = join(scratch, 'items.webp');
const width = source.w * 2;
const height = source.h * 2;
const rendered = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
  .composite(composites)
  .raw()
  .toBuffer();
const background = await sharp(atlas).ensureAlpha().resize(width, height, { kernel: 'nearest' }).raw().toBuffer();
for (let y = 0; y < source.h; y++)
  for (let x = 0; x < source.w; x++) {
    if (occupied[y * source.w + x]) continue;
    const top = (y * 2 * width + x * 2) * 4;
    background.copy(rendered, top, top, top + 8);
    const bottom = top + width * 4;
    background.copy(rendered, bottom, bottom, bottom + 8);
  }
await sharp(rendered, { raw: { width, height, channels: 4 } })
  .webp({ lossless: true, exact: true, effort: 6 })
  .toFile(staged);
const digest = createHash('sha256').update(readFileSync(staged)).digest('hex');
const filename = `items-0@2-items-${digest}.webp`;
const final = join(destination, filename);
if (!existsSync(final)) {
  const publishing = join(destination, `.${filename}.${process.pid}.tmp`);
  copyFileSync(staged, publishing, 1);
  renameSync(publishing, final);
}
(index.pages['items-0'] ??= []).push({
  img: filename,
  w: source.w,
  h: source.h,
  persistent: true,
  frames: placed,
  hash1x: hashes,
} as never);
const next = join(destination, `.index-items-${process.pid}.json`);
writeFileSync(next, `${JSON.stringify(index)}\n`, { flag: 'wx' });
renameSync(next, join(destination, 'index.json'));
console.log(`${frames.length} item cuts; ${source.w * source.h * 16} decoded bytes; ${filename}`);
