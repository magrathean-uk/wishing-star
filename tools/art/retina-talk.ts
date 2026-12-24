// Reconstruct the current talk atlas cuts at twice their original density, keeping their exact alpha and placement.
// WS_ESR names the local Real-ESRGAN directory; give an empty scratch directory and optional comma-separated set IDs.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { encodeDense } from './dense-portraits.ts';

sharp.concurrency(1);

const root = resolve(import.meta.dirname, '../..');
const scratch = process.argv[2] ? resolve(process.argv[2]) : '';
const model = process.env.WS_ESR;
const assembleOnly = process.argv.includes('--assemble-only');
const menu = process.argv.includes('--menu');
if (!scratch || (!assembleOnly && existsSync(scratch) && readdirSync(scratch).length))
  throw new Error('Give an empty scratch directory');
if (!model || !existsSync(join(model, 'realesrgan-ncnn-vulkan'))) throw new Error('Set WS_ESR to the local model');
const input = join(scratch, 'input');
const output = join(scratch, 'output');
mkdirSync(input, { recursive: true });
mkdirSync(output, { recursive: true });
const masters = join(scratch, 'lossless');
mkdirSync(masters, { recursive: true });
const directory = join(root, 'public/assets/portraits');
const index = JSON.parse(readFileSync(join(directory, 'index.json'), 'utf8')) as {
  sets: Record<string, { page: string }>;
  menu: Record<string, { page: string }>;
};
const selected = process.argv[3] && !process.argv[3].startsWith('--') ? new Set(process.argv[3].split(',')) : null;
type Rect = { x: number; y: number; w: number; h: number };
type Entry = { rect: Rect; file: string; names: string[] };
const pages = new Map<string, { width: number; height: number; entries: Entry[] }>();
let count = 0;
for (const [id, set] of Object.entries(menu ? index.menu : index.sets)) {
  if (selected && !selected.has(id)) continue;
  const page = set.page;
  if (pages.has(page)) continue;
  const source = join(directory, `${page}.webp`);
  const meta = JSON.parse(readFileSync(join(directory, `${page}.json`), 'utf8')) as {
    meta: { size: { w: number; h: number } };
    frames: Record<string, { frame: Rect }>;
  };
  const unique = new Map<string, Entry>();
  for (const [name, item] of Object.entries(meta.frames)) {
    const rect = item.frame;
    const key = `${rect.x},${rect.y},${rect.w},${rect.h}`;
    const existing = unique.get(key);
    if (existing) {
      existing.names.push(name);
      continue;
    }
    const file = String(count++).padStart(5, '0');
    unique.set(key, { rect, file, names: [name] });
    if (!assembleOnly)
      await sharp(source)
        .extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h })
        .flatten({ background: '#888888' })
        .png()
        .toFile(join(input, `${file}.png`));
  }
  pages.set(page, { width: meta.meta.size.w, height: meta.meta.size.h, entries: [...unique.values()] });
}
if (!pages.size) throw new Error('No matching dialogue portraits');
if (!assembleOnly)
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
const destination = join(directory, 'dense');
mkdirSync(destination, { recursive: true });
const manifestPath = join(destination, 'index.json');
const manifest = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as { k: number; pages: Record<string, { w: number; h: number }> })
  : { k: 2, pages: {} as Record<string, { w: number; h: number }> };
if (manifest.k !== 2) throw new Error('Unexpected portrait density');
for (const [page, { width, height, entries }] of pages) {
  const source = join(directory, `${page}.webp`);
  const composites: OverlayOptions[] = [];
  for (const { rect, file } of entries) {
    const w = rect.w * 2;
    const h = rect.h * 2;
    const original = sharp(source).extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h }).ensureAlpha();
    const pixels = await original.clone().resize(w, h).raw().toBuffer();
    const alpha = await original.clone().extractChannel('alpha').resize(w, h, { kernel: 'nearest' }).raw().toBuffer();
    const inferred = await sharp(join(output, `${file}.png`))
      .removeAlpha()
      .raw()
      .toBuffer();
    if (inferred.length !== w * h * 3) throw new Error(`${page}/${file}: incorrect reconstructed size`);
    for (let i = 0; i < w * h; i++) {
      for (let c = 0; c < 3; c++)
        pixels[i * 4 + c] = Math.round(pixels[i * 4 + c]! * 0.65 + inferred[i * 3 + c]! * 0.35);
      pixels[i * 4 + 3] = alpha[i]!;
    }
    const image = await sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
      .extend({ top: 2, bottom: 2, left: 2, right: 2, extendWith: 'copy' })
      .png()
      .toBuffer();
    composites.push({ input: image, left: rect.x * 2 - 2, top: rect.y * 2 - 2 });
  }
  const lossless = await sharp({
    create: { width: width * 2, height: height * 2, channels: 4, background: '#00000000' },
  })
    .composite(composites)
    .webp({ lossless: true, exact: true, effort: 4 })
    .toBuffer();
  // The game gets the lossy page. The lossless one stays in the scratch directory, for tools/art/dense-portraits.ts.
  writeFileSync(join(masters, `${page}.webp`), lossless);
  writeFileSync(join(destination, `${page}.webp`), (await encodeDense(lossless)).file);
  manifest.pages[page] = { w: width, h: height };
  console.log(`${page}: ${entries.length} distinct poses, ${width * 2}x${height * 2}`);
}
writeFileSync(manifestPath, `${JSON.stringify(manifest)}\n`);
console.log(`${pages.size} dense dialogue pages, ${count} distinct poses`);
