// Make the Journal's large object stickers from the matching world cuts.
// Usage: WS_ESR=<local model> node tools/art/retina-journal.ts <empty scratch directory>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { content } from '../../src/data/content.ts';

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
const atlas = join(root, 'public/assets/atlas');
const dense = join(root, 'public/assets/hd');
const dest = join(root, 'public/assets/icons/journal');
if (existsSync(dest) && readdirSync(dest).length) throw new Error('Journal destination must be empty');
const originalIcons = JSON.parse(readFileSync(join(root, 'public/assets/icons/index.json'), 'utf8')) as {
  names: string[];
};
const faces = JSON.parse(readFileSync(join(root, 'public/assets/icons/faces/index.json'), 'utf8')) as {
  names: string[];
};
const atlasIndex = JSON.parse(readFileSync(join(atlas, 'index.json'), 'utf8')) as {
  items: string[];
  objects: string[];
  ui: string[];
};
const hdIndex = JSON.parse(readFileSync(join(dense, 'index.json'), 'utf8')) as {
  k: number;
  pages: Record<string, { img: string; frames: Record<string, [number, number, number, number]> }[]>;
};
const available = new Set([...originalIcons.names, ...faces.names]);
const names = [
  ...new Set(
    Object.values(content.stickers)
      .filter((row) => !row.of && !available.has(row.art))
      .map((row) => row.art),
  ),
].sort();
type Frame = {
  frame: { x: number; y: number; w: number; h: number };
  spriteSourceSize: { x: number; y: number };
  sourceSize: { w: number; h: number };
};
type Job = {
  name: string;
  original: Buffer;
  width: number;
  height: number;
  inferred: boolean;
  logical: [number, number];
};
const jobs: Job[] = [];
for (const name of names) {
  let found = false;
  for (const page of [...atlasIndex.items, ...atlasIndex.objects, ...atlasIndex.ui]) {
    const { frames } = JSON.parse(readFileSync(join(atlas, `${page}.json`), 'utf8')) as {
      frames: Record<string, Frame>;
    };
    const frame = frames[name];
    if (!frame) continue;
    found = true;
    const image = hdIndex.pages[page]?.find((row) => row.frames[name]);
    const k = image ? hdIndex.k : 1;
    const rect = image ? image.frames[name]! : [frame.frame.x, frame.frame.y, frame.frame.w, frame.frame.h];
    const cut = await sharp(image ? join(dense, image.img) : join(atlas, `${page}.webp`))
      .extract({ left: rect[0] * k, top: rect[1] * k, width: rect[2] * k, height: rect[3] * k })
      .png()
      .toBuffer();
    const width = frame.sourceSize.w * k;
    const height = frame.sourceSize.h * k;
    const original = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
      .composite([{ input: cut, left: frame.spriteSourceSize.x * k, top: frame.spriteSourceSize.y * k }])
      .png()
      .toBuffer();
    const inferred = Math.max(width, height) < 384;
    jobs.push({ name, original, width, height, inferred, logical: [frame.sourceSize.w, frame.sourceSize.h] });
    if (inferred)
      await sharp(original)
        .flatten({ background: '#888888' })
        .png()
        .toFile(join(input, `${name}.png`));
    break;
  }
  if (!found) throw new Error(`No original atlas cut for ${name}`);
}
if (jobs.some((job) => job.inferred))
  execFileSync(
    join(model, 'realesrgan-ncnn-vulkan'),
    [
      '-i',
      input,
      '-o',
      output,
      '-n',
      'realesr-animevideov3-x4',
      '-s',
      '4',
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
mkdirSync(dest, { recursive: true });
const sizes: Record<string, [number, number]> = {};
const logical: Record<string, [number, number]> = {};
for (const job of jobs) {
  const scale = 384 / Math.max(job.width, job.height);
  const w = Math.max(1, Math.round(job.width * scale));
  const h = Math.max(1, Math.round(job.height * scale));
  const base = await sharp(job.original).resize(w, h).ensureAlpha().raw().toBuffer();
  if (job.inferred) {
    const alpha = await sharp(job.original)
      .resize(w, h, { kernel: 'nearest' })
      .extractChannel('alpha')
      .raw()
      .toBuffer();
    const inferred = await sharp(join(output, `${job.name}.png`))
      .resize(w, h)
      .removeAlpha()
      .raw()
      .toBuffer();
    for (let pixel = 0; pixel < w * h; pixel++) {
      for (let c = 0; c < 3; c++)
        base[4 * pixel + c] = Math.round(base[4 * pixel + c]! * 0.65 + inferred[3 * pixel + c]! * 0.35);
      base[4 * pixel + 3] = alpha[pixel]!;
    }
  }
  await sharp(base, { raw: { width: w, height: h, channels: 4 } })
    .webp({ lossless: true, exact: true, effort: 6 })
    .toFile(join(dest, `${job.name}.webp`));
  sizes[job.name] = [w, h];
  logical[job.name] = job.logical;
}
writeFileSync(join(dest, 'index.json'), `${JSON.stringify({ px: 384, sizes, logical })}\n`, { flag: 'wx' });
console.log(`${jobs.length} Journal object cuts, ${jobs.filter((job) => job.inferred).length} locally reconstructed`);
