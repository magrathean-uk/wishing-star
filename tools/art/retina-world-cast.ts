// Prepare optional 2x world-character pages from the exact shipped animation cuts.
// Usage: WS_ESR=<local model> node tools/art/retina-world-cast.ts <empty scratch directory> [group,group] [--replace]
// Run it at low priority. --replace makes the sheets of the named groups again, after their 1x pages were redrawn.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { cutHash } from './packHd.ts';
import { load } from './imgutil.ts';

const root = resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2).filter((arg) => arg !== '--replace');
const replace = args.length < process.argv.length - 2;
const scratch = args[0] ? resolve(args[0]) : '';
const model = process.env.WS_ESR;
if (!scratch || (existsSync(scratch) && readdirSync(scratch).length))
  throw new Error('Give an empty scratch directory');
if (!model || !existsSync(join(model, 'realesrgan-ncnn-vulkan'))) throw new Error('Set WS_ESR to the local model');
if (replace && !args[1]) throw new Error('--replace needs the names of the groups');
const input = join(scratch, 'input');
const output = join(scratch, 'output');
const staged = join(scratch, 'sheets');
mkdirSync(input, { recursive: true });
mkdirSync(output, { recursive: true });
mkdirSync(staged, { recursive: true });
const source = join(root, 'public/assets/chars');
const destination = join(root, 'public/assets/hd');
const chars = JSON.parse(readFileSync(join(source, 'index.json'), 'utf8')) as { groups: Record<string, string[]> };
const groups = args[1]?.split(',') ?? ['ellie', 'koala', 'mum', 'dad'];
if (!groups.length || new Set(groups).size !== groups.length || groups.some((group) => !chars.groups[group]))
  throw new Error('Specify distinct existing character groups');
type Sheet = {
  img: string;
  w: number;
  h: number;
  optional: boolean;
  group: string;
  frames: Record<string, [number, number, number, number]>;
  hash1x: Record<string, string>;
};
type Index = { pages: Record<string, Sheet[]> };
/** The shipped index, with --replace without the cast sheets of the named groups, and the pictures it then lets go. */
const readIndex = (): { index: Index; old: string[] } => {
  const index = JSON.parse(readFileSync(join(destination, 'index.json'), 'utf8')) as Index;
  const old: string[] = [];
  if (!replace) return { index, old };
  // by group, not by page: a redrawn character can have fewer 1x pages than before
  for (const [page, sheets] of Object.entries(index.pages)) {
    const drop = sheets.filter((sheet) => sheet.img.includes('@2-cast-') && groups.includes(sheet.group));
    if (!drop.length) continue;
    old.push(...drop.map((sheet) => sheet.img));
    index.pages[page] = sheets.filter((sheet) => !drop.includes(sheet));
    if (!index.pages[page]!.length) delete index.pages[page];
  }
  return { index, old };
};
const existing = readIndex().index;
for (const group of groups)
  for (const page of chars.groups[group]!)
    if (existing.pages[page]?.length)
      throw new Error(`${page}: an HD set already exists (--replace makes the named groups again)`);
