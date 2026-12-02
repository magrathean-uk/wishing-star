// Rebuild the remaining active buildings from fitting masters, or the shipped cuts when no fitting master exists.
// WS_ESR points at the local model directory. Pass an empty scratch directory and optionally --replace.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { cutHash, frames1x, gate } from './packHd.ts';
import { load, type Img } from './imgutil.ts';

const root = resolve(import.meta.dirname, '../..');
const scratch = process.argv[2] ? resolve(process.argv[2]) : '';
const replace = process.argv.includes('--replace');
const model = process.env.WS_ESR;
if (!scratch || (existsSync(scratch) && readdirSync(scratch).length))
  throw new Error('Give an empty scratch directory');
if (!model || !existsSync(join(model, 'realesrgan-ncnn-vulkan'))) throw new Error('Set WS_ESR to the local model');
const input = join(scratch, 'input');
const output = join(scratch, 'output');
mkdirSync(input, { recursive: true });
mkdirSync(output, { recursive: true });
const atlas = join(root, 'public/assets/atlas');
const destination = join(root, 'public/assets/hd');
const names = JSON.parse(readFileSync(join(root, 'tools/art/retina-extra-buildings.json'), 'utf8')) as string[];
const masters = process.env.WS_MASTERS;
if (!masters) throw new Error('Set WS_MASTERS to the approved artist checkout');
const candidates = join(scratch, 'masters');
execFileSync(
  process.execPath,
  [
    join(root, 'tools/art/world.ts'),
    'hd',
    'bandstand,den,dollhouse,hall_gate,market_awning,mine_mouth,nanny_nook,night_stall,post_office,school,veranda,windmill,xmas_arch',
  ],
  { env: { ...process.env, WS_HD_OUTPUT: candidates }, stdio: 'inherit' },
);
const originalFrames = frames1x(atlas);
const atlasIndex = JSON.parse(readFileSync(join(atlas, 'index.json'), 'utf8')) as { objects: string[] };
type Rect = { x: number; y: number; w: number; h: number };
type Entry = { name: string; rect: Rect; file: string; hash: string; master?: Img };
type Sheet = {
  img: string;
  w: number;
  h: number;
  optional?: boolean;
  frames: Record<string, [number, number, number, number]>;
  hash1x: Record<string, string>;
};
const index = JSON.parse(readFileSync(join(destination, 'index.json'), 'utf8')) as {
  k: number;
  pages: Record<string, Sheet[]>;
};
if (replace) {
  for (const page of Object.keys(index.pages))
    index.pages[page] = index.pages[page]!.filter((sheet) => !sheet.img.includes('@2-extra-building-'));
}
if (index.k !== 2 || new Set(names).size !== names.length) throw new Error('Invalid prop list or HD index');
const pending = new Set(names);
const pages = new Map<string, Entry[]>();
let number = 0;
for (const page of atlasIndex.objects) {
  const meta = JSON.parse(readFileSync(join(atlas, `${page}.json`), 'utf8')) as {
    frames: Record<string, { frame: Rect }>;
  };
  const selected = names.filter((name) => pending.has(name) && meta.frames[name]);
  if (!selected.length) continue;
  const raw = await load(join(atlas, `${page}.webp`));
  const entries: Entry[] = [];
  for (const name of selected) {
    const rect = meta.frames[name]!.frame;
    if (rect.w + 2 > 1024 || rect.h + 2 > 1024) throw new Error(`${name}: exceeds the maximum HD sheet size`);
    if ((index.pages[page] ?? []).some((sheet) => sheet.frames[name])) throw new Error(`${name}: already dense`);
    const file = String(number++).padStart(4, '0');
    const candidate = join(candidates, `${name}.png`);
    const frame = originalFrames.get(name);
    if (!frame || frame.page !== page) throw new Error(`${name}: source atlas changed`);
    const source = existsSync(candidate) ? gate(name, await load(candidate), frame, raw) : null;
    const master = source?.cut ?? undefined;
    console.log(
      `${name}: ${master ? 'approved original master' : `local reconstruction (${source?.gate.why ?? 'no matching master'})`}`,
    );
    entries.push({ name, rect, file, hash: cutHash(raw, rect), master });
    if (!master)
      await sharp(join(atlas, `${page}.webp`))
        .extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h })
        .flatten({ background: '#888888' })
        .png()
        .toFile(join(input, `${file}.png`));
    pending.delete(name);
  }
  pages.set(page, entries);
}
if (pending.size) throw new Error(`Missing atlas frames: ${[...pending].join(', ')}`);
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
for (const [page, entries] of pages) {
  const batches: { entry: Entry; x: number; y: number }[][] = [];
  let batch: { entry: Entry; x: number; y: number }[] = [];
  let x = 1;
  let y = 1;
  let row = 0;
  for (const entry of entries.sort((a, b) => b.rect.h - a.rect.h || a.name.localeCompare(b.name))) {
    const { w, h } = entry.rect;
    if (w + 2 > 512 || h + 2 > 512) {
      if (batch.length) batches.push(batch);
      batches.push([{ entry, x: 1, y: 1 }]);
      batch = [];
      x = y = 1;
      row = 0;
      continue;
    }
    if (x + w + 1 > 512) {
      x = 1;
      y += row;
      row = 0;
    }
    if (y + h + 1 > 512) {
      batches.push(batch);
      batch = [];
      x = y = 1;
      row = 0;
    }
    batch.push({ entry, x, y });
    x += w + 2;
    row = Math.max(row, h + 2);
  }
  if (batch.length) batches.push(batch);
  for (const [n, batch] of batches.entries()) {
    const width = Math.ceil(Math.max(...batch.map((item) => item.x + item.entry.rect.w + 1)) / 2) * 2;
    const height = Math.ceil(Math.max(...batch.map((item) => item.y + item.entry.rect.h + 1)) / 2) * 2;
    const sheet: Sheet = {
      img: `${page}@2-extra-building-${n}.webp`,
      w: width,
      h: height,
      optional: true,
      frames: {},
      hash1x: {},
    };
    const composites: OverlayOptions[] = [];
    for (const { entry, x: dx, y: dy } of batch) {
      const { rect, name, file, hash, master } = entry;
      const w = rect.w * 2;
      const h = rect.h * 2;
      const base = sharp(join(atlas, `${page}.webp`))
        .extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h })
        .ensureAlpha();
      const original = await base.clone().raw().toBuffer();
      if (master) {
        const extruded = await sharp(master.d, { raw: { width: w, height: h, channels: 4 } })
          .extend({ top: 2, bottom: 2, left: 2, right: 2, extendWith: 'copy' })
          .png()
          .toBuffer();
        composites.push({ input: extruded, left: dx * 2 - 2, top: dy * 2 - 2 });
        sheet.frames[name] = [dx, dy, rect.w, rect.h];
        sheet.hash1x[name] = hash;
        continue;
      }
      const pixels = await base.clone().resize(w, h).raw().toBuffer();
      const alpha = await base.clone().extractChannel('alpha').resize(w, h, { kernel: 'nearest' }).raw().toBuffer();
      const inferred = await sharp(join(output, `${file}.png`))
        .removeAlpha()
        .raw()
        .toBuffer();
      if (inferred.length !== w * h * 3) throw new Error(`${name}: incorrect reconstruction size`);
      for (let i = 0; i < w * h; i++) {
        for (let c = 0; c < 3; c++)
          pixels[4 * i + c] = Math.round(pixels[4 * i + c]! * 0.65 + inferred[3 * i + c]! * 0.35);
        pixels[4 * i + 3] = alpha[i]!;
      }
      // Keep each source pixel's average colour while retaining subpixel detail from the denser reconstruction.
      for (let y = 0; y < rect.h; y++) {
        for (let x = 0; x < rect.w; x++) {
          const source = (y * rect.w + x) * 4;
          for (let c = 0; c < 3; c++) {
            const offsets = [0, 1, w, w + 1].map((offset) => (y * 2 * w + x * 2 + offset) * 4 + c);
            const mean = offsets.reduce((sum, offset) => sum + pixels[offset]!, 0) / 4;
            const correction = original[source + c]! - mean;
            for (const offset of offsets)
              pixels[offset] = Math.max(0, Math.min(255, Math.round(pixels[offset]! + correction)));
          }
        }
      }
      const extruded = await sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
        .extend({ top: 2, bottom: 2, left: 2, right: 2, extendWith: 'copy' })
        .png()
        .toBuffer();
      composites.push({ input: extruded, left: dx * 2 - 2, top: dy * 2 - 2 });
      sheet.frames[name] = [dx, dy, rect.w, rect.h];
      sheet.hash1x[name] = hash;
    }
    const staged = join(scratch, sheet.img);
    await sharp({ create: { width: width * 2, height: height * 2, channels: 4, background: '#00000000' } })
      .composite(composites)
      .webp({ lossless: true, exact: true, effort: 6 })
      .toFile(staged);
    const digest = createHash('sha256').update(readFileSync(staged)).digest('hex');
    sheet.img = `${page}@2-extra-building-${n}-${digest}.webp`;
    const final = join(destination, sheet.img);
    if (existsSync(final)) {
      if (createHash('sha256').update(readFileSync(final)).digest('hex') !== digest)
        throw new Error(`${sheet.img}: existing file does not match its digest`);
    } else {
      const publishing = join(destination, `.${sheet.img}.${process.pid}.tmp`);
      copyFileSync(staged, publishing, 1);
      renameSync(publishing, final);
    }
    resident += width * height * 16;
    (index.pages[page] ??= []).push(sheet);
    console.log(`${sheet.img}: ${batch.length} frames, ${width * 2}x${height * 2}, ${width * height * 16} bytes`);
  }
}
const nextIndex = join(destination, `.index-extra-building-${process.pid}.json`);
writeFileSync(nextIndex, `${JSON.stringify(index)}\n`, { flag: 'wx' });
renameSync(nextIndex, join(destination, 'index.json'));
console.log(`${number} building frames, ${resident} bytes if all sheets are resident`);
