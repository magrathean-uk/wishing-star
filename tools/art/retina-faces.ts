// Reconstruct the existing sticker drawings locally at 384 pixels, preserving their silhouette and composition.
// Run with WS_ESR set and an empty scratch directory, under the host build gate.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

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
const source = join(root, 'art/src/ui');
const destination = join(root, 'public/assets/icons/faces');
const atlas = JSON.parse(readFileSync(join(root, 'public/assets/atlas/index.json'), 'utf8'));
const names = Object.keys(atlas.frames.ui as Record<string, unknown>)
  .filter((name) => name.startsWith('face_'))
  .sort();
if (!names.length) throw new Error('No face frames found');
const checked = new Set<string>();
for (const page of atlas.ui as string[]) {
  const frames = JSON.parse(readFileSync(join(root, 'public/assets/atlas', `${page}.json`), 'utf8')).frames;
  for (const name of names) {
    const frame = frames[name];
    if (!frame) continue;
    const cut = frame.frame;
    const offset = frame.spriteSourceSize;
    const picture = await sharp(join(source, `${name}.png`))
      .ensureAlpha()
      .extract({ left: offset.x, top: offset.y, width: cut.w, height: cut.h })
      .raw()
      .toBuffer();
    const shipped = await sharp(join(root, 'public/assets/atlas', `${page}.webp`))
      .ensureAlpha()
      .extract({ left: cut.x, top: cut.y, width: cut.w, height: cut.h })
      .raw()
      .toBuffer();
    if (!picture.equals(shipped)) throw new Error(`${name}: source differs from the shipped sticker`);
    checked.add(name);
  }
}
if (checked.size !== names.length) throw new Error('Some face frames have no matching source');
for (const name of names) {
  await sharp(join(source, `${name}.png`))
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
    'realesr-animevideov3-x3',
    '-s',
    '3',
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
mkdirSync(destination, { recursive: true });
for (const name of names) {
  const original = sharp(join(source, `${name}.png`)).ensureAlpha();
  const base = await original.clone().resize(384, 384).raw().toBuffer();
  const alpha = await original.clone().extractChannel('alpha').resize(384, 384, { kernel: 'nearest' }).raw().toBuffer();
  const inferred = await sharp(join(output, `${name}.png`))
    .removeAlpha()
    .raw()
    .toBuffer();
  if (base.length !== 384 * 384 * 4 || inferred.length !== 384 * 384 * 3) throw new Error(`${name}: wrong dimensions`);
  for (let i = 0; i < 384 * 384; i++) {
    for (let c = 0; c < 3; c++) base[4 * i + c] = Math.round(base[4 * i + c]! * 0.65 + inferred[3 * i + c]! * 0.35);
    base[4 * i + 3] = alpha[i]!;
  }
  await sharp(base, { raw: { width: 384, height: 384, channels: 4 } })
    .webp({ lossless: true, exact: true, effort: 6 })
    .toFile(join(destination, `${name}.webp`));
}
writeFileSync(join(destination, 'index.json'), `${JSON.stringify({ px: 384, names })}\n`);
console.log(`${names.length} face stickers at 384 pixels`);