type Rect = { x: number; y: number; w: number; h: number };
type Entry = { rect: Rect; names: string[]; file: string; hash: string };
const pages = new Map<string, { group: string; entries: Entry[] }>();
let number = 0;
for (const group of groups) {
  for (const page of chars.groups[group] ?? []) {
    const meta = JSON.parse(readFileSync(join(source, `${page}.json`), 'utf8')) as {
      frames: Record<string, { frame: Rect }>;
    };
    const raw = await load(join(source, `${page}.webp`));
    const unique = new Map<string, Entry>();
    for (const [name, { frame }] of Object.entries(meta.frames)) {
      const rectKey = `${frame.x},${frame.y},${frame.w},${frame.h}`;
      const prior = unique.get(rectKey);
      if (prior) {
        prior.names.push(name);
        continue;
      }
      const file = String(number++).padStart(4, '0');
      unique.set(rectKey, { rect: frame, names: [name], file, hash: cutHash(raw, frame) });
      await sharp(join(source, `${page}.webp`))
        .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
        .flatten({ background: '#888888' })
        .png()
        .toFile(join(input, `${file}.png`));
    }
    pages.set(page, { group, entries: [...unique.values()] });
  }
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
const { index, old } = readIndex();
const written: string[] = [];
let totalBytes = 0;
for (const [page, { group, entries }] of pages) {
  const batches: { entry: Entry; x: number; y: number }[][] = [[]];
  let x = 1;
  let y = 1;
  let row = 0;
  for (const entry of entries.sort((a, b) => b.rect.h - a.rect.h || a.file.localeCompare(b.file))) {
    const w = entry.rect.w;
    const h = entry.rect.h;
    if (x + w + 1 > 1024) {
      x = 1;
      y += row;
      row = 0;
    }
    if (y + h + 1 > 1024) {
      batches.push([]);
      x = 1;
      y = 1;
      row = 0;
    }
    batches.at(-1)!.push({ entry, x, y });
    x += w + 2;
    row = Math.max(row, h + 2);
  }
  if (index.pages[page]?.length) throw new Error(`${page}: an HD set already exists`);
  index.pages[page] = [];
  const original = join(source, `${page}.webp`);
  for (const [n, batch] of batches.entries()) {
    const width = Math.ceil(Math.max(...batch.map((item) => item.x + item.entry.rect.w + 1)) / 2) * 2;
    const height = Math.ceil(Math.max(...batch.map((item) => item.y + item.entry.rect.h + 1)) / 2) * 2;
    const composites: OverlayOptions[] = [];
    const sheet: Sheet = {
      img: '',
      w: width,
      h: height,
      optional: true,
      group,
      frames: {},
      hash1x: {},
    };
    for (const { entry, x: dx, y: dy } of batch) {
      const { rect, file } = entry;
      const w = rect.w * 2;
      const h = rect.h * 2;
      const base = await sharp(original)
        .extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h })
        .ensureAlpha();
      const sourcePixels = await base.clone().raw().toBuffer();
      const originalPixels = await base.clone().resize(w, h).raw().toBuffer();
      const alpha = await base.clone().extractChannel('alpha').resize(w, h, { kernel: 'nearest' }).raw().toBuffer();
      const inferred = await sharp(join(output, `${file}.png`))
        .removeAlpha()
        .raw()
        .toBuffer();
      if (inferred.length !== w * h * 3) throw new Error(`${page}/${file}: incorrect reconstruction size`);
      for (let i = 0; i < w * h; i++) {
        for (let c = 0; c < 3; c++)
          originalPixels[4 * i + c] = Math.round(originalPixels[4 * i + c]! * 0.65 + inferred[3 * i + c]! * 0.35);
        originalPixels[4 * i + 3] = alpha[i]!;
      }
      // Anchor each 2x2 block to the original colour without discarding reconstructed subpixel detail.
      for (let y = 0; y < rect.h; y++) {
        for (let x = 0; x < rect.w; x++) {
          const source = (y * rect.w + x) * 4;
          for (let c = 0; c < 3; c++) {
            const offsets = [0, 1, w, w + 1].map((offset) => (y * 2 * w + x * 2 + offset) * 4 + c);
            const mean = offsets.reduce((sum, offset) => sum + originalPixels[offset]!, 0) / 4;
            const correction = sourcePixels[source + c]! - mean;
            for (const offset of offsets)
              originalPixels[offset] = Math.max(0, Math.min(255, Math.round(originalPixels[offset]! + correction)));
          }
        }
      }
      const extruded = await sharp(originalPixels, { raw: { width: w, height: h, channels: 4 } })
        .extend({ top: 2, bottom: 2, left: 2, right: 2, extendWith: 'copy' })
        .png()
        .toBuffer();
      composites.push({ input: extruded, left: dx * 2 - 2, top: dy * 2 - 2 });
      for (const name of entry.names) {
        sheet.frames[name] = [dx, dy, rect.w, rect.h];
        sheet.hash1x[name] = entry.hash;
      }
    }
    const picture = await sharp({
      create: { width: width * 2, height: height * 2, channels: 4, background: '#00000000' },
    })
      .composite(composites)
      .webp({ lossless: true, exact: true, effort: 6 })
      .toBuffer();
    // named by its content, so a new sheet never takes the place of one that the shipped index still names
    sheet.img = `${page}@2-cast-${n}-${createHash('sha256').update(picture).digest('hex')}.webp`;
    writeFileSync(join(staged, sheet.img), picture);
    written.push(sheet.img);
    totalBytes += width * height * 16;
    index.pages[page]!.push(sheet);
    console.log(`${page}: ${Object.keys(sheet.frames).length} frames, ${width * 2}x${height * 2}, group ${group}`);
  }
}
for (const img of written) {
  const publishing = join(destination, `.${img}.${process.pid}.tmp`);
  copyFileSync(join(staged, img), publishing);
  renameSync(publishing, join(destination, img));
}
const pendingIndex = join(destination, `index-cast-${process.pid}.tmp`);
writeFileSync(pendingIndex, JSON.stringify(index) + '\n');
renameSync(pendingIndex, join(destination, 'index.json'));
for (const img of old) if (!written.includes(img)) rmSync(join(destination, img), { force: true });
console.log(
  `${number} unique source cuts, ${(totalBytes / 2 ** 20).toFixed(1)} MiB if all generated sheets are visible`,
);
