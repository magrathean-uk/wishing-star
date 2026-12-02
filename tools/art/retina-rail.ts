// Prepare the straight track at twice its atlas density from its original source sheet.
// The output is a packHd input and must be placed alongside the restored existing cuts.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { type Img, resize, toSharp } from './imgutil.ts';
import { sliceSheet } from './process.ts';

const root = resolve(import.meta.dirname, '../..');
const masters = process.env.WS_MASTERS;
const output = process.argv[2];
if (!masters || !output || !existsSync(output)) throw new Error('Set WS_MASTERS and supply an existing output folder');
const jobs = JSON.parse(readFileSync(join(root, 'art/jobs/world-slice-objects.json'), 'utf8')) as {
  master: string;
  cols: number;
  rows: number;
  names: string[];
}[];
const job = jobs.find((entry) => entry.names.includes('rail'));
if (!job) throw new Error('The original straight rail has no slicing job');
const frame = (await sliceSheet(resolve(masters, job.master), job.cols, job.rows))[job.names.indexOf('rail')]?.img as
  | Img
  | undefined;
if (!frame) throw new Error('The original straight rail was not found');
const original = join(root, 'art/src/objects/rail.png');
const dimensions = await sharp(original).metadata();
if (!dimensions.width || !dimensions.height) throw new Error('The original rail has no dimensions');
const width = dimensions.width * 2;
const height = dimensions.height * 2;
const source = await resize(frame, width - 8, height - 4);
const detailed = await toSharp(source)
  .extend({ left: 4, right: 4, top: 0, bottom: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .ensureAlpha()
  .raw()
  .toBuffer();
const soft = await sharp(original).ensureAlpha().resize(width, height).raw().toBuffer();
const alpha = await sharp(original)
  .ensureAlpha()
  .extractChannel('alpha')
  .resize(width, height, { kernel: 'nearest' })
  .raw()
  .toBuffer();
for (let p = 0; p < width * height; p++) {
  for (let c = 0; c < 3; c++) {
    const i = p * 4 + c;
    soft[i] = Math.round(soft[i]! * 0.45 + detailed[i]! * 0.55);
  }
  soft[p * 4 + 3] = alpha[p]!;
}
await sharp(soft, { raw: { width, height, channels: 4 } })
  .png()
  .toFile(join(output, 'rail.png'));
console.log(`rail: ${width} x ${height} from original master cell ${frame.w} x ${frame.h}`);
