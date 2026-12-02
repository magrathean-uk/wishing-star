// Prepare and pack the three optional world sprites. Run at low priority with WS_ESR pointing at the local model.
// node tools/art/retina-optional.ts <empty scratch directory>
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { frames1x } from './packHd.ts';

const root = resolve(import.meta.dirname, '../..');
const model = process.env.WS_ESR;
const scratch = process.argv[2] ? resolve(process.argv[2]) : '';
if (!scratch || (existsSync(scratch) && readdirSync(scratch).length))
  throw new Error('Give an empty scratch directory');
if (!model || !existsSync(join(model, 'realesrgan-ncnn-vulkan'))) throw new Error('Set WS_ESR to the local model');
const input = join(scratch, 'input');
const output = join(scratch, 'output');
const sources = join(scratch, 'sources');
const packed = join(scratch, 'packed');
for (const dir of [input, output, sources, packed]) mkdirSync(dir, { recursive: true });
const names = ['grass_tuft', 'grass_tuft_snow', 'window_wall'];
const atlas = join(root, 'public/assets/atlas');
const target = join(root, 'public/assets/hd');
const originals = join(root, 'art/src/objects');
const frames = frames1x(atlas);
for (const name of names) {
  const frame = frames.get(name);
  const file = join(originals, `${name}.png`);
  const meta = await sharp(file).metadata();
  if (!frame || meta.width !== frame.srcW || meta.height !== frame.srcH)
    throw new Error(`${name}: source canvas changed`);
  await sharp(file)
    .flatten({ background: '#888888' })
    .png()
    .toFile(join(input, `${name}.png`));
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
for (const name of names) {
  const frame = frames.get(name)!;
  const width = frame.srcW * 2;
  const height = frame.srcH * 2;
  const file = join(originals, `${name}.png`);
  const original = await sharp(file).ensureAlpha().resize(width, height).raw().toBuffer();
  const alpha = await sharp(file)
    .ensureAlpha()
    .extractChannel('alpha')
    .resize(width, height, { kernel: 'nearest' })
    .raw()
    .toBuffer();
  const enhanced = await sharp(join(output, `${name}.png`))
    .removeAlpha()
    .raw()
    .toBuffer();
  const base = await sharp(join(atlas, `${frame.page}.webp`))
    .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
    .ensureAlpha()
    .raw()
    .toBuffer();
  if (enhanced.length !== width * height * 3) throw new Error(`${name}: wrong dimensions`);
  for (let pixel = 0; pixel < width * height; pixel++) {
    const x = (pixel % width) - frame.sx * 2;
    const y = Math.floor(pixel / width) - frame.sy * 2;
    const inCut = x >= 0 && x < frame.w * 2 && y >= 0 && y < frame.h * 2;
    const basePixel = inCut ? (Math.floor(y / 2) * frame.w + Math.floor(x / 2)) * 4 : -1;
    for (let channel = 0; channel < 3; channel++) {
      const i = pixel * 4 + channel;
      const colour = basePixel >= 0 ? base[basePixel + channel]! : original[i]!;
      original[i] = Math.round(colour * 0.65 + enhanced[pixel * 3 + channel]! * 0.35);
    }
    original[pixel * 4 + 3] = alpha[pixel]!;
  }
  await sharp(original, { raw: { width, height, channels: 4 } })
    .png()
    .toFile(join(sources, `${name}.png`));
}
execFileSync(process.execPath, [join(root, 'tools/art/packHd.ts'), '--src', sources, '--out', packed], {
  stdio: 'inherit',
});
type Sheet = { img: string; optional?: boolean; frames: Record<string, number[]> };
type Index = { k: number; minLines: number; pages: Record<string, Sheet[]> };
const addition = JSON.parse(readFileSync(join(packed, 'index.json'), 'utf8')) as Index;
const existing = JSON.parse(readFileSync(join(target, 'index.json'), 'utf8')) as Index;
const actual = Object.values(addition.pages)
  .flatMap((pages) => pages.flatMap((page) => Object.keys(page.frames)))
  .sort();
if (JSON.stringify(actual) !== JSON.stringify([...names].sort()))
  throw new Error('A required frame did not pass the packer');
if (addition.k !== existing.k || addition.minLines !== existing.minLines) throw new Error('Atlas scale changed');
for (const [page, sheets] of Object.entries(addition.pages)) {
  const kept = (existing.pages[page] ?? []).filter((sheet) => {
    if (!sheet.optional) return true;
    const replaces = Object.keys(sheet.frames).filter((name) => names.includes(name));
    if (replaces.length && replaces.length !== Object.keys(sheet.frames).length)
      throw new Error(`Optional sheet ${sheet.img} also contains unrelated frames`);
    return replaces.length === 0;
  });
  for (const [number, sheet] of sheets.entries()) {
    const name = `${page}@2-optional-${number}.webp`;
    if (kept.some((existingSheet) => existingSheet.img === name)) throw new Error(`Optional sheet ${name} is in use`);
    copyFileSync(join(packed, sheet.img), join(target, name));
    kept.push({ ...sheet, img: name, optional: true });
  }
  existing.pages[page] = kept;
}
writeFileSync(join(target, 'index.json'), JSON.stringify(existing) + '\n');
console.log(`Installed ${actual.length} optional frames on ${Object.keys(addition.pages).length} atlas pages.`);
